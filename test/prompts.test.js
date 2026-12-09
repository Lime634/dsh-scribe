import test from 'node:test'
import assert from 'node:assert/strict'
import { buildExtractPrompt, PRODUCER } from '../src/prompts.js'

const turns = [
  { seq: 1, role: 'user', text: '跑一下测试' },
  { seq: 2, role: 'tool', kind: 'tool', text: 'Error: cannot find module yaml' },
  { seq: 3, role: 'assistant', text: '少了依赖' },
]

test('工具输出在提示词里标成"工具"，不是"助手"', () => {
  const p = buildExtractPrompt({ turns })
  assert.match(p, /\[2\] 工具: Error: cannot find module yaml/)
  assert.match(p, /\[1\] 用户: 跑一下测试/)
  assert.match(p, /\[3\] 助手: 少了依赖/)
})

test('提示词明确说：工具输出只作上下文，不产出断言', () => {
  const p = buildExtractPrompt({ turns })
  assert.match(p, /不要从工具输出里抽断言/)
})

test('生产者标识与 package.json 版本一致', async () => {
  const pkg = JSON.parse(await import('node:fs').then((fs) => fs.promises.readFile(new URL('../package.json', import.meta.url), 'utf8')))
  assert.equal(PRODUCER, `dsh-scribe/${pkg.version}`)
})
