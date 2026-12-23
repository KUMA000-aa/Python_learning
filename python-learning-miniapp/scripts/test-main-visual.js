// 原课程 69 道题的可视化代码回归。
// main-visual-codes.json 由后端 app/visual_codes.py 的 VISUAL_CODES 导出；
// 修改映射后请重新导出：python -c "import json; from app.visual_codes import VISUAL_CODES; ..."
const assert = require('assert')
const codes = require('./main-visual-codes.json')
const codeView = require('../utils/code-view')

const entries = Object.entries(codes)
let total = 0
entries.forEach(([title, list]) => {
  assert.ok(Array.isArray(list) && list.length > 0, `${title}: no codes`)
  list.forEach((code, index) => {
    total += 1
    const view = codeView.buildTraceView(code)
    assert.strictEqual(view.ok, true, `${title}#${index + 1}: ${view.error}`)
    assert.ok(view.frames.length >= 1, `${title}#${index + 1}: no frames`)
  })
})
assert.strictEqual(entries.length, 11, '主课程应有 11 个关卡')
assert.strictEqual(total, 69, '主课程 11 关应共有 69 段演示代码')

// 新解释器能力抽查：切片、方法、f-string、print(sep/end)
const featureSamples = [
  ['nums = [3, 1, 2]\nprint(max(nums), min(nums))', '3 1\n'],
  ['nums = [3, 1, 2]\nnums.sort()\nprint(nums)', '[1, 2, 3]\n'],
  ['text = "python"\nprint(text[1:4])', 'yth\n'],
  ['a = 3\nb = 4\nprint(f"{a} + {b} = {a + b}")', '3 + 4 = 7\n'],
  ['print("a", "b", sep="-")\nprint("end", end="!")', 'a-b\nend!'],
  ['name = "  xiaoP  "\nprint(name.strip().lower())', 'xiaop\n'],
]
featureSamples.forEach(([code, expected]) => {
  const view = codeView.buildTraceView(code)
  assert.strictEqual(view.ok, true, view.error)
  assert.strictEqual(view.finalOutput, expected, code)
})

console.log('main visual tests passed:', total, 'codes,', featureSamples.length, 'feature samples')
