'use strict'

/**
 * 闯关海图：首页「一章 = 一座岛」，点进章节后「一关 = 一座小岛」。
 *
 * 岛是现画的 SVG（纯 ASCII，base64 成 data URI 塞进 background-image），
 * 所以不加任何图片资源、矢量不糊、深色皮肤下也清楚。
 *
 * 纯 JS，不依赖 wx，Node 里也能跑（scripts/build-island-preview.js 用它出预览）。
 *
 * 返回结构：
 *   buildChapterMap(units) -> {
 *     W, H,                       // 首页海图尺寸（rpx，和页面内容区等宽）
 *     sea,                        // 海面（含云、浪、浅滩光晕、虚线航线）data URI
 *     nodes: [{ ...unit, order, left, top, art, tint, metaText }]  // 章节岛
 *   }
 *
 *   buildMap(units, opts) -> {    // 章节内页：把一关画成一座小岛
 *     W, H,
 *     sea,
 *     ribbons: [{ title, done, total, color, top }],   // 章节木牌（opts.ribbon=false 时为空）
 *     nodes:   [{ ...level, order, left, top, art, tint }]  // 关卡岛
 *   }
 */

const W = 686 // 页面内容宽度 = 750 - 32 * 2
const ISL_W = 230
const ISL_H = 152
const X_LEFT = 178
const X_RIGHT = 508
const BASE_Y = 300
const PITCH = 320
const TOP_RIBBON = 96

/* ============================================================
   小工具
   ============================================================ */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** ASCII 字符串 → base64（小程序没有 btoa，且 SVG 里保证不含中文） */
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

function rnd(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** 保留一位小数，别让 SVG 变臃肿 */
function q(v) {
  return Math.round(v * 10) / 10
}

function oval(x, y, rx, ry, fill, o) {
  return (
    '<ellipse cx="' + q(x) + '" cy="' + q(y) + '" rx="' + q(rx) + '" ry="' + q(ry) + '" fill="' + fill + '"' +
    (o != null ? ' opacity="' + o + '"' : '') + '/>'
  )
}

function circle(x, y, r, fill, o) {
  return (
    '<circle cx="' + q(x) + '" cy="' + q(y) + '" r="' + q(r) + '" fill="' + fill + '"' +
    (o != null ? ' opacity="' + o + '"' : '') + '/>'
  )
}

function box(x, y, w, h, r, fill, o) {
  return (
    '<rect x="' + q(x) + '" y="' + q(y) + '" width="' + q(w) + '" height="' + q(h) + '" rx="' + q(r) +
    '" fill="' + fill + '"' + (o != null ? ' opacity="' + o + '"' : '') + '/>'
  )
}

function poly(points, fill, o) {
  return (
    '<polygon points="' + points.map((p) => q(p[0]) + ',' + q(p[1])).join(' ') + '" fill="' + fill + '"' +
    (o != null ? ' opacity="' + o + '"' : '') + '/>'
  )
}

/** 有机 blob：椭圆周围取 10 个点随机抖动，Catmull-Rom 转三次贝塞尔 */
function blobPath(cx, cy, rx, ry, seed, wobble) {
  const N = 10
  const pts = []
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / N
    const k = 1 + (rnd(seed + i * 3.17) * 2 - 1) * wobble
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k])
  }
  let d = 'M' + q(pts[0][0]) + ' ' + q(pts[0][1])
  for (let i = 0; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % N]
    const p3 = pts[(i + 2) % N]
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += 'C' + q(c1x) + ' ' + q(c1y) + ' ' + q(c2x) + ' ' + q(c2y) + ' ' + q(p2[0]) + ' ' + q(p2[1])
  }
  return d + 'Z'
}

/** 穿过一串点的平滑曲线（不闭合），用来画航线 */
function curveThrough(pts) {
  if (pts.length < 2) return ''
  let d = 'M' + q(pts[0][0]) + ' ' + q(pts[0][1])
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] || p2
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += 'C' + q(c1x) + ' ' + q(c1y) + ' ' + q(c2x) + ' ' + q(c2y) + ' ' + q(p2[0]) + ' ' + q(p2[1])
  }
  return d
}

/* ============================================================
   装饰小件（坐标单位为 250 x 165 的岛内画布）
   ============================================================ */
function roundTree(x, y, s, P) {
  return (
    '<g>' + oval(x, y, 15 * s, 4.5 * s, P.soil, 0.35) +
    box(x - 2.6 * s, y - 17 * s, 5.2 * s, 17 * s, 2 * s, P.trunk) +
    circle(x - 8.6 * s, y - 24 * s, 10.2 * s, P.leaf2) +
    circle(x + 7.6 * s, y - 26 * s, 9.8 * s, P.leaf2) +
    circle(x - 0.4 * s, y - 33 * s, 12.4 * s, P.leaf1) +
    circle(x - 5.2 * s, y - 37 * s, 5 * s, P.leafHi, 0.7) +
    '</g>'
  )
}

function pine(x, y, s, P) {
  const cap = P.snow
  return (
    '<g>' + oval(x, y, 13 * s, 4 * s, P.soil, 0.35) +
    box(x - 2.4 * s, y - 11 * s, 4.8 * s, 11 * s, 1.5 * s, P.trunk) +
    poly([[x, y - 48 * s], [x - 15 * s, y - 24 * s], [x + 15 * s, y - 24 * s]], P.pine2) +
    poly([[x, y - 40 * s], [x - 12 * s, y - 16 * s], [x + 12 * s, y - 16 * s]], P.pine1) +
    poly([[x, y - 46 * s], [x - 7 * s, y - 32 * s], [x - 1 * s, y - 32 * s]], cap, 0.95) +
    poly([[x, y - 29 * s], [x - 5.5 * s, y - 20 * s], [x - 0.8 * s, y - 20 * s]], cap, 0.85) +
    '</g>'
  )
}

function palm(x, y, s, P) {
  const tx = x + 12 * s
  const ty = y - 40 * s
  return (
    '<g>' + oval(x, y, 15 * s, 4 * s, P.soil, 0.35) +
    '<path d="M' + q(x - 4 * s) + ' ' + q(y) +
    ' C' + q(x - 2 * s) + ' ' + q(y - 16 * s) + ' ' + q(x + 4 * s) + ' ' + q(y - 28 * s) + ' ' + q(tx) + ' ' + q(ty) +
    ' L' + q(tx + 5 * s) + ' ' + q(ty + 3 * s) +
    ' C' + q(x + 9 * s) + ' ' + q(y - 25 * s) + ' ' + q(x + 4 * s) + ' ' + q(y - 10 * s) + ' ' + q(x + 2 * s) + ' ' + q(y) +
    ' Z" fill="' + P.trunk + '"/>' +
    '<g transform="translate(' + q(tx) + ' ' + q(ty) + ')">' +
    '<ellipse cx="0" cy="0" rx="' + q(16 * s) + '" ry="' + q(4.4 * s) + '" fill="' + P.palm1 + '" transform="rotate(-16)"/>' +
    '<ellipse cx="0" cy="0" rx="' + q(16 * s) + '" ry="' + q(4.4 * s) + '" fill="' + P.palm2 + '" transform="rotate(20)"/>' +
    '<ellipse cx="0" cy="0" rx="' + q(15 * s) + '" ry="' + q(4.2 * s) + '" fill="' + P.palm1 + '" transform="rotate(58)"/>' +
    '<ellipse cx="0" cy="0" rx="' + q(15 * s) + '" ry="' + q(4.2 * s) + '" fill="' + P.palm2 + '" transform="rotate(-58)"/>' +
    '<ellipse cx="0" cy="0" rx="' + q(13 * s) + '" ry="' + q(3.8 * s) + '" fill="' + P.palm1 + '" transform="rotate(-34)"/>' +
    '</g></g>'
  )
}

function house(x, y, s, P) {
  const w = 36 * s
  const h = 24 * s
  return (
    '<g>' + oval(x, y, 21 * s, 5 * s, P.soil, 0.35) +
    box(x - w / 2, y - h, w, h, 3 * s, P.wall) +
    poly([[x - w / 2 - 5 * s, y - h + 1], [x, y - h - 17 * s], [x + w / 2 + 5 * s, y - h + 1]], P.roof) +
    box(x - 4.5 * s, y - 14 * s, 9 * s, 14 * s, 2 * s, P.door) +
    box(x + 7 * s, y - 19 * s, 7.5 * s, 7.5 * s, 1.5 * s, P.window) +
    '</g>'
  )
}

function rock(x, y, s, P) {
  return (
    '<g>' + oval(x, y + 1, 14 * s, 3.6 * s, P.soil, 0.3) +
    poly([[x - 13 * s, y], [x - 10 * s, y - 11 * s], [x - 2 * s, y - 16 * s], [x + 8 * s, y - 12 * s], [x + 13 * s, y]], P.rock) +
    poly([[x - 2 * s, y - 16 * s], [x + 8 * s, y - 12 * s], [x + 13 * s, y], [x + 2 * s, y]], P.rockDark, 0.75) +
    '</g>'
  )
}

function bush(x, y, s, P) {
  return (
    circle(x - 6 * s, y, 6 * s, P.leaf2) +
    circle(x + 5 * s, y - 1 * s, 6.5 * s, P.leaf1) +
    circle(x, y - 6 * s, 6 * s, P.leafHi)
  )
}

function flower(x, y, r, c) {
  return circle(x, y, r, c) + circle(x, y, r * 0.45, '#FFF6D6')
}

function ripple(x, y, w, c, o) {
  return (
    '<path d="M' + q(x - w / 2) + ' ' + q(y) + ' q' + q(w / 4) + ' ' + q(-w / 6) + ' ' + q(w / 2) + ' 0 q' +
    q(w / 4) + ' ' + q(w / 6) + ' ' + q(w / 2) + ' 0" stroke="' + c + '" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="' +
    (o == null ? 0.6 : o) + '"/>'
  )
}

function campfire(x, y, s, P) {
  const rot = (a) =>
    ' x="' + q(x - 11 * s) + '" y="' + q(y - 3 * s) + '" width="' + q(22 * s) + '" height="' + q(4 * s) +
    '" rx="' + q(2 * s) + '" fill="' + P.trunk + '" transform="rotate(' + a + ' ' + q(x) + ' ' + q(y) + ')"'
  return (
    '<g>' + oval(x, y + 1, 15 * s, 4 * s, P.soil, 0.3) +
    '<rect' + rot(-14) + '/><rect' + rot(14) + '/>' +
    '<path d="M' + q(x) + ' ' + q(y - 24 * s) +
    ' C' + q(x - 9 * s) + ' ' + q(y - 13 * s) + ' ' + q(x - 6 * s) + ' ' + q(y - 3 * s) + ' ' + q(x) + ' ' + q(y - 3 * s) +
    ' C' + q(x + 6 * s) + ' ' + q(y - 3 * s) + ' ' + q(x + 9 * s) + ' ' + q(y - 13 * s) + ' ' + q(x) + ' ' + q(y - 24 * s) + ' Z" fill="' + P.lava1 + '"/>' +
    '<path d="M' + q(x) + ' ' + q(y - 15 * s) +
    ' C' + q(x - 4 * s) + ' ' + q(y - 9 * s) + ' ' + q(x - 3 * s) + ' ' + q(y - 4 * s) + ' ' + q(x) + ' ' + q(y - 4 * s) +
    ' C' + q(x + 3 * s) + ' ' + q(y - 4 * s) + ' ' + q(x + 4 * s) + ' ' + q(y - 9 * s) + ' ' + q(x) + ' ' + q(y - 15 * s) + ' Z" fill="' + P.lava2 + '"/>' +
    '</g>'
  )
}

function pyramid(x, y, s, P) {
  return (
    '<g>' + oval(x, y, 34 * s, 6 * s, P.soil, 0.22) +
    poly([[x, y - 46 * s], [x - 32 * s, y], [x + 32 * s, y]], P.stone1) +
    poly([[x, y - 46 * s], [x + 5 * s, y], [x + 32 * s, y]], P.stone2, 0.85) +
    '</g>'
  )
}

function tent(x, y, s, P) {
  return (
    '<g>' + oval(x, y, 17 * s, 4 * s, P.soil, 0.3) +
    poly([[x, y - 28 * s], [x - 18 * s, y], [x + 18 * s, y]], P.tent1) +
    poly([[x, y - 28 * s], [x + 4 * s, y], [x + 18 * s, y]], P.tentDark, 0.7) +
    poly([[x, y - 16 * s], [x - 5 * s, y], [x + 5 * s, y]], P.rockDark, 0.55) +
    '</g>'
  )
}

function umbrella(x, y, s, P) {
  const cy = y - 27 * s
  return (
    '<g>' + oval(x, y + 1, 16 * s, 4 * s, P.soil, 0.28) +
    box(x - 1.2 * s, cy, 2.4 * s, 27 * s, 1.2 * s, P.trunk) +
    '<path d="M' + q(x - 21 * s) + ' ' + q(cy) + ' Q' + q(x) + ' ' + q(cy - 23 * s) + ' ' + q(x + 21 * s) + ' ' + q(cy) + ' Z" fill="' + P.flag + '"/>' +
    '<path d="M' + q(x - 7 * s) + ' ' + q(cy) + ' Q' + q(x) + ' ' + q(cy - 21 * s) + ' ' + q(x + 7 * s) + ' ' + q(cy) + ' Z" fill="' + P.accent + '"/>' +
    '</g>'
  )
}

function lighthouse(x, y, s, P) {
  return (
    '<g>' + oval(x, y + 1, 13 * s, 3.6 * s, P.soil, 0.25) +
    box(x - 6 * s, y - 28 * s, 12 * s, 28 * s, 2.5 * s, '#FFF8EE') +
    box(x - 6 * s, y - 20 * s, 12 * s, 5 * s, 0, P.flag) +
    box(x - 6 * s, y - 9 * s, 12 * s, 4 * s, 0, P.flag) +
    box(x - 8 * s, y - 36 * s, 16 * s, 9 * s, 2 * s, '#FFF8EE') +
    box(x - 3.5 * s, y - 34 * s, 7 * s, 6 * s, 1.5 * s, P.gold) +
    poly([[x - 10 * s, y - 36 * s], [x, y - 46 * s], [x + 10 * s, y - 36 * s]], P.flag) +
    '</g>'
  )
}

function mushroom(x, y, s, P, cap) {
  const c = cap || P.cap1
  return (
    '<g>' + oval(x, y + 1, 11 * s, 3.4 * s, P.soil, 0.3) +
    box(x - 3.4 * s, y - 12 * s, 6.8 * s, 12 * s, 3 * s, P.stem) +
    '<path d="M' + q(x - 14 * s) + ' ' + q(y - 11 * s) +
    ' C' + q(x - 14 * s) + ' ' + q(y - 27 * s) + ' ' + q(x + 14 * s) + ' ' + q(y - 27 * s) + ' ' + q(x + 14 * s) + ' ' + q(y - 11 * s) + ' Z" fill="' + c + '"/>' +
    circle(x - 6 * s, y - 17 * s, 2.4 * s, '#FFF3E0') +
    circle(x + 4 * s, y - 19.5 * s, 2 * s, '#FFF3E0') +
    circle(x + 8.5 * s, y - 14.5 * s, 1.6 * s, '#FFF3E0') +
    '</g>'
  )
}

function crystal(x, y, s, P, tone) {
  const c1 = tone || P.ice1
  const c2 = P.ice2
  return (
    '<g>' + oval(x, y, 18 * s, 4 * s, P.soil, 0.25) +
    poly([[x - 12 * s, y], [x - 15 * s, y - 16 * s], [x - 8 * s, y - 24 * s], [x - 3 * s, y - 12 * s], [x - 4 * s, y]], c1) +
    poly([[x + 13 * s, y], [x + 11 * s, y - 13 * s], [x + 16 * s, y - 20 * s], [x + 19 * s, y - 9 * s], [x + 18 * s, y]], c2) +
    poly([[x, y], [x - 5 * s, y - 20 * s], [x, y - 44 * s], [x + 6 * s, y - 20 * s], [x + 4 * s, y]], c1) +
    poly([[x, y], [x, y - 44 * s], [x + 6 * s, y - 20 * s], [x + 4 * s, y]], c2, 0.85) +
    circle(x - 1.5 * s, y - 28 * s, 2 * s, '#FFFFFF', 0.6) +
    '</g>'
  )
}

function castle(x, y, s, P) {
  const w = P.wall
  const d = P.wallDark
  let out = '<g>' + oval(x, y + 1, 44 * s, 7 * s, P.soil, 0.3)
  // 城堡在岛面上的落影，避免城墙和岛面糊成一片
  out += oval(x, y + 2, 40 * s, 10 * s, P.rockDark, 0.3)
  // 城墙
  out += box(x - 30 * s, y - 24 * s, 60 * s, 24 * s, 2.5 * s, w)
  for (let i = 0; i < 5; i++) out += box(x - 30 * s + i * 13 * s, y - 30 * s, 7 * s, 7 * s, 1.5 * s, w)
  // 左塔
  out += box(x - 32 * s, y - 52 * s, 18 * s, 52 * s, 2.5 * s, w)
  for (let i = 0; i < 3; i++) out += box(x - 32 * s + i * 7 * s, y - 58 * s, 4.6 * s, 7 * s, 1.2 * s, w)
  // 右塔（略暗，做纵深）
  out += box(x + 14 * s, y - 46 * s, 18 * s, 46 * s, 2.5 * s, d)
  for (let i = 0; i < 3; i++) out += box(x + 14 * s + i * 7 * s, y - 52 * s, 4.6 * s, 7 * s, 1.2 * s, d)
  // 旗杆 + 旗
  out += box(x + 21.5 * s, y - 76 * s, 2 * s, 22 * s, 1 * s, P.trunk)
  out += poly([[x + 23.5 * s, y - 76 * s], [x + 38 * s, y - 70 * s], [x + 23.5 * s, y - 64 * s]], P.flag)
  // 城门
  out +=
    '<path d="M' + q(x - 8 * s) + ' ' + q(y) + ' L' + q(x - 8 * s) + ' ' + q(y - 14 * s) +
    ' A' + q(8 * s) + ' ' + q(8 * s) + ' 0 0 1 ' + q(x + 8 * s) + ' ' + q(y - 14 * s) +
    ' L' + q(x + 8 * s) + ' ' + q(y) + ' Z" fill="' + d + '"/>'
  // 窗
  out += box(x - 25 * s, y - 42 * s, 4 * s, 9 * s, 2 * s, d)
  out += box(x + 20 * s, y - 36 * s, 4 * s, 8 * s, 2 * s, '#5C5548')
  return out + '</g>'
}

function crane(x, y, s, P) {
  return (
    '<g>' +
    box(x - 2 * s, y - 46 * s, 4 * s, 46 * s, 1.4 * s, P.trunk) +
    box(x - 4.5 * s, y - 3 * s, 9 * s, 4 * s, 1 * s, P.trunk) +
    '<path d="M' + q(x - 2 * s) + ' ' + q(y - 44 * s) + ' L' + q(x + 30 * s) + ' ' + q(y - 36 * s) +
    '" stroke="' + P.trunk + '" stroke-width="' + q(3.4 * s) + '" stroke-linecap="round"/>' +
    '<path d="M' + q(x + 27 * s) + ' ' + q(y - 36 * s) + ' L' + q(x + 27 * s) + ' ' + q(y - 18 * s) +
    '" stroke="' + P.rockDark + '" stroke-width="' + q(1.4 * s) + '"/>' +
    box(x + 22 * s, y - 18 * s, 10 * s, 8 * s, 1.6 * s, P.stone2) +
    '<path d="M' + q(x) + ' ' + q(y - 30 * s) + ' L' + q(x + 16 * s) + ' ' + q(y - 40 * s) +
    '" stroke="' + P.trunk + '" stroke-width="' + q(2 * s) + '"/>' +
    '</g>'
  )
}

function deadTree(x, y, s, P) {
  return (
    '<g>' + oval(x, y, 12 * s, 3.6 * s, P.soil, 0.4) +
    '<path d="M' + q(x) + ' ' + q(y) + ' L' + q(x) + ' ' + q(y - 26 * s) +
    ' M' + q(x) + ' ' + q(y - 16 * s) + ' L' + q(x - 9 * s) + ' ' + q(y - 24 * s) +
    ' M' + q(x) + ' ' + q(y - 20 * s) + ' L' + q(x + 9 * s) + ' ' + q(y - 30 * s) +
    '" stroke="' + P.trunk + '" stroke-width="' + q(3 * s) + '" stroke-linecap="round" fill="none"/>' +
    '</g>'
  )
}

function volcano(x, y, s, P) {
  return (
    '<g>' + oval(x, y + 1, 46 * s, 8 * s, P.soil, 0.3) +
    '<path d="M' + q(x - 42 * s) + ' ' + q(y) + ' L' + q(x - 16 * s) + ' ' + q(y - 52 * s) +
    ' L' + q(x + 16 * s) + ' ' + q(y - 52 * s) + ' L' + q(x + 42 * s) + ' ' + q(y) + ' Z" fill="' + P.rock + '"/>' +
    '<path d="M' + q(x + 4 * s) + ' ' + q(y - 52 * s) + ' L' + q(x + 42 * s) + ' ' + q(y) +
    ' L' + q(x + 10 * s) + ' ' + q(y) + ' Z" fill="' + P.rockDark + '" opacity=".55"/>' +
    oval(x, y - 52 * s, 16 * s, 5 * s, P.lava1) +
    oval(x, y - 53 * s, 9 * s, 3 * s, P.lava2) +
    '<path d="M' + q(x - 10 * s) + ' ' + q(y - 48 * s) + ' Q' + q(x - 16 * s) + ' ' + q(y - 30 * s) + ' ' + q(x - 8 * s) + ' ' + q(y - 18 * s) +
    '" stroke="' + P.lava1 + '" stroke-width="' + q(4 * s) + '" fill="none" stroke-linecap="round"/>' +
    '<path d="M' + q(x + 9 * s) + ' ' + q(y - 48 * s) + ' Q' + q(x + 22 * s) + ' ' + q(y - 34 * s) + ' ' + q(x + 16 * s) + ' ' + q(y - 20 * s) +
    '" stroke="' + P.lava1 + '" stroke-width="' + q(3.4 * s) + '" fill="none" stroke-linecap="round"/>' +
    circle(x - 6 * s, y - 63 * s, 5 * s, P.smoke, 0.75) +
    circle(x + 7 * s, y - 69 * s, 7 * s, P.smoke, 0.6) +
    circle(x + 17 * s, y - 61 * s, 4.5 * s, P.smoke, 0.5) +
    '</g>'
  )
}

function balloon(x, y, s, P) {
  const cy = y - 20 * s
  return (
    '<g>' +
    oval(x, cy, 15 * s, 17 * s, P.cap1) +
    oval(x - 5 * s, cy - 4 * s, 5 * s, 8 * s, P.accent, 0.55) +
    oval(x + 7 * s, cy + 5 * s, 4 * s, 7 * s, P.cap2, 0.8) +
    '<path d="M' + q(x - 10 * s) + ' ' + q(cy + 13 * s) + ' L' + q(x - 5 * s) + ' ' + q(cy + 26 * s) +
    ' M' + q(x + 10 * s) + ' ' + q(cy + 13 * s) + ' L' + q(x + 5 * s) + ' ' + q(cy + 26 * s) +
    '" stroke="' + P.trunk + '" stroke-width="' + q(1.4 * s) + '" fill="none"/>' +
    box(x - 5 * s, cy + 26 * s, 10 * s, 8 * s, 2 * s, P.trunk) +
    '</g>'
  )
}

function arc(cx, cy, r, color, w) {
  return (
    '<path d="M' + q(cx - r) + ' ' + q(cy) + ' A' + q(r) + ' ' + q(r) + ' 0 0 1 ' + q(cx + r) + ' ' + q(cy) +
    '" stroke="' + color + '" stroke-width="' + q(w) + '" fill="none" stroke-linecap="round"/>'
  )
}

function rainbow(cx, cy, s) {
  return (
    arc(cx, cy, 47 * s, '#FF9A9A', 5.5 * s) +
    arc(cx, cy, 41 * s, '#FFC46B', 5.5 * s) +
    arc(cx, cy, 35 * s, '#FFE27A', 5.5 * s) +
    arc(cx, cy, 29 * s, '#8FD9A8', 5.5 * s)
  )
}

function cloud(x, y, s, color, o) {
  const c = color || '#FFFFFF'
  return (
    '<g opacity="' + (o == null ? 0.92 : o) + '">' +
    circle(x - 13 * s, y, 8 * s, c) + circle(x, y - 6 * s, 11 * s, c) + circle(x + 13 * s, y - 1 * s, 9 * s, c) +
    box(x - 21 * s, y, 42 * s, 9 * s, 4.5 * s, c) +
    '</g>'
  )
}

/* ============================================================
   主题：每座岛一套配色 + 一组装饰
   ============================================================ */
const COMMON = {
  soil: '#3F7C2E', trunk: '#8B5A2B', leaf1: '#4FA83D', leaf2: '#2F7D32', leafHi: '#7BCB52',
  wall: '#FFF4DE', wallDark: '#BDB29A', roof: '#D2603A', door: '#B37B4A', window: '#FFE08A',
  snow: '#FFFFFF', pine1: '#2E8474', pine2: '#1F6357', palm1: '#4FA76C', palm2: '#2F7D4C',
  stem: '#F5E6D0', cap1: '#FF6B6B', cap2: '#FFB74D', stone1: '#D9B15E', stone2: '#B98D3E',
  lava1: '#FF7A3D', lava2: '#FFC14D', cloud: '#FFFFFF', gold: '#E8B94E', flag: '#D0483C',
  accent: '#FFFFFF', path: '#F2E3A6', ice1: '#E9FBFF', ice2: '#A8E4F5', rock: '#A97C51',
  rockDark: '#845C38', smoke: '#9A8E8A', tent1: '#EFD9A8', tentDark: '#C9A86A'
}

function pal(over) {
  return Object.assign({}, COMMON, over)
}

const THEMES = [
  {
    id: 'meadow',
    palette: pal({ rim: '#D9F6AC', base: '#A6DC63', deep: '#7FBE4A', shadow: '#5E9A33', soil: '#4A8F35', path: '#F4E6AA' }),
    decor: (P) =>
      roundTree(62, 108, 1.0, P) + roundTree(84, 86, 0.62, P) + roundTree(198, 96, 0.52, P) +
      bush(54, 122, 0.9, P) + house(178, 112, 0.84, P) +
      flower(48, 98, 2.6, P.accent) + flower(74, 124, 2.4, P.accent) + flower(204, 116, 2.2, P.accent) +
      ripple(140, 126, 24, P.path, 0.8)
  },
  {
    id: 'autumn',
    palette: pal({
      rim: '#FBD898', base: '#F2AC52', deep: '#D98B36', shadow: '#B36C25', soil: '#9A5A20',
      leaf1: '#F4A437', leaf2: '#E4572E', leafHi: '#FFD08A', trunk: '#7A482A', path: '#F6DFA6'
    }),
    decor: (P) =>
      roundTree(60, 104, 1.0, P) + roundTree(82, 84, 0.6, P) + roundTree(194, 92, 0.62, P) +
      roundTree(207, 116, 0.42, P) + campfire(160, 120, 0.82, P) + rock(48, 118, 0.58, P) +
      circle(112, 128, 2.6, P.leaf2, 0.9) + circle(126, 132, 2.2, P.leaf1, 0.9) + circle(182, 128, 2.4, P.leaf2, 0.9)
  },
  {
    id: 'desert',
    palette: pal({
      rim: '#FCEBB8', base: '#F4D98F', deep: '#DDB965', shadow: '#C29C4C', soil: '#C9A855',
      stone1: '#E3BD6C', stone2: '#B98D3E', path: '#FBEEC2', tent1: '#FBE9C2', tentDark: '#D8B77C'
    }),
    decor: (P) =>
      pyramid(184, 104, 0.92, P) + palm(58, 104, 0.95, P) + palm(84, 118, 0.55, P) +
      tent(164, 122, 0.68, P) + rock(48, 124, 0.45, P) +
      ripple(120, 116, 24, P.stone2, 0.55) + ripple(142, 128, 18, P.stone2, 0.5) +
      circle(202, 120, 3, P.stone2, 0.8) + circle(208, 114, 2.2, P.stone1, 0.9)
  },
  {
    id: 'quarry',
    palette: pal({
      rim: '#F3D6AE', base: '#C89765', deep: '#A2713F', shadow: '#855A31', soil: '#7E5630',
      rock: '#B58656', rockDark: '#8C6238', trunk: '#7A4F2C', stone1: '#C9A27A', stone2: '#9E7A54',
      path: '#EBD3AC'
    }),
    decor: (P) =>
      crane(72, 118, 1.08, P) +
      box(154, 116, 38, 13, 5, P.stone1) + box(161, 105, 28, 12, 5, P.stone2) + box(168, 95, 19, 10, 5, P.stone1) +
      rock(203, 110, 0.72, P) + rock(50, 126, 0.48, P) +
      circle(142, 128, 3, P.stone2, 0.9) + circle(96, 126, 2.4, P.stone1, 0.9)
  },
  {
    id: 'snow',
    palette: pal({
      rim: '#FFFFFF', base: '#F2FBFF', deep: '#D3ECF8', shadow: '#A9CBDF', soil: '#BBD8E8',
      wall: '#F7E7CE', roof: '#8C4E2E', door: '#7A4E2C', trunk: '#7A532F', smoke: '#CFE2EC', path: '#DCEFFA'
    }),
    decor: (P) =>
      pine(60, 108, 0.92, P) + pine(84, 86, 0.58, P) + pine(200, 102, 0.76, P) +
      house(160, 118, 0.68, P) +
      oval(120, 128, 20, 5, P.snow, 0.95) + oval(50, 124, 13, 4, P.snow, 0.95) + oval(204, 122, 15, 4.4, P.snow, 0.95) +
      circle(168, 86, 3.4, P.smoke, 0.85) + circle(175, 80, 4.2, P.smoke, 0.68) + circle(183, 76, 3, P.smoke, 0.52)
  },
  {
    id: 'castle',
    palette: pal({
      rim: '#F0E9DA', base: '#C9BA9E', deep: '#A69578', shadow: '#8C816B', soil: '#8A7E64',
      wall: '#F5ECDA', wallDark: '#B3A488', rock: '#B8AE96', rockDark: '#8F8570', path: '#E9E0CB'
    }),
    decor: (P) =>
      castle(158, 112, 0.96, P) + rock(58, 110, 0.78, P) + rock(78, 122, 0.48, P) +
      circle(198, 122, 3.2, P.rock, 0.85) + circle(46, 124, 2.8, P.rock, 0.85)
  },
  {
    id: 'mushroom',
    palette: pal({
      rim: '#E6C9FB', base: '#A47BD8', deep: '#7F55B4', shadow: '#5E3A8E', soil: '#4E2E78',
      cap1: '#FF6B6B', cap2: '#FFB74D', stem: '#F7E9D6', leaf1: '#8F6BD0', leaf2: '#5B3B94',
      leafHi: '#C9A6F5', trunk: '#4A2E72', rock: '#6F4BAE', rockDark: '#553689', path: '#E7D2FB',
      flag: '#FFD166', gold: '#FFE08A', ice1: '#E9FBFF', ice2: '#8FE3F7'
    }),
    decor: (P) =>
      mushroom(60, 108, 1.0, P, P.cap1) + mushroom(82, 122, 0.55, P, P.cap2) +
      mushroom(196, 102, 0.85, P, P.cap2) + mushroom(210, 118, 0.5, P, P.cap1) +
      crystal(166, 124, 0.42, P, '#C9A6F5') +
      circle(120, 128, 2.2, P.gold, 0.9) + circle(140, 132, 1.8, P.gold, 0.8) + circle(184, 128, 2, P.gold, 0.85)
  },
  {
    id: 'beach',
    palette: pal({
      rim: '#FFEFC2', base: '#F7D89A', deep: '#DDB26A', shadow: '#BE914D', soil: '#C79C58',
      flag: '#FF6B6B', accent: '#FFFFFF', wall: '#FFF8EE', roof: '#E4572E', path: '#FBEFC9'
    }),
    decor: (P) =>
      umbrella(60, 110, 0.95, P) + lighthouse(172, 106, 0.62, P) + palm(204, 112, 0.66, P) +
      ripple(120, 122, 26, P.stone2, 0.5) + ripple(146, 130, 18, P.stone2, 0.45) +
      circle(46, 126, 4.2, P.flag, 0.85) + circle(46, 126, 1.8, P.accent, 0.9)
  },
  {
    id: 'frost',
    palette: pal({
      rim: '#E9FBFF', base: '#CDEFF9', deep: '#9FD5EA', shadow: '#7BB3CB', soil: '#8FBFD6',
      ice1: '#F2FDFF', ice2: '#74C8E4', pine1: '#2E7C8A', pine2: '#235F6B', path: '#E3F5FC', snow: '#FFFFFF'
    }),
    decor: (P) =>
      crystal(62, 110, 0.95, P) + crystal(84, 88, 0.5, P) + crystal(196, 104, 0.8, P) +
      pine(174, 124, 0.5, P) + oval(130, 130, 18, 4, P.snow, 0.85) +
      circle(120, 124, 1.8, '#FFFFFF', 0.9) + circle(150, 132, 1.6, '#FFFFFF', 0.85)
  },
  {
    id: 'volcano',
    palette: pal({
      rim: '#E8A574', base: '#6E4B45', deep: '#4E3230', shadow: '#35201F', soil: '#33201E',
      rock: '#7C5A52', rockDark: '#5A3E38', trunk: '#4A332E', flag: '#FFB74D', path: '#F0B08A',
      smoke: '#9A8A86'
    }),
    decor: (P) =>
      volcano(150, 120, 0.95, P) + deadTree(58, 108, 0.85, P) +
      rock(200, 112, 0.7, P) + rock(46, 124, 0.5, P) +
      oval(78, 128, 16, 4.5, P.lava1, 0.9) + oval(78, 128, 8, 2.4, P.lava2, 0.9)
  },
  {
    id: 'sky',
    palette: pal({
      rim: '#FFFFFF', base: '#B9E28A', deep: '#8FCB63', shadow: '#6BA845', soil: '#5F9C3D',
      leaf1: '#5FB54A', leaf2: '#3E9133', leafHi: '#A5E06B', cap1: '#FF6B6B', cap2: '#FFD166',
      flag: '#FF8A8A', gold: '#FFD166', path: '#EDF6C8'
    }),
    decor: (P) =>
      rainbow(125, 98, 0.92) + balloon(196, 76, 0.8, P) +
      roundTree(60, 104, 0.86, P) + bush(82, 116, 0.6, P) + flower(100, 104, 2.4, P.accent) +
      cloud(72, 124, 0.85, P.cloud, 0.95) + cloud(128, 136, 0.66, P.cloud, 0.9) + cloud(184, 120, 0.8, P.cloud, 0.95)
  }
]

/* ============================================================
   雾岛（还没探索的关卡）：整体褪成灰蓝，读起来像雾里
   ============================================================ */
function mistTone(k) {
  switch (k) {
    case 'rim': return '#E9F1F8'
    case 'shadow': return '#7F94A8'
    case 'base': return '#C8D9E6'
    case 'deep': return '#ACBFD0'
    case 'soil': return '#93A9BC'
    case 'snow': case 'cloud': case 'wall': return '#DCE8F2'
    case 'leafHi': case 'ice1': return '#E1ECF5'
    default: return '#A6BBCD'
  }
}

function mistPalette(P) {
  const out = {}
  Object.keys(P).forEach((k) => { out[k] = mistTone(k) })
  return out
}

function paletteOf(theme, mist) {
  return mist ? mistPalette(theme.palette) : theme.palette
}

/* ============================================================
   单座岛
   ============================================================ */
function islandSvg(theme, seed, mist) {
  const P = paletteOf(theme, mist)
  // 每座岛的轮廓都不一样：宽高各自浮动、抖动幅度也略有差别
  const rx = 104 + (rnd(seed * 1.37) * 2 - 1) * 7
  const ry = 61 + (rnd(seed * 2.11) * 2 - 1) * 4.5
  const d = blobPath(125, 82, rx, ry, seed, 0.085)
  const parts = []
  // 立体厚底
  parts.push('<path d="' + d + '" fill="' + P.shadow + '" transform="translate(0 11)"/>')
  // 浅色厚边（参考图里岛外圈那圈奶油色）
  parts.push('<path d="' + d + '" fill="' + P.rim + '" stroke="' + P.rim + '" stroke-width="9" stroke-linejoin="round"/>')
  // 岛面（比外圈缩 0.875）
  parts.push('<g transform="translate(125 82) scale(0.875) translate(-125 -82)"><path d="' + d + '" fill="url(#g)"/></g>')
  // 顶面柔光
  parts.push('<ellipse cx="92" cy="50" rx="58" ry="16" fill="#FFFFFF" opacity=".16"/>')
  // 主题装饰
  parts.push(theme.decor(P))
  // 雾岛再叠两团薄雾
  if (mist) {
    parts.push('<ellipse cx="86" cy="124" rx="66" ry="14" fill="#FFFFFF" opacity=".42"/>')
    parts.push('<ellipse cx="176" cy="118" rx="52" ry="12" fill="#FFFFFF" opacity=".34"/>')
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 165">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + P.base + '"/><stop offset="1" stop-color="' + P.deep + '"/>' +
    '</linearGradient></defs>' + parts.join('') + '</svg>'
  )
}

/* ============================================================
   海面（背景板）：浪、云、浅滩光晕、虚线航线
   ============================================================ */
const CLOUD_SPOTS = [
  [0.055, 0.042, 1.5, 0.95], [0.955, 0.036, 1.3, 0.9],
  [0.028, 0.36, 1.12, 0.82], [0.975, 0.34, 1.2, 0.85],
  [0.06, 0.68, 1.3, 0.9], [0.96, 0.71, 1.18, 0.82],
  [0.04, 0.955, 1.22, 0.86], [0.965, 0.975, 1.38, 0.9]
]

function buildSea(H, centers) {
  const parts = []
  parts.push(
    '<defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#B4E8FA"/><stop offset=".55" stop-color="#93DCF6"/><stop offset="1" stop-color="#7AD0F0"/>' +
    '</linearGradient></defs>'
  )
  parts.push('<rect width="' + W + '" height="' + H + '" fill="url(#sea)"/>')
  parts.push(oval(W * 0.24, H * 0.15, 260, 150, '#FFFFFF', 0.16))
  parts.push(oval(W * 0.82, H * 0.62, 220, 130, '#FFFFFF', 0.1))

  // 小浪纹（避开岛屿）
  for (let i = 0; i < 34; i++) {
    const x = rnd(i * 1.73 + 5) * W
    const y = rnd(i * 2.41 + 11) * H
    let near = false
    for (let j = 0; j < centers.length; j++) {
      const dx = (x - centers[j][0]) / 168
      const dy = (y - centers[j][1]) / 108
      if (dx * dx + dy * dy < 1) { near = true; break }
    }
    if (near || x < 26 || x > W - 40 || y < 40) continue
    const w = 16 + rnd(i * 3.7) * 12
    parts.push(
      '<path d="M' + q(x - w / 2) + ' ' + q(y) + ' q' + q(w / 4) + ' ' + q(-w / 5) + ' ' + q(w / 2) + ' 0 q' +
      q(w / 4) + ' ' + q(w / 5) + ' ' + q(w / 2) + ' 0" stroke="#FFFFFF" stroke-width="3" fill="none" stroke-linecap="round" opacity=".32"/>'
    )
  }

  // 浅浅的浅滩光晕
  centers.forEach((c) => {
    parts.push(oval(c[0], c[1] + 6, 132, 84, '#FFFFFF', 0.28))
    parts.push(
      '<ellipse cx="' + q(c[0]) + '" cy="' + q(c[1] + 6) + '" rx="158" ry="102" fill="none" stroke="#FFFFFF" stroke-width="5" opacity=".2"/>'
    )
  })

  // 虚线航线（岛与岛之间）
  const trail = curveThrough(centers)
  if (trail) {
    parts.push(
      '<path d="' + trail + '" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-dasharray="0.1 15" opacity=".9"/>'
    )
  }

  // 云（先画底部阴影再画云朵）
  CLOUD_SPOTS.forEach((c) => {
    const x = c[0] * W
    const y = c[1] * H
    const s = c[2]
    parts.push(cloud(x + 5 * s, y + 7 * s, s * 0.95, '#BFE6F8', 0.55))
    parts.push(cloud(x, y, s, '#FFFFFF', c[3]))
  })

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '">' + parts.join('') + '</svg>'
}

/* ============================================================
   整张海图：首页的章节岛 / 章节内的关卡岛
   ============================================================ */
function gridSpot(i, count) {
  const row = Math.floor(i / 2)
  const col = i % 2
  const alone = col === 0 && i === count - 1 && count % 2 === 1
  let cx
  if (alone) cx = W / 2
  else if (row % 2 === 0) cx = col === 0 ? X_LEFT : X_RIGHT
  else cx = col === 0 ? X_RIGHT : X_LEFT
  return { row: row, cx: cx }
}

function chapterState(u, doneCount, levelCount, stars) {
  if (u.state) return u.state
  if (levelCount > 0 && doneCount >= levelCount) return 'done'
  if (doneCount > 0 || stars > 0) return 'doing'
  return 'todo'
}

/**
 * 首页：一章一座岛。章节岛永远保留主题色（不然整片海会灰掉），
 * 用名牌上的「已通关 / 已完成 x/y / 待挑战」区分状态。
 */
function buildChapterMap(units) {
  const list = units || []
  const count = list.length
  const rows = Math.max(1, Math.ceil(count / 2))
  const H = BASE_Y + (rows - 1) * PITCH + 188
  const centers = []
  const nodes = []

  list.forEach((u, i) => {
    const spot = gridSpot(i, count)
    const cy = BASE_Y + spot.row * PITCH
    const theme = THEMES[i % THEMES.length]
    const P = paletteOf(theme, false)
    const levels = u.levels || []
    const levelCount = Number(u.levelCount || levels.length)
    const doneCount = Number(u.doneCount || 0)
    const stars = Number(u.stars || 0)
    const maxStars = levelCount * 3
    const state = chapterState(u, doneCount, levelCount, stars)
    const started =
      typeof u.startedCount === 'number'
        ? u.startedCount
        : (levels || []).filter((lv) => lv.state && lv.state !== 'todo').length

    let metaText = levelCount + ' 关待挑战'
    if (state === 'done') metaText = '已通关 · ★' + stars + '/' + maxStars
    else if (state === 'doing') {
      metaText = doneCount > 0 ? '已完成 ' + doneCount + '/' + levelCount + ' 关' : Math.max(1, started) + ' 关进行中'
    }

    const node = Object.assign({}, u)
    delete node.levels
    Object.assign(node, {
      order: i + 1,
      left: spot.cx - ISL_W / 2,
      top: cy - ISL_H / 2,
      art: dataUri(islandSvg(theme, i * 29 + 5, false)),
      tint: P.base,
      theme: theme.id,
      state: state,
      doneCount: doneCount,
      levelCount: levelCount,
      stars: stars,
      maxStars: maxStars,
      percent: levelCount ? Math.round((doneCount / levelCount) * 100) : 0,
      metaText: metaText,
      isNext: !!u.isNext
    })
    nodes.push(node)
    centers.push([spot.cx, cy])
  })

  return {
    W: W,
    H: H,
    sea: dataUri(buildSea(H, centers)),
    nodes: nodes
  }
}

/**
 * 章节内页：把这一章的每一关画成一座小岛。
 * opts.ribbon === false 时不画章节木牌、顶部留白收紧（页面自己已有章节头）。
 */
function buildMap(units, opts) {
  const list = units || []
  const showRibbon = !opts || opts.ribbon !== false
  const baseY = showRibbon ? BASE_Y : 168
  const seq = []
  const rawRibbons = []

  list.forEach((u) => {
    const start = seq.length
    const levels = u.levels || []
    levels.forEach((lv) => seq.push(lv))
    rawRibbons.push({
      start: start,
      title: u.title || '',
      done: Number(u.doneCount || 0),
      total: Number(u.levelCount || levels.length),
      color: u.color || '#4FA8E0'
    })
  })

  const count = seq.length
  const rows = Math.max(1, Math.ceil(count / 2))
  const H = baseY + (rows - 1) * PITCH + 188
  const centers = []
  const nodes = []

  seq.forEach((lv, i) => {
    const spot = gridSpot(i, count)
    const cx = spot.cx
    const cy = baseY + spot.row * PITCH

    const theme = THEMES[i % THEMES.length]
    const mist = lv.state === 'todo'
    const P = paletteOf(theme, mist)

    nodes.push(
      Object.assign({}, lv, {
        order: i + 1,
        left: cx - ISL_W / 2,
        top: cy - ISL_H / 2,
        art: dataUri(islandSvg(theme, i * 13 + 7, mist)),
        tint: P.base,
        theme: theme.id
      })
    )
    centers.push([cx, cy])
  })

  const ribbons = showRibbon
    ? rawRibbons.map((rb) => {
        const row = Math.floor(rb.start / 2)
        return Object.assign({}, rb, {
          top: row === 0 ? TOP_RIBBON : baseY + row * PITCH - 144
        })
      })
    : []

  return {
    W: W,
    H: H,
    sea: dataUri(buildSea(H, centers)),
    ribbons: ribbons,
    nodes: nodes
  }
}

module.exports = {
  buildChapterMap: buildChapterMap,
  buildMap: buildMap,
  islandSvg: islandSvg,
  paletteOf: paletteOf,
  THEMES: THEMES,
  dataUri: dataUri,
  b64: b64,
  W: W,
  ISL_W: ISL_W,
  ISL_H: ISL_H
}
