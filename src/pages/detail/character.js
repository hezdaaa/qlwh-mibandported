/**
 * 立绘引用解析（纯函数，不读写页面状态）。
 *
 * 公式严格复刻“正常可用版本”的做法（数据来自旧版 char_data.txt）：
 *   显示尺寸 = 元数据画布尺寸 × scale   （图片文件已按 scale 预缩放，正好等于文件像素）
 *   相对偏移 = (表情画布坐标 − 身体画布坐标) × scale
 *   身体水平居中；表情相对身体左上角定位；脸部对齐屏幕 y≈170
 * 任何“绝对画布坐标”的写法都会在手环上叠加父级偏移，已废弃。
 *
 * cs（剧本立绘缩放百分比）通过乘数实现：尺寸和偏移一起乘，脸仍锚在 y≈170。
 */
function parseOptions(optionText) {
  const opts = {};
  if (!optionText) return opts;
  optionText.split('&').forEach((kv) => {
    const i = kv.indexOf('=');
    if (i > 0) opts[kv.slice(0, i)] = kv.slice(i + 1);
  });
  return opts;
}

/**
 * @param {Object} characterData char_data.txt 的 JSON
 * @param {string} cField 剧本站位字段，如 梓?dress=制服&pose=1&face=07h@左
 * @param {number} [cs] 立绘缩放百分比（100 = 原大小）
 * @returns {Object|null}
 */
export function resolveCharacterSprite(characterData, cField, cs) {
  if (!cField || !characterData) return null;

  const parts = cField.split('?');
  const ch = characterData[parts[0]];
  if (!ch) return null;

  const opts = parseOptions(parts[1]);
  const poseNum = opts.pose || '1';
  const poseData = ch[poseNum] || ch[Object.keys(ch)[0]];
  if (!poseData) return null;

  const zoomRaw = Number(cs);
  const zoom = Number.isFinite(zoomRaw) && zoomRaw > 0 && zoomRaw <= 300 ? zoomRaw / 100 : 1;

  // 身体（dress）
  const dress = opts.dress;
  const defDress = poseData.body_name;
  let bodyInfo = (dress && poseData.bodies && poseData.bodies[dress])
    || (defDress && poseData.bodies && poseData.bodies[defDress]) || null;
  if ((!bodyInfo || !bodyInfo.img) && poseData.bodies) {
    const keys = Object.keys(poseData.bodies);
    bodyInfo = (defDress && poseData.bodies[defDress])
      || (keys.length && poseData.bodies[keys[0]]) || null;
  }
  if (!bodyInfo || !bodyInfo.img) return null;

  // 旧数据：w/h 是画布尺寸，图片文件本身已按 scale 预缩放
  const scale = bodyInfo.scale || poseData.scale || 0.35;
  const zoomed = (v) => Math.max(1, Math.round(v * zoom));

  const bodyW = zoomed(bodyInfo.w || 100);
  let bodyH = zoomed(bodyInfo.h || 480);

  // 表情：face 编号 → 表情层
  const faceVal = (opts.face || '').split('@')[0].trim();
  const faceMap = poseData.face_map || {};
  const faces = poseData.faces || {};
  const faceBase = faceVal.replace(/[hcud]$/, '');
  const pickFace = (key) => (key && faceMap[key] && faces[faceMap[key]]) || null;
  const faceInfo = pickFace(faceVal)
    || pickFace(faceBase)
    || pickFace(faceBase + 'h')
    || pickFace('01h')
    || pickFace('01')
    || pickFace('1')
    || (Object.keys(faceMap).length ? faces[faceMap[Object.keys(faceMap)[0]]] : null);

  let faceImg = '';
  let faceX = 0;
  let faceY = 0;
  let faceW = 0;
  let faceH = 0;

  if (faceInfo && faceInfo.img) {
    faceImg = `/common/cimg/${faceInfo.img}`;
    // 相对身体左上角的偏移（画布坐标差 × scale），再乘立绘缩放
    faceX = Math.round((faceInfo.left - (bodyInfo.left || 0)) * scale * zoom);
    faceY = Math.round((faceInfo.top - (bodyInfo.top || 0)) * scale * zoom);
    // 显示框 = 画布尺寸 × scale（= 文件像素），再乘缩放
    faceW = zoomed(faceInfo.w * scale);
    faceH = zoomed(faceInfo.h * scale);
    if (bodyH < faceY + faceH) bodyH = faceY + faceH;
  }

  // 身体水平居中；脸部对齐屏幕 170（缩放时脸中心保持不动）
  const FACE_SCREEN_Y = 185;   // 立绘整体下移 15px（剧情 / 后日谈同源）
  const faceCy = faceY + faceH / 2;
  // 水平居中：允许负 left，比屏幕宽的立绘两侧均匀裁切（之前 max(0) 会贴左）
  const bodyLeft = Math.round((336 - bodyW) / 2);
  // 垂直锚点固定用 face=01：换表情时不同表情包围盒不会带着整个身体上下跳
  const anchorInfo = pickFace('01') || pickFace('1') || faceInfo;
  let anchorCy = faceCy;
  if (anchorInfo && anchorInfo !== faceInfo) {
    anchorCy = Math.round((anchorInfo.top - (bodyInfo.top || 0)) * scale * zoom)
      + zoomed(anchorInfo.h * scale) / 2;
  }
  const bodyTop = Math.round(FACE_SCREEN_Y - anchorCy);

  return {
    bodyImg: `/common/cimg/${bodyInfo.img}`,
    bodyW,
    bodyH,
    bodyPixelW: bodyW,
    bodyPixelH: bodyH,
    bodyLeft,
    bodyTop,
    faceImg,
    faceX,
    faceY,
    faceW,
    faceH,
    facePixelW: faceW,
    facePixelH: faceH,
    zoom
  };
}
