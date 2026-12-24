const path = require('path')
const fs = require('fs')
const ROOT = path.join(__dirname, '..')
const storage = {}

global.wx = {
  getStorageSync: (k) => storage[k],
  setStorageSync: (k, v) => { storage[k] = v },
  removeStorageSync: (k) => { delete storage[k] },
  showToast: () => {},
  vibrateShort: () => {},
  setNavigationBarTitle: () => {},
  setNavigationBarColor: () => {},
  setBackgroundColor: () => {},
  redirectTo: () => {},
  reLaunch: () => {},
  navigateTo: () => {},
  getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844 }),
  createSelectorQuery: () => ({
    select() { return this },
    boundingClientRect() { return this },
    exec(cb) { cb([]) },
  }),
  login: (o) => o.success && o.success({ code: 'mock' }),
  request: (o) => o.success && o.success({ statusCode: 200, data: {} }),
  createInnerAudioContext: () => ({
    play: () => {}, stop: () => {}, destroy: () => {},
    onEnded: () => {}, onError: () => {},
  }),
}

let captured = null
global.Page = (opts) => { captured = opts }
global.getApp = () => ({ globalData: {} })
global.getCurrentPages = () => []

function loadPage() {
  delete require.cache[require.resolve(path.join(ROOT, 'pages/level/level.js'))]
  captured = null
  require(path.join(ROOT, 'pages/level/level.js'))
  const page = captured
  page.data = JSON.parse(JSON.stringify(page.data || {}))
  page.setData = function (patch, cb) {
    Object.keys(patch).forEach((k) => { this.data[k] = patch[k] })
    if (cb) cb()
  }
  page.data.levelTitle = '变量和输出'
  page.data.questions = []
  return page
}

let failed = 0
function assert(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg)
  if (!cond) failed += 1
}

function check(type, code, expected, name) {
  const page = loadPage()
  page.data.questions = [{
    id: 1,
    question_type: type,
    stem: '这段代码会输出什么？',
    code,
    options: type === 'fill_blank' ? [] : ['1', '2'],
    correct_answer: type === 'fill_blank' ? '5' : 'A',
    explanation: '',
  }]
  page.buildView(0)
  assert(page.data.labDock === expected, name)
}

check('single_choice', 'x = 5\nprint(x)', true, 'code choice uses floating dock')
check('true_false', 'x = 5\nprint(x)', true, 'code true/false uses floating dock')
check('fill_blank', 'x = 5\nprint(x)', true, 'code fill uses floating dock')
check('multi_choice', 'x = 5\nprint(x)', false, 'code multi choice stays in flow')
check('code_fill', 'x = 5\nprint(x)', false, 'code_fill stays in flow')
check('single_choice', '', false, 'plain choice stays in flow')

const foldPage = loadPage()
foldPage.data.questions = [{
  id: 2,
  question_type: 'single_choice',
  stem: '输出是什么？',
  code: 'x = 5\nprint(x)',
  options: ['1', '2'],
  correct_answer: 'A',
  explanation: '',
}]
foldPage.buildView(0)
assert(foldPage.data.labOutputOpen === false, 'run output starts folded')
foldPage.onLabToggleOutput()
assert(foldPage.data.labOutputOpen === true, 'run output can be expanded')
foldPage.onLabToggleOutput()
assert(foldPage.data.labOutputOpen === false, 'run output can be folded again')

const readonlyPage = loadPage()
readonlyPage.data.questions = [{
  id: 3,
  question_type: 'single_choice',
  stem: '阅读代码',
  code: '# @visual-readonly\nimport pandas as pd\ndf = pd.DataFrame({"a": [1, 2]})\nprint(df.shape)',
  options: ['(2, 1)', '(1, 2)'],
  correct_answer: 'A',
  explanation: '',
}]
readonlyPage.buildView(0)
assert(readonlyPage.data.labReadonly === true, 'pandas demo enters read-only mode')
assert(readonlyPage.data.labFrame === null, 'read-only code renders no animation frames')
assert(readonlyPage.data.codeLines.length === 3, 'read-only code still renders source lines')

const wxml = fs.readFileSync(path.join(ROOT, 'pages/level/level.wxml'), 'utf8')
assert(wxml.includes('class="lab-dock"'), 'WXML renders the floating dock')
assert(wxml.includes('wx:if="{{isChoice && (!labDock || answered)}}"'), 'in-flow options are hidden only while the dock is active')
assert(wxml.includes('wx:if="{{isFill && (!labDock || answered)}}"'), 'in-flow fill input is hidden only while the dock is active')
assert(wxml.includes('(!labDock || answered)'), 'fixed footer is hidden until the lab answer is submitted')
assert((wxml.match(/id="lab-slot"/g) || []).length === 2, 'lab-slot exists in flow and dock variants')
assert(wxml.includes('bindtap="onLabToggleOutput"'), 'WXML has a tap target for folding output')
assert(wxml.includes('!labFrame.output || labOutputOpen'), 'WXML ties output visibility to labOutputOpen')
assert(wxml.includes('lab-readonly-note'), 'WXML renders the read-only explanation')

console.log('FAILED=' + failed)
process.exit(failed ? 1 : 0)
