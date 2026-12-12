import router from '@system.router'
import storage from '@system.storage'
import { getFrameInterval, loadFrame60 } from './frameRate.js'

// 页面切换动画（fx 模拟器同款横向布帘）
// - 进入页面：黑色遮罩从左侧移出；返回时方向相反
// - 开关：settings 页写入 pageTransitionSetting（'true'/'false'）
// - 时长固定 450ms，刷新间隔跟随 30/60 帧设置，所以两种帧率下速度一致
const DIR_KEY = 'dr_nav_dir'
const ANIM_KEY = 'pageTransitionSetting'
const MASK_WIDTH = 336
const MASK_DURATION = 450

// 同步缓存上一次离场时的动画开关和方向，供下一个页面 onShow 立即使用。
// 这样关闭动画时不会先渲染一帧黑色遮罩再隐藏。
let cachedAnimEnabled = null
let cachedDir = ''

// app.ux 里定义的 navState 是官方支持的跨页面全局对象：
// 页面通过 this.$app.$def.navState 访问，同步可见，不依赖 globalThis。
function getAppState(vm) {
  try {
    const def = vm && vm.$app && vm.$app.$def
    const state = def && def.navState
    if (state && typeof state === 'object') return state
  } catch (e) {}
  return null
}

function setCache(vm, enabled, direction) {
  cachedAnimEnabled = enabled
  cachedDir = direction || ''
  const appState = getAppState(vm)
  if (appState) {
    appState.anim = enabled
    appState.dir = cachedDir
  }
  try {
    if (typeof globalThis !== 'undefined') {
      globalThis.__drNavAnim = enabled
      globalThis.__drNavDir = cachedDir
    }
  } catch (e) {}
}

function getCache(vm) {
  const appState = getAppState(vm)
  if (appState && typeof appState.anim === 'boolean') {
    return { enabled: appState.anim, dir: appState.dir || '' }
  }
  try {
    if (typeof globalThis !== 'undefined' && typeof globalThis.__drNavAnim === 'boolean') {
      return { enabled: globalThis.__drNavAnim, dir: globalThis.__drNavDir || '' }
    }
  } catch (e) {}
  return { enabled: cachedAnimEnabled, dir: cachedDir }
}

function clearStoredDirection() {
  storage.delete({ key: DIR_KEY, success: function () {}, fail: function () {} })
}

function stopMask(vm) {
  if (vm._maskTimer) {
    clearInterval(vm._maskTimer)
    vm._maskTimer = null
  }
}

// 页面切换遮罩动画播完后执行（没有动画则立即执行）。
// 所有页面的数据加载都应放在这之后，避免加载阻塞遮罩动画导致卡顿。
export function afterMask(vm, cb) {
  if (vm._maskTimer) {
    if (!vm._afterMask) vm._afterMask = []
    vm._afterMask.push(cb)
    return
  }
  cb()
}

function flushAfterMask(vm) {
  const list = vm._afterMask
  vm._afterMask = []
  if (!list) return
  for (let i = 0; i < list.length; i++) {
    try { list[i]() } catch (e) {}
  }
}

function easeOutQuad(t) {
  return 1 - (1 - t) * (1 - t)
}

function easeInOut(t) {
  return t * t * (3 - 2 * t)
}

function animateMask(vm, from, to, easing, done) {
  stopMask(vm)
  vm.maskVisible = true
  vm.maskX = from
  const startedAt = Date.now()
  vm._maskTimer = setInterval(function () {
    const elapsed = Date.now() - startedAt
    let progress = elapsed / MASK_DURATION
    if (progress > 1) progress = 1
    vm.maskX = Math.round(from + (to - from) * easing(progress))
    if (progress >= 1) {
      stopMask(vm)
      vm.maskX = to
      done()
      flushAfterMask(vm)
    }
  }, getFrameInterval())
}

function readAnimEnabled(override, callback) {
  if (override !== undefined && override !== null) {
    callback(override !== false)
    return
  }
  storage.get({
    key: ANIM_KEY,
    default: 'true',
    success: function (data) {
      callback(String(data) !== 'false')
    },
    fail: function () {
      callback(true)
    }
  })
}

function readDirection(callback) {
  storage.get({
    key: DIR_KEY,
    default: '',
    success: function (data) {
      storage.delete({ key: DIR_KEY, success: function () {}, fail: function () {} })
      callback(data || '')
    },
    fail: function () {
      callback('')
    }
  })
}

// 页面 onInit 时调用：在首帧渲染前决定是否先盖住。
// 关闭动画时保持 maskVisible=false，避免默认黑罩闪一下。
export function initMask(vm) {
  const cache = getCache(vm)
  if (cache.enabled === true && cache.dir) {
    // 进入页面的“最先事件”：页面创建时就让遮罩动起来，
    // 不要等到 onShow 或数据加载完 —— 否则遮罩会静止挂在屏幕上，脱离动画性质。
    vm.maskVisible = true
    vm.maskX = 0
    vm._maskStarted = true
    const dir = cache.dir
    setCache(vm, true, '')
    clearStoredDirection()
    const target = dir === 'back' ? MASK_WIDTH : -MASK_WIDTH
    animateMask(vm, 0, target, easeInOut, function () {
      vm.maskVisible = false
      vm.maskX = 0
    })
  } else {
    vm.maskVisible = false
    vm.maskX = 0
  }
}

// 页面创建时立即用遮罩盖住，但暂不播放移动动画；
// 用于“先处理少量数据再开始页面切换动画”的页面（如 about），
// 避免新页面首帧在没有遮罩时闪出上一页/空白内容。
export function initMaskHold(vm) {
  const cache = getCache(vm)
  if (cache.enabled === true && cache.dir) {
    vm.maskVisible = true
    vm.maskX = 0
    vm._maskHeld = true
  } else {
    vm.maskVisible = false
    vm.maskX = 0
    vm._maskHeld = false
  }
}

// 数据就绪后释放遮罩：从当前位置开始播放页面切换动画
export function releaseMask(vm) {
  vm._maskHeld = false
  initMask(vm)
  enterPage(vm)
}

// 页面 onShow 时调用；等页面数据加载好再调用效果最好。
// forcedDir：强制按指定方向播放一次页面切换动画（用于“加载完成后再切到剧情内容”）。
export function enterPage(vm, forcedDir) {
  // 每个页面 bundle 都刷新一次帧率缓存，保证页面切换动画方向各页一致
  loadFrame60()
  vm._leaving = false

  // 动画已经在 initMask（页面创建时）开始播放：不要重播/打断
  if (vm._maskStarted) {
    vm._maskStarted = false
    return
  }

  stopMask(vm)
  const cache = getCache(vm)

  if (forcedDir) {
    if (cache.enabled === false) {
      vm.maskVisible = false
      vm.maskX = 0
      return
    }
    vm.maskVisible = true
    vm.maskX = 0
    const target = forcedDir === 'back' ? MASK_WIDTH : -MASK_WIDTH
    animateMask(vm, 0, target, easeInOut, function () {
      vm.maskVisible = false
      vm.maskX = 0
    })
    return
  }

  // 关闭动画：立刻保持无遮罩，绝不先显示黑罩再隐藏
  if (cache.enabled === false) {
    vm.maskVisible = false
    vm.maskX = 0
    setCache(vm, false, '')
    clearStoredDirection()
    return
  }

  // 同一次导航内已经知道方向：同步盖住并播放，不读 storage，也不闪黑
  if (cache.enabled === true && cache.dir) {
    const dir = cache.dir
    setCache(vm, true, '')
    clearStoredDirection()
    const target = dir === 'back' ? MASK_WIDTH : -MASK_WIDTH
    animateMask(vm, 0, target, easeInOut, function () {
      vm.maskVisible = false
      vm.maskX = 0
    })
    return
  }

  // 冷启动 / 直接 router 跳转：没有方向就不显示遮罩，避免默认黑屏闪一下
  vm.maskVisible = false
  vm.maskX = 0
  if (cache.enabled === true) return

  readAnimEnabled(undefined, function (enabled) {
    if (!enabled) {
      setCache(vm, false, '')
      return
    }
    readDirection(function (dir) {
      setCache(vm, true, '')
      if (!dir) return
      const target = dir === 'back' ? MASK_WIDTH : -MASK_WIDTH
      animateMask(vm, 0, target, easeInOut, function () {
        vm.maskVisible = false
        vm.maskX = 0
      })
    })
  })
}

function leavePage(vm, direction, callback, animOverride) {
  if (vm._leaving) return
  vm._leaving = true
  vm._afterMask = []

  readAnimEnabled(animOverride, function (enabled) {
    if (!enabled) {
      // 目标页 onShow 读这个缓存，直接保持无遮罩
      setCache(vm, false, '')
      clearStoredDirection()
      vm.maskVisible = false
      vm.maskX = 0
      vm._leaving = false
      callback()
      return
    }
    // 目标页 onShow 同步拿到方向和开关，直接播放入场
    setCache(vm, true, direction)
    const from = direction === 'back' ? -MASK_WIDTH : MASK_WIDTH
    animateMask(vm, from, 0, easeOutQuad, function () {
      storage.set({
        key: DIR_KEY,
        value: direction,
        success: function () {
          vm._leaving = false
          callback()
        },
        fail: function () {
          vm._leaving = false
          callback()
        }
      })
    })
  })
}

function pushPage(uri, params) {
  if (params) router.push({ uri: uri, params: params })
  else router.push({ uri: uri })
}

function replacePageInternal(uri, params) {
  if (params) router.replace({ uri: uri, params: params })
  else router.replace({ uri: uri })
}

export function goPage(vm, uri, params, animOverride) {
  leavePage(vm, 'forward', function () { pushPage(uri, params) }, animOverride)
}

// 判断返回目标是不是首页（兼容 path/name、前后斜杠、query）
function isHomePath(page) {
  if (!page) return false
  let p = String(page.path || page.name || '').split('?')[0].replace(/^\/+|\/+$/g, '')
  return p === 'pages/index' || p === 'index'
}

function previousPage() {
  try {
    if (!router.getPages) return null
    const pages = router.getPages()
    if (!Array.isArray(pages) || pages.length < 2) return null
    if (router.getState) {
      const state = router.getState()
      if (state && typeof state.index === 'number' && state.index > 0) {
        return pages[state.index - 1] || null
      }
    }
    return pages[pages.length - 2] || null
  } catch (e) {}
  return null
}

export function goBack(vm, animOverride) {
  // 返回首页时清栈并重建 index：新首页的 initMask 能在首帧就盖住，动画不会闪。
  if (isHomePath(previousPage())) {
    leavePage(vm, 'back', function () {
      try { router.clear() } catch (e) {}
      replacePageInternal('pages/index')
    }, animOverride)
    return
  }
  leavePage(vm, 'back', function () { router.back() }, animOverride)
}

export function replacePage(vm, uri, params, direction, animOverride) {
  leavePage(vm, direction === 'back' ? 'back' : 'forward', function () {
    replacePageInternal(uri, params)
  }, animOverride)
}

export function replaceRoot(vm, uri, params) {
  leavePage(vm, 'back', function () {
    try { router.clear() } catch (e) {}
    replacePageInternal(uri, params)
  })
}

// 无离场动画的跳转（首次启动引导等）
export function goPageInstant(vm, uri, params) {
  stopMask(vm)
  vm.maskVisible = false
  vm.maskX = 0
  setCache(vm, false, '')
  clearStoredDirection()
  pushPage(uri, params)
}

// 页面 onHide/onDestroy 时调用。
// 开启动画时保留黑罩：页面被复用时首帧直接是黑罩，不会先闪一下原内容。
// 关闭动画时不盖，避免回退时又闪黑。
export function resetNav(vm) {
  stopMask(vm)
  vm._leaving = false
  const cache = getCache(vm)
  if (cache.enabled === true) {
    vm.maskVisible = true
    vm.maskX = 0
  } else {
    vm.maskVisible = false
    vm.maskX = 0
  }
}
