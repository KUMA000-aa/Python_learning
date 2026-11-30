/**
 * Node 端冒烟测试：结算页的金币/经验文案。
 *
 * 核心规则：重复闯关不再发经验和金币。
 * 前端要保证「重复打一关」时不是悄悄少一块，而是明确写出来，
 * 所以这里按三种情况断言结算页的文案与显示开关：
 *   1) 首次通关 → +N 金币 / 当前余额
 *   2) 重复闯关 → +0 金币 / 本关金币已领取
 *   3) 第一次但没答完 → +0 / 说明发放条件
 *
 * 用法：node scripts/test-result-coins.js
 */
const path = require('path')
const ROOT = path.join(__dirname, '..')

// ---------- 假 wx ----------
const storage = {}
global.wx = {
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => { storage[k] = v },
  removeStorageSync: (k) => { delete storage[k] },
  showToast: () => {},
  setNavigationBarColor: () => {},
  setBackgroundColor: () => {},
  redirectTo: () => {},
  reLaunch: () => {},
  navigateTo: () => {},
  login: (o) => o.success && o.success({ code: 'mock' }),
  request: (o) => o.success && o.success({ statusCode: 200, data: {} }),
  createInnerAudioContext: () => ({
    play: () => {}, stop: () => {}, destroy: () => {},
    onEnded: () => {}, onError: () => {},
  }),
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
  page.setData = function (patch) {
    Object.assign(this.data, patch)
  }
  // 动画与定时器不是本测试的对象，桩掉避免副作用
  page.rollScore = () => {}
  page.startExpBar = () => {}
  return page
}

let failed = 0
function assert(cond, msg) {
  if (!cond) {
    console.error('  ✗ ' + msg)
    failed += 1
  } else {
    console.log('  ✓ ' + msg)
  }
}

// 一份完整结算响应，各用例只改需要区分的字段
function summary(patch) {
  return Object.assign(
    {
      level_id: 1,
      score: 100,
      total_count: 6,
      correct_count: 6,
      stars: 3,
      best_stars: 3,
      attempts: 1,
      exp_gained: 230,
      exp_first_clear: true,
      exp_clear_bonus: 140,
      exp_explore_bonus: 90,
      exp_total: 1015,
      level: 3,
      prev_level: 3,
      exp_in_level: 100,
      exp_need: 300,
      exp_percent: 33,
      coins_gained: 11,
      coins_first_clear: true,
      coins_total: 1037,
    },
    patch
  )
}

function run(page, s) {
  page.applySummary(s, [], true, 0)
  return page.data
}

const page = loadPage('pages/result/result.js')

console.log('\n[1] 首次通关：金币和经验都发')
let d = run(page, summary({}))
assert(d.hasCoins === true, '金币栏显示')
assert(d.coinsGained === 11, '本关 +11 金币')
assert(d.coinsFirstClear === true, 'coinsFirstClear = true')
assert(d.coinNote.indexOf('1037') >= 0, '文案带当前余额 1037')
assert(d.expGained === 230, '经验 +230')
assert(d.expNote.indexOf('本关经验只能领一次') >= 0, '经验文案写明只能领一次')

console.log('\n[2] 重复闯关：经验与金币都为 0，但要解释清楚')
d = run(
  page,
  summary({
    attempts: 13,
    exp_gained: 0,
    exp_first_clear: false,
    exp_clear_bonus: 0,
    exp_explore_bonus: 0,
    coins_gained: 0,
    coins_first_clear: false,
    coins_total: 1037,
  })
)
assert(d.hasCoins === true, '金币栏仍然显示（不是凭空少一块）')
assert(d.coinsGained === 0, '金币 +0')
assert(d.coinNote.indexOf('已领取') >= 0 && d.coinNote.indexOf('不再发放') >= 0, '写明「本关金币已领取」')
assert(d.coinNote.indexOf('1037') >= 0, '余额照旧展示')
assert(d.expGained === 0, '经验 +0')
assert(d.expNote.indexOf('重复闯关不再增加') >= 0, '经验文案写明重复不再增加')

console.log('\n[3] 第一次打但没答完：不发，说明条件')
d = run(
  page,
  summary({
    attempts: 1,
    correct_count: 2,
    exp_gained: 0,
    exp_first_clear: false,
    coins_gained: 0,
    coins_first_clear: false,
    coins_total: 1026,
  })
)
assert(d.coinsGained === 0, '金币 +0')
assert(d.coinNote.indexOf('答完全部题目') >= 0, '写明发放条件')
assert(d.expNote.indexOf('答完全部题目') >= 0, '经验文案同样说明条件')

console.log('\n[4] 老接口没有金币字段：整块隐藏')
d = run(page, (({ coins_gained, coins_first_clear, coins_total, ...rest }) => rest)(summary({})))
assert(d.hasCoins === false, 'hasCoins = false')
assert(d.coinNote === '', '没有残留文案')

console.log('\n' + (failed === 0 ? '全部通过' : failed + ' 项失败'))
process.exit(failed ? 1 : 0)
