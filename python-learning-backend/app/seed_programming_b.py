"""程序设计基础B（2025-2026-2）课程同步题库。

依据课件 CH1–CH9 整理：Python 与 AI 编程简介、基础语法与数据类型、列表与元组、
控制结构、字典与集合、函数、类、AI Coding、AI 协同数据分析基础。

题库来源合并为这一门课：
- 课件九章题库（本文件 CHAPTERS）；
- 原「Python 程序设计（头歌）」11 关 69 题，按知识点并入第 2、3 章现有关卡
  （映射见 EDUCODER_LEVEL_MAP），并按题干去重；
- 合并完成后删除原头歌课程及其答题记录、闯关进度、章节拼图记录。

设计原则：
1. 章节结构固定为课件九章，不新增章节；
2. 幂等：按「课程标题 → 单元标题 → 关卡标题 → 题干」逐层补齐，重复执行不重复插入；
3. 题型沿用现有约定：single_choice / true_false / fill_blank / code_fill；
4. 带 code 的题目可在小程序内逐行演示；代码需使用前端本地解释器支持的语法。
   新题库的可视化代码由 app.program_visual_codes 在 seed 末尾补齐
   （旧题库 64 题 + CSV 待支持清单 49 题，pandas 题只读展示）。

运行：python -m app.seed_programming_b
"""
import json

from app.core.database import SessionLocal
from app.init_db import ensure_schema
from app.models.answer import AnswerRecord
from app.models.course import Course, Level, Unit
from app.models.progress import UserProgress
from app.models.puzzle import UserPuzzle, UserPuzzlePiece
from app.models.question import Question
from app.program_visual_codes import apply_program_visual_codes
from app.seed import COURSE as EDUCODER_COURSE, UNITS as EDUCODER_UNITS

COURSE_TITLE = "程序设计基础B · 课程同步题库"
COURSE_DESC = "按 2025-2026-2 课件 9 章同步整理：判断、填空、代码补全与代码演示"


# ===== 题目构造小工具（与 app/seed.py 的约定保持一致）=====
def _v(stem, code, options, answer, explanation):
    """带代码演示的单选题。"""
    return {
        "question_type": "single_choice",
        "stem": stem,
        "code": code,
        "options": options,
        "correct_answer": answer,
        "explanation": explanation,
    }


def _mcq(stem, options, answer, explanation):
    return {
        "question_type": "single_choice",
        "stem": stem,
        "options": options,
        "correct_answer": answer,
        "explanation": explanation,
    }


def _tf(stem, is_true, explanation):
    return {
        "question_type": "true_false",
        "stem": stem,
        "options": ["正确", "错误"],
        "correct_answer": "A" if is_true else "B",
        "explanation": explanation,
    }


def _fill(stem, answer, explanation):
    return {
        "question_type": "fill_blank",
        "stem": stem,
        "options": [],
        "correct_answer": answer,
        "explanation": explanation,
    }


def _code(stem, answers, explanation):
    return {
        "question_type": "code_fill",
        "stem": stem,
        "options": [],
        "correct_answer": json.dumps(answers, ensure_ascii=False),
        "explanation": explanation,
    }


def _vfill(stem, code, answer, explanation):
    """带代码演示的填空题：先读代码，再填结果。"""
    q = _fill(stem, answer, explanation)
    q["code"] = code
    return q


# ============================================================
# 第 1 章 Python 与 AI 编程简介
# ============================================================
CH1 = {
    "title": "第1章 Python 与 AI 编程简介",
    "description": "Python 是什么、能做什么、怎么搭环境，以及 AI 辅助编程入门",
    "levels": [
        {
            "title": "认识 Python",
            "questions": [
                _v(
                    "Python 的创始人是谁？",
                    'print("Hello, Python!")',
                    ["Guido van Rossum", "James Gosling", "Anders Hejlsberg", "Tim Peters"],
                    "A",
                    "Guido van Rossum 于 1991 年发布 Python 0.9.0，名字取自他喜欢的喜剧团体 Monty Python。",
                ),
                _tf(
                    "Python 是一门开源、免费、面向对象的脚本编程语言。",
                    True,
                    "课件对 Python 的定义就是开源免费、简单易学、面向对象的脚本语言。",
                ),
                _mcq(
                    "Python 2 正式结束支持是在哪一年？",
                    ["2008 年", "2015 年", "2020 年", "2023 年"],
                    "C",
                    "Python 2.0 于 2000 年发布，2020 年正式结束维护；Python 3.0 发布于 2008 年。",
                ),
                _mcq(
                    "下列哪一项不是课件中列出的 Python 典型应用场景？",
                    ["数据分析与可视化", "网络爬虫", "操作系统内核开发", "计算机视觉"],
                    "C",
                    "课件列举了网站开发、爬虫、计算机视觉、生成艺术、路径规划等，操作系统内核通常用 C 编写。",
                ),
                _mcq(
                    "关于“Python 中处理的一切都是对象”，下列理解正确的是？",
                    ["只有数字是对象", "只有自定义类的实例才是对象", "数字、字符串、函数等一切数据都是对象", "对象必须手动创建"],
                    "C",
                    "对象是 Python 最基本的概念，数字、字符串、列表、函数等都是对象。",
                ),
                _fill(
                    "查看对象身份（内存地址）的内置函数是 ______()。",
                    "id",
                    "id() 返回对象的身份标识，x 与 y 指向同一对象时 id 相同。",
                ),
                _tf(
                    "执行 x = 2 时，Python 会分配内存保存 2，并让变量 x 与这个对象建立关联。",
                    True,
                    "赋值语句把变量名绑定到对象上，变量是贴在对象上的“标签”。",
                ),
            ],
        },
        {
            "title": "开发环境与 AI 辅助编程",
            "questions": [
                _mcq(
                    "Anaconda 最准确的描述是？",
                    ["一个 Python 解释器", "Python + IDE + 1500 多个科学计算库的发行版", "一个代码编辑插件", "一个数据库软件"],
                    "B",
                    "Anaconda 预装 Numpy、Pandas 等科学计算包，自带 Jupyter Notebook、Spyder，并支持环境隔离。",
                ),
                _mcq(
                    "在 Anaconda Prompt 中查看已有虚拟环境的命令是？",
                    ["conda env list", "conda list env", "pip env list", "python env"],
                    "A",
                    "conda env list 列出环境；conda create -n 名字 创建，activate 激活。",
                ),
                _fill(
                    "使用 pip 安装第三方库 numpy，完整命令是：pip ______ numpy",
                    "install",
                    "pip install 包名 是 Python 官方的库安装方式。",
                ),
                _tf(
                    "Jupyter Notebook 的文件格式是 .ipynb，每个代码块（cell）可以独立运行。",
                    True,
                    "Jupyter 基于 Web 的交互式环境，适合数据分析工作流。",
                ),
                _mcq(
                    "Vibe Coding（氛围编码）的核心是？",
                    ["用汇编语言写代码", "用自然语言驱动 AI 生成代码", "只写注释不写代码", "用拖拽代替全部编程"],
                    "B",
                    "Vibe Coding 以自然语言为驱动、AI 为核心，开发者负责引导需求与验证结果。",
                ),
                _tf(
                    "AI 生成的代码可能包含“幻觉代码”，使用前必须人工审查并运行验证。",
                    True,
                    "课件强调 AI 不是全对的，存在幻觉代码、安全与隐私风险。",
                ),
                _mcq(
                    "关于 AI 辅助编程的局限，下列说法正确的是？",
                    ["AI 生成的代码一定没有安全漏洞", "AI 不适合大项目开发，存在安全隐私和幻觉代码风险", "AI 可以完全替代程序员", "AI 不需要用户提供上下文"],
                    "B",
                    "课件列出三大局限：不适合大项目、安全与隐私风险、幻觉代码风险。",
                ),
                _fill(
                    "Spyder 中可逐行执行代码片段的交互式控制台叫 ______ Console。",
                    "IPython",
                    "IPython Console 支持交互式编程，每次执行一条语句。",
                ),
            ],
        },
    ],
}

# ============================================================
# 第 2 章 Python 入门基础语法与简单数据类型
# ============================================================
CH2 = {
    "title": "第2章 基础语法与简单数据类型",
    "description": "变量与赋值、数字、字符串、内置函数、标准库与代码规范",
    "levels": [
        {
            "title": "变量与赋值",
            "questions": [
                _v(
                    "这段代码运行后输出什么？",
                    "x = 7\ny = 3\nprint(x + y)",
                    ["37", "10", "73", "3"],
                    "B",
                    "x 是 7，y 是 3，相加得到 10。",
                ),
                _v(
                    "重新为 x 赋值后，输出是多少？",
                    "x = 7\nx = x + 1\nprint(x)",
                    ["7", "8", "1", "77"],
                    "B",
                    "等号右侧先执行：7 + 1 得到 8，再写回 x。",
                ),
                _mcq(
                    "下列变量名合法的是？",
                    ["2num", "Num-1", "student_name", "class"],
                    "C",
                    "变量名可含字母、数字、下划线，不能以数字开头、不能有标点、不能用关键字。",
                ),
                _mcq(
                    "引用一个从未赋值的变量会引发什么错误？",
                    ["NameError", "TypeError", "IndexError", "ValueError"],
                    "A",
                    "变量必须先赋值才能引用，否则报 NameError: name 'xxx' is not defined。",
                ),
                _mcq(
                    "执行 x, y, z = 1, 2, 3 后，x + z 等于多少？",
                    ["3", "4", "5", "6"],
                    "B",
                    "序列拆包把 1、2、3 分别赋给 x、y、z，x + z = 1 + 3 = 4。",
                ),
                _tf(
                    "执行 x, y = 1, 2, 3 会引发 ValueError，因为变量个数与值的个数不一致。",
                    True,
                    "序列拆包要求两侧数量一致，否则 ValueError: too many values to unpack。",
                ),
                _v(
                    "两次赋值之后，y 的值是多少？",
                    "x = 2\ny = x\nx = 5\nprint(y)",
                    ["2", "5", "7", "None"],
                    "A",
                    "y = x 时 y 绑定到 2；之后 x 改绑到 5，不会影响 y。",
                ),
                _v(
                    "变量名区分大小写，这段代码输出什么？",
                    "Num = 1\nnum = 2\nprint(Num + num)",
                    ["1", "2", "3", "NameError"],
                    "C",
                    "Num 与 num 是两个不同变量，分别存 1 和 2。",
                ),
                _fill(
                    "Python 中用 ______ 给变量赋值，判断两个值是否相等则用 ==。",
                    "=",
                    "= 是赋值符号，== 才是关系运算符。",
                ),
                _code(
                    "补全代码，让两数相加输出 10：\n"
                    "x = 7\n"
                    "y = ___\n"
                    "print(x + y)",
                    ["3"],
                    "y 应赋值为 3，7 + 3 才能得到 10。",
                ),
            ],
        },
        {
            "title": "数字与运算",
            "questions": [
                _v(
                    "/ 表示真除法，3 / 5 的结果是？",
                    "print(3 / 5)",
                    ["0", "0.6", "1", "3"],
                    "B",
                    "/ 的结果是浮点数，3 / 5 = 0.6。",
                ),
                _v(
                    "// 表示整除（求整商），13 // 10 的结果是？",
                    "print(13 // 10)",
                    ["0", "1", "1.3", "3"],
                    "B",
                    "// 只取整数部分，13 // 10 = 1。",
                ),
                _mcq(
                    "表达式 -17 % 4 的结果是？",
                    ["-1", "1", "3", "-3"],
                    "C",
                    "Python 取余结果的符号与 % 右侧数字一致，-17 % 4 = 3。",
                ),
                _mcq(
                    "表达式 4 ** 3 ** 2 的结果是？",
                    ["4096", "262144", "64", "18"],
                    "B",
                    "幂运算从右往左结合：4 ** (3 ** 2) = 4 ** 9 = 262144。",
                ),
                _mcq(
                    "十六进制整数 0x10 对应的十进制值是？",
                    ["8", "10", "16", "32"],
                    "C",
                    "0x 开头是十六进制，0x10 = 16。",
                ),
                _v(
                    "10 // 3 与 10 % 3 分别是多少？",
                    "print(10 // 3, 10 % 3)",
                    ["3 1", "1 3", "3.33 1", "3 0"],
                    "A",
                    "10 除以 3 商 3 余 1，// 得商，% 得余数。",
                ),
                _v(
                    "2 的 10 次方是多少？",
                    "print(2 ** 10)",
                    ["20", "100", "1024", "512"],
                    "C",
                    "** 是幂运算，2 ** 10 = 1024。",
                ),
                _mcq(
                    "浮点数 1.2e2 的值是？",
                    ["1.2", "12.0", "120.0", "1200.0"],
                    "C",
                    "科学计数法 e2 表示乘以 10 的 2 次方，1.2e2 = 120.0。",
                ),
                _tf(
                    "Python 中的布尔值 True 等价于 1，False 等价于 0。",
                    True,
                    "True == 1、False == 0，布尔值可以参与整数运算。",
                ),
                _fill(
                    "求整商的运算符是 ______。",
                    "//|整除",
                    "// 返回商的整数部分，/ 返回真除法结果。",
                ),
                _code(
                    "补全代码，输出 17 除以 5 的商和余数：\n"
                    "print(17 ___ 5, 17 % 5)",
                    ["//"],
                    "// 求整商得到 3，% 求余得到 2。",
                ),
            ],
        },
        {
            "title": "字符串与格式化",
            "questions": [
                _v(
                    "f-string 会输出哪一句？",
                    'name = "张三"\ncountry = "德国"\nprint(f"世界那么大，{name}想去{country}看看。")',
                    [
                        "世界那么大，张三想去德国看看。",
                        "世界那么大，{name}想去{country}看看。",
                        "世界那么大，张三想去{country}看看。",
                        "程序报错",
                    ],
                    "A",
                    "f-string 会把花括号里的变量替换成实际值。",
                ),
                _mcq(
                    "要把 3.1415926 格式化为保留两位小数，正确的写法是？",
                    ['f"{3.1415926:.2f}"', 'f"{3.1415926:.2d}"', 'f"{3.1415926:2f}"', 'f"{3.1415926:%}"'],
                    "A",
                    "格式说明 .2f 表示保留两位小数，结果是 3.14。",
                ),
                _v(
                    "title() 方法的输出是什么？",
                    'message = "i love Python."\nprint(message.title())',
                    ["I Love Python.", "i love python.", "I LOVE PYTHON.", "i love Python."],
                    "A",
                    "title() 让每个单词的首字母大写，其余字母小写。",
                ),
                _v(
                    "strip() 方法会得到什么结果？",
                    'language = "   Python   "\nprint(language.strip())',
                    ["Python", "   Python", "Python   ", "   Python   "],
                    "A",
                    "strip() 去掉字符串两端的空白，中间内容不变。",
                ),
                _v(
                    "按逗号拆分后，输出是什么？",
                    'text = "apple,peach,banana"\nprint(text.split(","))',
                    ["['apple', 'peach', 'banana']", "apple peach banana", "['apple,peach,banana']", "('apple', 'peach', 'banana')"],
                    "A",
                    "split() 返回字符串列表，每个元素是拆分后的片段。",
                ),
                _v(
                    "切片 text[1:4] 的结果是？",
                    'text = "PYTHON"\nprint(text[1:4])',
                    ["YTH", "PYT", "YTHO", "P"],
                    "A",
                    "切片从下标 1 取到下标 4 之前（不含 4），得到 Y、T、H。",
                ),
                _mcq(
                    "在字符串前加字母 r（如 r\"C:\\path\"）表示？",
                    ["原始字符串，反斜杠不再转义", "把字符串转为数字", "把字符串转为列表", "定义正则表达式对象"],
                    "A",
                    "原始字符串用于文件路径、URL、正则，避免逐个写双反斜杠。",
                ),
                _tf(
                    "三引号可以定义跨多行的字符串。",
                    True,
                    "'''...''' 或 \"\"\"...\"\"\" 可以换行书写，也常用来写文档字符串。",
                ),
                _mcq(
                    "转义字符 \\n 表示？",
                    ["水平制表符", "换行符", "退格符", "回车符"],
                    "B",
                    "\\n 换行，\\t 制表符，\\b 退格，\\r 回车。",
                ),
                _fill(
                    "方法 ______ 把列表中的多个字符串用指定字符连接成一个长字符串。",
                    "join",
                    "'-'.join(['a', 'b']) 得到 'a-b'。",
                ),
                _code(
                    "补全代码，用 join 把列表连接成字符串：\n"
                    "print('-'.___ (['a', 'b']))",
                    ["join"],
                    "join 是字符串方法，连接符在前、列表作为参数。",
                ),
            ],
        },
        {
            "title": "内置函数与代码规范",
            "questions": [
                _v(
                    "int() 把浮点数转成整数，结果是？",
                    "print(int(3.5))",
                    ["3", "4", "3.5", "35"],
                    "A",
                    "int() 直接截断小数部分，不四舍五入，所以是 3。",
                ),
                _v(
                    "len() 与 sum() 的结果分别是？",
                    "a = [1, 2, 3]\nprint(len(a), sum(a))",
                    ["3 6", "2 5", "6 3", "3 3"],
                    "A",
                    "len() 求元素个数 3，sum() 求和 1+2+3=6。",
                ),
                _mcq(
                    "round(3.1415926, 2) 的结果是？",
                    ["3.1", "3.14", "3.15", "3.142"],
                    "B",
                    "round(数值, 位数) 保留指定位数小数。",
                ),
                _mcq(
                    "input() 函数的返回值是什么类型？",
                    ["int", "float", "str", "由用户输入内容自动决定"],
                    "C",
                    "input() 一律返回字符串，要计算需先用 int() 或 float() 转换。",
                ),
                _v(
                    "print 的 sep 参数会带来什么效果？",
                    'print("我", "最喜欢", "Python", sep="**")',
                    ["我**最喜欢**Python", "我 最喜欢 Python", "我,最喜欢,Python", "我最喜欢Python"],
                    "A",
                    "sep 指定多个值之间的分隔符，默认是空格。",
                ),
                _mcq(
                    "只想导入 math 模块里的 sqrt 函数并直接调用，正确写法是？",
                    ["import math.sqrt", "from math import sqrt", "import sqrt from math", "using math.sqrt"],
                    "B",
                    "from 模块 import 对象 可以只导入需要的函数，调用时不用写模块名。",
                ),
                _mcq(
                    "random.randint(1, 6) 的含义是？",
                    ["生成 1 到 6 之间的随机浮点数", "随机生成 [1, 6] 区间内的整数", "生成 1 到 6 的列表", "返回固定值 6"],
                    "B",
                    "randint(a, b) 随机返回 a 到 b（含两端）的整数。",
                ),
                _tf(
                    "PEP 8 建议每级缩进使用 4 个空格，并且不要混用 Tab 和空格。",
                    True,
                    "混用 Tab 和空格会造成难以排查的缩进问题。",
                ),
                _fill(
                    "Python 中单行注释以 ______ 开头。",
                    "#",
                    "# 之后的内容是注释；三引号中不属于语句的内容也可作注释。",
                ),
                _mcq(
                    "表达式 eval('1+2') 的结果是？",
                    ["字符串 '1+2'", "整数 3", "字符串 '3'", "语法错误"],
                    "B",
                    "eval() 会执行字符串里的表达式并返回结果，等价于去掉引号后计算。",
                ),
            ],
        },
    ],
}

# ============================================================
# 第 3 章 列表与元组
# ============================================================
CH3 = {
    "title": "第3章 列表与元组",
    "description": "序列、列表的增删改查、切片、列表函数与不可变元组",
    "levels": [
        {
            "title": "列表基础",
            "questions": [
                _v(
                    "访问下标 1 的元素，输出是什么？",
                    'numbers = ["one", "two", "three", "four"]\nprint(numbers[1])',
                    ["one", "two", "three", "four"],
                    "B",
                    "下标从 0 开始，numbers[1] 是第二个元素 two。",
                ),
                _v(
                    "负下标 -2 表示倒数第二个元素，输出是什么？",
                    'numbers = ["one", "two", "three", "four"]\nprint(numbers[-2])',
                    ["two", "three", "four", "one"],
                    "B",
                    "倒数第一个是 -1（four），倒数第二个是 -2（three）。",
                ),
                _mcq(
                    "修改列表的第一个元素为 zero，正确写法是？",
                    ["numbers[0] = 'zero'", "numbers.append('zero')", "numbers = 'zero'", "del numbers[0]"],
                    "A",
                    "列表可变，通过下标赋值即可替换元素；append 是在末尾追加。",
                ),
                _mcq(
                    "访问列表中不存在的下标，会抛出什么错误？",
                    ["IndexError", "KeyError", "TypeError", "ValueError"],
                    "A",
                    "下标超出范围时抛出 IndexError: list index out of range。",
                ),
                _v(
                    "列表长度是多少？",
                    'numbers = ["one", "two", "three", "four"]\nprint(len(numbers))',
                    ["3", "4", "5", "one"],
                    "B",
                    "len() 返回元素个数，这里有 4 个元素。",
                ),
                _v(
                    "把 range 转成列表，结果是？",
                    "print(list(range(1, 10, 2)))",
                    ["[1, 3, 5, 7, 9]", "[1, 2, 3, 4, 5]", "[2, 4, 6, 8]", "[1, 3, 5, 7]"],
                    "A",
                    "range(1, 10, 2) 从 1 开始、步长 2、取到 10 之前。",
                ),
                _tf(
                    "同一个列表中的元素必须是同一数据类型。",
                    False,
                    "列表元素类型可以不同，例如 ['one', 'two', 3, 5] 是合法列表。",
                ),
                _v(
                    "把字符串转成列表，输出是什么？",
                    'print(list("abc"))',
                    ["['a', 'b', 'c']", "['abc']", "abc", "['a', 'b', 'c', '']"],
                    "A",
                    "list() 把字符串的每个字符当做一个元素。",
                ),
                _fill(
                    "判断一个值是否存在于列表中，使用关键字 ______。",
                    "in",
                    "3 in [1, 2, 3] 返回 True，not in 判断不存在。",
                ),
                _code(
                    "补全代码，把 5 追加到列表末尾：\n"
                    "nums = [1, 2]\n"
                    "nums.___(5)\n"
                    "print(nums)",
                    ["append"],
                    "append() 在列表末尾追加一个元素。",
                ),
            ],
        },
        {
            "title": "列表方法与切片",
            "questions": [
                _v(
                    "append() 在末尾追加元素，输出是什么？",
                    'numbers = ["one", "two"]\nnumbers.append("three")\nprint(numbers)',
                    ["['one', 'two', 'three']", "['three', 'one', 'two']", "['one', 'two']", "程序报错"],
                    "A",
                    "append(x) 一次在列表末尾追加一个元素。",
                ),
                _v(
                    "insert(1, 'one') 把元素插到哪里？",
                    'numbers = ["zero", "two", "three"]\nnumbers.insert(1, "one")\nprint(numbers)',
                    [
                        "['zero', 'one', 'two', 'three']",
                        "['one', 'zero', 'two', 'three']",
                        "['zero', 'two', 'one', 'three']",
                        "['zero', 'two', 'three', 'one']",
                    ],
                    "A",
                    "insert(index, x) 把 x 插到指定下标处，原元素依次后移。",
                ),
                _mcq(
                    "想把另一个列表的所有元素逐个添加到当前列表末尾，应使用？",
                    ["append()", "extend()", "insert()", "add()"],
                    "B",
                    "extend(列表) 展开添加；append(列表) 会把整个列表当成一个元素。",
                ),
                _v(
                    "pop() 不传参数时删除哪个元素？",
                    'numbers = ["zero", "one", "two"]\nlast = numbers.pop()\nprint(last)',
                    ["zero", "one", "two", "报错"],
                    "C",
                    "pop() 默认弹出最后一个元素并返回它。",
                ),
                _mcq(
                    "列表中有两个 'cat'，执行 numbers.remove('cat') 会？",
                    ["删除所有 cat", "只删除第一个 cat", "删除最后一个 cat", "报错"],
                    "B",
                    "remove(x) 只删除首次出现的那个元素。",
                ),
                _v(
                    "sort(reverse=True) 之后输出什么？",
                    "numbers = [2, 5, 1, 4]\nnumbers.sort(reverse=True)\nprint(numbers)",
                    ["[1, 2, 4, 5]", "[5, 4, 2, 1]", "[4, 2, 1, 5]", "[2, 5, 1, 4]"],
                    "B",
                    "sort() 默认升序，reverse=True 改为降序，并永久改变原列表。",
                ),
                _v(
                    "切片 numbers[3:6] 取到哪些元素？",
                    "numbers = [2, 3, 5, 8, 13, 21, 34]\nprint(numbers[3:6])",
                    ["[8, 13, 21]", "[5, 8, 13]", "[8, 13]", "[13, 21, 34]"],
                    "A",
                    "从下标 3 取到下标 6 之前（不含 6），即 8、13、21。",
                ),
                _v(
                    "步长为 -1 的切片会得到什么？",
                    "numbers = [2, 3, 5, 8]\nprint(numbers[::-1])",
                    ["[2, 3, 5, 8]", "[8, 5, 3, 2]", "[8, 5]", "[2, 8]"],
                    "B",
                    "步长为负表示从右往左取，[::-1] 常用作列表反转。",
                ),
                _tf(
                    "切片下标越界时不会抛异常，Python 会在列表尾部截断或返回空列表。",
                    True,
                    "这是切片与直接下标访问的重要区别。",
                ),
                _mcq(
                    "sorted(numbers) 与 numbers.sort() 的区别是？",
                    ["完全相同", "sorted() 返回新列表，原列表不变", "sort() 返回新列表", "sorted() 只能用于字符串"],
                    "B",
                    "sorted() 是内置函数，返回排好序的新列表；sort() 是列表方法，原地排序。",
                ),
                _code(
                    "补全代码，弹出列表最后一个元素：\n"
                    "nums = [1, 2, 3]\n"
                    "last = nums.___()\n"
                    "print(last)",
                    ["pop"],
                    "pop() 不传参数时默认弹出最后一个元素。",
                ),
            ],
        },
        {
            "title": "元组与列表函数",
            "questions": [
                _tf(
                    "元组是不可变序列，创建后不能修改其中的元素。",
                    True,
                    "元组用 () 定义，元素不可替换，但可以重新定义整个元组。",
                ),
                _mcq(
                    "定义只包含一个元素 3 的元组，正确写法是？",
                    ["a = (3)", "a = (3,)", "a = [3]", "a = tuple(3)"],
                    "B",
                    "单元素元组必须多写一个逗号，否则 (3) 只是整数 3。",
                ),
                _tf(
                    "元组本身不可变，但如果元组中包含列表，列表里的元素仍然可以修改。",
                    True,
                    "例如 ('Amanda', 'Blue', [98, 95]) 中，最后一个列表元素可以改成 85。",
                ),
                _mcq(
                    "下列哪个方法元组没有？",
                    ["count()", "index()", "append()", "以上都有"],
                    "C",
                    "元组不可变，因此没有 append/extend/insert/remove/pop 等方法。",
                ),
                _mcq(
                    "关于元组与列表的比较，下列说法正确的是？",
                    ["元组比列表慢", "元组对不需要修改的数据提供“写保护”，更安全", "元组可以随意增删元素", "元组只能存数字"],
                    "B",
                    "元组速度更快，且不可变带来写保护，适合存放常量数据。",
                ),
                _mcq(
                    "all([1, 2, 3]) 与 any([0, 0, 3]) 的结果分别是？",
                    ["True True", "True False", "False True", "False False"],
                    "A",
                    "非 0 非空都等价于 True：all 全真为真，any 有一个真即为真。",
                ),
                _mcq(
                    "zip(a, b) 的作用是？",
                    ["把两个列表首尾相连", "把多个列表中同位置的元素打包成元组", "对两个列表求和", "删除重复元素"],
                    "B",
                    "zip 返回迭代器，转成列表后形如 [(1, 4), (2, 5), (3, 6)]。",
                ),
                _mcq(
                    "enumerate(列表) 每次迭代得到的是？",
                    ["元素本身", "下标和元素组成的元组", "只有下标", "元素出现的次数"],
                    "B",
                    "enumerate 便于同时拿到索引和值，常配合 for i, x in enumerate(...) 使用。",
                ),
            ],
        },
    ],
}

# ============================================================
# 第 4 章 控制结构
# ============================================================
CH4 = {
    "title": "第4章 控制结构",
    "description": "条件表达式、if 分支、for/while 循环、列表推导式与综合例题",
    "levels": [
        {
            "title": "条件与分支",
            "questions": [
                _v(
                    "这段代码输出什么？",
                    'car = "bmw"\nprint(car == "bmw")',
                    ["True", "False", "bmw", "报错"],
                    "A",
                    "== 判断两边是否相等，结果成立返回 True。",
                ),
                _v(
                    "age 的取值会让哪个分支执行？",
                    "age = 17\nif age >= 18:\n    print('已成年')\nelse:\n    print('未成年')",
                    ["已成年", "未成年", "两行都输出", "什么都不输出"],
                    "B",
                    "17 >= 18 为 False，执行 else 分支。",
                ),
                _v(
                    "这段 if-elif-else 输出什么？",
                    "score = 85\nif score >= 90:\n    print('A')\nelif score >= 80:\n    print('B')\nelse:\n    print('C')",
                    ["A", "B", "C", "B 和 C"],
                    "B",
                    "条件按顺序检查，85 >= 80 成立就执行对应分支，后面的测试被跳过。",
                ),
                _v(
                    "and 与 or 的结果分别是？",
                    "x = 22\ny = 18\nprint(x >= 21 and y >= 21, x >= 21 or y >= 21)",
                    ["False True", "True False", "True True", "False False"],
                    "A",
                    "and 要求两边都真；or 只要一边为真即为真。",
                ),
                _mcq(
                    "a = 10、b = 20，表达式 a if a > b else b 的结果是？",
                    ["10", "20", "True", "False"],
                    "B",
                    "条件 a > b 不成立，取 else 后的 b，即 20。",
                ),
                _v(
                    "空列表作为条件时，会执行哪个分支？",
                    "current_users = []\nif current_users:\n    print('列表不为空')\nelse:\n    print('列表为空')",
                    ["列表不为空", "列表为空", "报错", "两行都输出"],
                    "B",
                    "空序列、0、None 在条件判断中都等价于 False。",
                ),
                _tf(
                    "在 Python 中，非 0 数字和非空序列在条件判断中都等价于 True。",
                    True,
                    "条件表达式的结果只有 True 和 False 两类，但任何对象都可以被解释为真或假。",
                ),
                _mcq(
                    "fruits = ['Apple', 'Banana', 'Cherry']，'Banana' in fruits 与 'Orange' in fruits 的结果是？",
                    ["True False", "False True", "True True", "False False"],
                    "A",
                    "列表中有 Banana，没有 Orange。",
                ),
                _mcq(
                    "判断闰年的条件，正确的是？",
                    [
                        "能被 4 整除即可",
                        "能被 4 整除且不能被 100 整除，或者能被 400 整除",
                        "能被 100 整除即可",
                        "能被 400 整除且不能被 4 整除",
                    ],
                    "B",
                    "num % 400 == 0 or (num % 4 == 0 and num % 100 != 0)。",
                ),
                _code(
                    "补全代码，让成绩 58 输出“不及格”：\n"
                    "score = 58\n"
                    "if score >= 60:\n"
                    "    print('及格')\n"
                    "___:\n"
                    "    print('不及格')",
                    ["else"],
                    "if 条件不成立时执行 else 分支。",
                ),
            ],
        },
        {
            "title": "for 循环与列表推导式",
            "questions": [
                _v(
                    "for 循环会输出什么？",
                    'names = ["Katy", "Kelly", "Taylor"]\nfor name in names:\n    print(name)',
                    ["Katy Kelly Taylor（三行）", "names", "0 1 2", "只输出 Katy"],
                    "A",
                    "for 依次从列表中取出元素，共执行 3 次。",
                ),
                _v(
                    "range(3) 会依次输出什么？",
                    "for value in range(3):\n    print(value)",
                    ["1 2 3", "0 1 2", "0 1 2 3", "3"],
                    "B",
                    "range(3) 从 0 开始、到 3 之前，即 0、1、2。",
                ),
                _v(
                    "range(6, 1, -2) 的输出顺序是？",
                    "for value in range(6, 1, -2):\n    print(value)",
                    ["6 5 4 3 2", "6 4 2", "2 4 6", "6 4"],
                    "B",
                    "从 6 开始、步长 -2、取到 1 之前：6、4、2。",
                ),
                _v(
                    "循环累加 1 到 3，输出是多少？",
                    "total = 0\nfor n in [1, 2, 3]:\n    total += n\nprint(total)",
                    ["3", "5", "6", "123"],
                    "C",
                    "三次循环分别加 1、2、3，total 最终为 6。",
                ),
                _v(
                    "只把偶数放进新列表，结果是什么？",
                    "nums = [12, 5, 16, 7, 21]\nevens = []\nfor i in nums:\n    if i % 2 == 0:\n        evens.append(i)\nprint(evens)",
                    ["[12, 16]", "[5, 7, 21]", "[12, 5, 16]", "[16, 12]"],
                    "A",
                    "for + if 组合筛选出 12 和 16，顺序保持不变。",
                ),
                _mcq(
                    "列表推导式 [x ** 2 for x in range(1, 5)] 的结果是？",
                    ["[1, 4, 9, 16]", "[1, 2, 3, 4]", "[2, 4, 6, 8]", "[1, 4, 9]"],
                    "A",
                    "推导式把 1~4 的平方一次生成到新列表中。",
                ),
                _mcq(
                    "带 if 的推导式 [i for i in range(1, 11) if i % 2 == 0] 结果是？",
                    ["[2, 4, 6, 8, 10]", "[1, 3, 5, 7, 9]", "[1, 2, 3, 4, 5]", "[2, 4, 6, 8]"],
                    "A",
                    "if 负责过滤，只保留 1~10 中的偶数。",
                ),
                _tf(
                    "for 循环结束后，没有缩进的语句只执行一次。",
                    True,
                    "缩进决定语句是否属于循环体，循环外的语句在循环结束后执行一次。",
                ),
                _mcq(
                    "for 循环体忘记缩进，会引发什么错误？",
                    ["IndentationError", "NameError", "IndexError", "ValueError"],
                    "A",
                    "Python 用缩进划分代码块，缺少缩进报 IndentationError: expected an indented block。",
                ),
                _code(
                    "补全代码，输出 1 到 5 的平方：\n"
                    "for i in range(1, ___):\n"
                    "    print(i ** 2)",
                    ["6"],
                    "range(1, 6) 依次产生 1~5，循环体中计算平方。",
                ),
            ],
        },
        {
            "title": "while 循环与循环控制",
            "questions": [
                _v(
                    "while 循环会输出什么？",
                    "num = 1\nwhile num <= 3:\n    print(num)\n    num += 1",
                    ["1 2 3", "1 2 3 4", "3 2 1", "只输出 1"],
                    "A",
                    "num 依次为 1、2、3，加到 4 时条件不成立，循环结束。",
                ),
                _v(
                    "遇到 3 就结束循环，输出是什么？",
                    "for i in range(1, 6):\n    if i == 3:\n        break\n    print(i)",
                    ["1 2 3 4 5", "1 2", "1 2 3", "3 4 5"],
                    "B",
                    "break 立即结束整个循环，i = 3 时直接跳出。",
                ),
                _v(
                    "continue 会让程序输出什么？",
                    "for i in range(1, 6):\n    if i == 3:\n        continue\n    print(i)",
                    ["1 2 3 4 5", "1 2 4 5", "1 2", "3"],
                    "B",
                    "continue 只跳过本轮剩下的语句，i = 3 不输出，其余照常。",
                ),
                _v(
                    "while 循环处理列表，输出顺序是？",
                    "unconfirmed = ['lucy', 'lily', 'cam']\nwhile unconfirmed:\n    print(unconfirmed.pop())",
                    ["lucy lily cam", "cam lily lucy", "cam", "lucy"],
                    "B",
                    "pop() 每次弹出末尾元素，所以顺序反过来；列表为空时循环结束。",
                ),
                _mcq(
                    "循环次数提前确定、需要遍历序列时，优先使用？",
                    ["while 循环", "for 循环", "递归", "switch 语句"],
                    "B",
                    "for 适合已知次数的遍历；while 适合次数取决于条件的情况。",
                ),
                _mcq(
                    "用循环累加 1 到 100，输出是多少？",
                    ["100", "4950", "5050", "10100"],
                    "C",
                    "1 + 2 + … + 100 = 5050，也可以用 sum(range(1, 101))。",
                ),
                _tf(
                    "while 循环的条件永远为 True 时会形成无限循环，可按 Ctrl+C 或关闭终端结束。",
                    True,
                    "写 while 时要确保循环体里有让条件最终不成立的语句，或使用 break。",
                ),
                _mcq(
                    "删除列表中所有 'cat'，最稳妥的写法是？",
                    [
                        "for x in pets: pets.remove('cat')",
                        "while 'cat' in pets: pets.remove('cat')",
                        "pets.clear()",
                        "del pets['cat']",
                    ],
                    "B",
                    "遍历时删除元素会跳过元素；用 while + remove 可以反复删除直到不存在。",
                ),
            ],
        },
    ],
}

# ============================================================
# 第 5 章 字典与集合
# ============================================================
CH5 = {
    "title": "第5章 字典与集合",
    "description": "键值对字典、遍历与嵌套、字典解析，以及无序不重复的集合",
    "levels": [
        {
            "title": "字典基础",
            "questions": [
                _mcq(
                    "Python 中用一对大括号定义、由键值对组成的数据结构是？",
                    ["列表", "元组", "字典", "集合"],
                    "C",
                    "字典以 {键: 值} 的形式存储数据，通过键访问值。",
                ),
                _tf(
                    "字典的键必须是不可变类型，例如字符串、数字、元组，不能使用列表。",
                    True,
                    "列表、字典、集合是可变的，不能做键；包含它们的元组也不能做键。",
                ),
                _tf(
                    "同一个字典中允许出现重复的键，后一个会覆盖前一个。",
                    True,
                    "字典的键必须唯一，重复赋值等于修改该键对应的值。",
                ),
                _mcq(
                    "用不存在的键访问字典（如 dic['算']），会抛出什么错误？",
                    ["IndexError", "KeyError", "TypeError", "ValueError"],
                    "B",
                    "字典按键访问，不存在时抛 KeyError。",
                ),
                _mcq(
                    "希望键不存在时返回默认值而不是报错，应使用哪个方法？",
                    ["get()", "keys()", "items()", "pop()"],
                    "A",
                    "dic.get('算') 返回 None，dic.get('算', '无此键') 返回指定默认值。",
                ),
                _mcq(
                    "向已有字典添加新的键值对，正确写法是？",
                    ["dic.append('算', 'suan')", "dic['算'] = 'suan'", "dic.add('算')", "dic.insert('算', 'suan')"],
                    "B",
                    "字典通过 dic[键] = 值 添加或修改元素，没有 append/insert。",
                ),
                _mcq(
                    "popitem() 在 Python 3.7+ 中的行为是？",
                    ["随机删除一个键值对", "删除并返回最后一个键值对", "删除全部元素", "返回所有键"],
                    "B",
                    "3.7+ 字典保持插入顺序，popitem() 删除并返回最后一个键值对。",
                ),
                _mcq(
                    "dict.fromkeys(['apple', 'banana'], 0) 的结果是？",
                    [
                        "{'apple': 0, 'banana': 0}",
                        "{0: 'apple', 0: 'banana'}",
                        "['apple', 'banana', 0]",
                        "报错",
                    ],
                    "A",
                    "fromkeys 用给定键创建字典，值统一设为第二个参数。",
                ),
                _fill(
                    "使用 dict(zip(keys, values)) 可以把两个列表按 ______ 关系组成字典。",
                    "对应|一一对应|键值",
                    "zip 把两个列表同位置的元素配对，dict() 再转成键值对。",
                ),
                _code(
                    "补全代码，安全地取出键 name 的值：\n"
                    "info = {'name': '小明'}\n"
                    "print(info.___('name'))",
                    ["get"],
                    "get() 在键不存在时返回 None 或指定默认值，不会抛 KeyError。",
                ),
            ],
        },
        {
            "title": "遍历与嵌套",
            "questions": [
                _mcq(
                    "for name, college in student_dict.items() 中，每次迭代得到的是？",
                    ["只有键", "只有值", "键和值（可拆包）", "下标和值"],
                    "C",
                    "items() 返回键值对，用两个变量可以直接拆包。",
                ),
                _mcq(
                    "直接写 for name in student_dict:，遍历到的是？",
                    ["字典的值", "字典的键", "键值对", "下标"],
                    "B",
                    "遍历字典默认遍历键，等价于 for name in student_dict.keys()。",
                ),
                _mcq(
                    "想统计字典中不重复的值有哪些，可以怎么做？",
                    ["set(student_dict.values())", "student_dict.values()", "student_dict.keys()", "len(student_dict)"],
                    "A",
                    "多个键可以对应相同的值，用 set() 去重后得到唯一值集合。",
                ),
                _tf(
                    "可以在列表中存储多个字典，也可以在字典中嵌套列表或字典。",
                    True,
                    "这种结构叫嵌套，适合表示多条结构相同的数据。",
                ),
                _mcq(
                    "grades = {'张三': [98, 87, 94]}，取张三的第一门成绩应写？",
                    ["grades['张三'][0]", "grades[0]['张三']", "grades['张三']", "grades.get('张三')"],
                    "A",
                    "先按键取到列表，再用下标取列表元素。",
                ),
                _mcq(
                    "字典解析 {number: name for name, number in month.items()} 的作用是？",
                    ["复制字典", "把键和值互换", "按键排序", "删除重复值"],
                    "B",
                    "推导式里交换 name 与 number 的位置即可键值互换；重复值只会保留一个键。",
                ),
                _mcq(
                    "要对嵌套字典按“面积”排序，课件使用的方法是？",
                    [
                        "sorted(cities.values(), key=itemgetter('面积'))",
                        "cities.sort()",
                        "sorted(cities, key='面积')",
                        "cities.values().sort('面积')",
                    ],
                    "A",
                    "sorted 配合 operator.itemgetter 按指定字段排序，返回新列表。",
                ),
                _mcq(
                    "计算每位同学平均分的字典解析，正确的是？",
                    [
                        "{name: sum(x) / len(x) for name, x in grades.items()}",
                        "{name: sum(x) for name, x in grades.items()}",
                        "[sum(x) / len(x) for x in grades]",
                        "{name: len(x) for name, x in grades}",
                    ],
                    "A",
                    "遍历 items()，值为成绩列表，用 sum/len 求平均后作为新字典的值。",
                ),
            ],
        },
        {
            "title": "集合与集合运算",
            "questions": [
                _tf(
                    "集合是无序、元素不重复的数据结构，用大括号定义。",
                    True,
                    "集合中每个元素唯一，打印顺序不保证与定义顺序一致。",
                ),
                _mcq(
                    "创建空集合的正确写法是？",
                    ["a = {}", "a = set()", "a = []", "a = ()"],
                    "B",
                    "{} 创建的是空字典，空集合必须用 set()。",
                ),
                _mcq(
                    "set([0, 1, 2, 3, 0, 1, 2, 3, 7, 8]) 的结果是？",
                    ["{0, 1, 2, 3, 7, 8}", "[0, 1, 2, 3, 7, 8]", "{0, 1, 2, 3}", "报错"],
                    "A",
                    "set() 会自动去除重复元素。",
                ),
                _mcq(
                    "集合中不能包含下列哪种数据？",
                    ["整数", "字符串", "元组", "列表"],
                    "D",
                    "集合元素必须可哈希（不可变），列表是可变类型，不能放入集合。",
                ),
                _mcq(
                    "a_set.remove(x) 与 a_set.discard(x) 的区别是？",
                    ["完全相同", "remove 在元素不存在时抛 KeyError，discard 不抛", "discard 会删除全部元素", "remove 只能删第一个"],
                    "B",
                    "discard 更宽容，元素不存在时什么也不做。",
                ),
                _mcq(
                    "A & B 表示？",
                    ["并集", "交集", "差集", "对称差集"],
                    "B",
                    "& 交集、| 并集、- 差集、^ 对称差集。",
                ),
                _mcq(
                    "{1, 3, 5}.issubset({3, 5, 1}) 的结果是？",
                    ["True", "False", "报错", "{1, 3, 5}"],
                    "A",
                    "两个集合元素相同，左侧是右侧的子集，issubset 返回 True。",
                ),
                _mcq(
                    "集合 {1, 3, 5} 与 {3, 5, 1} 的关系是？",
                    ["前者大", "后者大", "相等", "互为差集"],
                    "C",
                    "集合无序，元素相同即相等，== 返回 True。",
                ),
                _fill(
                    "集合运算中，求两个集合对称差集的运算符是 ______。",
                    "^",
                    "对称差集包含只出现在其中一个集合中的元素。",
                ),
            ],
        },
    ],
}

# ============================================================
# 第 6 章 函数
# ============================================================
CH6 = {
    "title": "第6章 函数",
    "description": "定义与调用函数、参数传递、作用域、lambda 与模块化",
    "levels": [
        {
            "title": "定义与调用函数",
            "questions": [
                _mcq(
                    "Python 中定义函数使用的关键字是？",
                    ["function", "def", "fun", "define"],
                    "B",
                    "def 函数名(形参): 定义函数，函数体需要缩进。",
                ),
                _tf(
                    "函数的主要目的是代码复用：把完成特定任务的代码封装起来反复调用。",
                    True,
                    "函数是带名字的代码块，设计函数就是为了复用与分工。",
                ),
                _mcq(
                    "def greet_user(username): 中，username 是？",
                    ["实参", "形参", "返回值", "函数名"],
                    "B",
                    "定义函数时括号里的是形参；调用时传入的具体值（如 'Alice'）是实参。",
                ),
                _mcq(
                    "return 语句的作用是？",
                    ["只用来打印结果", "返回一个值并结束函数", "跳出当前循环", "定义变量"],
                    "B",
                    "return 返回值的同时立即结束函数，后面的语句不会执行。",
                ),
                _tf(
                    "函数没有 return 语句，或没有执行到 return，调用结果相当于 None。",
                    True,
                    "这也是很多“函数没有输出”的原因：只计算没返回。",
                ),
                _mcq(
                    "函数体开头用三引号写的说明文字叫？",
                    ["注释", "文档字符串", "转义字符", "装饰器"],
                    "B",
                    "文档字符串用于描述函数作用，Python 用它生成函数文档。",
                ),
                _mcq(
                    "在函数内部定义的变量（如 num）在函数外部？",
                    ["仍然可以访问", "无法访问，会报 NameError", "自动变成全局变量", "会变成类属性"],
                    "B",
                    "局部变量只在函数内部有效，函数结束后自动删除。",
                ),
                _mcq(
                    "在函数内部修改全局变量，需要使用哪个关键字声明？",
                    ["global", "extern", "public", "static"],
                    "A",
                    "global 变量名 告诉 Python 这个变量用的是模块级变量。",
                ),
                _code(
                    "补全代码，定义一个打印问候的函数：\n"
                    "___ greet():\n"
                    "    print('Hello')",
                    ["def"],
                    "def 用于定义函数，函数体需要缩进。",
                ),
            ],
        },
        {
            "title": "参数与作用域",
            "questions": [
                _mcq(
                    "describe_pet('鹦鹉', '好客') 这种按顺序传参的方式叫？",
                    ["关键字实参", "位置实参", "默认参数", "可变参数"],
                    "B",
                    "位置实参要求实参与形参顺序一一对应。",
                ),
                _mcq(
                    "describe_pet(name='好客', atype='鹦鹉') 这种写法叫？",
                    ["位置实参", "关键字实参", "可变参数", "匿名参数"],
                    "B",
                    "关键字实参把形参与值直接关联，顺序可以调换。",
                ),
                _mcq(
                    "定义 def describe_pet(name, atype='鹦鹉') 后，describe_pet('好客') 的结果是？",
                    ["报错缺少参数", "atype 使用默认值“鹦鹉”", "name 使用默认值", "两个参数都为空"],
                    "B",
                    "有默认值的参数可以省略，Python 会使用默认值。",
                ),
                _tf(
                    "默认值参数必须放在参数列表最右端，否则会出现 SyntaxError。",
                    True,
                    "默认参数右边不能再出现没有默认值的参数。",
                ),
                _mcq(
                    "调用 describe_pet() 但函数需要一个必填参数 name，会报什么错？",
                    ["TypeError: missing required positional argument", "NameError", "IndentationError", "KeyError"],
                    "A",
                    "实参个数与形参不匹配时抛 TypeError。",
                ),
                _mcq(
                    "def describe_pet(*atype): 中，atype 在函数内是？",
                    ["列表", "元组", "字典", "字符串"],
                    "B",
                    "一个星号收集多个位置实参，打包成元组。",
                ),
                _mcq(
                    "def describe_pet(**animals): 中，animals 在函数内是？",
                    ["列表", "元组", "字典", "集合"],
                    "C",
                    "两个星号收集多个关键字实参，打包成字典。",
                ),
                _mcq(
                    "同时有普通位置参数和可变长度参数时，可变长度参数应放在？",
                    ["最前面", "中间", "最后", "任意位置"],
                    "C",
                    "Python 先匹配普通参数，剩余的再收集到可变长度参数中。",
                ),
            ],
        },
        {
            "title": "lambda 与模块",
            "questions": [
                _mcq(
                    "lambda 表达式用来定义？",
                    ["带名字的类", "匿名函数", "循环", "模块"],
                    "B",
                    "lambda 适合临时使用的小函数，尤其适合作为其他函数的参数。",
                ),
                _mcq(
                    "add = lambda a, b: a + b，add(1, 2) 的结果是？",
                    ["3", "'ab'", "报错", "None"],
                    "A",
                    "冒号前是参数，冒号后是表达式，表达式结果即返回值。",
                ),
                _mcq(
                    "map(lambda x: x ** 2, range(1, 6)) 转成列表后是？",
                    ["[1, 4, 9, 16, 25]", "[1, 2, 3, 4, 5]", "[2, 4, 6, 8, 10]", "[1, 4, 9]"],
                    "A",
                    "map 把函数应用到每个元素，得到平方列表。",
                ),
                _mcq(
                    "filter(lambda x: x % 2 != 0, range(1, 11)) 转成列表后是？",
                    ["[1, 3, 5, 7, 9]", "[2, 4, 6, 8, 10]", "[1, 2, 3, 4, 5]", "[]"],
                    "A",
                    "filter 保留判断函数返回 True 的元素，即奇数。",
                ),
                _mcq(
                    "下列哪个表达式与 [x ** 2 for x in range(1, 11)] 等价？",
                    ["list(map(lambda x: x ** 2, range(1, 11)))", "list(filter(lambda x: x ** 2, range(1, 11)))", "sum(range(1, 11))", "range(1, 11) ** 2"],
                    "A",
                    "map + lambda 与列表推导式都能生成平方列表。",
                ),
                _mcq(
                    "把函数保存在 pets.py 中，主程序里 import pets 后应如何调用 describe_pet？",
                    ["describe_pet()", "pets.describe_pet()", "pets.describe_pet", "import describe_pet()"],
                    "B",
                    "导入整个模块后要用“模块名.函数名”调用。",
                ),
                _mcq(
                    "from pets import describe_pet as dp 的作用是？",
                    ["导入模块并改名", "导入函数并给函数起别名 dp", "导入所有函数", "删除函数"],
                    "B",
                    "as 给导入的对象起别名，调用时用 dp()。",
                ),
                _mcq(
                    "脚本作为主程序直接运行时，__name__ 的值是？",
                    ["模块文件名", "'__main__'", "None", "'main'"],
                    "B",
                    "if __name__ == '__main__': 用来判断当前脚本是否被直接运行。",
                ),
                _tf(
                    "不建议使用 from 模块 import *，因为可能覆盖主程序中同名的函数。",
                    True,
                    "导入全部名称容易造成命名冲突，推荐显式导入需要的对象。",
                ),
            ],
        },
    ],
}

# ============================================================
# 第 7 章 类
# ============================================================
CH7 = {
    "title": "第7章 类",
    "description": "面向对象、类的创建与实例化、属性与方法、继承与组合",
    "levels": [
        {
            "title": "类与对象",
            "questions": [
                _mcq(
                    "课件用“建筑图纸”和“按图纸建好的房子”来类比？",
                    ["函数与参数", "类与对象", "列表与元组", "模块与函数"],
                    "B",
                    "类是图纸（抽象描述），对象是按类创建出来的具体实例。",
                ),
                _mcq(
                    "Python 中定义类使用哪个关键字？",
                    ["class", "def", "object", "struct"],
                    "A",
                    "class 类名: 定义类，约定类名首字母大写。",
                ),
                _mcq(
                    "__init__() 方法的作用是？",
                    ["删除对象", "创建实例时自动运行，用于初始化属性", "打印对象信息", "定义类属性"],
                    "B",
                    "每次用类创建实例时，Python 会自动调用 __init__()。",
                ),
                _mcq(
                    "类方法中的 self 代表什么？",
                    ["类的名字", "用该类创建的实例本身", "父类", "模块"],
                    "B",
                    "Python 调用 __init__ 时自动把实例作为 self 传入。",
                ),
                _mcq(
                    "根据 Hero 类创建实例“亚瑟”，正确写法是？",
                    ["Hero = yase('亚瑟', '战士', 3500)", "yase = Hero('亚瑟', '战士', 3500)", "yase = new Hero()", "yase = Hero.init('亚瑟')"],
                    "B",
                    "实例化写法是 变量 = 类名(实参...)，实参依次传给 __init__ 的形参。",
                ),
                _mcq(
                    "在类的外部访问实例属性，写法是？",
                    ["self.name", "yase.name", "Hero.name", "name.yase"],
                    "B",
                    "类外部用“实例.属性”，类内部才用 self.属性。",
                ),
                _mcq(
                    "调用实例 yase 的普通攻击方法，正确写法是？",
                    ["yase.normal_attack()", "Hero.normal_attack()", "normal_attack(yase)", "self.normal_attack()"],
                    "A",
                    "实例方法通过“实例.方法名()”调用，self 由 Python 自动传入。",
                ),
                _mcq(
                    "关于面向对象编程的优缺点，下列说法正确的是？",
                    ["优点是封装性好、易复用，缺点是学习难度大、不适合简单程序", "只有优点没有缺点", "运行效率一定高于过程式编程", "只能用于游戏开发"],
                    "A",
                    "OOP 符合人类思维、模块化易维护，但门槛较高，简单程序不必使用。",
                ),
                _code(
                    "补全代码，用 Car 类初始化品牌属性：\n"
                    "class Car:\n"
                    "    def ___(self, brand):\n"
                    "        self.brand = brand",
                    ["__init__"],
                    "__init__ 是初始化方法，创建实例时自动调用。",
                ),
            ],
        },
        {
            "title": "属性与方法",
            "questions": [
                _mcq(
                    "在 __init__ 中给属性设默认值（如 self.licheng = 0）的好处是？",
                    ["调用时不必再传这个参数的实参", "该属性不可修改", "该属性变成类属性", "自动打印该属性"],
                    "A",
                    "有默认值的属性无需在创建实例时提供实参。",
                ),
                _mcq(
                    "通过方法修改里程（self.licheng = n），这种方式属于？",
                    ["直接修改属性", "通过方法修改属性", "递增属性", "删除属性"],
                    "B",
                    "class 外部调用 update_licheng(5000)，由方法内部完成赋值。",
                ),
                _mcq(
                    "def add_licheng(self, addn): self.licheng += addn 的作用是？",
                    ["把里程设为固定值", "在原里程上累加", "清零里程", "返回里程"],
                    "B",
                    "+= 在原有值基础上增加，适合“新增里程”这类操作。",
                ),
                _mcq(
                    "在类中方法之外定义的 price = 100_000 属于？",
                    ["实例属性", "类属性", "局部变量", "私有属性"],
                    "B",
                    "类属性通过类名访问（Car.price），实例属性在 __init__ 中用 self 定义。",
                ),
                _mcq(
                    "属性名写成 self.__brand，表示？",
                    ["公有属性", "私有属性，类外部不能直接访问", "类属性", "常量"],
                    "B",
                    "双下划线开头是私有属性，需要公有方法或 _类名__属性 的特殊方式访问。",
                ),
                _mcq(
                    "私有方法 __get_info() 的正确使用方式是？",
                    ["在类外部 mycar.__get_info()", "通过类中的公有方法调用", "用 import 导入", "用 global 声明"],
                    "B",
                    "私有方法只能在类内部使用，通常由公有方法统一对外提供。",
                ),
                _mcq(
                    "实例方法的第一个参数通常是？",
                    ["cls", "self", "没有要求", "self 和 cls 都要"],
                    "B",
                    "实例方法第一个形参是 self，用于访问实例属性。",
                ),
                _mcq(
                    "@classmethod 声明的类方法，第一个参数通常是？",
                    ["self", "cls", "没有参数", "args"],
                    "B",
                    "类方法用 cls 代表类本身，通常通过类名调用。",
                ),
                _mcq(
                    "@staticmethod 声明的静态方法特点是？",
                    ["必须写 self", "没有 self/cls，不能直接访问实例属性", "只能通过实例调用", "会自动修改类属性"],
                    "B",
                    "静态方法像普通函数，放在类中只是为了组织代码。",
                ),
            ],
        },
        {
            "title": "继承与组合",
            "questions": [
                _mcq(
                    "class ElectricCar(Car): 表示？",
                    ["Car 继承 ElectricCar", "ElectricCar 继承 Car", "两个类无关", "定义了一个变量"],
                    "B",
                    "括号里是父类，ElectricCar 是子类，自动获得父类的属性和方法。",
                ),
                _mcq(
                    "子类调用父类 __init__ 初始化属性，应使用？",
                    ["parent().__init__()", "super().__init__(...)", "self.__init__()", "Car.init()"],
                    "B",
                    "super() 用于调用父类的方法，避免重复写初始化逻辑。",
                ),
                _mcq(
                    "子类中定义与父类同名的方法，这种操作叫？",
                    ["重载", "重写（覆盖）", "组合", "封装"],
                    "B",
                    "父类方法不符合子类行为时，可在子类中重写。",
                ),
                _mcq(
                    "子类想保留父类方法的效果再追加内容，可以？",
                    ["直接删掉父类方法", "在重写的方法里先调用 super().方法() 再追加", "使用 global", "使用 @staticmethod"],
                    "B",
                    "先 super() 调用父类版本，再补充子类特有逻辑。",
                ),
                _mcq(
                    "把电池单独做成 Battery 类，再让 ElectricCar 持有 Battery 实例，这种设计叫？",
                    ["继承", "组合", "多态", "重载"],
                    "B",
                    "将大型类拆成多个协同工作的小类，属于组合。",
                ),
                _tf(
                    "子类既能继承父类的属性和方法，也能定义自己独有的属性和方法。",
                    True,
                    "继承实现复用，子类仍可扩展 battery_size、describe_battery 等专属内容。",
                ),
                _mcq(
                    "从 car.py 中只导入 Car 类，正确写法是？",
                    ["import Car", "from car import Car", "import car.Car", "from Car import car"],
                    "B",
                    "from 模块 import 类 可以直接使用类名实例化。",
                ),
                _mcq(
                    "import car 之后创建对象，正确写法是？",
                    ["Car('比亚迪')", "car.Car('比亚迪')", "car('比亚迪')", "Car.car('比亚迪')"],
                    "B",
                    "导入整个模块后要用“模块名.类名”访问。",
                ),
                _mcq(
                    "若子类不需要新增属性，只使用父类属性，可以？",
                    ["必须重写 __init__", "不定义 __init__，自动继承父类的初始化", "删掉父类", "使用 @staticmethod"],
                    "B",
                    "子类不定义 __init__ 时会直接沿用父类的初始化方法。",
                ),
            ],
        },
    ],
}

# ============================================================
# 第 8 章 AI Coding
# ============================================================
CH8 = {
    "title": "第8章 AI Coding",
    "description": "AI 编程演进、工程思维、R.I.P.E.R 工作流与 Agent 协作",
    "levels": [
        {
            "title": "AI 编程演进与工程思维",
            "questions": [
                _mcq(
                    "“对话式 AI 辅助编程”阶段的典型特征是？",
                    ["AI 直接修改项目文件", "通过自然语言对话生成独立代码片段，再人工复制整合", "AI 自动部署上线", "完全不需要人工"],
                    "B",
                    "早期通用大模型的编程功能无项目上下文，需要人工搬运代码。",
                ),
                _mcq(
                    "IDE 内嵌 Agent 相比纯对话式 AI 的最大优势是？",
                    ["回答更长", "能感知光标位置、选中代码与项目结构，并直接修改文件", "不需要网络", "不会出错"],
                    "B",
                    "上下文感知 + 双向交互 + 行动力，是内嵌 Agent 的三个关键能力。",
                ),
                _mcq(
                    "AI Agent 的五个核心要素是？",
                    ["感知、规划、记忆、工具使用、行动", "输入、输出、存储、计算、显示", "提问、回答、复制、粘贴、运行", "变量、循环、函数、类、模块"],
                    "A",
                    "Agent 通过感知获取信息，规划拆解任务，记忆保持连贯，调用工具并执行行动。",
                ),
                _mcq(
                    "课件总结的 AI Coding 四大瓶颈不包括？",
                    ["需求理解瓶颈", "架构设计瓶颈", "代码质量瓶颈", "硬件算力瓶颈"],
                    "D",
                    "四大瓶颈是需求理解、架构设计、代码质量、维护调试。",
                ),
                _mcq(
                    "“工程思维”在 AI 编程中的核心是？",
                    ["把复杂问题系统分解为可管理、可执行的小模块", "背诵更多语法", "让 AI 一次性生成全部代码", "只关注界面美观"],
                    "A",
                    "AI 是执行者而非思考者，清晰的分解与约束才能得到可用代码。",
                ),
                _mcq(
                    "R.I.P.E.R 工作流的正确顺序是？",
                    [
                        "Research → Innovate → Plan → Execute → Review",
                        "Review → Plan → Execute → Research → Innovate",
                        "Plan → Research → Review → Innovate → Execute",
                        "Execute → Plan → Research → Review → Innovate",
                    ],
                    "A",
                    "先澄清需求、再对比方案、制定计划、执行代码、最后审查验证。",
                ),
                _mcq(
                    "Ask、Plan、Craft 三种模式中，人类控制权最高的是？",
                    ["Ask", "Plan", "Craft", "三者相同"],
                    "A",
                    "Ask 只问答不动代码；Plan 先规划再执行；Craft 由 AI 自主编码。",
                ),
                _tf(
                    "模糊的指令会让 AI “随机发挥”，导致反复返工和 Token 成本上升。",
                    True,
                    "课件案例中模糊需求累计消耗 155k Token，产出仍不可用。",
                ),
                _fill(
                    "R.I.P.E.R 工作流中，P 代表 ______（制定计划）。",
                    "Plan|计划",
                    "R.I.P.E.R = Research、Innovate、Plan、Execute、Review。",
                ),
            ],
        },
        {
            "title": "Prompt 与协作实践",
            "questions": [
                _mcq(
                    "高质量 Prompt 通常应包含哪几部分？",
                    ["背景、数据、任务、约束", "只有一句“帮我写代码”", "只给报错截图", "只说要用什么语言"],
                    "A",
                    "把背景、数据、目标、约束和检查项说清楚，AI 才不容易跑偏。",
                ),
                _mcq(
                    "让 AI 读取数据并检查时，下面哪项属于“必须人工检查”的内容？",
                    ["文件路径与字段名是否正确", "AI 的模型版本", "生成的注释颜色", "代码行数是否为偶数"],
                    "A",
                    "路径、字段名、数据维度错了，后面所有分析都会失真。",
                ),
                _mcq(
                    "AI 生成的代码里出现中文引号“”，通常会怎样？",
                    ["不影响运行", "引发语法错误，需要改成英文引号", "自动变成字符串", "变成注释"],
                    "B",
                    "中文引号不是 Python 语法的一部分，复制代码后要检查替换。",
                ),
                _mcq(
                    "想让 AI 解释代码“为什么这么写”，可以使用哪个技能？",
                    ["/explain", "/fix", "/tests", "/cr"],
                    "A",
                    "/explain 结合项目语境解释底层逻辑；/fix 定位修复，/tests 生成测试，/cr 审查代码。",
                ),
                _mcq(
                    "AI 修复 Bug 后，正确的做法是？",
                    ["直接接受，不再检查", "仔细看修复方案并运行验证，警惕改出新问题", "删除测试用例", "换一个模型重写整个项目"],
                    "B",
                    "课件强调“AI 不是全对的”，修复方案也要审查。",
                ),
                _mcq(
                    "Plan 阶段生成的 Plan.md 应该怎么用？",
                    ["直接忽略", "认真阅读、必要时用 Ask 补充需求，再让 AI 按计划执行", "当作最终代码运行", "删掉以节省空间"],
                    "B",
                    "计划需要人工确认，尽量一步到位，避免小修小改反复消耗。",
                ),
                _mcq(
                    "想让 AI 生成的代码便于自己学习，提示词里应加上？",
                    ["要求详细中文注释、只用基础语法", "要求尽量少写注释", "要求使用最复杂的写法", "不限制任何条件"],
                    "A",
                    "约束越明确，产出越贴近学习目标。",
                ),
                _tf(
                    "AI Agent 生成的完整项目过程呈“黑箱”，错误不易排查且容易扩散。",
                    True,
                    "Agent 自动化程度高，但过程可解释性差，需要人工审查关键逻辑。",
                ),
            ],
        },
    ],
}

# ============================================================
# 第 9 章 AI 协同数据分析基础
# ============================================================
CH9 = {
    "title": "第9章 AI 协同数据分析基础",
    "description": "Pandas 读写与检查、数据预处理、描述分析、建模与报告",
    "levels": [
        {
            "title": "数据读取与检查",
            "questions": [
                _mcq(
                    "使用 Pandas 读取 CSV 文件，正确的写法是？",
                    ["pd.read_csv('data.csv')", "pd.read_excel('data.csv')", "pd.open_csv('data.csv')", "pd.load('data.csv')"],
                    "A",
                    "read_csv 读 CSV，read_excel 读 Excel，可用 sheet_name 指定工作表。",
                ),
                _mcq(
                    "Pandas 的两个核心数据结构是？",
                    ["List 和 Tuple", "Series 和 DataFrame", "Dict 和 Set", "Array 和 Matrix"],
                    "B",
                    "Series 是带标签的一维数组，DataFrame 是二维表格。",
                ),
                _mcq(
                    "df.shape 返回的是？",
                    ["列名列表", "(行数, 列数)", "数据类型", "缺失值数量"],
                    "B",
                    "shape 用于快速确认数据规模是否符合预期。",
                ),
                _mcq(
                    "想一次查看字段名、非空数量、数据类型，应使用？",
                    ["df.info()", "df.head()", "df.shape", "df.describe()"],
                    "A",
                    "info() 输出整体信息；head() 只看前 5 行。",
                ),
                _mcq(
                    "统计每一列缺失值数量，正确写法是？",
                    ["df.isna().sum()", "df.sum()", "df.count()", "df.isna()"],
                    "A",
                    "isna() 得到布尔表，sum() 按列统计 True 的个数。",
                ),
                _mcq(
                    "df['姓名'] 与 df[['姓名', '性别']] 的结果分别是？",
                    ["都是 DataFrame", "Series 和 DataFrame", "都是 Series", "DataFrame 和 Series"],
                    "B",
                    "取一列返回 Series，取多列（列表）返回 DataFrame。",
                ),
                _mcq(
                    "df.loc[1, '成绩'] 与 df.iloc[1, 1] 的区别是？",
                    ["loc 按索引名，iloc 按位置编号", "完全一样", "loc 只能取行", "iloc 只能取列"],
                    "A",
                    "loc 用标签，iloc 用整数位置。",
                ),
                _mcq(
                    "读取数据后建议先 df_raw = pd.read_csv(...)，再 df = df_raw.copy()，原因是？",
                    ["节省内存", "保留原始数据，处理出错还能重新开始", "提高运行速度", "自动去重"],
                    "B",
                    "保留 df_raw 是数据分析的好习惯，避免不可逆地改坏原始数据。",
                ),
                _code(
                    "补全代码，读取 CSV 并查看前 5 行：\n"
                    "import pandas as pd\n"
                    "df = pd.___('data.csv')\n"
                    "print(df.head())",
                    ["read_csv"],
                    "read_csv 读取 CSV 文件并返回 DataFrame。",
                ),
            ],
        },
        {
            "title": "数据预处理",
            "questions": [
                _mcq(
                    "Pandas 中表示缺失值的常用符号是？",
                    ["NaN", "NULL", "None 字符串", "0"],
                    "A",
                    "np.NaN / np.nan 表示缺失值，可用 isna() 检测。",
                ),
                _mcq(
                    "df.dropna() 默认的行为是？",
                    ["删除有缺失值的行", "删除有缺失值的列", "用 0 填充", "删除整张表"],
                    "A",
                    "axis='columns' 或 axis=1 才是删除列。",
                ),
                _mcq(
                    "用该列平均值填充缺失值，正确写法是？",
                    ["df.fillna(df.mean())", "df.dropna(df.mean())", "df.replace(df.mean())", "df.mean().fillna()"],
                    "A",
                    "fillna 支持常数、均值、插值等填充方式。",
                ),
                _mcq(
                    "对有序的时间序列数据做缺失值填补，较合适的方法是？",
                    ["直接删除所有行", "df.interpolate(method='linear') 线性插值", "全部填 0", "全部填字符串"],
                    "B",
                    "插值利用相邻点估计缺失值，适合连续变化的数据。",
                ),
                _mcq(
                    "把分类变量 Gender 转成独热编码，应使用？",
                    ["pd.get_dummies(df, columns=['Gender'])", "pd.cut(df['Gender'])", "df.replace('Gender')", "df.Gender.astype(int)"],
                    "A",
                    "独热编码把每个类别变成 0/1 列，便于多数模型使用。",
                ),
                _mcq(
                    "归一化与标准化的区别是？",
                    [
                        "归一化缩放到 0~1，标准化转为均值 0、标准差 1",
                        "两者完全一样",
                        "归一化只用于分类变量",
                        "标准化会删除缺失值",
                    ],
                    "A",
                    "归一化 (x-min)/(max-min)，标准化 (x-mean)/std。",
                ),
                _mcq(
                    "为什么不能在划分训练集/测试集之前对全体数据做标准化？",
                    ["会降低准确率", "会引入测试集信息，造成数据泄露", "会报语法错误", "会删除缺失值"],
                    "B",
                    "标准化参数应只用训练集计算，再应用到测试集。",
                ),
                _mcq(
                    "使用 IQR 方法检查异常值时，上下界的常用系数是？",
                    ["1.0", "1.5", "2.0", "3.0"],
                    "B",
                    "下界 Q1 - 1.5×IQR，上界 Q3 + 1.5×IQR；检查后不一定要删除。",
                ),
                _mcq(
                    "把连续年龄分成若干区间，应使用？",
                    ["pd.cut(df.Age, bins)", "df.Age.astype(str)", "pd.get_dummies(df.Age)", "df.Age.mean()"],
                    "A",
                    "pd.cut 自定义分箱，pd.qcut 按分位数自动分箱。",
                ),
                _code(
                    "补全代码，用 0 填充缺失值：\n"
                    "df = df.___(0)",
                    ["fillna"],
                    "fillna(0) 把缺失值替换为 0；也可传入均值等。",
                ),
            ],
        },
        {
            "title": "描述分析与建模",
            "questions": [
                _mcq(
                    "df.describe() 默认会统计？",
                    ["数值型变量的 count/mean/std/min/分位数/max", "所有变量的频数", "分类变量的取值列表", "缺失值位置"],
                    "A",
                    "需要统计分类变量时用 describe(include=['object'])。",
                ),
                _mcq(
                    "统计某列每个取值出现的次数，应使用？",
                    ["df.Sex.value_counts()", "df.Sex.count()", "df.Sex.unique()", "df.Sex.sum()"],
                    "A",
                    "value_counts() 统计频数，normalize=True 可得到频率。",
                ),
                _mcq(
                    "比较不同性别乘客的生还率，最直接的图表是？",
                    ["pd.crosstab(df['Sex'], df['Survived']).plot.bar()", "df.plot.line()", "df.plot.pie()", "df.plot.box()"],
                    "A",
                    "交叉表 + 柱状图适合比较两个分类变量的分布。",
                ),
                _mcq(
                    "Pearson 相关系数的取值范围是？",
                    ["0 到 1", "-1 到 1", "0 到 100", "任意实数"],
                    "B",
                    "越接近 0 相关性越弱，接近 ±1 相关性越强。",
                ),
                _mcq(
                    "随机森林相比单棵决策树的优势是？",
                    ["一定不会过拟合", "由多棵树投票，结果更稳定，还能输出变量重要性", "训练速度更快", "不需要训练数据"],
                    "B",
                    "随机森林降低单棵树波动，适合作为入门分类模型。",
                ),
                _mcq(
                    "留出法中，训练集和测试集的常见划分比例是？",
                    ["50% / 50%", "70% / 30%", "100% / 0%", "10% / 90%"],
                    "B",
                    "课件使用 test_size=0.3，即 70% 训练、30% 测试。",
                ),
                _mcq(
                    "模型评估中，Accuracy 表示？",
                    ["预测为生还的人中真正生还的比例", "真实生还的人中被找出的比例", "总体预测正确的比例", "变量重要性"],
                    "C",
                    "Accuracy = (TP + TN) / 样本总数；Precision、Recall 各有不同关注点。",
                ),
                _mcq(
                    "分析报告中，正确的表述方式是？",
                    ["性别导致生还", "女性乘客生还率更高", "生还率 100% 是性别决定", "数据可以证明因果"],
                    "B",
                    "模型与相关分析只能描述现象，不能直接写成因果关系。",
                ),
                _tf(
                    "把目标变量放进特征变量 X 中训练模型，会造成数据泄露，评估结果虚高。",
                    True,
                    "X 中必须排除目标变量 y，否则模型等于提前看到了答案。",
                ),
            ],
        },
    ],
}

CHAPTERS = [CH1, CH2, CH3, CH4, CH5, CH6, CH7, CH8, CH9]

# ============================================================
# 题库改编层
# ------------------------------------------------------------
# 为降低单选比例、增加“读代码”的比重，部分单选题在这里改写为
# 填空题 / 代码补全 / 判断题。键是原题干中的唯一片段，执行时按片段匹配替换；
# 匹配不到或匹配到多题都会直接报错，避免悄悄失效。
# ============================================================
CONVERT = {}

# 手机键盘输入体验：这些题的答案是“代码运行结果”（列表、字符串、多段输出），
# 让用户在小程序里逐字符敲出来不现实，因此保留原来的单选形式。
# 数值计算类（如 4、6、3.14、85.0）仍保留填空，键盘输入成本低。
OUTPUT_KEEP_CHOICE = {
    "title() 方法的输出是什么",
    "strip() 方法会得到什么结果",
    "按逗号拆分后",
    "切片 text[1:4]",
    "访问下标 1 的元素",
    "把 range 转成列表",
    "把字符串转成列表",
    "pop() 不传参数时删除哪个元素",
    "切片 numbers[3:6]",
    "步长为 -1 的切片",
    "append() 在末尾追加元素",
    "zip(a, b) 的作用是",
    'car = "bmw"',
    "age = 17",
    "x >= 21 and y >= 21",
    "current_users = []",
    "for value in range(3)",
    "range(6, 1, -2)",
    "        break",
    "        continue",
    "unconfirmed.pop()",
    "map(lambda x: x ** 2, range(1, 6))",
}

CONVERT.update(
    {
        # ===== 第1章：概念题改成“填关键术语” =====
        "Python 2 正式结束支持": _fill(
            "Python 2 正式结束支持是在 ______ 年。",
            "2020",
            "Python 2.0 于 2000 年发布，2020 年正式停止维护。",
        ),
        "查看已有虚拟环境的命令": _fill(
            "在 Anaconda Prompt 中列出已有虚拟环境，完整命令是：conda ______ list",
            "env",
            "conda env list 列出环境；conda create -n 名字 创建环境。",
        ),
        # ===== 第2章 变量与赋值 =====
        "引用一个从未赋值的变量": _fill(
            "运行下面的代码会抛出 ______ 错误：\nprint(score)",
            "NameError",
            "变量必须先赋值才能引用，否则报 NameError: name 'score' is not defined。",
        ),
        "变量名区分大小写": _vfill(
            "阅读代码，输出是 ______：\nNum = 1\nnum = 2\nprint(Num + num)",
            "Num = 1\nnum = 2\nprint(Num + num)",
            "3",
            "Num 与 num 是两个不同变量，分别存 1 和 2，相加得 3。",
        ),
        # ===== 第2章 数字与运算 =====
        "十六进制整数 0x10": _fill(
            "十六进制整数 0x10 对应的十进制值是 ______。",
            "16",
            "0x 开头表示十六进制，0x10 = 1 × 16 = 16。",
        ),
        "浮点数 1.2e2": _fill(
            "浮点数 1.2e2 的值是 ______。",
            "120.0|120",
            "科学计数法 e2 表示乘以 10 的 2 次方，1.2e2 = 120.0。",
        ),
        "表达式 -17 % 4": _fill(
            "表达式 -17 % 4 的结果是 ______。",
            "3",
            "Python 取余结果的符号与 % 右侧数字一致，-17 % 4 = 3。",
        ),
        # ===== 第2章 字符串与格式化 =====
        "title() 方法的输出是什么": _vfill(
            "阅读代码，输出是 ______：\nmessage = \"i love Python.\"\nprint(message.title())",
            'message = "i love Python."\nprint(message.title())',
            "I Love Python.",
            "title() 让每个单词的首字母大写，其余字母小写。",
        ),
        "strip() 方法会得到什么结果": _vfill(
            "阅读代码，输出是 ______：\nlanguage = \"   Python   \"\nprint(language.strip())",
            'language = "   Python   "\nprint(language.strip())',
            "Python",
            "strip() 去掉字符串两端的空白，中间内容不变。",
        ),
        "按逗号拆分后": _vfill(
            "阅读代码，输出是 ______：\ntext = \"apple,peach,banana\"\nprint(text.split(\",\"))",
            'text = "apple,peach,banana"\nprint(text.split(","))',
            "['apple', 'peach', 'banana']",
            "split() 返回字符串列表，每个元素是拆分后的片段。",
        ),
        "切片 text[1:4]": _vfill(
            "阅读代码，输出是 ______：\ntext = \"PYTHON\"\nprint(text[1:4])",
            'text = "PYTHON"\nprint(text[1:4])',
            "YTH",
            "切片从下标 1 取到下标 4 之前（不含 4），得到 Y、T、H。",
        ),
        # ===== 第2章 内置函数与代码规范 =====
        "input() 函数的返回值": _fill(
            "input() 读取到的内容一律是 ______ 类型（不会自动转成数字）。",
            "str|字符串",
            "input() 返回字符串，参与计算前要先用 int() 或 float() 转换。",
        ),
        "round(3.1415926, 2)": _fill(
            "round(3.1415926, 2) 的结果是 ______。",
            "3.14",
            "round(数值, 位数) 保留指定位数小数。",
        ),
        "只想导入 math 模块里的 sqrt": _code(
            "补全代码，只导入 sqrt 并直接调用：\nfrom math import ___\nprint(sqrt(9))",
            ["sqrt"],
            "from math import sqrt 只导入需要的函数，调用时不用写模块名。",
        ),
    }
)


CONVERT.update(
    {
        # ===== 第3章 列表基础 =====
        "访问下标 1 的元素": _vfill(
            "阅读代码，输出是 ______：\nnumbers = [\"one\", \"two\", \"three\", \"four\"]\nprint(numbers[1])",
            'numbers = ["one", "two", "three", "four"]\nprint(numbers[1])',
            "two",
            "下标从 0 开始，numbers[1] 是第二个元素 two。",
        ),
        "列表长度是多少": _vfill(
            "阅读代码，输出是 ______：\nnumbers = [\"one\", \"two\", \"three\", \"four\"]\nprint(len(numbers))",
            'numbers = ["one", "two", "three", "four"]\nprint(len(numbers))',
            "4",
            "len() 返回元素个数，这里有 4 个元素。",
        ),
        "把 range 转成列表": _vfill(
            "阅读代码，输出是 ______：\nprint(list(range(1, 10, 2)))",
            "print(list(range(1, 10, 2)))",
            "[1, 3, 5, 7, 9]",
            "range(1, 10, 2) 从 1 开始、步长 2、取到 10 之前。",
        ),
        "把字符串转成列表": _vfill(
            "阅读代码，输出是 ______：\nprint(list(\"abc\"))",
            'print(list("abc"))',
            "['a', 'b', 'c']",
            "list() 把字符串的每个字符当做一个元素。",
        ),
        # ===== 第3章 列表方法与切片 =====
        "pop() 不传参数时删除哪个元素": _vfill(
            "阅读代码，输出是 ______：\nnums = [\"zero\", \"one\", \"two\"]\nprint(nums.pop())",
            'nums = ["zero", "one", "two"]\nprint(nums.pop())',
            "two",
            "pop() 默认弹出最后一个元素并返回它。",
        ),
        "切片 numbers[3:6]": _vfill(
            "阅读代码，输出是 ______：\nnumbers = [2, 3, 5, 8, 13, 21, 34]\nprint(numbers[3:6])",
            "numbers = [2, 3, 5, 8, 13, 21, 34]\nprint(numbers[3:6])",
            "[8, 13, 21]",
            "从下标 3 取到下标 6 之前（不含 6），即 8、13、21。",
        ),
        "步长为 -1 的切片": _vfill(
            "阅读代码，输出是 ______：\nnumbers = [2, 3, 5, 8]\nprint(numbers[::-1])",
            "numbers = [2, 3, 5, 8]\nprint(numbers[::-1])",
            "[8, 5, 3, 2]",
            "步长为负表示从右往左取，[::-1] 常用作列表反转。",
        ),
        "append() 在末尾追加元素": _vfill(
            "阅读代码，输出是 ______：\nnums = [\"one\", \"two\"]\nnums.append(\"three\")\nprint(nums)",
            'nums = ["one", "two"]\nnums.append("three")\nprint(nums)',
            "['one', 'two', 'three']",
            "append(x) 一次在列表末尾追加一个元素。",
        ),
        # ===== 第3章 元组与列表函数 =====
        "定义只包含一个元素 3 的元组": _code(
            "补全代码，定义只包含一个元素 3 的元组：\na = (3___)",
            [","],
            "单元素元组必须多写一个逗号，否则 (3) 只是整数 3。",
        ),
        "zip(a, b) 的作用是": _fill(
            "zip([1, 2], [3, 4]) 转成列表后是 ______。",
            "[(1, 3), (2, 4)]",
            "zip 把多个列表中同位置的元素打包成元组。",
        ),
        "enumerate(列表) 每次迭代": _fill(
            "enumerate(['a', 'b']) 每次迭代得到的是 ______ 和元素组成的元组。",
            "下标|索引|索引值",
            "enumerate 便于同时拿到索引和值，常配合 for i, x in enumerate(...) 使用。",
        ),
        # ===== 第4章 条件与分支 =====
        'car = "bmw"': _vfill(
            "阅读代码，输出是 ______：\ncar = \"bmw\"\nprint(car == \"bmw\")",
            'car = "bmw"\nprint(car == "bmw")',
            "True",
            "== 判断两边是否相等，结果成立返回 True。",
        ),
        "age = 17": _vfill(
            "阅读代码，输出是 ______：\nage = 17\nif age >= 18:\n    print('已成年')\nelse:\n    print('未成年')",
            "age = 17\nif age >= 18:\n    print('已成年')\nelse:\n    print('未成年')",
            "未成年",
            "17 >= 18 为 False，执行 else 分支。",
        ),
        "x >= 21 and y >= 21": _vfill(
            "阅读代码，输出是 ______：\nx = 22\ny = 18\nprint(x >= 21 and y >= 21, x >= 21 or y >= 21)",
            "x = 22\ny = 18\nprint(x >= 21 and y >= 21, x >= 21 or y >= 21)",
            "False True",
            "and 要求两边都真；or 只要一边为真即为真。",
        ),
        "current_users = []": _vfill(
            "阅读代码，输出是 ______：\ncurrent_users = []\nif current_users:\n    print('列表不为空')\nelse:\n    print('列表为空')",
            "current_users = []\nif current_users:\n    print('列表不为空')\nelse:\n    print('列表为空')",
            "列表为空",
            "空序列、0、None 在条件判断中都等价于 False。",
        ),
        # ===== 第4章 for 循环 =====
        "for value in range(3)": _vfill(
            "阅读代码，循环会依次输出 ______（用空格分隔）：\nfor value in range(3):\n    print(value)",
            "for value in range(3):\n    print(value)",
            "0 1 2",
            "range(3) 从 0 开始、到 3 之前，即 0、1、2。",
        ),
        "range(6, 1, -2)": _vfill(
            "阅读代码，输出顺序是 ______（用空格分隔）：\nfor value in range(6, 1, -2):\n    print(value)",
            "for value in range(6, 1, -2):\n    print(value)",
            "6 4 2",
            "从 6 开始、步长 -2、取到 1 之前：6、4、2。",
        ),
        "total += n": _vfill(
            "阅读代码，输出是 ______：\ntotal = 0\nfor n in [1, 2, 3]:\n    total += n\nprint(total)",
            "total = 0\nfor n in [1, 2, 3]:\n    total += n\nprint(total)",
            "6",
            "三次循环分别加 1、2、3，total 最终为 6。",
        ),
        # ===== 第4章 while 与循环控制 =====
        "        break": _vfill(
            "阅读代码，输出是 ______（用空格分隔）：\nfor i in range(1, 6):\n    if i == 3:\n        break\n    print(i)",
            "for i in range(1, 6):\n    if i == 3:\n        break\n    print(i)",
            "1 2",
            "break 立即结束整个循环，i = 3 时直接跳出。",
        ),
        "        continue": _vfill(
            "阅读代码，输出是 ______（用空格分隔）：\nfor i in range(1, 6):\n    if i == 3:\n        continue\n    print(i)",
            "for i in range(1, 6):\n    if i == 3:\n        continue\n    print(i)",
            "1 2 4 5",
            "continue 只跳过本轮剩下的语句，i = 3 不输出，其余照常。",
        ),
        "unconfirmed.pop()": _vfill(
            "阅读代码，输出顺序是 ______（用空格分隔）：\nunconfirmed = ['lucy', 'lily', 'cam']\nwhile unconfirmed:\n    print(unconfirmed.pop())",
            "unconfirmed = ['lucy', 'lily', 'cam']\nwhile unconfirmed:\n    print(unconfirmed.pop())",
            "cam lily lucy",
            "pop() 每次弹出末尾元素，所以顺序反过来；列表为空时循环结束。",
        ),
    }
)

CONVERT.update(
    {
        # ===== 第5章 字典基础 =====
        "用不存在的键访问字典": _fill(
            "用不存在的键访问字典（如 dic['算']），会抛出 ______ 错误。",
            "KeyError",
            "字典按键访问，键不存在时抛 KeyError；不确定时用 get()。",
        ),
        "希望键不存在时返回默认值": _fill(
            "希望键不存在时返回默认值而不是报错，应使用字典的 ______() 方法。",
            "get",
            "dic.get('算') 返回 None，dic.get('算', '无此键') 返回指定默认值。",
        ),
        "向已有字典添加新的键值对": _code(
            "补全代码，把键 '算' 的值设为 'suan'：\ndic[______] = 'suan'",
            ["'算'"],
            "字典通过 dic[键] = 值 添加或修改元素，键是字符串时要加引号。",
        ),
        # ===== 第5章 遍历与嵌套 =====
        "for name, college in student_dict.items()": _fill(
            "for name, college in student_dict.items() 中，items() 每次返回 ______ 和值组成的键值对。",
            "键|键名",
            "items() 返回键值对，用两个变量可以直接拆包。",
        ),
        "直接写 for name in student_dict": _fill(
            "直接写 for name in student_dict:，遍历到的是字典的 ______。",
            "键|键名",
            "遍历字典默认遍历键，等价于 for name in student_dict.keys()。",
        ),
        "想统计字典中不重复的值": _code(
            "补全代码，用集合统计字典中不重复的值：\nprint(set(student_dict.______()))",
            ["values"],
            "values() 取出所有值，set() 再去重。",
        ),
        # ===== 第5章 集合 =====
        "创建空集合的正确写法": _code(
            "补全代码，创建一个空集合（不能用 {}）：\na = ______",
            ["set()"],
            "{} 创建的是空字典，空集合必须用 set()。",
        ),
        "集合中不能包含下列哪种数据": _fill(
            "集合元素必须可哈希（不可变），因此不能把 ______ 放进集合。",
            "列表|list",
            "列表是可变类型，不能做集合元素，也不能做字典的键。",
        ),
        "A & B 表示": _fill(
            "集合运算 A & B 表示 ______。",
            "交集",
            "& 交集、| 并集、- 差集、^ 对称差集。",
        ),
        # ===== 第6章 定义与调用函数 =====
        "Python 中定义函数使用的关键字": _fill(
            "Python 中定义函数使用的关键字是 ______。",
            "def",
            "def 函数名(形参): 定义函数，函数体需要缩进。",
        ),
        "return 语句的作用是": _fill(
            "return 的作用是返回一个值并 ______ 函数。",
            "结束|终止",
            "return 返回值的同时立即结束函数，后面的语句不会执行。",
        ),
        # ===== 第6章 参数与作用域 =====
        "这种按顺序传参的方式叫": _fill(
            "describe_pet('鹦鹉', '好客') 这种按顺序传参的方式叫 ______ 实参。",
            "位置",
            "位置实参要求实参与形参顺序一一对应。",
        ),
        "name='好客'": _fill(
            "describe_pet(name='好客', atype='鹦鹉') 这种写法叫 ______ 实参。",
            "关键字",
            "关键字实参把形参与值直接关联，顺序可以调换。",
        ),
        "def describe_pet(*atype)": _fill(
            "def describe_pet(*atype): 中，atype 在函数内是 ______。",
            "元组|tuple",
            "一个星号收集多个位置实参，打包成元组。",
        ),
        # ===== 第6章 lambda 与模块 =====
        "lambda 表达式用来定义": _fill(
            "lambda 表达式用来定义 ______ 函数。",
            "匿名",
            "lambda 适合临时使用的小函数，尤其适合作为其他函数的参数。",
        ),
        "map(lambda x: x ** 2, range(1, 6))": _fill(
            "list(map(lambda x: x ** 2, range(1, 6))) 的结果是 ______。",
            "[1, 4, 9, 16, 25]",
            "map 把函数应用到每个元素，得到 1~5 的平方列表。",
        ),
        "from pets import describe_pet as dp": _fill(
            "from pets import describe_pet as dp 中，as 的作用是给导入对象起 ______。",
            "别名|alias",
            "起别名后调用时用 dp()，可避免与主程序中的同名函数冲突。",
        ),
        # ===== 第7章 类与对象 =====
        "类方法中的 self 代表什么": _fill(
            "类方法中的 self 代表用该类创建的 ______ 本身。",
            "实例|对象",
            "Python 调用 __init__ 时自动把实例作为 self 传入。",
        ),
        "__init__() 方法的作用是": _fill(
            "__init__() 方法在创建实例时 ______ 运行，用于初始化属性。",
            "自动",
            "每次用类创建实例时，Python 会自动调用 __init__()。",
        ),
        "在类的外部访问实例属性": _fill(
            "类外部访问实例 yase 的 name 属性，应写成 ______。",
            "yase.name",
            "类外部用“实例.属性”，类内部才用 self.属性。",
        ),
        # ===== 第7章 属性与方法 =====
        "属性名写成 self.__brand": _fill(
            "属性名写成 self.__brand，表示这是 ______ 属性，类外部不能直接访问。",
            "私有",
            "双下划线开头是私有属性，需要公有方法或特殊方式访问。",
        ),
        "@classmethod 声明的类方法": _fill(
            "@classmethod 声明的类方法，第一个参数通常是 ______。",
            "cls",
            "类方法用 cls 代表类本身，通常通过类名调用。",
        ),
        "@staticmethod 声明的静态方法特点": _fill(
            "@staticmethod 静态方法没有 self/cls，不能直接访问 ______ 属性。",
            "实例",
            "静态方法像普通函数，放在类中只是为了组织代码。",
        ),
        # ===== 第7章 继承与组合 =====
        "子类调用父类 __init__ 初始化属性": _code(
            "补全代码，在子类中调用父类初始化：\nclass ElectricCar(Car):\n    def __init__(self, brand):\n        ______.__init__(brand)",
            ["super()"],
            "super() 用于调用父类的方法，避免重复写初始化逻辑。",
        ),
        "class ElectricCar(Car): 表示": _fill(
            "class ElectricCar(Car): 表示 ElectricCar 继承 ______ 类。",
            "Car",
            "括号里是父类，子类自动获得父类的属性和方法。",
        ),
        # ===== 第8章 AI Coding =====
        "AI Agent 的五个核心要素": _fill(
            "AI Agent 的五个核心要素是：感知、规划、记忆、工具使用、______。",
            "行动",
            "Agent 通过感知获取信息，规划拆解任务，记忆保持连贯，调用工具并执行行动。",
        ),
        "Ask、Plan、Craft 三种模式中": _fill(
            "Ask、Plan、Craft 三种模式中，人类控制权最高的是 ______ 模式。",
            "Ask",
            "Ask 只问答不动代码；Plan 先规划再执行；Craft 由 AI 自主编码。",
        ),
        "高质量 Prompt 通常应包含哪几部分": _fill(
            "高质量 Prompt 通常应包含背景、数据、任务和 ______ 四部分。",
            "约束",
            "约束写清楚，AI 才不容易跑偏或过度发挥。",
        ),
        "想让 AI 解释代码": _fill(
            "想让 AI 结合项目语境解释代码“为什么这么写”，可以使用 ______ 技能。",
            "/explain|explain",
            "/explain 解释逻辑，/fix 修复问题，/tests 生成测试，/cr 审查代码。",
        ),
        # ===== 第9章 数据读取与检查 =====
        "Pandas 的两个核心数据结构": _fill(
            "Pandas 的两个核心数据结构是 Series 和 ______。",
            "DataFrame",
            "Series 是带标签的一维数组，DataFrame 是二维表格。",
        ),
        "df.shape 返回的是": _fill(
            "df.shape 返回的是（行数, ______）。",
            "列数",
            "shape 用于快速确认数据规模是否符合预期。",
        ),
        "统计每一列缺失值数量": _code(
            "补全代码，统计每列缺失值数量：\nprint(df.isna().______())",
            ["sum"],
            "isna() 得到布尔表，sum() 按列统计 True 的个数。",
        ),
        # ===== 第9章 数据预处理 =====
        "df.dropna() 默认的行为": _fill(
            "df.dropna() 默认删除含有缺失值的 ______。",
            "行",
            "axis='columns' 或 axis=1 才是删除列。",
        ),
        "把分类变量 Gender 转成独热编码": _code(
            "补全代码，把 Gender 转成独热编码：\npd.______(df, columns=['Gender'])",
            ["get_dummies"],
            "pd.get_dummies 把类别变量变成 0/1 列，便于多数模型使用。",
        ),
        "使用 IQR 方法检查异常值时": _fill(
            "使用 IQR 方法检查异常值时，上下界常用的系数是 ______。",
            "1.5",
            "下界 Q1 - 1.5×IQR，上界 Q3 + 1.5×IQR。",
        ),
        # ===== 第9章 描述分析与建模 =====
        "df.describe() 默认会统计": _fill(
            "df.describe() 默认针对 ______ 型变量做统计。",
            "数值|数值型",
            "需要统计分类变量时用 describe(include=['object'])。",
        ),
        "Pearson 相关系数的取值范围": _fill(
            "Pearson 相关系数的取值范围是 ______ 到 1。",
            "-1",
            "越接近 0 相关性越弱，接近 ±1 相关性越强。",
        ),
        "留出法中，训练集和测试集": _fill(
            "留出法中常见的划分比例是 70% / ______。",
            "30%",
            "课件使用 test_size=0.3，即 70% 训练、30% 测试。",
        ),
    }
)

# 原题库中这些填空需要输入引号、花括号或带大小写的字符串，手机键盘成本高，也改为单选。
CONVERT.update(
    {
        "print(\"a\", end=": _mcq(
            "print(\"a\", end=______) 可以让后续输出接在同一行，横线处应填？",
            ['""', '" "', '"\\n"', "None"],
            "A",
            'end 参数指定结尾字符，传空字符串 "" 表示不换行。',
        ),
        "f-string 中想把变量 name": _mcq(
            'f-string 中想把变量 name 插入到「你好，」后面，横线处应填？\nf"你好，______"',
            ["{name}", "name", "f{name}", "{{name}}"],
            "A",
            "f-string 用一对花括号 {变量名} 插入变量。",
        ),
        '表达式 "a,b,c".split(",")': _mcq(
            '表达式 "a,b,c".split(",") 的结果是？',
            ["['a', 'b', 'c']", "'a','b','c'", "['a,b,c']", "('a', 'b', 'c')"],
            "A",
            "split() 返回字符串列表，每个元素是拆分后的片段。",
        ),
        "my_list[1:4:2]": _mcq(
            "my_list = [0, 1, 2, 3, 4]，my_list[1:4:2] 的结果是？",
            ["[1, 3]", "[1, 2, 3]", "[2, 3]", "[1, 3, 4]"],
            "A",
            "从下标 1 开始、到 4 之前、步长 2，取到 1 和 3。",
        ),
        '表达式 "hello".replace("l", "L")': _mcq(
            '表达式 "hello".replace("l", "L") 的结果是？',
            ["heLLo", "hello", "HeLLo", "heLlo"],
            "A",
            "replace 会把所有 l 替换成 L，得到 heLLo。",
        ),
    }
)

# 每关末尾追加的中等 / 中上难度题：{(章标题, 关标题): [题目...]}
EXTEND = {
    ("第2章 基础语法与简单数据类型", "字符串与格式化"): [
        {
            **_v(
                "阅读代码，输出是哪一句？",
                "name = 'Li'\nage = 20\nprint(f'{name} is {age + 1} years old')",
                ["Li is 21 years old", "Li is 20 years old", "Li is 21", "{name} is 21 years old"],
                "A",
                "f-string 的花括号里可以直接写表达式，age + 1 会先算出 21。",
            ),
            "difficulty": 2,
        },
    ],
    ("第2章 基础语法与简单数据类型", "内置函数与代码规范"): [
        {
            **_fill(
                "表达式 int('3') + float('2.5') 的结果是 ______。",
                "5.5",
                "int('3') 得到 3，float('2.5') 得到 2.5，相加为 5.5（浮点数）。",
            ),
            "difficulty": 2,
        },
    ],
    ("第3章 列表与元组", "列表基础"): [
        {
            **_code(
                "补全代码，用列表推导式生成 [1, 4, 9]：\nprint([x ** 2 for x in range(1, ______)])",
                ["4"],
                "range(1, 4) 产生 1、2、3，平方后得到 [1, 4, 9]。",
            ),
            "difficulty": 2,
        },
    ],
    ("第3章 列表与元组", "列表方法与切片"): [
        {
            **_v(
                "阅读代码，输出是什么？",
                "nums = [1, 2, 3, 4, 5]\nprint(nums[1:4][::-1])",
                ["[4, 3, 2]", "[2, 3, 4]", "[4, 3, 2, 1]", "[3, 4, 5]"],
                "A",
                "先切片得到 [2, 3, 4]，再反转得到 [4, 3, 2]。",
            ),
            "difficulty": 2,
        },
    ],
    ("第4章 控制结构", "条件与分支"): [
        {
            **_fill(
                "year = 1900，表达式 year % 400 == 0 or (year % 4 == 0 and year % 100 != 0) 的结果是 ______。",
                "False",
                "1900 能被 4 整除但也能被 100 整除，且不能被 400 整除，所以不是闰年。",
            ),
            "difficulty": 2,
        },
    ],
    ("第4章 控制结构", "while 循环与循环控制"): [
        {
            **_code(
                "补全代码，跳过偶数、只输出奇数：\nfor i in range(1, 6):\n    if i % 2 == 0:\n        ______\n    print(i)",
                ["continue"],
                "continue 跳过本轮剩余语句，偶数不输出。",
            ),
            "difficulty": 2,
        },
    ],
    ("第5章 字典与集合", "字典基础"): [
        {
            **_fill(
                "阅读代码，输出是 ______：\nd = {'a': 1}\nd['b'] = 2\nprint(len(d))",
                "2",
                "给字典新增键 'b' 后共有两个键值对，len 返回 2。",
            ),
            "difficulty": 2,
        },
    ],
    ("第5章 字典与集合", "遍历与嵌套"): [
        {
            **_fill(
                "阅读代码，输出是 ______：\ngrades = {'张三': [90, 80]}\nprint(sum(grades['张三']) / 2)",
                "85.0|85",
                "先取到成绩列表，求和 170 再除以 2，得到 85.0。",
            ),
            "difficulty": 2,
        },
    ],
    ("第5章 字典与集合", "集合与集合运算"): [
        {
            **_fill(
                "阅读代码，输出是 ______：\nprint(len(set([1, 2, 2, 3])))",
                "3",
                "set() 去掉重复的 2，剩下 {1, 2, 3}，长度为 3。",
            ),
            "difficulty": 2,
        },
    ],
    ("第6章 函数", "定义与调用函数"): [
        {
            **_fill(
                "阅读代码，输出是 ______：\ndef add(a, b=2):\n    return a + b\nprint(add(3))",
                "5",
                "调用时只传一个实参，b 使用默认值 2，返回 3 + 2 = 5。",
            ),
            "difficulty": 2,
        },
    ],
    ("第6章 函数", "参数与作用域"): [
        {
            **_code(
                "补全代码，让参数 b 的默认值为 2：\ndef add(a, ______):\n    return a + b",
                ["b=2"],
                "默认值参数写成 b=2，且必须放在参数列表最右端。",
            ),
            "difficulty": 2,
        },
    ],
    ("第6章 函数", "lambda 与模块"): [
        {
            **_mcq(
                "阅读代码，sorted 的结果是什么？\nprint(sorted(['bb', 'a', 'ccc'], key=lambda s: len(s)))",
                ["['a', 'bb', 'ccc']", "['bb', 'a', 'ccc']", "['ccc', 'bb', 'a']", "['a', 'ccc', 'bb']"],
                "A",
                "key 指定按字符串长度排序，长度相同时保持原顺序。",
            ),
            "difficulty": 3,
        },
    ],
    ("第7章 类", "类与对象"): [
        {
            **_mcq(
                "阅读代码，输出是什么？\nclass Car:\n    def __init__(self, brand):\n        self.brand = brand\nc = Car('比亚迪')\nprint(c.brand)",
                ["比亚迪", "Car", "brand", "None"],
                "A",
                "实例化时实参传给 __init__，保存到 self.brand，再通过 c.brand 取出。",
            ),
            "difficulty": 2,
        },
    ],
    ("第7章 类", "属性与方法"): [
        {
            **_mcq(
                "阅读代码，输出是什么？\nclass A:\n    price = 100\n    def __init__(self):\n        self.price = 200\na = A()\nprint(a.price, A.price)",
                ["200 100", "100 200", "200 200", "100 100"],
                "A",
                "实例属性 self.price 覆盖同名类属性，a.price 是 200，A.price 仍是 100。",
            ),
            "difficulty": 3,
        },
    ],
    ("第7章 类", "继承与组合"): [
        {
            **_mcq(
                "阅读代码，输出顺序是什么？\nclass Car:\n    def run(self):\n        print('car')\nclass E(Car):\n    def run(self):\n        super().run()\n        print('ev')\nE().run()",
                ["car / ev", "ev / car", "ev", "car"],
                "A",
                "子类重写 run 时先调用 super().run()，因此先输出 car，再输出 ev。",
            ),
            "difficulty": 3,
        },
    ],
    ("第8章 AI Coding", "AI 编程演进与工程思维"): [
        {
            **_fill(
                "课件案例中，模糊需求反复返工，累计消耗约 ______ Token 仍没得到可用产出。",
                "155k|155000|15.5万",
                "需求不清时 AI 只能反复试错，Token 成本会迅速上升。",
            ),
            "difficulty": 2,
        },
    ],
    ("第8章 AI Coding", "Prompt 与协作实践"): [
        {
            **_fill(
                "让 AI 动手写代码前，先让它输出可执行的 ______ 并人工确认，能显著减少返工。",
                "计划|Plan|Plan.md",
                "先规划再执行（Plan 模式），比直接生成代码更可控。",
            ),
            "difficulty": 2,
        },
    ],
    ("第9章 AI 协同数据分析基础", "数据读取与检查"): [
        {
            **_mcq(
                "阅读代码，df.shape 的输出是什么？\nimport pandas as pd\ndf = pd.DataFrame({'a': [1, 2]})\nprint(df.shape)",
                ["(2, 1)", "(1, 2)", "2", "1"],
                "A",
                "1 列 2 行，shape 返回 (行数, 列数) = (2, 1)。",
            ),
            "difficulty": 2,
        },
    ],
    ("第9章 AI 协同数据分析基础", "数据预处理"): [
        {
            **_fill(
                "标准化为什么必须在划分训练集和测试集之后做？是为了避免 ______。",
                "数据泄露|信息泄露",
                "如果用全体数据计算均值和标准差，测试集的信息会提前进入训练过程。",
            ),
            "difficulty": 3,
        },
    ],
    ("第9章 AI 协同数据分析基础", "描述分析与建模"): [
        {
            **_fill(
                "在模型预测为生还的乘客中，真正生还的比例叫 ______。",
                "精确率|Precision",
                "Precision 关注“预测为正的里面有多少真的为正”，Recall 关注“真实为正的里面找回了多少”。",
            ),
            "difficulty": 2,
        },
    ],
}
# 标注为“中等偏上”的原题片段：排序时会排到关卡最后
ADVANCED = {
    "4 ** 3 ** 2",
    "转义字符",
    "原始字符串",
    "sorted(numbers) 与 numbers.sort()",
    "切片下标越界",
    "闰年的条件",
    "带 if 的推导式",
    "字典解析",
    "对嵌套字典按“面积”排序",
    "同时有普通位置参数和可变长度参数",
    "脚本作为主程序直接运行",
    "子类想保留父类方法的效果",
    "若子类不需要新增属性",
    "为什么不能在划分训练集/测试集之前",
    "随机森林相比单棵决策树",
    "把目标变量放进特征变量",
    "关于元组与列表的比较",
}


# 头歌题库（原「Python 程序设计」课程）并入九章题库的对应关系：
# 头歌关卡标题 → (目标章标题, 目标关标题)
# 只按知识点并入现有 26 关，不新增关卡；章节顺序仍以课件九章为准。
EDUCODER_LEVEL_MAP = {
    "行与缩进": ("第2章 基础语法与简单数据类型", "变量与赋值"),
    "标识符与保留字": ("第2章 基础语法与简单数据类型", "变量与赋值"),
    "注释": ("第2章 基础语法与简单数据类型", "内置函数与代码规范"),
    "输入输出": ("第2章 基础语法与简单数据类型", "内置函数与代码规范"),
    "字符串的拼接：名字的组成": ("第2章 基础语法与简单数据类型", "字符串与格式化"),
    "字符转换": ("第2章 基础语法与简单数据类型", "字符串与格式化"),
    "字符串查找与替换": ("第2章 基础语法与简单数据类型", "字符串与格式化"),
    "列表元素的增删改": ("第3章 列表与元组", "列表基础"),
    "数值列表：用数字说话": ("第3章 列表与元组", "列表基础"),
    "列表元素的排序": ("第3章 列表与元组", "列表方法与切片"),
    "列表切片": ("第3章 列表与元组", "列表方法与切片"),
}


def _get_or_create(db, model, defaults=None, **filters):
    obj = db.query(model).filter_by(**filters).first()
    if obj is not None:
        return obj, False
    obj = model(**filters, **(defaults or {}))
    db.add(obj)
    db.flush()
    return obj, True


def _merge_educoder(db, course) -> int:
    """把头歌题库按知识点并入九章题库的现有关卡（按题干去重）。

    并入的题都属于基础题，会排在“基础题之后、中等题之前”，
    保证每关整体仍是基础 → 中等的难度梯度。
    """
    target = {}
    for unit in db.query(Unit).filter(Unit.course_id == course.id).all():
        for level in db.query(Level).filter(Level.unit_id == unit.id).all():
            target[(unit.title, level.title)] = level

    grouped = {}
    for src_unit in EDUCODER_UNITS:
        for src_level in src_unit["levels"]:
            key = EDUCODER_LEVEL_MAP.get(src_level["title"])
            if key is None:
                raise RuntimeError(f"头歌关卡「{src_level['title']}」没有配置并入位置")
            if key not in target:
                raise RuntimeError(f"找不到目标关卡：{key[0]} / {key[1]}")
            grouped.setdefault(key, []).extend(src_level["questions"])

    source_questions = {
        (chapter["title"], level["title"]): level["questions"]
        for chapter in CHAPTERS
        for level in chapter["levels"]
    }

    added = 0
    for target_key, questions in grouped.items():
        level = target[target_key]
        existing = {
            row[0]
            for row in db.query(Question.stem).filter(Question.level_id == level.id).all()
        }
        indexes = [
            row[0]
            for row in db.query(Question.order_index).filter(Question.level_id == level.id).all()
        ]
        next_index = max(indexes, default=-1) + 1
        for original in questions:
            haystack = original["stem"] + "\n" + (original.get("code") or "")
            conv_key = next((k for k in CONVERT if k in haystack), None)
            q = CONVERT[conv_key] if conv_key and conv_key not in OUTPUT_KEEP_CHOICE else original
            if original["stem"] in existing or q["stem"] in existing:
                existing.add(original["stem"])
                existing.add(q["stem"])
                continue
            db.add(
                Question(
                    level_id=level.id,
                    question_type=q["question_type"],
                    stem=q["stem"],
                    options=json.dumps(q["options"], ensure_ascii=False),
                    correct_answer=q["correct_answer"],
                    explanation=q.get("explanation"),
                    code=q.get("code"),
                    order_index=next_index,
                )
            )
            existing.add(original["stem"])
            existing.add(q["stem"])
            next_index += 1
            added += 1
        db.flush()

        rank_map = {
            q["stem"]: _rank(q)
            for q in _build_questions(target_key[0], target_key[1], source_questions.get(target_key, []))
        }
        rows = db.query(Question).filter(Question.level_id == level.id).all()
        rows.sort(key=lambda q: (rank_map.get(q.stem, 1), q.order_index, q.id))
        for i, q in enumerate(rows):
            q.order_index = i
        db.flush()
    return added


def _rank(q):
    """难度顺序：1 基础、2 中等、3 中上。"""
    if q.get("difficulty"):
        return q["difficulty"]
    return 2 if any(k in q["stem"] for k in ADVANCED) else 1


def _build_questions(chapter_title, level_title, source):
    """按改编层生成某关的最终题目，并按难度做稳定排序（基础 → 中等 → 中上）。"""
    converted = []
    for q in source:
        haystack = q["stem"] + "\n" + (q.get("code") or "")
        key = next((k for k in CONVERT if k in haystack), None)
        if key and key not in OUTPUT_KEEP_CHOICE:
            converted.append(CONVERT[key])
        else:
            converted.append(q)
    converted.extend(EXTEND.get((chapter_title, level_title), []))
    return sorted(converted, key=_rank)


def _clear_questions(db, course):
    """重建前清空该课程的题目与答题记录，保留关卡与闯关进度。"""
    unit_ids = [row[0] for row in db.query(Unit.id).filter(Unit.course_id == course.id).all()]
    level_ids = (
        [row[0] for row in db.query(Level.id).filter(Level.unit_id.in_(unit_ids)).all()]
        if unit_ids
        else []
    )
    if not level_ids:
        return 0
    question_ids = [row[0] for row in db.query(Question.id).filter(Question.level_id.in_(level_ids)).all()]
    if question_ids:
        db.query(AnswerRecord).filter(AnswerRecord.question_id.in_(question_ids)).delete(
            synchronize_session=False
        )
        db.query(Question).filter(Question.id.in_(question_ids)).delete(synchronize_session=False)
    db.flush()
    return len(question_ids)


def _drop_educoder_course(db) -> dict:
    """删除原「Python 程序设计（头歌）」课程及其关卡、题目与关联进度。

    题目的文字内容已经并入九章题库；这里只清理旧课程本身，
    连同该课程的答题记录、闯关进度和章节拼图记录一并删除。
    """
    course = db.query(Course).filter(Course.title == EDUCODER_COURSE["title"]).first()
    if course is None:
        return {}

    unit_ids = [row[0] for row in db.query(Unit.id).filter(Unit.course_id == course.id).all()]
    if not unit_ids:
        db.delete(course)
        return {"units": 0, "levels": 0, "questions": 0, "answers": 0, "progress": 0}

    level_ids = [row[0] for row in db.query(Level.id).filter(Level.unit_id.in_(unit_ids)).all()]
    question_ids = (
        [row[0] for row in db.query(Question.id).filter(Question.level_id.in_(level_ids)).all()]
        if level_ids
        else []
    )

    answers = 0
    progress = 0
    if question_ids:
        answers = (
            db.query(AnswerRecord)
            .filter(AnswerRecord.question_id.in_(question_ids))
            .delete(synchronize_session=False)
        )
    if level_ids:
        progress = (
            db.query(UserProgress)
            .filter(UserProgress.level_id.in_(level_ids))
            .delete(synchronize_session=False)
        )
    db.query(UserPuzzlePiece).filter(UserPuzzlePiece.unit_id.in_(unit_ids)).delete(
        synchronize_session=False
    )
    db.query(UserPuzzle).filter(UserPuzzle.unit_id.in_(unit_ids)).delete(
        synchronize_session=False
    )

    if level_ids:
        db.query(Question).filter(Question.level_id.in_(level_ids)).delete(
            synchronize_session=False
        )
        db.query(Level).filter(Level.id.in_(level_ids)).delete(synchronize_session=False)
    db.query(Unit).filter(Unit.course_id == course.id).delete(synchronize_session=False)
    db.delete(course)

    return {
        "units": len(unit_ids),
        "levels": len(level_ids),
        "questions": len(question_ids),
        "answers": answers,
        "progress": progress,
    }


def seed(rebuild=False):
    """幂等写入课程题库：重复执行只补缺失内容，不动已有 id 与进度。

    rebuild=True 时会先清空本课程题目（含答题记录），再按改编层与难度顺序重建；
    关卡 id 与闯关进度保持不变。
    """
    ensure_schema()
    db = SessionLocal()
    try:
        course, created_course = _get_or_create(
            db,
            Course,
            {"description": COURSE_DESC, "order_index": 1},
            title=COURSE_TITLE,
        )
        if rebuild:
            removed = _clear_questions(db, course)
            if removed:
                print(f"重建前清空旧题目：{removed} 题（答题记录同步清理）")

        stats = {"unit": 0, "level": 0, "question": 0}
        for ci, chapter in enumerate(CHAPTERS):
            unit, created = _get_or_create(
                db,
                Unit,
                {"description": chapter["description"], "order_index": ci},
                course_id=course.id,
                title=chapter["title"],
            )
            stats["unit"] += int(created)

            for li, level_data in enumerate(chapter["levels"]):
                level, created = _get_or_create(
                    db,
                    Level,
                    {"order_index": li},
                    unit_id=unit.id,
                    title=level_data["title"],
                )
                stats["level"] += int(created)

                existing = {
                    row[0]
                    for row in db.query(Question.stem).filter(Question.level_id == level.id).all()
                }
                indexes = [
                    row[0]
                    for row in db.query(Question.order_index)
                    .filter(Question.level_id == level.id)
                    .all()
                ]
                next_index = max(indexes, default=-1) + 1
                questions = _build_questions(chapter["title"], level_data["title"], level_data["questions"])
                for q in questions:
                    if q["stem"] in existing:
                        continue
                    db.add(
                        Question(
                            level_id=level.id,
                            question_type=q["question_type"],
                            stem=q["stem"],
                            options=json.dumps(q["options"], ensure_ascii=False),
                            correct_answer=q["correct_answer"],
                            explanation=q.get("explanation"),
                            code=q.get("code"),
                            order_index=next_index,
                        )
                    )
                    existing.add(q["stem"])
                    next_index += 1
                    stats["question"] += 1

        # 头歌题库并入九章结构（按题干去重），随后删除原头歌课程
        db.flush()
        merged = _merge_educoder(db, course)
        removed = _drop_educoder_course(db)
        visuals = apply_program_visual_codes(db)

        db.commit()
        total_q = db.query(Question).join(Level).join(Unit).filter(Unit.course_id == course.id).count()
        print(
            f"课程「{COURSE_TITLE}」就绪：{len(CHAPTERS)} 章 / "
            f"{sum(len(c['levels']) for c in CHAPTERS)} 关 / {total_q} 题"
        )
        if merged:
            print(f"并入头歌题库：{merged} 题")
        if removed:
            print(
                "已删除原「{title}」课程：单元 {units}、关卡 {levels}、题目 {questions}，"
                "同步清理答题记录 {answers} 条、闯关进度 {progress} 条".format(
                    title=EDUCODER_COURSE["title"], **removed
                )
            )
        if visuals["updated"]:
            print(
                "可视化代码补齐：{updated} 题（CSV {from_csv} / 旧题库 {from_old} / 只读 {readonly}）".format(
                    **visuals
                )
            )
        if visuals["missing"]:
            print(f"仍缺少可视化代码：{visuals['missing']} 题")
        if any(stats.values()) or merged or removed or visuals["updated"]:
            print(
                f"本次新增：单元 {stats['unit']}、关卡 {stats['level']}、题目 {stats['question']}"
            )
        else:
            print("题库已是最新，无需重复写入")
    finally:
        db.close()


def _validate_rewrites():
    """确保每个改编片段都能唯一匹配到题目，避免改题悄悄失效。"""
    used = {}
    all_questions = [
        q for chapter in CHAPTERS for level in chapter["levels"] for q in level["questions"]
    ]
    all_questions += [q for unit in EDUCODER_UNITS for level in unit["levels"] for q in level["questions"]]
    for q in all_questions:
        haystack = q["stem"] + "\n" + (q.get("code") or "")
        hits = [k for k in CONVERT if k in haystack]
        if len(hits) > 1:
            raise RuntimeError(f"改编片段冲突：{hits} 同时命中「{q['stem'][:30]}」")
        if hits:
            used[hits[0]] = used.get(hits[0], 0) + 1
    duplicated = {k: n for k, n in used.items() if n > 1}
    if duplicated:
        raise RuntimeError(f"改编片段命中多道题：{duplicated}")
    missing = set(CONVERT) - set(used)
    if missing:
        raise RuntimeError(f"这些改编片段没有匹配到题目：{sorted(missing)}")
    for chapter in CHAPTERS:
        for level in chapter["levels"]:
            key = (chapter["title"], level["title"])
            if key in EXTEND and not level["questions"]:
                raise RuntimeError(f"追加题目所在关卡为空：{key}")


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--rebuild", action="store_true", help="清空本课程题目后按新顺序重建")
    args = parser.parse_args()
    _validate_rewrites()
    seed(rebuild=args.rebuild)
