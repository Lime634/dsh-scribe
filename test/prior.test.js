import test from 'node:test'
import assert from 'node:assert/strict'
import { numbersOf, keywordsOf, judgePrior, parseContains, probePrompt } from '../src/prior.js'

test('numbersOf 收整数、小数和百分比，去重', () => {
  assert.deepEqual(numbersOf('翻转率 6.8%，74 条里 5 条，6.8%').sort(), ['5', '6.8%', '74'].sort())
  assert.deepEqual(numbersOf('没有数字'), [])
})

test('keywordsOf 保留二元词与英文词，丢掉单字', () => {
  const k = keywordsOf('裁判翻转率 baseline 6.8%')
  assert.ok(k.includes('裁判'))
  assert.ok(k.includes('baseline'))
  assert.ok(!k.includes('裁'))
})

test('judgePrior：数字全中且关键词过半 → 先验', () => {
  const claim = { title: '裁判翻转率基线', statement: '同配置跑两遍，74 条里 5 条翻转，翻转率 6.8%。' }
  const answer = '同配置重复跑，74 条里约 5 条判定翻转，翻转率大概 6.8%。'
  const r = judgePrior({ claim, answer })
  assert.equal(r.prior, true)
  assert.equal(r.numRate, 1)
})

test('judgePrior：数字对不上 → 非先验（哪怕主题说对了）', () => {
  const claim = { title: '裁判翻转率基线', statement: '同配置跑两遍，74 条里 5 条翻转，翻转率 6.8%。' }
  const answer = '这种翻转率一般在 5%–15% 之间。'
  const r = judgePrior({ claim, answer })
  assert.equal(r.prior, false)
})

test('judgePrior：没有数字时只看关键词命中率', () => {
  const claim = { title: '连续切块丢语义', statement: '连续切块丢语义，跨段引文会失效。' }
  assert.equal(judgePrior({ claim, answer: '连续切块丢语义，跨段引文会失效。' }).prior, true)
  assert.equal(judgePrior({ claim, answer: '不知道。' }).prior, false)
})

test('parseContains 认 yes/no 与中文', () => {
  assert.equal(parseContains('yes'), true)
  assert.equal(parseContains('no'), false)
  assert.equal(parseContains('是'), true)
  assert.equal(parseContains('不包含'), false)
  assert.equal(parseContains('??'), null)
})

test('probePrompt 不泄露结论措辞，且要求不知道就说不知道', () => {
  const p = probePrompt('裁判翻转率基线')
  assert.ok(p.includes('裁判翻转率基线'))
  assert.ok(p.includes('不知道'))
  assert.ok(!p.includes('6.8'))
})

test('priorOf：论文来源判 likely，human 判 unlikely', async () => {
  const { priorOf } = await import('../src/prior.js')
  assert.equal(priorOf([{ resource: 'https://arxiv.org/abs/2407.01489' }]), 'likely')
  assert.equal(priorOf([{ resource: 'human:lime' }]), 'unlikely')
  assert.equal(priorOf([{ resource: 'conversation transcript' }]), 'unlikely')
  assert.equal(priorOf([]), 'unknown')
  assert.equal(priorOf([{ resource: 'README.md' }]), 'unknown')
  // 混来源按"有论文就是档案"处理：宁可当档案，不要吹成实测
  assert.equal(priorOf([{ resource: 'human:lime' }, { resource: 'https://x.test/a' }]), 'likely')
})
