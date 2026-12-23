const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const skin = require('../../utils/skin')
const puzzleArt = require('../../utils/puzzle-art')

/** 落点吸附容差（px）：手指略偏出格子边沿时仍算放进该格，避免“视觉放上了却判没放上” */
const SLOT_SNAP = 14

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

/** 空拖拽态：每块碎片都是独立的方块，拖完就清回这个状态 */
function emptyDrag() {
  return { active: false, no: -1, from: '', fromSlot: -1, x: 0, y: 0, w: 0, h: 0, bgX: 0, bgY: 0 }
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
    levelsPerPiece: 1,
    ruleTip: '',
    reward: {},
    rewardText: '',
    nextLevel: null,
    // 拼图玩法：slots 是拼图板格子（no = 该格正确碎片的编号，piece = 当前放着的碎片，-1 为空）
    slots: [],
    tray: [],
    // 托盘里还没拖走的碎片数（正在拖的那块仍留在托盘里占位，只是透明）
    trayLeft: 0,
    placedCount: 0,
    solved: false,
    claimFailed: false,
    submitting: false,
    // 已完成章节点「再拼一次」进入的重玩：拼好只给完成提示，不再发奖
    replaying: false,
    drag: emptyDrag(),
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
    // 量出来的拼图板格子 / 托盘在视口里的位置，拖动落点判定用
    this._slotRects = null
    this._trayRect = null
    this._cellSize = null
    this._measuredScrollTop = 0
    this._scrollTop = 0
    this._crops = {}
    this._lastTouch = null
    this._solvedNotified = false
    // 拖动性能与生命周期：节流定时器 / 拖拽令牌 / 等量尺寸期间的挂起松手点
    this._moveTimer = null
    this._moveQueued = null
    this._dragMoveAt = 0
    this._dragToken = 0
    this._pendingDrop = null
    this._measureWaiters = []
    this._measureRunning = false
    this.setData(skin.apply(skin.getSkin()))
  },

  onReady() {
    if (this.data.mode === 'play') this.measureRects()
  },

  onShow() {
    this.setData(skin.apply(skin.getSkin()))
    // 兜底：上次离开时若还留着拖拽态，先放回原处
    if (this.data.drag && this.data.drag.active) this.restoreDrag()
    if (!this._loaded || this._needReload) {
      this._needReload = false
      this.loadPuzzle()
    } else if (this.data.mode === 'play') {
      this.measureRects()
    }
  },

  onHide() {
    // 拖到一半被切走 / 弹系统层：把碎片放回原位，避免回来时碎片卡在拖拽层
    this.cancelPendingMeasure()
    this.clearMoveTimer()
    if (this.data.drag && this.data.drag.active) this.restoreDrag()
  },

  onUnload() {
    this.cancelPendingMeasure()
    this.clearMoveTimer()
    this._dragToken = (Number(this._dragToken) || 0) + 1
    this._lastTouch = null
  },

  // 页面滚动时视口坐标会平移：不用重新量（避免「刚滚完立刻拖」的异步空窗），
  // 只记录 scrollTop，落点判定时按滚动差把量好的位置换算过来
  onPageScroll(e) {
    this._scrollTop = Number((e && e.scrollTop) || 0)
  },

  onPullDownRefresh() {
    const stop = () => {
      if (wx.stopPullDownRefresh) wx.stopPullDownRefresh()
    }
    // 玩法页已禁用下拉刷新（下拉会把拼到一半的碎片全部清空）；这里再兜一层：
    // 拼图进行中 / 加载中绝不用 loadPuzzle 覆盖当前棋盘
    if (this.data.mode === 'play' || this.data.mode === 'loading') {
      stop()
      return
    }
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
    // 已经进入拼图玩法后，任何来源的重新加载都不能覆盖当前棋盘（否则已放好的碎片会全部回托盘）
    if (this._loaded && this.data.mode === 'play') return Promise.resolve()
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

  /** 按 cols×rows 造一副空拼图板（格子 0..n-1）与打乱顺序的托盘碎片 */
  makeBoard(cols, rows) {
    // 拼图块坐标（行优先）：每块用自己的裁剪参数从整幅插画里取对应区域
    const geo = []
    const crops = {}
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const no = r * cols + c
        const g = {
          no: no,
          row: r,
          col: c,
          bgX: cols > 1 ? Math.round((c / (cols - 1)) * 10000) / 100 : 0,
          bgY: rows > 1 ? Math.round((r / (rows - 1)) * 10000) / 100 : 0,
        }
        geo.push(g)
        crops[no] = g
      }
    }
    const slots = geo.map((g) => ({
      no: g.no,
      row: g.row,
      col: g.col,
      bgX: g.bgX,
      bgY: g.bgY,
      piece: -1,
      pieceBgX: 0,
      pieceBgY: 0,
      // 从格子里拖起时只隐藏、不卸载节点，保证触摸事件不中断
      dragging: false,
    }))
    const tray = shuffle(geo.map((g) => g.no)).map((no) => {
      const g = crops[no]
      return { no: g.no, bgX: g.bgX, bgY: g.bgY, dragging: false }
    })
    return { geo: geo, crops: crops, slots: slots, tray: tray }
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
    const perLevel = Number(item.pieces_per_level || item.per_level || 1)
    const levelsPerPiece = Math.max(1, Number(item.levels_per_piece || 1))
    const levelCount = Number(item.level_count || (item.levels || []).length || 0)
    // 关卡少：每关发整数块；关卡多（每幅最多 16 块）：部分碎片要连过几关才攒到 1 块
    const ruleTip =
      levelsPerPiece > 1
        ? '本章共 ' + levelCount + ' 关 · ' + total + ' 块碎片，部分碎片要连过 ' + levelsPerPiece +
          ' 关才攒到 1 块（每关最多 1 块），重复闯关不会再发哦。'
        : '每关首次通关随机发 ' + perLevel + ' 块不重复碎片，重复闯关不会再发哦。'

    let mode = 'notReady'
    if (complete) mode = 'done'
    else if (ready && owned.length >= total) mode = 'play'

    const built = this.makeBoard(cols, rows)
    const crops = built.crops
    const slots = mode === 'play' ? built.slots : []
    const tray = mode === 'play' ? built.tray : []

    this.style = style
    this.fullArt = puzzleArt.artUri(style)
    this._crops = crops
    this._slotRects = null
    this._trayRect = null
    this._cellSize = null
    this._measuredScrollTop = 0
    this._scrollTop = 0
    this.cancelPendingMeasure()
    this.clearMoveTimer()
    this._dragToken = (Number(this._dragToken) || 0) + 1
    this._lastTouch = null
    this._solvedNotified = false

    this.setData(
      {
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
        perLevel: perLevel,
        levelsPerPiece: levelsPerPiece,
        levelCount: levelCount,
        ruleTip: ruleTip,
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
        slots: slots,
        tray: tray,
        trayLeft: tray.length,
        placedCount: 0,
        solved: false,
        claimFailed: false,
        submitting: false,
        replaying: false,
        drag: emptyDrag(),
        showReward: false,
        rewardResult: null,
      },
      () => {
        if (this.data.mode === 'play') this.measureRects()
      }
    )
  },

  // ===== 拖动拼图 =====

  /** 清掉拖动节流定时器，页面隐藏 / 离开 / 松手时调用 */
  clearMoveTimer() {
    if (this._moveTimer) {
      clearTimeout(this._moveTimer)
      this._moveTimer = null
    }
    this._moveQueued = null
    this._dragMoveAt = 0
  },

  /** 取消还在路上的位置测量，避免旧回调在页面隐藏 / 重新开始后乱改状态 */
  cancelPendingMeasure() {
    this._measureSeq = (this._measureSeq || 0) + 1
    this._measureRunning = false
    this._measureWaiters = []
    this._pendingDrop = null
  },

  /** 还没量到尺寸时的兜底格尺寸：按屏幕宽度与卡片内边距估算，保证第一下也能立刻拖起来 */
  fallbackCell() {
    const cols = Math.max(1, Number(this.data.cols) || 4)
    const rows = Math.max(1, Number(this.data.rows) || 2)
    let winW = 375
    try {
      if (typeof wx !== 'undefined') {
        if (wx.getWindowInfo) {
          winW = Number(wx.getWindowInfo().windowWidth) || winW
        } else if (wx.getSystemInfoSync) {
          winW = Number(wx.getSystemInfoSync().windowWidth) || winW
        }
      }
    } catch (err) {}
    const unit = winW / 750
    // 页面左右 32rpx×2 + 玩法卡 22rpx×2 + 棋盘内边距 8rpx×2；棋盘高度 400rpx
    const w = ((750 - 64 - 44 - 16) * unit) / cols
    const h = ((400 - 16) * unit) / rows
    return { w: w > 0 ? w : 0, h: h > 0 ? h : 0 }
  },

  /** 量一次拼图板格子与托盘在视口里的位置，供落点判定用（同一时间只发一次查询） */
  measureRects(done) {
    if (typeof done === 'function') this._measureWaiters.push(done)
    if (this._measureRunning) return
    const flush = () => {
      this._measureRunning = false
      const waiters = this._measureWaiters || []
      this._measureWaiters = []
      for (let i = 0; i < waiters.length; i++) {
        try {
          waiters[i]()
        } catch (err) {}
      }
    }
    if (typeof wx === 'undefined' || !wx.createSelectorQuery) {
      flush()
      return
    }
    let q
    try {
      q = wx.createSelectorQuery().in(this)
    } catch (err) {
      flush()
      return
    }
    this._measureRunning = true
    const seq = (this._measureSeq = (this._measureSeq || 0) + 1)
    q.selectAll('.pp-slot').boundingClientRect()
    q.select('.pp-tray').boundingClientRect()
    q.select('.pp-board-grid').boundingClientRect()
    if (typeof q.selectViewport === 'function') {
      try {
        q.selectViewport().scrollOffset()
      } catch (err) {}
    }
    q.exec((res) => {
      if (seq !== this._measureSeq) return
      const rects = (res && res[0]) || []
      const trayRect = (res && res[1]) || null
      if (rects.length) {
        this._slotRects = rects
        this._trayRect = trayRect
        const cell = rects[0]
        this._cellSize = cell
          ? { w: Number(cell.width || 0), h: Number(cell.height || 0) }
          : { w: 0, h: 0 }
        const sc = res && res[3]
        this._measuredScrollTop =
          sc && typeof sc.scrollTop === 'number' ? sc.scrollTop : this._scrollTop || 0
        // 已经拖起来了、之前用的是估算尺寸：量到真尺寸后把拖拽块尺寸对齐（不影响落点）
        const drag = this.data.drag
        if (
          drag &&
          drag.active &&
          this._cellSize.w > 0 &&
          (drag.w !== this._cellSize.w || drag.h !== this._cellSize.h)
        ) {
          this.setData({
            'drag.w': this._cellSize.w,
            'drag.h': this._cellSize.h,
          })
        }
      }
      flush()
    })
  },

  rectsReady() {
    return !!(
      this._slotRects &&
      this._slotRects.length &&
      this._cellSize &&
      this._cellSize.w > 0
    )
  },

  /** 按住一块碎片：托盘里的、拼图板上已经放好的都可以按住拖走 */
  onPieceTouchStart(e) {
    if (this.data.mode !== 'play' || this.data.submitting) return
    // 上一块还在手上 / 正在等尺寸判定落点时，忽略第二根手指，避免两块状态打架
    if (this.data.drag && this.data.drag.active) return
    if (this._pendingDrop) return
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {}
    const from = ds.from === 'slot' ? 'slot' : 'tray'
    const slotIndex = from === 'slot' ? Number(ds.slotIndex) : -1
    let no = -1
    if (from === 'slot') {
      const slot = (this.data.slots || [])[slotIndex]
      if (!slot || slot.piece < 0 || slot.dragging) return
      no = slot.piece
    } else {
      no = Number(ds.no)
      const item = (this.data.tray || []).some((p) => p.no === no && !p.dragging)
      if (!(no >= 0) || !item) return
    }

    const touch = (e && e.touches && e.touches[0]) || {}
    const tx = Number(touch.clientX || 0)
    const ty = Number(touch.clientY || 0)
    this._dragToken = (Number(this._dragToken) || 0) + 1
    this._lastTouch = { x: tx, y: ty }
    // 立刻进入拖拽态（不等待异步量尺寸）：早拖快松也不会把碎片弄丢
    this.beginDrag(no, from, slotIndex, tx, ty)
    if (!this.rectsReady()) this.measureRects()
  },

  /** 拖动中：最多约 16ms 更新一次拖拽层位置，减少高频 touchmove 的 setData 开销 */
  onPieceTouchMove(e) {
    const touch = (e && e.touches && e.touches[0]) || {}
    const tx = Number(touch.clientX || 0)
    const ty = Number(touch.clientY || 0)
    this._lastTouch = { x: tx, y: ty }
    const drag = this.data.drag
    if (!drag || !drag.active) return
    const now = Date.now()
    const last = this._dragMoveAt || 0
    if (!last || now - last >= 16) {
      this._dragMoveAt = now
      this._moveQueued = null
      this.applyDragPoint(tx, ty)
      return
    }
    this._moveQueued = { x: tx, y: ty }
    if (this._moveTimer) return
    const self = this
    this._moveTimer = setTimeout(function () {
      self._moveTimer = null
      const pt = self._moveQueued
      self._moveQueued = null
      const cur = self.data.drag
      if (!pt || !cur || !cur.active) return
      self._dragMoveAt = Date.now()
      self.applyDragPoint(pt.x, pt.y)
    }, Math.max(1, 16 - (now - last)))
  },

  /** 按手指坐标居中更新跟手的拖拽块位置 */
  applyDragPoint(tx, ty) {
    const drag = this.data.drag
    if (!drag || !drag.active) return
    const nx = tx - Number(drag.w || 0) / 2
    const ny = ty - Number(drag.h || 0) / 2
    if (drag.x === nx && drag.y === ny) return
    // 只更新坐标两个字段：内层承载背景图的节点不会因 drag 变化被重算重绘
    this.setData({ 'drag.x': nx, 'drag.y': ny })
  },

  onPieceTouchEnd(e) {
    const touch =
      (e && e.changedTouches && e.changedTouches[0]) ||
      (e && e.touches && e.touches[0]) ||
      {}
    const tx = touch.clientX !== undefined ? Number(touch.clientX) : this._lastTouch ? this._lastTouch.x : 0
    const ty = touch.clientY !== undefined ? Number(touch.clientY) : this._lastTouch ? this._lastTouch.y : 0
    this._lastTouch = null
    if (!this.data.drag || !this.data.drag.active) return
    this.clearMoveTimer()
    if (this.rectsReady()) {
      this.dropAt(tx, ty)
      return
    }
    // 还没量到格子位置（例如秒拖秒松）：先把松手点挂起，量到之后立刻判定落点，绝不把碎片晾在半空
    const token = this._dragToken
    this._pendingDrop = { x: tx, y: ty, token: token }
    this.measureRects(() => {
      const pending = this._pendingDrop
      this._pendingDrop = null
      if (!pending || pending.token !== this._dragToken) return
      const drag = this.data.drag
      if (!drag || !drag.active) return
      if (this.rectsReady()) this.dropAt(pending.x, pending.y)
      else this.restoreDrag()
    })
  },

  onPieceTouchCancel() {
    this._lastTouch = null
    this.clearMoveTimer()
    if (!this.data.drag || !this.data.drag.active) return
    this.restoreDrag()
  },

  /** 开始拖：源节点只隐藏不卸载（保持触摸事件不中断），浮起一块跟手的碎片 */
  beginDrag(no, from, fromSlot, tx, ty) {
    const slots = this.data.slots.map((s) => Object.assign({}, s))
    const tray = this.data.tray.map((p) => Object.assign({}, p))
    const crops = this._crops || {}
    const crop = crops[no]
    if (!crop) return

    if (from === 'slot') {
      const origin = slots[fromSlot]
      if (!origin || origin.piece !== no) return
      slots[fromSlot] = Object.assign({}, origin, { dragging: true })
    } else {
      let found = false
      for (let i = 0; i < tray.length; i++) {
        if (tray[i].no === no && !tray[i].dragging) {
          tray[i] = Object.assign({}, tray[i], { dragging: true })
          found = true
          break
        }
      }
      if (!found) return
    }

    const cached = this._cellSize && this._cellSize.w > 0 ? this._cellSize : this.fallbackCell()
    const w = Number(cached.w || 0)
    const h = Number(cached.h || 0)
    const placedCount = slots.filter((s) => s.piece >= 0 && !s.dragging).length
    const trayLeft = tray.filter((p) => !p.dragging).length
    // 拖动过程中先收起完成态：领奖失败后再拖动调整时，托盘要能重新显示
    if (this.data.claimFailed) this._solvedNotified = false

    this.setData({
      slots: slots,
      tray: tray,
      trayLeft: trayLeft,
      placedCount: placedCount,
      solved: false,
      drag: {
        active: true,
        no: no,
        from: from,
        fromSlot: fromSlot,
        x: tx - w / 2,
        y: ty - h / 2,
        w: w,
        h: h,
        bgX: crop.bgX,
        bgY: crop.bgY,
      },
    })
  },

  /** 落点命中第几个格子（没命中返回 -1）；按页面滚动差换算量好的视口坐标，并带少量边沿吸附 */
  slotAt(tx, ty) {
    const rects = this._slotRects || []
    const dy = (this._scrollTop || 0) - (this._measuredScrollTop || 0)
    let near = -1
    let nearDist = 0
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i]
      if (!r) continue
      const top = r.top - dy
      const bottom = r.bottom - dy
      if (tx >= r.left && tx <= r.right && ty >= top && ty <= bottom) {
        return i
      }
      // 手指略微偏出格子边沿：按到格子的最近距离吸附，别让碎片“放不上去”直接弹回
      const cx = tx < r.left ? r.left : tx > r.right ? r.right : tx
      const cy = ty < top ? top : ty > bottom ? bottom : ty
      const ddx = tx - cx
      const ddy = ty - cy
      const dist = ddx * ddx + ddy * ddy
      if (dist <= SLOT_SNAP * SLOT_SNAP && (near < 0 || dist < nearDist)) {
        near = i
        nearDist = dist
      }
    }
    return near
  },

  inTray(tx, ty) {
    const r = this._trayRect
    if (!r) return false
    const dy = (this._scrollTop || 0) - (this._measuredScrollTop || 0)
    return tx >= r.left && tx <= r.right && ty >= r.top - dy && ty <= r.bottom - dy
  },

  /** 松手：落在哪个格子就放进去（格子已有碎片则互换 / 把原碎片放回托盘），不判定对错 */
  dropAt(tx, ty) {
    const drag = this.data.drag
    if (!drag || !drag.active) return
    this.clearMoveTimer()
    this._pendingDrop = null
    const slots = this.data.slots.map((s) => Object.assign({}, s))
    const tray = this.data.tray.map((p) => Object.assign({}, p))
    const crops = this._crops || {}
    const no = drag.no
    const crop = crops[no]
    if (!crop) {
      this.setData({ drag: emptyDrag() })
      return
    }

    const target = this.slotAt(tx, ty)
    if (target >= 0) {
      const targetSlot = slots[target]
      const sameOrigin = drag.from === 'slot' && target === drag.fromSlot
      if (sameOrigin) {
        // 拖起来又放回原来的格子：恢复原样
        slots[target] = Object.assign({}, targetSlot, { dragging: false })
      } else {
        const displaced = targetSlot.piece
        if (drag.from === 'slot' && drag.fromSlot >= 0) {
          const origin = slots[drag.fromSlot]
          if (displaced >= 0 && displaced !== no) {
            // 从一个格子拖到另一个有碎片的格子：两块互换位置
            const dc = crops[displaced] || { bgX: 0, bgY: 0 }
            slots[drag.fromSlot] = Object.assign({}, origin, {
              piece: displaced,
              pieceBgX: dc.bgX,
              pieceBgY: dc.bgY,
              dragging: false,
            })
          } else {
            slots[drag.fromSlot] = Object.assign({}, origin, {
              piece: -1,
              pieceBgX: 0,
              pieceBgY: 0,
              dragging: false,
            })
          }
        } else {
          // 从托盘拖到格子上：自己离开托盘；若格子原有碎片，那块退回托盘
          for (let i = 0; i < tray.length; i++) {
            if (tray[i].no === no) {
              tray.splice(i, 1)
              break
            }
          }
          if (displaced >= 0 && displaced !== no) {
            const dc = crops[displaced] || { bgX: 0, bgY: 0 }
            tray.push({ no: displaced, bgX: dc.bgX, bgY: dc.bgY, dragging: false })
          }
        }
        slots[target] = Object.assign({}, targetSlot, {
          piece: no,
          pieceBgX: crop.bgX,
          pieceBgY: crop.bgY,
          dragging: false,
        })
      }
    } else if (drag.from === 'tray') {
      // 托盘碎片拖到空白处松手：留在托盘原处（去掉拖拽标记）
      for (let i = 0; i < tray.length; i++) {
        if (tray[i].no === no && tray[i].dragging) {
          tray[i] = Object.assign({}, tray[i], { dragging: false })
          break
        }
      }
    } else if (drag.from === 'slot' && drag.fromSlot >= 0) {
      const origin = slots[drag.fromSlot]
      if (this.inTray(tx, ty)) {
        // 从格子拖回托盘：格子清空，碎片回到托盘
        if (origin) {
          slots[drag.fromSlot] = Object.assign({}, origin, {
            piece: -1,
            pieceBgX: 0,
            pieceBgY: 0,
            dragging: false,
          })
        }
        tray.push({ no: no, bgX: crop.bgX, bgY: crop.bgY, dragging: false })
      } else if (origin) {
        // 格子里的碎片拖到别处松手：回到原来的格子
        slots[drag.fromSlot] = Object.assign({}, origin, { dragging: false })
      }
    }

    const placedCount = slots.filter((s) => s.piece >= 0 && !s.dragging).length
    const trayLeft = tray.filter((p) => !p.dragging).length
    const solved =
      placedCount === this.data.total && slots.every((s) => s.piece === s.no && !s.dragging)

    this.setData({
      slots: slots,
      tray: tray,
      trayLeft: trayLeft,
      placedCount: placedCount,
      solved: solved,
      drag: emptyDrag(),
    })

    if (solved) {
      if (!this._solvedNotified) {
        this._solvedNotified = true
        // 只有全部拼对才给完成提示；过程中不提示对错
        wx.showToast({ title: '拼图完成！', icon: 'success' })
        if (this.data.replaying) this.finishReplay()
        else this.finishPuzzle()
      }
    } else {
      this._solvedNotified = false
    }
  },

  /** 手势被打断 / 页面切走：碎片原样放回，不提示 */
  restoreDrag() {
    const drag = this.data.drag
    this.clearMoveTimer()
    if (!drag || !drag.active) return
    const slots = this.data.slots.map((s) => Object.assign({}, s))
    const tray = this.data.tray.map((p) => Object.assign({}, p))
    const crop = (this._crops || {})[drag.no]
    if (drag.from === 'slot' && drag.fromSlot >= 0) {
      const origin = slots[drag.fromSlot]
      if (origin && origin.dragging) {
        slots[drag.fromSlot] = Object.assign({}, origin, { dragging: false })
      } else if (origin && origin.piece < 0) {
        // 兜底：原格被清空过就按编号补回
        const c = crop || { bgX: 0, bgY: 0 }
        slots[drag.fromSlot] = Object.assign({}, origin, {
          piece: drag.no,
          pieceBgX: c.bgX,
          pieceBgY: c.bgY,
          dragging: false,
        })
      } else if (!origin && crop) {
        tray.push({ no: drag.no, bgX: crop.bgX, bgY: crop.bgY, dragging: false })
      }
    } else {
      let found = false
      for (let i = 0; i < tray.length; i++) {
        if (tray[i].no === drag.no && tray[i].dragging) {
          tray[i] = Object.assign({}, tray[i], { dragging: false })
          found = true
          break
        }
      }
      if (!found && crop) tray.push({ no: drag.no, bgX: crop.bgX, bgY: crop.bgY, dragging: false })
    }
    this.setData({
      slots: slots,
      tray: tray,
      trayLeft: tray.filter((p) => !p.dragging).length,
      placedCount: slots.filter((s) => s.piece >= 0 && !s.dragging).length,
      drag: emptyDrag(),
    })
  },

  /** 全部拼对后：向后端领奖励（幂等，重复调用不会重复发） */
  finishPuzzle() {
    if (this.data.submitting || this.data.mode !== 'play') return
    this.setData({ submitting: true, claimFailed: false })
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
          solved: true,
          submitting: false,
          claimFailed: false,
          replaying: false,
          showReward: true,
          tray: [],
          trayLeft: 0,
          drag: emptyDrag(),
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
        this.setData({ submitting: false, claimFailed: true })
        wx.showToast({
          title: (err && err.message) || '领奖失败，请再试一次',
          icon: 'none',
        })
      })
  },

  onRetryClaim() {
    if (this.data.submitting) return
    this.finishPuzzle()
  },

  /** 已完成章节点「再拼一次」：重新打乱碎片进入拼图玩法，奖励不再重复发 */
  onReplay() {
    if (this.data.mode !== 'done' || this.data.submitting) return
    const built = this.makeBoard(this.data.cols, this.data.rows)
    this._crops = built.crops
    this._slotRects = null
    this._trayRect = null
    this._cellSize = null
    this._measuredScrollTop = 0
    this._scrollTop = 0
    this.cancelPendingMeasure()
    this.clearMoveTimer()
    this._dragToken = (Number(this._dragToken) || 0) + 1
    this._lastTouch = null
    this._solvedNotified = false
    this.setData(
      {
        mode: 'play',
        replaying: true,
        slots: built.slots,
        tray: built.tray,
        trayLeft: built.tray.length,
        placedCount: 0,
        solved: false,
        claimFailed: false,
        submitting: false,
        drag: emptyDrag(),
        showReward: false,
        rewardResult: null,
        board: '',
      },
      () => {
        if (this.data.mode === 'play') this.measureRects()
      }
    )
  },

  /** 重玩全部拼对：只回到成品完成态，不再调用领奖接口、不弹领奖层 */
  finishReplay() {
    const pieces = []
    for (let i = 0; i < this.data.total; i++) pieces.push(i)
    this.setData({
      mode: 'done',
      replaying: false,
      solved: true,
      placedCount: this.data.total,
      tray: [],
      trayLeft: 0,
      submitting: false,
      claimFailed: false,
      showReward: false,
      rewardResult: null,
      drag: emptyDrag(),
      board: puzzleArt.boardUri(this.style || 'snake', this.data.cols, this.data.rows, pieces, true),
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
