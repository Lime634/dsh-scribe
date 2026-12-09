import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { checkClaim, checkClaims } from '../src/quotes.js'

const PILOT = new URL('../../research/pilot/', import.meta.url)
const hasPilot = (rel) => fs.existsSync(new URL(rel, PILOT))
const read = (rel) => fs.readFileSync(new URL(rel, PILOT), 'utf8')

test('好断言要放行', () => {
  const src = '这个仓库我打算用 pnpm，别用 npm，装依赖快。'
  const r = checkClaim(
    { statement: '依赖安装用 pnpm，不用 npm。', quote: '我打算用 pnpm，别用 npm，装依赖快', speaker: 'user', certainty: 'certain' },
    src,
  )
  assert.equal(r.ok, true, JSON.stringify(r.failures))
})

test('引用对不上原文要拦', () => {
  const r = checkClaim({ statement: '依赖用 pnpm。', quote: '依赖用 cargo。', speaker: 'user' }, '这个仓库我打算用 pnpm。')
  assert.equal(r.ok, false)
  assert.equal(r.failures[0].code, 'E_QUOTE_MISS')
})

test('引用不支持断言要拦（红苹果）', () => {
  const r = checkClaim(
    { statement: '红苹果是红色的。', quote: '我们又发现了一个红苹果', speaker: 'user' },
    '我们又发现了一个红苹果',
  )
  assert.equal(r.ok, false)
  assert.equal(r.failures[0].code, 'E_QUOTE_UNSUPPORTED')
})

test('助手的话没有出处不在这里拦（那是交付问题，不是真假问题）', () => {
  const r = checkClaim(
    { statement: 'Node 18 自带 corepack。', quote: 'Node 18 自带 corepack', speaker: 'assistant' },
    'Node 18 自带 corepack，可以直接启用 pnpm。',
  )
  // 引用站得住就算过；出处由 extract 之后的 portable 闸门按条处理
  assert.equal(r.ok, true)
})

test('频率词必须有出处：两个样本推不出"偶尔"', () => {
  const src = '我们发现了一个青苹果。'
  const bad = checkClaim({ statement: '青苹果偶尔是红的。', quote: '我们发现了一个青苹果', speaker: 'user' }, src)
  assert.ok(bad.failures.some((f) => f.code === 'E_FREQ'))
})

test('确定性不许升级', () => {
  const src = '我不确定 pnpm 在 Node 18 上有没有问题，也许要留个 npm 的退路。'
  const r = checkClaim(
    { statement: '必须保留 npm 退路。', quote: '也许要留个 npm 的退路', speaker: 'user', certainty: 'certain' },
    src,
  )
  assert.ok(r.failures.some((f) => f.code === 'E_CERTAINTY'))
})

test('盲测真实输出：13 条引用逐字命中，但 4 条因"该仓库"被自足闸拦下', (t) => {
  if (!hasPilot('out/extract-a1.json')) return t.skip('真实语料（research/pilot/）不在仓库里')
  const srcA = read('transcript-a.md')
  const a1 = checkClaims(JSON.parse(read('out/extract-a1.json')).claims, srcA)
  assert.equal(a1.results.length, 4)
  assert.ok(a1.results.every((r) => !r.failures.some((f) => f.code === 'E_QUOTE_MISS')), '引用本身都是命中的')
  assert.equal(a1.rejected.length, 4, '全被自足闸拦下')
  assert.ok(a1.rejected.every((r) => r.failures.some((f) => f.code === 'E_SELF_REF')))

  const srcB = read('transcript-b.md')
  const b = checkClaims(JSON.parse(read('out/extract-b.json')).claims, srcB)
  const historyHits = b.results.filter((r) => r.failures.some((f) => f.code === 'E_HISTORY'))
  assert.ok(historyHits.length >= 1, '至少 1 条带着"改成/改为"这类变更史措辞')
})

test('英文来源同样要求自足：we / our / this paper 都算靠上下文', () => {
  const src = 'We tested it. RWKV and Mamba lag behind Transformers by large margins on Ruler. The weaker baseline was skipped.'
  const quote = 'RWKV and Mamba lag behind Transformers by large margins on Ruler.'
  const empty = { speaker: 'document', certainty: 'certain' }

  const bad = checkClaim({ ...empty, statement: 'our analysis reveals large room for improvement', quote }, src)
  assert.ok(bad.failures.some((f) => f.code === 'E_SELF_REF'), 'our 要拦')

  const paper = checkClaim({ ...empty, statement: 'this paper shows Transformers still lead on Ruler', quote }, src)
  assert.ok(paper.failures.some((f) => f.code === 'E_SELF_REF'), 'this paper 要拦')

  const ok = checkClaim({ ...empty, statement: 'RWKV and Mamba lag behind Transformers by large margins on Ruler', quote }, src)
  assert.equal(ok.failures.length, 0, '没有自指就过闸')

  const weaker = checkClaim({ ...empty, statement: 'the weaker baseline was skipped', quote: 'The weaker baseline was skipped.' }, src)
  assert.equal(weaker.failures.some((f) => f.code === 'E_SELF_REF'), false, 'were/weaker 不能被当成 we')
})

test('英文句首的指代与连接词也算靠上下文', () => {
  const src = 'Ruler expands upon the vanilla NIAH test. However, this simple retrieval test is superficial. While these models claim 32K, only four reach it.'
  const base = { speaker: 'document', certainty: 'certain' }
  for (const statement of [
    'However, this simple retrieval test is superficial.',
    'While these models claim 32K tokens, only four reach it.',
    'Moreover, Ruler introduces new task categories.',
  ]) {
    const r = checkClaim({ ...base, statement, quote: 'However, this simple retrieval test is superficial.' }, src)
    assert.ok(r.failures.some((f) => f.code === 'E_SELF_REF'), statement)
  }
  const ok = checkClaim({ ...base, statement: 'Ruler expands upon the vanilla NIAH test.', quote: 'Ruler expands upon the vanilla NIAH test.' }, src)
  assert.equal(ok.failures.some((f) => f.code === 'E_SELF_REF'), false)
})
