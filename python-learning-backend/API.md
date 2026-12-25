# API 接口文档

多邻国风格 Python 学习微信小程序 · 后端接口

- Base URL：`http://127.0.0.1:8001`（本地开发）
- 交互式调试：http://127.0.0.1:8001/docs
- 认证方式：`Authorization: Bearer <token>`（登录接口返回）
- 数据格式：请求/响应均为 `application/json`

---

## 目录

| # | 接口 | 说明 | 鉴权 |
|---|------|------|------|
| 1 | [POST /auth/wx-login](#1-post-authwx-login) | 微信登录 | 否 |
| 2 | [POST /auth/mock-login](#2-post-authmock-login) | Mock 登录（调试用） | 否 |
| 3 | [GET /health](#3-get-health) | 健康检查 | 否 |
| 4 | [GET /courses](#4-get-courses) | 课程/单元/关卡树 | ✅ |
| 5 | [GET /levels/{level_id}/questions](#5-get-levelslevel_idquestions) | 关卡题目 | ✅ |
| 6 | [POST /answers](#6-post-answers) | 答题上报 | ✅ |
| 7 | [POST /progress/levels/{level_id}/complete](#7-post-progresslevelslevel_idcomplete) | 结算本关 | ✅ |
| 8 | [GET /progress/levels/{level_id}](#8-get-progresslevelslevel_id) | 查询本关进度 | ✅ |
| 9 | [GET /profile/stats](#9-get-profilestats) | 个人统计（通关数/正确率/学习天数） | ✅ |
| 10 | [GET /profile/wrong-questions](#10-get-profilewrong-questions) | 错题列表 | ✅ |
| 11 | [GET /leaderboard](#11-get-leaderboard) | 排行榜（闯关/等级/打卡/小组四张榜） | ✅ |
| 12 | [GET /profile/frames](#12-get-profileframes) | 头像框列表（解锁状态） | ✅ |
| 13 | [POST /profile/frame](#13-post-profileframe) | 切换佩戴头像框 | ✅ |
| 14 | [GET /profile/skins](#14-get-profileskins) | 皮肤列表（解锁状态） | ✅ |
| 15 | [POST /profile/skin](#15-post-profileskin) | 换皮肤 | ✅ |
| 16 | [GET /shop](#16-get-shop) | 商店：金币/商品/签到/库存 | ✅ |
| 17 | [POST /shop/buy](#17-post-shopbuy) | 兑换商品 | ✅ |
| 18 | [POST /shop/title](#18-post-shoptitle) | 佩戴/摘下称号 | ✅ |
| 19 | [POST /shop/use](#19-post-shopuse) | 消耗一张道具 | ✅ |
| 20 | [GET/POST /shop/checkin](#20-getpost-shopcheckin) | 每日连签 | ✅ |
| 21 | [GET /titles](#21-get-titles) | 称号图鉴（拥有/佩戴/来源） | ✅ |
| 22 | [POST /titles/equip](#22-post-titlesequip) | 佩戴/摘下称号 | ✅ |
| 23 | [GET /achievements](#23-get-achievements) | 成就徽章墙（自动结算） | ✅ |
| 24 | [GET /tasks](#24-get-tasks) | 每日任务 + 里程碑 + 小组任务 | ✅ |
| 25 | [POST /tasks/claim](#25-post-tasksclaim) | 领取每日奖励 | ✅ |
| 26 | [POST /tasks/group/claim](#26-post-tasksgroupclaim) | 领取小组共同任务奖励 | ✅ |
| 27 | [GET /puzzles](#27-get-puzzles) | 章节拼图总览（排版 / 碎片 / 奖励） | ✅ |
| 28 | [POST /puzzles/{unit_id}/complete](#28-post-puzzlesunit_idcomplete) | 拼图拼好后领奖（金币 + 专属外观） | ✅ |

通用错误码：`401` 未带 token 或 token 失效 · `404` 资源不存在 · `422` 参数校验失败

---

## 1. `POST /auth/wx-login`

微信小程序登录。前端 `wx.login()` 拿到 `code` 后调用，后端换 openid 并签发 JWT。

- `.env` 未配置 `WX_APPID`/`WX_SECRET` 时自动降级 mock：直接用 code 当 openid（方便本地联调）
- 配置后走微信官方 `jscode2session`

**请求体**

```json
{
  "code": "string  // wx.login() 返回的临时凭证"
}
```

**响应 200**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user_id": 1,
  "nickname": null,
  "avatar_url": null
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| token | string | JWT，有效期默认 7 天（`ACCESS_TOKEN_EXPIRE_MINUTES`） |
| user_id | int | 用户 ID |
| nickname | string \| null | 昵称（新用户为 null） |
| avatar_url | string \| null | 头像 |

**错误**：`400` 微信换 openid 失败（返回 errmsg）

---

## 2. `POST /auth/mock-login`

调试用的假登录，只传昵称即可创建/复用用户，不走微信。

**请求体**

```json
{ "nickname": "小明" }
```

**响应 200**：同 wx-login。

---

## 3. `GET /health`

健康检查。

**响应 200**

```json
{ "status": "ok", "database": "sqlite" }
```

---

## 4. `GET /courses`

课程列表：返回所有课程，内嵌单元与关卡（用于首页地图）。

**请求头**：`Authorization: Bearer <token>`

**响应 200**（数组）

```json
[
  {
    "id": 1,
    "title": "Python 入门",
    "description": "从零开始学 Python",
    "order_index": 1,
    "units": [
      {
        "id": 1,
        "title": "基础语法",
        "description": "变量、数据类型",
        "order_index": 1,
        "levels": [
          { "id": 1, "title": "第1关：变量", "order_index": 1 },
          { "id": 2, "title": "第2关：字符串", "order_index": 2 }
        ]
      }
    ]
  }
]
```

---

## 5. `GET /levels/{level_id}/questions`

获取某关卡全部题目。**不返回正确答案**，防止作弊。

**路径参数**

| 参数 | 类型 | 说明 |
|------|------|------|
| level_id | int | 关卡 ID |

**响应 200**（数组）

```json
[
  {
    "id": 1,
    "level_id": 1,
    "question_type": "choice",
    "stem": "下列哪个是合法的 Python 变量名？",
    "options": ["2name", "my_var", "class", "my-var"],
    "code": "name = \"小P\"\nprint(name)",
    "order_index": 1
  }
]
```

| 字段 | 类型 | 说明 |
|------|------|------|
| question_type | string | 题型：`single_choice` / `multi_choice` / `true_false` / `fill_blank` / `code_fill` |
| stem | string | 题干 |
| options | string[] | 选项数组（顺序即 A/B/C/D） |
| code | string \| null | 代码实验室逐行演示用的只读源码，**不含正确答案**；352 题中 185 题附带（含 5 道 pandas 只读题） |

**错误**：`404` 关卡不存在

---

## 6. `POST /answers`

上报单题作答，立即返回判分结果与解析。

**请求体**

```json
{
  "question_id": 1,
  "user_answer": "B",
  "duration_ms": 1500
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| question_id | int | ✅ | 题目 ID |
| user_answer | string | ✅ | 选项字母，如 `"A"`、`"B"`（大小写不敏感） |
| duration_ms | int | 否 | 作答耗时（毫秒） |

**响应 200**

```json
{
  "question_id": 1,
  "is_correct": true,
  "correct_answer": "B",
  "explanation": "变量名不能以数字开头，不能用关键字(class)，不能含连字符。"
}
```

**错误**：`404` 题目不存在

---

## 7. `POST /progress/levels/{level_id}/complete`

答完本关全部题目后调用，结算得分、星级并落库。

- 计分规则：按 question_id 去重，取每题**最新一次**作答判定对错
- `score = 答对题数 / 总题数 × 100`（保留 2 位小数）
- `is_completed = true` 当且仅当本次全部答对

**星级规则**（后端唯一实现：`app/core/scoring.py`）

| 本次正确率 | 星级 |
|---|---|
| 全部答对 | ⭐⭐⭐ 3 |
| ≥ 2/3 但未全对 | ⭐⭐ 2 |
| ≥ 1/3 但 < 2/3 | ⭐ 1 |
| < 1/3 | 0 |

> 判定全部用整数比较（`correct * 3 >= total * 2` 等），避免 1/3、2/3 的浮点误差。
> 星级与通关状态**只升不降**：重玩答差了不会丢掉已拿到的星星，`best_stars` / `best_score` 记历史最佳。

**请求体**：无（body 留空）

**响应 200**

```json
{
  "level_id": 1,
  "score": 100.0,
  "is_completed": true,
  "correct_count": 3,
  "total_count": 3,
  "attempts": 1,
  "stars": 3,
  "best_stars": 3,
  "best_score": 100.0,
  "level_completed": true,
  "stars_hint": "",
  "exp_gained": 185,
  "exp_clear_bonus": 140,
  "exp_explore_bonus": 45,
  "exp_first_clear": true,
  "exp_total": 185,
  "level": 2,
  "level_title": "学徒",
  "prev_level": 1,
  "level_up": true,
  "frames_unlocked": [
    { "id": "f2", "name": "银纹环", "min_level": 2, "accent": "#9AA7B8", "emoji": "🥈" }
  ],
  "exp_in_level": 65,
  "exp_need": 232,
  "exp_percent": 28.02,
  "is_max_level": false,
  "max_level": 30,
  "tier": "iron",
  "tier_name": "黑铁",
  "tier_color": "#6E7B8B",
  "tier_light": "#EFF2F5",
  "tier_desc": "刚起步，先把手感磨出来",
  "tier_index": 2,
  "tier_roman": "Ⅳ",
  "tier_levels_left": 3,
  "next_tier_name": "青铜",
  "tier_up": false,
  "prev_tier_name": "黑铁",
  "puzzle_earned": true,
  "puzzle_pieces": 3,
  "puzzle_piece_nos": [2, 5, 9],
  "puzzle_title": "CH1-Python基础",
  "puzzle_unit_id": 1,
  "puzzle_collected": 3,
  "puzzle_total": 12,
  "puzzle_complete": false
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| score | float | 本次得分 0-100 |
| is_completed | bool | 本次是否全对 |
| correct_count | int | 答对题数（按题去重） |
| total_count | int | 本关总题数 |
| attempts | int | 本关累计挑战次数 |
| stars | int | **本次**获得星级 0-3 |
| best_stars | int | 历史最佳星级（只升不降） |
| best_score | float | 历史最高分 |
| level_completed | bool | 该关是否已通关过（含之前） |
| stars_hint | string | 「再答对 N 题就能多拿 1 颗星」，满星时为空 |
| exp_gained | int | 本次获得的经验；重复闯关或未答完时为 0 |
| exp_clear_bonus | int | 其中：通关奖励（`50 + 星级 × 30`） |
| exp_explore_bonus | int | 其中：探索奖励（`答对题数 × 15`） |
| exp_first_clear | bool | 本次是否为「首次有效闯关」（决定是否发经验） |
| exp_total | int | 结算后的累计经验 |
| level | int | 结算后的等级 |
| level_title | string | 等级称号：段位 + 段内小级，如「黑铁 Ⅳ」；满级为「最强王者」 |
| prev_level | int | 结算前的等级 |
| level_up | bool | 本次是否升级 |
| frames_unlocked | array | 本次升级新解锁的头像框（结构同头像框列表） |
| skins_unlocked | array | 本次升级新解锁的皮肤（仅等级解锁款，含 id/name/emoji/rarity/light） |
| exp_in_level | int | 当前等级内已累计经验 |
| exp_need | int | 当前等级升到下一级所需经验 |
| exp_percent | float | 当前等级进度百分比，前端直接用来画经验条 |
| is_max_level / max_level | bool / int | 是否已满级 / 等级上限（30） |
| tier / tier_name | string | 段位 id / 段位名（iron/黑铁、bronze/青铜…） |
| tier_color / tier_light | string | 段位主色 / 浅色底，前端直接用 |
| tier_desc | string | 段位一句话文案 |
| tier_index / tier_roman | int / string | 段内第几级（1-5）/ 对应罗马数字（Ⅴ→Ⅰ） |
| tier_levels_left / next_tier_name | int / string | 还差几级晋级 / 下一段位名 |
| tier_up / prev_tier_name | bool / string | 本次是否跨段 / 跨段前的段位名 |
| puzzle_earned | bool | 本次是否攒到新碎片（仅**首次通关**本关可能为 `true`；关卡多的章节有的关本次 +0 块时为 `false`） |
| puzzle_pieces | int | 本次攒到几块碎片（随机不重复；关卡少时每关 2~4 块，关卡多时多为 1 块、偶尔 0 块；老用户首次触发时可能一次补齐多关） |
| puzzle_piece_nos | array[int] | 本次获得的碎片编号（0 起、行优先对应拼图块位置） |
| puzzle_title | string | 所属章节名 |
| puzzle_unit_id | int | 所属章节（单元）id，前端「去拼图」用它定位到本章；重复通关等非首次通关返回 `0` |
| puzzle_collected / puzzle_total | int | 本章已收集 / 总碎片数（重复通关返回 `0`） |
| puzzle_complete | bool | 本次通关后本章碎片是否已**集齐**（集齐后要去拼图页亲手拼好才领奖） |

**拼图规则**（`app/core/puzzle.py`）：每章一幅专属拼图，**每幅最多 16 块**。关卡少（1~8 关）一关发多块（1 关 2×2=4 块每关 4 块 / 2 关 4×2=8 块每关 4 块 / 3 关 3×3=9 块每关 3 块 / 4 关 4×3=12 块每关 3 块 / 5~8 关 n×2 每关 2 块）；关卡多（≥9 关）封顶 16 块、**完成多关才攒 1 块**（9 关 3×3 / 10~11 关 5×2 / 12~14 关 4×3 / 15 关 5×3 / 16 关及以上 4×4）。每关首次通关按进度随机从**该章尚未拥有的编号**里抽碎片发放（落库 `user_puzzle_pieces`，绝不重复）：已攒碎片数 = `min(块数, (已通关数 × 块数 + 关卡数/2) // 关卡数)`，本次新增 = 通关前后差值（关卡多时单关可能为 0 块）。已通关关卡的老进度在首次访问 `/puzzles` 或结算时自动补齐随机碎片，块数比历史记录少时自动清理越界碎片编号。重复通关 / 未通关时所有拼图字段为默认值（`0 / [] / false`），前端据此隐藏碎片条；首次通关但本关 +0 块时仍带 `puzzle_unit_id / puzzle_total>0`，前端显示累计进度但不显示「+0」。碎片集齐后需去拼图玩法页亲手拼好，调第 28 节接口领奖。

**经验规则**（后端唯一实现：`app/core/leveling.py`）

| 项目 | 规则 |
|---|---|
| 发放条件 | **首次**把本关每道题都答完，且至少答对 1 题 |
| 通关奖励 | `50 + 星级 × 30` → 0★ 50 / 1★ 80 / 2★ 110 / 3★ 140 |
| 探索奖励 | `答对题数 × 15` → 3 题全对 45 |
| 一关满分 | 140 + 45 = **185 EXP**（3 星全对） |
| 重复闯关 | 经验 +0（`exp_awarded` 标记为真后永不再发），星级与最高分照旧只升不降 |
| 0 分 | 不发经验，`exp_awarded` 保持为假，可以重打 |
| 升级曲线 | `need(lv) = 120 + 100×(lv-1) + 12×(lv-1)²`，上限 **Lv30** |
| 前几级门槛 | 120 / 232 / 368 / 528 / 712 / 920 / 1152 / 1408 … |
| 累计门槛 | Lv2 120 · Lv3 352 · Lv4 720 · Lv6 1960 · Lv9 5440 · Lv12 11440 |
| 段位 | 每段 5 级：黑铁 Lv1-5 / 青铜 6-10 / 白银 11-15 / 黄金 16-20 / 钻石 21-25 / 王者 26-30 |
| 段内小级 | Ⅴ → Ⅰ 递减（Ⅴ 刚进段、Ⅰ 即将晋级），满级 Lv30 显示「最强王者」 |
| 跨段 | 结算 `tier_up = true`，前端横幅由「升级」改为「晋级！黑铁 → 青铜」 |
| 头像框 | Lv1 素铁 / Lv1 银纹 / Lv1 樱粉 / Lv2 金纹 / Lv2 翡翠 / Lv2 星轨 / Lv2 寒霜 / Lv2 贝壳 / Lv3 传说之冠 / Lv3 星耀 / Lv3 赤霄 / Lv3 蝶影 / Lv3 流星 / Lv3 羽落（14 个等级款）+ 任务奖励「任务之星」`f15` + 第 1 章拼图奖励「拼图新星」`f16`（2 个 `unlock_type="reward"`，不看等级、不在商店出售） |

**错误**：`404` 关卡不存在

---

## 8. `GET /progress/levels/{level_id}`

查询当前用户在某关卡的进度。

**响应 200**

```json
{
  "id": 1,
  "user_id": 2,
  "level_id": 1,
  "is_completed": true,
  "score": 100.0,
  "stars": 3,
  "best_score": 100.0,
  "attempts": 1
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| score | float | 最近一次得分 |
| stars | int | 历史最佳星级 0-3（闯关海图岛上的星星） |
| best_score | float | 历史最高分 |

> 未产生进度时返回默认值：`id=null, is_completed=false, score=0, stars=0, best_score=0, attempts=0`

---

## 9. `GET /profile/stats`

个人主页统计。题目维度的数据**按每题最新一次作答去重**，与结算接口口径一致。

**响应 200**

```json
{
  "user_id": 1,
  "nickname": null,
  "avatar_url": null,
  "total_levels": 2,
  "completed_levels": 1,
  "progress_percent": 50.0,
  "avg_score": 100.0,
  "total_stars": 3,
  "max_stars": 6,
  "total_questions": 6,
  "answered_count": 3,
  "correct_count": 2,
  "wrong_count": 1,
  "accuracy": 66.67,
  "total_answer_times": 5,
  "level_attempts": 2,
  "study_days": 1,
  "exp": 280,
  "level": 3,
  "level_title": "黑铁 Ⅲ",
  "exp_in_level": 18,
  "exp_need": 368,
  "exp_percent": 4.89,
  "exp_to_next": 350,
  "next_level_title": "黑铁 Ⅱ",
  "max_level": 30,
  "is_max_level": false,
  "tier": "iron",
  "tier_name": "黑铁",
  "tier_color": "#6E7B8B",
  "tier_light": "#EFF2F5",
  "tier_desc": "刚起步，先把手感磨出来",
  "tier_index": 3,
  "tier_roman": "Ⅲ",
  "tier_levels_left": 2,
  "next_tier_name": "青铜",
  "avatar_frame": "f2",
  "avatar_frame_name": "银纹环",
  "avatar_frame_accent": "#9AA7B8",
  "avatar_frame_emoji": "🥈",
  "skin": "ocean",
  "skin_name": "深海蓝",
  "skin_emoji": "🌊",
  "skin_dark": false,
  "skin_tokens": {
    "bg": "#F0F6FC", "glow": "rgba(28, 176, 246, 0.12)", "card": "#FFFFFF",
    "border": "#E2EEF8", "text": "#1F2D3D", "sub": "#5B7285", "muted": "#93A6B6",
    "line": "#E8F0F7", "track": "#E6EFF7", "primary": "#1CB0F6", "primary_dark": "#1489C4",
    "primary_soft": "#E6F5FE", "accent": "#17C3B2", "on_primary": "#FFFFFF",
    "hero_from": "#2AA9F0", "hero_to": "#0A4F86", "hero_text": "#FFFFFF",
    "hero_border": "rgba(255, 255, 255, 0.22)", "nav": "#0F7FD0", "nav_text": "#ffffff"
  },
  "skins": [
    { "id": "classic", "name": "原野绿", "dark": false, "rarity": "normal",
      "unlocked": true, "equipped": false, "unlock_hint": "已解锁", "min_level": 1 }
  ],
  "frames": [
    { "id": "f1", "name": "素铁环", "min_level": 1, "accent": "#6E7B8B", "emoji": "🥉",
      "unlocked": true, "equipped": false, "levels_left": 0 },
    { "id": "f2", "name": "银纹环", "min_level": 2, "accent": "#9AA7B8", "emoji": "🥈",
      "unlocked": true, "equipped": true, "levels_left": 0 },
    { "id": "f6", "name": "传说之冠", "min_level": 12, "accent": "#FF5C8A", "emoji": "👑",
      "unlocked": false, "equipped": false, "levels_left": 5 }
  ]
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| total_levels / completed_levels | int | 全部关卡数 / 已通关数 |
| progress_percent | float | 通关比例 0-100 |
| avg_score | float | 已挑战关卡的平均分（按各关历史最高分，无挑战时为 0） |
| total_stars | int | 已获得星星总数 |
| max_stars | int | 星星上限 = 关卡数 × 3（限定皮肤按它判断是否满星） |
| total_questions | int | 题库总题数 |
| answered_count | int | 已作答题数（按题去重） |
| correct_count | int | 最新作答为正确的题数 |
| wrong_count | int | 当前错题数 = answered − correct |
| accuracy | float | 正确率 = correct / answered × 100，**以已作答题为分母** |
| total_answer_times | int | 答题总次数（含重复作答） |
| level_attempts | int | 关卡挑战总次数 |
| study_days | int | 有作答记录的天数（按 UTC 日期去重） |
| exp / level | int | 累计经验 / 由经验推导的等级（等级不单独落库） |
| level_title | string | 等级称号（段位 + 小级，如「黑铁 Ⅲ」） |
| tier / tier_name / tier_color | string | 段位 id、名称、主色 |
| tier_index / tier_roman | int / string | 段内第几级 / 罗马数字 |
| tier_levels_left / next_tier_name | int / string | 还差几级晋级 / 下一段位名 |
| tier_desc / tier_light | string | 段位一句话 / 浅色底 |
| exp_in_level / exp_need | int | 本级已得经验 / 升级所需经验 |
| exp_percent | float | 本级进度百分比 |
| exp_to_next / next_level_title | int / string | 还差多少经验升级 / 下一级称号 |
| max_level / is_max_level | int / bool | 等级上限（30）/ 是否已满级 |
| avatar_frame | string | 当前佩戴的头像框 id |
| avatar_frame_name / accent / emoji | string | 当前头像框的名称、主色、角标 emoji |
| skin / skin_name / skin_emoji | string | 当前皮肤 id、名称、emoji |
| skin_dark | bool | 是否深色皮肤（前端据此决定文字/卡片是否反向） |
| skin_tokens | object | 当前皮肤的 21 个色板令牌，前端转成 CSS 变量套到页面根节点 |
| skins | array | 全部皮肤 + 解锁状态（结构同 `GET /profile/skins`） |
| frames | array | 全部头像框及解锁状态（`unlocked` / `equipped` / `levels_left` / `unlock_type` / `reward_hint` / `via`） |

---

## 10. `GET /profile/wrong-questions`

错题列表。**每题只看最新一次作答**，仍答错的才算错题；答对后自动移出列表。
返回结果包含 `correct_answer` 与 `explanation`（复习场景，允许看答案）。

**响应 200**（数组，按作答时间倒序）

```json
[
  {
    "question_id": 5,
    "level_id": 2,
    "level_title": "数据类型与字符串",
    "stem": "'py' + 'thon' 的结果是？",
    "options": ["'py thon'", "'python'", "'pyton'", "报错"],
    "correct_answer": "B",
    "explanation": "字符串用 + 拼接，'py' + 'thon' = 'python'。",
    "user_answer": "D",
    "answered_at": "2026-11-02T14:34:48.502400"
  }
]
```

> 订正方式：对同一 `question_id` 再调一次 `POST /answers` 并答对，该题即从错题列表消失。
> `answered_at` 为 **UTC** 时间，前端展示需要 +8 小时。

---

## 11. `GET /leaderboard`

排行榜总接口：**一次返回三张榜**，前端切 tab 不需要重新请求。

- `?limit=20`（1~100，默认 20）：每张榜返回多少名
- `*_me` 字段是「我的排名」，即使排在 `limit` 之外也会带上
- 并列时按用户 ID / 小组名兜底，保证多次请求顺序稳定

**三张榜的排序口径**

| 榜 | 主指标 | 并列时依次比较 |
|---|---|---|
| 闯关进度 `progress` | 已通关关卡数 | 星星数 → 各关最高分之和 → 用户 ID |
| 每日打卡 `checkin` | 打卡天数（有作答记录的 UTC 日期数） | 作答次数 → 用户 ID |
| 学习小组 `groups` | 组成员的各关最高分之和 | 组内星星数 → 小组名 |

> 没有填 `group_name` 的用户统一归到 `未分组`，保证小组榜覆盖所有人。

**响应 200**（节选）

```json
{
  "total_users": 15,
  "total_levels": 2,
  "total_groups": 5,
  "progress": [
    {
      "rank": 1,
      "user_id": 4,
      "nickname": "阿伟",
      "avatar_url": null,
      "completed_levels": 2,
      "total_levels": 2,
      "stars": 6,
      "score_sum": 200.0,
      "is_me": false
    }
  ],
  "progress_me": { "rank": 3, "user_id": 1, "nickname": "学习者 1", "completed_levels": 1, "total_levels": 2, "stars": 5, "score_sum": 166.67, "is_me": true },
  "checkin": [
    { "rank": 1, "user_id": 4, "nickname": "阿伟", "avatar_url": null, "study_days": 9, "answer_times": 9, "is_me": false }
  ],
  "checkin_me": null,
  "groups": [
    { "rank": 1, "group_name": "变量小分队", "member_count": 3, "total_score": 500.01, "total_stars": 15, "is_me": false }
  ],
  "groups_me": { "rank": 4, "group_name": "未分组", "member_count": 2, "total_score": 166.67, "total_stars": 5, "is_me": true }
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| total_users / total_levels / total_groups | int | 参与排名的用户数 / 关卡总数 / 小组数 |
| progress[].completed_levels | int | 已通关关卡数（主指标） |
| progress[].stars / score_sum | int / float | 星星总数 / 各关最高分之和（并列时用） |
| checkin[].study_days | int | 打卡天数（主指标） |
| checkin[].answer_times | int | 作答总次数（并列时用） |
| groups[].total_score | float | 组内成员各关最高分之和（主指标） |
| groups[].total_stars | int | 组内星星总数（并列时用） |
| is_me | bool | 是否是当前用户 / 当前用户所在小组 |

> 演示数据：`python -m app.seed_leaderboard` 会生成 12 位演示同学（4 个小组，含进度与打卡记录），
> 可重复执行，只会清理 `openid` 以 `demo_` 开头的账号。

---

## 12. `GET /profile/frames`

全部头像框与解锁状态，结构与 `/profile/stats` 里的 `frames` 一致。

**响应 200**

```json
[
  { "id": "f1", "name": "素铁环", "min_level": 1, "accent": "#6E7B8B", "emoji": "🥉",
    "unlocked": true, "equipped": true, "levels_left": 0 },
  { "id": "f4", "name": "翡翠环", "min_level": 4, "accent": "#22B573", "emoji": "💎",
    "unlocked": false, "equipped": false, "levels_left": 1 }
]
```

| 字段 | 类型 | 说明 |
|------|------|------|
| id / name | string | 头像框标识与名称 |
| min_level | int | 解锁所需等级 |
| accent / emoji | string | 主色、角标 emoji，前端直接用 |
| unlocked | bool | 是否已解锁（等级达标 / 已购买 / 已获奖励） |
| equipped | bool | 是否正在佩戴 |
| levels_left | int | 还差几级解锁，已解锁或奖励款为 0 |
| unlock_type | string | `level`（等级解锁）/ `reward`（奖励型，只能靠任务或拼图拿到） |
| reward_hint | string | 奖励型框的获取提示，如 `每日任务累计完成 7 天`、`完成第 1 章拼图`；等级款为空串 |
| via | string | 已解锁时的来源：`level` / `shop` / `reward`；未解锁为空串 |

---

## 13. `POST /profile/frame`

切换佩戴的头像框。**后端会校验等级**，不能靠改前端参数提前用上高级框。

**请求体**

```json
{ "frame_id": "f2" }
```

**响应 200**：返回更新后的头像框列表（结构同 `GET /profile/frames`），其中 `equipped=true` 为刚戴上的那个。

**错误**

| 状态码 | 说明 |
|---|---|
| 404 | 头像框不存在 |
| 403 | 等级不足，`detail` 形如「达到 Lv4 才能解锁「翡翠环」」 |

---

## 14. `GET /profile/skins`

全部皮肤与解锁状态。前端「皮肤图鉴」页直接渲染这个列表，不用自己判断解锁条件。

**响应 200**

```json
[
  {
    "id": "ocean",
    "name": "深海蓝",
    "subtitle": "Lv2 解锁 · 冷静专注",
    "desc": "蓝青渐变像下潜到海底，适合晚上安静地推关卡。",
    "emoji": "🌊",
    "dark": false,
    "tags": ["专注", "清爽"],
    "unlock_type": "level",
    "min_level": 2,
    "rarity": "normal",
    "rarity_name": "普通",
    "rarity_color": "#8A94A6",
    "rarity_light": "#F2F4F7",
    "tokens": {
      "bg": "#F0F6FC", "glow": "rgba(28, 176, 246, 0.12)", "card": "#FFFFFF",
      "border": "#E2EEF8", "text": "#1F2D3D", "sub": "#5B7285", "muted": "#93A6B6",
      "line": "#E8F0F7", "track": "#E6EFF7", "primary": "#1CB0F6",
      "primary_dark": "#1489C4", "primary_soft": "#E6F5FE", "accent": "#17C3B2",
      "on_primary": "#FFFFFF", "hero_from": "#2AA9F0", "hero_to": "#0A4F86",
      "hero_text": "#FFFFFF", "hero_border": "rgba(255, 255, 255, 0.22)",
      "nav": "#0F7FD0", "nav_text": "#ffffff"
    },
    "unlocked": true,
    "equipped": false,
    "unlock_hint": "已解锁",
    "levels_left": 0
  }
]
```

| 字段 | 类型 | 说明 |
|------|------|------|
| id / name / emoji | string | 皮肤标识、名称、图标 |
| subtitle / desc | string | 一句话副标题 / 图鉴里的描述 |
| dark | bool | 深色皮肤（卡片与文字一起反向） |
| tags | array | 风格标签，前端显示成小圆角标签 |
| unlock_type | string | `level`（等级解锁）/ `full_stars`（全部关卡 3 星） |
| min_level | int | 等级解锁所需等级（`full_stars` 时仍返回，供排序用） |
| rarity / rarity_name / rarity_color / rarity_light | string | 稀有度 id、中文名、主色、浅底 |
| tokens | object | 21 个色板令牌（见下方说明） |
| unlocked | bool | 当前是否已解锁（后端按等级与星星算好） |
| equipped | bool | 是否正在使用 |
| unlock_hint | string | 已算好的一句话，如「Lv6 解锁 · 还差 3 级」「已获 4/6 星」 |
| levels_left | int | 等级款还差几级；成就款恒为 0 |

**色板令牌（tokens）**

| 令牌 | 用途 |
|---|---|
| `bg` / `glow` | 页面底色 / 顶部氛围光（半透明） |
| `card` / `card_grad` / `border` / `line` | 卡片纯色底、卡片渐变底（有则优先，前端 `var(--sk-card-grad, var(--sk-card))`）、描边、分割线 |
| `text` / `sub` / `muted` | 正文、次要文字、更淡的说明文字 |
| `track` | 进度条槽底色 |
| `primary` / `primary_dark` / `primary_soft` / `on_primary` | 主色、主色暗调（立体投影）、主色浅底、主色上的文字 |
| `accent` | 强调色（星星、气泡、特殊标记） |
| `hero_from` / `hero_to` / `hero_text` / `hero_border` | 顶部 hero 渐变起止色、hero 文字、hero 描边 |
| `nav` / `nav_text` | 导航栏底色与文字（`nav_text` 只有 `#ffffff` / `#000000`） |

---

## 15. `POST /profile/skin`

换皮肤。**后端校验解锁状态**，前端改参数也拿不到没解锁的皮肤。

**请求体**

```json
{ "skin_id": "ocean" }
```

**响应 200**：返回更新后的皮肤列表（结构同 `GET /profile/skins`），其中 `equipped=true` 为刚换上的那套。

**错误**

| 状态码 | 说明 |
|---|---|
| 404 | 皮肤不存在 |
| 403 | 未解锁。等级款：`达到 Lv6 才能解锁「羊皮卷」`；限定款：`「极光」需要全部关卡 3 星通关（当前 4/6 星）` |

**皮肤一览（`app/core/skins.py`）**

| 皮肤 | 稀有度 | 解锁 | 深色 |
|---|---|---|---|
| 原野绿 `classic` | 普通 | Lv1（默认） | 否 |
| 深海蓝 `ocean` | 普通 | Lv2 | 否 |
| 樱花粉 `sakura` | 稀有 | Lv2 | 否 |
| 羊皮卷 `parchment` | 稀有 | Lv3 | 否 |
| 极光 `aurora` | 限定 | 全部关卡 3 星 | 否 |
| 赛博夜 `cyber` | 史诗 | Lv3 | 是 |
| 曜金 `royal` | 传说 | Lv3 | 是 |
| 抹茶奶绿 `matcha` | 普通 | Lv1 | 否 |
| 蜜桃乌龙 `peach` | 稀有 | Lv2 | 否 |
| 紫雾 `lavender` | 稀有 | Lv2 | 否 |
| 冰川 `glacier` | 稀有 | Lv3 | 否 |
| 墨夜 `ink` | 史诗 | Lv3 | 是 |
| 星云 `nebula` | 传说 | Lv3 | 是 |
| 落日远征 `quest` | 限定 | 每日任务累计完成 14 天（奖励型，不在商店） | 否 |
| 拼图·深海蓝 `puzzle_ocean` | 限定 | 完成第 2 章拼图获得（奖励型，不在商店） | 否 |

---

## 16. `GET /shop`

商店首页：金币余额、全部商品、签到状态、库存，一次拉齐。前端只按 `owned / equipped / affordable` 画按钮，不再自己判断。

**请求**
```
GET /shop
Authorization: Bearer <token>
```

**响应**
```json
{
  "coins": 1000,
  "items": [
    {
      "id": "frame:f3",
      "kind": "frame",
      "kind_name": "头像框",
      "ref": "f3",
      "name": "金纹环",
      "emoji": "🥇",
      "desc": "头像外圈的一枚渐变色环",
      "detail": "等级解锁：Lv2",
      "price": 1,
      "color": "#F5B400",
      "color2": "#D18F00",
      "stackable": false,
      "owned": true,
      "owned_count": 0,
      "equipped": false,
      "unlock_hint": "已拥有",
      "via": "level",
      "affordable": true
    }
  ],
  "checkin": {
    "can_checkin": true,
    "streak": 3,
    "next_streak": 4,
    "broken": false,
    "gap_days": 0,
    "last_date": "2026-11-29",
    "today": "2026-11-30",
    "today_reward": 5,
    "cycle": 7
  },
  "inventory": { "revive": 2, "streak": 0 },
  "titles": [{ "id": "newbie", "name": "新手村之光", "emoji": "🌱", "color": "#58CC02" }],
  "title": "newbie",
  "title_name": "新手村之光",
  "title_emoji": "🌱",
  "title_color": "#58CC02"
}
```

**商品构成（共 41 件，售价统一 1 金币）**

| kind | 数量 | 来源 | 能否重复买 |
|---|---|---|---|
| `consumable` | 2 | 复活卡 / 续签卡 | ✅ 按张累加 |
| `title` | 12 | `app/core/shop.py` 的 `TITLES` | ❌ |
| `frame` | 14 | `app/core/leveling.py` 的 `AVATAR_FRAMES` | ❌ |
| `skin` | 13 | `app/core/skins.py` 的 `SKINS` | ❌ |

`owned` 对装饰类表示「已拥有」，包含两种来源：等级/满星本来就能拿的（`via=level|stars`），和商店买到的（`via=shop`）。已经能用的商品不允许再买。

---

## 17. `POST /shop/buy`

兑换商品。扣金币与入库在同一个事务里。

**请求**
```json
{ "item_id": "title:newbie" }
```

**响应**
```json
{
  "message": "已兑换「新手村之光」",
  "coins": 999,
  "item": { "id": "title:newbie", "owned": true, "...": "同 /shop 单项" },
  "inventory": { "revive": 2, "streak": 0 }
}
```

**错误**
- `400` `「XXX」已经拥有了`（装饰类重复购买，或本身已通过等级解锁）
- `400` `金币不足，还差 N 枚`
- `404` 商品不存在

---

## 18. `POST /shop/title`

佩戴称号。只能戴买过的；`title_id` 传空串表示摘下。

**请求**
```json
{ "title_id": "newbie" }
```

**响应**
```json
{
  "title": "newbie",
  "title_name": "新手村之光",
  "title_emoji": "🌱",
  "title_color": "#58CC02",
  "titles": [{ "id": "newbie", "name": "新手村之光", "emoji": "🌱", "color": "#58CC02" }]
}
```

**错误**：`403` 没买过 · `404` 称号不存在

---

## 19. `POST /shop/use`

消耗一张道具。目前用于答题页「答错后重答一次」。

**请求**
```json
{ "item_id": "item:revive" }
```

**响应**
```json
{ "message": "已使用「复活卡」", "item_id": "item:revive", "inventory": { "revive": 1 } }
```

**错误**：`400` `没有「复活卡」了` · `404` 道具不存在

> 服务端不校验「这张卡能不能在这一题用」——是否该出现复活按钮由前端按题目状态决定（每题限一次）。

---

## 20. `GET/POST /shop/checkin`

**查询（GET /shop/checkin）**
```json
{
  "can_checkin": true, "streak": 3, "next_streak": 4,
  "broken": false, "gap_days": 0,
  "last_date": "2026-11-29", "today": "2026-11-30",
  "today_reward": 5, "cycle": 7
}
```

**签到（POST /shop/checkin）**
```json
{ "use_streak_card": false }
```
```json
{
  "message": "连签第 1 天，+2 金币",
  "coins": 1002,
  "coins_gained": 2,
  "streak": 1,
  "used_streak_card": false,
  "state": { "can_checkin": false, "...": "同上" }
}
```

- 昨天签过 → 连签 +1；隔了不止一天 → `broken=true`，连签从 1 重来
- `broken` 且 `use_streak_card=true` 时消耗一张续签卡，把连签接上（`旧连签 + 1`）
- 同一天重复调用返回 `400` `今天已经签过了，明天再来`

**金币规则（`app/core/economy.py`）**

| 来源 | 规则 |
|---|---|
| 首次通关 | `5 + 星级 × 2`（3 星 = 11） |
| 重复通关 | `0`（每关只发一次） |
| 每日首签 | `2 + min(连签-1, 3)`（第 4 天起固定 5） |
| 连签满 7 天 | 额外 `+10`（第 14/21 天同理） |

闯关金币和经验同一口径：**每关只发一次**，重复挑战既不涨经验也不给金币，只有挑战次数与最高分/星级会更新。
后端用 `user_progress.coins_awarded` 记录发放状态（老数据在老库升级时按 `exp_awarded` 对齐一次）。
想赚金币只能去打没打过的关卡或签到——避免反复刷最简单的一关无限攒币。
结算接口的 `coins_gained / coins_first_clear / coins_total` 会带回给结算页，`coins_first_clear=false` 时前端显示「本关金币已领取」。

---

## 27. `GET /puzzles`

章节拼图总览：每章一幅专属插画拼图，返回排版（列/行/块数）、已收集的碎片编号（随机发放，落库 `user_puzzle_pieces`）、待拼 / 已完成状态与完成奖励。

- **专属插画**：`style` 按章节顺序依次取 `snake`（青蛇草地）/ `ocean`（鲸鱼列表）/ `strings`（星夜字符串），`color` 为该章主色
- **排版**（每幅最多 16 块；`cols × rows = piece_count`）：
  - 关卡少（1~8 关）一关发多块：1 关 `2×2 = 4`（每关 4 块）；2 关 `4×2 = 8`（每关 4 块）；3 关 `3×3 = 9`（每关 3 块）；4 关 `4×3 = 12`（每关 3 块）；5~8 关 `n×2`（每关 2 块：10 / 12 / 14 / 16）
  - 关卡多（≥9 关）封顶 16 块、完成多关才攒 1 块：9 关 `3×3 = 9`（每关 1 块）；10~11 关 `5×2 = 10`；12~14 关 `4×3 = 12`；15 关 `5×3 = 15`；16 关及以上 `4×4 = 16`（17 关起 `levels_per_piece=2`，33 关起 `=3`…）
  - 例：新手村 14 关 → `4×3 = 12` 块、`pieces_per_level=1`、`levels_per_piece=2`，各关 `pieces` 为 `[1,1,1,0,1,1,1,1,1,1,0,1,1,1]`（第 4、11 关要连过 2 关才攒到 1 块）
- **碎片**：`pieces` 是已收集的碎片编号（0 起、行优先，`piece = row * cols + col`）；每关首次通关按 `earned_pieces = min(piece_count, (已通关数 × piece_count + level_count/2) // level_count)` 的进度随机发**本次新增**的块数（从尚未拥有的编号里抽，不重复）；`levels[].pieces` = 该关首次通关本次可攒到的块数（可能为 0）
- **老用户**：`GET /puzzles` 时按 `earned_pieces` 自动补齐随机碎片（补发也只从未拥有的编号里抽，不重复），不会丢进度；拼图块数比历史记录少时（如新手村旧 28 块 → 12 块）自动清掉 `piece_no >= piece_count` 的越界旧碎片
- **三态**：
  - `collected_count < piece_count`：收集中（`ready=false, complete=false`）
  - `collected_count == piece_count` 且未拼好：待拼（`ready=true, complete=false`）
  - 已在拼图页拼好并领奖：已完成（`ready=false, complete=true`，`reward.claimed=true`）
- **奖励**：`reward` 描述本章完成奖励（`coins / kind / ref / name / emoji / label / hint / claimed / owned`）；完成奖励在 `POST /puzzles/{unit_id}/complete` 领取
- **下一关**：`next_level` 是本章第一个还没通关的关卡（全部通关为 `null`）

**响应 200**

```json
{
  "total": 4,
  "completed": 1,
  "ready": 1,
  "total_pieces": 45,
  "collected_pieces": 30,
  "percent": 67,
  "puzzles": [
    {
      "unit_id": 1,
      "title": "CH1-Python基础",
      "description": "基础语法与输入输出",
      "order": 1,
      "style": "snake",
      "color": "#58CC02",
      "cols": 4,
      "rows": 3,
      "piece_count": 12,
      "pieces_per_level": 3,
      "levels_per_piece": 1,
      "level_count": 4,
      "collected_count": 6,
      "pieces": [0, 2, 5, 7, 9, 11],
      "percent": 50,
      "ready": false,
      "complete": false,
      "reward": {
        "coins": 60,
        "kind": "frame",
        "ref": "f16",
        "name": "拼图新星",
        "emoji": "🧩",
        "label": "专属头像框",
        "hint": "完成第 1 章拼图获得",
        "claimed": false,
        "owned": false
      },
      "levels": [
        { "id": 1, "title": "行与缩进", "no": 1, "completed": true, "pieces": 3 },
        { "id": 2, "title": "标识符与保留字", "no": 2, "completed": true, "pieces": 3 },
        { "id": 3, "title": "注释", "no": 3, "completed": false, "pieces": 3 },
        { "id": 4, "title": "输入输出", "no": 4, "completed": false, "pieces": 3 }
      ],
      "next_level": { "id": 3, "title": "注释", "no": 3 }
    }
  ]
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| total | int | 章节拼图总数（有题目的章节数） |
| completed | int | 已拼好并领奖的拼图数 |
| ready | int | 碎片已集齐、等待用户亲手拼的拼图数 |
| total_pieces / collected_pieces | int | 全部章节的碎片总数 / 已收集数 |
| percent | int | 全部拼图收集度（0-100） |
| puzzles[].unit_id | int | 章节（单元）id |
| puzzles[].title / description | string | 章节名 / 简介 |
| puzzles[].order | int | 章节顺序（1 起） |
| puzzles[].style | string | 专属插画主题：`snake` / `ocean` / `strings` |
| puzzles[].color | string | 章节主色 |
| puzzles[].cols / rows | int | 拼图列数 / 行数（拼图板共 `cols × rows` 块） |
| puzzles[].piece_count | int | 本章碎片总数（= `cols × rows`，最多 16 块） |
| puzzles[].pieces_per_level | int | 单关首次通关最多能攒到几块碎片（关卡少时为 2~4，关卡多时为 1） |
| puzzles[].levels_per_piece | int | 攒 1 块碎片平均要过几关（关卡多时 > 1，如 14 关 12 块为 2、40 关 16 块为 3；关卡少时为 1） |
| puzzles[].collected_count / pieces | int / array[int] | 已收集碎片数 / 已收集的碎片编号（0 起） |
| puzzles[].percent / ready / complete | int / bool / bool | 收集度 / 碎片集齐待拼 / 已拼好领奖 |
| puzzles[].reward | object | 完成奖励（见上）；`claimed` 是否已领取、`owned` 是否已拥有该外观 |
| puzzles[].levels[] | array | 每关：`id / title / no / completed / pieces`（`pieces` = 该关首次通关本次可攒到几块；关卡多的章节可能为 0，要和后面关卡一起攒满 1 块） |
| puzzles[].next_level | object \| null | 下一关：`id / title / no`；全部通关为 `null` |

---

## 28. `POST /puzzles/{unit_id}/complete`

拼图玩法页把走完最后一块（全部放对）之后调用，**由后端校验碎片是否真的集齐**再发奖励，重复调用幂等。

- 校验：该章碎片必须全部收集（`collected_count == piece_count`），否则返回 `400`（提示还差几块）
- 奖励：按章节顺序发 **金币 + 专属外观**（`PUZZLE_REWARDS` 循环）：
  - 第 1 章：`+60 金币` + 专属头像框「拼图新星」（`f16`）
  - 第 2 章：`+100 金币` + 专属皮肤「拼图·深海蓝」（`puzzle_ocean`）
  - 第 3 章：`+150 金币` + 专属称号「拼图大师」（`puzzleking`）
  - 第 4 章起循环回头像框（章节顺序按 `courses.order_index`、`units.order_index` 排，目前 4 章依次是 头像框 / 皮肤 / 称号 / 头像框）
- 外观均以 `unlock_type="reward"` 写入 `user_items`（`via="reward"`），不在商店出售、不看等级，可在 `/profile/frames`、`/profile/skins`、`/titles` 里看到已拥有
- 幂等：同一章第一次拼好发奖并写 `user_puzzles`；之后再调用返回 `already=true`、`coins_gained=0`，不会重复发金币或外观
- 老用户：若之前已通关全部关卡但没有碎片记录，调用时也会先按已通关关卡补齐随机碎片

**请求体**：无（body 留空）

**响应 200（首次拼好）**

```json
{
  "unit_id": 1,
  "title": "CH1-Python基础",
  "completed": true,
  "already": false,
  "coins_gained": 60,
  "coins_total": 124,
  "reward": {
    "coins": 60,
    "kind": "frame",
    "ref": "f16",
    "name": "拼图新星",
    "emoji": "🧩",
    "label": "专属头像框",
    "hint": "完成第 1 章拼图获得",
    "claimed": true,
    "owned": true
  },
  "message": "拼图完成！+60 金币 · 获得专属头像框「拼图新星」"
}
```

**重复调用（已领过）**

```json
{
  "unit_id": 1,
  "title": "CH1-Python基础",
  "completed": true,
  "already": true,
  "coins_gained": 0,
  "coins_total": 124,
  "reward": { "coins": 60, "kind": "frame", "ref": "f16", "name": "拼图新星", "emoji": "🧩", "label": "专属头像框", "hint": "完成第 1 章拼图获得", "claimed": true, "owned": true },
  "message": "这幅拼图已经拼好并领过奖励啦"
}
```

**错误**：`400` 碎片还没集齐（提示 `碎片还没集齐（3/12），去通关本章关卡收集吧`） · `404` 章节不存在 · `401` 未登录

---

## 任务、徽章与小组（`app/core/daily.py` / `achievements.py` / `group_task.py`）

**每日任务**：5 项里完成 3 项即可领奖，当天只能领一次。

| 任务 | 指标 | 目标 |
|---|---|---|
| 热身五题 | 今天作答的不同题目数 | 5 |
| 答对五题 | 今天答对的不同题目数 | 5 |
| 订正错题 | 今天答对了「今天之前答错过的题」的数量 | 1 |
| 三星之光 | 今天有一关每题都答对 | 1 |
| 推进一步 | 今天有一关每题都作答过 | 1 |

- 奖励：`+8 金币`、`+40 EXP`（`DAILY_COINS` / `DAILY_EXP`）
- 进度**不落库**，每次进入按 `answer_records` 实时算；只有「领没领」写 `daily_claims`
- 累计领奖天数达到 `7 / 14 / 30` 天，分别发 **任务之星头像框（f15）**、**落日远征皮肤（quest）**、**恒心者称号（steadfast）**

**成就徽章**：14 枚（铜/银/金），打开 `/achievements` 时对账，首次达成发金币，三枚金徽章各附赠一个称号。

| 指标 | 说明 |
|---|---|
| `answered_total` / `correct_total` | 作答过的 / 答对过的不同题目数 |
| `fixed_total` | 先错后对（订正成功）的题目数 |
| `completed_levels` / `three_star_levels` | 通关关卡数 / 三星关卡数 |
| `study_days` | 有作答记录的本地日期数 |
| `decor_owned` | 拥有的头像框 + 皮肤 + 称号总数 |

- 满星大师、全通关的目标取自题库规模（`max_stars` / `total_levels`），题库扩容后自动生效
- 解锁记录在 `user_achievements`，唯一约束保证不重复发奖

**小组共同任务**：组内**每个成员**都达成才能领，一个人摆烂全组当天都领不到。

| 任务 | 达成条件 | 奖励 |
|---|---|---|
| 每日 | 每位成员当天完成 3 项每日任务 | 5 金币 / 人 |
| 每周 | 每位成员本周累计领到 5 天每日奖励 | 15 金币 + 60 EXP / 人 |

- 小组取 `users.group_name`，为空表示未分组，接口返回 `in_group=false` 与说明
- 周任务按自然周（周一至周日），统计上界取「今天」，周三看到的进度是真实的 3/5
- 领奖记录同样写 `daily_claims`（`kind=group_daily / group_weekly`），唯一约束防重复

**奖励型外观**：头像框与皮肤支持 `unlock_type="reward"`——既不看等级，也不在商店出售，只能靠上面这些奖励拿到（发放即写 `user_items`，`via` 标记为 `reward`）。商店的 `_frame_items` / `_skin_items` 会自动过滤掉这一类。

---

## 完整调用时序

```
前端                          后端
  │ wx.login()                  │
  │ ────code────▶ POST /auth/wx-login
  │ ◀──token────  │
  │                             │
  │ GET /courses (Bearer)       │
  │ ◀──课程树───  │
  │                             │
  │ GET /levels/1/questions     │
  │ ◀──题目(无答案)─            │
  │                             │
  │ POST /answers × N 题        │
  │ ◀──判分+解析──              │
  │                             │
  │ POST /progress/levels/1/complete
  │ ◀──score/通关 + puzzle_*（首次通关才带碎片）─
  │                             │
  │ GET /progress/levels/1      │
  │ ◀──进度────   │
  │                             │
  │ GET /puzzles (Bearer)       │
  │ ◀──章节拼图 + 已收集碎片编号───
  │                             │
  │ POST /puzzles/1/complete    │
  │ ◀──拼图领奖（金币 + 专属外观，幂等）
```

⚠️ **注意**：答题与结算必须使用**同一个 token**（同一次登录），进度按用户隔离。
