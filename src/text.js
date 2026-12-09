// 文本的机械处理：归一化、引用定位、词面覆盖、去代码块。
// 这里不判断语义，只做"不可撒谎"的那几件事。

// 去掉空白与全部标点，只留字母与数字（含中日韩）。
// 这样全角/半角、句号逗号的差异不算错；改词、拼接、省略号会立刻失配。
export function normalize(text) {
  return String(text ?? '').replace(/[^\p{L}\p{N}]/gu, '')
}

// 引用是不是原文的连续子串。
// 故意不支持省略号拼接：能拼接就能断章取义，宁可让模型拆成两条。
export function quoteInSource(quote, source) {
  const raw = String(quote ?? '')
  // 省略号要在归一化之前查：归一化会把标点全删掉，"……"就看不见了。
  if (raw.includes('\u2026') || raw.includes('...')) return false
  const q = normalize(raw)
  if (q.length < 6) return false
  return normalize(source).includes(q)
}

// 关键成分：英文按词，中文按二元组（不分词，"包管理/管理用"这种碎片足够捞主题）
export function tokens(text) {
  const s = String(text ?? '')
  const out = []
  for (const m of s.matchAll(/[\p{Script=Han}]+/gu)) {
    const run = m[0]
    if (run.length === 1) out.push(run)
    for (let i = 0; i + 1 < run.length; i++) out.push(run.slice(i, i + 2))
  }
  for (const m of s.matchAll(/[A-Za-z][A-Za-z0-9_+#.-]*/g)) out.push(m[0].toLowerCase())
  // 数字单独成 token：以前只收汉字和英文词，于是"默认端口 8080"和"默认端口 3000"
  // 的 Jaccard 是 1.0，判重会把改过的数值当成重复直接吞掉。
  for (const m of s.matchAll(/\d+(?:[.,]\d+)*/g)) out.push(m[0])
  return out
}

// 词面覆盖：断言的关键成分有多少出现在引用里。
// 这是"引用支持"的廉价近似——子串只证明话被说过，覆盖才说明提炼来自这句。
// 阈值偏低是因为"去语境化"会合理地补进原文没有的词（仓库名、版本号）。
// 最长公共子序列占断言的比例。
// 比"词集覆盖率"更贴近"这句话是不是从引用里来的"：
// 词集会奖励到处都出现的碎字（是/的），而顺序敏感的 LCS 不会。
export function lcsRatio(claim, quote) {
  const x = normalize(claim)
  const y = normalize(quote)
  if (!x.length || !y.length) return 0
  if (x.length > 2000 || y.length > 2000) return 0
  let prev = new Uint16Array(y.length + 1)
  let cur = new Uint16Array(y.length + 1)
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) {
      cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : prev[j] > cur[j - 1] ? prev[j] : cur[j - 1]
    }
    const swap = prev
    prev = cur
    cur = swap
  }
  return prev[y.length] / x.length
}

// 引用支持：ratio 来自 LCS，missing 只用于报错时给人看。
// 词级 LCS：按 token 序列算最长公共子序列，再除以断言自己的 token 数。
// 以前是**字符级** LCS，对中文还行，对英文是坏的：任意两句英文的字符序列
// 都能对上约一半（o/a/e 这些字母到处都有），于是"引文不支持断言"被误判成通过。
// 实测一句讲 NIAH 的引文配一句讲 32K 掉点的断言，字符级覆盖率 0.52，刚好越过 0.5 的闸。
export function lcsTokenRatio(claim, quote) {
  const x = tokens(claim)
  const y = tokens(quote)
  if (!x.length || !y.length) return 0
  if (x.length > 2000 || y.length > 2000) return 0
  let prev = new Uint16Array(y.length + 1)
  let cur = new Uint16Array(y.length + 1)
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) {
      cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : prev[j] > cur[j - 1] ? prev[j] : cur[j - 1]
    }
    const swap = prev
    prev = cur
    cur = swap
  }
  return prev[y.length] / x.length
}

export function coverage(claim, quote) {
  const c = [...new Set(tokens(claim))]
  const q = new Set(tokens(quote))
  const missing = c.filter((t) => !q.has(t))
  // 中文按字符（二元组序列在改写后会大段错位，字符级更贴近"有没有说到"）；
  // 纯英文按 token——字符级对英文毫无区分力，任意两句都能对上一半。
  const han = /[\p{Script=Han}]/u.test(String(claim ?? ''))
  return { ratio: han ? lcsRatio(claim, quote) : lcsTokenRatio(claim, quote), missing }
}

// 剔除行内代码与围栏代码，只留散文。
// 用途：一条"教你怎么查泄漏"的做法，正文必然要写出那些字面量；
// 写在反引号里是引用一个模式，写在散文里才是泄漏一个实例。
export function proseOnly(markdown) {
  return String(markdown ?? '')
    .replace(/^```[\s\S]*?^```/gm, ' ')
    .replace(/`[^`\n]*`/g, ' ')
}

// 去掉 frontmatter，返回 { frontmatter, body, hasFrontmatter }
export function splitDocument(text) {
  const src = String(text ?? '')
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!m) return { frontmatter: null, body: src, hasFrontmatter: false }
  return { frontmatter: m[1], body: src.slice(m[0].length), hasFrontmatter: true }
}

// RFC3339（允许 date-only）。解析不了就返回 null，绝不猜。
export function parseTimestamp(value) {
  if (typeof value !== 'string') return null
  if (!/^\d{4}-\d{2}-\d{2}([Tt ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?([Zz]|[+-]\d{2}:\d{2})?)?$/.test(value.trim())) {
    return null
  }
  const t = Date.parse(value.trim())
  return Number.isNaN(t) ? null : new Date(t)
}
