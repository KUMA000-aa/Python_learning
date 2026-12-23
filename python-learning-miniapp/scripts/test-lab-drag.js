const path = require('path')
const ROOT = path.join(__dirname, '..')
const storage = {}
let dragCalls = []
let chosen = null
let lastQuery = null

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
    select(selector) { lastQuery = selector; return this },
    boundingClientRect() { return this },
    exec(cb) {
      cb([
        { left: 50, top: 500, width: 290, height: 60 },
        { left: 20, top: 700, width: 350, height: 50 },
      ])
    },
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
    Object.keys(patch).forEach((k) => {
      if (k.indexOf('.') >= 0) {
        const parts = k.split('.')
        let target = this.data
        parts.slice(0, -1).forEach((p) => { target = target[p] })
        target[parts[parts.length - 1]] = patch[k]
      } else {
        this.data[k] = patch[k]
      }
    })
    if (cb) cb()
  }
  page.data.isChoice = true
  page.data.isMulti = false
  page.data.currentOptions = [{ letter: 'A', text: '0' }]
  page.data.answered = false
  page.data.submitting = false
  page.data.questions = [{ id: 1, question_type: 'single_choice', options: '["0"]' }]
  page.data.index = 0
  page._winW = 390
  page._winH = 844
  page.chooseOption = (letter, text) => { chosen = { letter, text } }
  return page
}

let failed = 0
function assert(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg)
  if (!cond) failed += 1
}

const page = loadPage()
page.onDragStart({
  currentTarget: { dataset: { letter: 'A' } },
  touches: [{ clientX: 100, clientY: 720 }],
})
assert(page.data.drag.active === true, 'touchstart activates ghost')
assert(page.data.drag.text === '0', 'ghost carries option text')
assert(page._slotRect && page._slotRect.top === 500, 'slot rect measured')
assert(page.data.drag.x >= 8 && page.data.drag.y >= 8, 'ghost clamped in viewport')

page.onDragMove({ touches: [{ clientX: 150, clientY: 540 }] })
assert(page.data.drag.over === true, 'move over slot marks hover')
page.onDragEnd({ changedTouches: [{ clientX: 150, clientY: 540 }] })
assert(chosen && chosen.letter === 'A', 'drop in slot chooses option')
assert(page.data.drag.active === false, 'drop clears ghost')

const page2 = loadPage()
chosen = null
page2.onDragStart({
  currentTarget: { dataset: { letter: 'A' } },
  touches: [{ clientX: 100, clientY: 720 }],
})
page2.onDragEnd({ changedTouches: [{ clientX: 102, clientY: 721 }] })
assert(chosen === null, 'tap falls through to original onSelect')
assert(page2.data.drag.active === false, 'tap clears ghost')

const page3 = loadPage()
chosen = null
page3.onDragStart({
  currentTarget: { dataset: { letter: 'A' } },
  touches: [{ clientX: 380, clientY: 820 }],
})
assert(page3.data.drag.x <= 390 - 270 - 8, 'right/bottom clamped')
page3.onDragEnd({ changedTouches: [{ clientX: 20, clientY: 20 }] })
assert(chosen === null, 'drop outside slot does not answer')

console.log('FAILED=' + failed)
process.exit(failed ? 1 : 0)
