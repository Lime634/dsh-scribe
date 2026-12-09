// 一个包目录，同一时刻只有一个写者。
//
// 为什么需要：两个会话在同一个工作区里跑（这是常态，不是异常），
// 它们在同一个包目录上读-改-写；没有互斥时两边都基于"写之前"的样子计算，
// 后写的把先写的覆盖掉——这是乐观并发控制的老问题（Kung & Robinson 1981），
// 而我们的窗口不是毫秒级："读"包含两次模型调用，可能是几十秒。
//
// 两层：
//   1. 进程内队列。真正会撞的是同一个 DSH 进程里的两个会话，排队就够，且不花钱；
//   2. 文件租约（O_EXCL + 过期时间）。另一个 DSH 进程（比如 headless 跑一次）
//      写同一个包时才用得上。租约必须有到期时间（Gray & Cheriton, SOSP 1989）：
//      持有者崩了，别人要能接管，而不是永远卡住。
//
// 进程内排队不设超时：写者在等前一个写完，这是正常等待，不是死锁。

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

const LEASE_TTL = 30_000
const queues = new Map()

export function defaultLockRoot() {
  return path.join(os.tmpdir(), 'dsh-scribe-locks')
}

// 锁文件按"目录的绝对路径"命名，而不是按包名：同一个目录不管从哪条路径进来都是同一把锁。
export function lockFileFor(dir, lockRoot = defaultLockRoot()) {
  const key = crypto.createHash('sha1').update(path.resolve(dir)).digest('hex').slice(0, 16)
  return path.join(lockRoot, `${key}.lock`)
}

function readLease(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

// 过期 = 心跳停了。持有者活着就一直在续租（见下面的定时器）。
function isStale(file, ttlMs, now) {
  try {
    return now() - fs.statSync(file).mtimeMs > ttlMs
  } catch {
    return true // 文件没了：不是"有人持有"，是可以拿
  }
}

/**
 * 拿文件租约。拿到了返回句柄（记得 releaseFileLock），拿不到返回 null。
 * 不 waiting：调用方是"另一个进程"，等下去只会让这次运行悬着。
 */
export function acquireFileLock(dir, { lockRoot = defaultLockRoot(), ttlMs = LEASE_TTL, now = Date.now } = {}) {
  fs.mkdirSync(lockRoot, { recursive: true })
  const file = lockFileFor(dir, lockRoot)
  const nonce = crypto.randomBytes(8).toString('hex')
  const body = JSON.stringify({ dir: path.resolve(dir), pid: process.pid, nonce, at: new Date(now()).toISOString() })

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(file, 'wx', 0o600) // O_CREAT|O_EXCL：创建和占用是同一步
      try {
        fs.writeFileSync(fd, body)
      } finally {
        fs.closeSync(fd)
      }
      return { file, nonce, stop: startHeartbeat(file, nonce, ttlMs) }
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
      // 第一轮发现是过期的（上一个持有者崩了）就清掉重拿一次；第二轮拿不到就是真在忙
      if (attempt === 0 && isStale(file, ttlMs, now)) {
        fs.rmSync(file, { force: true })
        continue
      }
      return null
    }
  }
  return null
}

function startHeartbeat(file, nonce, ttlMs) {
  const every = Math.max(1000, Math.floor(ttlMs / 3))
  const timer = setInterval(() => {
    try {
      if (readLease(file)?.nonce !== nonce) {
        clearInterval(timer) // 已经被接管：不要再动那个文件
        return
      }
      const t = new Date()
      fs.utimesSync(file, t, t) // 只更新 mtime，不重写内容：别人读到半截 json 的机会是零
    } catch {
      clearInterval(timer)
    }
  }, every)
  timer.unref?.() // 不因为这个定时器让进程活着
  return () => clearInterval(timer)
}

export function releaseFileLock(lock) {
  if (!lock) return
  lock.stop?.()
  try {
    // 只删自己那把：中途被接管的话，文件里已经是别人的 nonce
    if (readLease(lock.file)?.nonce === lock.nonce) fs.rmSync(lock.file, { force: true })
  } catch {
    /* 已经不在了：没什么可做的 */
  }
}

function enqueue(key, task) {
  const prev = queues.get(key) ?? Promise.resolve()
  // 前一个失败也要接着跑：一个人写坏了，不等于后面的人不许写
  const run = prev.then(task, task)
  const tail = run.then(
    () => {},
    () => {},
  )
  queues.set(key, tail)
  tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key)
  })
  return run
}

/**
 * 在锁里跑一段会写包的代码。
 * 同进程的第二次调用排队等着；别的进程正持有租约则抛 E_LOCKED（调用方决定是跳过还是报错）。
 */
export async function withBundleLock(dir, task, { lockRoot = defaultLockRoot(), ttlMs = LEASE_TTL, now = Date.now } = {}) {
  const key = path.resolve(String(dir))
  return enqueue(key, async () => {
    const lock = acquireFileLock(key, { lockRoot, ttlMs, now })
    if (!lock) {
      const e = new Error(`另一个 dsh-scribe 进程正在写这个包：${key}`)
      e.code = 'E_LOCKED'
      throw e
    }
    try {
      return await task()
    } finally {
      releaseFileLock(lock)
    }
  })
}
