// 知识库页的浏览器侧：把 window.DASH 画出来。
//
// 只用原生 DOM + SVG，不引图表库：这页要能离线打开、单文件发给别人。
// 内容按"我们没那么多东西"来：KPI、本会话成果、库构成、折叠的活动明细。
// 没有 7 天柱状图，也没有排行榜——数据量撑不起它们，摆上去只是装饰。

// 类型色也走令牌：色块只引用角色，明暗主题换取值时这里不用动
const TYPE_VAR = {
  Fact: '--sb-type-fact',
  Procedure: '--sb-type-procedure',
  Constraint: '--sb-type-constraint',
  Decision: '--sb-type-decision',
  Preference: '--sb-type-preference',
}
const colorOf = (type) => `var(${TYPE_VAR[type] ?? '--sb-type-other'})`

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
    bar.append(el('span', { style: `flex:${t.count};background:${colorOf(t.type)}` }))
  })
  return bar
}

function render() {
  const d = window.DASH
  const q = (id) => document.getElementById(id)
  const params = new URLSearchParams(location.search)
  // 截图/排查用：?expand=1 把所有详情行先展开，省得逐行点
  const expandAll = params.get('expand') === '1'
  if (params.get('embed') === '1') document.body.dataset.embed = '1'
  // 嵌在 GUI 里时由宿主告诉主题（prefers-color-scheme 与 DSH 主题不一定一致）
  const theme = params.get('theme')
  if (theme === 'dark' || theme === 'light') document.body.dataset.theme = theme
  if (!d) return

  q('lib').textContent = d.libName
  q('updated').textContent = clock(d.now)

  const ss = d.sessionStats ?? { distill: 0, produced: 0, written: [], recall: 0, recallTokens: 0, asks: [] }
  const bp = d.blueprints ?? { families: [], stats: {} }
  const bps = bp.stats ?? {}
  const kpis = [
    ['本会话新增', `${ss.produced} 条`],
    ['本会话蒸馏', `${ss.distill} 次`],
    ['库内', `${nf(d.kpi.concepts)} 条 / ${d.kpi.packs} 包`],
    ['今日翻库', `${d.kpi.todayAsk} 次 · 命中 ${d.kpi.todayHits}`],
  ]
  for (const [k, v] of kpis) {
    q('kpi-grid').append(el('div', { class: 'sb-kpi' }, el('div', { class: 'sb-kpi-v', text: v }), el('div', { class: 'sb-kpi-k', text: k })))
  }
  q('kpi-hint').textContent = `${d.kpi.packs} 包 · ${nf(d.kpi.concepts)} 条`

  // ── 项目：只读。阶段点位 + 停在哪儿 + 缺什么 ───────────────────────
  // 这页带 CSP sandbox（且没有 connect-src），按钮在这里点不动：写操作在右侧面板。
  // 所以这里只画状态，不画"推进"——一个点了没反应的按钮比没有按钮更糟。
  const STAGE_LABEL = { cases: '案例', blueprint: '蓝图', fill: '找填料', plan: '出策划', report: '填结果', check: '验收', done: '完成' }
  const dotClass = (st) => (st === 'pass' ? 'pass' : st === 'fail' ? 'fail' : st === 'blocked' ? 'blocked' : 'todo')
  const projects = d.projects ?? []
  const total = Number(d.projectsTotal ?? projects.length)
  q('proj-hint').textContent = total ? `${total} 个${projects.length < total ? `（显示 ${projects.length}）` : ''}` : ''
  q('proj-list').textContent = ''
  if (!projects.length) {
    q('proj-list').append(
      el('p', {
        class: 'sb-muted',
        style: 'margin:6px 0 0',
        text: '还没有项目。在右侧「知识库」面板里点「新建项目」：选库、选蓝图，创建后自动推进到第一个需要你的地方。',
      }),
    )
  }
  for (const p of projects) {
    const stages = p.stages ?? []
    const cur = stages.find((s) => s.status !== 'pass') ?? null
    const dots = el('div', { class: 'proj-stages' })
    for (const s of stages) {
      dots.append(
        el('span', {
          class: `proj-dot ${dotClass(s.status)}`,
          title: `${s.label}：${s.detail ?? ''}${s.need ? `（缺：${s.need}）` : ''}`,
        }),
      )
    }
    q('proj-list').append(
      el(
        'div',
        { class: 'proj' },
        el(
          'div',
          { class: 'proj-head' },
          el('span', { class: 'proj-name', text: p.name || p.family }),
          el('span', { class: 'card-sub', text: `${p.pack} · ${p.family}` }),
          el('span', { class: 'proj-now', text: `停在「${STAGE_LABEL[p.stage] ?? p.stage}」` }),
        ),
        dots,
        cur
          ? el(
              'div',
              { class: 'proj-need' },
              el('span', { text: `${cur.status === 'fail' ? '✗' : '⏸'} ${cur.label}：${cur.detail ?? ''}` }),
              cur.need ? el('span', { class: 'proj-miss', text: `缺：${cur.need}` }) : null,
            )
          : el('div', { class: 'proj-need' }, el('span', { text: '✓ 全部通过：验收没有不通过的结论。' })),
      ),
    )
  }

  // 本会话时间线：账本里已经有的事，按时间排出来。没有就整块不显示。
  const timeline = d.timeline ?? []
  if (timeline.length) {
    q('tl-card').style.display = ''
    q('tl-hint').textContent = `${timeline.length} 条`
    const ol = q('timeline')
    for (const e of timeline) {
      const hhmm = clock(e.ts)
      ol.append(
        el(
          'li',
          {},
          el('span', { class: 't', text: hhmm }),
          el('span', { class: 'k', text: e.kind }),
          el('span', { class: 'd', text: e.text, title: e.text }),
        ),
      )
    }
  }

  // 本会话的成果
  const list = q('artifacts')
  q('artifacts-hint').textContent = ss.written.length ? `${ss.written.length} 条` : ''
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

  // 库构成：点卡片就地展开，先看它有没有蓝图（蓝图属于包，不单独占一块）
  q('packs-hint').textContent = `${(d.packs ?? []).length} 包 · ${nf(d.kpi.concepts)} 条`
  for (const p of d.packs ?? []) {
    const detail = el('div', { class: 'pack-detail', style: expandAll ? '' : 'display:none' })
    if (p.blueprints?.length) {
      for (const b of p.blueprints) {
        const row = el('div', { class: 'bp' }, el('span', { text: b.title }))
        if ((b.collides ?? []).length) {
          row.append(el('span', { class: 'n', text: `⚠ 与 ${b.collides.join('、')} 同名` }))
        }
        row.append(
          el('span', {
            class: 'n',
            text: `${b.slots.length} 槽 · ${b.impl ? `${b.impl} 件` : '还没落实现'}${b.gaps ? ` · ${b.gaps} 缺` : ''}`,
          }),
        )
        detail.append(row)
      }
    } else {
      detail.append(el('div', { class: 'bp', text: '这个包没有蓝图' }))
    }
    detail.append(
      el(
        'div',
        { class: 'bp', style: 'margin-top:4px' },
        el('a', { href: `/okf/viz/${encodeURIComponent(p.slug)}`, target: '_blank', rel: 'noopener', text: '打开图视图 →' }),
      ),
    )
    const card = el(
      'button',
      { class: 'card', type: 'button', 'aria-expanded': 'false' },
      el(
        'span',
        { style: 'display:flex;flex-direction:column;gap:5px;min-width:0;flex:1' },
        el('span', { class: 'card-title', text: p.title || p.slug }),
        compositionBar(p),
        el('span', {
          class: 'card-sub',
          text: `${p.concepts} 条 · ${p.types.map((t) => `${t.type} ${t.count}`).join(' · ')}${p.blueprints?.length ? ` · 蓝图 ${p.blueprints.length}` : ''}`,
        }),
      ),
    )
    card.addEventListener('click', () => {
      const open = detail.style.display !== 'none'
      detail.style.display = open ? 'none' : ''
      card.setAttribute('aria-expanded', open ? 'false' : 'true')
    })
    q('packs').append(el('div', { class: 'pack' }, card, detail))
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

  sectionNav()
}

// 分区导航的当前态：按滚动位置取"最后一个越过顶部阈值"的分区。
// 用滚动位置而不是观察器：观察器的判定带（中线附近）在页面顶部会把"项目"标成当前，
// 而用户看到的第一屏明明是概览。
function sectionNav() {
  const links = [...document.querySelectorAll('.secnav a')]
  if (!links.length) return
  const secs = links
    .map((a) => ({ id: a.getAttribute('href').slice(1), el: document.getElementById(a.getAttribute('href').slice(1)) }))
    .filter((x) => x.el)
  if (!secs.length) return
  let last = ''
  let lockUntil = 0
  const mark = (id) => {
    if (id === last) return
    last = id
    for (const a of links) {
      const on = a.getAttribute('href') === '#' + id
      // aria-current 只在当前项上留一个；视觉态与语义态由同一个布尔驱动
      if (on) a.setAttribute('aria-current', 'location')
      else a.removeAttribute('aria-current')
    }
  }
  const onScroll = () => {
    // 页面很短时锚点滚不到顶：点击后先认用户点的那一区，别立刻被滚动位置改回去
    if (Date.now() < lockUntil) return
    let cur = secs[0].id
    for (const s of secs) if (s.el.getBoundingClientRect().top <= 90) cur = s.id
    mark(cur)
  }
  for (const a of links) {
    a.addEventListener('click', () => {
      mark(a.getAttribute('href').slice(1))
      lockUntil = Date.now() + 800
    })
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
}

render()
