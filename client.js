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
      .scribe-type{font-size:10px;color:var(--sb-muted);letter-spacing:.02em}
      .scribe-tag{display:inline}
      @container (max-width: 330px){
        .scribe-type{display:none}
        .scribe-tag{display:none}
        .scribe-body{font-size:12px;line-height:1.65}
      }
      @container (min-width: 440px){
        .scribe-ask{padding:6px 9px;min-height:32px}
        .scribe-meta{font-size:11.5px}
      }
      @media (prefers-reduced-motion: no-preference){
        .scribe-ask,.scribe-row{transition:background .12s ease}
      }
      /* 焦点必须可见：输入框为了去掉默认样式写了 outline:none，键盘用户靠这一条找位置 */
      .scribe-panel :is(button,a,input,summary,[tabindex]):focus-visible{
        outline:2px solid var(--sb-accent);
        outline-offset:2px;
        border-radius:4px;
      }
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
      cardTitle: { fontSize: 11, fontWeight: 600, letterSpacing: '.06em', color: 'var(--sb-muted)' },
      cardCount: { marginLeft: 'auto', fontSize: 11, color: 'var(--sb-muted)', fontVariantNumeric: 'tabular-nums' },
      kpis: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 'var(--sb-sp-2)' },
      kpi: { background: 'var(--sb-surface)', border: '1px solid var(--sb-border)', borderRadius: 'var(--sb-radius)', padding: '8px 10px' },
      kpiV: { fontSize: 13.5, fontWeight: 600, lineHeight: 1.3 },
      kpiK: { fontSize: 10.5, color: 'var(--sb-muted)' },
      head: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 2 },
      h1: { fontSize: 'var(--sb-fs-title)', fontWeight: 600, margin: 0, letterSpacing: '.01em' },
      count: { fontSize: 11, color: 'var(--sb-muted)' },
      // 召回状态做成胶囊放标题行：比单独一行更省纵向空间，也更像"开关"
      pill: {
        marginLeft: 'auto',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        border: '1px solid var(--sb-border)',
        borderRadius: 999,
        padding: '2px 8px 2px 7px',
        fontSize: 11,
        color: 'var(--sb-text-2)',
        background: 'none',
        font: 'inherit',
        cursor: 'pointer',
      },
      searchWrap: { position: 'relative' },
      glass: {
        position: 'absolute',
        left: 9,
        top: 6,
        color: 'var(--sb-muted)',
        fontSize: 13,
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
        fontSize: 12.5,
        outline: 'none',
      },
      kbd: {
        position: 'absolute',
        right: 8,
        top: 7,
        fontSize: 10.5,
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
        fontSize: 11,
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
        fontSize: 12,
      },
      dim: { color: 'var(--sb-muted)' },
      meta: {
        fontSize: 11.5,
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
      sig: (measured) => ({ width: 5, height: 5, borderRadius: '50%', background: measured ? '#3fb27a' : 'var(--sb-muted)', flex: 'none' }),
      typeTag: { fontSize: 10, color: 'var(--sb-muted)', letterSpacing: '.02em' },
      bodyCard: {
        margin: '2px 0 8px 14px',
        padding: '8px 10px',
        borderLeft: '2px solid #3fb27a',
        background: 'var(--sb-surface)',
        borderRadius: '0 6px 6px 0',
        fontSize: 12.5,
        lineHeight: 1.7,
        color: 'var(--sb-text-2)',
        whiteSpace: 'pre-wrap',
        maxHeight: 190,
        overflow: 'auto',
      },
      src: { marginTop: 6, fontSize: 10.5, color: 'var(--sb-muted)' },
      relatedChip: {
        border: '1px solid var(--sb-border)',
        background: 'none',
        color: 'var(--sb-text-2)',
        font: 'inherit',
        fontSize: 11,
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
        fontSize: 12,
        padding: 0,
        cursor: 'pointer',
        textAlign: 'left',
      },
      instrGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 },
      cellK: { fontSize: 10, color: 'var(--sb-muted)', letterSpacing: '.03em' },
      cellV: { fontSize: 13, lineHeight: '1.4', fontVariantNumeric: 'tabular-nums' },
      cellU: { fontSize: 10.5, color: 'var(--sb-muted)' },
      score: { marginTop: 6, fontSize: 11, color: 'var(--sb-muted)' },
      pre: {
        whiteSpace: 'pre-wrap',
        margin: '4px 0 2px',
        fontSize: 12.5,
        lineHeight: '1.7',
        color: 'var(--sb-text-2)',
        background: 'var(--sb-surface-2)',
        padding: '7px 9px',
        borderRadius: "var(--sb-radius-sm)",
        maxHeight: 260,
        overflow: 'auto',
      },
      err: { color: 'var(--sb-danger)', fontSize: 11, lineHeight: '16px' },
      dot: (on) => ({ width: 6, height: 6, borderRadius: '50%', background: on ? '#2f9e63' : '#9aa3b2', flex: 'none' }),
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
        fontSize: 11.5,
        cursor: 'pointer',
        textAlign: 'left',
      },
      cost: { marginLeft: 'auto', color: 'var(--sb-muted)', fontSize: 10.5, fontVariantNumeric: 'tabular-nums' },
      // 分区标题：只有字。分组靠间距和一条发丝线，不靠底色条。
      sec: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: 0,
        border: 0,
        color: 'var(--sb-muted)',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '.06em',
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
        fontSize: 12.5,
        fontWeight: 500,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        display: 'flex',
        alignItems: 'baseline',
        gap: 6,
      },
      meta: {
        fontSize: 10.5,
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
        fontSize: 10,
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
      desc: { color: 'var(--sb-text-2)', fontSize: 11, lineHeight: 1.5, marginBottom: 2 },
      concept: { display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0 },
      conceptTitle: {
        flex: '1 1 auto',
        minWidth: 0,
        fontSize: 11,
        color: 'var(--sb-text-2)',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      },
      chip: (tier) => ({
        flex: 'none',
        fontSize: 9.5,
        lineHeight: '14px',
        padding: '0 5px',
        borderRadius: 4,
        color: tier === 'human-reviewed' ? '#a78bfa' : tier === 'machine-confirmed' ? '#60a5fa' : 'var(--sb-muted)',
        background:
          tier === 'human-reviewed'
            ? 'rgba(167,139,250,.12)'
            : tier === 'machine-confirmed'
              ? 'rgba(96,165,250,.12)'
              : 'rgba(255,255,255,.05)',
      }),
      acts: { display: 'flex', gap: 6, marginTop: 3 },
      act: {
        border: '1px solid var(--sb-border)',
        background: 'none',
        color: 'var(--sb-text-2)',
        font: 'inherit',
        fontSize: 11,
        height: 24,
        padding: '0 9px',
        borderRadius: "var(--sb-radius-sm)",
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      },
      actPrimary: { color: 'var(--sb-accent)', borderColor: 'var(--sb-accent)' },
      empty: { color: 'var(--sb-muted)', fontSize: 11, padding: '4px 2px 2px' },
      mono: {
        fontFamily: 'ui-monospace, monospace',
        fontSize: 10,
        opacity: 0.55,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      },
      foot: { marginTop: 18 },
      notice: {
        fontSize: 11,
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
      hitTitle: { fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      hitDesc: { fontSize: 10.5, color: 'var(--sb-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      label: { fontSize: 10, fontWeight: 600, letterSpacing: '.06em', color: 'var(--sb-muted)', marginTop: 10 },
    }

    const TIER = {
      'human-reviewed': { label: '人确认', color: '#6d28d9' },
      'machine-confirmed': { label: '机器确认', color: '#1d4ed8' },
      unverified: { label: '未核实', color: '#64748b' },
    }

    // 数据通道：读走 GET，写也走 GET 但必须带 x-scribe 头（跨站请求设不了自定义头）。
    const getJson = async (path) => {
      const r = await fetch(path, { headers: { 'x-scribe': '1' }, cache: 'no-store' })
      let body = null
      try {
        body = await r.json()
      } catch {
        body = null
      }
      if (!r.ok || !body || body.ok === false) throw new Error((body && body.text) || `HTTP ${r.status}`)
      return body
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
      concept: (key) => getJson(`/okf/lib/concept?key=${encodeURIComponent(key)}`),
      check: () => getJson(`/okf/lib/check`),
      distillPreview: () => getJson(`/okf/lib/distill-preview?session=${encodeURIComponent(sessionId)}`),
      distill: (max) => getJson(`/okf/lib/distill?session=${encodeURIComponent(sessionId)}${max ? `&max=${max}` : ''}`),
      // 放宽额度：面板上就能改，不用去翻配置文件（value = 'default' 恢复默认）
      budget: (set, value) => getJson(`/okf/lib/budget?set=${encodeURIComponent(set)}&value=${encodeURIComponent(value)}`),
      distillProgress: () => getJson(`/okf/lib/distill-progress?session=${encodeURIComponent(sessionId)}`),
      evalRetrieval: (baseline) => getJson(`/okf/lib/eval${baseline ? '?baseline=1' : ''}`),
      // 会话视图的「知识库」标签页用：库构成 + 影响记录
      dashboard: () => getJson('/okf/lib/dashboard'),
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
    function PackRow({ row, api, expanded, onExpand, actions, enabled }) {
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
        .slice(0, 2)
        .map(([k]) => TIER[k]?.label ?? k)
        .join(' · ')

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
          row.version ? h('span', { style: S.version }, row.version) : null,
        ),
        expanded
          ? h(
              'div',
              { style: S.detail },
              row.description ? h('div', { style: S.desc }, row.description) : null,
              h('div', { style: S.mono }, detail?.dir ?? '…'),
              (detail === null ? [] : (detail.concepts ?? []).slice(0, 8)).map((c) =>
                h(
                  'div',
                  { key: c.id, style: S.concept },
                  h('span', { style: S.conceptTitle, title: c.id }, c.title),
                  h('span', { style: S.chip(c.tier) }, TIER[c.tier]?.label ?? c.tier),
                ),
              ),
              detail === null ? h('div', { style: S.empty }, '读概念清单…') : null,
              detail && (detail.concepts ?? []).length > 8
                ? h('div', { style: S.empty }, `还有 ${detail.concepts.length - 8} 条`)
                : null,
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
              }
            },
          }),
          rows && rows.length ? h('span', { style: { ...S.kbd, right: 8 } }, `${rows.length}/${total}`) : h('span', { style: S.kbd }, '回车'),
        ),
        err ? h('div', { style: S.err }, err) : null,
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
                { style: { fontSize: 12.5, lineHeight: '17px' } },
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
                      cell('警告', h('span', { style: { color: check.warn ? '#d9a03f' : 'inherit' } }, check.warn)),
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

    function Panel({ sessionId }) {
      const api = React.useMemo(() => makeApi(sessionId ?? ''), [sessionId])
      const [state, reload] = useLibrary(api)
      const [query, setQuery] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const [openKey, setOpenKey] = React.useState(null)
      const [sections, setSections] = React.useState({ local: true, downloads: true, packs: true, disabled: false, add: false })
      const [catalogQ, setCatalogQ] = React.useState('')
      const [catalog, setCatalog] = React.useState(null)
      const [gitUrl, setGitUrl] = React.useState('')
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

      const openViz = (slug) => window.open(`/okf/viz/${encodeURIComponent(slug)}`, '_blank', 'noopener')
      // 示例包随插件安装，纯静态渲染：装完不用先跑一次蒸馏、也不花 token 就能看到成品。
      const openSample = () => window.open('/okf/sample', '_blank', 'noopener')
      // 仪表盘：库的构成 + 最近"被喂进去/被查过/被读过"的记录。
      // 放独立页而不是塞进侧栏：这页要的是横向空间（缩略图、时间线、7 天柱）。
      const openDash = () => window.open('/okf/dash', '_blank', 'noopener')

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
      const head = h(
        'div',
        { style: S.head },
        h('span', { style: S.h1 }, '知识库'),
        activeTotal ? h('span', { style: S.count }, `${activeTotal} 条`) : null,
        stoppedTotal
          ? h('span', { style: { ...S.count, opacity: 0.75 }, title: '停用的包不参与检索，只有看图/翻看时才会打开' }, `· 停用 ${stoppedTotal}`)
          : null,
        h('span', { style: { flex: 1 } }),
        h('button', { type: 'button', style: S.ghost, title: '随插件的示例知识库：128 篇论文、881 条概念，不花 token', onClick: openSample }, '看示例'),
        h('button', { type: 'button', style: S.ghost, title: '在文件管理器里打开库', onClick: () => act('open', '&which=lib') }, '打开'),
        h('button', { type: 'button', style: S.ghost, onClick: reload }, '刷新'),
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
            h('div', { style: S.err }, state.error),
            h('button', { type: 'button', style: { ...S.act, marginTop: 8 }, onClick: reload }, '重试'),
          ),
        )
      if (!data) return h('div', { style: S.panel }, head, h('div', { style: S.dim }, '读取中…'))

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
              enabled: opts.withDot ? row.enabled !== false : undefined,
              expanded: openKey === `${kind}:${row.slug}`,
              onExpand: () => setOpenKey((cur) => (cur === `${kind}:${row.slug}` ? null : `${kind}:${row.slug}`)),
              actions: actionsFor(row, kind),
            }),
          ),
        )
      }

      const total = data.packs.filter((p) => p.enabled).length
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

      return h(
        'div',
        { className: 'scribe-panel', style: S.panel },
        head,
        kpis,
        h('div', { key: 'askbox-card', style: S.card }, h(AskBox, { api })),
        h(DistillAction, { key: 'distill', api, onDone: reload }),
        h(HealthBar, { key: 'health', api, recallOn: on, onToggleRecall: () => api.recall(!on).then(reload, reload) }),

        everythingEmpty
          ? h(
              'div',
              { style: { ...S.empty, paddingTop: 12 } },
              h('div', null, '库里还没有包。'),
              h(
                'div',
                { style: { marginTop: 6, ...S.dim } },
                '可以先看示例（不花 token），或者展开下面的「添加源」；也可以让 agent 跑一次 /scribe run。',
              ),
              h(
                'button',
                { type: 'button', style: { ...S.act, ...S.actPrimary, marginTop: 8 }, onClick: openSample },
                '看示例（881 条）',
              ),
            )
          : null,

        h(
          'div',
          { style: { marginTop: 14 } },
          h('input', {
            style: { ...S.input, height: 28, fontSize: 12 },
            value: query,
            placeholder: `在 ${total} 个在用包里按名字过滤`,
            onChange: (e) => setQuery(e.currentTarget.value),
          }),
        ),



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

        h(Section, { title: '本地产出', count: data.local.length, open: sections.local, onToggle: () => toggle('local'), first: true },
          list(local, 'local', { empty: everythingEmpty ? null : '对话蒸馏出来的包会出现在这里' })),

        h(Section, { title: '待采用', count: data.downloads.length, open: sections.downloads, onToggle: () => toggle('downloads') },
          list(downloads, 'downloads', { empty: everythingEmpty ? null : '从目录下载的包先落这里，采用之后才进扫描范围' })),

        h(Section, { title: '在用', count: total, open: sections.packs, onToggle: () => toggle('packs') },
          list(active, 'packs', { withDot: true })),

        h(Section, { title: '停用', count: data.packs.filter((p) => !p.enabled).length, open: sections.disabled, onToggle: () => toggle('disabled') },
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

        h('div', { style: { ...S.mono, ...S.foot } }, data.library),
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
