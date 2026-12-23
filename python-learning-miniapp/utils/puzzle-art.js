'use strict'

/**
 * 章节拼图插画（纯代码生成 SVG，不引入图片资源）
 *
 * · 三套专属插画：snake（青蛇草地）/ ocean（鲸鱼列表）/ strings（星夜字符串）
 * · boardSvg(style, cols, rows, ownedPieces, complete) 把插画切成 cols × rows 的拼图：
 *   ownedPieces 是已收集的碎片编号（0 起、行优先）；未收集的块盖一层薄雾 + 小锁，
 *   已收集的块按拼图轮廓露出插画；complete=true 时加金边与四角星。
 * · 所有 SVG 只含 ASCII，base64 后塞进 background-image 不会乱码。
 */

const W = 640
const H = 400
const ROWS = 2
const PAD = 16

const STYLE_META = {
  snake: { color: '#58CC02', name: '青蛇草地' },
  ocean: { color: '#1CB0F6', name: '鲸鱼列表' },
  strings: { color: '#CE82FF', name: '星夜字符串' },
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** ASCII 字符串 → base64（小程序没有 btoa） */
function b64(str) {
  let out = ''
  for (let i = 0; i < str.length; i += 3) {
    const a = str.charCodeAt(i)
    const b = i + 1 < str.length ? str.charCodeAt(i + 1) : 0
    const c = i + 2 < str.length ? str.charCodeAt(i + 2) : 0
    out += B64.charAt(a >> 2)
    out += B64.charAt(((a & 3) << 4) | (b >> 4))
    out += i + 1 < str.length ? B64.charAt(((b & 15) << 2) | (c >> 6)) : '='
    out += i + 2 < str.length ? B64.charAt(c & 63) : '='
  }
  return out
}

function dataUri(svg) {
  return 'data:image/svg+xml;base64,' + b64(svg)
}

function q(v) {
  const n = Math.round(v * 100) / 100
  return String(n)
}

function cloud(x, y, s, fill) {
  const c = fill || '#FFFFFF'
  return (
    '<g fill="' + c + '">' +
      '<ellipse cx="' + q(x) + '" cy="' + q(y) + '" rx="' + q(34 * s) + '" ry="' + q(17 * s) + '"/>' +
      '<circle cx="' + q(x - 17 * s) + '" cy="' + q(y - 8 * s) + '" r="' + q(15 * s) + '"/>' +
      '<circle cx="' + q(x + 4 * s) + '" cy="' + q(y - 15 * s) + '" r="' + q(19 * s) + '"/>' +
      '<circle cx="' + q(x + 24 * s) + '" cy="' + q(y - 6 * s) + '" r="' + q(13 * s) + '"/>' +
    '</g>'
  )
}

/* ============================================================
   专属插画 1：CH1 · 青蛇草地（缩进 / 标识符 / 注释 / 输入输出）
   ============================================================ */
function snakeParts() {
  const defs =
    '<linearGradient id="pa-sky" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#D4F2FF"/><stop offset=".62" stop-color="#F2FBFF"/><stop offset="1" stop-color="#FFF3D2"/>' +
    '</linearGradient>'

  const p = []
  p.push('<rect width="640" height="400" fill="url(#pa-sky)"/>')

  // 太阳
  p.push('<circle cx="546" cy="72" r="66" fill="#FFE58A" opacity=".32"/>')
  p.push('<circle cx="546" cy="72" r="42" fill="#FFE066"/>')
  p.push('<circle cx="536" cy="62" r="14" fill="#FFF3B0" opacity=".75"/>')

  // 云
  p.push(cloud(108, 70, 1))
  p.push(cloud(372, 54, 0.84))
  p.push(cloud(486, 140, 0.62))

  // 远近草坡
  p.push('<path d="M0 274 Q 110 200 252 246 T 520 236 Q 592 216 640 250 L640 400 L0 400 Z" fill="#B7EB9A"/>')
  p.push('<path d="M0 318 Q 150 286 322 316 T 640 306 L640 400 L0 400 Z" fill="#8BE06E"/>')
  p.push('<path d="M0 362 Q 180 342 360 364 T 640 356 L640 400 L0 400 Z" fill="#6FD356"/>')

  // 右侧大树
  p.push('<rect x="572" y="252" width="15" height="66" rx="7" fill="#A9713E"/>')
  p.push('<circle cx="579" cy="236" r="44" fill="#4DBE45"/>')
  p.push('<circle cx="548" cy="258" r="29" fill="#5FCE55"/>')
  p.push('<circle cx="608" cy="258" r="27" fill="#58C74F"/>')
  p.push('<circle cx="562" cy="222" r="18" fill="#82DE72" opacity=".82"/>')

  // 左侧灌木
  p.push('<circle cx="42" cy="346" r="31" fill="#59C94E"/>')
  p.push('<circle cx="76" cy="358" r="24" fill="#4DBE45"/>')
  p.push('<circle cx="15" cy="360" r="22" fill="#66D45A"/>')

  // 代码窗口
  p.push('<rect x="42" y="40" width="192" height="122" rx="18" fill="#FFFFFF" opacity=".95"/>')
  p.push('<rect x="42" y="40" width="192" height="122" rx="18" fill="none" stroke="#CDEBFF" stroke-width="3"/>')
  p.push('<circle cx="64" cy="59" r="5" fill="#FF7A7A"/><circle cx="80" cy="59" r="5" fill="#FFD166"/><circle cx="96" cy="59" r="5" fill="#6FE08A"/>')
  p.push('<rect x="60" y="80" width="78" height="9" rx="4.5" fill="#58CC02"/>')
  p.push('<rect x="60" y="97" width="128" height="9" rx="4.5" fill="#1CB0F6"/>')
  p.push('<rect x="78" y="114" width="92" height="9" rx="4.5" fill="#CE82FF"/>')
  p.push('<rect x="60" y="131" width="104" height="9" rx="4.5" fill="#FFB020"/>')

  // 蛇的落影
  p.push('<ellipse cx="330" cy="342" rx="144" ry="21" fill="#2E7D32" opacity=".16"/>')

  // 盘起来的两圈身体
  p.push('<ellipse cx="330" cy="304" rx="120" ry="34" fill="none" stroke="#3EAE37" stroke-width="38"/>')
  p.push('<ellipse cx="330" cy="304" rx="120" ry="34" fill="none" stroke="#5FD254" stroke-width="24"/>')
  p.push('<ellipse cx="330" cy="272" rx="85" ry="24" fill="none" stroke="#3EAE37" stroke-width="38"/>')
  p.push('<ellipse cx="330" cy="272" rx="85" ry="24" fill="none" stroke="#6ADB5E" stroke-width="24"/>')

  // 身上的小斑
  p.push('<circle cx="240" cy="298" r="7" fill="#2F8F2B" opacity=".5"/>')
  p.push('<circle cx="419" cy="298" r="7" fill="#2F8F2B" opacity=".5"/>')
  p.push('<circle cx="278" cy="268" r="6" fill="#2F8F2B" opacity=".45"/>')
  p.push('<circle cx="382" cy="268" r="6" fill="#2F8F2B" opacity=".45"/>')

  // 脑袋
  p.push('<ellipse cx="330" cy="218" rx="49" ry="35" fill="#45B33F"/>')
  p.push('<ellipse cx="330" cy="226" rx="41" ry="23" fill="#6AD75E" opacity=".6"/>')
  p.push('<ellipse cx="292" cy="226" rx="9" ry="5.5" fill="#FF9EB5" opacity=".55"/>')
  p.push('<ellipse cx="368" cy="226" rx="9" ry="5.5" fill="#FF9EB5" opacity=".55"/>')
  p.push('<circle cx="311" cy="208" r="11.5" fill="#FFFFFF"/>')
  p.push('<circle cx="349" cy="208" r="11.5" fill="#FFFFFF"/>')
  p.push('<circle cx="313" cy="209" r="5.6" fill="#173D1F"/>')
  p.push('<circle cx="347" cy="209" r="5.6" fill="#173D1F"/>')
  p.push('<circle cx="315" cy="206" r="2" fill="#FFFFFF"/>')
  p.push('<circle cx="349" cy="206" r="2" fill="#FFFFFF"/>')
  p.push('<path d="M312 227 Q 330 242 348 227" fill="none" stroke="#1B5E20" stroke-width="4.2" stroke-linecap="round"/>')
  p.push('<path d="M330 241 L330 257 M330 257 L321 268 M330 257 L339 268" fill="none" stroke="#FF5C7A" stroke-width="4.2" stroke-linecap="round"/>')

  // 小花
  p.push('<circle cx="118" cy="356" r="5" fill="#FFD84D"/><circle cx="118" cy="356" r="10" fill="none" stroke="#FFD84D" stroke-width="2" opacity=".5"/>')
  p.push('<circle cx="136" cy="366" r="4" fill="#FF8FA8"/>')
  p.push('<circle cx="486" cy="368" r="5" fill="#FFB3C8"/><circle cx="503" cy="358" r="4" fill="#FFE066"/>')
  p.push('<circle cx="62" cy="304" r="4" fill="#FFFFFF" opacity=".8"/><circle cx="156" cy="314" r="3" fill="#FFFFFF" opacity=".7"/>')

  return { defs: defs, body: '<g id="art">' + p.join('') + '</g>' }
}

/* ============================================================
   专属插画 2：CH2 · 鲸鱼列表（列表元素 / 排序 / 数值列表 / 切片）
   ============================================================ */
function oceanParts() {
  const defs =
    '<linearGradient id="pa-sky" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#BCEBFF"/><stop offset="1" stop-color="#F0FCFF"/>' +
    '</linearGradient>' +
    '<linearGradient id="pa-sea" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#43BDF2"/><stop offset=".55" stop-color="#2490E6"/><stop offset="1" stop-color="#1167C8"/>' +
    '</linearGradient>' +
    '<linearGradient id="pa-whale" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#5CB8FF"/><stop offset="1" stop-color="#2E7AD8"/>' +
    '</linearGradient>'

  const p = []
  p.push('<rect width="640" height="400" fill="url(#pa-sky)"/>')

  // 太阳光晕
  p.push('<circle cx="556" cy="66" r="58" fill="#FFF2A8" opacity=".38"/>')
  p.push('<circle cx="556" cy="66" r="36" fill="#FFF0A0"/>')

  // 云
  p.push(cloud(98, 62, 0.94))
  p.push(cloud(320, 46, 0.75))
  p.push(cloud(248, 132, 0.58))

  // 海面
  p.push('<path d="M0 246 Q 80 232 160 246 T 320 246 T 480 246 T 640 246 L640 400 L0 400 Z" fill="url(#pa-sea)"/>')
  p.push('<path d="M0 282 Q 90 268 180 282 T 360 282 T 540 282 T 720 282 L720 400 L0 400 Z" fill="#FFFFFF" opacity=".07"/>')

  // 浅浪
  p.push('<path d="M36 322 q 18 -11 36 0 q 18 11 36 0" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" opacity=".32"/>')
  p.push('<path d="M214 356 q 18 -11 36 0 q 18 11 36 0" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" opacity=".28"/>')
  p.push('<path d="M480 342 q 18 -11 36 0 q 18 11 36 0" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" opacity=".3"/>')
  p.push('<path d="M548 370 q 16 -10 32 0 q 16 10 32 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".24"/>')
  p.push('<path d="M120 268 q 18 -11 36 0 q 18 11 36 0" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" opacity=".35"/>')

  // 鲸鱼尾鳍
  p.push('<path d="M140 278 C110 274 84 252 60 228 C80 252 90 268 84 282 C72 294 55 300 40 303 C70 315 110 320 146 310 Z" fill="#2C74D2"/>')

  // 鲸鱼身体
  p.push('<path d="M132 286 C140 240 196 210 266 214 C334 218 384 246 400 286 C356 324 226 338 160 318 C144 312 132 300 132 286 Z" fill="url(#pa-whale)"/>')
  // 肚皮
  p.push('<path d="M170 302 C228 328 326 320 386 284 C372 310 320 330 262 334 C220 336 186 324 170 302 Z" fill="#CDEBFF" opacity=".9"/>')
  // 胸鳍
  p.push('<path d="M258 302 C268 326 294 344 328 344 C306 324 300 312 302 294 Z" fill="#2B70CE"/>')

  // 鲸鱼眼睛 + 微笑
  p.push('<circle cx="339" cy="261" r="11" fill="#FFFFFF"/>')
  p.push('<circle cx="342" cy="262" r="5.8" fill="#123C69"/>')
  p.push('<circle cx="344" cy="259" r="2" fill="#FFFFFF"/>')
  p.push('<path d="M352 291 Q 373 301 394 286" fill="none" stroke="#164579" stroke-width="4.5" stroke-linecap="round"/>')
  p.push('<ellipse cx="316" cy="288" rx="10" ry="6" fill="#FF9EB5" opacity=".45"/>')

  // 喷水
  p.push('<path d="M300 212 C296 192 284 181 264 176" fill="none" stroke="#BDEBFF" stroke-width="7" stroke-linecap="round"/>')
  p.push('<path d="M300 212 C304 190 316 180 336 175" fill="none" stroke="#BDEBFF" stroke-width="7" stroke-linecap="round"/>')
  p.push('<circle cx="260" cy="170" r="6.5" fill="#A9E4FF"/><circle cx="342" cy="168" r="6.5" fill="#A9E4FF"/><circle cx="300" cy="156" r="8" fill="#BDEBFF"/>')
  p.push('<circle cx="280" cy="196" r="4.5" fill="#A9E4FF" opacity=".85"/><circle cx="322" cy="194" r="4.5" fill="#A9E4FF" opacity=".85"/>')

  // 三个列表块：1 / 2 / 3
  const tiles = [
    { x: 398, y: 200, w: 72, h: 72, r: 18, fill: '#FFB020', text: '1' },
    { x: 474, y: 236, w: 68, h: 68, r: 18, fill: '#FF6B6B', text: '2' },
    { x: 548, y: 206, w: 64, h: 64, r: 17, fill: '#7C5CFF', text: '3' },
  ]
  tiles.forEach((t) => {
    p.push('<rect x="' + t.x + '" y="' + (t.y + 6) + '" width="' + t.w + '" height="' + t.h + '" rx="' + t.r + '" fill="#0B3F78" opacity=".2"/>')
    p.push('<rect x="' + t.x + '" y="' + t.y + '" width="' + t.w + '" height="' + t.h + '" rx="' + t.r + '" fill="' + t.fill + '"/>')
    p.push('<rect x="' + (t.x + 6) + '" y="' + (t.y + 6) + '" width="' + (t.w - 12) + '" height="' + (t.h - 12) + '" rx="' + (t.r - 5) + '" fill="none" stroke="#FFFFFF" stroke-width="2.2" opacity=".32"/>')
    p.push('<text x="' + (t.x + t.w / 2) + '" y="' + (t.y + t.h / 2 + 13) + '" text-anchor="middle" font-family="Verdana,Arial,sans-serif" font-size="38" font-weight="700" fill="#FFFFFF">' + t.text + '</text>')
  })
  // 列表块下的水花
  p.push('<path d="M396 280 q 36 16 72 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".55"/>')
  p.push('<path d="M472 310 q 34 15 68 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".5"/>')
  p.push('<path d="M546 276 q 32 14 64 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".5"/>')

  // 气泡 + 小鱼
  p.push('<circle cx="96" cy="346" r="7" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".5"/>')
  p.push('<circle cx="114" cy="328" r="4.5" fill="none" stroke="#FFFFFF" stroke-width="2.5" opacity=".45"/>')
  p.push('<circle cx="560" cy="352" r="5" fill="none" stroke="#FFFFFF" stroke-width="2.5" opacity=".45"/>')

  return { defs: defs, body: '<g id="art">' + p.join('') + '</g>' }
}

/* ============================================================
   专属插画 3：CH4 · 星夜字符串（控制结构 / 字符串）
   ============================================================ */
function stringsParts() {
  const defs =
    '<linearGradient id="pa-night" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#251656"/><stop offset=".55" stop-color="#4B359F"/><stop offset="1" stop-color="#8A62D6"/>' +
    '</linearGradient>'

  const p = []
  p.push('<rect width="640" height="400" fill="url(#pa-night)"/>')

  // 星星（确定性分布）
  const seeds = [
    [40, 48, 2.4], [96, 110, 1.8], [156, 34, 2], [222, 82, 1.6],
    [286, 34, 2.2], [354, 66, 1.7], [418, 36, 2.1], [470, 128, 1.7],
    [600, 42, 2.2], [616, 148, 1.8], [60, 176, 1.6], [142, 148, 1.9],
    [360, 128, 1.4], [256, 158, 1.5], [586, 232, 1.8], [30, 244, 1.6],
  ]
  seeds.forEach((s) => {
    p.push('<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="#FFFFFF" opacity=".72"/>')
  })

  // 月亮
  p.push('<circle cx="560" cy="70" r="56" fill="#FFF0B8" opacity=".18"/>')
  p.push('<circle cx="560" cy="70" r="34" fill="#FFF0B8"/>')
  p.push('<circle cx="548" cy="60" r="7" fill="#F2DF9C" opacity=".7"/>')
  p.push('<circle cx="570" cy="82" r="5" fill="#F2DF9C" opacity=".65"/>')

  // 四角星
  const sparkles = [[210, 44, 9], [430, 100, 8], [76, 138, 7], [540, 168, 8], [296, 102, 6]]
  sparkles.forEach((s) => {
    const x = s[0], y = s[1], r = s[2]
    p.push('<path d="M' + x + ' ' + (y - r) + ' Q ' + x + ' ' + y + ' ' + (x + r) + ' ' + y +
      ' Q ' + x + ' ' + y + ' ' + x + ' ' + (y + r) + ' Q ' + x + ' ' + y + ' ' + (x - r) + ' ' + y +
      ' Q ' + x + ' ' + y + ' ' + x + ' ' + (y - r) + ' Z" fill="#FFF3C4" opacity=".9"/>')
  })

  // 远山 + 草地
  p.push('<path d="M0 300 Q 104 242 222 286 T 444 280 Q 552 246 640 294 L640 400 L0 400 Z" fill="#352681"/>')
  p.push('<path d="M0 340 Q 160 300 330 332 T 640 322 L640 400 L0 400 Z" fill="#4C38A4"/>')

  // 字母彩旗：一条下垂的绳子上挂着 P Y T H O N
  const P0 = [70, 88]
  const C = [320, 250]
  const P1 = [570, 88]
  const pointAt = (t) => {
    const a = (1 - t) * (1 - t)
    const b = 2 * (1 - t) * t
    const c = t * t
    return [a * P0[0] + b * C[0] + c * P1[0], a * P0[1] + b * C[1] + c * P1[1]]
  }
  p.push('<path d="M' + P0[0] + ' ' + P0[1] + ' Q ' + C[0] + ' ' + C[1] + ' ' + P1[0] + ' ' + P1[1] + '" fill="none" stroke="#FFE07A" stroke-width="4.5" stroke-linecap="round" opacity=".95"/>')
  const letters = 'PYTHON'
  const colors = ['#FF6B8B', '#FFA63D', '#FFE05C', '#5BE3A0', '#4DC3FF', '#B48BFF']
  for (let i = 0; i < letters.length; i++) {
    const t = (i + 0.5) / letters.length
    const pt = pointAt(t)
    const cx = pt[0]
    const cy = pt[1] + 46
    p.push('<line x1="' + q(cx) + '" y1="' + q(pt[1]) + '" x2="' + q(cx) + '" y2="' + q(cy - 29) + '" stroke="#FFE07A" stroke-width="3.5" opacity=".9"/>')
    p.push('<g transform="translate(' + q(cx) + ' ' + q(cy) + ')">' +
      '<rect x="-29" y="-24" width="58" height="58" rx="15" fill="#1B1046" opacity=".35"/>' +
      '<rect x="-29" y="-29" width="58" height="58" rx="15" fill="' + colors[i] + '"/>' +
      '<rect x="-23" y="-23" width="46" height="46" rx="10" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".3"/>' +
      '<text x="0" y="11" text-anchor="middle" font-family="Verdana,Arial,sans-serif" font-size="31" font-weight="700" fill="#FFFFFF">' + letters[i] + '</text>' +
    '</g>')
  }

  // 控制流小路：一根主线分成 if / else 两条分支
  p.push('<path d="M320 396 C320 372 318 354 300 336" fill="none" stroke="#FFD966" stroke-width="9" stroke-linecap="round"/>')
  p.push('<path d="M300 336 C272 318 236 314 198 302" fill="none" stroke="#FFD966" stroke-width="9" stroke-linecap="round"/>')
  p.push('<path d="M300 336 C338 318 380 312 432 296" fill="none" stroke="#7FE3FF" stroke-width="9" stroke-linecap="round"/>')

  // 分支上的光点
  p.push('<circle cx="300" cy="336" r="10" fill="#FFFFFF"/>')
  p.push('<circle cx="300" cy="336" r="5" fill="#FFD966"/>')
  p.push('<circle cx="198" cy="302" r="8" fill="#FFF3C4"/>')
  p.push('<circle cx="432" cy="296" r="8" fill="#D8F7FF"/>')
  p.push('<circle cx="320" cy="396" r="8" fill="#FFF3C4"/>')

  // 箭头
  p.push('<path d="M196 292 L176 298 L192 314 Z" fill="#FFD966"/>')
  p.push('<path d="M440 286 L462 296 L442 308 Z" fill="#7FE3FF"/>')

  // 分支文字
  p.push('<text x="128" y="288" font-family="Verdana,Arial,sans-serif" font-size="21" font-weight="700" fill="#FFE07A">if</text>')
  p.push('<text x="466" y="286" font-family="Verdana,Arial,sans-serif" font-size="21" font-weight="700" fill="#A9EFFF">else</text>')

  // 小光点 / 草丛
  p.push('<circle cx="86" cy="366" r="4" fill="#FFE07A" opacity=".8"/><circle cx="150" cy="378" r="3" fill="#FFFFFF" opacity=".7"/>')
  p.push('<circle cx="524" cy="362" r="4" fill="#A9EFFF" opacity=".8"/><circle cx="578" cy="378" r="3" fill="#FFE07A" opacity=".7"/>')
  p.push('<path d="M92 352 q 6 -18 12 0 M 110 356 q 5 -14 10 0 M 532 346 q 6 -17 12 0" fill="none" stroke="#7CE0C0" stroke-width="4" stroke-linecap="round" opacity=".65"/>')

  return { defs: defs, body: '<g id="art">' + p.join('') + '</g>' }
}

function partsOf(style) {
  if (style === 'ocean') return oceanParts()
  if (style === 'strings') return stringsParts()
  return snakeParts()
}

/** 完整插画（不带拼图切分，可用于缩略图/图鉴） */
function artSvg(style) {
  const art = partsOf(style)
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<defs>' + art.defs + '</defs>' + art.body +
    '</svg>'
  )
}

function artUri(style) {
  return dataUri(artSvg(style))
}

/* ============================================================
   拼图切分：cols × rows 块，拼块边缘带圆头凸起/凹槽
   ============================================================ */

/**
 * 从 p0 到 p1 的一条边：bump 为凸起方向向量（绝对坐标，长度为凸起幅度），
 * 为空表示直边。对称的圆头轮廓保证相邻两块沿同一条曲线严丝合缝。
 */
function edgeTo(p0, p1, bump, knobLen) {
  const dx = p1[0] - p0[0]
  const dy = p1[1] - p0[1]
  const len = Math.sqrt(dx * dx + dy * dy) || 1
  const ux = dx / len
  const uy = dy / len

  if (!bump) {
    return 'L' + q(p1[0]) + ' ' + q(p1[1])
  }

  const amp = Math.sqrt(bump[0] * bump[0] + bump[1] * bump[1])
  const nx = bump[0] / amp
  const ny = bump[1] / amp
  const mx = (p0[0] + p1[0]) / 2
  const my = (p0[1] + p1[1]) / 2
  const K = knobLen

  const pt = (s, n) => [mx + ux * s + nx * n, my + uy * s + ny * n]
  const seg = (c1, c2, end) =>
    'C' + q(c1[0]) + ' ' + q(c1[1]) + ' ' + q(c2[0]) + ' ' + q(c2[1]) + ' ' + q(end[0]) + ' ' + q(end[1])

  const start = pt(-K / 2, 0)
  const neck1 = pt(-K * 0.22, amp * 0.95)
  const neck2 = pt(K * 0.22, amp * 0.95)
  const end = pt(K / 2, 0)

  let d = 'L' + q(start[0]) + ' ' + q(start[1])
  d += seg(pt(-K / 2, amp * 0.55), pt(-K * 0.38, amp * 0.95), neck1)
  d += seg(pt(-K * 0.1, amp * 1.16), pt(K * 0.1, amp * 1.16), neck2)
  d += seg(pt(K * 0.38, amp * 0.95), pt(K / 2, amp * 0.55), end)
  d += 'L' + q(p1[0]) + ' ' + q(p1[1])
  return d
}

/** 拼图切分几何：cols 列 × rows 行，固定 640×400 的插画区域 */
function geometry(cols, rows) {
  const c = Math.max(1, Math.round(Number(cols) || 1))
  const r = Math.max(1, Math.round(Number(rows) || 1))
  const cw = W / c
  const ch = H / r
  const ampX = Math.min(34, cw * 0.19)
  const ampY = Math.min(34, ch * 0.2)
  const knobLen = Math.min(cw, ch) * 0.46
  // 横向边界（每列上下边）与纵向边界（每列右侧）的凸起方向：交替正反，相邻两块共用同一条曲线
  const hBump = []
  for (let i = 0; i < c; i++) hBump.push([0, (i % 2 === 0 ? -1 : 1) * ampY])
  const vBump = []
  for (let i = 0; i < c - 1; i++) {
    vBump.push([])
    for (let j = 0; j < r; j++) {
      vBump[i].push([((i + j) % 2 === 0 ? 1 : -1) * ampX, 0])
    }
  }
  return { cols: c, rows: r, cw: cw, ch: ch, ampX: ampX, ampY: ampY, knobLen: knobLen, hBump: hBump, vBump: vBump }
}

function piecePath(col, row, cols, rows, cw, ch, hBump, vBump, knobLen) {
  const x0 = col * cw
  const y0 = row * ch
  const x1 = x0 + cw
  const y1 = y0 + ch

  let d = 'M' + q(x0) + ' ' + q(y0)
  // 上边：左 → 右
  d += edgeTo([x0, y0], [x1, y0], row === 0 ? null : hBump[col], knobLen)
  // 右边：上 → 下
  d += edgeTo([x1, y0], [x1, y1], col === cols - 1 ? null : vBump[col][row], knobLen)
  // 下边：右 → 左
  d += edgeTo([x1, y1], [x0, y1], row === rows - 1 ? null : hBump[col], knobLen)
  // 左边：下 → 上
  d += edgeTo([x0, y1], [x0, y0], col === 0 ? null : vBump[col - 1][row], knobLen)
  return d + 'Z'
}

function lockIcon(cx, cy, scale) {
  const s = scale || 1
  return (
    '<g transform="translate(' + q(cx) + ' ' + q(cy) + ') scale(' + s + ')">' +
      '<rect x="-12" y="-4" width="24" height="18" rx="5" fill="#7E98B2"/>' +
      '<path d="M-6.5 -4 v-3.5 a6.5 6.5 0 0 1 13 0 v3.5" fill="none" stroke="#7E98B2" stroke-width="3.6" stroke-linecap="round"/>' +
      '<circle cx="0" cy="5" r="2.8" fill="#E8F1F8"/>' +
    '</g>'
  )
}

/** ownedPieces 兼容：编号数组 / 布尔数组 / 数字（前 n 块） */
function ownedTester(ownedPieces) {
  if (typeof ownedPieces === 'number') {
    const n = ownedPieces
    return (i) => i < n
  }
  const set = {}
  if (Array.isArray(ownedPieces)) {
    ownedPieces.forEach((v, idx) => {
      if (typeof v === 'number') set[v] = true
      else if (v) set[idx] = true
    })
  }
  return (i) => !!set[i]
}

/**
 * 拼图板：cols × rows 块。
 * ownedPieces: 已收集的碎片编号（0 起，行优先）
 * complete: 拼图是否已完成（加一圈金色描边 + 四角星）
 */
function boardSvg(style, cols, rows, ownedPieces, complete) {
  const geo = geometry(cols, rows)
  const colsN = geo.cols
  const rowsN = geo.rows
  const cw = geo.cw
  const ch = geo.ch
  const ampX = geo.ampX
  const ampY = geo.ampY
  const art = partsOf(style)
  const isOwned = ownedTester(ownedPieces)

  // 插画本体放进 defs，下面每块拼图用 <use> 引用，只存一份
  const defs = [art.defs, art.body]
  defs.push(
    '<linearGradient id="pa-frost" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#EDF5FB"/><stop offset="1" stop-color="#C7DAEA"/>' +
    '</linearGradient>'
  )
  // 每块剪裁路径
  const pieces = []
  for (let r = 0; r < rowsN; r++) {
    for (let c = 0; c < colsN; c++) {
      const no = r * colsN + c
      const d = piecePath(c, r, colsN, rowsN, cw, ch, geo.hBump, geo.vBump, geo.knobLen)
      pieces.push({ no: no, c: c, r: r, d: d, owned: isOwned(no) })
      defs.push('<clipPath id="pa-cp' + c + '-' + r + '"><path d="' + d + '"/></clipPath>')
    }
  }

  const body = []
  // 底板落影
  body.push('<rect x="6" y="12" width="' + W + '" height="' + H + '" rx="28" fill="#0D2B48" opacity=".2"/>')

  // 先画未收集（薄雾 + 淡影 + 小锁），再画已收集，避免凸起边缘被盖住
  const drawLocked = (p) => {
    const x = p.c * cw
    const y = p.r * ch
    const cx = x + cw / 2
    const cy = y + ch / 2
    return (
      '<g clip-path="url(#pa-cp' + p.c + '-' + p.r + ')">' +
        '<rect x="' + q(x - ampX) + '" y="' + q(y - ampY) + '" width="' + q(cw + ampX * 2) + '" height="' + q(ch + ampY * 2) + '" fill="url(#pa-frost)"/>' +
        '<use xlink:href="#art" opacity=".16"/>' +
        '<rect x="' + q(x - ampX) + '" y="' + q(y - ampY) + '" width="' + q(cw + ampX * 2) + '" height="' + q(ch + ampY * 2) + '" fill="#FFFFFF" opacity=".18"/>' +
      '</g>' +
      '<path d="' + p.d + '" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linejoin="round" opacity=".96"/>' +
      lockIcon(cx, cy, Math.min(1.15, Math.max(0.55, cw / 150)) * 0.85)
    )
  }
  const drawOpen = (p) =>
    '<g clip-path="url(#pa-cp' + p.c + '-' + p.r + ')"><use xlink:href="#art"/></g>' +
    '<path d="' + p.d + '" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linejoin="round" opacity=".92"/>'

  pieces.filter((p) => !p.owned).forEach((p) => body.push(drawLocked(p)))
  pieces.filter((p) => p.owned).forEach((p) => body.push(drawOpen(p)))

  if (complete) {
    body.push('<rect x="3" y="3" width="' + (W - 6) + '" height="' + (H - 6) + '" rx="28" fill="none" stroke="#FFD84D" stroke-width="6" opacity=".95"/>')
    const spots = [[18, 18], [W - 18, 18], [18, H - 18], [W - 18, H - 18]]
    spots.forEach((s) => {
      body.push('<path d="M' + s[0] + ' ' + (s[1] - 12) + ' Q ' + s[0] + ' ' + s[1] + ' ' + (s[0] + 12) + ' ' + s[1] +
        ' Q ' + s[0] + ' ' + s[1] + ' ' + s[0] + ' ' + (s[1] + 12) + ' Q ' + s[0] + ' ' + s[1] + ' ' + (s[0] - 12) + ' ' + s[1] +
        ' Q ' + s[0] + ' ' + s[1] + ' ' + s[0] + ' ' + (s[1] - 12) + ' Z" fill="#FFE066"/>')
    })
  }

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
      'viewBox="' + (-PAD) + ' ' + (-PAD) + ' ' + (W + PAD * 2) + ' ' + (H + PAD * 2) + '">' +
      '<defs>' + defs.join('') + '</defs>' + body.join('') +
    '</svg>'
  )
}

function boardUri(style, cols, rows, ownedPieces, complete) {
  return dataUri(boardSvg(style, cols, rows, ownedPieces, complete))
}

module.exports = {
  STYLE_META: STYLE_META,
  artSvg: artSvg,
  artUri: artUri,
  boardSvg: boardSvg,
  boardUri: boardUri,
  geometry: geometry,
  dataUri: dataUri,
  W: W,
  H: H,
}
