/**
 * 页面级定时器登记表。
 *
 * 播放器里所有 setTimeout / setInterval 都从这里走，统一用名字登记：
 * - 同名定时器会自动替换，避免重复调度；
 * - onHide / onDestroy 调用 clearAll() 即可一次性清干净，不再靠人工维护
 *   一堆 xxxTimer 字段，新增定时器时也不会漏清理。
 */
export default class TimerRegistry {
  constructor() {
    this.handles = {};
  }

  setTimeout(name, callback, delay) {
    this.clear(name);
    const id = setTimeout(() => {
      delete this.handles[name];
      callback();
    }, delay);
    this.handles[name] = { id, type: 'timeout' };
    return id;
  }

  setInterval(name, callback, delay) {
    this.clear(name);
    const id = setInterval(callback, delay);
    this.handles[name] = { id, type: 'interval' };
    return id;
  }

  clear(name) {
    const handle = this.handles[name];
    if (!handle) return false;
    if (handle.type === 'interval') clearInterval(handle.id);
    else clearTimeout(handle.id);
    delete this.handles[name];
    return true;
  }

  has(name) {
    return !!this.handles[name];
  }

  clearAll() {
    Object.keys(this.handles).forEach((name) => this.clear(name));
  }
}
