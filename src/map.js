// 库地图：一段常驻摘要，告诉 agent"库在哪、里面有什么、怎么翻"。
//
// 关键改动（第 56 轮踩过）：命令里的路径必须是**本机绝对路径**，而且指向随插件安装的
// 那个脚本。以前这段文字由工作区里的 tools/pack/map.mjs 生成、用相对路径，换个目录就是
// ENOENT，于是"54 个会话里 0 次翻库"被误读成"模型不想翻"。
//
// 现在由插件自己生成：路径从插件安装位置算出来，装到哪都对。

import fs from 'node:fs'
import path from 'node:path'
import { collectDocs } from './search.js'

export function buildMapText({ lib, askPath }) {
  const docs = collectDocs(lib)
  const packs = [...new Set(docs.map((d) => d.slug))]
  const perPack = packs
    .map((p) => `${p} ${docs.filter((d) => d.slug === p).length}`)
    .sort()
    .join(' · ')
  const tally = (fn) => {
    const m = new Map()
    for (const d of docs) {
      const v = fn(d)
      if (v) m.set(v, (m.get(v) ?? 0) + 1)
    }
    return [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
  }
  const types = tally((d) => d.type).slice(0, 6).join(' · ')
  const tags = tally((d) => d.tags[0]).slice(0, 10).join(' · ')
  const priors = tally((d) => (d.prior === 'unlikely' ? '本项目实测' : d.prior === 'likely' ? '论文档案' : '')).join(' · ')

  return `## 本地知识库（dsh-scribe）

${lib}/packs/ 里有 ${packs.length} 个启用的包、共 ${docs.length} 条概念：${perPack}。
类型分布：${types}。
主题分布：${tags}。${priors ? `\n来源分布：${priors}。` : ''}

需要依据、或者要从"别人做过什么"里找选项时翻库（零模型调用，在任何目录下都能跑）：
  node ${askPath} "主题" --top 20   # 命中数 + 分布 + 标题
  node ${askPath} "主题" --all      # 宽查询列全部标题
命中后读 1–3 条正文（\`procedures/\` 优先），决策记录里写出包内路径或"库里无关"。
库里的"论文档案"大多是模型先验（不看库也会），"本项目实测"才是可能改变结论的部分；反过来别把常识冒充成库里的结论。`
}

export function libraryMapFile(pluginDir) {
  return path.join(pluginDir, '..', '.state', 'library-map.txt')
}

export function writeMap({ lib, askPath, file }) {
  const text = buildMapText({ lib, askPath })
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, text)
  return { text, file }
}
