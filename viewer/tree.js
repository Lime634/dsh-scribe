// 树的几何：把条目按 类型 → 主题 → id 排好后，分配角度。
//
// 为什么在浏览器里算而不是构建时算好：要能层层"钻进去"（整包 → 某个类型 → 某个主题），
// 每次钻进都只是对同一批条目换个范围重新分配角度，算一次只要几毫秒。
// 同一份输入永远得到同一张图：排序是全序（类型、主题、id 三级都不重复），没有随机。
//
// 浏览器里挂 window.OKFTree；node 测试里 eval 同一个文件，直接调 buildRings。
;(function (root) {
  'use strict'

  const TAU = Math.PI * 2
  const DEFAULTS = { start: -Math.PI / 2 } // 从正上方开始，顺时针

  const tagOf = (d) => String((d.tags && d.tags[0]) || '未分类')
  const typeOf = (d) => String(d.type || '未分类')

  function order(leaves) {
    return leaves.slice().sort(
      (a, b) =>
        typeOf(a).localeCompare(typeOf(b)) ||
        tagOf(a).localeCompare(tagOf(b)) ||
        String(a.id).localeCompare(String(b.id)),
    )
  }

  const round = (v) => Math.round(v * 1e6) / 1e6

  /**
   * 输入：叶子（每条至少 id / label / type / tags）
   * 输出：三层同心环的角度
   *   types:  [{ key, label, count, color, angle, span }]
   *   tags:   [{ key, type, label, count, color, angle, span }]
   *   leaves: [{ ...原样, angle, span }]
   * 角度单位是弧度，span 之和恒等于 2π——环上没有缝。
   */
  function buildRings(leaves, opts) {
    const cfg = { ...DEFAULTS, ...(opts || {}) }
    const list = order(Array.isArray(leaves) ? leaves : [])
    const n = Math.max(1, list.length)
    const angleAt = (i) => cfg.start + (i / n) * TAU

    const groups = new Map() // type -> Map(tag -> { from, to })
    list.forEach((d, i) => {
      const t = typeOf(d)
      if (!groups.has(t)) groups.set(t, new Map())
      const m = groups.get(t)
      const tag = tagOf(d)
      const span = m.get(tag)
      if (span) span.to = i
      else m.set(tag, { from: i, to: i })
    })

    const types = []
    const tags = []
    const placed = []
    for (const [type, tagMap] of groups) {
      const spans = [...tagMap.values()]
      const from = spans[0].from
      const to = spans[spans.length - 1].to
      types.push({
        key: type,
        label: type,
        count: to - from + 1,
        color: list[from].color || null,
        angle: round(angleAt(from)),
        span: round(((to - from + 1) / n) * TAU),
      })
      for (const [tag, span] of tagMap) {
        tags.push({
          key: `${type}\u0000${tag}`,
          type,
          label: tag,
          count: span.to - span.from + 1,
          color: list[span.from].color || null,
          angle: round(angleAt(span.from)),
          span: round(((span.to - span.from + 1) / n) * TAU),
          // 相邻主题交替深浅：同一类型下颜色一样，没有这个就分不清扇区边界
          index: tags.length,
        })
        for (let i = span.from; i <= span.to; i++) {
          placed.push({ ...list[i], angle: round(angleAt(i)), span: round(TAU / n) })
        }
      }
    }

    return { total: list.length, types, tags, leaves: placed }
  }

  root.OKFTree = { buildRings, TAU }
})(typeof globalThis !== 'undefined' ? globalThis : this)
