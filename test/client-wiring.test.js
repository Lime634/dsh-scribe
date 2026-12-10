import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(here, '..', 'client.js'), 'utf8')

// 这条是用户报"按钮点不动"的根因：PackRow 的 onConfirm 回调体里引用了
// 外层不存在的 onConfirm，点击时抛 ReferenceError，而它在 async 里，界面只表现为没反应。
// 静态钉住：回调必须落到 Panel 里真实存在的 confirmItem。
test('面板确认按钮的接线指向真实函数，不是同名未定义标识符', () => {
  assert.match(src, /onConfirm:\s*\(k, file, all\)\s*=>\s*confirmItem\(/)
  assert.doesNotMatch(src, /onConfirm:\s*\(k, file, all\)\s*=>\s*onConfirm\(/)
  assert.match(src, /const confirmItem = async \(kind, slug, file, all = false\)/)
  assert.match(src, /confirm: \(kind, slug, file, all = false\)/)
})

// 报告表单：面板里的「填结果」必须接到真实的读写接口，别又写成不存在的名字。
test('报告表单的接线：读写接口都在，且保存走带动作头的 POST', () => {
  assert.match(src, /report: \(slug\) => getJson\(`\/okf\/lib\/report\?project=/)
  assert.match(src, /saveReport: \(slug, slots\) => postJson\(`\/okf\/lib\/report\?project=/)
  assert.match(src, /const openReport = async \(slug\) => \{/)
  assert.match(src, /const saveReport = async \(slug\) => \{/)
  assert.match(src, /onClick: \(\) => \(editing === p\.slug \? setEditing\(null\) : openReport\(p\.slug\)\)/)
  // 值必须是数字：前端先挡一道，后端还会再挡
  assert.match(src, /不是数字/)
})

// 产物预览的接线：三个按钮都指向 openArtifact，不是写死的死链
test('产物预览：策划书/报告/验收三个按钮走 openArtifact', () => {
  assert.match(src, /artifact: \(project, file\) =>/)
  assert.match(src, /const openArtifact = async \(slug, file\) => \{/)
  assert.match(src, /\['PLAN\.md', '策划书'\]/)
  assert.match(src, /\['check\.json', '验收'\]/)
  assert.match(src, /onClick: \(\) => openArtifact\(p\.slug, file\)/)
})

// 验收看三态行，不是原始 JSON：unknown 必须显示成独立状态
test('验收预览画成逐槽三态（pass/fail/unknown 分开），不再只甩 JSON', () => {
  assert.match(src, /checkData/)
  assert.match(src, /验收：\$\{checkData\.counts\?\.pass/)
  assert.match(src, /r\.state === 'pass' \? '✓' : r\.state === 'fail' \? '✗' : '·'/)
})

// 词面对不上时的提示：服务端给 hint，面板必须真去读、真去画，不能只是接口里多一个字段
test('翻库提示：面板读取 r.hint 并在结果上方画出来', () => {
  assert.match(src, /setHint\(r\.hint \?\? null\)/)
  assert.match(src, /const \[hint, setHint\] = React\.useState\(null\)/)
  assert.match(src, /hint\.oovCount/)
  assert.match(src, /对不上/)
})

// 语义层：面板要能看出"这次是混合检索"（装了可选依赖才有），不是默默换算法
test('语义层标记：面板读取 r.dense 并在结果计数旁标「语义」', () => {
  assert.match(src, /setDense\(r\.dense \?\? null\)/)
  assert.match(src, /const \[dense, setDense\] = React\.useState\(null\)/)
  assert.match(src, /dense \? '语义 ' : ''/)
})

// 多库切换：切换器写 localStorage、所有请求带 ?library=、只有一个库时不显示下拉
test('多库切换：请求统一带 library 参数，切换器只在多库时出现', () => {
  assert.match(src, /let ACTIVE_LIB = ''/)
  assert.match(src, /const libParam = \(path\) =>/)
  assert.match(src, /fetch\(libParam\(path\), \{ headers: \{ 'x-scribe': '1' \}/)
  assert.match(src, /localStorage\.setItem\('scribe:library'/)
  assert.match(src, /libList\.length > 1/)
})

// 导出交付件：按钮只在该出现的阶段出现，且写盘后开的是二进制下载地址
test('导出按钮接线：导出接口 + 下载地址 + 阶段条件', () => {
  assert.match(src, /exportOffice: \(project\) => getJson\(`\/okf\/lib\/export\?project=/)
  assert.match(src, /officeUrl: \(project, file\) => libParam\(/)
  assert.match(src, /const exportOffice = async \(slug\) => \{/)
  assert.match(src, /\['report', 'check', 'done'\]\.includes\(p\.stage\)/)
  assert.match(src, /window\.open\(api\.officeUrl\(slug, file\)/)
})

// 巡检：按钮走 /okf/lib/watch，结果写进提示条（没变化也要有反馈）
test('巡检按钮接线：走 watch 接口，提示条列出每处变化', () => {
  assert.match(src, /watch: \(\) => getJson\('\/okf\/lib\/watch'\)/)
  assert.match(src, /const watchProjects = async \(\) => \{/)
  assert.match(src, /巡检：\$\{r\.projects\} 个项目/)
  assert.match(src, /onClick: \(\) => watchProjects\(\)/)
})

// 巡检角标：只在有变化时出现，点一下重跑并刷新（读数来自 state.watch，不重扫）
test('巡检角标：读 state.watch，点它重跑巡检', () => {
  assert.match(src, /data\.watch\.changes > 0/)
  assert.match(src, /`巡检 · \$\{data\.watch\.changes\}`/)
  assert.match(src, /onClick: \(\) => watchProjects\(\)/)
})
