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
      const style = item.style || 'snake'
      const meta = puzzleArt.STYLE_META[style] || puzzleArt.STYLE_META.snake
      const color = item.color || meta.color
      const unlockedCols = levels.map((lv) => !!lv.completed)
      const complete = !!item.complete
      const pieceCount = Number(item.piece_count || 0)
      const collected = Number(item.collected_count || 0)
      const remain = Math.max(pieceCount - collected, 0)
      const next = item.next_level
      const btnText = complete
        ? '回本章复习'
        : next && next.no
          ? '去第 ' + next.no + ' 关'
          : '去闯关'

      return Object.assign({}, item, {
        style,
        color,
        levels,
        unlockedCols,
        // 拼图板：未解锁的列蒙薄雾 + 小锁，集齐后加金边
        board: puzzleArt.boardUri(style, levels.length || 4, unlockedCols, complete),
        badgeText: complete ? '✓ 已拼好' : item.percent + '%',
        badgeStyle: complete ? '' : 'color:' + color,
        footText: complete
          ? '已集齐全部 ' + pieceCount + ' 块碎片'
          : '还差 ' + remain + ' 块碎片',
        btnText,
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

  onGoBackHome() {
    wx.reLaunch({ url: '/pages/index/index' })
  },
})
