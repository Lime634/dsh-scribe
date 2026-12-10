// 浏览器侧：右侧知识库面板。
//
// 三条依据：
//   Shneiderman: overview first → zoom/filter → details on demand
//   Nielsen: 渐进披露（低频动作收进展开态）
//   Pirolli & Card: information scent（每行都要能判断"值不值得点"）
//
// 数据走插件自己的 HTTP 接口（/okf/lib），不走命令总线——
// 命令是对 agent 说的，每跑一次都会在对话里留一条记录，侧边栏点一下左边就刷屏。

window.__ModuleLoader__.load({
  id: 'dsh-scribe',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    // 导航图标：起始页的卡片和侧栏行都会取这个函数画左边那个 glyph。
    // 不提供时宿主不画——没有 icon 的那一行会成为列表里唯一的空白缩进（用户报的就是这个）。
    const LibraryIcon = ({ size = 16 } = {}) =>
      h(
        'svg',
        { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M3.2 2.6h5.1l3.5 3.5v7.3a.8.8 0 0 1-.8.8H3.2a.8.8 0 0 1-.8-.8V3.4a.8.8 0 0 1 .8-.8Z',
          stroke: 'currentColor',
          strokeWidth: 1.2,
          strokeLinejoin: 'round',
        }),
        h('path', { d: 'M8.3 2.6V6h3.5', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
        h('path', { d: 'M5 9h6M5 11.3h4', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }),
      )

    // 面板宽度会跟着侧边栏拖拽变化（约 280–600px）。内联样式没法写媒体查询，
    // 所以只把"随宽度收放"的规则集中在这一小段样式表里，其余仍是内联样式。
    const ADAPTIVE_CSS = `
      .scribe-panel{container-type:inline-size}
      .scribe-type{font-size:var(--sb-fs-meta);color:var(--sb-muted);letter-spacing:.02em}
      .scribe-tag{display:inline}
      /* 视图层：一层分段导航 + 四个面板。hidden 必须压过 display:flex，否则空状态会一直露出来 */
      .scribe-panel [hidden]{display:none!important}
      .scribe-nav{display:flex;flex:1 1 100%;flex-wrap:wrap;gap:2px;margin-top:6px;justify-content:flex-start}
      .scribe-tab{flex:1 1 0;display:inline-flex;align-items:center;justify-content:center;gap:5px;
        min-width:0;min-height:28px;padding:4px 6px;border:0;border-radius:var(--sb-radius-sm);
        background:transparent;color:var(--sb-muted);font:inherit;font-size:var(--sb-fs-body);
        cursor:pointer;white-space:nowrap}
      .scribe-tab:hover{background:var(--sb-surface-2);color:var(--sb-text)}
      .scribe-tab[aria-selected="true"]{background:var(--sb-surface);color:var(--sb-text);font-weight:600;
        box-shadow:inset 0 -2px 0 var(--sb-link)}
      .scribe-tab .n{font-size:var(--sb-fs-meta);color:var(--sb-muted);font-variant-numeric:tabular-nums}
      .scribe-tab[aria-selected="true"] .n{color:var(--sb-text-2)}
      @container (max-width: 300px){ .scribe-tab .n{display:none} }
      @container (max-width: 330px){
        .scribe-type{display:none}
        .scribe-tag{display:none}
        .scribe-body{font-size:var(--sb-fs-meta);line-height:1.65}
      }
      @container (min-width: 440px){
        .scribe-ask{padding:6px 9px;min-height:32px}
        .scribe-meta{font-size:var(--sb-fs-body)}
      }
      @media (prefers-reduced-motion: no-preference){
        .scribe-ask,.scribe-row{transition:background .12s ease}
      }
      /* 焦点必须可见：输入框为了去掉默认样式写了 outline:none，键盘用户靠这一条找位置 */
      .scribe-panel :is(button,a,input,summary,[tabindex]):focus-visible{
        outline:2px solid var(--sb-ring);
        outline-offset:2px;
        border-radius:4px;
      }
      /* 项目动作：宽面板直接排开，窄面板收进「更多」（Carbon OverflowMenu 的做法） */
      .scribe-more{position:relative;display:inline-block}
      .scribe-more>summary{list-style:none}
      .scribe-more>summary::-webkit-details-marker{display:none}
      .scribe-more>summary::marker{content:''}
      .scribe-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:20;min-width:136px;display:flex;
        flex-direction:column;padding:4px;background:var(--sb-surface);border:1px solid var(--sb-border);
        border-radius:var(--sb-radius-sm);box-shadow:var(--sb-shadow)}
      .scribe-menu-sep{height:1px;background:var(--sb-border-soft);margin:4px 2px}
      /* 目标尺寸：面板里的按钮/行不少本来只有 20–22px，补到 24 的最小可点区 */
      .scribe-panel button,.scribe-panel a,.scribe-panel summary,.scribe-panel [role="button"]{min-height:24px}
      /* 顶栏粘住：面板要滚很长，标题、库与刷新别跟着滚走 */
      .scribe-head{position:sticky;top:0;z-index:3;background:var(--sb-bg);padding:4px 0 6px;
        border-bottom:1px solid var(--sb-border-soft);margin-bottom:-2px}
    `
    // 设计令牌：面板与独立页面共用同一份变量表（/okf/tokens.css 就是 viewer/tokens.css）
    function ensureTokens() {
      if (document.getElementById('scribe-tokens')) return
      const link = document.createElement('link')
      link.id = 'scribe-tokens'
      link.rel = 'stylesheet'
      link.href = '/okf/tokens.css'
      document.head.appendChild(link)
    }

    function ensureCss() {
      if (typeof document === 'undefined') return
      if (document.getElementById('scribe-adaptive-css')) return
      const el = document.createElement('style')
      el.id = 'scribe-adaptive-css'
      el.textContent = ADAPTIVE_CSS
      document.head.appendChild(el)
    }

    const PANEL_URI = 'dsh-resource://scribe/panel'
    const TAB_ID = 'dsh-scribe'

    const ONE_LINE = {
      display: 'block',
      maxWidth: '100%',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    }

    // 密度 token：一个界面只用一套。行 28，控件 24-28，分区间距 16，标题 12.5/500。
    const S = {
      panel: {
        padding: 'var(--sb-pad) var(--sb-pad) 18px',
        fontSize: 'var(--sb-fs-body)',
        lineHeight: 1.6,
        fontVariantNumeric: 'tabular-nums',
        color: 'var(--sb-text)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--sb-gap)',
        overflow: 'auto',
        height: '100%',
        boxSizing: 'border-box',
        minWidth: 0,
      },
      // 卡片：面板里所有分组共用一个壳，和仪表盘/树视图的 .sb-card 同参数
      card: {
        background: 'var(--sb-surface)',
        border: '1px solid var(--sb-border)',
        borderRadius: 'var(--sb-radius)',
        padding: 'var(--sb-card-pad)',
        minWidth: 0,
      },
      cardHead: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 },
      cardTitle: { fontSize: 'var(--sb-fs-sect)', fontWeight: 600, color: 'var(--sb-text)' },
      cardCount: { marginLeft: 'auto', fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)', fontVariantNumeric: 'tabular-nums' },
      kpis: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))', gap: 'var(--sb-sp-2)' },
      kpi: { background: 'var(--sb-surface)', border: '1px solid var(--sb-border)', borderRadius: 'var(--sb-radius)', padding: '8px 10px' },
      kpiV: { fontSize: 'var(--sb-fs-kpi)', fontWeight: 600, lineHeight: 1.25 },
      kpiK: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)' },
      head: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 2 },
      filterRow: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 },
      h1: { fontSize: 'var(--sb-fs-title)', fontWeight: 600, margin: 0, letterSpacing: '.01em' },
      count: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)' },
      // 召回状态做成胶囊放标题行：比单独一行更省纵向空间，也更像"开关"
      pill: {
        marginLeft: 'auto',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        border: '1px solid var(--sb-border)',
        borderRadius: 999,
        padding: '2px 8px 2px 7px',
        fontSize: 'var(--sb-fs-meta)',
        color: 'var(--sb-text-2)',
        background: 'none',
        font: 'inherit',
        cursor: 'pointer',
      },
      // 槽行：原生 button 复位成列表行，焦点环由 CSS 统一给
      slotRow: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        minWidth: 0,
        width: '100%',
        boxSizing: 'border-box',
        padding: '3px 4px 3px 8px',
        border: 0,
        borderLeft: '2px solid var(--sb-border-soft)',
        background: 'none',
        color: 'inherit',
        font: 'inherit',
        textAlign: 'left',
        cursor: 'pointer',
        borderRadius: 4,
      },
      slotRowOpen: { background: 'var(--sb-surface-2)', borderLeftColor: 'var(--sb-accent)' },
      // 分数条：长度编码分数（位置/长度比颜色准），宽度只占 34px
      scoreTrack: { width: 34, height: 3, flex: 'none', background: 'var(--sb-surface-2)', borderRadius: 2, overflow: 'hidden' },
      searchWrap: { position: 'relative' },
      glass: {
        position: 'absolute',
        left: 9,
        top: 6,
        color: 'var(--sb-muted)',
        fontSize: 'var(--sb-fs-sect)',
        pointerEvents: 'none',
      },
      search: {
        height: 30,
        width: '100%',
        boxSizing: 'border-box',
        border: '1px solid var(--sb-border)',
        borderRadius: "var(--sb-radius)",
        background: 'var(--sb-surface)',
        color: 'var(--sb-text)',
        padding: '0 54px 0 26px',
        font: 'inherit',
        fontSize: 'var(--sb-fs-body)',
        outline: 'none',
      },
      kbd: {
        position: 'absolute',
        right: 8,
        top: 7,
        fontSize: 'var(--sb-fs-meta)',
        color: 'var(--sb-muted)',
        border: '1px solid var(--sb-border)',
        borderRadius: 4,
        padding: '0 4px',
        lineHeight: '15px',
      },
      hits: { display: 'flex', flexDirection: 'column', gap: 1, margin: '2px 0 0' },
      ghost: {
        border: 0,
        background: 'none',
        color: 'var(--sb-muted)',
        font: 'inherit',
        fontSize: 'var(--sb-fs-meta)',
        padding: '4px 6px',
        borderRadius: "var(--sb-radius-sm)",
        cursor: 'pointer',
      },
      input: {
        height: 28,
        width: '100%',
        boxSizing: 'border-box',
        border: '1px solid var(--sb-border)',
        borderRadius: "var(--sb-radius-sm)",
        background: 'transparent',
        color: 'var(--sb-text)',
        padding: '0 9px',
        font: 'inherit',
        fontSize: 'var(--sb-fs-body)',
      },
      dim: { color: 'var(--sb-muted)' },
      meta: {
        fontSize: 'var(--sb-fs-body)',
        color: 'var(--sb-muted)',
        fontVariantNumeric: 'tabular-nums',
      },
      askRow: {
        display: 'grid',
        gridTemplateColumns: 'auto 1fr auto',
        alignItems: 'center',
        gap: 7,
        width: '100%',
        boxSizing: 'border-box',
        textAlign: 'left',
        border: 0,
        background: 'none',
        padding: '5px 7px',
        minHeight: 28,
        borderRadius: "var(--sb-radius-sm)",
        cursor: 'pointer',
        font: 'inherit',
        color: 'inherit',
      },
      // 来源信号：亮绿 = 本项目实测，灰 = 论文档案。整块面板只有这一处用强调色。
      sig: (measured) => ({ width: 5, height: 5, borderRadius: '50%', background: measured ? 'var(--sb-ok)' : 'var(--sb-muted)', flex: 'none' }),
      typeTag: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)', letterSpacing: '.02em' },
      bodyCard: {
        margin: '2px 0 8px 14px',
        padding: '8px 10px',
        borderLeft: '2px solid var(--sb-ok)',
        background: 'var(--sb-surface)',
        borderRadius: '0 6px 6px 0',
        fontSize: 'var(--sb-fs-body)',
        lineHeight: 1.7,
        color: 'var(--sb-text-2)',
        whiteSpace: 'pre-wrap',
        maxHeight: 190,
        overflow: 'auto',
      },
      src: { marginTop: 6, fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)' },
      relatedChip: {
        border: '1px solid var(--sb-border)',
        background: 'none',
        color: 'var(--sb-text-2)',
        font: 'inherit',
        fontSize: 'var(--sb-fs-meta)',
        padding: '1px 7px',
        borderRadius: 999,
        cursor: 'pointer',
        maxWidth: '100%',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      },
      instr: {
        margin: 0,
        border: '1px solid var(--sb-border)',
        borderRadius: 'var(--sb-radius)',
        padding: 'var(--sb-card-pad)',
        background: 'var(--sb-surface)',
      },
      instrBar: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 },
      instrBarBtn: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        width: '100%',
        border: 0,
        background: 'none',
        color: 'var(--sb-text)',
        font: 'inherit',
        fontSize: 'var(--sb-fs-body)',
        padding: 0,
        cursor: 'pointer',
        textAlign: 'left',
      },
      instrGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 },
      cellK: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)', letterSpacing: '.03em' },
      cellV: { fontSize: 'var(--sb-fs-sect)', lineHeight: '1.4', fontVariantNumeric: 'tabular-nums' },
      cellU: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)' },
      score: { marginTop: 6, fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)' },
      pre: {
        whiteSpace: 'pre-wrap',
        margin: '4px 0 2px',
        fontSize: 'var(--sb-fs-body)',
        lineHeight: '1.7',
        color: 'var(--sb-text-2)',
        background: 'var(--sb-surface-2)',
        padding: '7px 9px',
        borderRadius: "var(--sb-radius-sm)",
        maxHeight: 260,
        overflow: 'auto',
      },
      err: { color: 'var(--sb-danger)', fontSize: 'var(--sb-fs-meta)', lineHeight: '16px' },
      pick: {
        fontSize: 'var(--sb-fs-meta)',
        fontFamily: 'inherit',
        color: 'var(--sb-text-2)',
        background: 'var(--sb-surface-2)',
        border: '1px solid var(--sb-border)',
        borderRadius: 'var(--sb-radius-sm)',
        padding: '2px 4px',
        maxWidth: 132,
      },
      // 词面对不上的提示：一行字 + 可借用的词，不做成"错误"（搜索本身没坏）
      hint: {
        margin: '6px 2px 2px',
        padding: '7px 9px',
        borderRadius: 'var(--sb-radius-sm)',
        background: 'var(--sb-surface-2)',
        color: 'var(--sb-text-2)',
        fontSize: 'var(--sb-fs-body)',
        lineHeight: '17px',
      },
      hintTag: {
        display: 'inline-block',
        marginRight: 6,
        padding: '0 4px',
        borderRadius: 4,
        background: 'var(--sb-surface)',
        color: 'var(--sb-muted)',
        fontSize: 'var(--sb-fs-meta)',
      },
      dot: (on) => ({ width: 6, height: 6, borderRadius: '50%', background: on ? 'var(--sb-ok)' : 'var(--sb-muted)', flex: 'none' }),
      // 召回：一行状态，不是按钮
      recall: {
        display: 'flex',
        alignItems: 'center',
        gap: 7,
        margin: '9px 2px 0',
        padding: 0,
        border: 0,
        background: 'none',
        color: 'var(--sb-text-2)',
        font: 'inherit',
        fontSize: 'var(--sb-fs-body)',
        cursor: 'pointer',
        textAlign: 'left',
      },
      cost: { marginLeft: 'auto', color: 'var(--sb-muted)', fontSize: 'var(--sb-fs-meta)', fontVariantNumeric: 'tabular-nums' },
      // 分区标题：只有字。分组靠间距和一条发丝线，不靠底色条。
      sec: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '2px 0',
        border: 0,
        color: 'var(--sb-text)',
        fontSize: 'var(--sb-fs-sect)',
        fontWeight: 600,
        cursor: 'pointer',
        background: 'none',
        fontFamily: 'inherit',
        width: '100%',
        textAlign: 'left',
        boxSizing: 'border-box',
      },
      secFirst: {},
      secCount: { marginLeft: 'auto', fontWeight: 500, letterSpacing: 0, fontVariantNumeric: 'tabular-nums' },
      rows: { display: 'flex', flexDirection: 'column', gap: 1, marginTop: 4 },
      row: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
        padding: '6px 8px',
        borderRadius: "var(--sb-radius-sm)",
        cursor: 'pointer',
        minWidth: 0,
        boxSizing: 'border-box',
      },
      rowBody: { minWidth: 0, flex: '1 1 auto' },
      rowTitle: {
        fontSize: 'var(--sb-fs-body)',
        fontWeight: 500,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        display: 'flex',
        alignItems: 'baseline',
        gap: 6,
      },
      meta: {
        fontSize: 'var(--sb-fs-meta)',
        color: 'var(--sb-muted)',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        marginTop: 1,
        fontVariantNumeric: 'tabular-nums',
        display: 'block',
      },
      version: {
        color: 'var(--sb-muted)',
        fontSize: 'var(--sb-fs-meta)',
        fontWeight: 400,
        flex: 'none',
        border: '1px solid var(--sb-border)',
        borderRadius: 4,
        padding: '0 4px',
        lineHeight: '14px',
      },
      // 展开：一块弱对比底的卡片
      detail: {
        margin: '2px 0 6px 18px',
        padding: '9px 10px',
        background: 'var(--sb-surface)',
        borderRadius: "var(--sb-radius)",
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      },
      desc: { color: 'var(--sb-text-2)', fontSize: 'var(--sb-fs-meta)', lineHeight: 1.5, marginBottom: 2 },
      concept: { display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0 },
      conceptTitle: {
        flex: '1 1 auto',
        minWidth: 0,
        fontSize: 'var(--sb-fs-meta)',
        color: 'var(--sb-text-2)',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      },
      chip: (tier) => ({
        flex: 'none',
        fontSize: 'var(--sb-fs-meta)',
        lineHeight: '16px',
        padding: '0 5px',
        borderRadius: 4,
        color: `var(--sb-tier-${tier === 'human-reviewed' ? 'human' : tier === 'machine-confirmed' ? 'machine' : 'none'})`,
        background: `var(--sb-tier-${tier === 'human-reviewed' ? 'human' : tier === 'machine-confirmed' ? 'machine' : 'none'}-soft)`,
      }),
      acts: { display: 'flex', gap: 6, marginTop: 3 },
      act: {
        border: '1px solid var(--sb-border)',
        background: 'none',
        color: 'var(--sb-text-2)',
        font: 'inherit',
        fontSize: 'var(--sb-fs-meta)',
        height: 24,
        padding: '0 9px',
        borderRadius: "var(--sb-radius-sm)",
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      },
      actPrimary: { color: 'var(--sb-link)', borderColor: 'var(--sb-link)' },
      // 「更多」菜单项：撑满、左对齐、去掉边框，和按钮同高
      menuItem: { display: 'block', width: '100%', textAlign: 'left', border: 0, background: 'none', padding: '0 8px', height: 28, lineHeight: '28px' },
      empty: { color: 'var(--sb-muted)', fontSize: 'var(--sb-fs-meta)', padding: '4px 2px 2px' },
      mono: {
        fontFamily: 'ui-monospace, monospace',
        fontSize: 'var(--sb-fs-meta)',
        opacity: 0.55,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      },
      foot: { marginTop: 18 },
      notice: {
        fontSize: 'var(--sb-fs-meta)',
        padding: '7px 9px',
        borderRadius: "var(--sb-radius-sm)",
        background: 'var(--sb-surface)',
        color: 'var(--sb-text-2)',
        whiteSpace: 'pre-wrap',
        lineHeight: '16px',
        marginTop: 10,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      },
      noticeText: { flex: '1 1 auto', minWidth: 0, whiteSpace: 'pre-wrap' },
      hit: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: "var(--sb-radius-sm)", minWidth: 0 },
      hitBody: { minWidth: 0, flex: '1 1 auto' },
      hitTitle: { fontSize: 'var(--sb-fs-body)', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      hitDesc: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      label: { fontSize: 'var(--sb-fs-meta)', fontWeight: 600, letterSpacing: '.06em', color: 'var(--sb-muted)', marginTop: 10 },
    }

    const TIER = {
      'human-reviewed': { label: '人确认', color: 'var(--sb-tier-human)' },
      'machine-confirmed': { label: '机器确认', color: 'var(--sb-tier-machine)' },
      unverified: { label: '未核实', color: 'var(--sb-tier-none)' },
    }

    // 当前库：面板里切一次，之后所有请求自动带上 `?library=`。
    // 放在模块级而不是层层传参：十几个接口都要它，传参会漏。
    let ACTIVE_LIB = ''
    try {
      ACTIVE_LIB = String(JSON.parse(window.localStorage.getItem('scribe:library') || '""') || '')
    } catch {
      ACTIVE_LIB = ''
    }
    const libParam = (path) => (ACTIVE_LIB ? path + (path.includes('?') ? '&' : '?') + 'library=' + encodeURIComponent(ACTIVE_LIB) : path)

    // 数据通道：读走 GET，写也走 GET 但必须带 x-scribe 头（跨站请求设不了自定义头）。
    const getJson = async (path) => {
      const r = await fetch(libParam(path), { headers: { 'x-scribe': '1' }, cache: 'no-store' })
      let body = null
      try {
        body = await r.json()
      } catch {
        body = null
      }
      if (!r.ok || !body || body.ok === false) throw new Error((body && body.text) || `HTTP ${r.status}`)
      return body
    }

    const postJson = async (path, body) => {
      const r = await fetch(libParam(path), {
        method: 'POST',
        headers: { 'x-scribe': '1', 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify(body),
      })
      let data = null
      try {
        data = await r.json()
      } catch {
        data = null
      }
      if (!r.ok || !data || data.ok === false) throw new Error((data && data.text) || `HTTP ${r.status}`)
      return data
    }

    const makeApi = (sessionId) => ({
      state: () => getJson(`/okf/lib?session=${encodeURIComponent(sessionId)}`),
      show: (slug) => getJson(`/okf/lib/show?slug=${encodeURIComponent(slug)}`),
      catalog: (q) => getJson(`/okf/lib/catalog?q=${encodeURIComponent(q)}`),
      act: (op, extra = '') => getJson(`/okf/lib/act?op2=${op}${extra}`),
      recall: (on) => getJson(`/okf/lib/act?op2=recall&on=${on ? 1 : 0}&session=${encodeURIComponent(sessionId)}`),
      // 面板自己的三个动作：翻库、体检（lint+来源分布）、检索质量。都不经过命令总线。
      // 带 session：影响记录要能回答"本会话翻了几次库"
      ask: (q, top = 20) => getJson(`/okf/lib/ask?q=${encodeURIComponent(q)}&top=${top}&session=${encodeURIComponent(sessionId)}`),
      concept: (key) => getJson(`/okf/lib/concept?key=${encodeURIComponent(key)}&session=${encodeURIComponent(sessionId)}`),
      check: () => getJson(`/okf/lib/check`),
      distillPreview: () => getJson(`/okf/lib/distill-preview?session=${encodeURIComponent(sessionId)}`),
      distill: (max) => getJson(`/okf/lib/distill?session=${encodeURIComponent(sessionId)}${max ? `&max=${max}` : ''}`),
      // 放宽额度：面板上就能改，不用去翻配置文件（value = 'default' 恢复默认）
      budget: (set, value) => getJson(`/okf/lib/budget?set=${encodeURIComponent(set)}&value=${encodeURIComponent(value)}`),
      distillProgress: () => getJson(`/okf/lib/distill-progress?session=${encodeURIComponent(sessionId)}`),
      evalRetrieval: (baseline) => getJson(`/okf/lib/eval${baseline ? '?baseline=1' : ''}`),
      // 会话视图的「知识库」标签页用：库构成 + 影响记录
      dashboard: () => getJson('/okf/lib/dashboard'),
      // 项目：用户只选、只按，不打命令（命令归 agent 与开发者：project.mjs）
      projects: () => getJson('/okf/lib/project?action=list'),
      projectOptions: () => getJson('/okf/lib/project?action=options'),
      projectRun: (slug) => getJson(`/okf/lib/project?action=run&slug=${encodeURIComponent(slug)}`),
      projectNew: (params) => getJson(`/okf/lib/project?action=new&${params}`),
      projectDelete: (slug) => getJson(`/okf/lib/project?action=delete&slug=${encodeURIComponent(slug)}`),
      openRun: (slug) => getJson(`/okf/lib/act?op2=open&which=run&slug=${encodeURIComponent(slug)}`),
      confirm: (kind, slug, file, all = false) =>
        getJson(
          `/okf/lib/confirm?kind=${kind}&slug=${encodeURIComponent(slug)}&file=${encodeURIComponent(file)}${all ? '&all=1' : ''}`,
        ),
      // 产物预览：策划书 / 报告 / 验收，白名单四个文件
      artifact: (project, file) =>
        getJson(`/okf/lib/artifact?project=${encodeURIComponent(project)}&file=${encodeURIComponent(file)}`),
      // 导出交付件：先让服务端写盘，再开下载地址（二进制不塞 JSON）
      exportOffice: (project) => getJson(`/okf/lib/export?project=${encodeURIComponent(project)}`),
      // 巡检：只回"跟上次比变了什么"，没变化就是空数组
      watch: () => getJson('/okf/lib/watch'),
      officeUrl: (project, file) => libParam(`/okf/lib/artifact?project=${encodeURIComponent(project)}&file=${encodeURIComponent(file)}`),
      // 报告填写：闭环最后一格，人在面板里按槽填数值与出处
      report: (slug) => getJson(`/okf/lib/report?project=${encodeURIComponent(slug)}`),
      saveReport: (slug, slots) => postJson(`/okf/lib/report?project=${encodeURIComponent(slug)}`, { slots }),
      // AI 签字：先跑对账，对账过了才允许签（证据落盘，带内容哈希）
      aiSign: (kind, slug, file, all = false) =>
        getJson(
          `/okf/lib/confirm?ai=1&kind=${kind}&slug=${encodeURIComponent(slug)}&file=${encodeURIComponent(file)}${all ? '&all=1' : ''}`,
        ),
    })

    function useLibrary(api) {
      const [state, setState] = React.useState({ status: 'loading', data: null, error: null })
      const [nonce, setNonce] = React.useState(0)
      React.useEffect(() => {
        let alive = true
        setState((s) => ({ ...s, status: s.data ? 'ready' : 'loading' }))
        api.state().then(
          (data) => alive && setState({ status: 'ready', data, error: null }),
          (e) => alive && setState({ status: 'error', data: null, error: String((e && e.message) || e) }),
        )
        return () => {
          alive = false
        }
      }, [api, nonce])
      return [state, () => setNonce((n) => n + 1)]
    }

    const matches = (row, q) =>
      !q || `${row.slug} ${row.title ?? ''} ${row.description ?? ''}`.toLowerCase().includes(q.toLowerCase())

    // 分区 = 一张卡片：标题行（可折叠）+ 内容。三处界面用同一个壳，所以不再靠发丝线分组。
    function Section({ title, count, open, onToggle, first, children }) {
      return h(
        'div',
        { style: { ...S.card, minWidth: 0 } },
        h(
          'button',
          { type: 'button', style: S.sec, onClick: onToggle, 'aria-expanded': open },
          h('span', {
            'aria-hidden': 'true',
            style: {
              width: 0,
              height: 0,
              borderLeft: '4px solid transparent',
              borderRight: '4px solid transparent',
              borderTop: '5px solid currentColor',
              opacity: 0.75,
              transform: open ? 'none' : 'rotate(-90deg)',
              transition: 'transform .12s ease',
            },
          }),
          h('span', null, title),
          h('span', { style: S.cardCount }, count),
        ),
        open ? h('div', { style: { minWidth: 0 } }, children) : null,
      )
    }

    // 一行：名字 +（条数 · 信任层）+ 版本。展开才取概念清单并给动作。
    function PackRow({ row, api, expanded, onExpand, actions, enabled, onConfirm, onAiSign }) {
      const [detail, setDetail] = React.useState(null)
      React.useEffect(() => {
        if (!expanded) return undefined
        let alive = true
        setDetail(null)
        api.show(row.slug).then(
          (d) => alive && setDetail(d),
          () => alive && setDetail({ concepts: [] }),
        )
        return () => {
          alive = false
        }
      }, [expanded, row.slug, api])

      // 只写"最有信息量"的那一档：三档全列会和标题里的数字重复，还把行撑成两行
      const tierText = Object.entries(row.tiers || {})
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 1)
        .map(([k]) => TIER[k]?.label ?? k)
        .join(' · ')

      const [openCase, setOpenCase] = React.useState(null)
      const toggleCase = async (c) => {
        if (openCase?.file === c.file) return setOpenCase(null)
        setOpenCase({ file: c.file, body: '读取中…' })
        try {
          const r = await api.concept(`${row.slug}/${c.file}`)
          setOpenCase({ file: c.file, body: String(r.body || '（正文为空）') })
        } catch (e) {
          setOpenCase({ file: c.file, body: String((e && e.message) || e) })
        }
      }

      const refreshDetail = () => api.show(row.slug).then(setDetail, () => {})
      const doConfirm = async (kind, file, all = false) => {
        const ok = await onConfirm?.(kind, file, all)
        if (ok) refreshDetail()
      }
      const doAiSign = async (kind, file, all = false) => {
        const ok = await onAiSign?.(kind, file, all)
        if (ok) refreshDetail()
      }

      return h(
        'div',
        { style: { minWidth: 0 } },
        h(
          'div',
          {
            style: { ...S.row, background: expanded ? 'var(--sb-surface)' : 'transparent' },
            onClick: onExpand,
            role: 'button',
            tabIndex: 0,
            onKeyDown: (e) => {
              if (e.key === 'Enter' || e.key === ' ') onExpand()
            },
          },
          enabled === undefined ? null : h('span', { style: { ...S.dot(enabled), marginTop: 5 } }),
          h(
            'div',
            { style: S.rowBody },
            h('div', { style: S.rowTitle }, h('span', { style: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } }, row.title || row.slug)),
            h('div', { style: S.meta }, [`${row.concepts} 概念`, tierText].filter(Boolean).join(' · ')),
          ),
        ),
        expanded
          ? h(
              'div',
              { style: S.detail },
              row.description ? h('div', { style: S.desc }, row.description) : null,
              h('div', { style: S.mono }, detail?.dir ?? '…'),
              // 展开不再倒概念清单：先交代"这个库下有哪些骨架"，再给构成数字。
              detail && (detail.blueprints ?? []).length
                ? h(
                    'div',
                    { style: { marginTop: 6 } },
                    h('div', { style: { ...S.label, marginTop: 0 } }, '蓝图'),
                    detail.blueprints.map((b) =>
                      h(
                        'div',
                        { key: b.family, style: { display: 'flex', gap: 8, alignItems: 'baseline', padding: '2px 0' }, title: b.path },
                        h('span', { style: { fontSize: 'var(--sb-fs-body)', color: 'var(--sb-text-2)' } }, b.title),
                        b.status === 'stable' || b.status === 'confirmed'
                          ? h('span', { style: { ...S.count, flex: 'none' } }, '已确认')
                          : h('span', { style: { ...S.count, flex: 'none', color: 'var(--sb-text-2)' } }, '待确认'),
                        (b.collides ?? []).length
                          ? h(
                              'span',
                              { style: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-text-2)' }, title: `族名 ${b.family} 在 ${b.collides.join('、')} 里也有` },
                              `⚠ 与 ${b.collides.join('、')} 同名`,
                            )
                          : null,
                        h('span', { style: { ...S.count, marginLeft: 'auto', flex: 'none' } }, `${b.slots.length} 槽 · ${b.impl ? `${b.impl} 件` : '没落实现'}${b.gaps.length ? ` · ${b.gaps.length} 缺` : ''}`),
                        b.status === 'stable' || b.status === 'confirmed'
                          ? null
                          : h(
                              'span',
                              { style: { display: 'flex', gap: 4, flex: 'none' } },
                              h(
                                'button',
                                {
                                  type: 'button',
                                  style: { ...S.act, flex: 'none' },
                                  title: '先对账（每槽有件、验收式可算、每槽有案例支撑），过了才签',
                                  onClick: (e) => {
                                    e.stopPropagation()
                                    doAiSign('blueprint', b.rel, true)
                                  },
                                },
                                'AI 签',
                              ),
                              h(
                                'button',
                                {
                                  type: 'button',
                                  style: { ...S.act, flex: 'none' },
                                  title: '人签：确认每个槽的不变量与验收；确认后 blueprint 才算可施工',
                                  onClick: (e) => {
                                    e.stopPropagation()
                                    doConfirm('blueprint', b.rel, true)
                                  },
                                },
                                '确认',
                              ),
                            ),
                      ),
                    ),
                  )
                : null,
              detail && (detail.cases ?? []).length
                ? h(
                    'div',
                    { style: { marginTop: 8 } },
                    h('div', { style: { ...S.label, marginTop: 0 } }, `案例 · ${detail.cases.length}`),
                    detail.cases.map((c) =>
                      h(
                        'div',
                        { key: c.file, style: { padding: '2px 0' } },
                        h(
                          'div',
                          { style: { display: 'flex', gap: 4, alignItems: 'center' } },
                          h(
                            'button',
                            {
                              type: 'button',
                              style: { ...S.slotRow, flex: '1 1 auto', borderLeftColor: openCase?.file === c.file ? 'var(--sb-accent)' : 'var(--sb-border-soft)' },
                              title: c.file,
                              'aria-expanded': openCase?.file === c.file,
                              onClick: () => toggleCase(c),
                            },
                            h('span', { style: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, c.title),
                            c.status === 'stable' || c.status === 'confirmed'
                              ? h('span', { style: { ...S.count, flex: 'none' } }, '已确认')
                              : c.status === 'broken'
                                ? h('span', { style: { ...S.count, flex: 'none' } }, '读不出')
                                : h('span', { style: { ...S.count, flex: 'none' } }, '待确认'),
                          ),
                          c.status === 'stable' || c.status === 'confirmed' || c.status === 'broken'
                            ? null
                            : h(
                                'span',
                                { style: { display: 'flex', gap: 4, flex: 'none' } },
                                h(
                                  'button',
                                  {
                                    type: 'button',
                                    style: { ...S.act, flex: 'none' },
                                    title: '先对账（数字有出处、验收式可算、失败点是真的），过了才签 ai:scribe',
                                    onClick: (e) => {
                                      e.stopPropagation()
                                      doAiSign('case', c.file)
                                    },
                                  },
                                  'AI 签',
                                ),
                                h(
                                  'button',
                                  {
                                    type: 'button',
                                    style: { ...S.act, flex: 'none' },
                                    title: '人签：确认前先核对：数字能在原文找到、失败点是真的',
                                    onClick: (e) => {
                                      e.stopPropagation()
                                      doConfirm('case', c.file)
                                    },
                                  },
                                  '确认',
                                ),
                              ),
                        ),
                        openCase?.file === c.file
                          ? h('div', { style: { ...S.bodyCard, margin: '4px 0 4px 8px' } }, openCase.body)
                          : null,
                      ),
                    ),
                  )
                : null,
              detail && !(detail.blueprints ?? []).length
                ? h('div', { style: { ...S.dim, fontSize: 'var(--sb-fs-meta)', marginTop: 6 } }, '这个库下还没有蓝图')
                : null,
              detail === null
                ? h('div', { style: S.empty }, '读库…')
                : (() => {
                    const counts = new Map()
                    for (const c of detail.concepts ?? []) counts.set(c.type, (counts.get(c.type) ?? 0) + 1)
                    const line = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(' · ')
                    return h('div', { style: { ...S.dim, fontSize: 'var(--sb-fs-meta)', marginTop: 6 } }, `构成：${line || '—'}`)
                  })(),
              h('div', { style: S.acts }, actions),
            )
          : null,
      )
    }

    function Chip({ sessionId, open }) {
      const api = React.useMemo(() => makeApi(sessionId ?? ''), [sessionId])
      const [state, reload] = useLibrary(api)
      const data = state.data
      const on = data ? data.recall.on : false
      const enabled = data ? data.packs.filter((p) => p.enabled).length : 0
      const label = state.status === 'error' ? '知识库 ?' : data ? `知识库 ${on ? '开' : '关'} · ${enabled}` : '知识库 …'
      return h(
        'div',
        { style: { display: 'inline-flex', alignItems: 'center', gap: 2 } },
        h(
          'button',
          {
            type: 'button',
            style: { ...S.ghost, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: "var(--sb-radius-sm)", color: 'var(--sb-text-2)' },
            title: on ? '召回已开：每次请求多约 57 token，点一下关掉' : '召回已关：0 token，点一下打开',
            onClick: () => data && api.recall(!on).then(reload, reload),
          },
          h('span', { style: S.dot(on) }),
          label,
        ),
        h('button', { type: 'button', style: { ...S.ghost, padding: '4px 8px', borderRadius: 6 }, title: '在右侧栏打开知识库面板', onClick: open }, '库 ›'),
      )
    }


    // 翻库：搜索框 + 就地展开正文。这是"手打 /scribe ask"的替代——
    // 侧边栏点一下不该在左边对话里留一条命令记录（那是把 UI 操作当成用户说话）。
    //
    // 三栏网格（信号 / 标题 / 类型）而不是 flex：标题长短不一也要让类型列右对齐，
    // 竖着扫一眼能比较；展开的正文带左侧强调边、缩进 14px，看得出属于上一行。
    function AskBox({ api }) {
      const [q, setQ] = React.useState('')
      const [rows, setRows] = React.useState(null)
      const [total, setTotal] = React.useState(0)
      const [busy, setBusy] = React.useState(false)
      const [err, setErr] = React.useState(null)
      // 服务端算出来的"这一问和库里的说法对不上"，直接在结果上方给一行
      const [hint, setHint] = React.useState(null)
      // 语义层有没有生效：装了可选依赖才有，没装就还是词面（不提示成错误）
      const [dense, setDense] = React.useState(null)
      const [open, setOpen] = React.useState(null)
      const inputRef = React.useRef(null)

      const run = async () => {
        const query = q.trim()
        if (!query || busy) return
        setBusy(true)
        setErr(null)
        try {
          const r = await api.ask(query, 20)
          setRows(r.rows ?? [])
          setTotal(r.total ?? 0)
          setHint(r.hint ?? null)
          setDense(r.dense ?? null)
          setOpen(null)
        } catch (e) {
          setErr(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      // 点"相关"就换到那条：不再新开一层，避免面包屑越堆越深
      const jumpTo = (key) => {
        if (!rows) return
        const found = rows.find((r) => r.key === key)
        if (found) return expand(key)
        load(key)
      }
      const load = async (key) => {
        try {
          setOpen({ key, body: '读取中…', src: key })
          const r = await api.concept(key)
          setOpen({ key, body: r.body || '（正文为空）', src: key, related: r.related ?? [] })
        } catch (e) {
          setOpen({ key, body: String((e && e.message) || e), src: key })
        }
      }

      const expand = async (key) => {
        if (open && open.key === key) return setOpen(null)
        try {
          setOpen({ key, body: '读取中…' })
          const r = await api.concept(key)
          setOpen({ key, body: r.body || '（正文为空）', src: key, related: r.related ?? [] })
        } catch (e) {
          setOpen({ key, body: String((e && e.message) || e), src: key })
        }
      }

      const short = (t) => String(t ?? '')
      const typeLabel = (t) => String(t ?? '').toUpperCase().slice(0, 4)

      return h(
        'div',
        null,
        h(
          'div',
          { style: S.searchWrap },
          h('span', { style: S.glass }, '⌕'),
          h('input', {
            ref: inputRef,
            style: S.search,
            value: q,
            placeholder: '问一句，找你记得的那条',
            onChange: (e) => setQ(e.currentTarget.value),
            onKeyDown: (e) => {
              if (e.key === 'Enter') run()
              if (e.key === 'Escape') {
                setQ('')
                setRows(null)
                setHint(null)
              }
            },
          }),
          rows && rows.length
            ? h(
                'span',
                { style: { ...S.kbd, right: 8 } },
                dense ? '语义 ' : '',
                `${rows.length}/${total}`,
              )
            : h('span', { style: S.kbd }, '回车'),
        ),
        err ? h('div', { style: S.err }, err) : null,
        hint
          ? h(
              'div',
              { style: S.hint },
              h('span', { style: S.hintTag }, '对不上'),
              hint.text,
              hint.oovCount
                ? h('div', { style: { marginTop: 4, color: 'var(--sb-muted)' } }, `库里没有：${hint.oov.join('、')}${hint.oovCount > hint.oov.length ? ' …' : ''}`)
                : null,
            )
          : null,
        rows === null
          ? null
          : rows.length === 0
            ? h('div', { style: { ...S.count, margin: '4px 2px' } }, '没找到。换个更具体的说法试试。')
            : h(
                'div',
                { style: S.hits },
                rows.map((r) =>
                  h(
                    'div',
                    { key: r.key },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'scribe-ask',
                        style: { ...S.askRow, background: open && open.key === r.key ? 'var(--sb-surface)' : 'transparent' },
                        onClick: () => expand(r.key),
                        title: r.key,
                      },
                      h('span', { style: S.sig(r.prior === 'unlikely') }),
                      h('span', { style: { minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, short(r.title)),
                      h('span', { className: 'scribe-type', style: S.typeTag }, typeLabel(r.type)),
                    ),
                    open && open.key === r.key
                      ? h(
                          'div',
                          { className: 'scribe-body', style: S.bodyCard },
                          open.body,
                          open.related && open.related.length
                            ? h(
                                'div',
                                { style: { marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 } },
                                h('span', { style: { ...S.src, width: '100%', marginTop: 0 } }, '相关'),
                                open.related.map((rel) =>
                                  h(
                                    'button',
                                    {
                                      key: rel.key,
                                      type: 'button',
                                      className: 'scribe-related',
                                      style: S.relatedChip,
                                      title: rel.key,
                                      onClick: (e) => {
                                        e.stopPropagation()
                                        jumpTo(rel.key)
                                      },
                                    },
                                    (rel.prior === 'unlikely' ? '● ' : '') + rel.title,
                                  ),
                                ),
                              )
                            : null,
                          h('div', { style: S.src }, open.src ?? ''),
                        )
                      : null,
                  ),
                ),
              ),
      )
    }


    // 蒸馏：面板里唯一"会改库"的动作。
    //
    // 为什么不是一键跑：写库有锁、有闸门、有花钱的额度，误触的代价是钱和信任。
    // 所以先给一张成本单（几段、约多少 token、今日还剩多少），确认才跑。
    // 成本单必须是**真数**：旧版按正文字数估，报"约 2,140 token"而实际花掉 124k——
    // 一个差 6 倍的预估比不给预估更坏，用户会以为自己看错了。
    // 现在每段成本取账本里的历史均值，段数由切段器算，两者相乘再加一次判重调用。
    //
    // 额度的两种失败必须在这里就能看见：额度不够时，"开始"按钮是个必然失败的操作。
    // 所以预览直接给三条出路——按装得下的段数跑、放宽额度、算了。
    // 放宽记录在库的状态目录里，不碰用户配置，面板上一键可回默认。
    function DistillAction({ api, onDone }) {
      const [phase, setPhase] = React.useState('idle') // idle | confirm | running | done
      const [preview, setPreview] = React.useState(null)
      const [progress, setProgress] = React.useState(null)
      const [text, setText] = React.useState('')
      const [err, setErr] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const timer = React.useRef(null)

      React.useEffect(() => () => timer.current && clearInterval(timer.current), [])

      // 进面板就先算一遍成本（纯本地：切段 + 读账本，不调模型）。
      // 这样按钮旁边那句提示是当下的，而不是上次点开时留下的。
      React.useEffect(() => {
        let alive = true
        api.distillPreview().then(
          (p) => alive && setPreview(p),
          () => {}, // 没有活着的 agent 就算了：点按钮时还会再报一次
        )
        return () => {
          alive = false
        }
      }, [api])

      const tk = (n) => {
        const v = Number(n) || 0
        if (v < 1000) return String(v)
        if (v < 1_000_000) return `${(v / 1000).toFixed(1)}k`
        return `${(v / 1_000_000).toFixed(2)}M`
      }

      const open = async () => {
        setErr(null)
        setText('')
        try {
          setPreview(await api.distillPreview())
          setPhase('confirm')
        } catch (e) {
          setErr(String((e && e.message) || e))
        }
      }

      const start = async (max) => {
        setPhase('running')
        setProgress(null)
        setErr(null)
        timer.current = setInterval(async () => {
          try {
            const p = await api.distillProgress()
            if (p.progress) setProgress(p.progress)
          } catch { /* 进度查不到不影响结果 */ }
        }, 2000)
        try {
          const r = await api.distill(max)
          setText(r.text || '完成')
          setPhase('done')
          onDone?.()
        } catch (e) {
          // 跑不起来也要把成本单重新算一遍：额度、段数可能已经变了
          setErr(String((e && e.message) || e))
          setPhase('done')
          try {
            setPreview(await api.distillPreview())
          } catch { /* 还是算不出来就只留错误信息 */ }
        } finally {
          clearInterval(timer.current)
          timer.current = null
        }
      }

      const raise = async (which, value) => {
        if (busy) return
        setBusy(true)
        setErr(null)
        try {
          await api.budget(which, value)
          setPreview(await api.distillPreview())
        } catch (e) {
          setErr(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      const cancel = () => {
        clearInterval(timer.current)
        timer.current = null
        setPhase('idle')
        setProgress(null)
        setText('')
        setErr(null)
      }

      const btn = (label, onClick, primary) =>
        h(
          'button',
          {
            type: 'button',
            disabled: busy,
            style: {
              ...S.ghost,
              ...(primary ? { border: '1px solid var(--sb-border)', borderRadius: "var(--sb-radius-sm)", padding: '3px 9px', color: 'var(--sb-text)' } : null),
            },
            onClick,
          },
          label,
        )

      const b = (preview && preview.budget) || {}
      const dayCap = Number(b.cap) || 0
      const runCap = Number(b.runCap) || 0
      const blocked = preview && preview.blocked
      const fit = preview ? Math.min(preview.fit ?? preview.segments ?? 0, preview.segments ?? 0) : 0
      const fits = preview && preview.segments > 0 && !blocked && fit >= preview.segments
      const partialFit = preview && preview.segments > 0 && !blocked && fit < preview.segments
      const need = (preview && preview.estTokens) || 0
      const suggestDay = (preview && preview.suggest && preview.suggest.day) || 0

      // 额度那一行：只在真花过钱或真设了上限时出现，别在空库里摆一堆 0
      const budgetLine = preview
        ? dayCap > 0
          ? `今日已用 ${tk(b.used)} / ${tk(dayCap)}`
          : `今日已用 ${tk(b.used)}（未设上限）`
        : ''

      const capHint =
        preview && b.override && (b.override.day != null || b.override.run != null)
          ? h(
              'div',
              { style: { ...S.cellK, marginTop: 4 } },
              `上限被手动改过：今日 ${dayCap > 0 ? tk(dayCap) : '不限'} · 单次 ${runCap > 0 ? tk(runCap) : '不限'}`,
              h(
                'button',
                {
                  type: 'button',
                  style: { ...S.ghost, marginLeft: 6, padding: '0 4px' },
                  disabled: busy,
                  onClick: () => raise(b.override.day != null ? 'day' : 'run', 'default'),
                },
                '恢复默认',
              ),
            )
          : null

      const idleHint = !preview
        ? '增量，不动历史'
        : preview.segments === 0
          ? '没有新消息'
          : blocked
            ? blocked === 'day'
              ? '今日额度已满'
              : '单次额度不够'
            : `${preview.segments} 段 · 约 ${tk(preview.estTokens)} token`

      return h(
        'div',
        { style: { margin: '2px 0 8px' } },
        phase === 'idle'
          ? h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 8 } },
              btn('蒸馏本会话', open, true),
              h('span', { style: { ...S.count } }, idleHint),
            )
          : null,

        // 成本单
        phase === 'confirm' && preview
          ? h(
              'div',
              { style: S.instr },
              h(
                'div',
                { style: { ...S.cellK, marginBottom: 4 } },
                blocked ? '现在跑不了' : '这次会处理',
              ),
              h(
                'div',
                { style: { fontSize: 'var(--sb-fs-body)', lineHeight: '17px' } },
                preview.segments === 0
                  ? '没有新消息了。'
                  : `${preview.segments} 段 · 约 ${tk(preview.estTokens)} token（每段约 ${tk(preview.perCall)}）`,
                preview.segments > 0 && budgetLine ? h('div', null, budgetLine) : null,
                partialFit
                  ? h(
                      'div',
                      { style: { color: 'var(--sb-text-2)' } },
                      `这个额度只装得下前 ${fit} 段；再点一次能接着往下跑。`,
                    )
                  : null,
                blocked === 'day'
                  ? h(
                      'div',
                      { style: { color: 'var(--sb-text-2)' } },
                      `今日额度用完了。放宽到 ${tk(suggestDay)} 就能跑这一次。`,
                    )
                  : null,
                blocked === 'run'
                  ? h(
                      'div',
                      { style: { color: 'var(--sb-text-2)' } },
                      `单次运行上限 ${tk(runCap)} 装不下 1 段（约 ${tk((preview.perCall || 0) * 2)}）。`,
                    )
                  : null,
              ),
              capHint,
              h(
                'div',
                { style: { display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap' } },
                blocked === 'day'
                  ? btn('放 宽 今 日 上 限', () => raise('day', suggestDay), true)
                  : null,
                blocked === 'run'
                  ? btn('放宽单次上限', () => raise('run', (preview.suggest && preview.suggest.run) || 0), true)
                  : null,
                !blocked && preview.segments > 0 && fits ? btn('开始', () => start(0), true) : null,
                !blocked && partialFit ? btn(`只跑前 ${fit} 段`, () => start(fit), true) : null,
                !blocked && partialFit && dayCap > 0
                  ? btn(`放宽到 ${tk(suggestDay)}`, () => raise('day', suggestDay), false)
                  : null,
                btn('取消', cancel),
              ),
            )
          : null,

        phase === 'running'
          ? h(
              'div',
              { style: S.instr },
              h('div', { style: { fontSize: 12.5 } }, progress ? `正在抽取：第 ${progress.segment}/${progress.of} 段` : '正在读取消息…'),
              h('div', { style: { ...S.cellK, marginTop: 4 } }, '跑完的段立刻落盘；中途关掉面板不影响已在跑的段'),
              h('div', { style: { marginTop: 6 } }, btn('隐藏进度', cancel)),
            )
          : null,

        // 结果：部分完成不是失败，说清楚"写了什么、还差多少、再点一下继续"
        phase === 'done'
          ? h(
              'div',
              { style: S.instr },
              h('div', { style: { fontSize: 12.5 } }, text || '完成'),
              err ? h('div', { style: { ...S.err, marginTop: 4 } }, err) : null,
              h(
                'div',
                { style: { marginTop: 6, display: 'flex', gap: 10 } },
                preview && preview.segments > 0 ? btn('继续', open, true) : null,
                btn('知道了', cancel, !(preview && preview.segments > 0)),
              ),
            )
          : null,

        err && phase !== 'done' ? h('div', { style: S.err }, err) : null,
      )
    }

    // 仪表卡    // 体检收进一个可折叠条目：默认只露一行摘要（"库体检 · 0 错 · 4 警"），
    // 点开才出按钮和三个数字。低频动作不该常驻占纵向空间（渐进披露）。
    function HealthBar({ api, recallOn, onToggleRecall }) {
      const [open, setOpen] = React.useState(false)
      const [check, setCheck] = React.useState(null)
      const [evalRes, setEvalRes] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [err, setErr] = React.useState(null)

      const load = async (which) => {
        if (busy) return
        setBusy(true)
        setErr(null)
        try {
          if (which === 'check') setCheck(await api.check())
          else setEvalRes(await api.evalRetrieval(false))
        } catch (e) {
          setErr(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—')
      const g = evalRes && evalRes.groups ? evalRes.groups : null
      const summary = check ? `${check.fail} 错 · ${check.warn} 警 · 实测 ${check.prior.unlikely}/${check.concepts}` : '未检查'
      const cell = (k, v, u) =>
        h('div', null, h('div', { style: S.cellK }, k), h('div', { style: S.cellV }, v, u ? h('span', { style: S.cellU }, u) : null))

      return h(
        'div',
        { style: S.instr },
        h(
          'button',
          {
            type: 'button',
            style: S.instrBarBtn,
            onClick: () => {
              setOpen((x) => !x)
              if (!open && !check) load('check')
            },
            'aria-expanded': open,
          },
          h('span', { style: { fontWeight: 500 } }, '库体检'),
          h('span', { style: { ...S.cellK, marginLeft: 8 } }, summary),
          h('span', { style: { flex: 1 } }),
          recallOn === undefined
            ? null
            : h(
                'span',
                {
                  role: 'button',
                  tabIndex: 0,
                  style: S.pill,
                  title: recallOn ? '点一下关掉：本会话不再花这段 token' : '点一下打开：每次请求多约 57 token',
                  onClick: (e) => {
                    e.stopPropagation()
                    onToggleRecall()
                  },
                  onKeyDown: (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.stopPropagation()
                      onToggleRecall()
                    }
                  },
                },
                h('span', { style: S.sig(recallOn) }),
                `召回${recallOn ? '开 · 57 tkn' : '关'}`,
              ),
          h('span', { style: { ...S.cellK, marginLeft: 4 } }, open ? '▾' : '▸'),
        ),
        open
          ? h(
              'div',
              { style: { marginTop: 8 } },
              h(
                'div',
                { style: { display: 'flex', gap: 12, marginBottom: 6 } },
                h('button', { type: 'button', style: S.ghost, disabled: busy, onClick: () => load('check') }, '重新检查'),
                h('button', { type: 'button', style: S.ghost, disabled: busy, onClick: () => load('eval') }, '检索自检'),
                h('span', { style: { flex: 1 } }),
                check ? h('span', { style: S.cellK }, `${check.packs.length} 个包`) : null,
              ),
              check
                ? h(
                    'div',
                    null,
                    h(
                      'div',
                      { style: S.instrGrid },
                      cell('错误', h('span', { style: { color: check.fail ? 'var(--sb-danger)' : 'inherit' } }, check.fail)),
                      cell('警告', h('span', { style: { color: check.warn ? 'var(--sb-warn)' : 'inherit' } }, check.warn)),
                      cell('实测占比', check.prior.unlikely, `/${check.concepts}`),
                    ),
                    check.fail
                      ? h(
                          'div',
                          { style: { ...S.err, marginTop: 6 } },
                          check.packs
                            .filter((p) => p.fail)
                            .map((p) => `${p.slug}: ${p.fail} 个错误${p.first ? ` — ${p.first}` : ''}`)
                            .join('\n'),
                        )
                      : null,
                  )
                : h('div', { style: S.cellK }, '正在检查…'),
              g
                ? h(
                    'div',
                    { style: S.score },
                    `检索命中 ${pct(g['jargon']?.top1, g['jargon']?.n)} 行话 · ${pct(g['plain']?.top1, g['plain']?.n)} 口语 · ${pct(g['plain(留出)']?.top1, g['plain(留出)']?.n)} 留出`,
                  )
                : null,
              err ? h('div', { style: S.err }, err) : null,
            )
          : null,
      )
    }

    // ---- 会话视图里的「知识库」标签页 ----
    // 这里不再自己画一遍仪表盘：标签页嵌的就是 /okf/dash 本身（同一份渲染代码、同一套设计令牌）。
    // 以前这里有一套 React 版、独立页有一套 DOM 版，两边迟早会飘——合并掉。
    const themeOf = () => {
      try {
        const m = (getComputedStyle(document.body).backgroundColor || '').match(/\d+/g)
        if (!m) return 'light'
        const [r, g, b] = m.map(Number)
        return r * 0.299 + g * 0.587 + b * 0.114 < 128 ? 'dark' : 'light'
      } catch {
        return 'light'
      }
    }

    function KnowledgeView({ sessionId }) {
      ensureTokens()
      // 监控靠"换 src"刷新：页面本身带 sandbox CSP（不透明源），页内 fetch 会被 CORS 挡掉，
      // 但导航重载是允许的——所以由宿主每 15 秒换一次 nonce，页面整页重载。
      const [nonce, setNonce] = React.useState(0)
      React.useEffect(() => {
        const t = setInterval(() => setNonce((n) => n + 1), 15000)
        return () => clearInterval(t)
      }, [])
      const src = `/okf/dash?embed=1&theme=${themeOf()}&session=${encodeURIComponent(sessionId ?? '')}&n=${nonce}`
      return h(
        'div',
        { style: { height: '100%', width: '100%', display: 'flex', minHeight: 0 } },
        h('iframe', {
          title: '知识库',
          src,
          // minHeight 兜底：宿主不保证会话视图的子容器有确定高度，没有它 iframe 可能塌成 0
          style: { border: 0, width: '100%', height: '100%', minHeight: 480, background: 'transparent', colorScheme: 'normal' },
        }),
      )
    }

    // 项目：一条从"命名"到"可施工"的路。用户在这里选库、选蓝图、按下一步；
    // 停在哪、缺什么，用文字写出来（不让人去读日志）。
    const STAGE_LABEL = { cases: '案例', blueprint: '蓝图', fill: '找填料', plan: '出策划', report: '填结果', check: '验收', done: '完成' }
    const dot = (status) => ({
      width: 8,
      height: 8,
      borderRadius: '50%',
      flex: 'none',
      border: `1.5px solid ${status === 'fail' ? 'var(--sb-danger)' : status === 'blocked' ? 'var(--sb-warn)' : 'var(--sb-border)'}`,
      background: status === 'pass' ? 'var(--sb-ok)' : status === 'fail' ? 'var(--sb-danger)' : 'transparent',
    })

    function Projects({ api, busy, setBusy, setNotice }) {
      const [list, setList] = React.useState(null)
      const [opts, setOpts] = React.useState(null)
      const [form, setForm] = React.useState(false)
      const [pack, setPack] = React.useState('')
      const [family, setFamily] = React.useState('')
      const [name, setName] = React.useState('')
      const [goal, setGoal] = React.useState('')
      const [err, setErr] = React.useState(null)
      const [projQ, setProjQ] = React.useState('')
      // 报告填写：editing 是项目 slug，draft 是 { [槽]: { valuesText, provenanceText } }
      const [editing, setEditing] = React.useState(null)
      const [draft, setDraft] = React.useState({})
      const [reportErr, setReportErr] = React.useState(null)
      const [reportOk, setReportOk] = React.useState(null)
      // 产物预览：{ slug, file, kind, text, truncated } | null
      const [viewer, setViewer] = React.useState(null)

      // 「更多」菜单：点外面收起。用 pointerdown 而不是 details 的 blur——
      // blur 会和原生 toggle 抢先后，导致"再点一次更多"收不起来。
      React.useEffect(() => {
        const onDown = (e) => {
          for (const d of document.querySelectorAll('.scribe-more[open]')) {
            if (!d.contains(e.target)) d.open = false
          }
        }
        document.addEventListener('pointerdown', onDown, true)
        return () => document.removeEventListener('pointerdown', onDown, true)
      }, [])

      const valuesToText = (values) =>
        Object.entries(values ?? {})
          .map(([k, v]) => `${k}=${v}`)
          .join('\n')
      // 判据 `unlocated_items == 0` → 占位 `unlocated_items=0`：人照着填就行，不用想变量名
      const criterionHint = (acceptance) => {
        const first = String(acceptance ?? '').split(/[；;]/)[0]?.trim() || ''
        const m = first.match(/^([A-Za-z_][\w.]*)\s*(?:==|>=|<=|!=|>|<)\s*(-?\d+(?:\.\d+)?)$/)
        return m ? `${m[1]}=${m[2]}` : 'unlocated_items=0'
      }
      const textToValues = (text) => {
        const out = {}
        for (const line of String(text ?? '').split('\n')) {
          const t = line.trim()
          if (!t) continue
          const i = t.indexOf('=')
          if (i <= 0) throw new Error(`要写成「名字=数字」：${t}`)
          const key = t.slice(0, i).trim()
          const raw = t.slice(i + 1).trim()
          const num = Number(raw)
          if (!key) throw new Error(`数值没有名字：${t}`)
          if (!Number.isFinite(num)) throw new Error(`${key} 不是数字：${raw}`)
          out[key] = num
        }
        return out
      }

      // 导出：先写盘（服务端），成功后开两个下载标签。
      // 为什么不先预览：交付件是拿去用的，预览反而多一步；内容在面板里已经看得到。
      const exportOffice = async (slug) => {
        if (busy) return
        setBusy(true)
        setNotice(null)
        try {
          const r = await api.exportOffice(slug)
          const c = r.counts ?? {}
          setNotice(`已导出 ${r.slots} 个槽（${c.pass ?? 0} 通过 · ${c.fail ?? 0} 失败 · ${c.unknown ?? 0} 未定）：${(r.files ?? []).join('、')}`)
          for (const file of r.files ?? []) window.open(api.officeUrl(slug, file), '_blank', 'noopener')
        } catch (e) {
          setNotice(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      const openArtifact = async (slug, file) => {
        if (viewer && viewer.slug === slug && viewer.file === file) {
          setViewer(null)
          return
        }
        try {
          const r = await api.artifact(slug, file)
          setViewer({ slug, file, kind: r.kind, text: r.text, truncated: r.truncated })
        } catch (e) {
          setReportErr(null)
          setNotice(String((e && e.message) || e))
          setViewer(null)
        }
      }

      const openReport = async (slug) => {
        setReportErr(null)
        setReportOk(null)
        setEditing(slug)
        setDraft({})
        try {
          const r = await api.report(slug)
          const next = {}
          for (const sl of r.slots ?? []) {
            next[sl.slot] = {
              valuesText: valuesToText(sl.values),
              provenanceText: (sl.provenance ?? []).join('\n'),
              acceptance: String(sl.acceptance ?? ''),
            }
          }
          setDraft(next)
        } catch (e) {
          setReportErr(String((e && e.message) || e))
        }
      }

      const saveReport = async (slug) => {
        setReportErr(null)
        try {
          const rows = Object.entries(draft).map(([slot, d]) => ({
            slot,
            values: textToValues(d.valuesText),
            provenance: String(d.provenanceText ?? '')
              .split('\n')
              .map((x) => x.trim())
              .filter(Boolean),
          }))
          const r = await api.saveReport(slug, rows)
          // 结果就写在表单下面：顶部提示条离按钮可能隔了一屏（用户报过"没看到提示"）
          setReportOk(r.text)
          setReportErr(null)
          load()
        } catch (e) {
          setReportErr(String((e && e.message) || e))
        }
      }

      const load = React.useCallback(() => {
        api.projects().then(
          (r) => setList(r.projects ?? []),
          (e) => setErr(String((e && e.message) || e)),
        )
      }, [api])
      React.useEffect(() => load(), [load])

      const openForm = async () => {
        setForm(true)
        setErr(null)
        try {
          // 每次都重取：刚新增的蓝图/案例要能立刻选到（以前缓存过一次就不刷新）。
          const o = await api.projectOptions()
          setOpts(o)
          const kept = (o.packs ?? []).find((p) => p.slug === pack) ?? (o.packs ?? [])[0]
          const b0 = kept && (kept.blueprints ?? []).find((b) => b.family === family)
          const b = b0 ?? (kept && (kept.blueprints ?? [])[0])
          setPack(kept ? kept.slug : '')
          setFamily(b ? b.family : '')
          setName(b ? b.title : '')
        } catch (e) {
          setErr(String((e && e.message) || e))
        }
      }

      const packs = (opts && opts.packs) || []
      const curPack = packs.find((p) => p.slug === pack)
      const blueprints = (curPack && curPack.blueprints) || []

      const pickPack = (slug) => {
        const p = packs.find((x) => x.slug === slug)
        const b = p && (p.blueprints ?? [])[0]
        setPack(slug)
        setFamily(b ? b.family : '')
        setName(b ? b.title : '')
      }

      const create = async () => {
        if (busy || !pack || !family) return
        setBusy(true)
        setErr(null)
        try {
          const qs = new URLSearchParams({ pack, family, name, goal }).toString()
          const r = await api.projectNew(qs)
          setNotice(`已建项目 ${r.slug}：${STAGE_LABEL[r.run && r.run.stage] ?? (r.run && r.run.stage) ?? ''}`)
          setForm(false)
          setGoal('')
          load()
        } catch (e) {
          setErr(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      const advance = async (slug) => {
        if (busy) return
        setBusy(true)
        setErr(null)
        try {
          const r = await api.projectRun(slug)
          const step = (r.steps ?? []).find((x) => x.status !== 'pass')
          const missing = step && step.need ? `（缺：${step.need}）` : ''
          setNotice(`推进完成，停在「${STAGE_LABEL[r.stage] ?? r.stage}」${missing}`)
          load()
        } catch (e) {
          setErr(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      const remove = async (slug) => {
        if (busy) return
        setBusy(true)
        setErr(null)
        try {
          const r = await api.projectDelete(slug)
          setNotice(r.undo ? { text: r.text, undo: r.undo } : r.text)
          load()
        } catch (e) {
          setErr(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      // 巡检：把"变了什么"放进提示条。没变化也说话——不然人不知道按钮点没点着。
      const watchProjects = async () => {
        if (busy) return
        setBusy(true)
        try {
          const r = await api.watch()
          const list = r.changes ?? []
          reload()
          setNotice(
            list.length
              ? [`巡检：${r.projects} 个项目，${list.length} 处变化`, ...list.map((c) => `· ${c.slug}：${c.text}`)].join('\n')
              : `巡检：${r.projects} 个项目，没有变化`,
          )
        } catch (e) {
          setNotice(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      const openRun = async (slug) => {
        try {
          await api.openRun(slug)
        } catch (e) {
          setErr(String((e && e.message) || e))
        }
      }

      const allRows = list ?? []
      const qq = projQ.trim().toLowerCase()
      const rows = qq
        ? allRows.filter((p) => `${p.name} ${p.family} ${p.pack} ${p.goal}`.toLowerCase().includes(qq))
        : allRows
      return h(
        'div',
        { style: { ...S.card, marginTop: 10 } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', gap: 8 } },
          h('div', { style: { ...S.label, marginTop: 0 } }, `项目${allRows.length ? ` · ${allRows.length}` : ''}`),
          h(
            'button',
            {
              type: 'button',
              style: { ...S.act, marginLeft: 'auto', flex: 'none' },
              title: '扫一遍所有项目，只报跟上一次比变了什么',
              disabled: busy,
              onClick: () => watchProjects(),
            },
            '巡检',
          ),
          h(
            'button',
            { type: 'button', style: { ...S.act, flex: 'none' }, onClick: () => (form ? setForm(false) : openForm()) },
            form ? '取消' : '新建项目',
          ),
        ),
        list === null ? h('div', { style: { ...S.dim, fontSize: 'var(--sb-fs-meta)', marginTop: 6 } }, '读项目…') : null,
        allRows.length > 3
          ? h('input', {
              style: { ...S.input, height: 26, fontSize: 'var(--sb-fs-body)', marginTop: 8 },
              value: projQ,
              placeholder: `过滤：${allRows.length} 个项目（名字 / 族 / 包）`,
              onChange: (e) => setProjQ(e.currentTarget.value),
            })
          : null,
        allRows.length && !rows.length && qq
          ? h('div', { style: { ...S.dim, fontSize: 'var(--sb-fs-meta)', marginTop: 6 } }, `没有匹配「${projQ}」的项目`)
          : null,
        list !== null && !allRows.length && !form
          ? h('div', { style: { ...S.dim, fontSize: 'var(--sb-fs-meta)', marginTop: 6 } }, '还没有项目：选一个库和它下面的蓝图，创建后自动推进到第一个需要你的地方。')
          : null,

        form
          ? h(
              'div',
              { style: { marginTop: 8 } },
              h('div', { style: S.label }, '包（蓝图住在哪个知识包）'),
              h(
                'select',
                { style: { ...S.input, height: 26, fontSize: 12 }, value: pack, onChange: (e) => pickPack(e.currentTarget.value) },
                packs.length
                  ? packs.map((p) => h('option', { key: p.slug, value: p.slug }, `${p.title}（${p.blueprints.length} 份蓝图）`))
                  : h('option', { value: '' }, '（还没有可开工的蓝图）'),
              ),
              h('div', { style: S.label }, '蓝图（一族一份）'),
              h(
                'select',
                {
                  style: { ...S.input, height: 26, fontSize: 12 },
                  value: family,
                  onChange: (e) => {
                    setFamily(e.currentTarget.value)
                    const b = blueprints.find((x) => x.family === e.currentTarget.value)
                    if (b) setName(b.title)
                  },
                },
                blueprints.length
                  ? blueprints.map((b) =>
                      h('option', { key: b.family, value: b.family }, `${b.title} · ${b.slots} 槽${b.gaps ? ` · ${b.gaps} 缺` : ''}`),
                    )
                  : h('option', { value: '' }, '先让一个库长出蓝图'),
              ),
              h('div', { style: S.label }, '项目名'),
              h('input', { style: { ...S.input, height: 26, fontSize: 12 }, value: name, onChange: (e) => setName(e.currentTarget.value) }),
              h('div', { style: S.label }, '目标（可留空）'),
              h('input', {
                style: { ...S.input, height: 26, fontSize: 12 },
                value: goal,
                placeholder: '一句话：这个项目要达成什么',
                onChange: (e) => setGoal(e.currentTarget.value),
              }),
              h(
                'button',
                { type: 'button', style: { ...S.act, ...S.actPrimary, marginTop: 8 }, disabled: busy || !pack || !family, onClick: create },
                busy ? '创建中…' : '创建并推进',
              ),
            )
          : null,

        err ? h('div', { style: { ...S.err, marginTop: 6 } }, err) : null,

        rows.map((p) => {
          const stages = p.stages ?? []
          const cur = stages.find((x) => x.status !== 'pass') ?? null
          // 动作按"常用 + 溢出"组织（Carbon OverflowMenu / 常见的 ··· 菜单做法）：
          // 主操作留在外面，其余收进「更多」；宽面板直接排开，窄面板只留前两个 + 更多。
          // 不靠固定行数，也不让按钮换行结块。
          const docActions = ([
            ['PLAN.md', '策划书'],
            ['report.json', '报告'],
            ['check.json', '验收'],
          ].concat(p.stage === 'fill' ? [['补料.md', '补料']] : [])).map(([file, label]) => ({
            key: file,
            label,
            title: `在面板里看 ${file}`,
            active: viewer?.slug === p.slug && viewer?.file === file,
            onClick: () => openArtifact(p.slug, file),
          }))
          docActions.push({
            key: 'fill-report',
            label: '填结果',
            title: '按槽填数值与出处（report.json）；填完再点推进',
            onClick: () => (editing === p.slug ? setEditing(null) : openReport(p.slug)),
          })
          const moreActions = [
            ...(['report', 'check', 'done'].includes(p.stage)
              ? [{ key: 'export', label: '导出', title: '导出交付件：Excel（验收表）+ Word（含策划书）', onClick: () => exportOffice(p.slug) }]
              : []),
            { key: 'remove', label: '删除', title: '挪进回收站，可撤销', onClick: () => remove(p.slug), danger: true },
          ]
          const menuButton = (a) =>
            h(
              'button',
              { key: a.key, type: 'button', style: { ...S.act, ...S.menuItem, ...(a.danger ? { color: 'var(--sb-danger)' } : {}) }, title: a.title, disabled: busy, onClick: a.onClick },
              a.label,
            )
          return h(
            'div',
            { key: p.slug, style: { marginTop: 10, borderTop: '1px dashed var(--sb-border-soft)', paddingTop: 8 } },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' } },
              h('span', { style: { fontSize: 'var(--sb-fs-body)', color: 'var(--sb-text-2)', fontWeight: 600 } }, p.name || p.family),
              h('span', { style: { ...S.dim, fontSize: 'var(--sb-fs-meta)' } }, `${p.pack} · ${p.family}`),
            ),
            h('div', { style: { display: 'flex', gap: 4, marginTop: 5 } }, stages.map((x) => h('span', { key: x.id, style: dot(x.status), title: `${x.label}：${x.detail || ''}` }))),
            cur
              ? h(
                  'div',
                  { style: { ...S.dim, fontSize: 'var(--sb-fs-meta)', marginTop: 4, lineHeight: '16px' } },
                  `${cur.status === 'fail' ? '✗' : '⏸'} 停在「${STAGE_LABEL[cur.id] || cur.id}」：${cur.detail || ''}`,
                  cur.need ? `　缺：${cur.need}` : '',
                )
              : h('div', { style: { ...S.dim, fontSize: 'var(--sb-fs-meta)', marginTop: 4 } }, '✓ 全部通过'),
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 7 } },
              h(
                'button',
                { type: 'button', style: { ...S.act, ...S.actPrimary }, disabled: busy || p.stage === 'done', onClick: () => advance(p.slug) },
                p.stage === 'done' ? '已完成' : '推进',
              ),
              h('button', { type: 'button', style: S.act, title: '打开 runs/<slug>：策划书、报告、验收结果都在里面', onClick: () => openRun(p.slug) }, '打开'),
              h(
                'details',
                {
                  className: 'scribe-more',
                  onKeyDown: (e) => {
                    if (e.key !== 'Escape') return
                    e.currentTarget.open = false
                    const sum = e.currentTarget.querySelector('summary')
                    if (sum) sum.focus()
                  },
                },
                h('summary', { style: { ...S.act, display: 'inline-flex', alignItems: 'center', listStyle: 'none' }, title: '更多操作' }, '更多'),
                h(
                  'div',
                  {
                    className: 'scribe-menu',
                    role: 'group',
                    'aria-label': '更多操作',
                    onClick: (e) => {
                      const d = e.currentTarget.closest('details')
                      if (d) d.open = false
                    },
                  },
                  docActions.map(menuButton),
                  moreActions.length ? h('div', { className: 'scribe-menu-sep' }) : null,
                  moreActions.map(menuButton),
                ),
              ),
            ),
            viewer && viewer.slug === p.slug
              ? (() => {
                  // check.json 能画成逐槽三态，就别再甩原始 JSON：数字对不上时人要看的是"哪个槽为什么没算"
                  let checkData = null
                  if (viewer.file === 'check.json') {
                    try {
                      const parsed = JSON.parse(viewer.text)
                      if (Array.isArray(parsed.results)) checkData = parsed
                    } catch {
                      checkData = null
                    }
                  }
                  const tone = { pass: 'var(--sb-ok)', fail: 'var(--sb-danger)', unknown: 'var(--sb-text-2)' }
                  return h(
                    'div',
                    { style: { marginTop: 8 } },
                    h(
                      'div',
                      { style: { display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 4 } },
                      h('span', { style: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-text-2)' } }, viewer.file),
                      viewer.truncated ? h('span', { style: { fontSize: 'var(--sb-fs-meta)', opacity: 0.7 } }, '（只显示前 40KB）') : null,
                    ),
                    checkData
                      ? h(
                          'div',
                          { style: { display: 'grid', gap: 3 } },
                          h(
                            'div',
                            { style: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-text-2)' } },
                            `验收：${checkData.counts?.pass ?? 0} 通过 · ${checkData.counts?.fail ?? 0} 失败 · ${checkData.counts?.unknown ?? 0} 未定`,
                          ),
                          checkData.results.map((r) =>
                            h(
                              'div',
                              { key: r.slot, style: { display: 'flex', gap: 6, alignItems: 'baseline', fontSize: 'var(--sb-fs-meta)', lineHeight: '16px' } },
                              h('span', { style: { flex: 'none', width: 10, color: tone[r.state] || 'inherit' } }, r.state === 'pass' ? '✓' : r.state === 'fail' ? '✗' : '·'),
                              h('span', { style: { flex: 'none', minWidth: 92, color: 'var(--sb-text-2)' } }, r.slot),
                              h('span', { style: { flex: 'none', fontFamily: 'ui-monospace, monospace', fontSize: 'var(--sb-fs-meta)', opacity: 0.8 } }, r.criterion),
                              h('span', { style: { flex: '1 1 auto', minWidth: 0, opacity: 0.75 } }, r.why || ''),
                              h('span', { style: { flex: 'none', fontSize: 'var(--sb-fs-meta)', color: tone[r.state] || 'inherit' } }, r.state),
                            ),
                          ),
                        )
                      : h(
                          'pre',
                          {
                            style: {
                              margin: 0,
                              maxHeight: 260,
                              overflow: 'auto',
                              fontSize: 'var(--sb-fs-meta)',
                              lineHeight: '15px',
                              fontFamily: 'ui-monospace, monospace',
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word',
                              background: 'var(--sb-surface)',
                              border: '1px solid var(--sb-border-soft)',
                              borderRadius: 6,
                              padding: '6px 8px',
                            },
                          },
                          viewer.text,
                        ),
                  )
                })()
              : null,
            editing === p.slug
              ? h(
                  'div',
                  { style: { marginTop: 8, display: 'grid', gap: 6 } },
                  h('div', { style: { ...S.dim, fontSize: 10.5 } }, '每个槽：一行一个「名字=数字」，出处一行一条。存了才进 report.json。'),
                  Object.keys(draft).length === 0
                    ? h('div', { style: S.empty }, reportErr || '读报告…')
                    : Object.entries(draft).map(([slot, d]) =>
                        h(
                          'div',
                          { key: slot },
                          h(
                            'div',
                            { style: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-text-2)', marginBottom: 2 } },
                            slot,
                            d.acceptance
                              ? h('span', { style: { marginLeft: 6, opacity: 0.75 } }, `验收：${d.acceptance}`)
                              : null,
                          ),
                          h('textarea', {
                            style: { ...S.input, height: 52, fontSize: 'var(--sb-fs-meta)', fontFamily: 'ui-monospace, monospace', resize: 'vertical' },
                            value: d.valuesText,
                            placeholder: criterionHint(d.acceptance),
                            onChange: (e) => setDraft({ ...draft, [slot]: { ...d, valuesText: e.currentTarget.value } }),
                          }),
                          h('textarea', {
                            style: { ...S.input, height: 40, fontSize: 'var(--sb-fs-meta)', fontFamily: 'ui-monospace, monospace', resize: 'vertical', marginTop: 4 },
                            value: d.provenanceText,
                            placeholder: 'inventory/a.md 第 12 行',
                            onChange: (e) => setDraft({ ...draft, [slot]: { ...d, provenanceText: e.currentTarget.value } }),
                          }),
                        ),
                      ),
                  reportErr && Object.keys(draft).length ? h('div', { style: S.err }, reportErr) : null,
                  h(
                    'div',
                    { style: { display: 'flex', gap: 6, alignItems: 'center' } },
                    h('button', { type: 'button', style: { ...S.act, ...S.actPrimary }, onClick: () => saveReport(p.slug) }, '保存'),
                    h('button', { type: 'button', style: S.act, onClick: () => setEditing(null) }, '取消'),
                    reportOk ? h('span', { style: { fontSize: 'var(--sb-fs-meta)', color: 'var(--sb-text-2)' } }, `✓ ${reportOk}`) : null,
                  ),
                )
              : null,
          )
        }),
      )
    }

    function Panel({ sessionId }) {
      const api = React.useMemo(() => makeApi(sessionId ?? ''), [sessionId])
      const [state, reload] = useLibrary(api)
      const [query, setQuery] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const [openKey, setOpenKey] = React.useState(null)
      const [sections, setSections] = React.useState({ local: true, downloads: true, packs: true, disabled: false, add: false })
      const [, setLibTick] = React.useState(0)
      const [catalogQ, setCatalogQ] = React.useState('')
      const [catalog, setCatalog] = React.useState(null)
      const [gitUrl, setGitUrl] = React.useState('')
      // 一层视图：每个视图只回答一个任务（总览 / 项目 / 检索 / 源），不再把所有卡片竖着堆完
      const [view, setView] = React.useState('overview')
      const data = state.data



      const act = async (op, extra = '') => {
        if (busy) return false
        setBusy(true)
        setNotice(null)
        try {
          const r = await api.act(op, extra)
          // 删除是可撤销的：接口把回收站 id 一起给回来，提示条上直接长出"撤销"
          setNotice(r.undo ? { text: r.text, undo: r.undo } : r.text)
          reload()
          return true
        } catch (e) {
          setNotice(String((e && e.message) || e))
          return false
        } finally {
          setBusy(false)
        }
      }

      // AI 签字：服务端先跑对账（verify.mjs），过了才写 confirmed；没过就说清哪条不过。
      const aiSignItem = async (kind, slug, file, all = false) => {
        if (busy) return false
        setBusy(true)
        setNotice(null)
        try {
          const r = await api.aiSign(kind, slug, file, all)
          setNotice(r.text)
          return true
        } catch (e) {
          setNotice(String((e && e.message) || e))
          return false
        } finally {
          setBusy(false)
        }
      }

      // 人工确认：写进文件（status + verified），不是只改界面状态。
      const confirmItem = async (kind, slug, file, all = false) => {
        if (busy) return false
        setBusy(true)
        setNotice(null)
        try {
          const r = await api.confirm(kind, slug, file, all)
          setNotice(r.text)
          return true
        } catch (e) {
          setNotice(String((e && e.message) || e))
          return false
        } finally {
          setBusy(false)
        }
      }

      // 多库时可视化地址也要带库：否则同名包会打开另一个库里的那份
      const openViz = (slug) => window.open(libParam(`/okf/viz/${encodeURIComponent(slug)}`), '_blank', 'noopener')
      // 示例包可选：装了才显示入口，纯静态渲染，不用先跑一次蒸馏、也不花 token。
      const openSample = () => window.open('/okf/sample', '_blank', 'noopener')
      const hasSample = Boolean(data && data.sample)
      const searchCatalog = async () => {
        if (busy) return
        setBusy(true)
        setNotice(null)
        try {
          setCatalog(await api.catalog(catalogQ))
        } catch (e) {
          setNotice(String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      // 顶栏报"能用的量"，不是"库容量"：停用的包不进检索，算进来只会让人对不上号
      // （面板写 1703，下面的搜索却只在 2 个在用包里找）。
      const activeTotal = data ? (data.packs ?? []).filter((p) => p.enabled).reduce((a, p) => a + (p.concepts ?? 0), 0) : null
      const stoppedTotal = data ? (data.packs ?? []).filter((p) => !p.enabled).reduce((a, p) => a + (p.concepts ?? 0), 0) : 0
      const libList = (data && data.libraries) || []
      const currentLib = libList.find((l) => l.current)?.id ?? ''
      const switchLib = (id) => {
        ACTIVE_LIB = id
        try {
          window.localStorage.setItem('scribe:library', JSON.stringify(id))
        } catch {
          /* 隐私模式下存不了，切是能切的 */
        }
        setLibTick((n) => n + 1)
        reload()
      }
      // 视图导航：计数只给"能量出来"的两个（概览=在用条数，源=在用包数），
      // 项目与检索的计数在各自组件里，不在这里编。
      const VIEWS = [
        { id: 'overview', label: '概览' },
        { id: 'projects', label: '项目' },
        { id: 'search', label: '检索' },
        { id: 'sources', label: '源' },
      ]
      const tabCount = (id) =>
        id === 'overview' ? activeTotal : id === 'sources' ? (data ? data.packs.filter((p) => p.enabled).length : null) : null
      const onTabKey = (e) => {
        const ids = VIEWS.map((v) => v.id)
        const i = ids.indexOf(view)
        let next = null
        if (e.key === 'ArrowRight') next = ids[(i + 1) % ids.length]
        else if (e.key === 'ArrowLeft') next = ids[(i + ids.length - 1) % ids.length]
        else if (e.key === 'Home') next = ids[0]
        else if (e.key === 'End') next = ids[ids.length - 1]
        if (!next) return
        e.preventDefault()
        setView(next)
        const el = document.getElementById('scribe-tab-' + next)
        if (el) el.focus()
      }
      const nav = h(
        'div',
        { className: 'scribe-nav', role: 'tablist', 'aria-label': '知识库面板分区' },
        VIEWS.map((v) => {
          const n = tabCount(v.id)
          return h(
            'button',
            {
              key: v.id,
              id: 'scribe-tab-' + v.id,
              type: 'button',
              role: 'tab',
              'aria-selected': view === v.id ? 'true' : 'false',
              'aria-controls': 'scribe-view-' + v.id,
              tabIndex: view === v.id ? 0 : -1,
              className: 'scribe-tab',
              onClick: () => setView(v.id),
              onKeyDown: onTabKey,
            },
            v.label,
            n != null ? h('span', { className: 'n', 'aria-hidden': 'true' }, n) : null,
          )
        }),
      )

      const head = h(
        'div',
        { className: 'scribe-head', style: S.head },
        h('span', { style: S.h1 }, '知识库'),
        // 多库时才出现：只有一个库的人不该多看见一个没用的下拉
        libList.length > 1
          ? h(
              'select',
              {
                style: S.pick,
                value: currentLib,
                title: '切换知识库（目录在磁盘上，切库不重启）',
                onChange: (e) => switchLib(e.currentTarget.value),
              },
              libList.map((l) => h('option', { key: l.id, value: l.id }, l.name)),
            )
          : null,
        activeTotal ? h('span', { style: S.count }, `${activeTotal} 条`) : null,
        stoppedTotal
          ? h('span', { style: { ...S.count, opacity: 0.75 }, title: '停用的包不参与检索，只有看图/翻看时才会打开' }, `· 停用 ${stoppedTotal}`)
          : null,
        h('span', { style: { flex: 1 } }),
        // 巡检角标：只在"上次巡检发现了变化"时出现，点一下重跑一次
        data && data.watch && data.watch.changes > 0
          ? h(
              'button',
              {
                type: 'button',
                style: { ...S.ghost, color: 'var(--sb-text)' },
                title: (data.watch.items ?? []).map((c) => `${c.slug}：${c.text}`).join('\n') || '上次巡检有变化',
                onClick: () => watchProjects(),
              },
              `巡检 · ${data.watch.changes}`,
            )
          : null,
        hasSample
          ? h('button', { type: 'button', style: S.ghost, title: '随插件安装的示例知识库：纯静态渲染，不花 token', onClick: openSample }, '看示例')
          : null,
        h('button', { type: 'button', style: S.ghost, title: '在文件管理器里打开库', onClick: () => act('open', '&which=lib') }, '打开'),
        h('button', { type: 'button', style: S.ghost, onClick: reload }, '刷新'),
        data ? nav : null,
      )

      // 错误状态也要给下一步：只报错不给出路，等于让人自己查（启发式：可恢复）
      if (state.status === 'error')
        return h(
          'div',
          { style: S.panel },
          head,
          h(
            'div',
            { style: { ...S.card, borderColor: 'var(--sb-danger)' } },
            h('div', { style: S.err, role: 'alert' }, state.error),
            h('button', { type: 'button', style: { ...S.act, marginTop: 8 }, onClick: reload }, '重试'),
          ),
        )
      if (!data) return h('div', { style: S.panel }, head, h('div', { style: S.dim, role: 'status' }, '读取中…'))

      const q = query.trim()
      const local = data.local.filter((r) => matches(r, q))
      const downloads = data.downloads.filter((r) => matches(r, q))
      const active = data.packs.filter((r) => r.enabled).filter((r) => matches(r, q))
      const stopped = data.packs.filter((r) => !r.enabled).filter((r) => matches(r, q))
      const on = data.recall.on
      const everythingEmpty = data.local.length + data.downloads.length + data.packs.length === 0

      const actionsFor = (row, kind) => {
        const b = [h('button', { key: 'v', type: 'button', style: { ...S.act, ...S.actPrimary }, onClick: () => openViz(row.slug) }, '看图')]
        if (kind === 'local')
          b.push(h('button', { key: 'c', type: 'button', style: S.act, disabled: busy, onClick: () => act('collect', `&slug=${encodeURIComponent(row.slug)}`) }, '收进库'))
        if (kind === 'downloads') {
          b.push(h('button', { key: 'a', type: 'button', style: S.act, disabled: busy, onClick: () => act('adopt', `&slug=${encodeURIComponent(row.slug)}`) }, '采用'))
          b.push(h('button', { key: 'd', type: 'button', style: S.act, disabled: busy, onClick: () => act('drop', `&slug=${encodeURIComponent(row.slug)}`) }, '删除'))
        }
        if (kind === 'local' || kind === 'packs')
          b.push(
            h(
              'button',
              {
                key: 'n',
                type: 'button',
                style: S.act,
                disabled: busy,
                title: '冷热对账：看笔记和包差在哪（只看不写）',
                onClick: () => act('notes', `&slug=${encodeURIComponent(row.slug)}`),
              },
              '对账',
            ),
          )
        if (kind === 'packs') b.push(h('button', { key: 'e', type: 'button', style: S.act, disabled: busy, onClick: () => act('disable', `&slug=${encodeURIComponent(row.slug)}`) }, '停用'))
        if (kind === 'disabled') b.push(h('button', { key: 'e', type: 'button', style: S.act, disabled: busy, onClick: () => act('enable', `&slug=${encodeURIComponent(row.slug)}`) }, '启用'))
        return b
      }

      const list = (rows, kind, opts = {}) => {
        if (!rows.length) return opts.empty && !q ? h('div', { style: S.empty }, opts.empty) : null
        return h(
          'div',
          { style: S.rows },
          rows.map((row) =>
            h(PackRow, {
              key: `${kind}:${row.slug}`,
              row,
              api,
              onConfirm: (k, file, all) => confirmItem(k, row.slug, file, all),
              onAiSign: (k, file, all) => aiSignItem(k, row.slug, file, all),
              enabled: opts.withDot ? row.enabled !== false : undefined,
              expanded: openKey === `${kind}:${row.slug}`,
              onExpand: () => setOpenKey((cur) => (cur === `${kind}:${row.slug}` ? null : `${kind}:${row.slug}`)),
              actions: actionsFor(row, kind),
            }),
          ),
        )
      }

      const total = data.packs.filter((p) => p.enabled).length
      const stoppedCount = data.packs.filter((p) => !p.enabled).length
      const toggle = (id) => setSections((s) => ({ ...s, [id]: !s[id] }))

      ensureCss()
      ensureTokens()

      // 首屏三格：能用的量、包数、停用的量。数字比一句话更快，且和仪表盘同一套 KPI 样式。
      const kpi = (v, k) => h('div', { style: S.kpi }, h('div', { style: S.kpiV }, v), h('div', { style: S.kpiK }, k))
      const kpis = h(
        'div',
        { style: S.kpis },
        kpi(activeTotal ?? '—', '在用条数'),
        kpi(`${total} 包`, '在用包'),
        kpi(stoppedTotal || '0', '停用条数'),
      )

      // 四个面板都保持挂载：切换视图不重置检索词、不重取项目、不丢展开行。
      // hidden 只影响可见性，读屏也会跳过（role=tabpanel 的 hidden 由浏览器直接移出无障碍树）。
      const viewPanel = (id, ...kids) =>
        h(
          'div',
          { id: 'scribe-view-' + id, role: 'tabpanel', 'aria-labelledby': 'scribe-tab-' + id, hidden: view !== id },
          ...kids,
        )

      return h(
        'div',
        { className: 'scribe-panel', style: S.panel },
        head,

        notice
          ? h(
              'div',
              { style: S.notice },
              h('span', { style: S.noticeText }, typeof notice === 'string' ? notice : notice.text),
              notice && typeof notice === 'object' && notice.undo
                ? h(
                    'button',
                    {
                      type: 'button',
                      style: S.act,
                      disabled: busy,
                      title: notice.undo.label || '撤销',
                      onClick: () => act('restore', `&id=${encodeURIComponent(notice.undo.id)}`),
                    },
                    '撤销',
                  )
                : null,
            )
          : null,

        viewPanel(
          'overview',
          kpis,
          everythingEmpty
            ? h(
                'div',
                { style: { ...S.empty, paddingTop: 12 } },
                h('div', null, '库里还没有包。'),
                h(
                  'div',
                  { style: { marginTop: 6, ...S.dim } },
                  hasSample
                    ? '可以先看示例（不花 token），或者到「源」里添加；也可以让 agent 跑一次 /scribe run。'
                    : '到「源」里添加一个包，或者让 agent 跑一次 /scribe run。',
                ),
                hasSample
                  ? h(
                      'button',
                      { type: 'button', style: { ...S.act, ...S.actPrimary, marginTop: 8 }, onClick: openSample },
                      '看示例',
                    )
                  : null,
              )
            : null,
          h(DistillAction, { key: 'distill', api, onDone: reload }),
          h(HealthBar, { key: 'health', api, recallOn: on, onToggleRecall: () => api.recall(!on).then(reload, reload) }),
        ),

        viewPanel('projects', h(Projects, { key: 'projects', api, busy, setBusy, setNotice })),

        viewPanel(
          'search',
          h('div', { key: 'askbox-card', style: S.card }, h(AskBox, { api })),
          h(
            'div',
            { style: { ...S.dim, marginTop: 2 } },
            `检索范围：${total} 个在用包、${activeTotal ?? 0} 条概念。停用的包不参与检索，只在「源」里翻看。`,
          ),
        ),

        viewPanel(
          'sources',
          h(
            'div',
            { key: 'filter', style: { marginTop: 4 } },
            // 过滤是唯一入口：给它一个名字、一个计数和一个清空键，别让人对着占位符猜
            h(
              'div',
              { style: S.filterRow },
              // 标签的通用样式带 marginTop:10（给它单独成行时用的），放进这一行会把基线压歪
              h('label', { htmlFor: 'scribe-filter', style: { ...S.label, marginTop: 0, flex: 'none' } }, '筛选'),
              h(
                'span',
                { style: { ...S.count, marginLeft: 'auto' } },
                q
                  ? `${local.length + downloads.length + active.length + stopped.length} 个匹配`
                  : `${total} 个在用`,
              ),
              q
                ? h('button', { type: 'button', style: S.ghost, onClick: () => setQuery('') }, '清空')
                : null,
            ),
            h('input', {
              id: 'scribe-filter',
              style: { ...S.input, height: 28, fontSize: 'var(--sb-fs-body)' },
              value: query,
              placeholder: '包名 / 主题 / id',
              onChange: (e) => setQuery(e.currentTarget.value),
            }),
            q && local.length + downloads.length + active.length + stopped.length === 0
              ? h(
                  'div',
                  { key: 'no-match', style: { ...S.empty, marginTop: 6 } },
                  h('span', null, `没有匹配「${q}」的包。`),
                  h('button', { type: 'button', style: { ...S.act, marginLeft: 6 }, onClick: () => setQuery('') }, '清空过滤'),
                )
              : null,
          ),

          h(Section, { title: '本地产出', count: data.local.length, open: sections.local, onToggle: () => toggle('local') },
            list(local, 'local', { empty: everythingEmpty ? null : '对话蒸馏出来的包会出现在这里' })),

          h(Section, { title: '待采用', count: data.downloads.length, open: sections.downloads, onToggle: () => toggle('downloads') },
            list(downloads, 'downloads', { empty: everythingEmpty ? null : '从目录下载的包先落这里，采用之后才进扫描范围' })),

          h(Section, { title: '在用', count: total, open: sections.packs, onToggle: () => toggle('packs') },
            list(active, 'packs', { withDot: true })),

          h(Section, { title: '停用', count: stoppedCount, open: sections.disabled, onToggle: () => toggle('disabled') },
            list(stopped, 'disabled', { withDot: true })),

          h(Section, { title: '添加源', count: '＋', open: sections.add, onToggle: () => toggle('add') },
            h(
              'div',
              { style: { display: 'flex', flexDirection: 'column' } },
              h('div', { style: { ...S.label, marginTop: 8 } }, '从目录下载'),
              h(
                'div',
                { style: { display: 'flex', gap: 6, marginTop: 5 } },
                h('input', {
                  style: S.input,
                  value: catalogQ,
                  placeholder: '关键词（留空 = 最热门）',
                  onChange: (e) => setCatalogQ(e.currentTarget.value),
                  onKeyDown: (e) => e.key === 'Enter' && searchCatalog(),
                }),
                h('button', { type: 'button', style: S.act, disabled: busy, onClick: searchCatalog }, busy ? '…' : '搜'),
              ),
              catalog
                ? h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column' } },
                    h('div', { style: { ...S.empty, paddingTop: 8 } }, `共 ${catalog.total} 个${catalog.fromCache ? '（缓存）' : ''}`),
                    catalog.rows.map((row) =>
                      h(
                        'div',
                        { key: row.slug, style: S.hit },
                        h(
                          'div',
                          { style: S.hitBody },
                          h('div', { style: S.hitTitle }, row.name, row.version ? h('span', { style: { ...S.version, marginLeft: 6 } }, `v${row.version}`) : null),
                          h('div', { style: S.hitDesc }, `${row.description || '没有描述'}${row.stars ? ` · ${row.stars}★` : ''}`),
                        ),
                        h('button', { type: 'button', style: { ...S.act, flex: 'none' }, disabled: busy, onClick: () => act('get', `&slug=${encodeURIComponent(row.slug)}`) }, '下载'),
                      ),
                    ),
                  )
                : null,

              h('div', { style: S.label }, '从 git 装入（直接进用）'),
              h(
                'div',
                { style: { display: 'flex', gap: 6, marginTop: 5 } },
                h('input', {
                  style: S.input,
                  value: gitUrl,
                  placeholder: '仓库地址 或 地址 + 子目录',
                  onChange: (e) => setGitUrl(e.currentTarget.value),
                }),
                h('button', { type: 'button', style: S.act, disabled: busy || !gitUrl.trim(), onClick: () => act('add-git', `&url=${encodeURIComponent(gitUrl)}`).then((ok) => ok && setGitUrl('')) }, '装入'),
              ),
            ),
          ),
        ),

        h('div', { style: { ...S.mono, ...S.foot } }, `${data.library} · ${total} 个在用包`),
      )
    }

    return {
      inject: ['slots', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        const open = () => {
          try {
            ctx.sidebarRight.openResource(PANEL_URI)
          } catch {
            /* 打不开就安静地失败，chip 本身仍然可用 */
          }
        }

        ctx.effect(() =>
          ctx.sidebarRightTabs.register({
            id: TAB_ID,
            kind: 'scribe',
            patterns: ['dsh-resource://scribe/**'],
            priority: 'builtin',
            canOpen: (address) => String(address).startsWith('dsh-resource://scribe/'),
            title: () => '知识库',
            icon: (size) => h(LibraryIcon, { size }),
            guide: [
              {
                id: 'library',
                order: 12,
                title: () => '知识库',
                icon: LibraryIcon,
                description: () => 'OKF 知识包：本地产出、目录下载、启用停用、看图',
              },
            ],
          }),
        )

        ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register({ name: 'sidebar.right.pane.tab', key: TAB_ID, inject: (sessionId) => ({ sessionId }) }, Panel),
        )

        ctx.slots.inject('conversation.view', () =>
          ctx.slots.register(
            {
              name: 'conversation.view',
              id: 'scribe-knowledge',
              order: 50, // 排在 对话/轨迹/上下文/编队/统计 后面
              label: () => '知识库',
              inject: (sessionId) => ({ sessionId }),
            },
            KnowledgeView,
          ),
        )

        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register({ name: 'conversation.composer.dock', id: TAB_ID, order: 5, inject: (sessionId) => ({ sessionId, open }) }, Chip),
        )
      },
    }
  },
})
