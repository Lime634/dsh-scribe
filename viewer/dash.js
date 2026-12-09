// 知识库页的浏览器侧：把 window.DASH 画出来。
//
// 只用原生 DOM + SVG，不引图表库：这页要能离线打开、单文件发给别人。
// 内容按"我们没那么多东西"来：KPI、本会话成果、库构成、折叠的活动明细。
// 没有 7 天柱状图，也没有排行榜——数据量撑不起它们，摆上去只是装饰。

const TYPE_COLOR = {
  Fact: '#0ea5e9',
  Procedure: '#14b8a6',
  Constraint: '#ef4444',
  Decision: '#8b5cf6',
  Preference: '#db2777',
}
const FALLBACK = ['#94a3b8', '#f59e0b', '#10b981', '#6366f1', '#ec4899']
const colorOf = (type, i) => TYPE_COLOR[type] ?? FALLBACK[i % FALLBACK.length]

const nf = (n) => {
  const v = Number(n) || 0
  return v >= 10000 ? `${(v / 1000).toFixed(1)}k` : String(v)
}
const clock = (ts) => {
  const d = new Date(ts)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue
    if (k === 'class') n.className = v
    else if (k === 'text') n.textContent = v
    else n.setAttribute(k, v)
  }
  for (const k of kids) if (k != null) n.append(k)
  return n
}
const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue
    if (k === 'text') n.textContent = v
    else n.setAttribute(k, v)
  }
  for (const k of kids) if (k != null) n.append(k)
  return n
}

function arc(cx, cy, r1, r2, a0, a1) {
  const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  const large = a1 - a0 > Math.PI ? 1 : 0
  const [x0, y0] = p(r2, a0)
  const [x1, y1] = p(r2, a1)
  const [x2, y2] = p(r1, a1)
  const [x3, y3] = p(r1, a0)
  return `M${x0} ${y0} A${r2} ${r2} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r1} ${r1} 0 ${large} 0 ${x3} ${y3} Z`
}

/**
 * 一个包的构成条：按类型拆成水平段。
 *
 * 为什么不是环形图：判断比例时，人对"长度"的精度高于"角度"（图形感知的经验层级），
 * 而卡片只有 200px 宽——环形在这个尺寸上既难读又浪费空间。长度编码同一份数据更准。
 */
function compositionBar(pack) {
  const total = pack.types.reduce((a, t) => a + t.count, 0) || 1
  const bar = el('div', { class: 'sb-bar' })
  pack.types.forEach((t, i) => {
    bar.append(el('span', { style: `flex:${t.count};background:${colorOf(t.type, i)}` }))
  })
  return bar
}

function render() {
  const d = window.DASH
  const q = (id) => document.getElementById(id)
  const params = new URLSearchParams(location.search)
  if (params.get('embed') === '1') document.body.dataset.embed = '1'
  // 嵌在 GUI 里时由宿主告诉主题（prefers-color-scheme 与 DSH 主题不一定一致）
  const theme = params.get('theme')
  if (theme === 'dark' || theme === 'light') document.body.dataset.theme = theme
  if (!d) return

  q('lib').textContent = d.libName
  q('updated').textContent = clock(d.now)

  const ss = d.sessionStats ?? { distill: 0, produced: 0, written: [], recall: 0, recallTokens: 0, asks: [] }
  const kpis = [
    ['本会话新增', `${ss.produced} 条`],
    ['本会话蒸馏', `${ss.distill} 次`],
    ['库内', `${nf(d.kpi.concepts)} 条 / ${d.kpi.packs} 包`],
    ['今日翻库', `${d.kpi.todayAsk} 次 · 命中 ${d.kpi.todayHits}`],
  ]
  for (const [k, v] of kpis) {
    q('kpis').append(el('div', { class: 'sb-kpi' }, el('div', { class: 'sb-kpi-v', text: v }), el('div', { class: 'sb-kpi-k', text: k })))
  }

  if (d.disabled) q('disabled-hint').textContent = `另有 ${d.disabled.packs} 个包停用（${d.disabled.concepts} 条）不参与检索`

  // 本会话的成果
  const list = q('artifacts')
  if (ss.written.length) {
    ss.written.slice(0, 12).forEach((title, i) => {
      list.append(el('li', {}, el('span', { class: 'n', text: `+${i + 1}` }), el('span', { class: 't', text: title })))
    })
    if (ss.written.length > 12) q('artifacts-hint').textContent = `另有 ${ss.written.length - 12} 条`
  } else {
    list.append(
      el('li', { class: 'empty', text: '这个会话还没有蒸馏出概念。在右侧「知识库」面板里点「蒸馏本会话」，产出会出现在这里。' }),
    )
  }

  // 库构成
  for (const p of d.packs ?? []) {
    q('packs').append(
      el(
        'a',
        { class: 'card', href: `/okf/viz/${encodeURIComponent(p.slug)}`, target: '_blank', rel: 'noopener' },
        el('span', { style: 'display:flex;flex-direction:column;gap:5px;min-width:0;flex:1' },
          el('span', { class: 'card-title', text: p.title || p.slug }),
          compositionBar(p),
          el('span', { class: 'card-sub', text: `${p.concepts} 条 · ${p.types.map((t) => `${t.type} ${t.count}`).join(' · ')}` })),
      ),
    )
  }

  // 活动明细（折叠）：召回只报合计，不逐条列流水
  q('activity-summary').textContent =
    `活动明细 · 召回 ${ss.recall} 次（约 ${nf(ss.recallTokens)} token）· 翻库 ${ss.asks.length} 次`
  const body = q('activity-body')
  if (ss.asks.length) {
    for (const a of ss.asks) body.append(el('div', { text: `翻库「${a.q}」→ 命中 ${a.hits}` }))
  } else {
    body.append(el('div', { text: '这个会话还没有翻过库。' }))
  }
  // 一次都没翻、召回却在累计：把"这份开销没有换到东西"摆出来，并给一个动作。
  if (!ss.asks.length && ss.recall >= 40) {
    body.append(
      el('div', {
        style: 'margin-top:6px;color:var(--sb-text-2)',
        text: `已注入 ${ss.recall} 次、没有翻过库：这份开销是纯成本。不需要库指针时，在右侧面板右上角把「召回」关掉，每次请求就是 0 token。`,
      }),
    )
  }
  body.append(
    el('div', { style: 'margin-top:6px', text: '召回是喂进上下文的那段库指针：每次约 57 token，靠面板上的开关控制，关掉就是 0。' }),
  )
}

render()
