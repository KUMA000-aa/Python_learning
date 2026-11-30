const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const skin = require('../../utils/skin')

const TABS = [
  { key: 'all', name: '全部' },
  { key: 'consumable', name: '道具' },
  { key: 'title', name: '称号' },
  { key: 'frame', name: '头像框' },
  { key: 'skin', name: '皮肤' },
]

// 商品卡上的渐变底：和头像框/皮肤的配色同一套色，视觉上「所见即所得」
function toneOf(item) {
  return 'linear-gradient(135deg, ' + item.color + ', ' + (item.color2 || item.color) + ')'
}

// 按钮文案与状态全在这里算好，WXML 不做判断
function decorate(item) {
  let btnText = '兑换 ' + item.price
  let btnTone = 'buy'
  let disabled = false

  if (item.kind === 'consumable') {
    // 消耗品可以反复买，只要钱够
    if (!item.affordable) {
      btnText = '金币不足'
      btnTone = 'poor'
      disabled = true
    }
  } else if (item.equipped) {
    btnText = '使用中'
    btnTone = 'using'
    disabled = true
  } else if (item.owned) {
    // 称号买过还能点一下戴上；框和皮肤要去各自的页面换
    btnText = item.kind === 'title' ? '佩戴' : '已拥有'
    btnTone = 'owned'
    disabled = item.kind !== 'title'
  } else if (!item.affordable) {
    btnText = '金币不足'
    btnTone = 'poor'
    disabled = true
  }

  return Object.assign({}, item, {
    tone: toneOf(item),
    btnText,
    btnTone,
    disabled,
    countText:
      item.kind === 'consumable' && item.owned_count > 0
        ? '持有 ' + item.owned_count + ' 张'
        : '',
  })
}

Page({
  data: {
    loading: true,
    error: '',
    coins: 0,
    items: [],
    shown: [],
    tabs: TABS,
    tab: 'all',
    checkin: null,
    inventory: {},
    titles: [],
    title: '',
    titleName: '',
    titleEmoji: '',
    titleColor: '',
    skinStyle: '',
    skinClass: '',
    busy: false,
  },

  onLoad() {
    this.setData(skin.apply(skin.getSkin()))
  },

  onShow() {
    this.loadShop()
  },

  onPullDownRefresh() {
    const stop = () => wx.stopPullDownRefresh()
    this.loadShop().then(stop, stop)
  },

  onRetry() {
    this.loadShop()
  },

  loadShop() {
    const task = ensureLogin()
      .then(() => request({ url: '/shop' }))
      .then((state) => this.applyState(state))
      .catch((err) => {
        this.setData({ loading: false, error: (err && err.message) || '加载失败' })
      })
    return task
  },

  applyState(state) {
    const items = (Array.isArray(state.items) ? state.items : []).map(decorate)
    const patch = {
      loading: false,
      error: '',
      coins: Number(state.coins || 0),
      items,
      checkin: state.checkin || null,
      inventory: state.inventory || {},
      titles: Array.isArray(state.titles) ? state.titles : [],
      title: state.title || '',
      titleName: state.title_name || '',
      titleEmoji: state.title_emoji || '',
      titleColor: state.title_color || '',
    }
    patch.shown = this.filterBy(patch.items, this.data.tab)
    this.setData(patch)
  },

  filterBy(items, tab) {
    if (tab === 'all') return items
    return items.filter((it) => it.kind === tab)
  },

  onSwitchTab(e) {
    const tab = e.currentTarget.dataset.key
    if (tab === this.data.tab) return
    this.setData({ tab, shown: this.filterBy(this.data.items, tab) })
  },

  // 点卡片：能买就确认购买，称号已拥有就佩戴，其余给个提示
  onTapItem(e) {
    const id = e.currentTarget.dataset.id
    const item = this.data.items.find((i) => i.id === id)
    if (!item || this.data.busy) return

    if (item.kind === 'title' && item.owned && !item.equipped) {
      this.equipTitle(item.ref)
      return
    }

    if (item.kind !== 'consumable' && item.owned) {
      wx.showToast({ title: '已经拥有了', icon: 'none' })
      return
    }

    if (!item.affordable) {
      wx.showToast({ title: '金币不够，去闯关赚点吧', icon: 'none' })
      return
    }

    const tip =
      item.kind === 'consumable'
        ? '再用 ' + item.price + ' 金币买一张「' + item.name + '」？'
        : '用 ' + item.price + ' 金币兑换「' + item.name + '」？'

    wx.showModal({
      title: '确认兑换',
      content: tip,
      confirmText: '兑换',
      confirmColor: '#58CC02',
      success: (res) => {
        if (res.confirm) this.buy(item.id)
      },
    })
  },

  buy(itemId) {
    this.setData({ busy: true })
    request({ url: '/shop/buy', method: 'POST', data: { item_id: itemId } })
      .then((res) => {
        this.setData({ busy: false })
        wx.showToast({ title: res.message || '兑换成功', icon: 'none' })
        this.loadShop()
      })
      .catch((err) => {
        this.setData({ busy: false })
        wx.showToast({ title: (err && err.message) || '兑换失败', icon: 'none' })
      })
  },

  equipTitle(titleId) {
    this.setData({ busy: true })
    request({ url: '/shop/title', method: 'POST', data: { title_id: titleId } })
      .then((res) => {
        this.setData({ busy: false })
        wx.showToast({ title: '已佩戴「' + (res.title_name || '称号') + '」', icon: 'none' })
        this.loadShop()
      })
      .catch((err) => {
        this.setData({ busy: false })
        wx.showToast({ title: (err && err.message) || '佩戴失败', icon: 'none' })
      })
  },

  // ===== 每日连签 =====
  onCheckin() {
    const c = this.data.checkin
    if (!c) return
    if (!c.can_checkin) {
      wx.showToast({ title: '今天已经签过了', icon: 'none' })
      return
    }

    const cards = Number((this.data.inventory || {}).streak || 0)
    if (c.broken && cards > 0) {
      wx.showModal({
        title: '连签断了',
        content:
          '上次签到是 ' + c.last_date + '，用一张续签卡接上第 ' + c.streak + ' 天？',
        confirmText: '用续签卡',
        cancelText: '重新开始',
        confirmColor: '#58CC02',
        success: (res) => this.doCheckin(!!res.confirm),
      })
      return
    }

    this.doCheckin(false)
  },

  doCheckin(useCard) {
    if (this.data.busy) return
    this.setData({ busy: true })
    request({
      url: '/shop/checkin',
      method: 'POST',
      data: { use_streak_card: !!useCard },
    })
      .then((res) => {
        this.setData({ busy: false })
        wx.showToast({ title: res.message || '签到成功', icon: 'none' })
        this.loadShop()
      })
      .catch((err) => {
        this.setData({ busy: false })
        wx.showToast({ title: (err && err.message) || '签到失败', icon: 'none' })
      })
  },

  onBack() {
    wx.navigateBack({ delta: 1, fail: () => wx.reLaunch({ url: '/pages/profile/profile' }) })
  },
})
