/**
 * 静态检查：WXSS 里同一个选择器被定义两次（后者会盖掉前者）。
 *
 * 典型事故：「我的」页错题入口 .entry 和新加的收集入口 .entry 撞名，
 * 后定义的 display:flex 叠加前一个的 width:32%，卡片被压成竖排。
 * 这类问题不影响编译，只在真机上看着别扭，所以用脚本兜住。
 *
 * 用法：node scripts/check-wxss.js
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')

function wxssFiles() {
  const list = ['app.wxss']
  const pagesDir = path.join(ROOT, 'pages')
  for (const d of fs.readdirSync(pagesDir)) {
    const f = path.join(pagesDir, d, d + '.wxss')
    if (fs.existsSync(f)) list.push('pages/' + d + '/' + d + '.wxss')
  }
  return list.filter((f) => fs.existsSync(path.join(ROOT, f)))
}

/** 取出所有「顶层规则块」，跳过 @keyframes / @media 内部 */
function topLevelRules(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = []
  const re = /([^{}]+)\{([^{}]*)\}/g
  let m
  while ((m = re.exec(src))) {
    const sel = m[1].trim().replace(/\s+/g, ' ')
    // @keyframes 里的百分比帧（含 "0%, 100%" 这种逗号写法）和 from/to 帧都跳过
    const isFrame = sel.split(',').every((part) => /^(from|to|\d+(\.\d+)?%)$/.test(part.trim()))
    if (isFrame) continue
    if (sel.startsWith('@')) continue
    const props = (m[2].match(/[-a-zA-Z]+(?=\s*:)/g) || []).map((s) => s.trim())
    if (!props.length) continue
    rules.push({ sel, props })
  }
  return rules
}

let failed = 0
function assert(cond, msg, extra) {
  if (!cond) {
    console.error('  ✗ ' + msg + (extra ? '\n      ' + extra : ''))
    failed += 1
  } else {
    console.log('  ✓ ' + msg)
  }
}

console.log('[1] 同一选择器不得重复定义')
for (const rel of wxssFiles()) {
  const rules = topLevelRules(fs.readFileSync(path.join(ROOT, rel), 'utf8'))
  const bySel = {}
  for (const r of rules) (bySel[r.sel] = bySel[r.sel] || []).push(r.props)

  const dups = Object.entries(bySel).filter(([, v]) => v.length > 1)
  const bad = dups.filter(([, v]) => {
    // 属性有交集才算真冲突（比如两次都写 padding 才会互相覆盖）
    const first = v[0]
    return v.slice(1).some((later) => later.some((p) => first.includes(p)))
  })

  if (!bad.length) {
    console.log('  · ' + rel + ' 干净（' + Object.keys(bySel).length + ' 个选择器）')
  }
  for (const [sel, v] of bad) {
    const overlap = [...new Set(v[0].filter((p) => v.slice(1).some((x) => x.includes(p))))]
    assert(false, rel + ' 中 ' + sel + ' 定义了 ' + v.length + ' 次', '重叠属性：' + overlap.join(', '))
  }
}

console.log('\n[2] 「我的」页入口类名不得和旧入口混用')
const profileWxml = fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxml'), 'utf8')
const profileWxss = fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxss'), 'utf8')

const qEntryUse = (profileWxml.match(/class="q-entry"/g) || []).length
assert(qEntryUse === 3, '三个收集入口都用 q-entry（实际 ' + qEntryUse + ' 个）')

// 收集入口块内不能再出现裸 .entry
const rowBlock = profileWxml.slice(
  profileWxml.indexOf('entry-row'),
  profileWxml.indexOf('</view>', profileWxml.lastIndexOf('onGoTitles'))
)
assert(rowBlock.indexOf('class="entry"') === -1, '收集入口行里不再混用 .entry')

const entryDefs = (profileWxss.match(/^\.entry\s*\{/gm) || []).length
assert(entryDefs === 1, '.entry 在 profile.wxss 里只定义一次（实际 ' + entryDefs + ' 次）')

const qDefs = (profileWxss.match(/^\.q-entry\s*\{/gm) || []).length
assert(qDefs === 1, '.q-entry 独立定义（实际 ' + qDefs + ' 次）')

assert(profileWxss.indexOf('.q-entry') >= 0 && /\.q-entry\s*\{[^}]*width:\s*32%/.test(profileWxss),
  '.q-entry 用 32% 宽度三等分')

// 收集入口不能带 margin-top，否则在 flex 行里会错位
const qBlock = profileWxss.slice(
  profileWxss.indexOf('.q-entry {'),
  profileWxss.indexOf('.en-emoji')
)
assert(qBlock.indexOf('margin-top') === -1, '.q-entry 不继承旧入口的 margin-top')

// 小程序 WXSS 只保证基础选择器，flex gap / 相邻兄弟在 Skyline 下不保证
const rowBlockCss = profileWxss.slice(
  profileWxss.indexOf('.entry-row {'),
  profileWxss.indexOf('.en-emoji')
)
assert(rowBlockCss.indexOf('+ .') === -1 && rowBlockCss.indexOf('~ .') === -1,
  '收集入口不用相邻/兄弟选择器')
assert(rowBlockCss.indexOf('gap:') === -1, '收集入口不用 flex gap（改 space-between）')

console.log('\n' + (failed === 0 ? '全部通过' : failed + ' 项失败'))
process.exit(failed ? 1 : 0)
