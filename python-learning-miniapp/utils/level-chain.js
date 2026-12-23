// 关卡顺序缓存：章节页 / 首页把当前这一串关卡（id、标题、下一关）记下来。
//
// 结算页点「下一关」时只知道下一关的 id，如果不再带一次「下一关的下一关」，
// 答到第二关后按钮就没了。所以统一由这里记住相邻关系，各页面跳转时来查。
// 小程序里 require 的模块是单例，页面之间共享同一份数据。

let chain = {}

function set(list) {
  const next = {}
  const arr = list || []
  arr.forEach((item, i) => {
    const following = arr[i + 1]
    next[item.id] = {
      nextId: following ? following.id : '',
      title: item.title || '',
    }
  })
  chain = next
}

function nextOf(id) {
  return chain[id] || null
}

module.exports = { set, nextOf }
