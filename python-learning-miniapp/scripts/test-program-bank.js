// 新题库 CSV 待支持清单对应的 49 段可视化代码回归。
// 数据由后端 app/program_visual_codes_entries.json 提供；
// 修改代码映射后请重新运行对应导出/校验流程。
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const pyviz = require('../utils/pyviz')
const codeView = require('../utils/code-view')

const dataPath = path.join(__dirname, '../../python-learning-backend/app/program_visual_codes_entries.json')
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8')).entries

assert.strictEqual(data.length, 49, 'CSV 待支持清单应有 49 条可视化映射')

let executableCount = 0
let readonlyCount = 0
data.forEach((entry) => {
  assert.ok(entry.csv_id, '映射缺少 csv_id')
  assert.ok(entry.stem, `CSV ${entry.csv_id} 缺少题干`)
  assert.ok(entry.code, `CSV ${entry.csv_id} 缺少演示代码`)
  if (!entry.executable) {
    readonlyCount += 1
    assert.ok(entry.code.indexOf('# @visual-readonly') === 0, `CSV ${entry.csv_id} 只读题需要标记`)
    return
  }
  executableCount += 1
  const view = codeView.buildTraceView(entry.code)
  assert.strictEqual(view.ok, true, `CSV ${entry.csv_id}: ${view.error}`)
  assert.strictEqual(view.finalOutput.replace(/\n$/, ''), entry.expected_output, `CSV ${entry.csv_id} 输出不一致`)
  assert.ok(view.frames.length >= 1, `CSV ${entry.csv_id} 没有帧`)
})

assert.strictEqual(readonlyCount, 5, '应为 5 条 pandas 只读展示')
assert.strictEqual(executableCount, 44, '应为 44 条可执行演示')

// random.Random 的实例方法要通过实例状态运行。
const randomView = codeView.buildTraceView('import random\nrng = random.Random(1)\nprint(rng.randint(1, 6))')
assert.strictEqual(randomView.ok, true, randomView.error)
assert.strictEqual(randomView.finalOutput.replace(/\n$/, ''), '2', 'random.Random(1) 的 randint 输出应为 2')
const state1 = pyviz.run('import random\nrng = random.Random(1)\nprint(rng.randint(1, 6))\nprint(rng.randint(1, 6))\nrandom.seed(9)\nprint(random.randint(1, 6))')
assert.strictEqual(state1.ok, true, state1.error)
assert.ok(state1.output.trim().split('\n').length === 3, 'random 实例和模块级随机状态应能分别调用')

console.log('program bank visual tests passed:', executableCount, 'executable,', readonlyCount, 'readonly')
