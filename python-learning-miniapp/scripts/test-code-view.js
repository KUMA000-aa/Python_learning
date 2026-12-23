// 代码实验室核心回归：解释器 → 逐帧视图 → 变量/循环/分支
const assert = require('assert')
const codeView = require('../utils/code-view')

function run(code) {
  return codeView.buildTraceView(code)
}

const basic = run('x = 3\nx += 2\nprint(x)')
assert.strictEqual(basic.ok, true, basic.error)
assert.strictEqual(basic.finalOutput, '5\n')
assert.ok(basic.frames.length >= 3)
assert.ok(basic.frames.some((frame) => frame.variables.some((item) => item.name === 'x' && item.display === '5')))

const loop = run('scores = [58, 72, 49]\ncount = 0\nfor score in scores:\n    if score < 60:\n        count += 1\nprint(count)')
assert.strictEqual(loop.ok, true, loop.error)
assert.strictEqual(loop.finalOutput, '2\n')
assert.ok(loop.frames.some((frame) => frame.loop && frame.loop.type === 'for'))
assert.ok(loop.frames.some((frame) => frame.branch && frame.branch.result === true))
assert.ok(loop.frames.every((frame) => typeof frame.condition === 'string'))
assert.ok(loop.frames.some((frame) => frame.condition === 'score < 60'))
assert.ok(loop.frames.some((frame) => frame.branch && frame.branch.condition === 'score < 60'))

const whileBreak = run('i = 1\nwhile i < 5:\n    if i == 3:\n        break\n    print(i)\n    i += 1')
assert.strictEqual(whileBreak.ok, true, whileBreak.error)
assert.strictEqual(whileBreak.finalOutput, '1\n2\n')
assert.ok(whileBreak.frames.some((frame) => frame.loop && frame.loop.type === 'while'))

const invalid = run('for i in range(3)')
assert.strictEqual(invalid.ok, false)
assert.ok(invalid.error)

console.log('code-view tests passed:', basic.frames.length, loop.frames.length, whileBreak.frames.length)
