"""主课程每一题的可视化代码。

这里只保存“用于代码实验室演示”的完整代码，判分仍然由 seed.py 中的
correct_answer 决定。代码按关卡标题和题目顺序一一对应，可以单独执行
`python -m app.seed_visual_codes` 把代码补给已有数据库中的主课程题目，
不会清空课程、关卡或用户进度。
"""
from app.core.database import SessionLocal
from app.models.course import Course, Level, Unit
from app.models.question import Question

MAIN_COURSE_TITLE = "Python 程序设计"


def _c(*lines: str) -> str:
    return "\n".join(lines)


# 关卡标题 -> 与该关卡题目顺序一一对应的演示代码。
VISUAL_CODES = {
    "行与缩进": [
        _c(
            "score = 90",
            "if score >= 60:",
            '    print("及格")',
        ),
        _c(
            "score = 80",
            "if score >= 60:",
            '    print("及格")',
            '    print("继续加油")',
        ),
        _c(
            "if True:",
            '    print("缩进一致")',
        ),
        _c(
            "x = 1; y = 2",
            "print(x + y)",
        ),
        _c(
            "a = 3; b = 4",
            "print(a + b)",
        ),
        _c(
            "a = 1; b = 2",
            "print(a + b)",
        ),
    ],
    "标识符与保留字": [
        _c(
            '_name = "小P"',
            "print(_name)",
        ),
        _c(
            'Name = "大写"',
            'name = "小写"',
            "print(Name, name)",
        ),
        _c(
            "# 变量名不能以数字开头",
            'name2 = "合法"',
            "print(name2)",
        ),
        _c(
            'for word in ["if", "for"]:',
            "    print(word)",
        ),
        _c(
            "import keyword",
            "print(keyword.kwlist[0])",
        ),
        _c(
            "import keyword",
            "print(len(keyword.kwlist))",
        ),
    ],
    "注释": [
        _c(
            "# 这是一条注释",
            "score = 10",
            "print(score)",
        ),
        _c(
            "# 第一行注释",
            "# 第二行注释",
            'print("注释不会执行")',
        ),
        _c(
            "# 这一行不会执行",
            'print("只打印这一行")',
        ),
        _c(
            'print("三引号也能当注释")',
            "# 这里用一个普通注释作演示",
        ),
        _c(
            "# 注释以 # 开头",
            "a = 5",
            "print(a)",
        ),
        _c(
            "a = 5",
            "# 输出结果",
            "print(a)",
        ),
    ],
    "输入输出": [
        _c(
            "# 输入示例：小P",
            "name = input()",
            'print("你好，" + name)',
        ),
        _c(
            "value = 100 / 200",
            'print("100 / 200 = %f" % value)',
        ),
        _c(
            'print("a", "b", sep="-")',
        ),
        _c(
            "# 输入示例：18",
            "age = input()",
            "age = int(age)",
            "print(age + 1)",
        ),
        _c(
            'print("a", end="")',
            'print("b")',
        ),
        _c(
            "# 输入示例：3",
            "a = int(input())",
            "# 输入示例：4",
            "b = int(input())",
            "print(a + b)",
        ),
    ],
    "列表元素的增删改": [
        _c(
            'guests = ["Tom", "Jerry"]',
            'guests.append("Spike")',
            "print(guests)",
        ),
        _c(
            'guests = ["Tom", "Jerry", "Spike"]',
            "deleted = guests.pop(1)",
            "print(deleted)",
            "print(guests)",
        ),
        _c(
            "numbers = [1, 2, 2, 3]",
            "numbers.remove(2)",
            "print(numbers)",
        ),
        _c(
            'guests = ["Tom", "Jerry"]',
            'guests.insert(1, "Spike")',
            "print(guests)",
        ),
        _c(
            'guests = ["a", "b"]',
            'guests.append("c")',
            "print(guests)",
        ),
        _c(
            'guests = ["Tom", "Jerry", "Spike"]',
            "deleted = guests.pop()",
            "guests.insert(1, deleted)",
            "print(guests)",
        ),
    ],
    "列表元素的排序": [
        _c(
            "nums = [3, 1, 2]",
            "nums.sort()",
            "print(nums)",
        ),
        _c(
            "nums = [3, 1, 2]",
            "nums.sort(reverse=True)",
            "print(nums)",
        ),
        _c(
            "nums = [3, 1, 2]",
            "result = nums.sort()",
            "print(nums)",
            "print(result)",
        ),
        _c(
            "nums = [3, 1, 2]",
            "nums.reverse()",
            "print(nums)",
            "nums.sort(reverse=True)",
            "print(nums)",
        ),
        _c(
            "nums = [3, 1, 2]",
            "nums.sort(reverse=True)",
            "print(nums)",
        ),
        _c(
            'guests = ["Cindy", "Alice", "Bob"]',
            "guests.sort()",
            "print(guests)",
        ),
    ],
    "数值列表：用数字说话": [
        _c(
            "nums = list(range(1, 5))",
            "print(nums)",
        ),
        _c(
            "nums = [4, 8, 2]",
            "print(max(nums))",
        ),
        _c(
            "nums = list(range(0, 10, 2))",
            "print(nums)",
        ),
        _c(
            "nums = list(range(0, 10, 3))",
            "print(nums)",
        ),
        _c(
            "nums = [4, 8, 2]",
            "print(len(nums))",
        ),
        _c(
            "nums = list(range(1, 6))",
            "result = max(nums) - min(nums)",
            "print(result)",
        ),
    ],
    "列表切片": [
        _c(
            "nums = [1, 2, 3, 4, 5]",
            "print(nums[1:3])",
        ),
        _c(
            'letters = ["a", "b", "c", "d", "e"]',
            "print(letters[-3:])",
        ),
        _c(
            "nums = [0, 1, 2, 3]",
            "print(nums[1:3])",
        ),
        _c(
            "nums = [0, 1, 2, 3, 4]",
            "print(nums[::2])",
        ),
        _c(
            "my_list = [0, 1, 2, 3, 4]",
            "print(my_list[1:4:2])",
        ),
        _c(
            'my_menu = ["a", "b", "c", "d", "e", "f"]',
            "result = my_menu[-3:]",
            "print(result)",
        ),
    ],
    "字符串的拼接：名字的组成": [
        _c(
            'first = "Hello"',
            'last = "World"',
            'full = first + " " + last',
            "print(full)",
        ),
        _c(
            'print("Hello", "World")',
        ),
        _c(
            "# 输入示例：18",
            "age = input()",
            'print("我今年" + age + "岁")',
        ),
        _c(
            'print("年龄：" + str(18))',
        ),
        _c(
            'name = "小P"',
            'print(f"你好，{name}")',
        ),
        _c(
            'print("a", "b", sep="-")',
        ),
        _c(
            "# 输入示例：小明",
            "first_name = input()",
            "# 输入示例：同学",
            "last_name = input()",
            'full_name = first_name + " " + last_name',
            "print(full_name)",
        ),
    ],
    "字符转换": [
        _c(
            'text = "Hello World"',
            "print(len(text))",
        ),
        _c(
            'text = "hello world"',
            "print(text.title())",
        ),
        _c(
            'text = "hello"',
            "upper_text = text.upper()",
            "print(text)",
            "print(upper_text)",
        ),
        _c(
            'text = "  hi  "',
            "print(text.strip())",
        ),
        _c(
            'text = "  hi  "',
            'print("[" + text.strip() + "]")',
        ),
        _c(
            'text = "hello"',
            "print(len(text))",
        ),
        _c(
            'text = "  hello world  "',
            "text = text.strip()",
            "text = text.title()",
            "print(len(text))",
        ),
    ],
    "字符串查找与替换": [
        _c(
            'sentence = "abcdef"',
            'print(sentence.find("cd"))',
        ),
        _c(
            'sentence = "abcdef"',
            'print(sentence.find("xy"))',
        ),
        _c(
            'text = "hello"',
            'result = text.replace("l", "L")',
            "print(text)",
            "print(result)",
        ),
        _c(
            "parts = 'a b  c'.split()",
            "print(parts)",
        ),
        _c(
            'print("hello".replace("l", "L"))',
        ),
        _c(
            "parts = 'a,b,c'.split(',')",
            "print(parts)",
        ),
        _c(
            'sentence = "one day at a time"',
            'pos = sentence.find("day")',
            "print(pos)",
        ),
    ],
}


def apply_visual_codes(db=None) -> dict:
    """把演示代码补齐到已有主课程题目上，按关卡标题和题目顺序匹配。"""
    owns_session = db is None
    if owns_session:
        db = SessionLocal()
    updated = 0
    missing = []
    try:
        course = db.query(Course).filter(Course.title == MAIN_COURSE_TITLE).first()
        if not course:
            return {"updated": 0, "missing": list(VISUAL_CODES)}
        for level_title, codes in VISUAL_CODES.items():
            level = (
                db.query(Level)
                .join(Unit, Level.unit_id == Unit.id)
                .filter(Unit.course_id == course.id, Level.title == level_title)
                .order_by(Level.order_index)
                .first()
            )
            if not level:
                missing.append(level_title)
                continue
            questions = (
                db.query(Question)
                .filter(Question.level_id == level.id)
                .order_by(Question.order_index)
                .all()
            )
            if len(questions) != len(codes):
                missing.append(f"{level_title}（题目数不匹配）")
                continue
            for question, code in zip(questions, codes):
                question.code = code
                updated += 1
        db.commit()
        return {"updated": updated, "missing": missing}
    except Exception:
        db.rollback()
        raise
    finally:
        if owns_session:
            db.close()


if __name__ == "__main__":
    from app.init_db import ensure_schema

    ensure_schema()
    result = apply_visual_codes()
    print(f"主课程代码可视化已同步：{result['updated']} 题")
    if result["missing"]:
        print("未匹配的关卡：" + "、".join(result["missing"]))
