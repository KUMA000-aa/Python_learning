const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const skin = require('../../utils/skin')

// 筛选条：按来源分，比「全部 17 个」好找
const FILTERS = [
  { key: 'all', name: '全部' },
  { key: 'owned', name: '已拥有' },
  { key: 'shop', name: '商店' },
  { key: 'achievement', name: '成就' },
  { key: 'task', name: '任务' },
  { key: 'puzzle', name: '拼图' },
]

Page({
  data: {
    loading: true,
    error: '',
    items: [],
    visible: [],
    filter: 'all',
    filters: FILTERS,
    ownedCount: 0,
    total: 0,
    equipped: '',
    equippedName: '',
    equippedEmoji: '',
    detail: null,
    showDetail: false,
    equipping: false,
    skinStyle: '',
    skinClass: '',
  },

  onLoad() {
    this.setData(skin.apply(skin.getSkin()))
  },

  onShow() {
    this.loadTitles()
  },

  onPullDownRefresh() {
    const stop = () => wx.stopPullDownRefresh()
    this.loadTitles().then(stop, stop)
  },

  onRetry() {
    this.loadTitles()
  },

  loadTitles() {
    return ensureLogin()
      .then(() => request({ url: '/titles' }))
      .then((res) => this.apply(res))
      .catch((err) => {
        this.setData({
          loading: false,
          error: (err && err.message) || '加载失败',
        })
      })
  },

  apply(res) {
    const items = (res && res.items) || []
    this.setData({
      loading: false,
      error: '',
      items,
      ownedCount: Number(res.owned_count || 0),
      total: Number(res.total || items.length),
      equipped: res.equipped || '',
      equippedName: res.equipped_name || '',
      equippedEmoji: res.equipped_emoji || '',
    })
    this.applyFilter(this.data.filter)
  },

  // 前端筛选：16 条数据，不值得再发一次请求
  applyFilter(key) {
    const items = this.data.items
    let list = items
    if (key === 'owned') {
      list = items.filter((item) => item.owned)
    } else if (key !== 'all') {
      list = items.filter((item) => item.source === key)
    }
    this.setData({ filter: key, visible: list })
  },

  onFilter(e) {
    const key = e.currentTarget.dataset.key
    if (key && key !== this.data.filter) {
      this.applyFilter(key)
    }
  },

  onPick(e) {
    if (this.data.equipping) {
      return
    }
    const id = e.currentTarget.dataset.id
    const item = this.data.items.filter((t) => t.id === id)[0]
    if (!item) {
      return
    }

    if (item.equipped) {
      wx.showToast({ title: '正在佩戴', icon: 'none' })
      return
    }
    if (!item.owned) {
      // 没拿到：说清楚怎么拿，而不是点一下没反应
      this.setData({ detail: item, showDetail: true })
      return
    }
    this.equip(item.id, item.name)
  },

  equip(titleId, name) {
    this.setData({ equipping: true })
    request({
      url: '/titles/equip',
      method: 'POST',
      data: { title_id: titleId },
    })
      .then((res) => {
        this.setData({ equipping: false })
        this.apply(res)
        wx.showToast({ title: name ? '已戴上「' + name + '」' : '已摘下称号', icon: 'none' })
      })
      .catch((err) => {
        this.setData({ equipping: false })
        wx.showToast({ title: (err && err.message) || '切换失败', icon: 'none' })
      })
  },

  onUnequip() {
    if (this.data.equipping || !this.data.equipped) {
      return
    }
    this.equip('', '')
  },

  closeDetail() {
    this.setData({ showDetail: false })
  },

  // 「去哪里拿」按来源分流：商店去买、成就去点亮、拼图去拼图页、其余去任务打卡
  onGoGet() {
    const item = this.data.detail
    this.setData({ showDetail: false })
    if (!item) {
      return
    }
    if (item.source === 'shop') {
      wx.navigateTo({ url: '/pages/shop/shop' })
    } else if (item.source === 'achievement') {
      wx.navigateTo({ url: '/pages/badges/badges' })
    } else if (item.source === 'puzzle') {
      wx.navigateTo({ url: '/pages/puzzle/puzzle' })
    } else {
      wx.navigateTo({ url: '/pages/tasks/tasks' })
    }
  },

  noop() {},
})
