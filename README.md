# Python Learning 🐍

多邻国风格的 Python 编程学习微信小程序。

> 本仓库包含**前端（微信小程序）**和**后端（FastAPI）**两个独立项目，按子目录组织。
>
> 当前版本：**1.6.0**（课程项目最终版）

---

## 1.6.0 · 最终版

- **前端解释器升级到 1.2.0**：支持字典 / 集合 / 元组、解包赋值、`in` / `not in`、推导式、函数与递归、lambda / 高阶函数、类 / 继承 / `super()`、`math` / `random` / `keyword` 导入；新增 57 项解释器回归测试。
- **题库质量整改**：删除 9 道只考“课件原文 / 专有缩写 / Token 数字”的题，新增 7 道读代码、找错、补全类 Python 题；九章题库 **324 题**，全库 **352 题**、**185 题带代码演示**（5 道 pandas 只读）。
- **修复代码补全空位解析**：连续 3 个及以上下划线统一视为一个空，修复 9 道题“空位数与答案数不一致”的问题。
- **答题页顺序调整**：代码补全题先显示题目（含空位），再显示 CODE LAB 演示，不再出现“先看演示、后找题目”。
- 本版本作为课程项目交付版；后续维护题库统一使用 `python -m app.seed_programming_b`。

### 1.5.0 · 九章题库整合（历史）

- 按《程序设计基础B》课件整理 **9 章 26 关**题库；原头歌课程 69 题按知识点并入第 2、3 章，题库由三门课合并为两门（新手村 28 题 + 九章题库）。
- 题型结构：单选 172 / 填空 72 / 代码补全 34 / 判断 49。读代码说输出的题保留单选，避免在手机键盘上输入列表、引号和大段字符串。
- 每关按「基础 → 中等 → 中上」排序；第 1、2 章不设难题，第 6、7、9 章压轴为中上难度。
- 新增题库源文件 `app/seed_programming_b.py` 与导出脚本 `scripts/export_question_bank.py`（可导出 Excel / CSV 供审阅）。
- 升级旧库执行 `python -m app.seed_programming_b --rebuild`：该课程题目会重建，答题记录随之清空，关卡 id 与闯关进度保留；执行前建议先备份 `app.db`。


## 题库与可视化覆盖（1.5.0 起）

自 1.5.0 起题库为 9 章 26 关 324 题。本次保留原版的闯关海图、章节拼图、金币商店、任务、徽章、称号等功能，并把可视化同步到新题库。

### 题库与可视化覆盖
- 九章题库 324 题中，157 题带逐行演示代码：新题库原有 44 道自带代码的题目、旧版 69 题中仍被新题库保留的 64 道题（按题干恢复旧代码）、以及《程序设计基础B-解释器待支持清单.csv》列出的 49 道题（已补齐）。
- 5 道 pandas 题使用只读展示（代码首行 `# @visual-readonly`，只展示不执行）；其余 167 道纯概念题不显示代码面板。
- 新手村 1 个单元 14 关 28 题全部带代码。当前全库共 2 门课程 40 关 352 题，其中 185 题带代码。
- 每道带代码的题仍有本地代码实验室：单步、播放、重置；当前行、变量值、变量颜色与变化轨迹、循环轮次、分支条件和 `print` 输出。执行全程在小程序本地完成，不依赖远端 Python，也不使用 `eval`。
- **运行输出默认折叠**：作答前不会直接显示 `print` 结果；点击「运行输出」区域可展开查看，print 步骤的“屏幕输出”提示也在展开后才显示。
- 选择题、判断题、填空题的答案区悬浮在屏幕底部，作答时不需要把代码和动画滚出视野；选项可拖进答案槽，也可直接点选。多选和代码补全仍在页面内作答。
- 每道带代码的题附「小P课堂」提示，并可打开极简全屏「小P动画课堂」，由小P机器人演示变量、循环和分支。

### 实现与迁移
- 解释器升级到 1.2.0：新增字典/集合/元组、解包赋值、`in`/`not in`、三元表达式、推导式、函数/递归、lambda/高阶函数、类/继承、`math`/`random`/`keyword` 导入与 `as` 等，以支撑新题库代码。
- 新增 `app/program_visual_codes.py` 和新题库代码映射 `app/program_visual_codes_entries.json`；`app/seed_programming_b.py` 导入 324 题后会自动补齐可视化，只补 `code` 为空的题。
- 升级已有库执行 `python -m app.seed_programming_b --rebuild`（会重建九章题库并自动补齐可视化，建议先备份 `app.db`）；新手村用 `python -m app.seed_beginner`。
- 旧版 `app/visual_codes.py`、`app/seed_visual_codes.py` 继续保留给旧 3 章题库使用。
- 新增前端检查脚本：`scripts/test-program-bank.js`（新题库 49 条 CSV 代码验收）和 `scripts/test-pyviz-features.js`（解释器能力回归）。

### 兼容与验证
- 共享仓库原版的章节拼图、拼图奖励、金币、商店、任务、排行榜等功能均保留。
- 前端 Node 测试（代码可视化、拖拽、悬浮答案区、动画课堂、解释器能力、新题库代码、拼图、皮肤、任务等）通过；数据库迁移后为 2 门课程、40 关、352 题，185 条 `code` 中 180 条可执行代码全部无报错，5 条 pandas 只读跳过。

---

## 目录结构

```
Python-learning/
├── python-learning-miniapp/   ← 微信小程序前端（导入微信开发者工具的目录）
│   ├── app.js / app.json / app.wxss
│   ├── pages/                 # 学习(章节海图) / 章节关卡 / 拼图 / 拼图玩法 / 排行 / 错题 / 我的 / 皮肤 / 商店 / 任务 / 徽章 / 称号 / 答题 / 结算
│   ├── components/tabbar/     # 自定义底部导航
│   ├── utils/                 # request / auth / config / skin / audio / combo-copy / summary / island-map / level-trail / level-chain / puzzle-art
│   │                          # + code-view / pyviz / story-view / lab-tutorials（逐行执行与动画课堂）
│   ├── assets/audio/          # 答题音效（连击音高递增）
│   ├── scripts/               # Node 测试与预览页生成（check-wxss / test-code-view / test-pyviz-features / test-program-bank / test-lab-drag / test-lab-dock …）
│   ├── island-preview.html    # 闯关海图预览（scripts/build-island-preview.js 产出）
│   └── puzzle-preview.html    # 章节拼图预览（scripts/build-puzzle-preview.js 产出）
│
└── python-learning-backend/   ← FastAPI 后端服务
    ├── app/
    │   ├── main.py            # FastAPI 入口（启动时自动建新表、补齐旧表字段）
    │   ├── core/              # 配置 / 数据库 / JWT / 星级 / 等级 / 皮肤 / 经济(金币) / 商店 / 称号 / 徽章 / 每日与小组任务 / 拼图(puzzle)
    │   ├── models/            # ORM 模型（新增 user_items / user_achievements / daily_claims / user_puzzles / user_puzzle_pieces）
    │   ├── routers/           # auth / courses / levels / answers / progress / profile / leaderboard / shop / tasks / achievements / titles / puzzles
    │   ├── schemas/           # Pydantic 出入参
    │   ├── init_db.py         # 建表 + 轻量迁移（幂等）
    │   ├── seed.py            # 旧版 3 章题库（69 题），供合并与兼容旧库
    │   ├── seed_programming_b.py # 九章 324 题题库（含合并旧题与自动补齐可视化）
    │   ├── seed_beginner.py   # 零基础代码实验室（新手村 1 单元 14 关 28 题，只追加不覆盖）
    │   ├── visual_codes.py    # 旧版 69 题的可视化演示代码映射
    │   ├── program_visual_codes.py # 新题库可视化映射：49 道 CSV 题 + 恢复旧题代码 + pandas 只读
    │   ├── program_visual_codes_entries.json # 新题库 49 道题的可视化源码
    │   ├── seed_visual_codes.py # 给旧版主课程幂等补齐 code（不清空进度）
    │   └── seed_leaderboard.py# 排行榜演示同学
    ├── scripts/               # seed_group_demo / check_* 校验 / build_*_preview 预览生成
    ├── requirements.txt
    └── README.md              # 后端详细说明
```

---

## 功能一览

### 学习链路
- **闯关海图**：首页把每一章画成一座主题岛，点章节岛进入章节页；章节页改用「关卡路线」——每关一张关卡卡（编号徽章、状态标签、星星、最佳分、复习/继续/开始按钮），推荐关卡带「出发」标签与脉冲圈，点卡片直接答题
- **答题**：逐题作答，立即判分并展示解析；支持单选、判断、填空、代码补全（多空）四种题型
- **章节拼图**：每一章一幅专属插画拼图（`snake` 青蛇草地 / `ocean` 鲸鱼列表 / `strings` 星夜字符串），**每幅拼图最多 16 块**：关卡少时一关发多块（1 关 → 2×2 = 4 块、2 关 → 4×2 = 8 块、3 关 → 3×3 = 9 块、4 关 → 4×3 = 12 块、5~8 关 → 每关 2 块），关卡多时（≥9 关）封顶 16 块、**完成多关才攒 1 块**（9 关 → 3×3、10~11 关 → 5×2、12~14 关 → 4×3、15 关 → 5×3、16 关及以上 → 4×4；如新手村 14 关 → 12 块，其中 2 关本次 +0 块）；**每关首次通关随机攒不重复碎片**（从还没拥有的编号里抽）；碎片集齐后进入拼图玩法页**用拖动把打乱的碎片放回原位**，拼好才能领奖；已拼好的拼图可以点「再拼一次」重新打乱重温（不重复发奖）
- **拼图奖励**：每章完成拼图发一次 **金币 + 专属外观**（按章节顺序循环）——第 1 章 +60 金币 + 专属头像框「拼图新星」（`f16`）、第 2 章 +100 金币 + 专属皮肤「拼图·深海蓝」（`puzzle_ocean`）、第 3 章 +150 金币 + 专属称号「拼图大师」（`puzzleking`），第 4 章起循环回头像框；奖励型外观不在商店出售、不看等级，只能拼图拿到
- **全题库代码可视化**：九章 324 题中 157 题、新手村 28 题都附带逐行代码（共 185 题，含 5 道 pandas 只读题）；逐行高亮并同步展示变量颜色、值轨迹、循环轮次、分支条件和折叠的运行输出；每道带代码的题有「小P课堂」提示，并可打开极简全屏「小P动画课堂」；选择题/判断题/填空题选项可拖进底部答案槽，也可以直接点选；多选和代码补全在页面内作答
- **结算**：得分、星级、正确率、逐题回顾；答完全部题目才能触发首次闯关奖励，首次通关结算页会提示「+N 拼图碎片」与本章累计进度（关卡多的章节某关可能本次 +0 块，此时只显示累计进度不显示「+0」）并可直达拼图页

### 成长体系
- **星级**：全对 3 星，正确率 ≥ 2/3 两星，≥ 1/3 一星；历史最佳只升不降
- **经验**：只在**首次完整闯关**发放 = 通关奖励（50 + 星级 × 30）+ 探索奖励（答对题数 × 15），重复挑战不刷分
- **金币**：同样每关只发一次（首通 `5 + 星级 × 2`），另有每日连签（`2 + 连签加成`，满 7 天再 +10）
- **等级 / 段位**：上限 Lv30；每 5 级一个段位（黑铁 → 青铜 → 白银 → 黄金 → 钻石 → 王者），跨段叫「晋级」
- **每日任务**：5 项完成 3 项可领（8 金币 + 40 EXP），进度按当天答题实时算、每天限领一次；累计 7/14/30 天发限定外观
- **小组共同任务**：组内每人都达标才能领（每日 5 金币，每周 15 金币 + 60 EXP），能看到卡在哪位队友身上
- **成就徽章**：14 枚（铜 / 银 / 金），按答题、订正、通关、三星、坚持等指标自动点亮并发金币
- **兑换商店**：金币兑换复活卡、续签卡、称号、头像框、皮肤；已解锁或买过的不重复出售
- **头像框**：14 款按等级解锁 + 2 款奖励限定（任务「任务之星」+ 第 1 章拼图「拼图新星」），佩戴校验在后端
- **称号**：17 个（商店 12 / 徽章奖励 3 / 任务奖励 1 / 拼图奖励 1），可佩戴在昵称下方
- **皮肤**：15 套配色（含 4 套深色、1 套满星限定、1 套任务限定、1 套拼图奖励），后端下发色板令牌，前端转 CSS 变量，全站跟随

### 辅助功能
- **错题本**：只收录「最新一次作答仍答错」的题，原地重做，答对自动移出
- **排行榜**：闯关进度 / 等级 / 每日打卡 / 学习小组 四张榜，一次请求全量返回
- **个人主页**：通关进度、正确率、平均分、学习天数、答题次数、金币与签到，外加章节拼图、头像框、皮肤、任务、徽章、称号的收集入口
- **答题体验**：连击计数与分档文案、连击音效、复活卡重答、震动反馈、静音开关、结算分数滚动与星级动画

### 题库内容

当前共 **2 门课程、40 关、352 题**；其中 **185 题带代码**（5 道 pandas 只读）。

- **程序设计基础B · 课程同步题库**：9 章 26 关 324 题；按《程序设计基础B》课件整理，头歌课程 69 题按知识点并入。324 题中 157 题带逐行代码（新题库原有 44 + 恢复旧版 64 + CSV 待支持清单补齐 49），5 道 pandas 只读，其余 167 道纯概念题暂不显示代码面板。
- **零基础 · 代码实验室（新手村）**：1 个单元 14 关 28 题，全部带代码；覆盖变量与输出、运算与更新、`for`/`while`、分支与跳出、比较大小、字符串、列表、累加、逻辑挑战、列表筛选、循环嵌套、中途退出。

### 代码实验室怎么玩

1. 打开带代码面板的题目（九章题库 157 题 + 新手村 28 题）。
2. 代码面板会逐步执行：当前行高亮，右侧同步显示变量值、最近几次变化、循环第几轮、条件是否成立；运行输出默认折叠，点击「运行输出」才展开。点代码面板右上角「看动画」可进入全屏的小P动画课堂。
3. 用 `‹` / `›` 单步，或点「播放」自动走完；「重置」回到第一行。
4. 答案是选择题时，把选项卡拖到虚线答案槽；不想拖也可以直接点选项，两种方式都会立即判分。判断题、填空题同样使用底部悬浮答案区。每道带代码的实验题下方「小P课堂」会给出本关的 3 条关键提示。
5. 选择题的代码面板不做文本输入，避免微信原生输入框盖住拖拽幽灵；代码补全仍在页面内用原有输入方式。

代码执行完全在小程序本地完成，不依赖远端 Python。升级九章题库使用 `python -m app.seed_programming_b --rebuild`（会重建九章题库并自动补齐 157 题可视化；执行前先备份 `app.db`），新手村使用 `python -m app.seed_beginner`。新版题库不再使用 `python -m app.seed` 更新；旧 3 章题库的 `app.seed_visual_codes` 保留兼容。

---

## 快速开始

### 1. 启动后端（必须先启动，前端才能跑）

```powershell
cd python-learning-backend

# 创建虚拟环境（Windows / Python 3.12+）
python -m venv venv
venv\Scripts\activate

# 安装依赖
pip install -r requirements.txt

# 创建 .env（首次运行必做）
# Windows PowerShell:
@"
DATABASE_URL=sqlite:///./app.db
SECRET_KEY=change-me-to-a-random-string
ACCESS_TOKEN_EXPIRE_MINUTES=10080
WX_APPID=
WX_SECRET=
"@ | Out-File -Encoding utf8 .env

# 建表 + 导入课程数据（含九章 324 题题库与新手村） + 排行榜演示同学
python -m app.init_db
python -m app.seed
python -m app.seed_programming_b
python -m app.seed_beginner
python -m app.seed_leaderboard

# 可选：小程序登录过一次后，跑 python scripts/seed_group_demo.py 生成小组任务演示数据
# 启动服务（端口 8001）
python -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

看到 `Uvicorn running on http://0.0.0.0:8001` 即成功。浏览器访问 `http://127.0.0.1:8001/docs` 可在线调试所有接口。

> 已有旧版数据库时，启动会自动建新表（`user_items` / `user_achievements` / `daily_claims` 等）并补齐新字段，不用删库。九章题库更新运行 `python -m app.seed_programming_b --rebuild`（会重建该课程题目并自动补齐可视化，建议先备份 `app.db`）；新手村用 `python -m app.seed_beginner`。旧版 3 章题库的 `python -m app.seed_visual_codes` 仅作兼容保留；全新导入依次运行 `init_db`、`seed`、`seed_programming_b`、`seed_beginner`。

### 2. 启动前端（微信小程序）

1. 打开微信开发者工具，点击 **「导入项目」**
2. **项目目录**选择 `python-learning-miniapp/`（⚠️ 注意是这个子目录，不是仓库根目录）
3. **AppID**：填你们自己的小程序 AppID，或点「测试号」
4. 检查 `python-learning-miniapp/utils/config.js` 里的 `BASE_URL`：

| 场景 | BASE_URL 填什么 |
|------|----------------|
| 开发者工具模拟器里跑 | `http://127.0.0.1:8001` |
| 手机真机调试（手机和电脑连同一个 WiFi） | `http://电脑的局域网IP:8001` |

5. 右上角 **「详情 → 本地设置」**，勾选 **「不校验合法域名」**
6. 点击 **编译**

> 本地开发默认走 mock 登录（`USE_MOCK_LOGIN = true` + 后端未配 `WX_APPID`），不需要真实 AppID 也能跑通全流程。要接真实微信登录时，把 `WX_APPID`/`WX_SECRET` 填进后端 `.env`，并把 `USE_MOCK_LOGIN` 改成 `false`。

---

## 已有旧版本？更新到 1.6.0

```powershell
# 1. 拉取最新代码（有本地改动先 git stash）
git checkout main
git pull origin main

# 2. 更新依赖（新增依赖很少，装一遍保险）
cd python-learning-backend
venv\Scripts\activate
pip install -r requirements.txt

# 3. 更新题库（九章 324 题，会重建该课程题目并自动补齐可视化）
python -m app.seed_programming_b --rebuild
# 同步新手村（已有旧库时幂等）
python -m app.seed_beginner

# 4. 重启后端
python -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload

# 5. （可选）小程序登录过一次后，跑一次小组任务演示数据
python scripts/seed_group_demo.py
```

- **不用删库**：启动时 `ensure_schema()` 会自动建 `user_items` / `user_achievements` / `daily_claims` 三张新表，并给 `users` 补上 `coins / title / checkin_streak / last_checkin_date`、给 `user_progress` 补上 `coins_awarded` 等列；老进度按「已发过经验 = 金币也领过」对齐一次标记，不会重复刷币，等级也不会掉。
- **题库增强**：九章题库 324 题中 157 题带代码（5 道 pandas 只读），新手村 1 单元 14 关 28 题全部带代码；升级后运行 `python -m app.seed_programming_b --rebuild` 会自动补齐，新手村用 `python -m app.seed_beginner`（幂等，不改旧关卡 id 和已有进度）。`app.seed_programming_b` 会自动调用新的 `app.program_visual_codes`，旧版 3 章题库的 `app.seed_visual_codes` 仅作兼容保留。
- **1.6.0 质量整改**：删除课件记忆类题目、补充 Python 代码题（九章题库 324 题），修复代码补全空位解析（连续 3+ 下划线视为一个空）与答题页“题目在下、实验室在上”的顺序；无需数据库迁移，重新编译小程序即可。
- **1.5.0 题库整合**：按课件重建为 9 章 26 关题库，头歌 69 题并入第 2、3 章，原「Python 程序设计（头歌）」课程会被移除（含该课程的答题记录）。执行 `python -m app.seed_programming_b --rebuild`，建议先备份 `app.db`；脚本幂等，重复执行不会重复插入。本次会同时补齐可视化代码。
- **不再使用 `python -m app.seed` 更新题库**：该命令会清空课程/关卡/题目后按旧结构重建，1.6.0 起请以 `seed_programming_b` 为准。
- **1.4.0 章节拼图玩法升级**：启动时 `ensure_schema()` 会自动建 `user_puzzle_pieces`（已收集碎片，user_id + unit_id + piece_no 唯一）与 `user_puzzles`（拼图完成与领奖记录）两张新表，**不用删库**；老用户已通关的关卡会在首次进入拼图页时自动补成随机不重复碎片；新增拼图玩法页 `pages/puzzle-play` 与 `POST /puzzles/{unit_id}/complete`；同时上线 3 个奖励型外观（头像框 `f16`、皮肤 `puzzle_ocean`、称号 `puzzleking`），它们不在商店出售。改完后**重启后端**（加载新表新路由）+ 小程序重新「编译」即可。
- `.env`、`venv`、`app.db` 都在 `.gitignore` 里，更新不会覆盖。
- 想清空旧进度重新开始：删除 `app.db` 后依次执行 `python -m app.init_db`、`python -m app.seed`、`python -m app.seed_programming_b`、`python -m app.seed_beginner`、`python -m app.seed_leaderboard`。
- **小程序端重新「编译」即可**（新增了商店 / 任务 / 徽章 / 称号页面），`utils/config.js` 的 `BASE_URL` 保持你自己的地址。

---

## 演示流程（首次打开会经历什么）

1. **首次启动** → `app.js` 自动调 `/auth/wx-login` 登录（未配密钥时自动 mock）
2. **学习页** → 拉课程树 + 各关进度 + 个人统计，渲染章节海岛图（一章一座岛 / 虚线航线）与段位经验条
3. **点章节岛 → 章节页** → 看本章进度，沿关卡路线挑一关逐题作答，立即判分；带代码的题会显示可逐行执行的代码面板，可看动画、拖动/点击选项作答，答对累计连击并播放对应音高的音效，答错可用复活卡重答一次
4. **答完全部题目** → 结算：分数逐格加分、星级弹出、经验与金币入账、升级/晋级提示、首次通关再加「+N 拼图碎片」提示（可点「去拼图 ›」）、错题回顾
5. **我的 / 章节页 → 拼图** → 每一章一幅专属拼图：已收集的碎片露出插画、未收集的块蒙雾带锁；碎片集齐后点「开始拼图」进入玩法页，按住打乱的碎片拖动到拼图板对应格子（已放好的也能拖走互换，过程中不提示对错；全部拼对才提示完成），完成后领金币与专属头像框 / 皮肤 / 称号；已拼好的拼图在完成页可点「再拼一次」重新打乱重温（只给完成提示，不重复发奖）
6. **我的 → 任务 / 徽章 / 称号 / 商店 / 皮肤** → 每日任务领奖与里程碑、徽章自动点亮、称号佩戴、金币兑换道具与外观
7. **排行 / 错题** → 四张榜单切换、错题原地重做

---

## 后端接口一览

| 方法 | 路径 | 说明 | 鉴权 |
|------|------|------|------|
| POST | `/auth/wx-login` | 登录，返回 JWT | ❌ |
| POST | `/auth/mock-login` | 调试用假登录 | ❌ |
| GET  | `/health` | 健康检查 | ❌ |
| GET  | `/courses` | 课程/单元/关卡树 | ✅ |
| GET  | `/levels/{id}/questions` | 关卡题目（不含答案） | ✅ |
| POST | `/answers` | 单题作答，返回判分+解析 | ✅ |
| POST | `/progress/levels/{id}/complete` | 结算本关，返回星级/经验/等级 | ✅ |
| GET  | `/progress/levels/{id}` | 查询本关进度 | ✅ |
| GET  | `/profile/stats` | 个人统计 + 等级经验 + 头像框/皮肤 | ✅ |
| GET  | `/profile/wrong-questions` | 错题列表 | ✅ |
| GET  | `/profile/frames` | 头像框列表与解锁状态 | ✅ |
| POST | `/profile/frame` | 佩戴头像框（校验等级） | ✅ |
| GET  | `/profile/skins` | 皮肤列表与解锁状态 | ✅ |
| POST | `/profile/skin` | 换皮肤（校验等级或满星） | ✅ |
| GET  | `/leaderboard` | 四张排行榜（闯关 / 等级 / 打卡 / 小组）+ 我的排名 | ✅ |
| GET  | `/shop` | 商店：金币余额、商品（道具 / 称号 / 头像框 / 皮肤）、签到状态 | ✅ |
| POST | `/shop/buy` | 用金币兑换商品 | ✅ |
| POST | `/shop/use` | 消耗一张道具（复活卡 / 续签卡） | ✅ |
| GET/POST | `/shop/checkin` | 每日连签状态 / 签到领金币 | ✅ |
| POST | `/shop/title` | 佩戴 / 摘下称号（商店侧） | ✅ |
| GET  | `/titles` | 称号图鉴（已拥有 / 佩戴中 / 获取来源） | ✅ |
| POST | `/titles/equip` | 佩戴 / 摘下称号（图鉴侧） | ✅ |
| GET  | `/achievements` | 成就徽章墙（进入即对账，自动点亮并结算奖励） | ✅ |
| GET  | `/tasks` | 每日任务 + 累计里程碑 + 小组共同任务 | ✅ |
| POST | `/tasks/claim` | 领取每日任务奖励 | ✅ |
| POST | `/tasks/group/claim` | 领取小组共同任务奖励 | ✅ |
| GET  | `/puzzles` | 章节拼图总览：每章排版、已收集碎片编号、待拼 / 已完成、奖励与关卡进度 | ✅ |
| POST | `/puzzles/{unit_id}/complete` | 拼图拼好后领奖（校验碎片已集齐，发金币 + 专属外观，幂等） | ✅ |

完整接口文档见 [python-learning-backend/API.md](python-learning-backend/API.md)。

---

## 关键规则（全站唯一口径）

| 规则 | 说明 | 代码位置 |
|------|------|----------|
| 星级 | 3 / 2 / 1 / 0，全对为 3 星 | `app/core/scoring.py` |
| 经验 | 首次闯关才发，重复挑战为 0 | `app/core/leveling.py` |
| 金币 | 同样每关只发一次（首通 `5 + 星×2`，重复闯关 0），另有每日连签 | `app/core/economy.py` |
| 每日任务 | 5 项完成 3 项领奖（8 金币 + 40 EXP）；累计 7/14/30 天发限定外观 | `app/core/daily.py` |
| 成就徽章 | 14 枚，按答题/通关/三星/订正等指标自动点亮 | `app/core/achievements.py` |
| 小组任务 | 全员达成才能领（每日 5 金币、每周 15 金币 + 60 EXP） | `app/core/group_task.py` |
| 等级 | `need(lv) = 120 + 100×(lv-1) + 12×(lv-1)²`，上限 Lv30 | `app/core/leveling.py` |
| 头像框 | 14 款按等级解锁 + 2 款奖励限定（任务 / 第 1 章拼图，`unlock_type="reward"`） | `app/core/leveling.py` |
| 皮肤解锁 | 等级解锁 或 全部关卡 3 星；奖励型只看是否拿到（任务 / 拼图发放） | `app/core/skins.py` |
| 兑换商店 | 售价统一在 `PRICE` 改一处；已拥有、等级已解锁的不再出售 | `app/core/shop.py` |
| 称号 | 17 个（商店 12 / 徽章 3 / 任务 1 / 拼图 1），佩戴走后端校验 | `app/core/titles.py` |
| 道具 | 复活卡（每题重答一次）、续签卡（断签补一天），库存记在 `user_items` | `app/core/inventory.py` |
| 章节拼图 | 每章一幅专属插画，**每幅最多 16 块**：关卡少一关发 2~4 块，关卡多（≥9 关）封顶 16 块且完成多关才攒 1 块；每关首次通关**随机发不重复碎片**（落库 `user_puzzle_pieces`）；碎片集齐后亲手拼好调 `POST /puzzles/{unit_id}/complete` 领金币 + 专属外观（`user_puzzles` 幂等记录） | `app/core/puzzle.py` |

---

## 常见问题

**Q: 前端打开后一直"网络请求失败"？**
A: 检查 3 件事：① 后端是否已在 8001 端口启动；② `config.js` 的 `BASE_URL` 是否正确；③ 微信开发者工具是否勾选了"不校验合法域名"。

**Q: 手机真机调试请求不到后端？**
A: 手机和电脑必须连**同一个 WiFi**，`config.js` 里的 IP 改成电脑的局域网 IP（`ipconfig` 查 IPv4），并放行防火墙 8001 端口。

**Q: 每次打开都新建用户，进度丢了？**
A: 保持 `config.js` 里 `USE_MOCK_LOGIN = true`，`MOCK_CODE` 用一个固定字符串（比如你的学号）。后端未配 `WX_APPID` 时会用它当 openid，保证每次都是同一个用户。

**Q: 排行榜里没有别人？**
A: 在后端目录执行 `python -m app.seed_leaderboard` 生成 12 位演示同学（可重复运行，不会动真实用户）。

**Q: 小组任务一直显示「还有队友没完成」，领不了奖？**
A: 正常——小组任务要求组内**每个成员**当天都完成 3 项每日任务。演示时可以跑 `python scripts/seed_group_demo.py`，脚本会把测试号拉进「变量小分队」并给队友补上当天记录；第二天想再看效果需要重跑一次。

**Q: 怎么导入新的课程/题目？**
A: 九章题库的题目和关卡在 `python-learning-backend/app/seed_programming_b.py`；新题库的代码演示在 `app/program_visual_codes.py` 与 `app/program_visual_codes_entries.json`。修改后执行 `python -m app.seed_programming_b --rebuild` 会自动补齐可视化；新手村在 `app/seed_beginner.py`，用 `python -m app.seed_beginner` 追加/合并。旧版 3 章题库仍可用 `app/seed.py`、`app/visual_codes.py` 与 `python -m app.seed_visual_codes` 维护。

---

## 技术栈

| 层 | 技术 |
|----|------|
| 前端 | 微信原生小程序（无框架）+ 自定义组件 / CSS 变量换肤 |
| 后端 | FastAPI + SQLAlchemy + SQLite |
| 鉴权 | JWT (python-jose) |
| 数据库 | SQLite（后续可平滑切换 MySQL） |
