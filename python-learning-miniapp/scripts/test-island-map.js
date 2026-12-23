/**
 * 闯关海图自检：
 *   首页 = 一章一座岛；章节页 = 关卡路线卡片（level-trail）。
 * 覆盖：节点生成、版面约束、章节状态文案、主题、关卡路线、首页与章节页接线、结算「下一关」顺序。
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
    const doneCount = levels.filter((l) => l.state === 'done').length
    const startedCount = levels.filter((l) => l.state !== 'todo').length
    return {
      id: gi + 1,
      title: titles[gi], color: colors[gi], levels: levels,
      doneCount: doneCount,
      startedCount: startedCount,
      levelCount: levels.length,
      stars: levels.reduce((sum, l) => sum + l.stars, 0),
      maxStars: levels.length * 3,
      state: doneCount === levels.length ? 'done' : startedCount > 0 ? 'doing' : 'todo'
    }
  })
}

function assertInBounds(m, tag) {
  assert(m.nodes.every((n) => n.left >= 0 && n.left + map.ISL_W <= map.W), tag + '：所有岛在左右边界内')
  assert(m.nodes.every((n) => n.top >= 0 && n.top + map.ISL_H <= m.H), tag + '：所有岛在上下边界内')
  let overlap = null
  for (let i = 0; i < m.nodes.length && !overlap; i++) {
    for (let j = i + 1; j < m.nodes.length; j++) {
      const a = m.nodes[i], b = m.nodes[j]
      const hit = a.left < b.left + map.ISL_W + 8 && b.left < a.left + map.ISL_W + 8 &&
        a.top < b.top + map.ISL_H + 8 && b.top < a.top + map.ISL_H + 8
      if (hit) { overlap = [a.order, b.order]; break }
    }
  }
  assert(!overlap, tag + '：岛屿之间不重叠', overlap && ('第 ' + overlap[0] + ' 与第 ' + overlap[1]))
}

const mixed = [
  'done', 'done', 'doing', 'todo',
  'done', 'done', 'done', 'todo',
  'todo', 'todo', 'todo'
]

/* ========== [1] 首页：章节海图结构 ========== */
console.log('\n[1] buildChapterMap 结构（首页：一章一座岛）')
const units = makeUnits(mixed)
const chMap = map.buildChapterMap(units)

assert(chMap.nodes.length === 3, '3 章 → 3 座章节岛')
assert(chMap.ribbons === undefined, '章节海图不再有单独的章节木牌')
assert(chMap.nodes.every((n, i) => n.order === i + 1), '章节序号连续 1..3')
assert(chMap.nodes.every((n) => !n.levels), '节点不携带 levels 明细（控制 setData 体积）')
assert(chMap.nodes[0].art.indexOf('data:image/svg+xml;base64,') === 0, '章节岛图是 SVG data URI')

const firstSvg = decode(chMap.nodes[0].art)
assert(firstSvg.indexOf('<svg') === 0 && firstSvg.indexOf('viewBox="0 0 250 165"') > 0, '岛屿 SVG 尺寸 250×165')
assert(isAscii(firstSvg), '岛屿 SVG 纯 ASCII（base64 后不会乱码）')

const chSeaSvg = decode(chMap.sea)
assert(
  chSeaSvg.indexOf('<svg') === 0 &&
    chSeaSvg.indexOf('viewBox="0 0 ' + map.W + ' ' + chMap.H + '"') > 0,
  '章节海面 SVG 与海图同尺寸'
)
assert(isAscii(chSeaSvg), '海面 SVG 纯 ASCII')
assert(chMap.nodes[0].theme !== chMap.nodes[1].theme && chMap.nodes[1].theme !== chMap.nodes[2].theme, '每章换一个主题')
assert(chMap.nodes[0].title === 'CH1-Python基础' && chMap.nodes[0].color === '#58CC02', '章节岛保留标题与章节色')
assert(JSON.stringify(chMap).length < 90000, '章节海图数据量 ' + Math.round(JSON.stringify(chMap).length / 1024) + 'KB，可安全 setData')

/* ========== [2] 首页：版面约束 ========== */
console.log('\n[2] 章节海图版面：不出界、不互相压')
assertInBounds(chMap, '3 章')
assert(chMap.H === 808, '3 章两行，海图高度 808')
assert(chMap.nodes[0].left === 63 && chMap.nodes[1].left === 393, '第一行左右各一座')
assert(chMap.nodes[2].left === 228, '单数最后一章居中')

const oneChapter = map.buildChapterMap([units[0]])
assert(oneChapter.nodes.length === 1 && oneChapter.nodes[0].left === 228, '只有 1 章时居中')
assert(oneChapter.H === 488, '1 章海图高度 488')
const twoChapters = map.buildChapterMap(units.slice(0, 2))
assert(twoChapters.nodes.length === 2 && twoChapters.H === 488 && twoChapters.nodes[0].left < twoChapters.nodes[1].left, '2 章同一行左右排开')
const fourChapters = map.buildChapterMap(units.concat([units[0]]))
assert(fourChapters.nodes.length === 4 && fourChapters.H === 808, '4 章两行排开')
assertInBounds(fourChapters, '4 章')
assert(map.buildChapterMap([]).nodes.length === 0, '空章节列表不报错')

/* ========== [3] 章节状态：永远彩色，靠文案区分 ========== */
console.log('\n[3] 章节状态：保留主题色，用名牌文案区分')
const c0 = chMap.nodes[0]
const c1 = chMap.nodes[1]
const c2 = chMap.nodes[2]
assert(c0.state === 'doing' && c0.metaText === '已完成 2/4 关', '已完成一部分：2/4 关')
assert(c1.state === 'doing' && c1.metaText === '已完成 3/4 关', '3/4 关')
assert(c2.state === 'todo' && c2.metaText === '3 关待挑战', '未开始：3 关待挑战')
assert(c2.tint !== '#C8D9E6', '未开始的章节岛也用主题色（不褪成灰雾）')
assert(c2.art === map.dataUri(map.islandSvg(map.THEMES[2], 2 * 29 + 5, false)), '章节岛走非雾版插画')

const doneChapter = map.buildChapterMap([{
  id: 9, title: 'D', color: '#58CC02', doneCount: 4, levelCount: 4, stars: 10, state: 'done'
}]).nodes[0]
assert(doneChapter.state === 'done' && doneChapter.metaText === '已通关 · ★10/12' && doneChapter.percent === 100, '全通关章节：星级进度')
const startedChapter = map.buildChapterMap([{
  id: 9, title: 'S', color: '#58CC02', doneCount: 0, levelCount: 2, startedCount: 1, state: 'doing'
}]).nodes[0]
assert(startedChapter.metaText === '1 关进行中', '一关都没通但动过：进行中')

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

/* ========== [5] 章节页：关卡路线（level-trail） ========== */
console.log('\n[5] level-trail 关卡路线（一关一张关卡卡）')
const levelTrail = require(path.join(ROOT, 'utils/level-trail'))
const trailLevels = [
  { id: 1, title: '行与缩进', state: 'done', stars: 3, bestScoreText: '100' },
  { id: 2, title: '标识符与保留字', state: 'doing', stars: 2, bestScoreText: '86' },
  { id: 3, title: '注释', state: 'todo', stars: 0, bestScoreText: '0', isNext: true },
  { id: 4, title: '输入输出', state: 'todo', stars: 0, bestScoreText: '0' }
]
const trail = levelTrail.buildTrail(trailLevels, '#1CB0F6')
const C = '#1CB0F6'

assert(trail.length === 4, '4 关 → 4 张关卡卡')
assert(trail.every((t, i) => t.no === i + 1), '关卡序号从 1 开始连续')
assert(trail[0].isLast === false && trail[3].isLast === true, '只有最后一张卡标记 isLast（不画连接虚线）')
assert(trail[0].stateLabel === '已通关' && trail[1].stateLabel === '进行中', '已通关 / 进行中文案')
assert(trail[2].stateLabel === '出发' && trail[3].stateLabel === '待挑战', '推荐关卡标「出发」，其余未挑战标「待挑战」')
assert(trail[0].goText === '复习' && trail[1].goText === '继续' && trail[2].goText === '开始', '按钮文案：复习 / 继续 / 开始')

assert(trail[0].badgeStyle.indexOf('background:' + C) === 0 && trail[0].badgeStyle.indexOf('box-shadow') > 0, '已通关徽章用章节主色')
assert(trail[1].badgeStyle.indexOf('background:' + C) === 0, '进行中徽章用章节主色')
assert(trail[3].badgeStyle === '' && trail[3].goStyle === '', '未开始的关卡不铺主色（灰底待挑战）')
assert(trail[2].badgeStyle.indexOf('background:' + C) === 0 && trail[2].goStyle.indexOf('background:' + C) === 0, '推荐关卡即使未开始也高亮')
assert(trail[2].cardStyle === 'border-color:' + C && trail[2].tagStyle === 'background:' + C + ';color:#FFFFFF', '推荐关卡卡片描边 + 标签上主色')
assert(trail[0].cardStyle === '' && trail[0].tagStyle === '', '普通关卡卡片不带额外描边/标签色')
assert(trail.every((t) => t.pingStyle === 'border-color:' + C), '脉冲圈统一用章节主色')
assert(trail[3].goStyle === '' && trail[0].goStyle.indexOf('background:' + C) === 0, '开始按钮：进行过的主色实心，没开始过的灰色')

// 不传颜色时兜底默认绿；空列表不报错
const plain = levelTrail.buildTrail([{ id: 9, title: '只有一关', state: 'todo', stars: 0, bestScoreText: '0' }])
assert(plain.length === 1 && plain[0].isLast === true && plain[0].stateLabel === '待挑战', '只有一关也标记 isLast')
assert(plain[0].badgeStyle === '' && plain[0].goStyle === '', '未开始的关卡保持灰色')
assert(levelTrail.buildTrail([], '#1CB0F6').length === 0 && levelTrail.buildTrail().length === 0, '空数据 / 无 color 不报错')
const fallback = levelTrail.buildTrail([{ id: 1, title: 'x', state: 'done', stars: 1, bestScoreText: '60' }])
assert(fallback[0].badgeStyle.indexOf('#58CC02') > 0, '没传章节色时兜底默认绿')

/* ========== [6] 首页接线 ========== */
console.log('\n[6] 首页接线')
const wxml = fs.readFileSync(path.join(ROOT, 'pages/index/index.wxml'), 'utf8')
const wxss = fs.readFileSync(path.join(ROOT, 'pages/index/index.wxss'), 'utf8')
const js = fs.readFileSync(path.join(ROOT, 'pages/index/index.js'), 'utf8')

assert(wxml.indexOf('item.map.nodes') > 0 && wxml.indexOf('item.map.ribbons') === -1, '首页只遍历章节岛')
assert(wxml.indexOf('onChapterTap') > 0 && wxml.indexOf('onLevelTap') === -1, '点章节岛进入章节')
assert(wxml.indexOf('第 {{node.order}} 章') > 0 && wxml.indexOf('{{node.metaText}}') > 0, '章节岛写「第 N 章」与状态文案')
assert(wxml.indexOf('node.art') > 0 && wxml.indexOf('node.left') > 0 && wxml.indexOf('node.top') > 0, '岛屿用 JS 算好的坐标和插画')
assert(wxml.indexOf('background-color: {{node.tint}}') === -1, '岛不铺整块底色（方形底会露出来）')
assert(wxml.indexOf('align-self') === -1 && wxml.indexOf('class="node ') === -1, '旧蛇形节点已移除')
assert(wxss.indexOf('.isl-art') > 0 && wxss.indexOf('.isl-count') > 0 && wxss.indexOf('.sea') > 0, '海图样式就位')
assert(js.indexOf("require('../../utils/island-map')") > 0, '首页引入海图模块')
assert(js.indexOf('course.map = islandMap.buildChapterMap(course.units)') > 0, 'applyData 里按章节生成海图')
assert(js.indexOf('pages/chapter/chapter?id=') > 0, '点岛跳转章节页')
assert(js.indexOf('levelChain.set(flat)') > 0, '首页把全部关卡顺序记下来给「下一关」用')

// 直接跑一次 applyData，确认数据链路
function mockModule(rel, exports) {
  const file = require.resolve(path.join(ROOT, rel))
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exports }
}
const requestMock = { request: () => Promise.resolve([]) }
mockModule('utils/request.js', requestMock)
mockModule('utils/auth.js', { ensureLogin: () => Promise.resolve() })
mockModule('utils/skin.js', { apply: () => ({}), getSkin: () => ({ id: 'classic' }), fromStats: () => null })
global.wx = {
  getStorageSync: () => '',
  setStorageSync: () => {},
  setNavigationBarTitle: () => {},
  navigateTo: () => {},
  redirectTo: () => {},
}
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
const chain = require(path.join(ROOT, 'utils/level-chain'))
assert(out.map && out.map.nodes.length === 2, 'applyData 产出 2 座章节岛（不是 3 座关卡岛）')
assert(out.units[0].doneCount === 1 && out.units[0].stars === 3 && out.units[0].maxStars === 6, '章节星星/最高星按关卡汇总')
assert(out.units[0].state === 'doing' && out.units[0].percent === 50, '章节进度/状态正确')
assert(out.units[1].state === 'doing' && out.units[1].doneCount === 0, '只挑战过一关也算进行中')
assert(out.map.nodes[0].isNext === true && out.map.nodes[1].isNext === false, '下一关所在章节带「出发」气泡')
assert(out.map.nodes[0].metaText === '已完成 1/2 关', '章节岛名牌给出进度文案')
assert(out.map.nodes[1].metaText === '1 关进行中', '未通关但挑战过的章节文案')
assert(out.units.length === 2 && out.units[0].levels.length === 2, '原单元/关卡数据仍保留')
assert(chain.nextOf(101).nextId === 102, '顺序缓存：第 1 关的下一关是第 2 关')
assert(chain.nextOf(102).nextId === 103, '顺序缓存：跨章节也能找到下一关')
assert(chain.nextOf(103).nextId === '', '顺序缓存：最后一关没有下一关')

/* ========== [7] 章节页接线 ========== */
console.log('\n[7] 章节页接线与数据链路')
const cJsPath = path.join(ROOT, 'pages/chapter/chapter.js')
const cWxml = fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.wxml'), 'utf8')
const cWxss = fs.readFileSync(path.join(ROOT, 'pages/chapter/chapter.wxss'), 'utf8')
const cJs = fs.readFileSync(cJsPath, 'utf8')
const appJson = fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')

assert(fs.existsSync(path.join(ROOT, 'pages/chapter/chapter.json')), '章节页四件套齐全')
assert(appJson.indexOf('pages/chapter/chapter') > 0, 'app.json 已注册章节页')
assert(cWxml.indexOf('unit.levels') > 0 && cWxml.indexOf('onLevelTap') > 0, '章节页遍历关卡卡片并可点击')
assert(cWxml.indexOf('trail-step') > 0 && cWxml.indexOf('trail-badge') > 0 && cWxml.indexOf('trail-line') > 0, '章节页画路线 + 编号徽章 + 连接虚线')
assert(cWxml.indexOf('class="sea"') === -1 && cWxml.indexOf('isl-art') === -1 && cWxml.indexOf('map.nodes') === -1, '章节页不再用小岛/海图表示关卡')
assert(cWxml.indexOf('ch-head') > 0 && cWxml.indexOf('第 {{item.no}} 关') > 0, '章节头 + 关卡编号')
assert(cWxml.indexOf('item.stateLabel') > 0 && cWxml.indexOf('item.goText') > 0 && cWxml.indexOf('item.badgeStyle') > 0, '状态标签 / 按钮文案 / 徽章上色走 level-trail 产出')
assert(cWxml.indexOf('item.isNext') > 0 && cWxml.indexOf('trail-ping') > 0, '推荐关卡有脉冲圈与「出发」标签')
assert(cWxss.indexOf('.ch-head') > 0 && cWxss.indexOf('.trail-step') > 0 && cWxss.indexOf('.trail-badge') > 0, '章节页路线样式就位')
assert(cWxss.indexOf('.trail-card') > 0 && cWxss.indexOf('.trail-go') > 0 && cWxss.indexOf('.trail-star') > 0, '关卡卡 / 按钮 / 星星样式就位')
assert(cWxss.indexOf('.sea') === -1 && cWxss.indexOf('.isl-art') === -1, '章节页旧岛屿样式已移除')
assert(cJs.indexOf("require('../../utils/level-trail')") > 0 && cJs.indexOf('levelTrail.buildTrail(levels, color)') > 0, '章节页用 level-trail 排关卡路线')
assert(cJs.indexOf('islandMap') === -1 && cJs.indexOf('buildMap') === -1, '章节页不再依赖海图')
assert(cJs.indexOf('levelChain.set(flat)') > 0, '章节页把本章关卡顺序记下来')

// 直接跑一次章节页 loadData
requestMock.request = (opts) => {
  const url = opts.url || ''
  if (url === '/courses') return Promise.resolve(courses)
  if (url === '/profile/stats') return Promise.resolve({})
  if (url.indexOf('/progress/levels/') === 0) {
    const id = Number(url.split('/').pop())
    const p = { 101: progresses[0], 102: progresses[1], 103: progresses[2] }[id] || {}
    return Promise.resolve(p)
  }
  return Promise.resolve({})
}
let chapterPage = null
global.Page = (o) => { chapterPage = o }
require(cJsPath)
chapterPage.data = {}
chapterPage.setData = function (patch) { Object.assign(this.data, patch) }
chapterPage.onLoad({ id: '1', title: encodeURIComponent('CH1-Python基础'), color: encodeURIComponent('#58CC02') })

chapterPage.loadData().then(() => {
  const d = chapterPage.data
  assert(d.unit && d.unit.title === 'CH1-Python基础', '找到章节标题')
  assert(d.unit.levelCount === 2 && d.unit.doneCount === 1 && d.unit.stars === 3 && d.unit.maxStars === 6, '章节统计正确')
  assert(d.unit.color === '#58CC02' && d.unit.percent === 50, '章节主色与完成度正确')
  assert(d.map === undefined, '章节页不再下发海图数据')
  assert(d.unit.levels.length === 2 && d.unit.levels[0].no === 1 && d.unit.levels[0].isLast === false, '第 1 张关卡卡：序号 1、后面还有关卡')
  assert(d.unit.levels[1].no === 2 && d.unit.levels[1].isLast === true, '最后一张关卡卡标记 isLast')
  assert(d.unit.levels[0].state === 'done' && d.unit.levels[0].stateLabel === '已通关' && d.unit.levels[0].goText === '复习', '已通关卡：已通关 + 复习')
  assert(d.unit.levels[1].isNext === true && d.unit.levels[1].stateLabel === '出发' && d.unit.levels[1].goText === '开始', '推荐关卡：出发 + 开始')
  assert(d.unit.levels[1].badgeStyle.indexOf('background:' + d.unit.color) === 0, '推荐关卡徽章上章节主色')
  assert(d.unit.levels[0].stars === 3 && d.unit.levels[0].bestScoreText === '100', '已通关卡保留星星与最佳分')
  assert(d.nextLevel && d.nextLevel.id === 102 && d.nextLevel.nextId === '', '继续本章指向下一关，最后一关无下一关')
  assert(chain.nextOf(101).nextId === 102 && chain.nextOf(102).nextId === '', '章节内顺序缓存只在章节内串联')
  const resultJs = fs.readFileSync(path.join(ROOT, 'pages/result/result.js'), 'utf8')
  assert(resultJs.indexOf("require('../../utils/level-chain')") > 0 && resultJs.indexOf('levelChain.nextOf(nextId)') > 0, '结算页「下一关」续带下一关与标题')
  console.log('\n' + (failed === 0 ? '全部通过' : failed + ' 项失败'))
  process.exit(failed ? 1 : 0)
}).catch((err) => {
  console.error('章节页数据链路抛错：', err)
  process.exit(1)
})
