// 巡检的差值计算。抽成纯函数是为了能单独测：
// "哪道门新过了、哪个缺口新出现了"是这套东西唯一真正的逻辑，出错就变成噪音。
//
// 快照形状：{ projects: { <slug>: { slug, stage, blocked: [stageId], need: {stageId: 说明} } } }
export const STAGE_ORDER = ['cases', 'blueprint', 'fill', 'plan', 'report', 'check', 'done']

export function diffProjects(prev = {}, cur = []) {
  const changes = []
  const curBy = new Map(cur.map((p) => [p.slug, p]))
  const prevBy = new Map(Object.entries(prev))
  for (const p of cur) {
    const before = prevBy.get(p.slug)
    if (p.error) {
      changes.push({ slug: p.slug, kind: 'error', text: `巡检失败：${p.error}` })
      continue
    }
    if (!before) {
      changes.push({ slug: p.slug, kind: 'new', text: `新项目，停在 ${p.stage}` })
      continue
    }
    if (before.stage !== p.stage) {
      const a = STAGE_ORDER.indexOf(before.stage)
      const b = STAGE_ORDER.indexOf(p.stage)
      changes.push({ slug: p.slug, kind: 'stage', text: `阶段 ${before.stage} → ${p.stage}${b > a ? '（前进了）' : '（退回去了）'}` })
    }
    const beforeBlocked = new Set(before.blocked ?? [])
    const nowBlocked = new Set(p.blocked ?? [])
    for (const id of nowBlocked) {
      if (!beforeBlocked.has(id)) changes.push({ slug: p.slug, kind: 'gap', text: `新缺 ${id}：${p.need?.[id] ?? '（没有更多说明，看项目目录）'}` })
    }
    for (const id of beforeBlocked) {
      if (!nowBlocked.has(id)) changes.push({ slug: p.slug, kind: 'cleared', text: `已过门 ${id}` })
    }
    // 同门但"缺的东西"变了：包括**从没有说明变成有说明**（补料清单刚生成就是这种情况）
    for (const [id, need] of Object.entries(p.need ?? {})) {
      const old = before.need?.[id]
      if (!need || old === need) continue
      changes.push({ slug: p.slug, kind: 'need', text: old ? `${id} 的缺口变了：${need}` : `${id} 缺：${need}` })
    }
  }
  for (const slug of prevBy.keys()) if (!curBy.has(slug)) changes.push({ slug, kind: 'gone', text: '项目不见了（被删除或挪走）' })
  return changes
}

// 哪些项目值得"重跑一次"：停在找填料（fill）的那些。
// 为什么只挑 fill：它是**本地打分**（不调模型）、幂等、能吃到新入库的材料；
// 再往后的阶段要人填结果或确认，自动重跑只是白跑。
export function refillTargets(projects = []) {
  return projects.filter((p) => !p.error && p.stage === 'fill').map((p) => p.slug)
}
