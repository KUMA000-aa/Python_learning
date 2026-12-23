/**
 * 代码实验室的“编译器视图”：
 * - 语法高亮（给变量按首次出现分配颜色）
 * - 把 pyviz 的 trace 整理成小程序 WXML 好渲染的数据
 *
 * 这里只做展示，不判分、不发请求；后端仍然是答案的唯一权威。
 */
const pyviz = require('./pyviz')

const VAR_COLOR_COUNT = 8

const KEYWORDS = {
  for: 1,
  in: 1,
  while: 1,
  if: 1,
  elif: 1,
  else: 1,
  break: 1,
  continue: 1,
  pass: 1,
  True: 1,
  False: 1,
  None: 1,
  and: 1,
  or: 1,
  not: 1,
  import: 1,
  del: 1,
}

const BUILTINS = {
  print: 1,
  range: 1,
  len: 1,
  int: 1,
  str: 1,
  float: 1,
  abs: 1,
  sum: 1,
  max: 1,
  min: 1,
  list: 1,
  input: 1,
  append: 1,
  pop: 1,
  insert: 1,
  remove: 1,
  clear: 1,
  sort: 1,
  reverse: 1,
  upper: 1,
  lower: 1,
  title: 1,
  capitalize: 1,
  strip: 1,
  lstrip: 1,
  rstrip: 1,
  find: 1,
  replace: 1,
  split: 1,
}

const TYPES = {
  int: '整数',
  float: '小数',
  str: '文本',
  bool: '布尔',
  list: '列表',
  None: '空值',
}

function conditionText(value) {
  if (!value) return ''
  if (typeof value === 'string') return value
  return value.source || value.text || value.conditionSource || ''
}

function typeLabel(type) {
  if (TYPES[type]) return TYPES[type]
  try {
    return pyviz.typeLabel(type) || type
  } catch (err) {
    return type
  }
}

function isDigit(ch) {
  return ch >= '0' && ch <= '9'
}

function isNameStart(ch) {
  return /[A-Za-z_\u4e00-\u9fa5]/.test(ch)
}

function isNameChar(ch) {
  return /[A-Za-z0-9_\u4e00-\u9fa5]/.test(ch)
}

function pushToken(tokens, text, cls) {
  if (!text) return
  tokens.push({
    text,
    cls,
    key: 't' + tokens.length,
  })
}

function tokenizeLine(line, varColors) {
  const tokens = []
  let i = 0
  const colors = varColors || {}

  while (i < line.length) {
    const ch = line[i]

    if (ch === '#') {
      pushToken(tokens, line.slice(i), 'tok-comment')
      break
    }

    if (ch === ' ' || ch === '\t') {
      let j = i + 1
      while (j < line.length && (line[j] === ' ' || line[j] === '\t')) j += 1
      pushToken(tokens, line.slice(i, j), 'tok-ws')
      i = j
      continue
    }

    if (ch === '"' || ch === "'") {
      const quote = ch
      let j = i + 1
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2
          continue
        }
        if (line[j] === quote) {
          j += 1
          break
        }
        j += 1
      }
      pushToken(tokens, line.slice(i, j), 'tok-str')
      i = j
      continue
    }

    if (isDigit(ch) || (ch === '.' && isDigit(line[i + 1]))) {
      let j = i + 1
      while (j < line.length && /[0-9.]/.test(line[j])) j += 1
      pushToken(tokens, line.slice(i, j), 'tok-num')
      i = j
      continue
    }

    if (isNameStart(ch)) {
      let j = i + 1
      while (j < line.length && isNameChar(line[j])) j += 1
      const word = line.slice(i, j)

      let cls = 'tok-name'
      if (KEYWORDS[word]) {
        cls = 'tok-kw'
      } else if (BUILTINS[word]) {
        cls = 'tok-fn'
      } else if (Object.prototype.hasOwnProperty.call(colors, word)) {
        cls = 'tok-var v' + colors[word]
      }
      pushToken(tokens, word, cls)
      i = j
      continue
    }

    const three = line.slice(i, i + 3)
    const two = line.slice(i, i + 2)
    if (['**=', '//='].indexOf(three) >= 0) {
      pushToken(tokens, three, 'tok-op')
      i += 3
      continue
    }
    if (
      ['==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '**', '//'].indexOf(two) >= 0
    ) {
      pushToken(tokens, two, 'tok-op')
      i += 2
      continue
    }
    if ('+-*/%=<>'.indexOf(ch) >= 0) {
      pushToken(tokens, ch, 'tok-op')
      i += 1
      continue
    }
    if ('()[]{}:,.'.indexOf(ch) >= 0) {
      pushToken(tokens, ch, 'tok-punc')
      i += 1
      continue
    }

    pushToken(tokens, ch, 'tok-name')
    i += 1
  }

  return tokens
}

function buildCodeLines(code, varColors) {
  return String(code == null ? '' : code)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((text, index) => ({
      no: index + 1,
      tokens: tokenizeLine(text, varColors),
    }))
}

function collectVarColors(trace) {
  const colors = {}
  let next = 0
  const steps = (trace && trace.steps) || []
  steps.forEach((step) => {
    (step.variables || []).forEach((item) => {
      if (!Object.prototype.hasOwnProperty.call(colors, item.name)) {
        colors[item.name] = next % VAR_COLOR_COUNT
        next += 1
      }
    })
  })
  ;((trace && trace.finalVariables) || []).forEach((item) => {
    if (!Object.prototype.hasOwnProperty.call(colors, item.name)) {
      colors[item.name] = next % VAR_COLOR_COUNT
      next += 1
    }
  })
  return colors
}

function buildFrames(trace, colors) {
  const steps = (trace && trace.steps) || []
  const histories = {}
  const frames = []
  const loopSources = {}
  ;((trace && trace.loops) || []).forEach((item) => {
    if (item && item.id) loopSources[item.id] = item.sourceName || ''
  })

  steps.forEach((step, index) => {
    const path = (step.loop && step.loop.path) || []
    const loopTargets = path.map((item) => item.target).filter(Boolean)
    const changedNames = (step.changed || []).map((item) => item.name)

    const variables = (step.variables || []).map((item) => {
      const history = histories[item.name] || []
      if (history[history.length - 1] !== item.display) {
        history.push(item.display)
      }
      histories[item.name] = history

      return {
        name: item.name,
        display: item.display,
        type: item.type,
        typeLabel: typeLabel(item.type),
        color: Object.prototype.hasOwnProperty.call(colors, item.name) ? colors[item.name] : 0,
        changed: changedNames.indexOf(item.name) >= 0,
        scope: loopTargets.indexOf(item.name) >= 0 ? 'loop' : 'global',
        trail: history.slice(0, -1).slice(-3),
      }
    })

    // 变量已经消失时，快照里也应该保留上一轮的历史，方便看“清空”之前的轨迹
    const loopVars = variables.filter((item) => item.scope === 'loop')
    const globalVars = variables.filter((item) => item.scope !== 'loop')

    const loop = step.loop
      ? {
          type: step.loop.type,
          depth: Number(step.loop.depth || 0) + 1,
          target: step.loop.target,
          source: step.loop.sourceName || loopSources[step.loop.id] || '',
          iteration: step.loop.iteration,
          total: step.loop.total,
          bodyRuns: step.loop.bodyRuns,
          conditionSource: step.loop.conditionSource,
          conditionResult: step.loop.conditionResult,
          title: step.loop.type === 'for' ? 'for 循环' : 'while 循环',
          summary:
            step.loop.type === 'for'
              ? '第 ' + step.loop.iteration + (step.loop.total ? ' / ' + step.loop.total : '') + ' 轮'
              : '第 ' + step.loop.iteration + ' 次判断',
          dots: buildLoopDots(step.loop),
          isWhile: step.loop.type === 'while',
        }
      : null

    const branchCondition = step.branch
      ? conditionText(step.branch.condition) || step.branch.conditionSource || ''
      : ''
    const branch = step.branch
      ? {
          condition: branchCondition,
          result: step.branch.result == null ? null : !!step.branch.result,
          kind: step.branch.type === 'if' ? 'if 分支' : '分支',
        }
      : null
    const displayCondition =
      conditionText(step.condition) ||
      branchCondition ||
      (step.loop && step.loop.conditionSource) ||
      ''

    frames.push({
      index,
      line: step.line,
      kind: step.kind,
      description: step.description || '',
      condition: displayCondition,
      output: step.output || '',
      outputDelta: step.outputDelta || '',
      variables,
      loopVars,
      globalVars,
      changedNames,
      loop,
      branch,
      stepTotal: steps.length,
    })
  })

  return frames
}

function buildLoopDots(loop) {
  if (!loop) return []
  if (loop.type === 'for' && loop.total) {
    const count = Math.min(Number(loop.total) || 0, 8)
    const dots = []
    for (let i = 1; i <= count; i += 1) {
      dots.push({
        no: i,
        state: i < loop.iteration ? 'done' : i === loop.iteration ? 'active' : 'pending',
      })
    }
    return dots
  }

  // while 没有总轮数：显示到当前判断，最多 5 个
  const count = Math.min(Number(loop.iteration) || 1, 5)
  const dots = []
  for (let i = 1; i <= count; i += 1) {
    dots.push({
      no: i,
      state: i < loop.iteration ? 'done' : 'active',
    })
  }
  return dots
}

/**
 * 返回：
 * { ok, code, codeLines, frames, colors, error, finalOutput, stepTotal }
 */
function buildTraceView(code) {
  const source = String(code == null ? '' : code)
  const colors = {}
  let result
  try {
    result = pyviz.run(source, { maxSteps: 120 })
  } catch (err) {
    result = {
      ok: false,
      steps: [],
      output: '',
      error: { message: (err && err.message) || '解释器运行失败' },
    }
  }

  if (!result.ok) {
    return {
      ok: false,
      code: source,
      codeLines: buildCodeLines(source, colors),
      frames: [],
      colors,
      stepTotal: 0,
      finalOutput: '',
      error: (result.error && (result.error.message || result.error)) || '这段代码暂时跑不起来',
    }
  }

  const colorMap = collectVarColors(result)
  const frames = buildFrames(result, colorMap)

  return {
    ok: true,
    code: source,
    codeLines: buildCodeLines(source, colorMap),
    frames,
    colors: colorMap,
    stepTotal: frames.length,
    finalOutput: result.output || '',
    error: '',
  }
}

module.exports = {
  VAR_COLOR_COUNT,
  typeLabel,
  tokenizeLine,
  buildCodeLines,
  collectVarColors,
  buildTraceView,
}
