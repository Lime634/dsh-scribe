#!/usr/bin/env node
// 最小命令行：只做"校验一个包"。等 journal/extract 落地后再加 run。
import { lintDir } from './src/lint.js'

const [, , cmd, target] = process.argv

if (cmd !== 'lint' || !target) {
  console.error('用法: node cli.js lint <包目录>')
  process.exit(2)
}

const { findings, stats } = lintDir(target)
for (const f of findings) {
  console.log(`[${f.level}] ${f.file}: ${f.message}`)
}
const tiers = stats.tiers.reduce((acc, t) => ((acc[t] = (acc[t] ?? 0) + 1), acc), {})
console.log(
  `\n=== ${stats.fail} FAIL / ${stats.warn} WARN / ${stats.files} 文件 ===  concepts: ${stats.concepts}  ${JSON.stringify(tiers)}`,
)
process.exit(stats.fail > 0 ? 1 : 0)
