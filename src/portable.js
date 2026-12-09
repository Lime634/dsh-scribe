// 可交付性：一条断言写进包里，读者凭什么相信它？
//
// 答案只能有三类，别的都不算：
//   1. 一个公开 URL           —— 读者点得开
//   2. 包内的一个文件          —— 读者随着包一起拿到
//   3. 某个人自己说的          —— human:<id>，读者知道这话是谁的
//
// 仓库路径、文档名、文件名一律不算：它们是"我这里有"，不是"你那里有"。
// 这条判据不是关于真假的，所以它按条丢弃、不整段作废（见 extract.js）。

// 会话本身的描述符。它是 §5.1 允许的"读者跟不动的范围描述"，
// 不是"证据可打开"——所以它只配给用户断言，作者由 sources[].author 承担。
export const TRANSCRIPT = 'conversation transcript'

const URL_LIKE = /^(?:https?:\/\/|doi:|urn:|arxiv:)/i
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i
const HUMAN = /^human:[A-Za-z0-9._-]{1,64}$/

export const PORTABLE_KINDS = ['url', 'bundle', 'human']

function isAbsoluteish(res) {
  return res.startsWith('/') || res.startsWith('~') || /^[A-Za-z]:[\\/]/.test(res)
}

// bundleFiles: 包内相对路径的集合（如 'facts/foo.md'）
// baseDir: 概念所在目录；OKF 里资源路径既可相对包根，也可相对当前文件
// 这里只管"这个字符串是不是一种可交付的证据形状"；谁有资格用它，在 assessClaim 里判断。
export function classifyResource(resource, { bundleFiles = new Set(), baseDir = '' } = {}) {
  const res = String(resource ?? '').trim()
  if (!res) return { portable: false, kind: 'empty', reason: '没有给 resource' }

  if (HUMAN.test(res)) return { portable: true, kind: 'human', reason: null }
  if (res.toLowerCase() === TRANSCRIPT) return { portable: true, kind: 'transcript', reason: null }
  if (URL_LIKE.test(res)) return { portable: true, kind: 'url', reason: null }

  // OKF §6：路径字段以 / 开头表示"从包根算"，不是本机绝对路径。
  // 以前把它当绝对路径，于是包里合法写的 /assets/paper.pdf 一律被判"读者打不开"。
  if (res.startsWith('/')) {
    const rel = res.replace(/^\/+/, '')
    if (bundleFiles.has(rel)) return { portable: true, kind: 'bundle', reason: null }
    return { portable: false, kind: 'unportable', reason: `包内没有这个文件：${rel}` }
  }

  if (ANY_SCHEME.test(res) || isAbsoluteish(res)) {
    return { portable: false, kind: 'unportable', reason: '不是公开 URL；读者打不开本机路径或私有协议' }
  }

  const rel = res.replace(/^\.\//, '')
  const parts = rel.split('/')
  if (parts.includes('..')) {
    return { portable: false, kind: 'unportable', reason: '路径指向包外：读者拿不到' }
  }
  const alt = baseDir && baseDir !== '.' ? `${baseDir}/${rel}` : null
  if (bundleFiles.has(rel) || (alt && bundleFiles.has(alt))) {
    return { portable: true, kind: 'bundle', reason: null }
  }

  return {
    portable: false,
    kind: 'unportable',
    reason: '既不是公开 URL，也不在包里；读者手里没有这个文件',
  }
}

// URL 结尾常带标点或被括号包住，按最长的去尾版本比一次。
function trimEdges(s) {
  return String(s).replace(/^[<("'“‘【]+/, '').replace(/[)\]}>.,;:!?。，；：！？、”’】》"']+$/u, '')
}

// 出处是不是真的在材料里出现过。
// 只做格式校验等于承认"出处可以编"：任何 https:// 开头的字符串都能过闸。
export function appearsInSource(resource, sourceText) {
  if (!sourceText) return false
  const raw = String(resource ?? '').trim()
  if (!raw) return false
  const cands = [raw, trimEdges(raw)]
  return cands.some((c) => c && String(sourceText).includes(c))
}

// 一条断言最终写进 frontmatter 的 sources 条目。
// 用户的话：材料是"会话记录"（跟不动），作者是人——§5.1 的 author 就是这个用途。
// 助手的话：材料是它给的外部证据（已由闸门保证读者打得开）。
export function sourcesOf(claim, { userName = 'owner' } = {}) {
  // Agent 自己的工作结论：证据是这次会话本身（逐字引文 + 本地 ops 记录），没有外部 URL。
  if (claim?.provenance === 'work') return { id: 's1', resource: TRANSCRIPT, author: 'process:dsh-scribe' }
  if (claim?.speaker === 'user') return { id: 's1', resource: TRANSCRIPT, author: `human:${userName}` }
  const resource = String(claim?.resource ?? '').trim()
  return resource ? { id: 's1', resource } : null
}

export function assessClaim(claim, opts = {}) {
  const speaker = String(claim?.speaker ?? 'assistant')
  // 工作中得出的结论不需要外部 URL：它本身就是这次工作的产物，逐字引文就是凭据。
  // 但"闲聊/愿想/未验证的假设"（provenance=chat）连门都进不来，见 extract.js。
  if (String(claim?.provenance ?? '') === 'work' && speaker !== 'user') {
    return { portable: true, kind: 'work', reason: null, resource: TRANSCRIPT }
  }
  if (speaker === 'user') {
    // 用户自己说的话，证据就是这个人，不需要外部材料。
    // 具体是谁在落盘时才知道（metaOf 用 userName），这里不提前写死。
    return { portable: true, kind: 'transcript', reason: null, resource: null }
  }
  const resource = String(claim?.resource ?? '').trim()
  const v = classifyResource(resource, opts)
  if (!v.portable) return { ...v, resource: null }

  // human:/transcript 是"空口作证"：只有用户本人能用。
  // 不拦的话，助手写一句 resource:"human:owner" 就能装成人说的，读者一点开什么都没有。
  if (v.kind === 'human') {
    return { portable: false, kind: 'impersonation', reason: '只有用户本人能作证；助手不能把话记成"某人说的"', resource: null }
  }
  if (v.kind === 'transcript') {
    return { portable: false, kind: 'impersonation', reason: '助手不能把材料记成"会话记录"', resource: null }
  }

  // URL 必须在原文里出现过。包内文件的存在性本身就是证据，不用再查。
  const trusted = (opts.trustedResources ?? []).includes(resource)
  if (v.kind === 'url' && !trusted && !appearsInSource(resource, opts.sourceText)) {
    return {
      portable: false,
      kind: 'fabricated',
      reason: `出处在这段材料里没有出现过：${resource}`,
      resource: null,
    }
  }
  return { ...v, resource }
}

// 按条分流：能交付的留下，留不下的交给调用方记账（本地留档，不进包）。
//
// 收谁的断言，是两件事：
//   includeUserClaims（默认 false）：用户自己的观点、偏好、他提供的事实——这是**Agent 的知识库**，
//     不是人的笔记。默认不收，除非用户明确说"这条记进知识库"（claim.declared）。
//   allowAssistant（默认 true）：助手查到的资料是这座库的主体，但必须带读者点得开的出处。
export function partitionClaims(claims, opts = {}) {
  const kept = []
  const dropped = []
  for (const c of claims ?? []) {
    const speaker = String(c?.speaker ?? '')
    if (speaker === 'user' && opts.includeUserClaims === false && c?.declared !== true) {
      dropped.push({
        claim: c,
        code: 'D_USER_CLAIM',
        message: '用户自己的观点/事实默认不进 Agent 的知识库（用户明确要求记下来的才算，declared: true）',
        resource: String(c?.resource ?? ''),
      })
      continue
    }
    if (opts.allowAssistant === false && speaker !== 'user') {
      dropped.push({
        claim: c,
        code: 'D_ASSISTANT',
        message: '助手说的不进包：这个包只收用户自己的话（allowAssistant: true 才收）',
        resource: String(c?.resource ?? ''),
      })
      continue
    }
    const v = assessClaim(c, opts)
    if (v.portable) kept.push(v.resource ? { ...c, resolvedSource: v.resource } : { ...c })
    else dropped.push({ claim: c, code: 'D_UNPORTABLE', message: v.reason, resource: String(c?.resource ?? '') })
  }
  return { kept, dropped }
}
