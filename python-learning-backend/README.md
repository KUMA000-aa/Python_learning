# python-learning-backend

Python 学习小程序的后端服务 —— **FastAPI + SQLite**。

已跑通完整链路：**登录 → 课程列表 → 关卡题目 → 答题上报 → 进度更新**，并覆盖 **金币与兑换商店、称号 / 头像框 / 皮肤收集、成就徽章、每日任务与小组共同任务、章节拼图（随机碎片 + 亲手拼图领奖）、四张排行榜、九章 324 题课件题库（其中 157 题带代码可视化）**（当前版本 1.6.0，课程项目最终版）。

## 1.6.0 更新

- **题库质量整改**：删除 9 道只考“课件原文 / 专有缩写 / Token 数字”的题（如 Agent 五要素、R.I.P.E.R、155k Token），改写 2 道题干中残留的“课件”表述，并在第 8 章补充 7 道读代码 / 找错 / 补全类 Python 题。九章题库仍为 **9 章 26 关 324 题**。
- **判分兼容空格**：`/answers` 的填空与代码补全支持 `|` 分隔多个可接受答案，归一化时合并空白、忽略大小写（如 `b=2` 与 `b = 2` 均判对）。
- **题库总览**：全库 2 门课程 40 关 **352 题**，其中 **185 题带代码演示**（九章 157 + 新手村 28，5 道 pandas 只读，其余 167 道纯概念题无代码）。
- **文档**：`API.md` 与各 README 的题量、版本号同步到 1.6.0。

> 升级已有数据库直接运行 `python -m app.seed_programming_b` 即可（幂等，二次执行输出“题库已是最新”）；`--rebuild` 会重建该课程题目并清空该课程答题记录，关卡 id 与闯关进度保留，建议先备份 `app.db`。

## 技术栈

- Python 3.12 + FastAPI
- SQLAlchemy 2.x + SQLite（后续可平滑切换 MySQL）
- JWT 鉴权（python-jose）
- 微信登录（jscode2session），未配置密钥时自动降级为 mock 模式

## 目录结构

```
python-learning-backend/
├── app/
│   ├── main.py              # FastAPI 入口（include 所有路由；启动时跑 ensure_schema）
│   ├── init_db.py           # 建表 + 轻量迁移（幂等，老库自动补表补列）
│   ├── seed.py              # 旧版题库数据（CH1/CH2/CH4，3 章 11 关 69 题，供合并兼容）
│   ├── seed_programming_b.py # 九章 324 题题库（合并旧题并自动补齐可视化）
│   ├── seed_beginner.py     # 零基础代码实验室（新手村 1 单元 14 关 28 题）
│   ├── visual_codes.py      # 旧版 69 题的可视化演示代码映射
│   ├── program_visual_codes.py # 新题库可视化映射（CSV 49 题 + 恢复旧题 + pandas 只读）
│   ├── program_visual_codes_entries.json # 新题库 49 道题的可视化源码
│   ├── seed_visual_codes.py # 旧版主课程幂等补 code，不清空进度
│   ├── seed_leaderboard.py  # 排行榜演示同学（12 人）
│   ├── core/
│   │   ├── config.py        # 配置（读 .env）
│   │   ├── database.py      # SQLAlchemy 引擎 + 会话
│   │   ├── security.py      # JWT 签发 / 校验
│   │   ├── scoring.py       # 星级规则（全站唯一口径）
│   │   ├── leveling.py      # 经验/等级/段位/头像框规则（全站唯一口径）
│   │   ├── economy.py       # 金币发放（首通 + 连签）
│   │   ├── shop.py          # 商店商品与售价（道具/称号/头像框/皮肤）
│   │   ├── inventory.py     # 用户道具库存（user_items）与消耗
│   │   ├── skins.py         # 皮肤色板与解锁规则（全站唯一口径）
│   │   ├── titles.py        # 称号定义（商店/成就/任务来源）与佩戴校验
│   │   ├── achievements.py  # 14 枚成就徽章定义与结算
│   │   ├── daily.py         # 每日任务、领奖与累计里程碑
│   │   ├── group_task.py    # 小组共同任务（全员达成才能领）
│   │   ├── puzzle.py        # 章节拼图：按关卡数排版、每关随机发不重复碎片、拼好领金币 + 专属外观
│   │   ├── activity.py      # 统一口径：某天/某段日期内的学习行为统计
│   │   └── deps.py          # 依赖注入 get_current_user（从 token 取用户）
│   ├── models/              # ORM 模型
│   │   ├── user.py          # User（微信用户，金币/皮肤/头像框/称号/连签）
│   │   ├── course.py        # Course / Unit / Level（课程 → 单元 → 关卡）
│   │   ├── question.py      # Question（题目，options 存 JSON）
│   │   ├── answer.py        # AnswerRecord（每次作答记录）
│   │   ├── progress.py      # UserProgress（每关通关状态、星级、经验/金币发放标记）
│   │   ├── user_item.py     # UserItem（已购/已获得的道具、称号、头像框、皮肤）
│   │   ├── achievement.py   # UserAchievement / DailyClaim（徽章解锁、每日/小组领奖记录）
│   │   └── puzzle.py        # UserPuzzlePiece（已收集的随机碎片）/ UserPuzzle（拼图完成与领奖记录）
│   ├── schemas/             # Pydantic 出入参
│   │   ├── auth.py          # WxLoginRequest / LoginResponse
│   │   ├── course.py        # CourseOut / UnitOut / LevelBrief
│   │   ├── question.py      # QuestionOut（不含答案）
│   │   ├── answer.py        # AnswerSubmitRequest / Response
│   │   ├── progress.py      # ProgressOut / LevelCompleteResponse
│   │   ├── profile.py       # ProfileStatsOut / WrongQuestionOut / AvatarFrameOut / SkinOut
│   │   ├── leaderboard.py   # 排行榜出参（四张榜）
│   │   ├── shop.py          # 商店、购买、签到、道具使用
│   │   ├── titles.py        # 称号图鉴
│   │   ├── achievements.py  # 徽章墙
│   │   ├── tasks.py         # 每日任务 / 里程碑 / 小组任务
│   │   └── puzzle.py        # 章节拼图总览与每章进度
│   ├── routers/             # 路由
│   │   ├── auth.py          # POST /auth/wx-login, /auth/mock-login
│   │   ├── courses.py       # GET /courses
│   │   ├── levels.py        # GET /levels/{id}/questions
│   │   ├── answers.py       # POST /answers
│   │   ├── progress.py      # GET+POST /progress/levels/{id}（含经验/金币发放）
│   │   ├── profile.py       # /profile/stats、/wrong-questions、/frames、/frame、/skins、/skin
│   │   ├── leaderboard.py   # GET /leaderboard（四张榜）
│   │   ├── shop.py          # GET /shop、/shop/buy、/shop/use、/shop/title、/shop/checkin
│   │   ├── titles.py        # GET /titles、POST /titles/equip
│   │   ├── achievements.py  # GET /achievements
│   │   ├── tasks.py         # GET /tasks、POST /tasks/claim、/tasks/group/claim
│   │   └── puzzles.py       # GET /puzzles、POST /puzzles/{unit_id}/complete（拼图总览 / 拼好领奖）
├── scripts/                 # seed_group_demo.py（小组任务演示）、check_*.py 校验、build_*.py 预览
├── requirements.txt
├── .env                     # 本地配置，gitignore 不入库
├── app.db                   # SQLite 数据库，首次 seed 后生成
└── README.md
```

> 目录里的 `scripts/` 是后端根目录下的独立文件夹（不是 `app/scripts/`），包含 `seed_group_demo.py`、`check_tasks.py`、`check_shop.py`、`check_skins.py`、`check_puzzle.py`、`check_replay_reward.py`、`grant_coins.py`、`remap_progress_after_seed.py` 等运维/校验脚本。

## 快速开始

### Windows PowerShell

```powershell
# 1. 进入后端目录
cd python-learning-backend

# 2. 创建虚拟环境
python -m venv venv
venv\Scripts\activate

# 3. 安装依赖
pip install -r requirements.txt

# 4. 配置 .env（首次必做）
@"
DATABASE_URL=sqlite:///./app.db
SECRET_KEY=change-this-to-a-random-string
ACCESS_TOKEN_EXPIRE_MINUTES=10080
WX_APPID=
WX_SECRET=
"@ | Out-File -Encoding utf8 .env

# 5. 建表 + 导入题库数据（含九章 324 题与代码可视化；可选：排行榜演示同学 / 小组任务演示）
python -m app.init_db
python -m app.seed
python -m app.seed_programming_b
python -m app.seed_beginner
python -m app.seed_leaderboard
# 小程序登录过一次后再跑：python scripts/seed_group_demo.py

# 6. 启动服务（端口 8001，让手机也能访问用 0.0.0.0）
python -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

> `python -m app.seed` 会重建旧版 3 章 11 关 69 题并追加新手村 1 单元 14 关 28 题；随后必须运行 `python -m app.seed_programming_b` 才会得到九章 324 题题库并自动补齐新题库的可视化代码（324 题中 157 题带代码，5 道 pandas 只读；新手村 28 题全部带代码）。如果只想给已有库补新手村，运行 `python -m app.seed_beginner`；旧版 3 章题库仍可用 `python -m app.seed_visual_codes`。旧 3 章 69 题中仍被新题库保留的 64 道题的代码由新映射恢复。

### macOS / Linux（bash / zsh）

```bash
cd python-learning-backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt

cat > .env << EOF
DATABASE_URL=sqlite:///./app.db
SECRET_KEY=change-this-to-a-random-string
ACCESS_TOKEN_EXPIRE_MINUTES=10080
WX_APPID=
WX_SECRET=
EOF

python -m app.init_db
python -m app.seed
python -m app.seed_programming_b
python -m app.seed_beginner
python -m app.seed_leaderboard
# 小程序登录过一次后再跑：python scripts/seed_group_demo.py
python -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

启动成功后会看到：
```
INFO:     Uvicorn running on http://0.0.0.0:8001
INFO:     Application startup complete.
```

浏览器打开 **http://127.0.0.1:8001/docs** → FastAPI 自动生成的 Swagger 页面，可直接在线调试所有接口。

## .env 配置说明

| 字段 | 说明 | 必须填 |
|------|------|--------|
| `DATABASE_URL` | 数据库连接串，默认 SQLite | ✅ |
| `SECRET_KEY` | JWT 签名密钥，改成随机字符串 | ✅ |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | token 有效期，默认 10080（7 天） | ❌ |
| `WX_APPID` | 微信小程序 AppID，留空走 mock 模式 | ❌ |
| `WX_SECRET` | 微信小程序 Secret，留空走 mock 模式 | ❌ |

**WX_APPID/WX_SECRET 留空时**：登录接口用 code 当 openid，方便本地联调。
**填上后**：自动走官方 `jscode2session` 换取真实 openid，无需改代码。

## 接口一览

| 方法 | 路径 | 说明 | 鉴权 |
|------|------|------|------|
| POST | `/auth/wx-login` | 微信登录，返回 JWT | ❌ |
| POST | `/auth/mock-login` | 调试用假登录（传昵称即可） | ❌ |
| GET  | `/health` | 健康检查 | ❌ |
| GET  | `/courses` | 课程 / 单元 / 关卡树 | ✅ |
| GET  | `/levels/{level_id}/questions` | 关卡题目（**不含答案**，防作弊） | ✅ |
| POST | `/answers` | 上报单题作答，返回判分 + 解析 | ✅ |
| POST | `/progress/levels/{level_id}/complete` | 结算本关成绩并落库 | ✅ |
| GET  | `/progress/levels/{level_id}` | 查询当前用户在某关的进度 | ✅ |
| GET  | `/profile/stats` | 个人统计 + 等级经验 + 头像框状态 | ✅ |
| GET  | `/profile/wrong-questions` | 当前错题列表 | ✅ |
| GET  | `/profile/frames` | 全部头像框与解锁状态 | ✅ |
| POST | `/profile/frame` | 切换佩戴头像框（校验等级） | ✅ |
| GET  | `/profile/skins` | 全部皮肤与解锁状态（含色板令牌） | ✅ |
| POST | `/profile/skin` | 换皮肤（校验等级或满星） | ✅ |
| GET  | `/leaderboard` | 闯关进度 / 等级 / 打卡天数 / 学习小组 四张榜 | ✅ |
| GET  | `/shop` | 商店：金币余额、签到状态、道具 / 称号 / 头像框 / 皮肤商品 | ✅ |
| POST | `/shop/buy` | 金币兑换商品（校验余额与是否已拥有） | ✅ |
| POST | `/shop/use` | 消耗一张道具（复活卡 / 续签卡） | ✅ |
| GET  | `/shop/checkin` | 今日是否可签到、连签天数 | ✅ |
| POST | `/shop/checkin` | 每日签到领金币（含连签加成） | ✅ |
| POST | `/shop/title` | 佩戴 / 摘下称号（商店侧） | ✅ |
| GET  | `/titles` | 称号图鉴：已拥有 / 佩戴中 / 获取来源与提示 | ✅ |
| POST | `/titles/equip` | 佩戴 / 摘下称号（图鉴侧） | ✅ |
| GET  | `/achievements` | 成就徽章墙（进入即结算，自动点亮并发奖） | ✅ |
| GET  | `/tasks` | 每日任务进度 + 累计里程碑 + 小组共同任务 | ✅ |
| POST | `/tasks/claim` | 领取每日任务奖励（每天一次） | ✅ |
| POST | `/tasks/group/claim` | 领取小组共同任务奖励（全员达成才可领） | ✅ |
| GET  | `/puzzles` | 章节拼图总览：每章排版、已收集碎片编号、待拼 / 已完成、奖励与关卡进度 | ✅ |
| POST | `/puzzles/{unit_id}/complete` | 拼图拼好后领奖（校验碎片集齐，发金币 + 专属外观，幂等） | ✅ |

带鉴权的接口需在请求头携带：
```
Authorization: Bearer <token>
```
Swagger 页面里点右上角 **Authorize** 粘贴 token 即可自动带。

完整接口文档（含请求/响应示例）见 [API.md](./API.md)。

## 演示流程（Swagger 页面里手动走一遍）

```
1. POST /auth/wx-login        body: {"code": "anything"}
   → 复制返回的 token → 点 Authorize 粘贴

2. GET  /courses              → 记下某个 level 的 id（题库共 40 关：九章题库 26 关 + 代码实验室新手村 14 关）

3. GET  /levels/{id}/questions → 看题目（单选/判断/填空/代码补全）

4. POST /answers              → 按题型提交：
                              单选/判断：{"question_id": 1, "user_answer": "B"}
                              填空：    {"question_id": 1, "user_answer": "append"}
                              代码补全：{"question_id": 1, "user_answers": ["pop"]}

5. POST /progress/levels/{id}/complete → 结算，返回星级 / 经验 / 等级

6. GET  /progress/levels/{id}  → 确认进度
```

⚠️ 答题和结算必须用**同一个 token**（同一次登录），进度按用户隔离。

## 等级与经验规则

规则集中在 `app/core/leveling.py`，前后端都以此为准：

| 项目 | 规则 |
|---|---|
| 经验来源 | **首次有效闯关**：本关每道题都答完且至少答对 1 题 |
| 通关奖励 | `50 + 星级 × 30` → 0★ 50 / 1★ 80 / 2★ 110 / 3★ 140 |
| 探索奖励 | `答对题数 × 15`（随关卡题量变化） |
| 一关经验 | 通关奖励 + 探索奖励，随关卡题量和答对题数变化 |
| 重复闯关 | 经验 +0；`user_progress.exp_awarded` 标记后永不再发 |
| 0 分 | 不发经验，可以重新挑战 |
| 升级曲线 | `need(lv) = 120 + 100×(lv-1) + 12×(lv-1)²` → 120 / 232 / 368 / 528 / 712 / 920 …，上限 **Lv30** |
| 累计门槛 | Lv2 120 · Lv3 352 · Lv4 720 · Lv6 1960 · Lv9 5440 · Lv12 11440 |
| 等级存储 | 只存 `users.exp`，等级由 `level_from_exp()` 推导，避免两处不同步 |
| 段位 | 每段 5 级：黑铁 1-5 / 青铜 6-10 / 白银 11-15 / 黄金 16-20 / 钻石 21-25 / 王者 26-30 |
| 段内小级 | 罗马数字 Ⅴ→Ⅰ 递减，称号形如「青铜 Ⅲ」；满级 Lv30 为「最强王者」 |
| 跨段 | `tier_up_between()` 判断是否换段，前端据此把「升级」换成「晋级」 |
| 头像框 | 14 个等级解锁双色渐变环：Lv1 素铁 / 银纹 / 樱粉，Lv2 金纹 / 翡翠 / 星轨 / 寒霜 / 贝壳，Lv3 传说之冠 / 星耀 / 赤霄 / 蝶影 / 流星 / 羽落（名字刻意不撞段位名）；另有 2 个奖励型框（`f15` 任务之星、`f16` 拼图新星），不看等级、不在商店出售，分别靠每日任务累计 7 天与第 1 章拼图发放 |

## 皮肤系统

皮肤规则集中在 `app/core/skins.py`，一套皮肤 = 21 个色板令牌，**不含任何样式规则**：

- 页面根节点挂 `style="--sk-primary:#58CC02; ..."`，WXSS 里写 `var(--sk-primary, 兜底值)`；
- 加皮肤只改后端 `SKINS` 列表，前端一行不用动；
- 深色皮肤带 `dark=true`，前端据此给根节点加 `sk-dark`，卡片/正文/分割线一起反向。

| 皮肤 | id | 稀有度 | 解锁 | 深色 |
|---|---|---|---|---|
| 原野绿 | `classic` | 普通 | Lv1（默认） | 否 |
| 深海蓝 | `ocean` | 普通 | Lv2 | 否 |
| 樱花粉 | `sakura` | 稀有 | Lv2 | 否 |
| 羊皮卷 | `parchment` | 稀有 | Lv3 | 否 |
| 极光 | `aurora` | 限定 | **全部关卡 3 星** | 否 |
| 赛博夜 | `cyber` | 史诗 | Lv3 | 是 |
| 曜金 | `royal` | 传说 | Lv3 | 是 |
| 抹茶奶绿 | `matcha` | 普通 | Lv1 | 否 |
| 蜜桃乌龙 | `peach` | 稀有 | Lv2 | 否 |
| 紫雾 | `lavender` | 稀有 | Lv2 | 否 |
| 冰川 | `glacier` | 稀有 | Lv3 | 否 |
| 墨夜 | `ink` | 史诗 | Lv3 | 是 |
| 星云 | `nebula` | 传说 | Lv3 | 是 |

- 解锁判断统一走 `is_unlocked(skin, level, total_stars, max_stars)`：`unlock_type=level` 看等级，`full_stars` 看星星是否拿满（一关都没有时不算解锁）
- `skins_state()` 会把「已解锁 / 使用中 / 还差几级」都算好给前端，前端不写判断逻辑
- 换皮肤 `POST /profile/skin` 后端校验，改前端参数拿不到没解锁的皮肤
- 升级时 `skins_unlocked_between()` 会算出本次新解锁的皮肤，结算页跟着头像框一起提示
- 只落 `users.skin` 一个字段，成绩、经验、头像框都不受影响

老库升级：`ensure_schema()` 会自动补 `users.skin`（默认 `classic`），已有用户不受影响。

## 金币、商店与道具

规则在 `app/core/economy.py` / `shop.py` / `inventory.py`：

- **金币来源**：首次通关（每关只发一次）`5 + 星级 × 2`；每日签到 `2 + min(连签-1, 3)`，连签满 7 天额外 `+10`
- **每关只发一次**：`user_progress.coins_awarded` 记录发放标记，重复挑战给 0，避免刷简单关攒币；老库启动时按 `exp_awarded` 对齐一次
- **商店商品**：四类——道具（复活卡 / 续签卡）、称号（12 个）、头像框（等级可解锁的不能再买）、皮肤（奖励限定款不在售）；售价统一在 `shop.py` 的 `PRICE` 改一处（当前测试期统一 1 金币）
- **道具消耗**：复活卡在答题页答错后使用（撤掉本题错答、连击接回原值、每题限一次）；续签卡断签时把连签接上
- **不重复出售 / 不重复发奖**：`user_items` 记 `(user_id, kind, item_id)` 与数量，唯一约束防重复入库
- 前端拿到的 `owned / equipped / affordable / unlock_hint` 都已由后端算好，不在前端做判断

## 称号、徽章与任务

- **称号**（`titles.py`）：17 个，`source` 分 `shop` 12 / `achievement` 3 / `task` 1 / `puzzle` 1（拼图大师 `puzzleking`）；当前佩戴存 `users.title`，佩戴前校验是否拥有
- **每日任务**（`daily.py`）：5 项里完成 3 项可领 `+8 金币 + 40 EXP`，每天限领一次；进度不落库，按 `activity.py` 的口径实时统计当天答题记录，只把领奖写进 `daily_claims`（唯一约束防重领）
- **累计里程碑**：累计领满 7 / 14 / 30 天分别发「任务之星」头像框（`f15`）、「落日远征」皮肤（`quest`）、「恒心者」称号（`steadfast`），三者均为 `unlock_type="reward"`
- **成就徽章**（`achievements.py`）：14 枚分铜 / 银 / 金，打开 `/achievements` 时对账，首次达成写 `user_achievements` 并发金币；三枚金徽章各附赠一个称号
- **小组共同任务**（`group_task.py`）：按 `users.group_name` 分组，组内**每个成员**都达成才可领——每日（每人当天 3 项每日任务）5 金币/人，每周（每人本周领满 5 天）15 金币 + 60 EXP/人；未分组返回 `in_group=false`
- **奖励型外观**：头像框 / 皮肤支持 `unlock_type="reward"`，既不看等级也不上架商店，只能靠任务 / 成就 / 拼图奖励发放（写 `user_items`，`via="reward"`）；框的 `reward_hint` 说明获取途径（如「完成第 1 章拼图」），前端据此引导
- **章节拼图**（`puzzle.py`）：
  - **排版**（`layout_for`）：**每幅拼图最多 16 块**（`MAX_PIECE_COUNT=16`）——关卡少（1~8 关）一关发多块：1 关 `2×2` 每关 4 块、2 关 `4×2` 每关 4 块、3 关 `3×3` 每关 3 块、4 关 `4×3` 每关 3 块、5~8 关 `n×2` 每关 2 块；关卡多（≥9 关）从候选网格 `_MULTI_GRIDS`（4×4 / 5×3 / 4×3 / 5×2 / 3×3）里取块数不超过关卡数的最大一组，**完成多关才攒 1 块**（如 14 关 → `4×3` = 12 块、`levels_per_piece=2`；20 关 → `4×4` = 16 块、`levels_per_piece=2`；40 关 → `4×4`、`levels_per_piece=3`）；返回 `cols / rows / piece_count / pieces_per_level`（单关最多几块）/ `levels_per_piece`（攒 1 块平均要几关）
  - **攒碎片**（`earned_pieces(已通关数, 关卡数, 块数) = min(块数, (已通关数 × 块数 + 关卡数/2) // 关卡数)`）：关卡少时正好每关整数块，关卡多时每关 0~1 块、部分碎片要连过 2 关才攒到（首关与末关都能攒到）；本次新增 = 通关前后差值（可能是 0 块）
  - **随机落库**：新增多少块就从**该章尚未拥有的编号**里 `random.sample` 抽多少，落库 `user_puzzle_pieces`（user_id + unit_id + piece_no 唯一），绝不重复；重复通关不再发
  - **老用户 / 收紧兼容**：GET / 结算时按 `earned_pieces` 自动补齐应攒的随机碎片；拼图块数比历史记录少时（如新手村旧数据 28 块）自动清掉 `piece_no >= piece_count` 的越界碎片，重复 GET 幂等
  - **完成领奖**：`POST /puzzles/{unit_id}/complete` 校验碎片已全部集齐（否则 400），发一次金币 + 专属外观并写 `user_puzzles`，重复调用幂等不重复发；奖励配置 `PUZZLE_REWARDS` 按章节顺序循环：`+60 金币 + 头像框 f16`、`+100 金币 + 皮肤 puzzle_ocean`、`+150 金币 + 称号 puzzleking`（第 4 章起回到头像框）；前端在已完成拼图上提供「再拼一次」重玩，重玩拼好不会调用该接口，奖励只发一次
  - **结算回传**：仅首次通关回传 `puzzle_earned / puzzle_pieces / puzzle_piece_nos / puzzle_title / puzzle_unit_id / puzzle_collected / puzzle_total / puzzle_complete`（`puzzle_earned=false, puzzle_pieces=0` 可能表示本关本次 +0 块（`puzzle_total>0`）或重复通关（各拼图字段为 0），前端按 `puzzle_unit_id>0 && puzzle_total>0` 区分；`puzzle_complete` = 本章碎片已集齐，可去拼图页亲手拼好领奖）

完整字段与示例见 [API.md](./API.md) 的「任务、徽章与小组」一节。

### 曲线换版怎么处理老数据

`leveling_v2` 是一次性迁移（标记存在 `app_meta` 表，只跑一次）：

1. **补发探索奖励**：老版本只发通关奖励，按历史「答对过的题目数 × 15」补齐；
2. **等级保底**：把累计经验补到「原等级在新曲线下的门槛」，保证换曲线**不降级**、已解锁头像框不会被锁回去。

老库升级：`ensure_schema()` 会自动补 `users.exp`、`users.avatar_frame`、`user_progress.exp_awarded`、`user_progress.exp_gained` 四列，并按历史星级为老玩家补发经验。

## 数据库模型关系

```
User (1) ──── (N) AnswerRecord ──── (1) Question ──── (1) Level ──── (1) Unit ──── (1) Course
   │                                      │
   ├────── (1) UserProgress ──────────────┘   (user_id + level_id 联合唯一)
   ├────── (N) UserItem                       (user_id + kind + item_id 唯一，记道具/称号/头像框/皮肤)
   ├────── (N) UserAchievement                (user_id + achievement_id 唯一，记徽章与发放奖励)
   └────── (N) DailyClaim                     (user_id + kind + claim_date 唯一，记每日/小组领奖)
```

- 一个用户可以有多个答题记录（AnswerRecord），每题多次作答都会记录
- 结算时按 question_id 去重，取**最新一次**作答判定对错
- UserProgress 记录每关的通关状态、得分、尝试次数、星级，以及经验 / 金币是否已发放
- User.exp 累计经验，等级由经验推导；User.coins / title / avatar_frame / skin / checkin_streak 记录当前装扮与连签
- user_achievements、daily_claims、user_items、user_puzzles、user_puzzle_pieces 由启动时的 `ensure_schema()` 自动创建，老库不用手动迁移

## 常见问题

**Q: 启动报 "Address already in use"？**
A: 8001 端口被占了，先关旧进程或换端口：`python -m uvicorn app.main:app --port 8002`

**Q: 手机号请求不到后端？**
A: ① 用 `--host 0.0.0.0` 启动（不是 127.0.0.1）；② 手机和电脑连同一个 WiFi；③ Windows 防火墙放行 8001 端口：
```powershell
New-NetFirewallRule -DisplayName "Python Learning API" -Direction Inbound -Protocol TCP -LocalPort 8001 -Action Allow
```

**Q: 想清空数据重新 seed？**
A: 直接删 `app.db`，再依次跑 `python -m app.init_db`、`python -m app.seed`、`python -m app.seed_programming_b`、`python -m app.seed_beginner`、`python -m app.seed_leaderboard`。注意 `seed` 本身会先清空旧版题库/课程数据，新版题库由 `seed_programming_b` 创建。

**Q: 想加新的课程/关卡/题目？**
A: 九章题库改 `seed_programming_b.py`，新题库的代码演示改 `program_visual_codes.py` / `program_visual_codes_entries.json`，再跑 `python -m app.seed_programming_b --rebuild`（会自动补齐可视化）；新手村改 `seed_beginner.py`，跑 `python -m app.seed_beginner`。旧版 3 章题库仍在 `seed.py`、`visual_codes.py`、`seed_visual_codes.py` 中维护。
生产环境建议建个管理后台直接操作数据库。

**Q: 从 1.1.x 升级会不会丢进度？**
A: 不会。启动时 `ensure_schema()` 自动建 `user_items / user_achievements / daily_claims / user_puzzles / user_puzzle_pieces` 并补列；老进度按 `exp_awarded` 对齐金币发放标记，不会重复刷币，经验与等级保留；老用户已通关的关卡也会自动补成随机拼图碎片。

**Q: 小组任务一直领不了？**
A: 小组任务要求组内每个成员都达成——每日任务要每人当天完成 3 项，每周任务要每人本周领满 5 天。演示时执行 `python scripts/seed_group_demo.py` 生成队友数据（第二天需重跑）。

**Q: 想切到 MySQL？**
A: 把 `.env` 的 `DATABASE_URL` 改成 `mysql+pymysql://user:pass@localhost:3306/dbname`，装好 `pip install pymysql` 即可，代码不用改。

## Git 推送提示（内网环境）

直连 GitHub 不通时，推送前挂代理：

```powershell
$env:HTTPS_PROXY='http://127.0.0.1:<你的梯子端口>'
git push
```
