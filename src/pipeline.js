// 一次运行的完整流程：事件 → 切段 → 抽取 → 判重 → 落盘 → 提交游标。
// 全部依赖注入，所以整条链可以在没有 DSH、没有真模型的情况下测。
//
// 失败即停：任一段抽取不过闸，整次运行不落盘、游标不动。

import { planSegments } from './segment.js'
import { extractSegment, parseJsonLoose } from './extract.js'
import { decideOps, dedupeClaims, jaccard } from './reconcile.js'
import { applyOps, initBundle } from './apply.js'
import { loadBundle, rebuildIndex } from './bundle.js'
import {
  readState,
  commitCursor,
  pending,
  cursorOf,
  bumpFailStreak,
  readStaging,
  writeStaging,
  clearStaging,
  writeProgress,
  clearProgress,
} from './journal.js'
import { buildReconcilePrompt } from './prompts.js'
import { writeQuarantine, pruneQuarantine } from './quarantine.js'
import { buildIndex, search } from './similar.js'
import { project } from './project.js'
import { tokens } from './text.js'
import { withBundleLock } from './lock.js'

const DEFAULTS = {
  // 助手条目要不要收：收（它带着可点开的出处，是资料的来源）。
  allowAssistant: true,
  // 用户自己的观点/事实要不要收：默认不收——这是 Agent 的知识库，不是人的笔记。
  includeUserClaims: false,
  maxInputTokens: 4000,
  contextTurns: 2,
  maxClaims: 12,
  projections: ['okf', 'notes'],
  notesDir: 'notes',
}

// 二次复核的阈值：几乎逐字重复才降级，宁可漏也不能把"相似但不同"的条目吞掉
const NEAR_DUP = 0.9

/**
 * 一次运行。写包的部分整个在锁里：两个会话同时跑同一个包时，
 * 后进来的排队等前一个写完，再从头读状态（所以我读到的就是最新的）。
 */
export async function runPipeline(opts) {
  const { bundleDir, lockRoot, lockTtlMs } = opts
  try {
    return await withBundleLock(bundleDir, () => runPipelineLocked(opts), { lockRoot, ttlMs: lockTtlMs })
  } catch (e) {
    // 另一个进程持有租约：这次不写，游标不动，下一轮（或它）会处理这些事件
    if (e?.code === 'E_LOCKED') return { ok: false, aborted: 'locked', reason: e.message, claims: 0, ops: [] }
    throw e
  }
}

async function runPipelineLocked({ events, bundleDir, callModel, now = Date.now(), runId, sessionId = '*', config = {} }) {
  const cfg = { ...DEFAULTS, ...config }

  const state = readState(bundleDir)
  const cursor = cursorOf(state, sessionId)
  // 上一次运行被中止（刷新页面、关了浏览器）：那几段已经花过钱抽出来了，
  // 先接上它们再往下跑，别从同一个游标再花一遍。游标已经前移 = 那部分早已落盘，断点作废。
  const staged = readStaging(bundleDir, sessionId)
  const resume = staged && staged.fromSeq === cursor && staged.toSeq > cursor && staged.claims.length ? staged : null
  if (staged && !resume) clearStaging(bundleDir, sessionId)

  const todo = pending(events, resume ? resume.toSeq : cursor)
  // 没有任何新内容就到此为止：不建包、不重写索引。
  // 以前这里先 initBundle 再判断，于是空跑会把 index.md 清成一个只有 frontmatter 的空包——
  // 概念文件都还在，索引却没了，而 lint 认为"空索引"是合法形状，一声不响。
  if (!todo.length && !resume) return { ok: true, skipped: true, reason: '没有新事件' }

  initBundle({ root: bundleDir, ...(cfg.bundleTitle ? { title: cfg.bundleTitle } : {}) })

  const before = loadBundle(bundleDir)
  const bundleFiles = new Set([...before.concepts.keys()])

  const planned = planSegments(todo, { maxTokens: cfg.maxInputTokens, contextTurns: cfg.contextTurns })
  // 段数上限：面板按"额度只装得下 k 段"跑的时候用。
  // 这不是失败语义——跑完 k 段就落盘、推游标，剩下的下次接着跑。
  const limit = Math.floor(Number(cfg.maxSegments) || 0)
  const segments = limit > 0 ? planned.slice(0, limit) : planned
  const leftAfter = planned.length - segments.length
  const accepted = resume ? [...resume.claims] : []
  const resumedSegments = resume?.segments ?? 0
  const unportable = []
  const failures = []
  let committedTo = resume ? resume.toSeq : cursor
  let failedAt = null
  // 真正跑完的段数（含"跑完但没抽到东西"）。剩下的段数 = 计划 - 跑完，
  // 不能只看被段数上限切掉的部分：额度在半路用完时，后面那些段也是"没跑"。
  let ran = 0

  // 按段提交：遇到第一个失败的段就停，成功的部分先落盘，游标只推到最后一个成功段。
  // 这样一次失败不会把已经花掉的钱全部作废，也不会每次都从同一位置重跑全部。
  for (const [index, seg] of segments.entries()) {
    // 进度只给人看：长运行里"没反应"和"在跑第几段"是两种完全不同的感受。
    writeProgress(bundleDir, {
      runId,
      sessionId,
      segment: resumedSegments + index + 1,
      of: resumedSegments + segments.length,
      lastSeq: committedTo,
      now,
    })
    const r = await extractSegment({
      callModel,
      bundleTitle: cfg.bundleTitle ?? null,
      allowAssistant: cfg.allowAssistant === true,
      includeUserClaims: cfg.includeUserClaims === true,
      contextTurns: seg.context,
      turns: seg.turns,
      bundleFiles,
    })
    if (!r.ok) {
      failures.push({ segment: [seg.fromSeq, seg.toSeq], errors: r.errors })
      failedAt = seg
      break
    }
    accepted.push(...r.claims)
    ran++
    if (r.dropped?.length) unportable.push(...r.dropped)
    committedTo = seg.toSeq
    // 每段抽完立刻存断点：这一步之后哪怕被中止，这些断言也不用再花一次钱
    writeStaging(bundleDir, {
      sessionId,
      fromSeq: cursor,
      toSeq: committedTo,
      claims: accepted,
      segments: resumedSegments + index + 1,
      now,
    })
  }

  // 预算用完是一次运行的刹车，不是"这一段有问题"：
  // 当成可重试的段失败，下一次会从同一段再花一遍钱，连续失败计数也会被这笔假故障带偏。
  const budgetStopped = failures.some((f) => (f.errors ?? []).some((e) => e.code === 'E_BUDGET'))
  if (budgetStopped && !accepted.length) {
    return {
      ok: false,
      aborted: 'budget',
      segments: segments.length,
      failures,
      claims: 0,
      ops: [],
      planned: planned.length,
      remainingSegments: Math.max(0, planned.length - ran),
    }
  }

  // 同一处连续失败 3 次：跳过它并记账，避免每次停顿都扣一次全量费用。
  // 预算中止不算失败：那是用户设的刹车，不是这一段有毒。
  if (failedAt && !budgetStopped) {
    const count = bumpFailStreak(bundleDir, failedAt.fromSeq)
    if (count >= 3) {
      committedTo = failedAt.toSeq
      failures.push({ segment: [failedAt.fromSeq, failedAt.toSeq], skipped: true, attempts: count })
    }
  }

  if (!accepted.length) {
    if (failures.length) {
      const file = writeQuarantine(bundleDir, { runId, failures, claims: [], now })
      pruneQuarantine(bundleDir, { now })
      // 失败段之前的那些段已经跑完了（只是没抽出东西），游标要推过去：
      // 不推的话，下一轮会从同一个位置重跑，一遍一遍地花同一笔钱。
      if (committedTo > cursorOf(readState(bundleDir), sessionId)) {
        commitCursor(bundleDir, { lastSeq: committedTo, sessionId, now })
      }
      // 该落盘的都落了：断点和进度都不该留在盘上
      clearStaging(bundleDir, sessionId)
      clearProgress(bundleDir)
      return { ok: false, skipped: false, segments: segments.length, failures, claims: 0, quarantine: file }
    }
    // 这一段确实没有值得留下的东西：游标照推，同时把已有概念重新列进索引，
    // 免得历史上某次中断留下的空索引一直空着。
    rebuildIndex(bundleDir)
    commitCursor(bundleDir, { lastSeq: committedTo, sessionId, now })
    clearStaging(bundleDir, sessionId)
    clearProgress(bundleDir)
    return {
      ok: true,
      skipped: false,
      claims: 0,
      ops: [],
      segments: segments.length,
      planned: planned.length,
      remainingSegments: Math.max(0, planned.length - ran),
      partial: planned.length > ran,
      stop: planned.length > ran ? 'limit' : null,
      unportable: lossReport(unportable, bundleDir, { runId, now }),
    }
  }

  const deduped = dedupeClaims(accepted)
  const claims = deduped.slice(0, cfg.maxClaims)
  const overflow = deduped.slice(cfg.maxClaims)
  const dropped = overflow.length
  if (overflow.length) {
    // 丢了就是丢了（游标照推），所以至少留在本地：原文 + 为什么没进包
    writeQuarantine(bundleDir, {
      runId: `${runId}-overflow`,
      failures: [{ code: 'D_MAXCLAIMS', message: `超出单次上限 ${cfg.maxClaims}，未落盘` }],
      claims: overflow,
      now,
    })
    pruneQuarantine(bundleDir, { now })
  }
  const concepts = before.concepts
  const index = [...concepts].map(([id, { meta, body }]) => ({
    id,
    title: String(meta.title ?? id),
    statement: String(meta.description ?? String(body).slice(0, 80)),
    status: String(meta.status ?? 'stable'),
  }))

  let decisions = []
  if (index.length) {
    // 只把最像的几条给模型：成本与包大小脱钩
    const idx = buildIndex(index.map((c) => ({ id: c.id, text: `${c.title} ${c.statement}` })))
    const ranked = new Map()
    for (const c of claims) {
      for (const hit of search(idx, `${c.title} ${c.statement}`, 6)) ranked.set(hit.id, hit)
    }
    const shortlist = [...ranked.keys()].slice(0, 12).map((id) => index.find((c) => c.id === id))
    if (shortlist.length) {
      // 相关链接要能连到整包，但判重只看候选。清单只要 id + 标题，超过 150 条就截断——
      // 再多也不该让一次归档的提示词跟着包一起膨胀。
      const catalog = index
        .filter((c) => c.status !== 'deprecated')
        .slice(0, 150)
        .map((c) => ({ id: c.id, title: c.title }))
      const prompt = buildReconcilePrompt({ index: shortlist, claims, catalog })
      try {
        const raw = await callModel(prompt)
        const parsed = parseJsonLoose(raw)
        decisions = Array.isArray(parsed?.decisions) ? parsed.decisions : []
      } catch {
        decisions = [] // 判重失败 → 全部按新增处理（安全方向）
      }
    }
  }

  // 二次复核：模型只看得到 12 条候选，包里更早的条目它没看见。
  // 这里对**整包**做一遍机械比对，近似重复的直接降级成 noop——不花模型的钱，也不让包越滚越脏。
  const nearDup = new Set()
  const live = index.filter((c) => c.status !== 'deprecated')
  for (const c of claims) {
    const mine = tokens(`${c.title} ${c.statement}`)
    for (const e of live) {
      if (jaccard(mine, tokens(`${e.title} ${e.statement}`)) >= NEAR_DUP) {
        nearDup.add(c)
        break
      }
    }
  }

  // 撤回语必须在这轮待处理的原文里逐字存在——判重交给模型，核验留在代码里。
  const sourceText = segments.flatMap((s) => [...s.context, ...s.turns]).map((t) => t.text).join('\n')
  const { ops, todos } = decideOps({ claims, decisions, existing: index, userName: cfg.userName, sourceText })
  for (const op of ops) {
    if (op.op === 'add' && nearDup.has(op.claim)) {
      op.op = 'noop'
      op.reason = 'near-duplicate'
      op.target = live.find((e) => jaccard(tokens(`${op.claim.title} ${op.claim.statement}`), tokens(`${e.title} ${e.statement}`)) >= NEAR_DUP)?.id ?? null
      delete op.meta
      delete op.body
    }
  }
  const applied = applyOps({ root: bundleDir, ops, runId, now })

  // 一次提炼，两层召回：包是冷层（交付），笔记是热层（自己翻）。
  // 投影是纯代码、零模型调用；失败也不影响已落盘的包。
  const projected = project({
    root: bundleDir,
    projections: cfg.projections,
    notesDir: cfg.notesDir,
  })

  commitCursor(bundleDir, { lastSeq: committedTo, sessionId, now })
  // 落盘 + 游标都成了，断点使命结束
  clearStaging(bundleDir, sessionId)
  clearProgress(bundleDir)

  return {
    ok: true,
    skipped: false,
    segments: segments.length,
    // 部分完成也是一种完成：游标推到最后一个成功段，剩下的下次接着跑。
    // 面板要据此说"还有 N 段没跑"，而不是笼统报一句"完成"。
    planned: planned.length,
    remainingSegments: Math.max(0, planned.length - ran),
    partial: Boolean(budgetStopped || planned.length > ran),
    stop: budgetStopped ? 'budget' : planned.length > ran ? 'limit' : null,
    claims: claims.length,
    dropped,
    unportable: lossReport(unportable, bundleDir, { runId, now }),
    droppedClaims: dropped,
    projection: projected,
    failures,
    ops,
    todos,
    applied,
  }
}

// 被闸门拦下的断言不是垃圾：原文和理由留在本地（30 天），包里一条不留。
function lossReport(unportable, bundleDir, { runId = null, now = Date.now() } = {}) {
  if (!unportable.length) return { count: 0, titles: [] }
  if (runId) {
    writeQuarantine(bundleDir, {
      runId: `${runId}-unportable`,
      failures: unportable.map((d) => ({ code: d.code, message: d.message, resource: d.resource })),
      claims: unportable.map((d) => d.claim),
      now,
    })
    pruneQuarantine(bundleDir, { now })
  }
  return { count: unportable.length, titles: unportable.map((d) => d.claim?.title ?? '') }
}
