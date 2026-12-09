// 概念正文 → HTML，页面里唯一信任的 Markdown 渲染器。
//
// 这里不做"消毒"：正文里的 HTML 在解析阶段就变成文字，URL 只看协议白名单。
// 不消毒的理由是 mXSS（Heiderich et al., CCS 2013）——把"消过毒的 HTML 字符串"
// 再塞回 innerHTML，浏览器会在序列化/再解析时把它变回可执行的样子。要真正安全，
// 就别让攻击者写的 HTML 进 DOM：marked 吐出什么由我们的 renderer 决定，
// 它只产出 <p> <ul> <a> 这类固定结构，输入里的标签一律当字符。
//
// 浏览器里挂在 window.SafeMarkdown；node 测试里 eval 同一个文件，直接调 render()。
;(function (root) {
  'use strict'

  // 允许出现在 href 里的协议。data: 不在里面（它是 mXSS 的常用入口），
  // file: / vbscript: / javascript: 自然也都不在。
  const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

  function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c])
  }

  /**
   * 合格就原样返回，不合格返回空串。
   * 判断之前先去掉控制字符和空白：浏览器眼里的 `java\tscript:` 就是 `javascript:`。
   * 没有协议的（相对路径、页内锚点、//host）放行——它们换不出执行上下文。
   */
  function safeHref(href) {
    const raw = String(href ?? '').trim()
    if (!raw) return ''
    const squeezed = raw.replace(/[\u0000-\u0020\u007f]/g, '')
    if (!squeezed) return ''
    const proto = /^([a-z][a-z0-9+.-]*):/i.exec(squeezed)
    if (!proto) return raw
    return ALLOWED_PROTOCOLS.has(proto[1].toLowerCase() + ':') ? raw : ''
  }

  // marked 12 的 renderer 方法收的是字符串（href, title, text），不是 token 对象。
  // 升级 marked 到把 renderer 换成 token 参数的版本时，这三个方法要跟着改。
  function rendererFor(markedLib) {
    const r = new markedLib.Renderer()

    // 原始 HTML（块级和行内都会走到这里）当文字输出。
    r.html = (html) => escapeHtml(html)

    r.link = function (href, title, text) {
      const safe = safeHref(href)
      if (!safe) return text // 不合格的链接只留文字，不造一个点不动的锚
      const attrs = [`href="${escapeHtml(safe)}"`]
      if (title) attrs.push(`title="${escapeHtml(title)}"`)
      return `<a ${attrs.join(' ')} rel="noopener noreferrer">${text}</a>`
    }

    // 图片不落在页面里：一个别人发来的包，不该在你打开它的瞬间回连任何服务器。
    r.image = function (href, title, text) {
      const label = text || title || ''
      return `<span class="figure">[图]${label ? ' ' + escapeHtml(label) : ''}</span>`
    }

    return r
  }

  const parsers = new WeakMap()
  function parserFor(markedLib) {
    let parser = parsers.get(markedLib)
    if (!parser) {
      parser = new markedLib.Marked({ gfm: true, breaks: false, renderer: rendererFor(markedLib) })
      parsers.set(markedLib, parser)
    }
    return parser
  }

  function render(markedLib, markdown) {
    if (!markdown) return ''
    if (!markedLib || typeof markedLib.Marked !== 'function') {
      throw new Error('SafeMarkdown.render 需要 marked（v12 造型：Renderer / Marked）')
    }
    // HTML 注释在浏览器里本来就看不见，但 marked 会把它当文字渲染出来——
    // 于是正文里那些机器写的 `<!-- sim 0.14 -->` 会跑到读者眼前。先剥掉注释再解析。
    // 注释不是内容，剥掉不丢任何信息；这也是唯一一处对正文做的"预处理"。
    const cleaned = String(markdown).replace(/<!--[\s\S]*?-->/g, '')
    return parserFor(markedLib).parse(cleaned)
  }

  root.SafeMarkdown = { render, rendererFor, safeHref, escapeHtml }
})(typeof globalThis !== 'undefined' ? globalThis : this)
