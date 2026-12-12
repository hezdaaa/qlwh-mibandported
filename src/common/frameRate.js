import storage from '@system.storage'

/**
 * 全局帧率设置（30 / 60）。
 *
 * 只决定“多久刷新一次”，不决定动画时长或播放速度：
 * 所有动画都用 Date.now() 算进度，所以 30fps 和 60fps 下：
 * - 背景淡入淡出都是 600ms；
 * - 闪光弹都是 400ms；
 * - 页面切换都是 450ms；
 * - 打字机仍然按 textSpeed（ms/字）出字。
 *
 * 默认 30fps：省电、发热低；设置里打开“60帧模式”后改 16ms 刷新。
 */
export const FRAME60_KEY = 'frame60Setting'
const INTERVAL_30 = 33
const INTERVAL_60 = 16

let frame60 = false

function normalize(value) {
  return value === true || value === 'true'
}

function hasGlobal() {
  try {
    return typeof globalThis !== 'undefined' && typeof globalThis.__drFrame60 === 'boolean'
  } catch (e) {
    return false
  }
}

function writeGlobal(value) {
  try {
    if (typeof globalThis !== 'undefined') globalThis.__drFrame60 = value
  } catch (e) {}
}

export function setFrame60(enabled) {
  frame60 = normalize(enabled)
  writeGlobal(frame60)
}

export function isFrame60() {
  // 多页面各自打包时模块变量不共享，globalThis 作为跨页缓存
  if (hasGlobal()) return globalThis.__drFrame60 === true
  return frame60
}

export function getFrameInterval() {
  return isFrame60() ? INTERVAL_60 : INTERVAL_30
}

export function loadFrame60() {
  return new Promise((resolve) => {
    storage.get({
      key: FRAME60_KEY,
      default: 'false',
      success: (data) => {
        setFrame60(data)
        resolve(frame60)
      },
      fail: () => resolve(frame60)
    })
  })
}
