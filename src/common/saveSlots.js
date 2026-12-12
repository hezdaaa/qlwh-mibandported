import storage from '@system.storage'

/**
 * 存档槽统一存储。
 *
 * 新格式：一个 key（saveSlotsData）存整个数组：
 *   [{ id: 1, progress: 52000 }, ...]
 *
 * 旧格式：saveSlots（槽位配置）+ p1/p2/...（每槽进度）。
 * 首次读取时自动合并旧格式并清理旧 key，之后读写都只碰一个 key。
 */
export const SAVE_SLOTS_DATA_KEY = 'saveSlotsData'
const LEGACY_CONFIG_KEY = 'saveSlots'
const LEGACY_PROGRESS_PREFIX = 'p'
const DEFAULT_SLOT_COUNT = 5
const MAX_LEGACY_CLEANUP = 100

function progressText(progress) {
  return progress === 1 ? '空' : `进度${progress}`
}

function normalize(slots) {
  const source = Array.isArray(slots) ? slots : []
  return source.map((slot, index) => {
    const n = Number(slot && slot.progress)
    const progress = Number.isFinite(n) && n > 0 ? n : 1
    return { id: index + 1, progress, text: progressText(progress) }
  })
}

function defaultSlots() {
  const slots = []
  for (let i = 0; i < DEFAULT_SLOT_COUNT; i++) {
    slots.push({ id: i + 1, progress: 1, text: '空' })
  }
  return slots
}

function getRaw(key) {
  return new Promise((resolve) => {
    storage.get({ key, success: (data) => resolve(data), fail: () => resolve(null) })
  })
}

function parseJson(data) {
  if (data === null || data === undefined || data === '') return null
  try { return JSON.parse(data) } catch (e) { return null }
}

function setSlotsPayload(slots) {
  const payload = slots.map((slot) => ({ id: slot.id, progress: slot.progress }))
  return new Promise((resolve) => {
    storage.set({
      key: SAVE_SLOTS_DATA_KEY,
      value: JSON.stringify(payload),
      success: () => resolve(true),
      fail: () => resolve(false)
    })
  })
}

function deleteKey(key) {
  try {
    storage.delete({ key, success: () => {}, fail: () => {} })
  } catch (e) {}
}

function cleanupLegacy(count) {
  deleteKey(LEGACY_CONFIG_KEY)
  // 旧格式每个槽一个 pN；清掉实际用过的 p1..pN，避免下次误读
  const total = Math.max(Number(count) || 0, 1)
  for (let i = 1; i <= total; i++) deleteKey(`${LEGACY_PROGRESS_PREFIX}${i}`)
}

function loadLegacyProgress(index) {
  return new Promise((resolve) => {
    storage.get({
      key: `${LEGACY_PROGRESS_PREFIX}${index}`,
      success: (data) => {
        if (data === null || data === undefined || data === '') return resolve(null)
        const n = Number(data)
        resolve(Number.isFinite(n) && n > 0 ? n : null)
      },
      fail: () => resolve(null)
    })
  })
}

async function migrateLegacy() {
  const legacyConfig = parseJson(await getRaw(LEGACY_CONFIG_KEY))
  const base = Array.isArray(legacyConfig) && legacyConfig.length > 0
    ? legacyConfig
    : defaultSlots()

  const progressList = await Promise.all(base.map((_, index) => loadLegacyProgress(index + 1)))
  const merged = base.map((slot, index) => {
    const fromKey = progressList[index]
    const fromSlot = Number(slot && slot.progress)
    const progress = fromKey || ((Number.isFinite(fromSlot) && fromSlot > 0) ? fromSlot : 1)
    return { id: index + 1, progress }
  })

  await setSlotsPayload(normalize(merged))
  cleanupLegacy(merged.length)
  return normalize(merged)
}

/**
 * 读取全部存档槽。每次只读一个 key；新 key 不存在时才做一次旧格式迁移。
 */
export async function readSaveSlots() {
  const raw = await getRaw(SAVE_SLOTS_DATA_KEY)
  if (raw !== null && raw !== undefined && raw !== '') {
    const parsed = parseJson(raw)
    if (Array.isArray(parsed)) return normalize(parsed)
  }
  try {
    return await migrateLegacy()
  } catch (e) {
    return defaultSlots()
  }
}

/**
 * 一次性写回全部槽位（新增/删除/保存进度都走这里）。
 */
export async function writeSaveSlots(slots) {
  const normalized = normalize(slots)
  const ok = await setSlotsPayload(normalized)
  return ok ? normalized : null
}

/**
 * 重置用户数据时清空存档槽，并清掉可能残留的旧 key。
 */
export async function resetSaveSlots() {
  const slots = defaultSlots()
  const ok = await setSlotsPayload(slots)
  cleanupLegacy(MAX_LEGACY_CLEANUP)
  return ok ? slots : null
}
