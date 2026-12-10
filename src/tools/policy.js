// 写工具的许可策略（纯函数，便于测试）。
//
// 判据不按"是不是写"分，按"能不能重算、能不能撤销、改不改知识本体"分：
//   可重算（slot-index、证据文件）→ allow
//   只新建不覆盖（plan、case 到新路径）→ allow
//   能撤销（project delete 进回收站）→ allow
//   改知识本体 / 覆盖既有文件 → ask
//
// 外部依据：SAFETY SENTRY（arXiv 2607.13594）——按类别例行打扰会把用户训练成
// 对最要紧的告警也一挥手放过；所以这里只问真正不可逆的那几件。

const WRITE_TOOLS = new Set([
  'scribe_case',
  'scribe_report',
  'scribe_build',
  'scribe_fill',
  'scribe_confirm',
  'scribe_plan',
  'scribe_project',
])

// reason 给审计，displayReason 给人看：必须写清改哪个文件、改什么、能不能撤销。
function explain(name, args) {
  if (name === 'scribe_build') {
    const fam = String(args.family ?? '?')
    return {
      reason: `scribe_build 覆盖蓝图（family=${fam}）`,
      displayReason: `会覆盖 blueprints/${fam}.md 的现有内容，原内容不可恢复。先不带 write 预览一遍再决定。`,
    }
  }
  if (name === 'scribe_confirm') {
    const file = String(args.file ?? args.family ?? '?')
    const by = String(args.by ?? 'human:?')
    return {
      reason: `scribe_confirm 签字（${file} by ${by}）`,
      displayReason: `会把 ${file} 标成 confirmed 并写入 ${by} 的签名。签名记录谁在什么时候核过；之后改正文不会自动撤回签名。`,
    }
  }
  if (name === 'scribe_case') {
    // 不说死"会新建"：输入已是 Case 时它只校验，不写；写只发生在 out 且输入是原始材料时。
    return {
      reason: 'scribe_case 处理案例文件',
      displayReason: `会处理 ${String(args.file)}；给定 out 且输入是原始材料时会新建 ${String(args.out)}（不覆盖已有文件）。骨架里的数字与失败仍要人从原文抄。`,
    }
  }
  return {
    reason: `${name} 写知识本体`,
    displayReason: `${name} 会改动知识库内容。`,
  }
}

export function preExecuteDecision(name, args = {}) {
  const a = args && typeof args === 'object' ? args : {}
  if (!WRITE_TOOLS.has(String(name))) return { kind: 'allow' }

  // 可重算 / 只读预览 / 只新建
  if (name === 'scribe_fill') return { kind: 'allow' } // 写包外 slot-index，随时可重算
  if (name === 'scribe_build' && a.write !== true) return { kind: 'allow' } // 只预览
  if (name === 'scribe_case' && !a.out) return { kind: 'allow' } // 只校验
  if (name === 'scribe_plan') return { kind: 'allow' } // 只新建目录，同名会拒绝
  // delete 进回收站、可撤销，所以也不问；真要防误删，闸门在回收站而不是弹窗。
  if (name === 'scribe_project') return { kind: 'allow' }
  // 报告写的是执行记录，不是知识本体；真正的闸是"出处必须能解析到真实文件"（工具里查），
  // 不是弹窗点一下——点一下挡不住编数字，查文件才能。
  if (name === 'scribe_report') return { kind: 'allow' }

  return { kind: 'ask', ...explain(String(name), a) }
}

export { WRITE_TOOLS }
