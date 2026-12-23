"""零基础代码实验室：独立追加的新手课程。

设计原则：
1. 只追加，不删除、不重排已有课程/关卡/题目；
2. 旧库已有的 69 题、11 关、进度 id 全部保持不变；
3. 课程 order_index=-1，首页会把它显示在最前面；
4. 重新执行是幂等的：按单元/关卡标题补齐缺失内容，已有 id 和进度不动；
5. 旧版曾拆成三个单元；新版统一收进「新手村」，移动关卡时保留关卡 id 与进度。

运行：python -m app.seed_beginner
"""
import json

from app.core.database import SessionLocal
from app.init_db import ensure_schema
from app.models.course import Course, Level, Unit
from app.models.question import Question

COURSE_TITLE = "零基础 · 代码实验室"
COURSE_DESC = "拖动答案，亲眼看变量在内存里一步步变化"

UNIT_TITLE = "新手村"
UNIT_DESC = "从变量、循环到分支，跟着小P一关一关看动画"
LEGACY_UNIT_TITLES = (
    "新手村 · 代码可视化",
    "新手村 · 动画学院",
    "新手村 · 动画挑战",
)


def _visual(stem: str, code: str, options: list[str], answer: str, explanation: str) -> dict:
    return {
        "question_type": "single_choice",
        "stem": stem,
        "code": code,
        "options": options,
        "correct_answer": answer,
        "explanation": explanation,
    }


def _visual_fill(stem: str, code: str, answer: str, explanation: str) -> dict:
    """带代码的填空题：同样可以逐帧演示，只是提交方式改为输入。"""
    return {
        "question_type": "fill_blank",
        "stem": stem,
        "code": code,
        "options": [],
        "correct_answer": answer,
        "explanation": explanation,
    }


LEVELS = [
    {
        "title": "变量和输出",
        "questions": [
            _visual(
                "这段代码运行后，屏幕会输出什么？",
                'x = 3\nx += 2\nprint(x)',
                ["3", "2", "5", "8"],
                "C",
                "x 先存 3，再在原来的值上加 2，所以变成 5。",
            ),
            _visual(
                "两个变量一起参与乘法，结果是多少？",
                'a = 4\nb = 2\nprint(a * b)',
                ["6", "8", "42", "2"],
                "B",
                "a 是 4，b 是 2，相乘得到 8。",
            ),
        ],
    },
    {
        "title": "运算与更新",
        "questions": [
            _visual(
                "分数加上 5 分后，输出是多少？",
                'score = 60\nscore += 5\nprint(score)',
                ["60", "65", "5", "605"],
                "B",
                "+= 5 等价于 score = score + 5，所以从 60 变成 65。",
            ),
            _visual(
                "总价是怎么算出来的？",
                'price = 12\ncount = 3\ntotal = price * count\nprint(total)',
                ["15", "36", "123", "4"],
                "B",
                "total 保存的是计算结果：12 × 3 = 36。",
            ),
        ],
    },
    {
        "title": "for 循环",
        "questions": [
            _visual(
                "列表里小于 60 的分数有几个？",
                'scores = [58, 72, 49]\ncount = 0\nfor score in scores:\n    if score < 60:\n        count += 1\nprint(count)',
                ["0", "1", "2", "3"],
                "C",
                "58 和 49 都小于 60，循环里 count 依次从 0 加到 2。",
            ),
            _visual(
                "循环把列表里的数全部加起来，结果是多少？",
                'total = 0\nfor n in [1, 2, 3]:\n    total += n\nprint(total)',
                ["3", "5", "6", "123"],
                "C",
                "三次循环分别加 1、2、3，所以 total 最后是 6。",
            ),
        ],
    },
    {
        "title": "while 条件",
        "questions": [
            _visual(
                "倒计时循环会按什么顺序输出？",
                'i = 3\nwhile i > 0:\n    print(i)\n    i -= 1\nprint("Go!")',
                ["1 → 2 → 3 → Go!", "3 → 2 → 1 → Go!", "3 → 2 → 1", "程序陷入死循环"],
                "B",
                "i 依次是 3、2、1，循环结束后再输出 Go!。",
            ),
            _visual(
                "n 每次翻倍，循环结束后输出多少？",
                'n = 2\nwhile n < 10:\n    n *= 2\nprint(n)',
                ["8", "10", "16", "32"],
                "C",
                "n 的变化是 2 → 4 → 8 → 16，16 不小于 10，循环停止。",
            ),
        ],
    },
    {
        "title": "分支与跳出",
        "questions": [
            _visual(
                "continue 和 break 让程序输出了什么？",
                'for i in range(1, 6):\n    if i == 2:\n        continue\n    if i == 4:\n        break\n    print(i)',
                ["1, 2, 3", "1, 3", "1, 3, 5", "1, 2, 3, 4, 5"],
                "B",
                "i=2 时 continue 跳过本轮；i=4 时 break 提前结束；只输出 1 和 3。",
            ),
            _visual(
                "遇到 3 就结束循环，输出是什么？",
                'for i in range(1, 5):\n    if i == 3:\n        break\n    print(i)',
                ["1, 2, 3, 4", "1, 2", "1, 2, 3", "3"],
                "B",
                "i=1、2 正常输出；i=3 时 break 直接结束整个循环。",
            ),
        ],
    },
]

ANIMATION_LEVELS = [
    {
        "title": "比较大小",
        "questions": [
            _visual(
                "代码会比出什么结果？",
                'a = 7\nb = 4\nprint(a > b)',
                ["True", "False", "7", "4"],
                "A",
                "7 大于 4，比较表达式的结果是 True。",
            ),
            _visual(
                "58 分达到 60 分的及格线了吗？",
                'score = 58\npass_line = 60\nprint(score >= pass_line)',
                ["True", "False", "60", "58"],
                "B",
                "58 小于 60，所以 score >= pass_line 的结果是 False。",
            ),
        ],
    },
    {
        "title": "字符串会说话",
        "questions": [
            _visual(
                "两段文字拼在一起，会输出什么？",
                'name = "小P"\nprint("你好，" + name)',
                ["你好，小P", "你好，name", "小P", "你好+小P"],
                "A",
                '"你好，" 和 name 里的 "小P" 用 + 拼接成「你好，小P」。',
            ),
            _visual(
                "len() 会数出几个字符？",
                'word = "python"\nprint(len(word))',
                ["6", "7", "python", "1"],
                "A",
                "python 一共有 6 个字符，所以 len(word) 是 6。",
            ),
        ],
    },
    {
        "title": "列表小火车",
        "questions": [
            _visual(
                "列表里第二个元素是什么？",
                'fruits = ["苹果", "香蕉", "葡萄"]\nprint(fruits[1])',
                ["苹果", "香蕉", "葡萄", "1"],
                "B",
                "下标从 0 开始：fruits[0] 是苹果，fruits[1] 是香蕉。",
            ),
            _visual(
                "首尾两个数加起来是多少？",
                'nums = [10, 20, 30]\nprint(nums[0] + nums[2])',
                ["30", "40", "50", "10"],
                "B",
                "nums[0] 是 10，nums[2] 是 30，相加得到 40。",
            ),
        ],
    },
    {
        "title": "累加小能手",
        "questions": [
            _visual(
                "循环结束后 total 是多少？",
                'total = 0\nfor n in [2, 4, 6]:\n    total += n\nprint(total)',
                ["6", "10", "12", "246"],
                "C",
                "total 依次加 2、4、6，得到 12。",
            ),
            _visual(
                "把 1 到 4 加起来，结果是多少？",
                'total = 0\nfor n in range(1, 5):\n    total += n\nprint(total)',
                ["4", "10", "15", "24"],
                "B",
                "range(1, 5) 取出 1、2、3、4，总和是 10。",
            ),
        ],
    },
    {
        "title": "逻辑大挑战",
        "questions": [
            _visual(
                "两个条件都成立吗？",
                'age = 20\nhas_ticket = True\nprint(age >= 18 and has_ticket)',
                ["True", "False", "20", "1"],
                "A",
                "age >= 18 成立，has_ticket 也是 True，and 两边都成立，结果 True。",
            ),
            _visual(
                "not 会把结果变成什么？",
                'is_weekend = False\nprint(not is_weekend)',
                ["True", "False", "None", "0"],
                "A",
                "is_weekend 是 False，not False 的结果是 True。",
            ),
        ],
    },
]

CHALLENGE_LEVELS = [
    {
        "title": "列表筛选",
        "questions": [
            _visual(
                "这段代码最后会输出什么？",
                'nums = [4, 9, 2, 7]\ntotal = 0\nfor n in nums:\n    if n > 5:\n        total += n\nprint(total)',
                ["11", "16", "20", "22"],
                "B",
                "total 只加上大于 5 的数：9 + 7 = 16，4 和 2 不满足条件。",
            ),
            _visual_fill(
                "代码运行后 total 是多少？请填写数字。",
                'nums = [2, 5, 8, 1]\ntotal = 0\nfor n in nums:\n    if n >= 5:\n        total += n\nprint(total)',
                "13",
                "5 和 8 满足 >= 5，所以 total = 5 + 8 = 13；1 和 2 不会加入。",
            ),
        ],
    },
    {
        "title": "while 累加",
        "questions": [
            _visual(
                "循环结束时 total 是多少？",
                'n = 1\ntotal = 0\nwhile n <= 4:\n    total += n\n    n += 1\nprint(total)',
                ["4", "8", "10", "15"],
                "C",
                "n 依次是 1、2、3、4，total = 1 + 2 + 3 + 4 = 10；n 变成 5 后条件不成立。",
            ),
            _visual_fill(
                "倒着累加到 0，最后输出多少？请填写数字。",
                'n = 5\ntotal = 0\nwhile n > 0:\n    total += n\n    n -= 1\nprint(total)',
                "15",
                "total = 5 + 4 + 3 + 2 + 1 = 15；n 变成 0 后循环停止。",
            ),
        ],
    },
    {
        "title": "循环嵌套",
        "questions": [
            _visual(
                "两层循环结束后，total 是多少？",
                'total = 0\nfor i in range(1, 3):\n    for j in range(1, 3):\n        total += i * j\nprint(total)',
                ["6", "9", "12", "18"],
                "B",
                "外层 i=1 时加上 1 和 2，i=2 时加上 2 和 4，合计 9。",
            ),
            _visual_fill(
                "内层 j 会取 1、2、3，最后 result 是多少？请填写数字。",
                'result = 0\nfor i in range(1, 3):\n    for j in range(1, 4):\n        result += i + j\nprint(result)',
                "21",
                "i=1 时累加 2+3+4=9，i=2 时累加 3+4+5=12，总分 21。",
            ),
        ],
    },
    {
        "title": "中途退出",
        "questions": [
            _visual(
                "break 和 continue 一起出现时，total 是多少？",
                'total = 0\nfor n in range(1, 7):\n    if n == 4:\n        break\n    if n == 2:\n        continue\n    total += n\nprint(total)',
                ["4", "6", "9", "10"],
                "A",
                "n=1 时加 1，n=2 被跳过，n=3 时加 3，n=4 时整个循环结束，所以 total=4。",
            ),
            _visual_fill(
                "遇到 5 就停止，跳过 3，最后 total 是多少？",
                'total = 0\nfor n in range(1, 6):\n    if n == 3:\n        continue\n    if n == 5:\n        break\n    total += n\nprint(total)',
                "7",
                "n=1、2、4 会加入 total，n=3 被跳过，n=5 时循环结束：1+2+4=7。",
            ),
        ],
    },
]

ALL_LEVELS = LEVELS + ANIMATION_LEVELS + CHALLENGE_LEVELS


def _add_questions(db, level: Level, questions: list[dict]) -> int:
    for idx, q in enumerate(questions):
        db.add(
            Question(
                level_id=level.id,
                question_type=q["question_type"],
                stem=q["stem"],
                code=q.get("code"),
                options=json.dumps(q["options"], ensure_ascii=False),
                correct_answer=q["correct_answer"],
                explanation=q["explanation"],
                order_index=idx,
            )
        )
    return len(questions)


def seed_beginner() -> dict:
    """幂等补齐代码实验室，并把旧版三个单元合并成「新手村」。"""
    ensure_schema()
    db = SessionLocal()
    try:
        course = db.query(Course).filter(Course.title == COURSE_TITLE).first()
        course_created = False
        if not course:
            course = Course(
                title=COURSE_TITLE,
                description=COURSE_DESC,
                order_index=-1,
            )
            db.add(course)
            db.flush()
            course_created = True
        elif course.order_index != -1:
            # 兼容之前可能用 0 排序插过一版的情况
            course.order_index = -1

        added_units = 0
        added_levels = 0
        added_questions = 0
        merged = False

        # 优先复用已有的「新手村」；否则把最早的旧版单元改成「新手村」，
        # 这样旧关卡 id 和用户进度都能原样保留。
        unit = (
            db.query(Unit)
            .filter(Unit.course_id == course.id, Unit.title == UNIT_TITLE)
            .order_by(Unit.order_index.asc(), Unit.id.asc())
            .first()
        )
        if not unit:
            legacy_units = (
                db.query(Unit)
                .filter(
                    Unit.course_id == course.id,
                    Unit.title.in_(LEGACY_UNIT_TITLES),
                )
                .order_by(Unit.order_index.asc(), Unit.id.asc())
                .all()
            )
            if legacy_units:
                unit = legacy_units[0]
                unit.title = UNIT_TITLE
                merged = True
            else:
                unit = Unit(
                    course_id=course.id,
                    title=UNIT_TITLE,
                    description=UNIT_DESC,
                    order_index=0,
                )
                db.add(unit)
                db.flush()
                added_units += 1

        if unit.description != UNIT_DESC:
            unit.description = UNIT_DESC
            merged = True
        if unit.order_index != 0:
            unit.order_index = 0
            merged = True

        course_levels = (
            db.query(Level)
            .join(Unit, Level.unit_id == Unit.id)
            .filter(Unit.course_id == course.id)
            .order_by(Level.id.asc())
            .all()
        )
        levels_by_title: dict[str, list[Level]] = {}
        for level in course_levels:
            levels_by_title.setdefault(level.title, []).append(level)

        for idx, level_data in enumerate(ALL_LEVELS):
            candidates = levels_by_title.get(level_data["title"], [])
            level = next((item for item in candidates if item.unit_id == unit.id), None)
            if level is None:
                level = next(iter(candidates), None)

            if level is None:
                level = Level(
                    unit_id=unit.id,
                    title=level_data["title"],
                    order_index=idx,
                )
                db.add(level)
                db.flush()
                added_levels += 1
                added_questions += _add_questions(db, level, level_data["questions"])
                continue

            if level.unit_id != unit.id:
                level.unit_id = unit.id
                merged = True
            if level.order_index != idx:
                level.order_index = idx
                merged = True

        db.flush()

        removed_units = 0
        legacy_units = (
            db.query(Unit)
            .filter(
                Unit.course_id == course.id,
                Unit.id != unit.id,
                Unit.title.in_(LEGACY_UNIT_TITLES),
            )
            .all()
        )
        for legacy_unit in legacy_units:
            if db.query(Level).filter(Level.unit_id == legacy_unit.id).count() == 0:
                db.delete(legacy_unit)
                removed_units += 1

        db.commit()
        skipped = (
            not course_created
            and added_units == 0
            and added_levels == 0
            and added_questions == 0
            and not merged
            and removed_units == 0
        )
        if skipped:
            print("代码实验室已完整存在（新手村已整合），跳过追加")
        elif added_units or added_levels or added_questions:
            print(
                f"代码实验室已追加：{1 if course_created else 0} 课程 / "
                f"{added_units} 单元 / {added_levels} 关卡 / "
                f"{added_questions} 题（id 从现有数据之后追加）"
            )
            if merged or removed_units:
                print(
                    f"新手村已整合：清理 {removed_units} 个旧单元，"
                    "保留原有单元/关卡 id 与进度"
                )
        else:
            print(
                f"新手村已整合：保留原有单元/关卡 id 与进度，"
                f"清理 {removed_units} 个旧单元"
            )
        return {
            "course_id": course.id,
            "units": added_units,
            "levels": added_levels,
            "questions": added_questions,
            "skipped": skipped,
            "merged": merged or removed_units > 0,
        }
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    # 旧库的 questions 表可能还没有 code 列；先走一次和启动时相同的
    # 轻量迁移，再追加课程，保证 `python -m app.seed_beginner` 可独立使用。
    ensure_schema()
    seed_beginner()
