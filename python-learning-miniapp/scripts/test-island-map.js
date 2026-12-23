/**
 * 闯关海图自检：节点生成、版面约束、雾岛状态、首页接线。
 * 用法：node scripts/test-island-map.js
 */
const path = require('path')
const fs = require('fs')
const ROOT = path.join(__dirname, '..')
const map = require(path.join(ROOT, 'utils/island-map'))

let failed = 0
function assert(cond, msg, extra) {
  if (!cond) {
    console.error('  ✗ ' + msg + (extra ? '  →  ' + extra : ''))
    failed += 1
  } else {
    console.log('  ✓ ' + msg)
  }
}

function decode(uri) {
  if (!uri || uri.indexOf('data:image/svg+xml;base64,') !== 0) return ''
  return Buffer.from(uri.split(',')[1], 'base64').toString('utf8')
}

function isAscii(str) {
  for (let i = 0; i < str.length; i++) if (str.charCodeAt(i) > 126) return false
  return true
}

function makeUnits(states) {
  const titles = ['CH1-Python基础', 'CH2-Python序列之列表', 'CH4-Python控制结构与字符串']
  const colors = ['#58CC02', '#1CB0F6', '#CE82FF']
  const groups = [[0, 4], [4, 8], [8, 11]]
  let id = 1
  return groups.map((g, gi) => {
    const levels = []
    for (let i = g[0]; i < g[1]; i++) {
      const st = states[i] || 'todo'
      levels.push({
        id: id, title: '测试关卡 ' + id, state: st,
        stars: st === 'done' ? 3 : st === 'doing' ? 1 : 0,
        bestScoreText: st === 'todo' ? '0' : '90',
        nextId: '', isNext: false
      })
      id += 1
    }
    return {
      title: titles[gi], color: colors[gi], levels: levels,
      doneCount: levels.filter((l) => l.state === 'done').length,
      levelCount: levels.length
    }
  })
}

const mixed = [
  'done', 'done', 'doing', 'todo',
  'done', 'done', 'done', 'todo',
  'todo', 'todo', 'todo'
]

/* ========== [1] 基本结构 ========== */
console.log('\n[1] buildMap 结构')
const units = makeUnits(mixed)
const m = map.buildMap(units)

assert(m.nodes.length === 11, '11 关 → 11 座岛')
assert(m.ribbons.length === 3, '3 章 → 3 块木牌')
assert(m.nodes.every((n, i) => n.order === i + 1), '关卡序号连续 1..11')
assert(m.nodes[0].art.indexOf('data:image/svg+xml;base64,') === 0, '岛屿图是 SVG data URI')

const firstSvg = decode(m.nodes[0].art)
assert(firstSvg.indexOf('<svg') === 0 && firstSvg.indexOf('viewBox="0 0 250 165"') > 0, '岛屿 SVG 尺寸 250×165')
assert(isAscii(firstSvg), '岛屿 SVG 纯 ASCII（base64 后不会乱码）')

const seaSvg = decode(m.sea)
assert(seaSvg.indexOf('<svg') === 0 && seaSvg.indexOf('viewBox="0 0 ' + map.W + ' ' + m.H + '"') > 0, '海面 SVG 与海图同尺寸')
assert(isAscii(seaSvg), '海面 SVG 纯 ASCII')

const payload = JSON.stringify(m)
assert(payload.length < 160000, '海图数据量 ' + Math.round(payload.length / 1024) + 'KB，可安全 setData', payload.length + ' chars')

/* ========== [2] 版面约束 ========== */
console.log('\n[2] 版面约束：不出界、不互相压')
assert(m.nodes.every((n) => n.left >= 0 && n.left + map.ISL_W <= map.W), '所有岛在左右边界内')
assert(m.nodes.every((n) => n.top >= 0 && n.top + map.ISL_H <= m.H), '所有岛在上下边界内')

let overlap = null
for (let i = 0; i < m.nodes.length && !overlap; i++) {
  for (let j = i + 1; j < m.nodes.length; j++) {
    const a = m.nodes[i], b = m.nodes[j]
    const hit = a.left < b.left + map.ISL_W + 8 && b.left < a.left + map.ISL_W + 8 &&
      a.top < b.top + map.ISL_H + 8 && b.top < a.top + map.ISL_H + 8
    if (hit) { overlap = [a.order, b.order]; break }
  }
}
assert(!overlap, '岛屿之间不重叠', overlap && ('第 ' + overlap[0] + ' 关与第 ' + overlap[1] + ' 关'))

const RIBBON_H = 52
const PLATE_MAX = 100
let clash = null
m.ribbons.forEach((rb) => {
  if (clash) return
  const top = rb.top
  // 木牌横跨中部，直接看纵向区间是否压到任何一座岛（含名牌）
  for (let i = 0; i < m.nodes.length; i++) {
    const n = m.nodes[i]
    const islandTop = n.top
    const islandBottom = n.top + map.ISL_H + PLATE_MAX
    if (top < islandBottom && islandTop < top + RIBBON_H) { clash = rb.title + ' × 第 ' + n.order + ' 关'; break }
  }
})
assert(!clash, '章节木牌不压任何岛屿 / 名牌', clash)

/* ========== [3] 雾岛与状态 ========== */
console.log('\n[3] 状态：未探索褪成雾岛，已探索用主题色')
const todo = m.nodes[3]
const done = m.nodes[0]
const doing = m.nodes[2]
assert(todo.state === 'todo' && todo.tint === '#C8D9E6', 'todo 岛用雾色底（#C8D9E6）')
assert(decode(todo.art).indexOf('#E9F1F8') > 0, 'todo 岛 SVG 也是雾调（rim #E9F1F8）')
assert(done.state === 'done' && done.tint !== '#C8D9E6', 'done 岛保留主题色')
assert(doing.state === 'doing' && doing.tint !== '#C8D9E6', 'doing 岛保留主题色')
assert(done.art !== todo.art, '同一座岛在两种状态下画面不同')

/* ========== [4] 主题 ========== */
console.log('\n[4] 主题：11 套各不重复')
assert(map.THEMES.length === 11, '共 11 个主题')
const ids = map.THEMES.map((t) => t.id)
assert(new Set(ids).size === 11, '主题 id 不重复')
const arts = map.THEMES.map((t, i) => map.dataUri(map.islandSvg(t, i * 13 + 7, false)))
assert(new Set(arts).size === 11, '11 个主题画出来各不相同')
assert(arts.every((u) => isAscii(decode(u))), '全部主题 SVG 纯 ASCII')
assert(map.THEMES.every((t) => t.decor && typeof t.decor === 'function'), '每个主题都有装饰绘制')
const mistArts = map.THEMES.map((t, i) => map.dataUri(map.islandSvg(t, i * 13 + 7, true)))
assert(mistArts.every((u) => isAscii(decode(u))), '雾岛 SVG 也纯 ASCII')

/* ========== [5] 章节木牌 ========== */
console.log('\n[5] 章节木牌')
assert(m.ribbons[0].title === 'CH1-Python基础' && m.ribbons[0].done === 2 && m.ribbons[0].total === 4, '第一章进度 2/4')
assert(m.ribbons[1].done === 3 && m.ribbons[1].total === 4, '第二章进度 3/4')
assert(m.ribbons[2].done === 0 && m.ribbons[2].total === 3, '第三章进度 0/3')
assert(m.ribbons.map((r) => r.top).join(',') === '96,796,1436', '木牌位置随行变化（96 / 796 / 1436）')
assert(m.ribbons.every((r) => r.color), '木牌带章节色点')

/* ========== [6] 极端关数 ========== */
console.log('\n[6] 关数变化也不翻车')
const one = map.buildMap([{ title: 'U', color: '#58CC02', doneCount: 0, levelCount: 1, levels: [{ id: 1, title: 'only', state: 'todo', stars: 0, bestScoreText: '0' }] }])
assert(one.nodes.length === 1 && one.nodes[0].left === 228, '只有 1 关时居中')
assert(one.H === 488, '1 关海图高度 488')
const two = map.buildMap([{ title: 'U', color: '#58CC02', doneCount: 0, levelCount: 2, levels: [
  { id: 1, title: 'a', state: 'todo', stars: 0, bestScoreText: '0' },
  { id: 2, title: 'b', state: 'todo', stars: 0, bestScoreText: '0' }
] }])
assert(two.nodes.length === 2 && two.H === 488 && two.nodes[0].left < two.nodes[1].left, '2 关同一行左右排开')
const empty = map.buildMap([])
assert(empty.nodes.length === 0 && empty.ribbons.length === 0, '空数据不报错')

/* ========== [7] 首页接线 ========== */
console.log('\n[7] 首页接线')
const wxml = fs.readFileSync(path.join(ROOT, 'pages/index/index.wxml'), 'utf8')
const wxss = fs.readFileSync(path.join(ROOT, 'pages/index/index.wxss'), 'utf8')
const js = fs.readFileSync(path.join(ROOT, 'pages/index/index.js'), 'utf8')

assert(wxml.indexOf('item.map.nodes') > 0 && wxml.indexOf('item.map.ribbons') > 0, 'WXML 遍历海图数据')
assert(wxml.indexOf('node.art') > 0 && wxml.indexOf('node.left') > 0 && wxml.indexOf('node.top') > 0, '岛屿用 JS 算好的坐标和插画')
assert(wxml.indexOf('background-color: {{node.tint}}') === -1, '岛不铺整块底色（方形底会露出来）')
assert(wxml.indexOf('align-self') === -1 && wxml.indexOf('class="node ') === -1, '旧蛇形节点已移除')
assert(wxss.indexOf('.isl-art') > 0 && wxss.indexOf('.ribbon') > 0 && wxss.indexOf('.sea') > 0, '海图样式就位')
assert(js.indexOf("require('../../utils/island-map')") > 0, '首页引入海图模块')
assert(js.indexOf('course.map = islandMap.buildMap(course.units)') > 0, 'applyData 里为每章生成海图')

// 直接跑一次 applyData，确认数据链路
function mockModule(rel, exports) {
  const file = require.resolve(path.join(ROOT, rel))
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exports }
}
mockModule('utils/request.js', { request: () => Promise.resolve([]) })
mockModule('utils/auth.js', { ensureLogin: () => Promise.resolve() })
mockModule('utils/skin.js', { apply: () => ({}), getSkin: () => ({ id: 'classic' }), fromStats: () => null })
global.wx = { getStorageSync: () => '', setStorageSync: () => {} }
let page = null
global.Page = (o) => { page = o }
require(path.join(ROOT, 'pages/index/index.js'))
page.data = {}
page.setData = function (patch) { Object.assign(this.data, patch) }

const courses = [{
  id: 1, title: 'Python 程序设计', description: '题库',
  units: [
    { id: 1, title: 'CH1-Python基础', levels: [{ id: 101, title: '行与缩进' }, { id: 102, title: '标识符与保留字' }] },
    { id: 2, title: 'CH2-Python序列之列表', levels: [{ id: 103, title: '列表元素的增删改' }] }
  ]
}]
const flat = [
  { id: 101, title: '行与缩进' },
  { id: 102, title: '标识符与保留字' },
  { id: 103, title: '列表元素的增删改' }
]
const progresses = [
  { is_completed: true, stars: 3, best_score: 100, attempts: 2 },
  { is_completed: false, stars: 0, best_score: 0, attempts: 0 },
  { is_completed: false, stars: 0, best_score: 0, attempts: 1 }
]
page.applyData(courses, flat, progresses)

const out = page.data.courses[0]
assert(out.map && out.map.nodes.length === 3, 'applyData 产出 3 座岛')
assert(out.map.nodes[0].state === 'done' && out.map.nodes[0].order === 1, '第 1 关已通关')
assert(out.map.nodes[1].state === 'todo' && out.map.nodes[1].isNext === true, '第 2 关是下一关且未探索')
assert(out.map.nodes[2].state === 'doing', '第 3 关进行中')
assert(out.map.ribbons.length === 2 && out.map.ribbons[1].done === 0, '木牌按单元统计')
assert(out.units.length === 2 && out.units[0].doneCount === 1, '原单元数据仍保留（进度/百分比）')

console.log('\n' + (failed === 0 ? '全部通过' : failed + ' 项失败'))
process.exit(failed ? 1 : 0)
