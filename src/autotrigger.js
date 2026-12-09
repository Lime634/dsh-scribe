// 空闲触发：会话安静一段时间后自己跑一次，不用敲命令。
// 计时逻辑单独出来，因为它必须能在没有 DSH、没有真时钟的情况下测。

export function createAutoRunner({ getIdleMs, run, timer = { set: setTimeout, clear: clearTimeout }, logger = () => {} }) {
  let handle = null
  let running = false
  let disposed = false

  const cancel = () => {
    if (handle !== null) timer.clear(handle)
    handle = null
  }

  const fire = async () => {
    handle = null
    if (disposed || running) return
    running = true
    try {
      await run()
    } catch (e) {
      // 自动运行失败绝不影响会话：记一笔就够了
      logger(e)
    } finally {
      running = false
    }
  }

  return {
    // 每来一次活动就重置计时：只有真正空闲才会触发
    schedule() {
      if (disposed || running) return
      cancel()
      handle = timer.set(fire, getIdleMs())
      // Node 的 timer 不要让进程陪着它活着
      if (typeof handle?.unref === 'function') handle.unref()
    },
    dispose() {
      disposed = true
      cancel()
    },
    get pending() {
      return handle !== null
    },
    get running() {
      return running
    },
  }
}
