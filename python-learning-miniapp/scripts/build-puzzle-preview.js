/**
 * 拼图功能预览：用真实页面逻辑（puzzle.js / puzzle-play.js）+ 真实 WXSS 渲染。
 * 三个手机屏：拼图总页 / 拼图玩法页（碎片打乱、点选放槽位）/ 拼图完成页，
 * 右侧再放领奖弹层、我的页入口、结算页碎片条。
 *
 * 用法：node scripts/build-puzzle-preview.js
 * 产物：puzzle-preview.html
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')

function rpxToPx(css) {
  return css.replace(/(\d*\.?\d+)rpx/g, (_, n) => {
    const v = parseFloat(n) / 2
    return (v % 1 === 0 ? v : v.toFixed(2)) + 'px'
  })
}

const pageCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/puzzle/puzzle.wxss'), 'utf8'))
const playCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/puzzle-play/puzzle-play.wxss'), 'utf8'))
const profileCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/profile/profile.wxss'), 'utf8'))
const resultCss = rpxToPx(fs.readFileSync(path.join(ROOT, 'pages/result/result.wxss'), 'utf8'))

// ===== 模拟后端 /puzzles 返回 =====
function range(n) {
  const a = []
  for (let i = 0; i < n; i++) a.push(i)
  return a
}
function mkLevels(ids, doneCount, per) {
  return ids.map((id, i) => ({ id: id, title: '关卡 ' + id, no: i + 1, completed: i < doneCount, pieces: per }))
}

const mock = {
  total: 3,
  completed: 1,
  ready: 1,
  total_pieces: 33,
  collected_pieces: 27,
  percent: 82,
  puzzles: [
    {
      unit_id: 1, title: 'CH1-Python基础', description: '缩进、标识符、注释、输入输出', order: 1,
      style: 'snake', color: '#58CC02', cols: 4, rows: 3,
      piece_count: 12, pieces_per_level: 3, level_count: 4,
      collected_count: 6, pieces: [0, 2, 5, 7, 9, 11], percent: 50,
      ready: false, complete: false,
      reward: { coins: 60, kind: 'frame', ref: 'f16', name: '拼图新星', emoji: '🧩', label: '专属头像框', hint: '完成第 1 章拼图获得', claimed: false, owned: false },
      levels: mkLevels([1, 2, 3, 4], 2, 3),
      next_level: { id: 3, title: '注释', no: 3 },
    },
    {
      unit_id: 2, title: 'CH2-Python序列之列表', description: '增删改、排序、数值列表、切片', order: 2,
      style: 'ocean', color: '#1CB0F6', cols: 4, rows: 3,
      piece_count: 12, pieces_per_level: 3, level_count: 4,
      collected_count: 12, pieces: range(12), percent: 100,
      ready: false, complete: true,
      reward: { coins: 100, kind: 'skin', ref: 'puzzle_ocean', name: '拼图·深海蓝', emoji: '🌊', label: '专属皮肤', hint: '完成第 2 章拼图获得', claimed: true, owned: true },
      levels: mkLevels([5, 6, 7, 8], 4, 3),
      next_level: null,
    },
    {
      unit_id: 3, title: 'CH4-Python控制结构与字符串', description: '拼接、字符转换、查找替换', order: 3,
      style: 'strings', color: '#CE82FF', cols: 3, rows: 3,
      piece_count: 9, pieces_per_level: 3, level_count: 3,
      collected_count: 9, pieces: range(9), percent: 100,
      ready: true, complete: false,
      reward: { coins: 150, kind: 'title', ref: 'puzzleking', name: '拼图大师', emoji: '👑', label: '专属称号', hint: '完成第 3 章拼图获得', claimed: false, owned: false },
      levels: mkLevels([9, 10, 11], 3, 3),
      next_level: null,
    },
  ],
}

// ===== 用 mock 替代 wx 网络/存储，真实跑页面逻辑 =====
function mockModule(rel, exports) {
  const file = require.resolve(path.join(ROOT, rel))
  require.cache[file] = { id: file, filename: file, loaded: true, exports: exports }
}
mockModule('utils/request.js', {
  request: (opts) => {
    if (opts && opts.url === '/puzzles') return Promise.resolve(JSON.parse(JSON.stringify(mock)))
    if (opts && /\/puzzles\/\d+\/complete$/.test(opts.url || '')) {
      return Promise.resolve({ unit_id: 3, completed: true, already: false, coins_gained: 150, coins_total: 900, reward: mock.puzzles[2].reward, message: '' })
    }
    return Promise.resolve({})
  },
  clearToken: () => {},
})
mockModule('utils/auth.js', { ensureLogin: () => Promise.resolve(), getCachedUser: () => null })
mockModule('utils/skin.js', {
  apply: () => ({ skinClass: '', skinStyle: '' }),
  getSkin: () => ({ id: 'classic' }),
  fromStats: () => null,
})
global.wx = {
  getStorageSync: () => '',
  setStorageSync: () => {},
  removeStorageSync: () => {},
  showToast: () => {},
  navigateTo: () => {},
  redirectTo: () => {},
  reLaunch: () => {},
  navigateBack: () => {},
  pageScrollTo: () => {},
  stopPullDownRefresh: () => {},
  setNavigationBarTitle: () => {},
  setNavigationBarColor: () => {},
  setBackgroundColor: () => {},
}
let pageDef = null
global.Page = (o) => { pageDef = o }
function loadPage(rel) {
  delete require.cache[require.resolve(path.join(ROOT, rel))]
  pageDef = null
  require(path.join(ROOT, rel))
  const p = pageDef
  p.data = JSON.parse(JSON.stringify(p.data))
  p.setData = function (patch, cb) {
    Object.assign(this.data, patch)
    if (typeof cb === 'function') cb()
  }
  return p
}

const pzPage = loadPage('pages/puzzle/puzzle.js')
const playPage = loadPage('pages/puzzle-play/puzzle-play.js')
const donePage = loadPage('pages/puzzle-play/puzzle-play.js')

pzPage.onLoad({})
pzPage.loadPuzzles().then(() => {
  // 玩法页：拼第 3 章（9 块），先放好 2 块、再选中 1 块，展示「进行中」的界面
  playPage.applyPuzzle(mock.puzzles[2])
  const first = playPage.data.tray[0].no
  playPage.onTrayTap({ currentTarget: { dataset: { no: first } } })
  playPage.onSlotTap({ currentTarget: { dataset: { no: first } } })
  const second = playPage.data.tray[0].no
  playPage.onTrayTap({ currentTarget: { dataset: { no: second } } })
  playPage.onSlotTap({ currentTarget: { dataset: { no: second } } })
  const third = playPage.data.tray[0].no
  playPage.onTrayTap({ currentTarget: { dataset: { no: third } } })

  // 完成页：第 2 章已完成
  donePage.applyPuzzle(mock.puzzles[1])

  const html = renderPuzzlePage(pzPage.data)
  fs.writeFileSync(path.join(ROOT, 'puzzle-preview.html'), html, 'utf8')
  console.log('已生成：' + path.join(ROOT, 'puzzle-preview.html'))
}).catch((err) => {
  console.error(err)
  process.exit(1)
})

function boardStyle(uri) {
  return "background-image:url('" + uri + "');background-size:100% 100%;"
}
function tileStyle(data, bgX, bgY) {
  return "background-image:url('" + data.artUri + "');background-size:" + data.bgW + ';background-position:' + bgX + '% ' + bgY + '%;'
}

function renderPuzzlePage(data) {
  const cards = data.puzzles
    .map((item) => {
      const cols = item.levels
        .map((lv) => {
          const cls =
            'pz-col' +
            (lv.completed ? ' on' : '') +
            (item.next_level && item.next_level.id === lv.id ? ' next' : '')
          return (
            '<div class="' + cls + '">' +
              '<div class="pz-col-icon" style="' + (lv.completed ? 'background:' + item.color : '') + '">' +
                (lv.completed ? '✓' : lv.no) +
              '</div>' +
              '<div class="pz-col-name">' + lv.title + '</div>' +
              '<div class="pz-col-sub">' + (lv.completed ? '+' + lv.pieces + ' 碎片' : '未通关') + '</div>' +
            '</div>'
          )
        })
        .join('')

      return (
        '<div class="pz-card' + (item.complete ? ' done' : '') + '">' +
          '<div class="pz-head">' +
            '<div class="pz-dot" style="background:' + item.color + '"></div>' +
            '<div class="pz-head-main">' +
              '<div class="pz-name">第 ' + item.order + ' 章 · ' + item.title + '</div>' +
              '<div class="pz-desc">' + item.descText + '</div>' +
            '</div>' +
            '<div class="pz-badge' + (item.ready ? ' ready' : '') + '" style="' + item.badgeStyle + '">' + item.badgeText + '</div>' +
          '</div>' +
          '<div class="pz-board-wrap">' +
            '<div class="pz-board" style="' + boardStyle(item.board) + '"></div>' +
            (item.complete ? '<div class="pz-done-stamp">🎉 拼图完成</div>' : '') +
          '</div>' +
          '<div class="pz-progress-row">' +
            '<div class="pz-progress-bar"><div class="pz-progress-fill" style="width:' + item.percent + '%;background:' + item.color + '"></div></div>' +
            '<span class="pz-progress-text">' + item.collected_count + '/' + item.piece_count + ' 块</span>' +
          '</div>' +
          '<div class="pz-reward">' +
            '<div class="pz-reward-icon">' + item.rewardEmoji + '</div>' +
            '<div class="pz-reward-main">' +
              '<div class="pz-reward-title">完成奖励：+' + item.rewardCoins + ' 金币 · ' + item.rewardLabel + '「' + item.rewardName + '」</div>' +
              '<div class="pz-reward-sub">' + (item.complete ? '奖励已发放，可在「我的 → 称号 / 头像框 / 皮肤」里找到它' : '集齐 ' + item.piece_count + ' 块碎片并亲手拼好后领取') + '</div>' +
            '</div>' +
            '<div class="pz-reward-state' + (item.complete ? ' got' : '') + '">' + item.rewardState + '</div>' +
          '</div>' +
          '<div class="pz-cols">' + cols + '</div>' +
          '<div class="pz-foot">' +
            '<div class="pz-foot-note">' + item.footText + '</div>' +
            '<div class="pz-btn" style="' + item.btnStyle + '">' + item.btnText + ' ›</div>' +
          '</div>' +
        '</div>'
      )
    })
    .join('')

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>章节拼图 · 预览</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 20px; background: #DCE5ED;
    font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
    display: flex; align-items: flex-start; flex-wrap: wrap; gap: 22px;
  }
  ${pageCss}
  ${playCss}
  ${profileCss}
  ${resultCss}
  .phone-wrap .page { padding: 14px 16px 24px; background: #F7F7F9; min-height: 100%; }
  .phone {
    width: 375px; flex-shrink: 0; background: #F7F7F9;
    border-radius: 26px; overflow: hidden; box-shadow: 0 14px 34px rgba(20, 30, 45, .18);
  }
  .fake-status { height: 26px; display: flex; justify-content: space-between; align-items: center;
    padding: 0 18px; font-size: 10px; color: #333; background: #fff; }
  .fake-nav { height: 42px; line-height: 42px; text-align: center; font-size: 14px; font-weight: 700;
    color: #fff; background: linear-gradient(135deg, #58CC02, #37A000); }
  .phone-cap { text-align: center; font-size: 12px; font-weight: 700; color: #35506A; margin: 8px 0 0; }
  .side { width: 360px; flex-shrink: 0; }
  .side h2 { font-size: 13px; color: #223; margin: 0 0 10px; }
  .side-card { background: #F7F7F9; border-radius: 20px; padding: 14px 16px; box-shadow: 0 8px 22px rgba(20,30,45,.1); margin-bottom: 16px; }
  .side-label { font-size: 11px; color: #7C8EA0; margin-bottom: 8px; font-weight: 700; }
</style>
</head>
<body>
  <div class="phone-wrap">
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">章节拼图</div>
      <div class="page">
        <div class="pz-hero">
          <div class="pz-hero-glow"></div>
          <div class="pz-hero-top">
            <div class="pz-hero-main">
              <div class="pz-hero-title">🧩 章节拼图</div>
              <div class="pz-hero-sub">通关关卡收随机碎片，亲手拼好领专属奖励</div>
            </div>
            <div class="pz-hero-seal"><span class="pz-seal-num">${data.completed}</span><span class="pz-seal-dim">/${data.total}</span></div>
          </div>
          <div class="pz-hero-stats">
            <div class="pzs-item"><div class="pzs-num">${data.collectedPieces}<span class="pzs-dim">/${data.totalPieces}</span></div><div class="pzs-lab">已收集碎片</div></div>
            <div class="pzs-divider"></div>
            <div class="pzs-item"><div class="pzs-num">${data.percent}<span class="pzs-dim">%</span></div><div class="pzs-lab">总收集度</div></div>
            <div class="pzs-divider"></div>
            <div class="pzs-item"><div class="pzs-num">${data.completed}<span class="pzs-dim">/${data.total}</span></div><div class="pzs-lab">已拼好拼图</div></div>
          </div>
          <div class="pz-hero-bar"><div class="pz-hero-fill" style="width:${data.percent}%"></div></div>
          <div class="pz-hero-tip">每关首次通关随机发不重复碎片 · 集齐后要亲手拼好才能领奖${data.ready ? ' · 有 ' + data.ready + ' 幅待拼' : ''}</div>
        </div>
        <div class="pz-list">${cards}</div>
        <div class="pz-tip">每关首次通关会从还没拥有的碎片里随机掉落（不重复）；碎片集齐后进入拼图页，把打乱的碎片一块块放回原位，拼好就能领金币与专属奖励。</div>
        <div class="pz-back">返回学习首页</div>
      </div>
    </div>
    <div class="phone-cap">① 拼图总页：随机收集碎片 / 奖励条 / 三种按钮</div>
  </div>

  ${renderPlayPhone(playPage.data)}
  ${renderDonePhone(donePage.data)}

  <div class="side">
    <h2>其他状态预览</h2>
    <div class="side-card">
      <div class="side-label">领奖弹层（全部放对后）</div>
      <div class="pp-modal" style="width:100%;padding:22px 18px 18px;">
        <div class="pp-modal-emoji" style="font-size:42px">🎉</div>
        <div class="pp-modal-title" style="font-size:19px">拼图完成！</div>
        <div class="pp-modal-reward" style="margin-top:12px;padding:9px 10px;">
          <div class="pp-modal-icon">👑</div>
          <div class="pp-modal-name" style="font-size:13px">专属称号「拼图大师」</div>
        </div>
        <div class="pp-modal-coins" style="font-size:15px;margin-top:9px">+150 金币</div>
        <div class="pp-modal-note" style="font-size:10px">奖励已发放，可在「我的」里查看 / 佩戴</div>
        <div class="pp-primary" style="margin-top:14px;padding:11px 16px;font-size:13px">开心收下</div>
      </div>
    </div>
    <div class="side-card">
      <div class="side-label">我的页 · 拼图入口</div>
      <div class="pze-card" style="margin-top:0">
        <div class="pze-icon">🧩</div>
        <div class="pze-main">
          <div class="pze-title">章节拼图</div>
          <div class="pze-sub">已集齐 27/33 块碎片 · 1/3 幅已拼好</div>
        </div>
        <div class="pze-btn">去拼图 ›</div>
      </div>
    </div>
    <div class="side-card">
      <div class="side-label">结算页 · 首次通关奖励</div>
      <div class="puzzle-gain" style="animation:none;margin-top:0">
        <span class="pg-emoji">🧩</span>
        <div class="pg-main">
          <div class="pg-line"><span class="pg-plus">+3</span><span class="pg-label">拼图碎片</span></div>
          <div class="pg-note">CH1-Python基础 · 已收集 6/12 块碎片</div>
        </div>
        <div class="pg-go">去拼图 ›</div>
      </div>
    </div>
  </div>
</body>
</html>`
}

function renderPlayPhone(d) {
  const tiles = d.tiles
    .map((t) => {
      const cls =
        'pp-slot' +
        (t.placed ? ' filled' : '') +
        (d.wrongNo === t.no ? ' wrong' : '') +
        (d.selected >= 0 && !t.placed ? ' aim' : '')
      const inner = t.placed
        ? '<div class="pp-tile" style="' + tileStyle(d, t.bgX, t.bgY) + '"></div>'
        : '<div class="pp-hole">' + (t.no + 1) + '</div>'
      return '<div class="' + cls + '" style="width:' + d.slotW + ';height:' + d.slotH + '">' + inner + '</div>'
    })
    .join('')

  const tray = d.tray
    .map(
      (t) =>
        '<div class="pp-chip' + (d.selected === t.no ? ' on' : '') + '">' +
          '<div class="pp-chip-art" style="' + tileStyle(d, t.bgX, t.bgY) + '"></div>' +
        '</div>'
    )
    .join('')

  return `
  <div class="phone-wrap">
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">拼图挑战</div>
      <div class="page pp-root">
        <div class="pp-head">
          <div class="pp-back">‹</div>
          <div class="pp-head-main">
            <div class="pp-head-title">第 ${d.order} 章 · ${d.title}</div>
            <div class="pp-head-sub">把碎片放回属于它的位置</div>
          </div>
          <div class="pp-chip-count" style="color:${d.color}">${d.collected}/${d.total}</div>
        </div>
        <div class="pp-stage">
          <div class="pp-guide">先点下方碎片选中，再点拼图板上的空位；放对了会固定住</div>
          <div class="pp-board-grid">${tiles}</div>
          <div class="pp-placed">已拼好 ${d.placedCount}/${d.total} 块</div>
          <div class="pp-tray-title">碎片托盘（${d.tray.length} 块待拼）</div>
          <div class="pp-tray">${tray}</div>
          <div class="pp-reward-line pp-reward-line-center">
            <span class="pp-reward-emoji">${d.reward.emoji}</span>
            <span>完成奖励：${d.rewardText}</span>
          </div>
        </div>
      </div>
    </div>
    <div class="phone-cap">② 拼图玩法页：已放好 2 块，托盘里选中 1 块</div>
  </div>`
}

function renderDonePhone(d) {
  return `
  <div class="phone-wrap">
    <div class="phone">
      <div class="fake-status"><span>9:41</span><span>●●●</span></div>
      <div class="fake-nav">拼图挑战</div>
      <div class="page pp-root">
        <div class="pp-head">
          <div class="pp-back">‹</div>
          <div class="pp-head-main">
            <div class="pp-head-title">第 ${d.order} 章 · ${d.title}</div>
            <div class="pp-head-sub">这幅拼图已经完成啦</div>
          </div>
          <div class="pp-chip-count" style="color:${d.color}">${d.collected}/${d.total}</div>
        </div>
        <div class="pp-card">
          <div class="pp-done-head">🎉 拼图完成</div>
          <div class="pp-board-wrap">
            <div class="pp-board" style="${boardStyle(d.board)}"></div>
          </div>
          <div class="pp-reward-box">
            <div class="pp-reward-box-icon">${d.reward.emoji}</div>
            <div class="pp-reward-box-main">
              <div class="pp-reward-box-title">完成奖励</div>
              <div class="pp-reward-box-text">${d.rewardText}</div>
            </div>
            <div class="pp-reward-box-state" style="color:${d.color}">已领取</div>
          </div>
          <div class="pp-done-note">${d.reward.hint || '奖励已发放到账号'}，可在「我的」里查看与佩戴</div>
          <div class="pp-primary pp-primary-wide">返回拼图列表</div>
          <div class="pp-ghost">回本章看看</div>
        </div>
      </div>
    </div>
    <div class="phone-cap">③ 已完成：金边成品 + 奖励已领取</div>
  </div>`
}
