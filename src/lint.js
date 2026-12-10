// 包级校验。只读磁盘，不调用模型，不判断语义。
// 判据来源：OKF v0.3 §11.1/§11.2 + 本项目 spec §1.3 那份表。
// 一条原则：宁可误报，不可漏报——漏报的代价是一条泄漏被交出去。

import fs from 'node:fs'
import path from 'node:path'
import { parseYaml, YamlError } from './yaml.js'
import { splitDocument, parseTimestamp, proseOnly } from './text.js'
import { classifyResource } from './portable.js'
import { decodePath } from './bundle.js'

export const STATUS = new Set(['draft', 'stable', 'deprecated'])

// Tier A：任何位置都禁止（含代码块）。具体到某个人的路径不可能是"举例"。
const LEAK_ANY = [
  { re: /(?:^|[^\w/])\/home\/([A-Za-z0-9._-]{2,})/, code: 'E_LEAK_HOME', label: '具体用户的家目录' },
  { re: /(?:^|[^\w/])\/Users\/([A-Za-z0-9._-]{2,})/, code: 'E_LEAK_USERS', label: '具体用户的家目录' },
]
// 这些是占位写法，不算泄漏
const GENERIC_NAMES = new Set(['user', 'users', 'username', 'yourname', 'name', 'me', 'you'])

// Tier B：只禁散文。写在反引号里是"引用一个模式"，写在散文里才是"泄漏一个实例"。
const LEAK_PROSE = [
  { re: /dsh:\/\//, code: 'E_LEAK_DSH', label: 'dsh:// 协议' },
  { re: /~\/[^\s`]*/, code: 'E_LEAK_TILDE', label: '家目录简写' },
  { re: /\blocalhost\b/i, code: 'E_LEAK_LOCALHOST', label: '主机名 localhost' },
  { re: /\bsess_[A-Za-z0-9]{3,}/, code: 'E_LEAK_SESSION', label: '会话 ID' },
  { re: /\bseq=\d+/, code: 'E_LEAK_SEQ', label: '会话内序号' },
]

// 自足词表：作者知道是哪个仓库，读者不知道。
// "之前" 单独不算："交付之前" 是正常的时间关系，只有 "之前说的/之前那条" 才是回指。
const SELF_REF = ['该仓库', '本项目', '这个项目', '该项目', '我们', '上次', '刚才', '之前说的', '之前那条', '之前提到']
// 历史措辞：概念里出现"改成/换成"，是在写变更记录，不是在写知识。
// "不变"不查：时不变、不变量、参数不变都是正常术语。
const HISTORY = ['改成', '换成', '改为', '仍然']

const INDEX_ENTRY = /^\* \[([^\]]+)\]\(([^)]+)\) - (\S.*)$/


// §6 的解析规则：以 / 开头从包根算；其余从"包含该字段的文件所在目录"算。
// 百分号编码过的值先解码。都不成立再按根相对兜底（§12.1 对 v0.2 包的容错）。
function resolveField(value, fileDir) {
  const raw = decodePath(String(value ?? '').trim())
  if (!raw) return null
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return null // URI，不是包内路径
  if (raw.startsWith('/')) return path.posix.normalize(raw.slice(1))
  const dir = fileDir === '.' || !fileDir ? '' : fileDir
  const rel = path.posix.normalize(path.posix.join(dir, raw))
  return rel.startsWith('..') ? null : rel
}

function fieldTargets(value, fileDir, existing) {
  const direct = resolveField(value, fileDir)
  if (direct && existing.has(direct)) return direct
  const fromRoot = resolveField(value, '.')
  if (fromRoot && existing.has(fromRoot)) return fromRoot
  return direct && !direct.startsWith('..') ? direct : fromRoot
}

function finding(level, code, file, message, extra = {}) {
  return { level, code, file, message, ...extra }
}

function asArray(v) {
  if (v == null) return []
  return Array.isArray(v) ? v : [v]
}

function str(v) {
  return typeof v === 'string' ? v : v == null ? '' : String(v)
}

function tierOf(concept) {
  const gen = parseTimestamp(str(concept.generated?.at))
  const current = asArray(concept.verified).filter((v) => {
    const at = parseTimestamp(str(v?.at))
    return at && gen && at.getTime() >= gen.getTime()
  })
  if (current.some((v) => str(v.by).startsWith('human:'))) return 'human-reviewed'
  if (current.length > 0) return 'machine-confirmed'
  return 'unverified'
}

function checkPortability(file, content, findings) {
  for (const rule of LEAK_ANY) {
    const m = content.match(rule.re)
    if (m && !GENERIC_NAMES.has(m[1].toLowerCase())) {
      findings.push(finding('FAIL', rule.code, file, `命中红线（${rule.label}）：'${m[0].trim()}'`))
    }
  }
  const prose = proseOnly(content)
  for (const rule of LEAK_PROSE) {
    const m = prose.match(rule.re)
    if (m) findings.push(finding('FAIL', rule.code, file, `命中红线（${rule.label}）：'${m[0]}'`))
  }
  for (const word of SELF_REF) {
    if (prose.includes(word)) {
      findings.push(finding('FAIL', 'E_SELF_REF', file, `不自足：出现"${word}"，读者不知道指什么`))
      break
    }
  }
  for (const word of HISTORY) {
    if (prose.includes(word)) {
      findings.push(finding('FAIL', 'E_HISTORY', file, `出现"${word}"：包记录的是当前知识，不是变更史`))
      break
    }
  }
}

function checkConcept(file, concept, findings, existing = new Set(), dir = '.', profile = 'deliver') {
  const type = str(concept.type).trim()
  if (!type) findings.push(finding('FAIL', 'E_TYPE', file, '缺少 type'))

  if ('status' in concept) {
    const status = str(concept.status)
    if (!STATUS.has(status)) {
      // 案例/蓝图一度用 confirmed 兼职"人签过"。有 verified 的当旧写法给一条警告
      // （能跑，只是词表不统一）；没有 verified 的才是真问题——自称稳定却没有证据。
      const certifiable = type === 'Case' || type === 'Blueprint'
      const verified = Array.isArray(concept.verified) ? concept.verified : []
      if (certifiable && status === 'confirmed' && verified.length) {
        findings.push(
          finding('WARN', 'W_LEGACY_STATUS', file, "status: 'confirmed' 是旧写法，改成 stable（verified 已是确认记录）；可跑 tools/blueprint/migrate-status.mjs --write"),
        )
      } else {
        findings.push(finding('FAIL', 'E_STATUS', file, `未知 status: '${status}'（只允许 ${[...STATUS].join('/')}）`))
      }
    }
  }

  const by = str(concept.generated?.by).trim()
  // 导入档：社区包常常不写 generated（1022/1069 没声明版本，写 by 的更少）。
  // 缺了它等于"来源不明"，信任层会显示未核实——这不该让整个包进不来。
  if (!by) {
    findings.push(
      finding(profile === 'import' ? 'WARN' : 'FAIL', 'E_GENERATED_BY', file, '缺少 generated.by（导入按未核实收）'),
    )
  }

  const genAtRaw = concept.generated?.at
  const genAt = parseTimestamp(str(genAtRaw))
  if (genAtRaw != null && !genAt) {
    findings.push(finding('FAIL', 'E_TIME', file, `generated.at 不是 RFC3339：'${str(genAtRaw)}'`))
  }

  for (const [i, v] of asArray(concept.verified).entries()) {
    if (v == null || typeof v !== 'object') {
      findings.push(finding('FAIL', 'E_VERIFIED', file, `verified[${i}] 不是映射`))
      continue
    }
    if (!str(v.by).trim()) findings.push(finding('FAIL', 'E_VERIFIED', file, `verified[${i}] 缺 by`))
    if (!parseTimestamp(str(v.at))) {
      findings.push(finding('FAIL', 'E_VERIFIED', file, `verified[${i}].at 不是 RFC3339：'${str(v.at)}'`))
    }
  }

  if (concept.stale_after != null && !parseTimestamp(str(concept.stale_after))) {
    findings.push(finding('FAIL', 'E_TIME', file, `stale_after 不是 RFC3339：'${str(concept.stale_after)}'`))
  }

  if (concept.sources != null) {
    if (!Array.isArray(concept.sources)) {
      findings.push(finding('FAIL', 'E_SOURCES', file, 'sources 必须是序列'))
    } else {
      for (const [i, s] of concept.sources.entries()) {
        if (s == null || typeof s !== 'object') {
          findings.push(finding('FAIL', 'E_SOURCES', file, `sources[${i}] 不是映射`))
        } else if (!str(s.resource).trim()) {
          findings.push(finding('FAIL', 'E_SOURCES', file, `sources[${i}] 缺 resource（v0.3 必填）`))
        } else {
          const res = str(s.resource).trim()
          const author = str(s.author).trim()
          // OKF §5.1 允许"读者跟不动的范围描述"，所以这里不判不合规，只判"读者没法核"：
          // 打不开、也没写清是谁说的，才提醒。写入前那道闸门（portable.js）比这更严。
          const v = classifyResource(res, { bundleFiles: existing, baseDir: dir })
          // 本地级：指向包外文件是可以的（出处留在本地）。
          // 交付级：带路径的相对引用必须在包里真的存在，否则读者手里没有那个文件。
          const looksLikePath = !/^[a-z][a-z0-9+.-]*:/i.test(res) && (res.includes('/') || /\.md$/i.test(res))
          if (profile === 'deliver' && looksLikePath && !existing.has(path.posix.normalize(res.replace(/^\//, '')))) {
            findings.push(finding('FAIL', 'E_SOURCE_MISSING', file, `来源指向包外的文件（交付时读者打不开）：${res}`))
          } else if (!v.portable && !author) {
            findings.push(
              finding('WARN', 'W_SOURCE_UNCHECKABLE', file, `sources[${i}] 读者既打不开也查不到是谁说的：${res}（${v.reason}）`),
            )
          }
        }
      }
    }
  }

  // 信任一致性。
  // 一条是格式错误：机器不能自己给自己背书（verified.by === generated.by 就是自证）。
  // 另一条是我们自己的写作纪律：没人核过的机器产出只能是 draft。后者只管交付，不管别人。
  const isHuman = by.startsWith('human:')
  if (by && !isHuman) {
    const verifiedList = asArray(concept.verified)
    if (verifiedList.some((v) => str(v?.by).trim() === by)) {
      findings.push(finding('FAIL', 'E_TRUST_SELF_VERIFIED', file, `生成者（${by}）给自己写了 verified：机器不能自证`))
    }
    // 人核过机器产出，正是 OKF 信任三元组要的情形：generated 是机器，verified 是人。
    // 所以"有 verified"本身不是错，错的是"只有机器自己"。
    const humanSigned = verifiedList.some((v) => str(v?.by).trim().startsWith('human:'))
    const status = 'status' in concept ? str(concept.status) : 'stable'
    if (profile !== 'import' && !humanSigned && status !== 'draft' && status !== 'deprecated') {
      findings.push(
        finding('FAIL', 'E_TRUST_STATUS', file, `非人类生成（${by}）且没有人确认，status 只能是 draft 或 deprecated（现为 ${status}）`),
      )
    }
    // 机器写的条目必须交代出处：读者至少要能知道这话是谁说的。
    if (asArray(concept.sources).length === 0) {
      findings.push(finding('WARN', 'W_NO_SOURCE', file, '机器生成的条目没有 sources：读者不知道出处'))
    }
  }

  const status = 'status' in concept ? str(concept.status) : 'stable'
  if (status === 'deprecated') {
    const target = str(concept.superseded_by).trim()
    if (!target) {
      findings.push(finding('FAIL', 'E_DEPRECATED', file, 'status 为 deprecated 但没有 superseded_by'))
    }
  } else if (concept.superseded_by != null) {
    findings.push(finding('WARN', 'W_SUPERSEDED_BY', file, '只有 deprecated 的概念才该写 superseded_by'))
  }
}

function checkIndex(file, dir, content, findings, existing, profile = 'deliver') {
  const isRoot = dir === '.'
  // 导入闸门只看"这是不是一个 OKF 包"。版本号缺失在社区包里是常态
  // （1069 个公开包里 1022 个没声明），当 FAIL 会让导入路径一开就全线红。
  const strict = profile !== 'import'
  const { frontmatter, hasFrontmatter, body } = splitDocument(content)
  if (isRoot) {
    if (!hasFrontmatter) {
      findings.push(finding('WARN', 'W_INDEX_META', file, '包根 index.md 建议带 frontmatter（okf_version/title/description/license）'))
    } else {
      let meta = null
      try {
        meta = parseYaml(frontmatter)
      } catch (e) {
        // 根索引的 frontmatter 解析不了：包本身还能读（概念是各自独立解析的），
        // 导入时只警告，交付时才算硬错。
        findings.push(finding(strict ? 'FAIL' : 'WARN', 'E_FRONTMATTER', file, e.message))
      }
      if (meta && !str(meta.okf_version).trim()) {
        findings.push(
          strict
            ? finding('FAIL', 'E_INDEX_VERSION', file, '根索引缺 okf_version')
            : finding('WARN', 'W_INDEX_VERSION', file, '根索引没有声明 okf_version：按 v0.3 读，但作者可能照的是旧版'),
        )
      } else if (meta && typeof meta.okf_version !== 'string') {
        // §4/§8.1：okf_version 必须是带引号的字符串，否则 YAML 会读成浮点数
        findings.push(
          strict
            ? finding('FAIL', 'E_INDEX_VERSION_TYPE', file, 'okf_version 必须是带引号的字符串（如 "0.3"）')
            : finding('WARN', 'W_INDEX_VERSION_TYPE', file, `okf_version 不是字符串：'${str(meta.okf_version)}'`),
        )
      }
    }
  } else if (hasFrontmatter) {
    findings.push(finding('FAIL', 'E_INDEX_FRONTMATTER', file, '子目录 index.md 不得带 frontmatter'))
  }

  // 索引条目形状是我们自己的写法（§8）。导入别人的包时它只说明"排版不同"，不说明"不是包"——
  // 以前这里一律 FAIL，于是社区里正常的包（只是用了 '-' 列表）整包被拒。
  const shapeLevel = profile === 'import' ? 'WARN' : 'FAIL'

  let entries = 0
  for (const line of body.split(/\r?\n/)) {
    const t = line.trim()
    if (t.startsWith('- ')) {
      findings.push(finding(shapeLevel, 'E_INDEX_SHAPE', file, `索引条目应以 '*' 开头（§8）：${t.slice(0, 40)}`))
      continue
    }
    if (!t.startsWith('*')) continue
    const m = t.match(INDEX_ENTRY)
    if (!m) {
      findings.push(finding(shapeLevel, 'E_INDEX_SHAPE', file, `索引条目形状不符（应为 '* [标题](路径) - 描述'）：${t.slice(0, 40)}`))
      continue
    }
    entries++
    const target = m[2]
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue
    const resolved = decodePath(target)
    const rel = resolved.startsWith('/')
      ? path.posix.normalize(resolved.slice(1))
      : path.posix.normalize(path.posix.join(dir === '.' ? '' : dir, resolved))
    if (!existing.has(rel)) {
      findings.push(finding('FAIL', 'E_INDEX_LINK', file, `索引指向不存在的文件：${target}`))
    }
    if (!m[3].trim()) {
      findings.push(finding(shapeLevel, 'E_INDEX_SHAPE', file, `索引条目缺描述：${t.slice(0, 40)}`))
    }
  }
  if (entries === 0 && body.includes('#')) {
    findings.push(finding('WARN', 'W_INDEX_EMPTY', file, '索引有分组标题但没有任何条目'))
  }
}

function checkLog(file, content, findings) {
  const { hasFrontmatter, body } = splitDocument(content)
  if (hasFrontmatter) {
    findings.push(finding('FAIL', 'E_LOG_FRONTMATTER', file, 'log.md 不得带 frontmatter'))
  }
  const dates = []
  for (const line of body.split(/\r?\n/)) {
    const t = line.trim()
    if (!t.startsWith('##')) continue
    const m = t.match(/^## (\d{4}-\d{2}-\d{2})$/)
    if (!m) {
      findings.push(finding('FAIL', 'E_LOG_SHAPE', file, `日志标题应为 '## YYYY-MM-DD'：${t.slice(0, 30)}`))
      continue
    }
    dates.push(m[1])
  }
  for (let i = 1; i < dates.length; i++) {
    if (dates[i] >= dates[i - 1]) {
      findings.push(finding('FAIL', 'E_LOG_ORDER', file, `日志必须最新在上：${dates[i - 1]} 之后出现 ${dates[i]}`))
      break
    }
  }
}

export function lintFiles(entries, opts = {}) {
  // 三档：import（别处的包，只看结构）/ local（自己在用，允许出处留在本地）/ deliver（要交出去）
  const profile = opts.profile === 'import' ? 'import' : opts.profile === 'local' ? 'local' : 'deliver'
  const findings = []
  const files = [...entries].sort((a, b) => (a.path < b.path ? -1 : 1))
  // 索引可以指向 asset（§3.2.3 允许非 .md 文件），所以"存在性"要看整个目录，
  // 不能只看 .md——否则一个合法的 * [脚本](x.py) 会被判成断链。
  const existing = opts.allFiles ? new Set(opts.allFiles) : new Set(files.map((f) => f.path))
  const concepts = new Map()

  for (const { path: file, content } of files) {
    const { dir } = path.posix.parse(file)
    const base = path.posix.basename(file)
    const dirName = dir === '' ? '.' : dir

    // log.md / index.md 是结构文件，不是断言：它们的正文里出现"改"字不代表变更史。
    if (base === 'log.md') {
      checkLog(file, content, findings)
      continue
    }
    if (base === 'index.md') {
      checkIndex(file, dirName, content, findings, existing, profile)
      continue
    }

    // 交付闸门才查"离开这台机器还成不成立"（泄漏、自足、变更史）。
    // 导入闸门只查结构：别处的包不该按我们的写作口味被拒。
    if (profile === 'deliver') checkPortability(file, content, findings)

    const { frontmatter, hasFrontmatter } = splitDocument(content)
    if (!hasFrontmatter) {
      // assets/ 里放的是随包交付的原件（--export 复制进来的文档、图片、代码），
      // 它们本来就不是 concept，不该按"包里的杂项"报警。
      if (!dirName.split('/').includes('assets')) {
        findings.push(finding('WARN', 'W_STRAY', file, '没有 frontmatter，不是 concept；包内只应有 concept + index + log'))
      }
      continue
    }
    let meta = null
    try {
      meta = parseYaml(frontmatter)
    } catch (e) {
      const msg = e instanceof YamlError ? e.message : String(e)
      findings.push(finding('FAIL', 'E_FRONTMATTER', file, `frontmatter 解析失败：${msg}`))
      continue
    }
    if (!str(meta.type).trim()) {
      findings.push(finding('WARN', 'W_STRAY', file, '有 frontmatter 但没有 type，按 v0.3 不是 concept'))
      continue
    }
    concepts.set(file, meta)
  }

  for (const [file, meta] of concepts) checkConcept(file, meta, findings, existing, path.posix.dirname(file), profile)

  // 弃用指向必须存在，且不能指向自己（按 §6 解析，不按字符串相等）
  for (const [file, meta] of concepts) {
    const raw = str(meta.superseded_by).trim()
    if (!raw) continue
    const resolved = fieldTargets(raw, path.posix.dirname(file), existing)
    if (!resolved || !concepts.has(resolved)) {
      findings.push(finding('FAIL', 'E_SUPERSEDED_BY', file, `superseded_by 指向不存在的概念：${raw}`))
    }
    if (resolved === file) {
      findings.push(finding('FAIL', 'E_SUPERSEDED_BY', file, 'superseded_by 不能指向自己'))
    }
  }

  // 反查：每个概念都得被它所在目录的索引列出来。
  // 以前只查"索引里的链接指向存在的文件"，不查反方向，于是"索引被清空、概念还在"
  // 这种最伤交付的情况是 0 FAIL——读者打开入口页看到的是一个空包。
  //
  // 只看包根索引是不够的：OKF 允许（官方样例就是）每层目录各有一个 index.md，
  // 根索引只列子目录。所以把**所有** index.md 的链接合起来算。
  const linked = new Set()
  for (const { path: file, content } of files) {
    if (path.posix.basename(file) !== 'index.md') continue
    const dir = path.posix.dirname(file)
    for (const line of splitDocument(content).body.split(/\r?\n/)) {
      const m = line.trim().match(INDEX_ENTRY)
      if (!m) continue
      const target = decodePath(m[2])
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue
      const rel = target.startsWith('/')
        ? path.posix.normalize(target.slice(1))
        : path.posix.normalize(path.posix.join(dir === '.' ? '' : dir, target))
      linked.add(rel)
    }
  }
  const indexFiles = files.filter((f) => path.posix.basename(f.path) === 'index.md')
  if (indexFiles.length) {
    const level = profile === 'import' ? 'WARN' : 'FAIL'
    for (const file of concepts.keys()) {
      if (linked.has(file)) continue
      const own = path.posix.join(path.posix.dirname(file), 'index.md').replace(/^\.\//, '')
      const where = indexFiles.some((f) => f.path === own) ? own : 'index.md'
      findings.push(finding(level, 'E_INDEX_MISSING', where, `概念没有出现在它所在目录的索引里：${file}`))
    }
  }

  return {
    findings,
    stats: {
      files: files.length,
      concepts: concepts.size,
      fail: findings.filter((f) => f.level === 'FAIL').length,
      warn: findings.filter((f) => f.level === 'WARN').length,
      tiers: [...concepts.values()].map(tierOf),
    },
  }
}

// 读整个目录（递归，只收 .md）。顺便查"这个目录能不能直接交出去"：
// 交付的是整个目录，所以住在里面的东西都会被一起带走。
export function lintDir(root, opts = {}) {
  const entries = []
  const all = []
  const pre = []
  const walk = (dir, base = '') => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = base ? `${base}/${d.name}` : d.name
      const full = path.join(dir, d.name)
      if (d.isDirectory()) {
        if (d.name === '.git' || d.name === 'node_modules') continue
        if (d.name === '.scribe') {
          pre.push(finding('FAIL', 'E_STATE_IN_BUNDLE', rel, '本地状态目录在包里：整个目录交付时会把它一起带走（应放在包外 <父目录>/.scribe/<包名>/）'))
          continue
        }
        walk(full, rel)
      } else if (d.name.endsWith('.md')) {
        entries.push({ path: rel, content: fs.readFileSync(full, 'utf8') })
        all.push(rel)
      } else if (/\.tmp-\d+$/.test(d.name)) {
        pre.push(finding('FAIL', 'E_TMP_LEFTOVER', rel, '写了一半的临时文件留在包里'))
      } else {
        // 非 .md 文件是 asset（§3.2.3 明确允许：图片、代码、附件）。
        // 不检查内容，但索引里可以合法地指向它，所以算它存在。
        all.push(rel)
      }
    }
  }
  walk(root)
  const r = lintFiles(entries, { ...opts, allFiles: all })
  const findings = [...pre, ...r.findings]
  return {
    findings,
    stats: {
      ...r.stats,
      fail: findings.filter((f) => f.level === 'FAIL').length,
      warn: findings.filter((f) => f.level === 'WARN').length,
      stray: pre.length,
    },
  }
}

export { tierOf }
