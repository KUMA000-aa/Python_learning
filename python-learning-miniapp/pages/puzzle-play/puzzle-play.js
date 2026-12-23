const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const skin = require('../../utils/skin')
const puzzleArt = require('../../utils/puzzle-art')

/** Fisher–Yates 洗牌：托盘里的碎片顺序每次都打乱 */
function shuffle(list) {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = a[i]
    a[i] = a[j]
    a[j] = t
  }
  return a
}

Page({
  data: {
    loading: true,
    error: '',
    // notReady：碎片没集齐；play：开始拼；done：已拼好并领奖
    mode: 'loading',
    unitId: 0,
    title: '',
    order: 0,
    color: '#58CC02',
    cols: 4,
    rows: 3,
    artUri: '',
    bgW: '400% 300%',
    slotW: '25%',
    slotH: '33.33%',
    board: '',
    collected: 0,
    total: 12,
    remain: 0,
    percent: 0,
    perLevel: 3,
    reward: {},
    rewardText: '',
    nextLevel: null,
    // 拼图玩法
    tiles: [],
    tray: [],
    selected: -1,
    placedCount: 0,
    wrongNo: -1,
    submitting: false,
    showReward: false,
    rewardResult: null,
    // 皮肤
    skinClass: '',
    skinStyle: '',
  },

  onLoad(options) {
    this.unitId = Number(options.unit_id) || 0
    this._loaded = false
    this._needReload = false
    this.setData(skin.apply(skin.getSkin()))
  },

  onShow() {
    this.setData(skin.apply(skin.getSkin()))
    if (!this._loaded || this._needReload) {
      this._needReload = false
      this.loadPuzzle()
    }
  },

  onHide() {
    if (this._wrongTimer) clearTimeout(this._wrongTimer)
  },

  onUnload() {
    if (this._wrongTimer) clearTimeout(this._wrongTimer)
  },

  onPullDownRefresh() {
    const stop = () => wx.stopPullDownRefresh()
    const task = this.loadPuzzle()
    if (task && task.then) task.then(stop, stop)
    else stop()
  },

  onRetry() {
    this.loadPuzzle()
  },

  loadPuzzle() {
    if (!this.unitId) {
      this.setData({ loading: false, error: '没指定要拼哪一章的拼图' })
      return Promise.resolve()
    }
    return ensureLogin()
      .then(() => request({ url: '/puzzles' }))
      .then((res) => {
        const list = (res && res.puzzles) || []
        const found = list.find((p) => Number(p.unit_id) === Number(this.unitId))
        if (!found) {
          this.setData({ loading: false, error: '找不到这一章的拼图' })
          return null
        }
        this._loaded = true
        this.applyPuzzle(found)
        return null
      })
      .catch((err) => {
        this.setData({
          loading: false,
          error: (err && err.message) || '加载失败',
        })
      })
  },

  applyPuzzle(item) {
    const cols = Math.max(1, Number(item.cols) || 4)
    const rows = Math.max(1, Number(item.rows) || 2)
    const style = item.style || 'snake'
    const meta = puzzleArt.STYLE_META[style] || puzzleArt.STYLE_META.snake
    const total = Math.max(1, Number(item.piece_count) || cols * rows)
    const owned = Array.isArray(item.pieces) ? item.pieces : []
    const collected = Number(item.collected_count || owned.length)
    const complete = !!item.complete
    const ready = !!item.ready
    const reward = item.reward || {}

    let mode = 'notReady'
    if (complete) mode = 'done'
    else if (ready && owned.length >= total) mode = 'play'

    // 拼图块坐标（行优先）：后台用百分比定位裁出每块对应的插画区域
    const geo = []
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        geo.push({
          no: r * cols + c,
          row: r,
          col: c,
          bgX: cols > 1 ? Math.round((c / (cols - 1)) * 10000) / 100 : 0,
          bgY: rows > 1 ? Math.round((r / (rows - 1)) * 10000) / 100 : 0,
        })
      }
    }

    const tiles = []
    const tray = []
    if (mode === 'play') {
      geo.forEach((g) => tiles.push(Object.assign({}, g, { placed: false })))
      shuffle(geo.map((g) => g.no)).forEach((no) => {
        const g = geo[no]
        tray.push({ no: g.no, bgX: g.bgX, bgY: g.bgY, row: g.row, col: g.col })
      })
    }

    this.style = style
    this.fullArt = puzzleArt.artUri(style)

    this.setData({
      loading: false,
      error: '',
      mode: mode,
      unitId: item.unit_id,
      title: item.title || '',
      order: Number(item.order || 0),
      color: item.color || meta.color || '#58CC02',
      cols: cols,
      rows: rows,
      artUri: this.fullArt,
      bgW: cols * 100 + '% ' + rows * 100 + '%',
      slotW: 100 / cols + '%',
      slotH: 100 / rows + '%',
      board: mode === 'play' ? '' : puzzleArt.boardUri(style, cols, rows, owned, complete),
      collected: collected,
      total: total,
      remain: Math.max(total - collected, 0),
      percent: Number(item.percent || 0),
      perLevel: Number(item.pieces_per_level || 2),
      reward: {
        coins: Number(reward.coins || 0),
        emoji: reward.emoji || '🎁',
        label: reward.label || '专属奖励',
        name: reward.name || '',
        hint: reward.hint || '',
        kind: reward.kind || '',
        ref: reward.ref || '',
        claimed: !!reward.claimed,
        owned: !!reward.owned,
      },
      rewardText:
        '+' +
        Number(reward.coins || 0) +
        ' 金币 + ' +
        (reward.label || '专属奖励') +
        '「' +
        (reward.name || '') +
        '」',
      nextLevel: item.next_level || null,
      tiles: tiles,
      tray: tray,
      selected: -1,
      placedCount: 0,
      wrongNo: -1,
      submitting: false,
      showReward: false,
      rewardResult: null,
    })
  },

  /** 点托盘里的碎片：选中 / 取消选中 */
  onTrayTap(e) {
    if (this.data.mode !== 'play' || this.data.submitting) return
    const no = Number(e.currentTarget.dataset.no)
    this.setData({ selected: this.data.selected === no ? -1 : no })
  },

  /** 点拼图板上的空槽：把选中的碎片放进去 */
  onSlotTap(e) {
    if (this.data.mode !== 'play' || this.data.submitting) return
    const no = Number(e.currentTarget.dataset.no)
    const tiles = this.data.tiles.slice()
    const idx = tiles.findIndex((t) => t.no === no)
    if (idx < 0) return
    if (tiles[idx].placed) {
      wx.showToast({ title: '这里已经拼好啦', icon: 'none' })
      return
    }
    const selected = this.data.selected
    if (selected < 0) {
      wx.showToast({ title: '先在下面选一块碎片', icon: 'none' })
      return
    }
    if (selected !== no) {
      this.flashWrong(no)
      wx.showToast({ title: '这块好像不属于这里，再看看', icon: 'none' })
      return
    }

    // 放对：固定在这个槽位，从托盘里拿走
    tiles[idx] = Object.assign({}, tiles[idx], { placed: true })
    const tray = this.data.tray.filter((p) => p.no !== selected)
    const placedCount = this.data.placedCount + 1
    this.setData({ tiles, tray, selected: -1, placedCount, wrongNo: -1 })
    if (placedCount >= this.data.total) {
      this.finishPuzzle()
    } else {
      wx.showToast({ title: '拼对啦！', icon: 'none' })
    }
  },

  flashWrong(no) {
    this.setData({ wrongNo: no })
    if (this._wrongTimer) clearTimeout(this._wrongTimer)
    this._wrongTimer = setTimeout(() => {
      if (this.data.wrongNo === no) this.setData({ wrongNo: -1 })
    }, 420)
  },

  /** 全部放对后：向后端领奖励（幂等，重复调用不会重复发） */
  finishPuzzle() {
    if (this.data.submitting) return
    this.setData({ submitting: true })
    return request({
      url: '/puzzles/' + this.data.unitId + '/complete',
      method: 'POST',
    })
      .then((res) => {
        const r = res || {}
        const reward = r.reward || this.data.reward
        const pieces = []
        for (let i = 0; i < this.data.total; i++) pieces.push(i)
        this.setData({
          mode: 'done',
          collected: this.data.total,
          remain: 0,
          percent: 100,
          submitting: false,
          showReward: true,
          rewardResult: {
            coinsGained: Number(r.coins_gained || 0),
            coinsTotal: Number(r.coins_total || 0),
            already: !!r.already,
            message: r.message || '',
            reward: reward,
          },
          board: puzzleArt.boardUri(this.style || 'snake', this.data.cols, this.data.rows, pieces, true),
        })
      })
      .catch((err) => {
        this.setData({ submitting: false })
        wx.showToast({
          title: (err && err.message) || '领奖失败，请再点一次',
          icon: 'none',
        })
      })
  },

  onCloseReward() {
    this.setData({ showReward: false })
  },

  /** 弹层遮罩上拦住滚动用 */
  noop() {},

  onGoChapter() {
    if (this._needReload !== undefined) this._needReload = true
    const url =
      '/pages/chapter/chapter?id=' +
      this.unitId +
      '&title=' +
      encodeURIComponent(this.data.title || '') +
      '&color=' +
      encodeURIComponent(this.data.color || '#58CC02')
    wx.navigateTo({
      url,
      fail() {
        wx.redirectTo({ url })
      },
    })
  },

  onBack() {
    wx.navigateBack({
      delta: 1,
      fail() {
        wx.redirectTo({ url: '/pages/puzzle/puzzle?unit_id=' + (this.unitId || '') })
      },
    })
  },
})
