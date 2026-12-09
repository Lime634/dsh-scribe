// 公共目录（BundleDex）：把"发现"做成一次拉取 + 本地缓存。
//
// 三条：目录只读、缓存有期限、下载不等于启用。
// 目录里的东西全是陌生人写的，所以它只负责"让人看看有什么"，
// 真正的准入在 downloads/ → packs/ 那一步（见 library.js 的 adoptDownload）。

import fs from 'node:fs'
import path from 'node:path'
import { libraryPaths } from './library.js'

export const CATALOG_URL = 'https://bundledex.net/api/bundles.json'
export const CATALOG_FILE = 'catalog.json'
// 24 小时：目录是给人看的，不需要实时；也不该每打开一次面板就拉 1.2MB
export const CATALOG_TTL_MS = 24 * 60 * 60 * 1000

function cachePath(root) {
  return path.join(libraryPaths(root).state, CATALOG_FILE)
}

export function readCatalogCache(root) {
  try {
    const raw = JSON.parse(fs.readFileSync(cachePath(root), 'utf8'))
    const bundles = Array.isArray(raw?.bundles) ? raw.bundles : []
    return { at: Number(raw?.at) || 0, total: Number(raw?.total) || bundles.length, bundles }
  } catch {
    return { at: 0, total: 0, bundles: [] }
  }
}

function writeCatalogCache(root, { at, total, bundles }) {
  const p = cachePath(root)
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, JSON.stringify({ at, total, bundles }))
}

function normalize(entry) {
  return {
    slug: String(entry?.slug ?? entry?.name ?? '').trim(),
    name: String(entry?.name ?? entry?.slug ?? '').trim(),
    description: String(entry?.description ?? '').trim(),
    author: String(entry?.author ?? '').trim(),
    stars: Number(entry?.stars) || 0,
    repo: String(entry?.repo_url ?? entry?.okf_url ?? '').trim(),
    version: String(entry?.okf_version ?? '').trim() || null,
    conformant: entry?.okf_conformant === true,
    license: String(entry?.license ?? '').trim() || null,
    tags: Array.isArray(entry?.tags) ? entry.tags.map(String) : [],
    updated: String(entry?.last_updated ?? '').slice(0, 10) || null,
  }
}

/**
 * 拿目录。缓存新鲜就直接用；否则拉一次。
 * fetchImpl 可注入，测试里不联网。
 */
export async function loadCatalog({ root, fetchImpl = globalThis.fetch, now = Date.now(), force = false } = {}) {
  const cached = readCatalogCache(root)
  if (!force && cached.bundles.length && now - cached.at < CATALOG_TTL_MS) {
    return { ...cached, fromCache: true }
  }
  if (typeof fetchImpl !== 'function') throw new Error('这个环境没有 fetch，拉不了目录')
  const res = await fetchImpl(CATALOG_URL, { headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`拉目录失败：HTTP ${res.status}`)
  const data = await res.json()
  const bundles = (Array.isArray(data?.bundles) ? data.bundles : []).map(normalize).filter((b) => b.slug && b.repo)
  const total = Number(data?._meta?.total) || bundles.length
  writeCatalogCache(root, { at: now, total, bundles })
  return { at: now, total, bundles, fromCache: false }
}

/**
 * 搜索。没有关键词时按 star 排（"有什么"这个问题的答案）。
 * 命中名字 > 命中描述；同分按 star。
 */
export function searchCatalog(bundles, query = '', limit = 12) {
  const q = String(query ?? '').trim().toLowerCase()
  if (!q) {
    return [...bundles].sort((a, b) => b.stars - a.stars).slice(0, limit)
  }
  const scored = []
  for (const b of bundles) {
    const name = b.name.toLowerCase()
    let score = 0
    if (name === q) score = 100
    else if (name.startsWith(q)) score = 60
    else if (name.includes(q)) score = 40
    else if (b.description.toLowerCase().includes(q)) score = 20
    else if (b.tags.some((t) => t.toLowerCase().includes(q))) score = 10
    if (score > 0) scored.push({ b, score })
  }
  return scored
    .sort((x, y) => y.score - x.score || y.b.stars - x.b.stars)
    .slice(0, limit)
    .map((x) => x.b)
}

export function findCatalogEntry(bundles, slug) {
  const s = String(slug ?? '').trim().toLowerCase()
  return bundles.find((b) => b.slug.toLowerCase() === s) ?? null
}
