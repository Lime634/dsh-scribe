import test from 'node:test'
import assert from 'node:assert/strict'
import { diffProjects, STAGE_ORDER, refillTargets } from '../src/watch.js'

const p = (slug, stage, blocked = [], need = {}) => ({ slug, stage, blocked, need })

test('首次巡检：每个项目都算新项目', () => {
  const changes = diffProjects({}, [p('a', 'fill')])
  assert.equal(changes.length, 1)
  assert.match(changes[0].text, /新项目，停在 fill/)
})

test('阶段前进和后退都说清楚方向', () => {
  const fwd = diffProjects({ a: p('a', 'fill') }, [p('a', 'check')])
  assert.match(fwd.find((c) => c.kind === 'stage').text, /前进了/)
  const back = diffProjects({ a: p('a', 'check') }, [p('a', 'fill')])
  assert.match(back.find((c) => c.kind === 'stage').text, /退回去了/)
})

test('新缺口带上"缺什么"，不是只报门名', () => {
  const changes = diffProjects({ a: p('a', 'fill', ['fill'], {}) }, [p('a', 'fill', ['fill'], { fill: '缺 source-inventory（最高分 0.05）' })])
  const gap = changes.find((c) => c.kind === 'need')
  assert.ok(gap)
  assert.match(gap.text, /source-inventory/)
})

test('新出现和被清掉的门分开报', () => {
  const changes = diffProjects({ a: p('a', 'report', ['cases', 'blueprint']) }, [p('a', 'report', ['blueprint', 'plan'])])
  assert.ok(changes.some((c) => c.kind === 'gap' && c.text.includes('plan')))
  assert.ok(changes.some((c) => c.kind === 'cleared' && c.text.includes('cases')))
})

test('项目消失也说一句（可能是误删）', () => {
  const changes = diffProjects({ ghost: p('ghost', 'fill') }, [])
  assert.equal(changes.length, 1)
  assert.match(changes[0].text, /不见了/)
})

test('巡检失败的项目单独报 error，不假装它没变化', () => {
  const changes = diffProjects({ a: p('a', 'fill') }, [{ slug: 'a', error: 'status 跑不起来' }])
  assert.equal(changes[0].kind, 'error')
})

test('没有变化就是空数组（定时任务靠这个决定要不要打扰人）', () => {
  const snap = { a: p('a', 'check', ['blueprint'], { blueprint: '蓝图还是 draft' }) }
  assert.deepEqual(diffProjects(snap, [p('a', 'check', ['blueprint'], { blueprint: '蓝图还是 draft' })]), [])
})

test('阶段顺序表覆盖项目流程的全部阶段', () => {
  assert.deepEqual(STAGE_ORDER, ['cases', 'blueprint', 'fill', 'plan', 'report', 'check', 'done'])
})

test('只有停在 fill 的项目会被定向重跑（本地打分、幂等）', () => {
  const list = [
    { slug: 'a', stage: 'fill', blocked: ['fill'] },
    { slug: 'b', stage: 'plan', blocked: ['plan'] },
    { slug: 'c', stage: 'fill', error: '跑不起来' },
    { slug: 'd', stage: 'done', blocked: [] },
  ]
  assert.deepEqual(refillTargets(list), ['a'])
})
