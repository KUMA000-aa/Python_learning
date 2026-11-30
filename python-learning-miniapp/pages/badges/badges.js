const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const skin = require('../../utils/skin')

Page({
  data: {
    loading: true,
    error: '',
    groups: [],
    total: 0,
    unlocked: 0,
    percent: 0,
    detail: null,
    showDetail: false,
    skinStyle: '',
    skinClass: '',
  },

  onLoad() {
    this.setData(skin.apply(skin.getSkin()))
  },

  onShow() {
    this.loadBadges()
  },

  onPullDownRefresh() {
    const stop = () => wx.stopPullDownRefresh()
    this.loadBadges().then(stop, stop)
  },

  onRetry() {
    this.loadBadges()
  },

  loadBadges() {
    return ensureLogin()
      .then(() => request({ url: '/achievements' }))
      .then((res) => this.apply(res))
      .catch((err) => {
        this.setData({
          loading: false,
          error: (err && err.message) || '加载失败',
        })
      })
  },

  apply(res) {
    const groups = ((res && res.groups) || []).map((group) => {
      const items = (group.items || []).map((item) => {
        const reward = []
        if (item.coins) {
          reward.push('+' + item.coins + ' 金币')
        }
        if (item.title_id) {
          reward.push('附赠称号')
        }
        return Object.assign({}, item, { rewardText: reward.join(' · ') })
      })
      return Object.assign({}, group, {
        items,
        unlockedCount: items.filter((i) => i.unlocked).length,
      })
    })

    const coinsGained = Number(res.coins_gained || 0)
    const newly = (res.newly || []).length

    this.setData({
      loading: false,
      error: '',
      groups,
      total: Number(res.total || 0),
      unlocked: Number(res.unlocked || 0),
      percent: Number(res.percent || 0),
    })

    // 刚点亮的徽章要给个反馈，否则「金币怎么多了」会莫名其妙
    if (newly > 0) {
      wx.showToast({
        title: '点亮 ' + newly + ' 枚徽章' + (coinsGained ? ' +' + coinsGained + ' 金币' : ''),
        icon: 'none',
        duration: 2200,
      })
    }
  },

  onPick(e) {
    const id = e.currentTarget.dataset.id
    let found = null
    const groups = this.data.groups
    for (let i = 0; i < groups.length; i += 1) {
      const items = groups[i].items || []
      for (let j = 0; j < items.length; j += 1) {
        if (items[j].id === id) {
          found = items[j]
          break
        }
      }
      if (found) {
        break
      }
    }
    if (found) {
      this.setData({ detail: found, showDetail: true })
    }
  },

  closeDetail() {
    this.setData({ showDetail: false })
  },

  noop() {},
})
