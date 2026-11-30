/**
 * Node 端冒烟测试：结算页「滚动加分」动画。
 * 验两件事：
 *   1) 加分计划（buildRollPlan）拆出来的每一格加起来，正好等于后端给的分数
 *   2) 逐格跳动的时间线（rollScore）能正常起停，中途退出也能落定
 *
 * 用法：node scripts/test-result-roll.js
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
  redirectTo: () => {},
  reLaunch: () => {},
  navigateTo: () => {},
  login: (o) => o.success && o.success({ code: 'mock' }),
  request: (o) => o.success && o.success({ statusCode: 200, data: {} }),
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function sumDelta(plan) {
  return plan.reduce((acc, s) => acc + Number(s.delta), 0)
}

async function main() {
  const page = loadPage('pages/result/result.js')

  console.log('\n[1] 加分计划：每格加起来 = 总分')
  const p1 = page.buildRollPlan(100, 6, 6)
  assert(p1.length === 5, '6 题全对 → 跳 5 格（封顶 5，不会拖成 6 秒）')
  assert(p1[p1.length - 1].text === '100', '最后一格落在 100')
  assert(Math.abs(sumDelta(p1) - 100) < 1e-6, '各格增量求和 = 100')
  assert(p1.every((s) => Number(s.delta) >= 0), '增量没有负数（分数不会往回跳）')
  console.log('    序列：' + p1.map((s) => '+' + s.delta).join(' → '))

  const p2 = page.buildRollPlan(83.33, 5, 6)
  assert(p2[p2.length - 1].text === '83.33', '小数分落在 83.33，不写成 83')
  assert(Math.abs(sumDelta(p2) - 83.33) < 0.005, '小数分各格求和也对得上')

  const p3 = page.buildRollPlan(100, 1, 6)
  assert(p3.length >= 3, '只答对 1 题也至少分 3 格，避免一下跳完')

  const p4 = page.buildRollPlan(0, 0, 6)
  assert(p4.length === 0, '0 分不排计划（直接停在 0）')

  const p5 = page.buildRollPlan(100, 0, 0)
  assert(p5.length === 3, '无题数兜底（进度接口加载）也能拆 3 格')

  console.log('\n[2] 逐格跳动：时间线与收尾')
  page.rollScore(100, p1)
  assert(page.data.scoreText === '0', '起手停在 0（等成绩卡入场，不抢戏）')
  assert(page.data.scoreRolling === true, '标记为滚动中')

  await sleep(300)
  assert(page.data.scoreText !== '0', '240ms 后开始加分')
  const mid = page.data.scoreText
  assert(page.data.deltaText !== '', '同时飘出 +N')
  assert(/animation-name: scoreFloat[AB]/.test(page.data.deltaStyle), '飘字用 A/B 关键帧交替重播')
  assert(/animation-name: scoreBump[AB]/.test(page.data.scoreBumpStyle), '数字用 A/B 关键帧交替弹一下')

  await sleep(1100)
  assert(page.data.scoreText === '100', '最终停在 100')
  assert(page.data.scoreDone === true, '标记为落定（触发 scorePop 回弹）')
  assert(page.data.scoreBumpStyle === '', '落定后清空内联 animation-name，回弹才能生效')
  assert(page.data.deltaText === '', '落定后清空飘字')
  console.log('    ' + mid + ' → 100 用时约 0.84s')

  console.log('\n[3] 中途离开页面：数字不能停在半路')
  page.rollScore(100, p1)
  await sleep(320)
  const partial = page.data.scoreText
  page.onHide()
  assert(page.data.scoreText === '100', 'onHide 直接落定为 100（半路是 ' + partial + '）')
  assert(page.data.scoreRolling === false, '滚动状态已复位')
  assert(page.data.deltaText === '', '飘字一并清掉')

  console.log('\n[4] 分数为 0 时不出动画')
  page.rollScore(0, [])
  await sleep(80)
  assert(page.data.scoreText === '0' && page.data.scoreDone === false, '0 分保持静止')
  assert(page.data.scoreBumpStyle === '', '无内联动画')

  console.log(failed ? '\n' + failed + ' 项失败' : '\n全部通过')
  process.exit(failed ? 1 : 0)
}

main()
