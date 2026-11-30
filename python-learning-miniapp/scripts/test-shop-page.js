/**
 * Node 端冒烟测试：兑换商店 / 我的页金币 / 复活卡
 * 只验数据流（按钮文案、请求发没发、状态有没有重置），不渲染 WXML。
 *
 * 用法：node scripts/test-shop-page.js
 */
const path = require('path')
const ROOT = path.join(__dirname, '..')

const storage = {}
const toasts = []
const modals = []
const calls = [] // 记录所有请求
let routeTable = {}

global.wx = {
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => { storage[k] = v },
  removeStorageSync: (k) => { delete storage[k] },
  showToast: (o) => toasts.push(o.title),
  showModal: (o) => {
    modals.push(o)
    if (o.success) o.success({ confirm: true })
  },
  setNavigationBarColor: () => {},
  setNavigationBarTitle: () => {},
  navigateTo: () => {},
  navigateBack: () => {},
  reLaunch: () => {},
  redirectTo: () => {},
  stopPullDownRefresh: () => {},
  vibrateShort: () => {},
  login: (o) => o.success && o.success({ code: 'mock' }),
  request(o) {
    const url = String(o.url).replace(/^https?:\/\/[^/]+/, '')
    const key = (o.method || 'GET') + ' ' + url
    calls.push({ key, data: o.data })
    const handler = routeTable[key]
    const res = handler ? handler(o.data) : { statusCode: 200, data: {} }
    setTimeout(() => o.success(res), 0)
  },
}

let captured = null
global.Page = (opts) => { captured = opts }
global.Component = (opts) => { captured = opts }
global.getApp = () => ({ globalData: {} })

function loadPage(rel) {
  delete require.cache[require.resolve(path.join(ROOT, rel))]
  captured = null
  require(path.join(ROOT, rel))
  const page = captured
  page.data = JSON.parse(JSON.stringify(page.data || {}))
  page.setData = function (patch) { Object.assign(this.data, patch) }
  return page
}

let failed = 0
function assert(cond, msg, extra) {
  if (cond) {
    console.log('  ✓ ' + msg)
  } else {
    failed += 1
    console.error('  ✗ ' + msg + (extra ? '  →  ' + extra : ''))
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 造一份和 /shop 同构的假数据
function fakeState() {
  return {
    coins: 12,
    checkin: { can_checkin: true, streak: 3, next_streak: 4, broken: false, today_reward: 5 },
    inventory: { revive: 2, streak: 0 },
    titles: [{ id: 'newbie', name: '新手村之光', emoji: '🌱', color: '#58CC02' }],
    title: 'newbie',
    title_name: '新手村之光',
    title_emoji: '🌱',
    title_color: '#58CC02',
    items: [
      {
        id: 'item:revive', kind: 'consumable', kind_name: '道具', ref: 'revive',
        name: '复活卡', emoji: '💖', desc: '答错后重答一次', price: 1,
        color: '#FF5C8A', color2: '#FF5C8A', owned: true, owned_count: 2,
        equipped: false, unlock_hint: '持有 2 张', affordable: true,
      },
      {
        id: 'title:newbie', kind: 'title', kind_name: '称号', ref: 'newbie',
        name: '新手村之光', emoji: '🌱', desc: '每个大神都从这里出发', price: 1,
        color: '#58CC02', color2: '#58CC02', owned: true, owned_count: 0,
        equipped: true, unlock_hint: '已佩戴', affordable: true,
      },
      {
        id: 'title:zen', kind: 'title', kind_name: '称号', ref: 'zen',
        name: '禅意程序员', emoji: '🧘', desc: '代码能跑就别动它', price: 1,
        color: '#22B573', color2: '#22B573', owned: true, owned_count: 0,
        equipped: false, unlock_hint: '已拥有', affordable: true,
      },
      {
        id: 'frame:f8', kind: 'frame', kind_name: '头像框', ref: 'f8',
        name: '赤霄环', emoji: '🔥', desc: '头像外圈的一枚渐变色环', price: 1,
        color: '#D93A3A', color2: '#A82626', owned: true, owned_count: 0,
        equipped: false, unlock_hint: '已拥有', affordable: true,
      },
      {
        id: 'skin:aurora', kind: 'skin', kind_name: '皮肤', ref: 'aurora',
        name: '极光夜', emoji: '🌌', desc: '深色限定', price: 1,
        color: '#7C6CFF', color2: '#00C2D1', owned: false, owned_count: 0,
        equipped: false, unlock_hint: '已获 6/33 星', affordable: true,
      },
      {
        id: 'skin:nebula', kind: 'skin', kind_name: '皮肤', ref: 'nebula',
        name: '星云夜', emoji: '✨', desc: '很贵的样子', price: 1,
        color: '#A855F7', color2: '#7C3AED', owned: false, owned_count: 0,
        equipped: false, unlock_hint: 'Lv3 解锁', affordable: false,
      },
    ],
  }
}

async function main() {
  console.log('\n[1] 商店页：按钮文案与筛选')
  const shop = loadPage('pages/shop/shop.js')
  shop.applyState(fakeState())

  assert(shop.data.coins === 12, '金币余额上屏')
  assert(shop.data.items.length === 6, '6 件商品全部装饰完成')
  assert(shop.data.shown.length === 6, '默认「全部」不筛')

  const byId = (id) => shop.data.items.find((i) => i.id === id)
  assert(byId('item:revive').btnText === '兑换 1', '消耗品显示「兑换 1」')
  assert(byId('item:revive').countText === '持有 2 张', '消耗品显示持有数量')
  assert(byId('title:newbie').btnText === '使用中' && byId('title:newbie').disabled, '佩戴中的称号置灰')
  assert(byId('title:zen').btnText === '佩戴', '已买未戴的称号给「佩戴」')
  assert(byId('frame:f8').btnText === '已拥有' && byId('frame:f8').disabled, '已解锁的头像框不可再买')
  assert(byId('skin:nebula').btnText === '金币不足', '买不起的显示「金币不足」')
  assert(byId('skin:aurora').tone.indexOf('linear-gradient') === 0, '商品卡带渐变底色')

  shop.onSwitchTab({ currentTarget: { dataset: { key: 'title' } } })
  assert(shop.data.shown.length === 2 && shop.data.tab === 'title', '切到「称号」只剩 2 件')
  shop.onSwitchTab({ currentTarget: { dataset: { key: 'all' } } })

  console.log('\n[2] 商店页：点击行为')
  routeTable = {
    'POST /shop/title': () => ({ statusCode: 200, data: { title: 'zen', title_name: '禅意程序员' } }),
    'POST /shop/buy': () => ({ statusCode: 200, data: { message: '已兑换「禅意程序员」', coins: 11 } }),
    'GET /shop': () => ({ statusCode: 200, data: fakeState() }),
  }
  calls.length = 0

  // 已拥有但没戴的称号 → 直接佩戴
  shop.onTapItem({ currentTarget: { dataset: { id: 'title:zen' } } })
  await sleep(30)
  assert(calls.some((c) => c.key === 'POST /shop/title'), '点已拥有的称号会调佩戴接口')

  // 未拥有 + 钱够 → 弹确认框 → 买
  calls.length = 0
  modals.length = 0
  shop.onTapItem({ currentTarget: { dataset: { id: 'skin:aurora' } } })
  await sleep(30)
  assert(modals.length === 1, '未拥有的商品先弹确认框')
  assert(modals[0].content.indexOf('1 金币') > 0, '确认框写清价格')
  assert(calls.some((c) => c.key === 'POST /shop/buy'), '确认后调购买接口')

  // 钱不够 → 只提示，不发请求
  calls.length = 0
  shop.onTapItem({ currentTarget: { dataset: { id: 'skin:nebula' } } })
  await sleep(20)
  assert(calls.length === 0, '买不起时不会发请求')

  console.log('\n[3] 我的页：金币与称号')
  const profile = loadPage('pages/profile/profile.js')
  profile.applyStats({
    nickname: '测试号',
    total_levels: 11, completed_levels: 6, accuracy: 80, correct_count: 40,
    answered_count: 50, total_stars: 18, max_stars: 33, avg_score: 82.5,
    study_days: 9, total_answer_times: 50, wrong_count: 10,
    exp: 370, level: 3, level_title: '学徒', exp_in_level: 18, exp_need: 368,
    exp_percent: 5, exp_to_next: 350, next_level_title: '熟手', max_level: 30,
    tier: 'iron', tier_name: '黑铁', tier_color: '#6E7B8B', tier_light: '#EFF2F5',
    tier_roman: 'Ⅲ', tier_levels_left: 3, next_tier_name: '青铜',
    frames: [], skins: [],
    avatar_frame: 'f3', avatar_frame_name: '金纹环', avatar_frame_accent: '#F5B400',
    avatar_frame_accent2: '#D18F00', avatar_frame_emoji: '🥇',
    coins: 1000, title: 'newbie', title_name: '新手村之光',
    title_emoji: '🌱', title_color: '#58CC02',
    checkin_streak: 3, checkin_today: false,
  })
  assert(profile.data.coins === 1000, '我的页显示 1000 金币')
  assert(profile.data.titleName === '新手村之光', '我的页显示当前称号')
  assert(profile.data.checkinStreak === 3, '我的页显示连签天数')

  console.log('\n[4] 答题页：复活卡重答')
  const level = loadPage('pages/level/level.js')
  level.data = Object.assign(level.data, {
    index: 2,
    answered: true,
    isCorrect: false,
    reviveCount: 1,
    showRevive: true,
    combo: 0,
    blankValues: ['a', 'b'],
    review: [
      { index: 0, isCorrect: true, correctAnswer: 'A' },
      { index: 2, isCorrect: false, correctAnswer: 'B' },
    ],
    selectedLetter: 'C',
    correctAnswer: 'B',
  })
  level.comboBeforeBreak = 4

  routeTable = {
    'POST /shop/use': () => ({ statusCode: 200, data: { inventory: { revive: 0 } } }),
  }
  calls.length = 0
  level.onUseRevive()
  await sleep(30)

  assert(calls.some((c) => c.key === 'POST /shop/use'), '调用了使用道具接口')
  assert(level.data.answered === false, '本题回到「未作答」状态')
  assert(level.data.selectedLetter === '', '清掉了上次的选项')
  assert(level.data.review.length === 1, '回顾里撤掉了这一题的错误记录')
  assert(level.data.reviveCount === 0, '库存扣到 0')
  assert(level.data.showRevive === false, '本题不再显示复活按钮')
  assert(level.data.combo === 4, '连击接回 4（卡片有「救回来」的实感）')

  // 没卡的时候不该发请求
  calls.length = 0
  level.data.showRevive = true
  level.data.reviving = false
  level.onUseRevive() // reviveUsedIndex 已等于当前 index
  await sleep(20)
  assert(calls.length === 0, '同一题用过一次后不再放行')

  console.log('\n' + (failed ? failed + ' 项失败' : '全部通过'))
  process.exit(failed ? 1 : 0)
}

main()
