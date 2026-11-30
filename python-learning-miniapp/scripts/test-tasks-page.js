/**
 * Node 端冒烟测试：任务 / 徽章 / 称号 / 等级榜
 * 只验数据流与文案分支，不渲染 WXML。
 *
 * 用法：node scripts/test-tasks-page.js
 */
const path = require('path')
const fs = require('fs')
const ROOT = path.join(__dirname, '..')

const storage = {}
const toasts = []
const calls = []
let routeTable = {}

global.wx = {
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => { storage[k] = v },
  removeStorageSync: (k) => { delete storage[k] },
  showToast: (o) => toasts.push(o.title),
  showModal: (o) => { if (o.success) o.success({ confirm: true }) },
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
  if (!cond) {
    console.error('  ✗ ' + msg + (extra ? '  →  ' + extra : ''))
    failed += 1
  } else {
    console.log('  ✓ ' + msg)
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function taskFixture(patch) {
  return Object.assign(
    {
      day: '2026-11-30',
      coins: 8,
      exp: 40,
      tasks: [
        { id: 'answer5', name: '热身五题', desc: '今天作答 5 道题', emoji: '✏️', metric: 'answered', current: 6, target: 5, percent: 100, done: true },
        { id: 'correct5', name: '答对五题', desc: '今天至少答对 5 道题', emoji: '✅', metric: 'correct', current: 5, target: 5, percent: 100, done: true },
        { id: 'fix1', name: '订正错题', desc: '订正 1 道', emoji: '🔧', metric: 'fixed', current: 1, target: 1, percent: 100, done: true },
        { id: 'star3', name: '三星之光', desc: '一关全对', emoji: '⭐', metric: 'three_star', current: 1, target: 1, percent: 100, done: true },
        { id: 'clear1', name: '推进一步', desc: '完整答完一关', emoji: '🏁', metric: 'cleared', current: 1, target: 1, percent: 100, done: true },
      ],
      done_count: 3,
      need: 3,
      can_claim: true,
      claimed_today: false,
      days_total: 7,
      milestones: [
        { days: 7, kind: 'frame', ref: 'f15', name: '任务之星', emoji: '🌠', label: '头像框', current: 7, percent: 100, earned: true, reached: true },
        { days: 14, kind: 'skin', ref: 'quest', name: '落日远征', emoji: '🌇', label: '皮肤', current: 7, percent: 50, earned: false, reached: false },
        { days: 30, kind: 'title', ref: 'steadfast', name: '恒心者', emoji: '⛰️', label: '称号', current: 7, percent: 23, earned: false, reached: false },
      ],
      group: {
        group_name: '变量小分队',
        in_group: true,
        member_count: 2,
        daily_members: [
          { user_id: 1, nickname: '学习者 1', done: 5, need: 3, finished: true },
          { user_id: 18, nickname: '阿伟', done: 2, need: 3, finished: false },
        ],
        weekly_members: [
          { user_id: 1, nickname: '学习者 1', done: 5, need: 5, finished: true },
          { user_id: 18, nickname: '阿伟', done: 3, need: 5, finished: false },
        ],
        daily_ready: false,
        weekly_ready: false,
        daily_claimed: false,
        weekly_claimed: false,
        daily_coins: 5,
        weekly_coins: 15,
        weekly_exp: 60,
        weekly_need_days: 5,
        hint: '还有 1 位队友没完成今天的任务',
      },
    },
    patch
  )
}

async function main() {
  // ========== 任务页 ==========
  console.log('\n[1] 任务页：进度与奖励')
  const tasksPage = loadPage('pages/tasks/tasks.js')
  tasksPage.apply(taskFixture())
  assert(tasksPage.data.percent === 100, '完成 3/3 → 进度 100%')
  assert(tasksPage.data.canClaim === true, '可领奖')
  assert(tasksPage.data.milestones[0].left === 0, '已到手里程碑剩余 0 天')
  assert(tasksPage.data.milestones[1].left === 7, '14 天里程碑还差 7 天')
  assert(tasksPage.data.group.daily_members[1].initial === '阿', '成员头像位取昵称首字')

  tasksPage.apply(taskFixture({ done_count: 1, can_claim: false }))
  assert(tasksPage.data.percent === 33, '完成 1/3 → 33%')
  assert(tasksPage.data.canClaim === false, '未达标不可领')

  console.log('\n[2] 任务页：领奖分支')
  toasts.length = 0
  routeTable['POST /tasks/claim'] = () => ({
    statusCode: 200,
    data: {
      coins: 8,
      exp: 40,
      coins_total: 1032,
      exp_total: 825,
      level: 4,
      days_total: 7,
      granted: [
        { days: 7, kind: 'frame', ref: 'f15', name: '任务之星', emoji: '🌠', label: '头像框', current: 7, percent: 100, earned: true, reached: true },
      ],
    },
  })
  routeTable['GET /tasks'] = () => ({ statusCode: 200, data: taskFixture({ claimed_today: true, can_claim: false }) })

  tasksPage.apply(taskFixture())
  tasksPage.onClaim()
  await sleep(20)
  assert(calls.some((c) => c.key === 'POST /tasks/claim'), '发出了领奖请求')
  assert(tasksPage.data.showGranted === true, '里程碑弹层打开')
  assert(tasksPage.data.granted.length === 1, '弹层里有 1 份奖励')
  assert(toasts.some((t) => String(t).indexOf('+8 金币') >= 0), 'toast 提示金币')

  console.log('\n[3] 任务页：不该发请求的情况')
  calls.length = 0
  tasksPage.apply(taskFixture({ claimed_today: true, can_claim: false }))
  tasksPage.onClaim()
  await sleep(10)
  assert(calls.filter((c) => c.key === 'POST /tasks/claim').length === 0, '已领过不再请求')

  calls.length = 0
  tasksPage.apply(taskFixture({ done_count: 0, can_claim: false }))
  tasksPage.onClaim()
  await sleep(10)
  assert(calls.filter((c) => c.key === 'POST /tasks/claim').length === 0, '未达标不再请求')

  console.log('\n[4] 任务页：小组领奖前置判断')
  calls.length = 0
  tasksPage.apply(taskFixture())
  tasksPage.onGroupClaim({ currentTarget: { dataset: { kind: 'daily' } } })
  await sleep(10)
  assert(calls.filter((c) => c.key === 'POST /tasks/group/claim').length === 0, '全员未达成时不发请求')

  routeTable['POST /tasks/group/claim'] = () => ({
    statusCode: 200,
    data: { kind: 'daily', coins: 5, exp: 0, coins_total: 1042, exp_total: 865, message: '今天的小组任务奖励到手：+5 金币' },
  })
  tasksPage.apply(
    taskFixture({
      group: Object.assign({}, taskFixture().group, { daily_ready: true, hint: '全组今日任务都完成了，可以领奖' }),
    })
  )
  tasksPage.onGroupClaim({ currentTarget: { dataset: { kind: 'daily' } } })
  await sleep(20)
  assert(calls.some((c) => c.key === 'POST /tasks/group/claim'), '达成后发出领取请求')
  assert(toasts.some((t) => String(t).indexOf('小组任务奖励') >= 0), 'toast 回报领取结果')

  // ========== 徽章页 ==========
  console.log('\n[5] 徽章页：奖励文案与新解锁提示')
  const badgesPage = loadPage('pages/badges/badges.js')
  toasts.length = 0
  const badgeItem = {
    id: 'hundred', name: '百题斩', desc: '累计答对 100 道题', emoji: '⚔️',
    tier: 'gold', tier_name: '金', tier_color: '#E0A100', tier_light: '#FFF8E1', tier_glow: 'rgba(224,161,0,.32)',
    metric: 'correct_total', current: 100, target: 100, percent: 100, unlocked: true,
    hint: '', coins: 15, title_id: 'hundredcuts',
  }
  badgesPage.apply({
    total: 14, unlocked: 1, percent: 7, coins_gained: 15, newly: [badgeItem],
    groups: [{ tier: 'gold', tier_name: '金', tier_color: '#E0A100', tier_light: '#FFF8E1', items: [badgeItem] }],
  })
  assert(badgesPage.data.groups[0].items[0].rewardText === '+15 金币 · 附赠称号', '奖励文案拼装正确')
  assert(badgesPage.data.groups[0].unlockedCount === 1, '分组内已点亮计数')
  assert(toasts.some((t) => String(t).indexOf('点亮 1 枚徽章') >= 0), '新点亮时提示')

  toasts.length = 0
  badgesPage.apply({ total: 14, unlocked: 1, percent: 7, coins_gained: 0, newly: [], groups: [] })
  assert(toasts.length === 0, '没有新解锁时不打扰')

  // ========== 称号页 ==========
  console.log('\n[6] 称号页：筛选与佩戴')
  const titlesPage = loadPage('pages/titles/titles.js')
  const items = [
    { id: 'newbie', name: '新手村之光', emoji: '🌱', color: '#58CC02', desc: 'x', source: 'shop', source_name: '兑换商店', hint: '去兑换商店购买', owned: true, equipped: false, buyable: true },
    { id: 'starmaster', name: '星辰执笔', emoji: '✍️', color: '#E0A100', desc: 'y', source: 'achievement', source_name: '成就徽章', hint: '点亮徽章「满星大师」自动获得', owned: false, equipped: false, buyable: false },
    { id: 'steadfast', name: '恒心者', emoji: '⛰️', color: '#7C6CFF', desc: 'z', source: 'task', source_name: '每日任务', hint: '每日任务累计完成 30 天', owned: false, equipped: false, buyable: false },
  ]
  titlesPage.apply({ equipped: '', equipped_name: '', equipped_emoji: '', owned_count: 1, total: 3, items })
  assert(titlesPage.data.visible.length === 3, '默认显示全部')
  titlesPage.applyFilter('owned')
  assert(titlesPage.data.visible.length === 1 && titlesPage.data.visible[0].id === 'newbie', '「已拥有」只剩 1 个')
  titlesPage.applyFilter('achievement')
  assert(titlesPage.data.visible.length === 1 && titlesPage.data.visible[0].id === 'starmaster', '「成就」筛选正确')

  titlesPage.applyFilter('all')
  titlesPage.onPick({ currentTarget: { dataset: { id: 'starmaster' } } })
  assert(titlesPage.data.showDetail === true, '没拥有 → 弹出获取说明')
  assert(titlesPage.data.detail.hint.indexOf('点亮徽章') >= 0, '说明里写了怎么拿')

  // ========== 排行榜等级榜 ==========
  console.log('\n[7] 排行榜：等级榜')
  const rankPage = loadPage('pages/rank/rank.js')
  rankPage.raw = {
    total_users: 3,
    levels: [
      { rank: 1, user_id: 1, nickname: '学习者 1', level: 4, level_title: '进阶者', exp: 785, tier_name: '黑铁', tier_color: '#6E7B8B', tier_light: '#EFF2F5', tier_roman: 'Ⅱ', title_name: '凌晨三点战神', is_me: true },
      { rank: 2, user_id: 2, nickname: '阿伟', level: 1, level_title: '新手', exp: 0, tier_name: '黑铁', tier_color: '#6E7B8B', tier_light: '#EFF2F5', tier_roman: 'Ⅴ', title_name: '', is_me: false },
    ],
    levels_me: { rank: 1, user_id: 1, nickname: '学习者 1', level: 4, level_title: '进阶者', exp: 785, tier_name: '黑铁', tier_color: '#6E7B8B', tier_light: '#EFF2F5', tier_roman: 'Ⅱ', title_name: '凌晨三点战神', is_me: true },
  }
  rankPage.applyBoard(1)
  assert(rankPage.data.tabIndex === 1, '切到等级榜')
  assert(rankPage.data.podium.length === 2, '领奖台按人数装配')
  const top = rankPage.data.podium[1] || rankPage.data.podium[0]
  assert(top.main === 'Lv4', '主数值显示等级')
  assert(top.sub.indexOf('黑铁') >= 0 && top.sub.indexOf('785 EXP') >= 0, '副标题带段位与经验')
  assert(rankPage.data.showMine === false, '本人在第一页不显示底部「我的排名」')

  // ========== 任务页头部计数（静态结构） ==========
  console.log('\n[8] 任务页：头部计数不出现「5/3」这种倒挂')
  const tasksWxml = fs.readFileSync(path.join(ROOT, 'pages/tasks/tasks.wxml'), 'utf8')
  assert(tasksWxml.indexOf('doneCount >= need') >= 0, '达标后走「已达标」分支')
  assert(tasksWxml.indexOf('htc-ok') >= 0, '达标时展示勾选图标')
  assert(tasksWxml.indexOf('已达标') >= 0, '达标文案就位')
  // 未达标才显示 done/need
  assert(/htc-num">\{\{doneCount\}\}<\/text>[\s\S]{0,80}htc-dim">\/\{\{need\}\}/.test(tasksWxml),
    '未达标时仍显示 done/need')

  console.log('\n' + (failed === 0 ? '全部通过' : failed + ' 项失败'))
  process.exit(failed ? 1 : 0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
