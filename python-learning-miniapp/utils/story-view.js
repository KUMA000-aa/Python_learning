/**
 * 小P动画课堂：把一帧代码执行数据翻译成“剧情舞台”需要的展示数据。
 *
 * 纯函数，方便单独做回归测试；不参与判分，也不发请求。
 */
const SCENES = {
  assign: { title: '值进入变量', mood: 'magic' },
  augassign: { title: '变量更新', mood: 'magic' },
  print: { title: '打印输出', mood: 'print' },
  expression: { title: '计算完成', mood: 'magic' },
  if: { title: '条件判断', mood: 'branch' },
  then: { title: '条件成立', mood: 'branch' },
  else: { title: '条件不成立', mood: 'branch' },
  for: { title: '列表循环', mood: 'loop' },
  while: { title: '条件循环', mood: 'loop' },
  break: { title: '跳出循环', mood: 'jump' },
  continue: { title: '跳过本轮', mood: 'jump' },
  pass: { title: '略过一步', mood: 'step' },
  error: { title: '执行出错', mood: 'error' },
}

const FALLBACK_SCENE = { title: '执行一步', mood: 'step' }

function sceneFor(frame) {
  if (!frame) return FALLBACK_SCENE
  return SCENES[frame.kind] || FALLBACK_SCENE
}

function clampColor(value) {
  const number = Number(value)
  if (!isFinite(number) || number < 0) return 0
  return Math.floor(number) % 8
}

function shortText(value, max) {
  const text = String(value == null ? '' : value)
  const limit = max || 26
  return text.length > limit ? text.slice(0, limit - 1) + '…' : text
}

/**
 * 当前这一帧最值得被“演”的那个东西：
 * - print 的屏幕输出
 * - 刚刚发生变化的变量
 * - 循环这一轮取出的元素
 * - 分支条件的成立 / 不成立
 * - 当前条件或最后一个变量兜底
 */
function focusFor(frame) {
  if (!frame) return null
  const vars = frame.variables || []
  const changed = vars.filter((item) => item.changed)

  if (frame.outputDelta) {
    return {
      kind: 'print',
      label: '屏幕',
      text: shortText(frame.outputDelta, 30),
      color: 6,
    }
  }

  if (changed.length) {
    return {
      kind: 'value',
      label: changed[0].name,
      text: shortText(changed[0].display, 28),
      color: clampColor(changed[0].color),
    }
  }

  if (frame.loop && frame.loop.target) {
    const target = vars.find((item) => item.name === frame.loop.target)
    return {
      kind: 'loop',
      label: '取出',
      text: shortText(frame.loop.target, 20),
      color: clampColor(target ? target.color : 5),
    }
  }

  if (frame.branch) {
    return {
      kind: 'branch',
      label: frame.branch.result ? '成立' : '不成立',
      text: shortText(frame.branch.condition, 28),
      color: frame.branch.result ? 3 : 2,
    }
  }

  if (frame.condition) {
    return {
      kind: 'condition',
      label: '条件',
      text: shortText(frame.condition, 28),
      color: 4,
    }
  }

  if (vars.length) {
    const last = vars[vars.length - 1]
    return {
      kind: 'value',
      label: last.name,
      text: shortText(last.display, 28),
      color: clampColor(last.color),
    }
  }

  return {
    kind: 'step',
    label: '执行',
    text: '第 ' + ((Number(frame.index) || 0) + 1) + ' 步',
    color: 1,
  }
}

function storyMeta(frame) {
  const scene = sceneFor(frame)
  const focus = focusFor(frame)
  return {
    mood: scene.mood,
    sceneTitle: scene.title,
    focus,
  }
}

module.exports = {
  SCENES,
  sceneFor,
  focusFor,
  storyMeta,
}
