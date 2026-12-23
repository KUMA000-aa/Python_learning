'use strict'

/**
 * 章节页的关卡路线：把每一关排成一条竖向路线上的「关卡卡」。
 *
 * 展示文案（第几关 / 状态标签 / 按钮文案）和随章节主色变化的样式
 * 都在这里算好，WXML 只负责画，预览脚本也用同一份数据。
 *
 * buildTrail(levels, color) -> [{
 *   ...level,           // 原关卡字段（id / title / state / stars / bestScoreText / nextId / isNext）
 *   no, isLast,         // 第几关、是否最后一个（隐藏连接虚线）
 *   stateLabel,         // 出发 / 已通关 / 进行中 / 待挑战
 *   goText,             // 复习 / 继续 / 开始
 *   badgeStyle, pingStyle, cardStyle, tagStyle, goStyle
 * }]
 */

function buildTrail(levels, color) {
  const list = levels || []
  const total = list.length
  const accent = color || '#58CC02'
  const shadow = 'rgba(15, 48, 80, 0.2)'

  return list.map((lv, i) => {
    const active = lv.state !== 'todo' || lv.isNext
    let stateLabel = '待挑战'
    if (lv.isNext) stateLabel = '出发'
    else if (lv.state === 'done') stateLabel = '已通关'
    else if (lv.state === 'doing') stateLabel = '进行中'
    const goText =
      lv.state === 'done' ? '复习' : lv.state === 'doing' ? '继续' : '开始'

    return Object.assign({}, lv, {
      no: i + 1,
      isLast: i === total - 1,
      stateLabel: stateLabel,
      goText: goText,
      badgeStyle: active
        ? 'background:' + accent + ';box-shadow:0 5rpx 0 ' + shadow
        : '',
      pingStyle: 'border-color:' + accent,
      cardStyle: lv.isNext ? 'border-color:' + accent : '',
      tagStyle: lv.isNext ? 'background:' + accent + ';color:#FFFFFF' : '',
      goStyle: active
        ? 'background:' + accent + ';color:#FFFFFF;box-shadow:0 5rpx 0 ' + shadow
        : '',
    })
  })
}

module.exports = { buildTrail: buildTrail }
