const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const skin = require('../../utils/skin')
const puzzleArt = require('../../utils/puzzle-art')

Page({
  data: {
    loading: true,
    error: '',
    puzzles: [],
    total: 0,
    completed: 0,
    ready: 0,
    totalPieces: 0,
    collectedPieces: 0,
    percent: 0,
    // ===== 皮肤 =====
    skinClass: '',
    skinStyle: '',
  },

  onLoad(options) {
    this.focusId = Number(options.unit_id) || 0
    this.setData(skin.apply(skin.getSkin()))
  },

  onShow() {
    this.setData(skin.apply(skin.getSkin()))
    this.loadPuzzles()
  },

  onPullDownRefresh() {
    const stop = () => wx.stopPullDownRefresh()
    const task = this.loadPuzzles()
    if (task && task.then) task.then(stop, stop)
    else stop()
  },

  onRetry() {
    this.loadPuzzles()
  },

  loadPuzzles() {
    const task = ensureLogin()
      .then(() => request({ url: '/puzzles' }))
      .then((res) => this.apply(res))
      .catch((err) => {
        this.setData({
          loading: false,
          error: (err && err.message) || '加载失败',
        })
      })
    return task
  },

  apply(res) {
    const data = res || {}
    const focusId = this.focusId

    const puzzles = (data.puzzles || []).map((item) => {
      const levels = item.levels || []
      const cols = Math.max(1, Number(item.cols) || 4)
      const rows = Math.max(1, Number(item.rows) || 2)
      const style = item.style || 'snake'
      const meta = puzzleArt.STYLE_META[style] || puzzleArt.STYLE_META.snake
      const color = item.color || meta.color
      const owned = Array.isArray(item.pieces) ? item.pieces : []
      const complete = !!item.complete
      const ready = !!item.ready
      const pieceCount = Number(item.piece_count || cols * rows)
      const collected = Number(item.collected_count || owned.length)
      const remain = Math.max(pieceCount - collected, 0)
      const perLevel = Number(item.pieces_per_level || 2)
      const levelsPerPiece = Math.max(1, Number(item.levels_per_piece || 1))
      const levelCount = Number(item.level_count || levels.length || 0)
      const next = item.next_level
      const reward = item.reward || {}

      let btnText = '去闯关'
      let btnType = 'chapter'
      if (complete) {
        btnText = '查看拼图'
        btnType = 'play'
      } else if (ready) {
        btnText = '开始拼图'
        btnType = 'play'
      } else if (next && next.no) {
        btnText = '去第 ' + next.no + ' 关'
        btnType = 'chapter'
      }

      let descText = '每通关一关随机发 ' + perLevel + ' 块碎片'
      if (levelsPerPiece > 1) {
        descText =
          '共 ' + levelCount + ' 关集齐 ' + pieceCount + ' 块，部分碎片要连过 ' + levelsPerPiece + ' 关'
      }
      if (complete) descText = '拼图已完成，奖励已领取'
      else if (ready) descText = '碎片集齐了，去亲手拼好它领奖励'

      let badgeText = Number(item.percent || 0) + '%'
      if (complete) badgeText = '✓ 已拼好'
      else if (ready) badgeText = '可拼图'

      let footText = '完成本章关卡即可收集碎片'
      if (complete) footText = '奖励已领取，点进去可看成品，也能再拼一次'
      else if (ready) footText = '已完成 ' + collected + '/' + pieceCount + ' 块 · 只差最后一步'
      else if (remain > 0) footText = '已完成 ' + collected + '/' + pieceCount + ' 块 · 还差 ' + remain + ' 块'

      return Object.assign({}, item, {
        style: style,
        color: color,
        cols: cols,
        rows: rows,
        levels: levels,
        owned: owned,
        complete: complete,
        ready: ready,
        // 拼图板：随机收集到的碎片露出插画，未收集的蒙雾带锁
        board: puzzleArt.boardUri(style, cols, rows, owned, complete),
        badgeText: badgeText,
        badgeStyle: complete ? '' : 'color:' + color,
        descText: descText,
        rewardCoins: Number(reward.coins || 0),
        rewardEmoji: reward.emoji || '🎁',
        rewardLabel: reward.label || '完成奖励',
        rewardName: reward.name || '',
        rewardState: reward.claimed ? '已领取' : reward.owned ? '已拥有' : '未领取',
        footText: footText,
        btnText: btnText,
        btnType: btnType,
        btnStyle: complete
          ? 'background: var(--sk-primary-soft, #EEF9E3);color: var(--sk-primary-dark, #3E8E1E);box-shadow:none'
          : 'background:' + color + ';color:#FFFFFF',
        focused: !!focusId && Number(item.unit_id) === focusId,
      })
    })

    this.setData(
      {
        loading: false,
        error: '',
        puzzles,
        total: Number(data.total || 0),
        completed: Number(data.completed || 0),
        ready: Number(data.ready || 0),
        totalPieces: Number(data.total_pieces || 0),
        collectedPieces: Number(data.collected_pieces || 0),
        percent: Number(data.percent || 0),
      },
      () => {
        if (!focusId) return
        if (typeof wx.pageScrollTo === 'function') {
          wx.pageScrollTo({
            selector: '#pz-' + focusId,
            duration: 300,
            fail() {},
          })
        }
      }
    )
  },

  goChapter(id, title, color) {
    const url =
      '/pages/chapter/chapter?id=' +
      id +
      '&title=' +
      encodeURIComponent(title || '') +
      '&color=' +
      encodeURIComponent(color || '#58CC02')
    wx.navigateTo({
      url,
      fail() {
        wx.redirectTo({ url })
      },
    })
  },

  onGoChapter(e) {
    const { id, title, color } = e.currentTarget.dataset
    this.goChapter(id, title, color)
  },

  onCardAction(e) {
    const { type, id, title, color } = e.currentTarget.dataset
    if (type === 'play') {
      const url = '/pages/puzzle-play/puzzle-play?unit_id=' + id
      wx.navigateTo({
        url,
        fail() {
          wx.redirectTo({ url })
        },
      })
      return
    }
    this.goChapter(id, title, color)
  },

  onGoBackHome() {
    wx.reLaunch({ url: '/pages/index/index' })
  },
})
