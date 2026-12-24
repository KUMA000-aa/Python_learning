const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const skin = require('../../utils/skin')
const levelChain = require('../../utils/level-chain')
const levelTrail = require('../../utils/level-trail')

function fmtScore(value) {
  const n = Number(value || 0)
  return n % 1 === 0 ? String(n) : n.toFixed(2)
}

Page({
  data: {
    loading: true,
    error: '',
    errorHint: '',
    // 章节头
    unit: null,
    // 本章专属拼图进度（拿不到就不显示入口）
    puzzle: null,
    nextLevel: null,
    isEmpty: false,
    // ===== 皮肤 =====
    skinId: 'classic',
    skinClass: '',
    skinStyle: '',
  },

  onLoad(options) {
    this.unitId = Number(options.id) || 0
    this.unitTitle = options.title ? decodeURIComponent(options.title) : ''
    // 章节主色由首页带过来（也可以没有，兜底用默认绿）
    this.unitColor = options.color ? decodeURIComponent(options.color) : '#58CC02'

    if (this.unitTitle) {
      wx.setNavigationBarTitle({ title: this.unitTitle })
    }
  },

  onShow() {
    this.setData(skin.apply(skin.getSkin()))
    if (!this.unitId) {
      this.setData({ loading: false, error: '缺少章节 ID', errorHint: '回到首页重新点一次章节岛' })
      return
    }
    this.loadData()
  },

  onPullDownRefresh() {
    const stop = () => wx.stopPullDownRefresh()
    const task = this.loadData()
    if (task && task.then) task.then(stop, stop)
    else stop()
  },

  onRetry() {
    this.loadData()
  },

  // 拉课程树找到这一章，再并发拉本章每关的进度
  loadData() {
    this.setData({ loading: true, error: '', errorHint: '' })

    const task = ensureLogin()
      .then(() =>
        Promise.all([
          request({ url: '/courses' }),
          // 皮肤色板跟着 stats 刷新；失败不影响章节内容
          request({ url: '/profile/stats' }).catch(() => null),
          // 本章拼图进度（入口是增项，失败不显示即可）
          request({ url: '/puzzles' }).catch(() => null),
        ])
      )
      .then(([courses, stats, puzzles]) => {
        if (stats) {
          const theme = skin.fromStats(stats)
          if (theme) this.setData(skin.apply(theme))
        }
        if (puzzles) this.puzzles = puzzles
        const list = Array.isArray(courses) ? courses : []
        let found = null
        list.forEach((course) => {
          (course.units || []).forEach((unit) => {
            if (Number(unit.id) === this.unitId) found = unit
          })
        })
        if (!found) {
          this.setData({
            loading: false,
            error: '找不到这个章节',
            errorHint: '可能题库更新过，回首页重新进入试试',
          })
          return null
        }

        this.chapter = found
        const flat = (found.levels || []).map((lv) => ({ id: lv.id, title: lv.title }))
        // 本章的关卡顺序交给「下一关」按钮复用
        levelChain.set(flat)

        if (!flat.length) {
          this.applyData(found, flat, [])
          return null
        }

        const tasks = flat.map((item) =>
          request({ url: '/progress/levels/' + item.id }).catch(() => null)
        )
        return Promise.all(tasks).then((progressList) => {
          this.applyData(found, flat, progressList)
        })
      })
      .catch((err) => this.handleError(err))

    return task
  },

  applyData(unitRaw, flat, progressList) {
    const progressMap = {}
    flat.forEach((item, i) => {
      progressMap[item.id] = progressList[i] || {}
    })

    const nextMap = {}
    flat.forEach((item, i) => {
      nextMap[item.id] = flat[i + 1] ? flat[i + 1].id : ''
    })

    let nextLevel = null
    let starsSum = 0

    const levels = (unitRaw.levels || []).map((level) => {
      const progress = progressMap[level.id] || {}
      const done = !!progress.is_completed
      const score = Number(progress.score || 0)
      const stars = Number(progress.stars || 0)
      const bestScore = Number(
        typeof progress.best_score === 'number' ? progress.best_score : score
      )
      const attempts = Number(progress.attempts || 0)

      starsSum += stars
      const state = done ? 'done' : attempts > 0 || score > 0 ? 'doing' : 'todo'

      if (!done && !nextLevel) {
        nextLevel = {
          id: level.id,
          title: level.title,
          nextId: nextMap[level.id] || '',
        }
      }

      return {
        id: level.id,
        title: level.title,
        state,
        stars,
        bestScoreText: fmtScore(bestScore),
        nextId: nextMap[level.id] || '',
        isNext: false,
      }
    })

    // 推荐关卡：带「出发」标记
    if (nextLevel) {
      levels.forEach((lv) => {
        if (lv.id === nextLevel.id) lv.isNext = true
      })
    }

    const total = levels.length
    const doneCount = levels.filter((l) => l.state === 'done').length
    const startedCount = levels.filter((l) => l.state !== 'todo').length
    const state =
      total > 0 && doneCount >= total ? 'done' : startedCount > 0 ? 'doing' : 'todo'
    const color = this.unitColor || '#58CC02'

    // 把关卡排成一条路线：序号 / 状态文案 / 按钮文案 / 各处上色交给 level-trail
    const steps = levelTrail.buildTrail(levels, color)

    const unit = {
      id: unitRaw.id,
      title: unitRaw.title || this.unitTitle || '',
      color,
      state,
      levelCount: total,
      doneCount,
      stars: starsSum,
      maxStars: total * 3,
      percent: total ? Math.round((doneCount / total) * 100) : 0,
      levels: steps,
    }

    // 本章拼图：按章节 id 从 /puzzles 里挑出来，算好进度文案
    const puzzleList = (this.puzzles && this.puzzles.puzzles) || []
    const ownPuzzle =
      puzzleList.find((p) => Number(p.unit_id) === Number(unitRaw.id)) || null
    let puzzle = null
    if (ownPuzzle) {
      const pieceTotal = Number(ownPuzzle.piece_count || 0)
      const collected = Number(ownPuzzle.collected_count || 0)
      const remain = Math.max(pieceTotal - collected, 0)
      let footText = '完成本章关卡即可收集碎片'
      if (Number(ownPuzzle.levels_per_piece || 1) > 1) {
        footText = '本章共 ' + Number(ownPuzzle.level_count || 0) + ' 关 · 完成多关攒 1 块碎片'
      }
      if (ownPuzzle.complete) {
        footText = '拼图已完成，奖励已领取'
      } else if (ownPuzzle.ready) {
        footText = '碎片已集齐（' + collected + '/' + pieceTotal + '），去拼图页亲手拼好领奖'
      } else if (collected > 0) {
        footText = '已收集 ' + collected + '/' + pieceTotal + ' 块 · 还差 ' + remain + ' 块'
      }
      puzzle = Object.assign({}, ownPuzzle, { remain: remain, footText: footText })
    }

    this.setData({
      loading: false,
      error: '',
      errorHint: '',
      unit,
      puzzle,
      nextLevel,
      isEmpty: total === 0,
    })
  },

  handleError(err) {
    const message = (err && err.message) || '加载失败'
    request({ url: '/health', auth: false })
      .then(() => {
        this.setData({
          loading: false,
          error: message,
          errorHint: '后端能连上，可能是登录态或数据问题，下拉刷新重试',
        })
      })
      .catch(() => {
        this.setData({
          loading: false,
          error: '连不上后端服务',
          errorHint:
            '请确认已启动后端：python -m uvicorn app.main:app --port 8001，并勾选「不校验合法域名」',
        })
      })
  },

  goLevel(id, title, nextId) {
    const url =
      '/pages/level/level?id=' +
      id +
      '&next=' +
      (nextId || '') +
      '&title=' +
      encodeURIComponent(title || '')
    wx.navigateTo({
      url,
      fail() {
        wx.redirectTo({ url })
      },
    })
  },

  onLevelTap(e) {
    const { id, title, next } = e.currentTarget.dataset
    this.goLevel(id, title, next)
  },

  onContinue() {
    const next = this.data.nextLevel
    if (!next) return
    this.goLevel(next.id, next.title, next.nextId)
  },

  onGoPuzzle() {
    wx.navigateTo({
      url: '/pages/puzzle/puzzle?unit_id=' + this.unitId,
      fail() {
        wx.redirectTo({ url: '/pages/puzzle/puzzle?unit_id=' + this.unitId })
      },
    })
  },
})
