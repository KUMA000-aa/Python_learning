const { request } = require('../../utils/request')
const { ensureLogin } = require('../../utils/auth')
const summaryStore = require('../../utils/summary')
const audio = require('../../utils/audio')
const comboText = require('../../utils/combo-copy')
const skin = require('../../utils/skin')
const codeView = require('../../utils/code-view')
const storyView = require('../../utils/story-view')
const labTutorials = require('../../utils/lab-tutorials')

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

// 小P动画课堂：每步留 2.6 秒，自动播放也按这个节奏，方便看清代码和气泡
const STORY_STEP_MS = 2600

// 后端 question_type 与展示名的映射，历史值 choice 也兼容掉
const TYPE_TEXT = {
  single_choice: '单选题',
  choice: '单选题',
  multi_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  code_fill: '代码补全',
}

// 这些题型走选项点击，其余走输入框
const CHOICE_TYPES = ['single_choice', 'choice', 'multi_choice', 'true_false']

function emptyDrag() {
  return {
    active: false,
    letter: '',
    text: '',
    x: 0,
    y: 0,
    offX: 0,
    offY: 0,
    over: false,
  }
}

// 动画课堂里只需要当前这一行的纯文本，不重新分词
function lineTextAt(codeLines, lineNumber) {
  const hit = (codeLines || []).find((item) => item.no === lineNumber)
  if (!hit) return ''
  return (hit.tokens || []).map((tok) => tok.text).join('')
}

Page({
  data: {
    // ===== 皮肤 =====
    skinStyle: '',
    skinClass: '',
    loading: true,
    error: '',
    levelId: null,
    levelTitle: '',
    nextId: '',
    questions: [],
    total: 0,
    index: 0,
    percent: 0,
    stem: '',
    questionType: '单选题',
    // 题型分支：选择/判断、填空、代码补全
    isChoice: true,
    isFill: false,
    isCode: false,
    currentOptions: [],
    // 填空题输入值
    fillValue: '',
    // 代码补全：按空位顺序的输入值，以及切分后的文本/空位片段
    blankValues: [],
    codeParts: [],
    // 填空/代码补全是否已填满，可提交
    canSubmit: false,
    selectedLetter: '',
    selectedText: '', // 选择题拖入答案槽后展示的选项文本
    isMulti: false,
    // ===== 代码实验室 =====
    isLab: false,
    // 实验室题目把选项/填空输入悬浮到底部，避免滚动后看不到动画
    labDock: false,
    codeLines: [],
    labError: '',
    labTotal: 0,
    labIndex: 0,
    labLine: 0,
    labFrame: null,
    labPlaying: false,
    // 运行输出默认折叠，避免计算题一开始就把答案露出来
    labOutputOpen: false,
    // 仅展示源码、不参与解释器执行（例如 pandas 代码）
    labReadonly: false,
    // 小P动画课堂：游戏化的全屏演出层
    labStory: false,
    labStoryEnd: false,
    labStoryPercent: 0,
    labMood: 'step',
    labSceneTitle: '',
    labFocus: null,
    labAnim: 0,
    labLineText: '',
    labTips: [],
    // 拖拽幽灵：只在触摸期间有值，避免每帧 setData 整个列表
    drag: emptyDrag(),
    answered: false,
    isCorrect: false,
    correctAnswer: '', // 展示用正确答案文本
    correctLetter: '', // 选项高亮用字母（仅选择/判断题）
    explanation: '',
    isLast: false,
    submitting: false,
    // 逐题回顾：{ index, isCorrect, correctAnswer }，结算后带去结果页
    review: [],
    // ===== 连击 =====
    combo: 0, // 当前连续答对数，答错清零
    bestCombo: 0, // 本次答到过的最高连击，结算时带给结果页
    comboShow: false, // 居中爆发提示是否显示
    comboPop: 'a', // pop-a / pop-b 交替，用来强制重播动画
    comboTag: '',
    comboTip: '',
    comboEmoji: '🔥',
    comboTier: 1,
    comboMilestone: false, // 是否踩中里程碑（3/5/8/10…），用来加一层金光
    comboToNext: 0, // 距下一档还差几连
    comboNextName: '',
    brokenCombo: 0, // 刚被中断的连击数，用于"连击中断"提示
    breakText: '', // 断连专属安慰文案
    // ===== 复活卡 =====
    reviveCount: 0, // 手里还有几张（进页面拉一次库存）
    showRevive: false, // 本题答错后是否给「用一张重答」
    reviving: false,
    // ===== 音效 =====
    soundOn: true,
  },

  onLoad(options) {
    // 皮肤：先把缓存的色板套上，页面底色/主色立刻到位
    this.setData(skin.apply(skin.getSkin()))
    try {
      const info = wx.getSystemInfoSync()
      this._winW = info.windowWidth || 375
      this._winH = info.windowHeight || 667
    } catch (err) {
      this._winW = 375
      this._winH = 667
    }

    const levelId = Number(options.id)
    const levelTitle = options.title ? decodeURIComponent(options.title) : ''
    const nextId = options.next || ''

    this.setData({ levelId, levelTitle, nextId, soundOn: audio.isEnabled() })
    // 预热常用音效，避免第一题答对时才有 100ms 级的延迟
    audio.warmup()

    if (levelTitle) {
      wx.setNavigationBarTitle({ title: levelTitle })
    }

    if (!levelId) {
      this.setData({ loading: false, error: '缺少关卡 ID' })
      return
    }
    this.loadQuestions(levelId)
    this.loadRevive()
  },

  // 拉一次复活卡库存：失败就当作 0 张，不能因为商店接口挂了影响答题
  loadRevive() {
    request({ url: '/shop' })
      .then((state) => {
        this.setData({
          reviveCount: Number(((state && state.inventory) || {}).revive || 0),
        })
      })
      .catch(() => {})
  },

  loadQuestions(levelId) {
    this.setData({ loading: true, error: '' })

    ensureLogin()
      .then(() => request({ url: '/levels/' + levelId + '/questions' }))
      .then((questions) => {
        if (!questions || !questions.length) {
          throw new Error('本关还没有题目')
        }
        this.setData({
          loading: false,
          questions,
          total: questions.length,
          review: [],
          // 重练时连击从头算
          combo: 0,
          bestCombo: 0,
          comboShow: false,
          brokenCombo: 0,
          breakText: '',
        })
        this.buildView(0)
      })
      .catch((err) => {
        this.setData({ loading: false, error: err.message || '加载失败' })
      })
  },

  // 把当前题渲染成视图数据
  buildView(index) {
    const questions = this.data.questions
    const question = questions[index]
    if (!question) {
      return
    }

    const type = String(question.question_type || 'single_choice').toLowerCase()
    const isChoice = CHOICE_TYPES.indexOf(type) >= 0
    const isFill = type === 'fill_blank'
    const isCode = type === 'code_fill'
    const isMulti = type === 'multi_choice'

    const options = (question.options || []).map((text, i) => ({
      letter: LETTERS[i],
      text,
    }))

    // 代码可视化：只有带 code 的题才进入实验室模式。
    // 解释器在本地跑，只生成展示帧；正确答案仍由后端判定。
    this.stopLabPlay()
    this._labFrames = []
    this._labCodeLines = []
    this._slotRect = null
    this._dragMoved = false
    this._suppressTapUntil = 0
    const rawCode = question.code ? String(question.code) : ''
    // 以 # @visual-readonly 开头的代码只展示、不执行，给 pandas 等依赖外部环境的示例用
    const readonlyMatch = rawCode.match(/^\s*#\s*@visual-readonly\b[^\n]*(?:\n|$)/)
    const visualCode = readonlyMatch ? rawCode.slice(readonlyMatch[0].length) : rawCode
    const isLab = !!(visualCode && visualCode.trim())
    const labDock = isLab && (isFill || (isChoice && !isMulti))
    let codeLines = []
    let labError = ''
    let labTotal = 0
    let labFrame = null
    let labReadonly = false
    if (isLab && readonlyMatch) {
      labReadonly = true
      codeLines = codeView.buildCodeLines(visualCode, {})
      this._labCodeLines = codeLines
    } else if (isLab) {
      const view = codeView.buildTraceView(visualCode)
      codeLines = view.codeLines
      this._labCodeLines = codeLines
      this._labFrames = view.frames || []
      labTotal = this._labFrames.length
      if (!view.ok) {
        labError = view.error || '这段代码暂时无法运行'
      } else if (!labTotal) {
        labError = '这段代码没有可展示的执行步骤'
      } else {
        labFrame = this._labFrames[0]
      }
    }

    // 代码补全：题干用连续 3 个及以上下划线表示一个空位，切成「文本 / 空位」交替的片段
    let codeParts = []
    let blankValues = []
    if (isCode) {
      const segments = String(question.stem || '').split(/_{3,}/)
      segments.forEach((segment, i) => {
        codeParts.push({ type: 'text', text: segment, key: 't' + i })
        if (i < segments.length - 1) {
          codeParts.push({ type: 'blank', index: i, key: 'b' + i })
          blankValues.push('')
        }
      })
    }

    const story = labFrame ? storyView.storyMeta(labFrame) : null
    this.startedAt = Date.now()
    // 换题时收起上一题的连击爆发，避免停在新题画面上
    this.clearComboHide()
    this.setData({
      index,
      stem: question.stem,
      questionType: TYPE_TEXT[type] || '题目',
      isChoice,
      isFill,
      isCode,
      isMulti,
      currentOptions: options,
      codeParts,
      blankValues,
      fillValue: '',
      canSubmit: false,
      isLast: index === questions.length - 1,
      selectedLetter: '',
      selectedText: '',
      answered: false,
      isCorrect: false,
      correctAnswer: '',
      correctLetter: '',
      explanation: '',
      comboShow: false,
      brokenCombo: 0,
      breakText: '',
      showRevive: false,
      // 实验室视图
      isLab,
      labDock,
      codeLines,
      labError,
      labTotal,
      labIndex: 0,
      labLine: labFrame ? labFrame.line : 0,
      labFrame,
      labPlaying: false,
      labOutputOpen: false,
      labReadonly,
      labStory: false,
      labStoryEnd: false,
      labStoryPercent: labTotal ? Math.round(100 / labTotal) : 0,
      labMood: story ? story.mood : 'step',
      labSceneTitle: story ? story.sceneTitle : '',
      labFocus: story ? story.focus : null,
      labAnim: 0,
      labLineText: labFrame ? lineTextAt(codeLines, labFrame.line) : '',
      labTips: labTutorials.tipsFor(this.data.levelTitle),
      drag: emptyDrag(),
    })
    this.refreshPercent()
  },

  // ===== 代码实验室：逐帧播放 =====
  stopLabPlay() {
    if (this.labTimer) {
      clearInterval(this.labTimer)
      this.labTimer = null
    }
  },

  // 每一帧都换一次 labAnim 的奇偶，强制重播 CSS 入场动画
  storyPatchFor(frame, index) {
    const meta = storyView.storyMeta(frame)
    const total = (this._labFrames || []).length
    return {
      labMood: meta.mood,
      labSceneTitle: meta.sceneTitle,
      labFocus: meta.focus,
      labStoryPercent: total ? Math.round(((index + 1) / total) * 100) : 0,
      labStoryEnd: total ? index >= total - 1 : false,
      labAnim: (this.data.labAnim || 0) ? 0 : 1,
      labLineText: lineTextAt(this._labCodeLines || [], frame.line),
    }
  },

  setLabFrame(index) {
    const frames = this._labFrames || []
    if (!frames.length) return
    const next = Math.max(0, Math.min(frames.length - 1, Number(index) || 0))
    const frame = frames[next]
    this.setData(
      Object.assign(
        {
          labIndex: next,
          labLine: frame.line,
          labFrame: frame,
        },
        this.storyPatchFor(frame, next)
      )
    )
    if (next >= frames.length - 1 && this.data.labPlaying) {
      this.stopLabPlay()
      this.setData({ labPlaying: false })
    }
  },

  onLabPrev() {
    this.stopLabPlay()
    this.setData({ labPlaying: false })
    this.setLabFrame(this.data.labIndex - 1)
  },

  onLabNext() {
    this.stopLabPlay()
    this.setData({ labPlaying: false })
    this.setLabFrame(this.data.labIndex + 1)
  },

  onLabReset() {
    this.stopLabPlay()
    this.setData({ labPlaying: false })
    this.setLabFrame(0)
  },

  // 折叠输出：计算题先隐藏打印结果，需要时再点开
  onLabToggleOutput() {
    this.setData({ labOutputOpen: !this.data.labOutputOpen })
  },

  // 动画课堂的播放节奏更慢，给舞台和讲解留时间
  startLabPlay(delay) {
    const frames = this._labFrames || []
    if (!frames.length) return
    this.stopLabPlay()
    if (this.data.labIndex >= frames.length - 1) {
      this.setLabFrame(0)
    }
    this.setData({ labPlaying: true })
    this.labTimer = setInterval(() => {
      const next = this.data.labIndex + 1
      if (next >= frames.length) {
        this.stopLabPlay()
        this.setData({ labPlaying: false })
        return
      }
      this.setLabFrame(next)
    }, delay || 900)
  },

  onLabPlay() {
    if (this.data.labPlaying) {
      this.stopLabPlay()
      this.setData({ labPlaying: false })
      return
    }
    this.startLabPlay(this.data.labStory ? STORY_STEP_MS : 900)
  },

  // 打开全屏小P动画课堂，从第一步开始自动演出
  onLabStoryOpen() {
    const frames = this._labFrames || []
    if (!frames.length) return
    this.stopLabPlay()
    this.setData({ labStory: true, labStoryEnd: false, drag: emptyDrag() })
    this.setLabFrame(0)
    this.startLabPlay(STORY_STEP_MS)
  },

  onLabStoryClose() {
    this.stopLabPlay()
    this.setData({ labStory: false, labPlaying: false })
  },

  onLabStoryReplay() {
    this.stopLabPlay()
    this.setLabFrame(0)
    this.startLabPlay(STORY_STEP_MS)
  },

  // 进度条按「已作答题目数」增长：答完当前题后前进一格
  refreshPercent() {
    const { index, answered, total } = this.data
    const done = index + (answered ? 1 : 0)
    this.setData({ percent: total ? Math.round((done / total) * 100) : 0 })
  },

  // ===== 连击 =====
  // 答对：连击 +1，返回需要合并进 setData 的字段
  bumpCombo() {
    const combo = this.data.combo + 1
    const copy = comboText.comboCopy(combo)
    const patch = {
      combo,
      bestCombo: Math.max(combo, this.data.bestCombo),
      brokenCombo: 0,
      breakText: '',
      // 文案在答对时就先算好，底部反馈条与爆发浮层共用同一句，避免两处不一致
      comboTag: copy.tag,
      comboTier: copy.tier,
      comboEmoji: copy.emoji,
      comboMilestone: copy.isMilestone,
      comboToNext: copy.toNext,
      comboNextName: copy.nextName,
    }

    // 首答（combo=1）不弹，避免每题都闪一下；2 连起才有意义
    if (combo >= 2) {
      patch.comboShow = true
      patch.comboTip = copy.tip
      // 同一元素上重复设置相同动画不会重播，所以用两个同名关键帧交替触发
      patch.comboPop = this.data.comboPop === 'a' ? 'b' : 'a'
      this.scheduleComboHide()
    }
    return patch
  },

  // 答错：连击清零，并记下断掉的连击数用于提示
  breakCombo() {
    const broken = this.data.combo
    this.clearComboHide()
    return {
      combo: 0,
      comboShow: false,
      brokenCombo: broken >= 2 ? broken : 0,
      breakText: comboText.breakCopy(broken),
      comboTag: '',
      comboTip: '',
      comboMilestone: false,
    }
  },

  scheduleComboHide() {
    this.clearComboHide()
    this.comboTimer = setTimeout(() => {
      this.comboTimer = null
      this.setData({ comboShow: false })
    }, 1300)
  },

  clearComboHide() {
    if (this.comboTimer) {
      clearTimeout(this.comboTimer)
      this.comboTimer = null
    }
  },

  // 震动：部分机型/基础库不支持，失败即忽略
  buzz(type) {
    try {
      wx.vibrateShort({ type })
    } catch (err) {
      // 忽略
    }
  },

  // 音效开关：关掉后立刻静音，打开时放一声作为试听
  onToggleSound() {
    const on = audio.toggle()
    this.setData({ soundOn: on })
    if (on) {
      audio.playCorrect(1)
    }
    this.buzz('light')
  },

  // ===== 选择题 / 判断题：点击与拖拽共用同一个提交入口 =====
  onSelect(e) {
    if (this.data.answered || this.data.submitting) return
    // 拖拽结束后的合成 tap 不应再提交一次
    if (Date.now() < (this._suppressTapUntil || 0)) return
    const letter = e.currentTarget.dataset.letter
    this.chooseOption(letter)
  },

  chooseOption(letter, text) {
    if (this.data.answered || this.data.submitting) return
    const question = this.data.questions[this.data.index]
    if (!question) return

    const option = (this.data.currentOptions || []).find((item) => item.letter === letter)
    const selectedText = text == null ? (option ? option.text : '') : text
    const duration = Date.now() - (this.startedAt || Date.now())

    this.setData({
      selectedLetter: letter,
      selectedText,
      submitting: true,
      drag: emptyDrag(),
    })

    this.postAnswer({
      question_id: question.id,
      user_answer: letter,
      duration_ms: duration,
    })
  },

  // ===== 拖拽答题 =====
  // 用 fixed 幽灵 + 触摸坐标命中答案槽；小程序原生 input 会盖住 view，
  // 所以实验室题不渲染 input，拖拽区只有 text / view。
  clampGhost(x, y) {
    const width = this._winW || 375
    const height = this._winH || 667
    const ghostW = Math.min(270, width * 0.8)
    const ghostH = 72
    return {
      x: Math.max(8, Math.min(x, width - ghostW - 8)),
      y: Math.max(8, Math.min(y, height - ghostH - 8)),
    }
  },

  onDragStart(e) {
    if (!this.data.isChoice || this.data.isMulti) return
    if (this.data.answered || this.data.submitting) return
    if (!e.touches || !e.touches.length) return

    const letter = e.currentTarget.dataset.letter
    const option = (this.data.currentOptions || []).find((item) => item.letter === letter)
    if (!option) return

    const touch = e.touches[0]
    this._dragStartX = touch.clientX
    this._dragStartY = touch.clientY
    this._dragMoved = false
    this._slotRect = null
    const point = this.clampGhost(touch.clientX, touch.clientY)

    // 先让幽灵出现，再异步量尺寸；这样按住即拖也不会丢手势
    this.setData({
      drag: {
        active: true,
        letter,
        text: option.text,
        x: point.x,
        y: point.y,
        offX: 0,
        offY: 0,
        over: false,
      },
    })

    const query = wx.createSelectorQuery()
    query.select('#lab-slot').boundingClientRect()
    query.select('#lab-opt-' + letter).boundingClientRect()
    query.exec((res) => {
      if (!this.data.drag.active) return
      const slot = res && res[0]
      const card = res && res[1]
      if (slot) this._slotRect = slot
      const offX = card ? this._dragStartX - card.left : 0
      const offY = card ? this._dragStartY - card.top : 0
      const next = this.clampGhost(this._dragStartX - offX, this._dragStartY - offY)
      const drag = Object.assign({}, this.data.drag, {
        x: next.x,
        y: next.y,
        offX,
        offY,
      })
      this.setData({ drag })
    })
  },

  onDragMove(e) {
    const drag = this.data.drag
    if (!drag.active || !e.touches || !e.touches.length) return
    if (e.touches.length > 1) return

    const touch = e.touches[0]
    const dx = touch.clientX - (this._dragStartX || touch.clientX)
    const dy = touch.clientY - (this._dragStartY || touch.clientY)
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) this._dragMoved = true

    const now = Date.now()
    if (now - (this._lastDragAt || 0) < 30) return
    this._lastDragAt = now

    const over = this.hitSlot(touch.clientX, touch.clientY)
    const point = this.clampGhost(touch.clientX - (drag.offX || 0), touch.clientY - (drag.offY || 0))
    const patch = Object.assign({}, drag, {
      x: point.x,
      y: point.y,
      over,
    })
    this.setData({ drag: patch })
  },

  onDragEnd(e) {
    const drag = this.data.drag
    if (!drag.active) return

    const touch =
      (e.changedTouches && e.changedTouches[0]) ||
      (e.touches && e.touches[0]) ||
      null
    const moved = this._dragMoved
    const over = touch ? this.hitSlot(touch.clientX, touch.clientY) : drag.over

    this.setData({ drag: emptyDrag() })

    if (!moved) {
      // 纯点击：不拦截，让后面的 bindtap 走原来的点击答题
      return
    }

    this._suppressTapUntil = Date.now() + 400
    if (over) {
      this.chooseOption(drag.letter, drag.text)
    }
  },

  hitSlot(x, y) {
    const rect = this._slotRect
    if (!rect) return false
    const pad = 16
    return (
      x >= rect.left - pad &&
      x <= rect.left + rect.width + pad &&
      y >= rect.top - pad &&
      y <= rect.top + rect.height + pad
    )
  },

  // ===== 填空题输入 =====
  onFillInput(e) {
    const value = e.detail.value || ''
    this.setData({ fillValue: value, canSubmit: !!value.trim() })
  },

  // ===== 代码补全输入 =====
  onBlankInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const blankValues = this.data.blankValues.slice()
    blankValues[index] = e.detail.value || ''
    const canSubmit = blankValues.every((v) => !!String(v).trim())
    this.setData({ blankValues, canSubmit })
  },

  // 填空 / 代码补全提交
  onSubmitFill() {
    if (this.data.answered || this.data.submitting || !this.data.canSubmit) {
      return
    }

    const question = this.data.questions[this.data.index]
    const duration = Date.now() - (this.startedAt || Date.now())
    const data = { question_id: question.id, duration_ms: duration }

    if (this.data.isCode) {
      data.user_answers = this.data.blankValues.map((v) => String(v).trim())
    } else {
      data.user_answer = String(this.data.fillValue).trim()
    }

    this.setData({ submitting: true })
    this.postAnswer(data)
  },

  // 统一提交作答
  postAnswer(data) {
    request({ url: '/answers', method: 'POST', data })
      .then((res) => this.handleAnswerResult(res))
      .catch((err) => {
        this.setData({ submitting: false, selectedLetter: '', selectedText: '' })
        wx.showToast({ title: (err && err.message) || '提交失败', icon: 'none' })
      })
  },

  // 判分回包：更新反馈态、连击、音效
  handleAnswerResult(res) {
    const correct = !!res.is_correct
    const question = this.data.questions[this.data.index]
    const correctAnswerText = this.formatCorrectAnswer(res, question)
    const correctLetter = this.data.isChoice
      ? String(res.correct_answer || '').toUpperCase()
      : ''

    const review = this.data.review.concat([
      {
        index: this.data.index,
        isCorrect: correct,
        correctAnswer: correctAnswerText,
      },
    ])

    const patch = {
      submitting: false,
      answered: true,
      isCorrect: correct,
      correctAnswer: correctAnswerText,
      correctLetter,
      explanation: res.explanation || '',
      review,
    }

    // 连击与音效：先算出新状态，再一次性 setData
    if (!correct) {
      // 复活卡重答成功要把连击接回去，所以先记住断连前的数字
      this.comboBeforeBreak = this.data.combo
    }
    const comboPatch = correct ? this.bumpCombo() : this.breakCombo()
    Object.assign(patch, comboPatch)

    // 答错 + 手里有卡 + 本题还没复活过 → 给一次重答机会
    patch.showRevive =
      !correct && this.data.reviveCount > 0 && this.reviveUsedIndex !== this.data.index

    this.setData(patch)
    this.refreshPercent()

    // 答完后自动停在最后一帧：让输出、循环结束状态和变量终值同时出现，
    // 解析里说的“最后为什么是这个结果”就有画面可对。
    if (this.data.isLab && this._labFrames && this._labFrames.length) {
      this.stopLabPlay()
      this.setData({ labPlaying: false })
      this.setLabFrame(this._labFrames.length - 1)
    }

    if (correct) {
      // 音高随连击上行，听感上"越答越往上走"
      audio.playCorrect(patch.combo)
      // 每 5 连击来一段铃声，给个阶段性反馈
      if (patch.combo % 5 === 0) {
        audio.playMilestone()
        this.buzz('light')
      }
    } else {
      audio.playWrong()
      this.buzz('heavy')
    }
  },

  // ===== 复活卡：用一张，把这一题重新答一次 =====
  onUseRevive() {
    if (
      this.data.reviving ||
      !this.data.showRevive ||
      this.reviveUsedIndex === this.data.index
    ) {
      return
    }
    this.setData({ reviving: true })

    request({ url: '/shop/use', method: 'POST', data: { item_id: 'item:revive' } })
      .then((res) => {
        // 本题用过一次就不再给机会
        this.reviveUsedIndex = this.data.index
        // 撤掉这一题的作答痕迹：结算按每题最新一次记录算，重答正确会覆盖掉错的
        const review = this.data.review.filter((item) => item.index !== this.data.index)

        this.setData({
          reviving: false,
          showRevive: false,
          reviveCount: Number((((res && res.inventory) || {}).revive) || 0),
          answered: false,
          isCorrect: false,
          selectedLetter: '',
          selectedText: '',
          correctLetter: '',
          correctAnswer: '',
          explanation: '',
          submitting: false,
          fillValue: '',
          blankValues: this.data.blankValues.map(() => ''),
          canSubmit: false,
          review,
          // 连击接回来，这张卡才有「把人救回来」的感觉
          combo: this.comboBeforeBreak || 0,
          comboShow: false,
          brokenCombo: 0,
          breakText: '',
          drag: emptyDrag(),
          labPlaying: false,
          labStory: false,
          labStoryEnd: false,
        })
        if (this.data.isLab && this._labFrames && this._labFrames.length) {
          this.setLabFrame(0)
        }
        this.refreshPercent()
        wx.showToast({ title: '复活成功，再答一次', icon: 'none' })
      })
      .catch((err) => {
        this.setData({ reviving: false })
        wx.showToast({ title: (err && err.message) || '复活卡不足', icon: 'none' })
      })
  },

  // 按题型把正确答案格式化成适合展示的文本
  formatCorrectAnswer(res, question) {
    const type = String((question && question.question_type) || 'single_choice').toLowerCase()
    const raw = res.correct_answer || ''

    if (type === 'code_fill') {
      if (Array.isArray(res.correct_answers) && res.correct_answers.length) {
        return res.correct_answers.join(' ｜ ')
      }
      return raw
    }
    if (type === 'true_false') {
      return String(raw).toUpperCase() === 'A' ? '正确' : '错误'
    }
    if (type === 'fill_blank') {
      return raw
    }

    // 单选/多选：字母 + 选项文本
    const options = (question && question.options) || []
    const letter = String(raw).toUpperCase()
    const idx = LETTERS.indexOf(letter)
    if (idx >= 0 && options[idx]) {
      return letter + '. ' + options[idx]
    }
    return raw
  },

  onNext() {
    if (!this.data.answered || this.data.submitting) {
      return
    }
    this.stopLabPlay()
    if (this.data.index + 1 < this.data.total) {
      this.buildView(this.data.index + 1)
      return
    }
    this.completeLevel()
  },

  // 全部答完：调结算接口，再跳结果页
  completeLevel() {
    if (this.data.submitting) {
      return
    }
    this.stopLabPlay()
    this.setData({ submitting: true })
    wx.showLoading({ title: '结算中', mask: true })

    request({
      url: '/progress/levels/' + this.data.levelId + '/complete',
      method: 'POST',
    })
      .then((summary) => {
        wx.hideLoading()
        // 结果数据走内存缓存，避免把整段 JSON 塞进 URL（有长度限制且易出转义问题）
        summaryStore.set({
          summary,
          title: this.data.levelTitle,
          nextId: this.data.nextId,
          review: this.data.review,
          maxCombo: this.data.bestCombo,
        })
        wx.redirectTo({
          url: '/pages/result/result?levelId=' + (summary.level_id || this.data.levelId),
        })
      })
      .catch((err) => {
        wx.hideLoading()
        this.setData({ submitting: false })
        wx.showToast({ title: (err && err.message) || '结算失败', icon: 'none' })
      })
  },

  goBack() {
    wx.navigateBack({
      fail() {
        wx.reLaunch({ url: '/pages/index/index' })
      },
    })
  },

  // 中途退出会丢作答进度，给个二次确认
  onExit() {
    const started = this.data.index > 0 || this.data.answered
    if (!started) {
      this.goBack()
      return
    }
    wx.showModal({
      title: '退出本关？',
      content: '当前作答不会保存，下次要重新开始',
      confirmText: '退出',
      cancelText: '继续答题',
      confirmColor: '#FF4B4B',
      success: (res) => {
        if (res.confirm) {
          this.goBack()
        }
      },
    })
  },

  onRetry() {
    this.stopLabPlay()
    this.loadQuestions(this.data.levelId)
  },

  // 切后台或离开页面时把声音收干净，避免"退出后还有声音在飘"
  onHide() {
    audio.stopAll()
    this.clearComboHide()
    this.stopLabPlay()
    if (this.data.labPlaying) {
      this.setData({ labPlaying: false })
    }
  },

  onUnload() {
    audio.stopAll()
    this.clearComboHide()
    this.stopLabPlay()
  },
})
