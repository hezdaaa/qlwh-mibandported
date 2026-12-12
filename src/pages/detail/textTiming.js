/**
 * 文本节奏：打字机标点停顿 + 自动播放延时。
 *
 * 所有结果都是毫秒，不依赖帧率。30fps/60fps 只改变刷新间隔，
 * 不会让标点停顿变长或变短。
 */
const STRONG_PUNCT = '。！？…!?'
const WEAK_PUNCT = '，、；：,;:'

// 0 = 不停，1 = 弱停顿，2 = 强停顿
export function punctuationBeats(ch) {
  if (!ch) return 0
  if (STRONG_PUNCT.indexOf(ch) >= 0) return 2
  if (WEAK_PUNCT.indexOf(ch) >= 0) return 1
  return 0
}

/**
 * 预计算每个字“应该出现”的时间点（相对开始显示的毫秒数）。
 * 返回数组长度 = 文本长度 + 1，times[i] 表示显示前 i 个字的时间。
 *
 * 停顿加在标点之后、下一个字之前；最后一个字后的标点不在这里停，
 * 交给自动播放的句末延时，避免同一个句号被算两次。
 */
export function buildTypewriterSchedule(text, speed, punctuationEnabled) {
  const source = String(text || '')
  const msPerChar = Math.max(1, Number(speed) || 25)
  // 一拍 = 约 3 个字的时间，但至少 30ms；强标点停 2 拍，弱标点停 1 拍。
  const beatMs = Math.max(30, msPerChar * 3)
  const times = new Array(source.length + 1)
  times[0] = 0

  let t = 0
  for (let i = 1; i <= source.length; i++) {
    t += msPerChar
    times[i] = t
    if (punctuationEnabled && i < source.length) {
      const beats = punctuationBeats(source.charAt(i - 1))
      if (beats > 0) t += beatMs * beats
    }
  }
  return times
}

/**
 * 自动播放等待时间：
 * - 句长：底数 + 超过 10 字的部分每字 55ms，最多 +2500ms；
 * - 标点：强标点每个 +350ms（最多 3 个），弱标点每个 +120ms（最多 4 个）；
 * - 总上限 8000ms，避免长句+多标点等到失去耐心。
 *
 * 两个开关彼此独立：关闭“按句长”只去掉句长部分，标点停顿仍可单独生效。
 */
export function computeAutoPlayDelay(baseDelay, text, smartTiming, punctuationEnabled) {
  const source = String(text || '')
  let delay = Number(baseDelay) || 0

  if (smartTiming) {
    let extra = Math.max(0, source.length - 10) * 55
    if (extra > 2500) extra = 2500
    delay += extra
  }

  if (punctuationEnabled) {
    let strong = 0
    let weak = 0
    for (let i = 0; i < source.length; i++) {
      const beats = punctuationBeats(source.charAt(i))
      if (beats === 2) strong++
      else if (beats === 1) weak++
    }
    delay += Math.min(strong, 3) * 350 + Math.min(weak, 4) * 120
  }

  return Math.min(8000, Math.max(0, delay))
}
