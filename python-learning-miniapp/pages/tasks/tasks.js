const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const skin = require('../../utils/skin')

// 成员头像位：没有微信头像就用昵称首字，和排行榜的兜底一致
function withInitial(list) {
  return (list || []).map((member) =>
    Object.assign({}, member, {
      initial: (member.nickname || '?').slice(0, 1),
    })
  )
}

Page({
  data: {
    loading: true,
    error: '',
    day: '',
    tasks: [],
    doneCount: 0,
    need: 3,
    canClaim: false,
    claimedToday: false,
    coins: 0,
    exp: 0,
    percent: 0,
    daysTotal: 0,
    milestones: [],
    group: null,
    claiming: false,
    groupClaiming: '',
    // 里程碑到手时的弹层
    granted: [],
    showGranted: false,
    skinStyle: '',
    skinClass: '',
  },

  onLoad() {
    this.setData(skin.apply(skin.getSkin()))
  },

  onShow() {
    this.loadTasks()
  },

  onPullDownRefresh() {
    const stop = () => wx.stopPullDownRefresh()
    this.loadTasks().then(stop, stop)
  },

  onRetry() {
    this.loadTasks()
  },

  loadTasks() {
    return ensureLogin()
      .then(() => request({ url: '/tasks' }))
      .then((res) => this.apply(res))
      .catch((err) => {
        this.setData({
          loading: false,
          error: (err && err.message) || '加载失败',
        })
      })
  },

  apply(res) {
    const data = res || {}
    const done = Number(data.done_count || 0)
    const need = Number(data.need || 3)
    const group = data.group || null

    const milestoneList = (data.milestones || []).map((m) =>
      Object.assign({}, m, {
        left: Math.max(m.days - m.current, 0),
      })
    )

    const patch = {
      loading: false,
      error: '',
      day: data.day || '',
      tasks: data.tasks || [],
      doneCount: done,
      need,
      canClaim: !!data.can_claim,
      claimedToday: !!data.claimed_today,
      coins: Number(data.coins || 0),
      exp: Number(data.exp || 0),
      percent: need > 0 ? Math.min(100, Math.round((done / need) * 100)) : 0,
      daysTotal: Number(data.days_total || 0),
      milestones: milestoneList,
    }

    if (group) {
      patch.group = Object.assign({}, group, {
        daily_members: withInitial(group.daily_members),
        weekly_members: withInitial(group.weekly_members),
      })
    }

    this.setData(patch)
  },

  onClaim() {
    if (this.data.claiming) {
      return
    }
    if (this.data.claimedToday) {
      wx.showToast({ title: '今天已经领过了', icon: 'none' })
      return
    }
    if (!this.data.canClaim) {
      const left = this.data.need - this.data.doneCount
      wx.showToast({ title: '再完成 ' + left + ' 项就能领', icon: 'none' })
      return
    }

    this.setData({ claiming: true })
    request({ url: '/tasks/claim', method: 'POST', data: {} })
      .then((res) => {
        this.setData({ claiming: false })
        const granted = res.granted || []
        wx.showToast({
          title: '+' + res.coins + ' 金币 · +' + res.exp + ' EXP',
          icon: 'none',
        })
        if (granted.length) {
          this.setData({ granted, showGranted: true })
        }
        return this.loadTasks()
      })
      .catch((err) => {
        this.setData({ claiming: false })
        wx.showToast({ title: (err && err.message) || '领取失败', icon: 'none' })
      })
  },

  onGroupClaim(e) {
    const kind = e.currentTarget.dataset.kind || 'daily'
    const group = this.data.group
    if (!group || this.data.groupClaiming) {
      return
    }

    const claimed = kind === 'daily' ? group.daily_claimed : group.weekly_claimed
    const ready = kind === 'daily' ? group.daily_ready : group.weekly_ready
    if (claimed) {
      wx.showToast({ title: '这项已经领过了', icon: 'none' })
      return
    }
    if (!ready) {
      wx.showToast({ title: group.hint || '还有队友没完成', icon: 'none' })
      return
    }

    this.setData({ groupClaiming: kind })
    request({
      url: '/tasks/group/claim',
      method: 'POST',
      data: { kind },
    })
      .then((res) => {
        this.setData({ groupClaiming: '' })
        wx.showToast({ title: res.message || '领取成功', icon: 'none' })
        return this.loadTasks()
      })
      .catch((err) => {
        this.setData({ groupClaiming: '' })
        wx.showToast({ title: (err && err.message) || '领取失败', icon: 'none' })
      })
  },

  closeGranted() {
    this.setData({ showGranted: false, granted: [] })
  },

  onGoBadges() {
    wx.navigateTo({ url: '/pages/badges/badges' })
  },

  noop() {},
})
