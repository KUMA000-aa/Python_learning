// 小P动画课堂 + 新手村新教程的回归
const assert = require('assert')
const codeView = require('../utils/code-view')
const storyView = require('../utils/story-view')
const labTutorials = require('../utils/lab-tutorials')

// 新手村 14 关 28 题：先确认每道带代码的题都能由本地解释器跑出结果
const lessons = [
  ['a = 7\nb = 4\nprint(a > b)', 'True\n'],
  ['score = 58\npass_line = 60\nprint(score >= pass_line)', 'False\n'],
  ['name = "小P"\nprint("你好，" + name)', '你好，小P\n'],
  ['word = "python"\nprint(len(word))', '6\n'],
  ['fruits = ["苹果", "香蕉", "葡萄"]\nprint(fruits[1])', '香蕉\n'],
  ['nums = [10, 20, 30]\nprint(nums[0] + nums[2])', '40\n'],
  ['total = 0\nfor n in [2, 4, 6]:\n    total += n\nprint(total)', '12\n'],
  ['total = 0\nfor n in range(1, 5):\n    total += n\nprint(total)', '10\n'],
  ['age = 20\nhas_ticket = True\nprint(age >= 18 and has_ticket)', 'True\n'],
  ['is_weekend = False\nprint(not is_weekend)', 'True\n'],
  // 动画挑战单元：复合循环、嵌套和 break/continue
  ['nums = [4, 9, 2, 7]\ntotal = 0\nfor n in nums:\n    if n > 5:\n        total += n\nprint(total)', '16\n'],
  ['nums = [2, 5, 8, 1]\ntotal = 0\nfor n in nums:\n    if n >= 5:\n        total += n\nprint(total)', '13\n'],
  ['n = 1\ntotal = 0\nwhile n <= 4:\n    total += n\n    n += 1\nprint(total)', '10\n'],
  ['n = 5\ntotal = 0\nwhile n > 0:\n    total += n\n    n -= 1\nprint(total)', '15\n'],
  ['total = 0\nfor i in range(1, 3):\n    for j in range(1, 3):\n        total += i * j\nprint(total)', '9\n'],
  ['result = 0\nfor i in range(1, 3):\n    for j in range(1, 4):\n        result += i + j\nprint(result)', '21\n'],
  ['total = 0\nfor n in range(1, 7):\n    if n == 4:\n        break\n    if n == 2:\n        continue\n    total += n\nprint(total)', '4\n'],
  ['total = 0\nfor n in range(1, 6):\n    if n == 3:\n        continue\n    if n == 5:\n        break\n    total += n\nprint(total)', '7\n'],
]
lessons.forEach(([code, expected]) => {
  const view = codeView.buildTraceView(code)
  assert.strictEqual(view.ok, true, view.error)
  assert.strictEqual(view.finalOutput, expected)
  assert.ok(view.frames.length >= 2)
  const nested = view.frames.filter((frame) => frame.loop && frame.loop.depth > 1)
  if (code.includes('for i in range(1, 3)')) {
    assert.ok(nested.length > 0, 'nested loop frames should expose depth')
  }
})

// 每帧都必须能翻译成舞台场景 + 焦点
const basic = codeView.buildTraceView('x = 3\nx += 2\nprint(x)')
const printFrame = basic.frames[basic.frames.length - 1]
const printMeta = storyView.storyMeta(printFrame)
assert.strictEqual(printMeta.mood, 'print')
assert.strictEqual(printMeta.focus.kind, 'print')
assert.strictEqual(printMeta.focus.label, '屏幕')
assert.strictEqual(printMeta.focus.text, '5\n')

const changed = storyView.focusFor({
  index: 0,
  kind: 'assign',
  variables: [{ name: 'score', display: '72', color: 5, changed: true }],
})
assert.strictEqual(changed.kind, 'value')
assert.strictEqual(changed.label, 'score')
assert.strictEqual(changed.color, 5)

const loop = storyView.focusFor({
  index: 2,
  kind: 'for',
  variables: [],
  loop: { target: 'score' },
})
assert.strictEqual(loop.kind, 'loop')
assert.strictEqual(loop.label, '取出')

const branch = storyView.focusFor({
  index: 3,
  kind: 'if',
  variables: [],
  branch: { condition: 'score < 60', result: true },
})
assert.strictEqual(branch.kind, 'branch')
assert.strictEqual(branch.text, 'score < 60')

const empty = storyView.focusFor({ index: 0, kind: 'pass', variables: [] })
assert.strictEqual(empty.kind, 'step')
assert.ok(empty.text)

// 25 个关卡标题都有 3 条课前提示
const titles = [
  '变量和输出', '运算与更新', 'for 循环', 'while 条件', '分支与跳出',
  '比较大小', '字符串会说话', '列表小火车', '累加小能手', '逻辑大挑战',
  '列表筛选', 'while 累加', '循环嵌套', '中途退出',
  '行与缩进', '标识符与保留字', '注释', '输入输出',
  '列表元素的增删改', '列表元素的排序', '数值列表：用数字说话', '列表切片',
  '字符串的拼接：名字的组成', '字符转换', '字符串查找与替换',
]
titles.forEach((title) => {
  assert.ok(Object.prototype.hasOwnProperty.call(labTutorials.TIPS, title), `missing custom tips: ${title}`)
  const tips = labTutorials.tipsFor(title)
  assert.strictEqual(tips.length, 3, title)
  assert.ok(tips.every((tip) => typeof tip === 'string' && tip.length > 4), title)
})
assert.strictEqual(labTutorials.tipsFor('未知关卡').length, 3)

console.log('story/tutorial tests passed:', lessons.length, 'lessons,', titles.length, 'tip sets,', basic.frames.length, 'frames')
