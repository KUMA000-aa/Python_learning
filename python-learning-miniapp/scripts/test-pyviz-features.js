'use strict'

/**
 * PyViz 新能力回归测试。
 *
 * 运行：node scripts/test-pyviz-features.js
 * 覆盖需求清单 CSV 中的 P0 / P1 / P2 类别：
 * 字典、集合、元组、解包、下标/属性赋值、in / not in、条件表达式、
 * 推导式、函数参数、lambda 与高阶函数、import、类与继承。
 * P3（pandas）暂不支持，脚本末尾会单独列出。
 */

const assert = require('assert')
const pyviz = require('../utils/pyviz')

const passed = []
const failed = []

function report (name, ok, detail, code) {
  if (ok) {
    passed.push(name)
    console.log('PASS  ' + name + (detail ? '  ' + detail : ''))
    return
  }
  failed.push(name)
  console.log('FAIL  ' + name + (detail ? '  ' + detail : ''))
  if (code) console.log('      code:\n' + code.split('\n').map((line) => '        ' + line).join('\n'))
}

function jsonSafe (result) {
  try {
    JSON.stringify(result)
    return true
  } catch (error) {
    return false
  }
}

function expectOutput (name, code, expected) {
  let result
  try {
    result = pyviz.run(code)
  } catch (error) {
    report(name, false, 'threw ' + error.message, code)
    return
  }
  const actual = result.output
  const ok = result.ok && actual === expected && jsonSafe(result)
  let detail = result.ok
    ? 'output=' + JSON.stringify(actual)
    : 'error=' + (result.error && result.error.type) + ': ' + (result.error && result.error.friendly)
  if (result.ok && actual !== expected) detail += ' expected=' + JSON.stringify(expected)
  report(name, ok, detail, code)
}

function expectError (name, code, expectedType) {
  let result
  try {
    result = pyviz.run(code)
  } catch (error) {
    report(name, false, 'threw ' + error.message, code)
    return
  }
  const actualType = result.error && result.error.type
  const ok = result.ok === false && actualType === expectedType && jsonSafe(result)
  report(name, ok, 'error=' + actualType + (result.error ? ': ' + result.error.friendly : ''), code)
}

function expectTrue (name, condition, detail) {
  report(name, !!condition, detail)
}

/* ------------------------------------------------------------------ */
/* P0：字典 / 集合 / 元组 / 解包 / 下标赋值 / 成员判断 / 条件表达式         */
/* ------------------------------------------------------------------ */

const outputCases = [
  [
    'dict literal, subscript assignment, augmented subscript',
    "d = {'a': 1}\nd['b'] = 2\nd['a'] += 4\nprint(d['a'], d['b'], len(d), d)\n",
    '5 2 2 {\'a\': 5, \'b\': 2}\n'
  ],
  [
    'dict get / in / not in',
    "info = {'name': '小明'}\nprint(info.get('name'), info.get('age'), info.get('age', 18))\nprint('name' in info, 'age' not in info)\n",
    '小明 None 18\nTrue True\n'
  ],
  [
    'dict keys / values / items views and iteration',
    "d = {'a': 1, 'b': 2}\nprint(list(d.keys()))\nprint(list(d.values()))\nprint(list(d.items()))\nprint(d.keys(), len(d.keys()))\nfor key, value in d.items():\n    print(key, value)\n",
    "['a', 'b']\n[1, 2]\n[('a', 1), ('b', 2)]\ndict_keys(['a', 'b']) 2\na 1\nb 2\n"
  ],
  [
    'CSV 237: sum / 2 prints 85.0',
    "grades = {'张三': [90, 80]}\nprint(sum(grades['张三']) / 2)\n",
    '85.0\n'
  ],
  [
    'set constructor / display / len / membership',
    "s = set([0, 1, 2, 3, 0, 1, 2, 3, 7, 8])\nprint(s)\nprint(len(s))\nprint(2 in s, 9 not in s)\nprint(len(set([1, 2, 2, 3])))\n",
    '{0, 1, 2, 3, 7, 8}\n6\nTrue True\n3\n'
  ],
  [
    'set literal / add / remove / values()',
    "student_dict = {'a': 1, 'b': 2, 'c': 2}\ns = {1, 2}\ns.add(3)\ns.remove(2)\ns.add(1)\nprint(s, len(s))\nprint(set(student_dict.values()))\n",
    '{1, 3} 2\n{1, 2}\n'
  ],
  [
    'tuple literal / singleton / indexing / equality / ordering',
    "a = (3,)\nprint(a, len(a), a[0])\nprint((1, 2) == (1, 2), (1, 2) < (1, 3), (1, 2) * 2, (1,) + (2, 3))\n",
    '(3,) 1 3\nTrue True (1, 2, 1, 2) (1, 2, 3)\n'
  ],
  [
    'tuple unpacking / multiple assignment / swap',
    "x, y, z = 1, 2, 3\nprint(x, y, z, x + z)\na, b = 10, 20\na, b = b, a\nprint(a, b)\n",
    '1 2 3 4\n20 10\n'
  ],
  [
    'star unpacking and for-loop tuple unpacking',
    "first, *middle, last = [1, 2, 3, 4]\nprint(first, middle, last)\npairs = [('A', 1), ('B', 2)]\nfor name, value in pairs:\n    print(name, value)\nfor head, *rest in [[1, 2, 3], [4, 5]]:\n    print(head, rest)\n",
    '1 [2, 3] 4\nA 1\nB 2\n1 [2, 3]\n4 [5]\n'
  ],
  [
    'unpacking a dict items view in a for loop',
    "student_dict = {'张三': '计算机', '李四': '数学'}\nfor name, college in student_dict.items():\n    print(name, college)\n",
    '张三 计算机\n李四 数学\n'
  ],
  [
    'in / not in for strings, lists, tuples, dicts and sets',
    "fruits = ['Apple', 'Banana', 'Cherry']\nprint('Banana' in fruits, 'Orange' in fruits)\nprint('ana' in 'Banana', 'x' not in 'abc')\nprint('a' in ('a', 'b'), 'a' in {'a': 1}, 1 not in {'a': 1}, 1 in {1, 2})\n",
    'True False\nTrue True\nTrue True True True\n'
  ],
  [
    'conditional expression',
    "a = 10\nb = 20\nprint(a if a > b else b, 'yes' if a < b else 'no')\nprint([x if x > 2 else -x for x in range(1, 4)])\n",
    '20 yes\n[-1, -2, 3]\n'
  ],
  [
    'list subscript assignment and augmented assignment',
    "nums = [1, 2, 3]\nnums[1] = 9\nnums[0] += 5\nprint(nums)\n",
    '[6, 9, 3]\n'
  ],
  [
    'dict / set / tuple equality and truthiness',
    "print({} == {}, bool({}), {'a': 1} == {'a': 1}, bool({'a': 1}))\nprint(set() == set(), bool(set()), {1, 2} == {2, 1}, bool({1}))\nprint(() == (), bool(()), (1, 2) == (1, 2), bool((1,)))\n",
    'True False True True\nTrue False True True\nTrue False True True\n'
  ],
  [
    'direct iteration over dict, set and tuple',
    "d = {'a': 1, 'b': 2}\nfor key in d:\n    print(key, d[key])\ns = {3, 1, 2}\nprint([x for x in s])\nt = (4, 5)\nfor x in t:\n    print(x)\n",
    'a 1\nb 2\n[3, 1, 2]\n4\n5\n'
  ]
]

/* ------------------------------------------------------------------ */
/* P1：推导式、函数、lambda、高阶函数、import                               */
/* ------------------------------------------------------------------ */

outputCases.push(
  [
    'list comprehensions with for and if',
    "print([x ** 2 for x in range(1, 5)])\nprint([i for i in range(1, 11) if i % 2 == 0])\n",
    '[1, 4, 9, 16]\n[2, 4, 6, 8, 10]\n'
  ],
  [
    'dict and set comprehensions',
    "month = {'Jan': 1, 'Feb': 2}\nprint({number: name for name, number in month.items()})\nprint({x % 3 for x in range(6)})\n",
    "{1: 'Jan', 2: 'Feb'}\n{0, 1, 2}\n"
  ],
  [
    'nested comprehension, multiple ifs and comprehension scope',
    "x = 99\nprint([x for x in range(3)], x)\nprint([(a, b) for a in range(2) for b in range(2)])\nprint([n for n in range(10) if n % 2 == 0 if n > 4])\n",
    '[0, 1, 2] 99\n[(0, 0), (0, 1), (1, 0), (1, 1)]\n[6, 8]\n'
  ],
  [
    'def with default parameter and recursion',
    "def add(a, b=2):\n    return a + b\ndef fact(n):\n    if n <= 1:\n        return 1\n    return n * fact(n - 1)\nprint(add(3), add(3, 4))\nprint(fact(5))\n",
    '5 7\n120\n'
  ],
  [
    '*args, **kwargs and keyword-only parameter',
    "def total(*nums):\n    return sum(nums)\ndef show(**info):\n    print(info['a'], info['b'])\ndef build(a, *, b=2):\n    return a + b\nprint(total(1, 2, 3))\nshow(a=1, b=2)\nprint(build(1, b=5))\n",
    '6\n1 2\n6\n'
  ],
  [
    'arguments unpacked with * and **',
    "def add(a, b):\n    return a + b\nargs = [1, 2]\nkw = {'a': 3, 'b': 4}\nprint(add(*args), add(**kw))\n",
    '3 7\n'
  ],
  [
    'lambda, map, filter and sorted(key=...)',
    "add = lambda a, b: a + b\nprint(add(1, 2))\nprint(list(map(lambda x: x ** 2, range(1, 6))))\nprint(list(filter(lambda x: x % 2 != 0, range(1, 11))))\nprint(sorted(['bb', 'a', 'ccc'], key=lambda s: len(s)))\nprint(sorted([3, 1, 2], reverse=True))\n",
    "3\n[1, 4, 9, 16, 25]\n[1, 3, 5, 7, 9]\n['a', 'bb', 'ccc']\n[3, 2, 1]\n"
  ],
  [
    'zip, enumerate, dict, set, list and tuple constructors',
    "print(list(zip([1, 2], ['a', 'b'])))\nprint(list(enumerate(['a', 'b'])))\nprint(list(enumerate(['a', 'b'], start=1)))\nprint(dict(zip(['x', 'y'], [7, 8])))\nprint(tuple([1, 2]), list((3, 4)), set())\n",
    "[(1, 'a'), (2, 'b')]\n[(0, 'a'), (1, 'b')]\n[(1, 'a'), (2, 'b')]\n{'x': 7, 'y': 8}\n(1, 2) [3, 4] set()\n"
  ],
  [
    'len, max, min, sum, round, abs, pow, int, float, str, bool, any, all',
    "print(len((1, 2)), len({'a': 1}), len({1, 2}), len(range(5)))\nprint(max([1, 5, 3]), min([1, 5, 3]), sum([1, 2, 3]))\nprint(max(['aa', 'b', 'ccc'], key=len), min('bca'))\nprint(round(2.5), round(3.5), abs(-3.5), pow(2, 3))\nprint(int('12'), int(3.9), int('1f', 16), float('3.5'), float(3), str(12))\nprint(bool([]), bool([1]), any([0, 1]), all([1, 2]))\n",
    '2 1 2 5\n5 1 6\nccc a\n2 4 3.5 8\n12 3 31 3.5 3.0 12\nFalse True True True\n'
  ],
  [
    'float display and arithmetic semantics',
    "print(1 / 2, 10 / 5, 7 // 2, 7 % 3)\nprint(1.0 + 2, 2.5 * 2, 10 / 4)\nprint(3 * 1.0, -7 // 2, -7 % 3)\n",
    '0.5 2.0 3 1\n3.0 5.0 2.5\n3.0 -4 2\n'
  ],
  [
    'from math import / import as / math functions',
    "from math import sqrt\nimport math\nfrom math import sqrt as s\nimport math as m\nprint(sqrt(9), s(16), math.sqrt(25), m.floor(3.7))\nprint(math.pi > 3, math.ceil(3.2), m.gcd(12, 18))\n",
    '3.0 4.0 5.0 3\nTrue 4 6\n'
  ],
  [
    'keyword module and from-import',
    "import keyword\nfrom keyword import kwlist\nprint('if' in keyword.kwlist, keyword.iskeyword('def'), keyword.iskeyword('hello'))\nprint('for' in kwlist, len(kwlist) > 30)\n",
    'True True False\nTrue True\n'
  ],
  [
    'from math import * and import random as r',
    "from math import *\nimport random as r\nprint(sqrt(16), floor(2.9))\nprint(1 <= r.randint(1, 6) <= 6)\nprint(dict(a=1, b=2))\n",
    "4.0 2\nTrue\n{'a': 1, 'b': 2}\n"
  ],
  [
    'input sample and print sep/end, f-string',
    "# 输入示例：18\nage = input()\nprint(int(age) + 2)\na = 3\nb = 4\nprint(f'{a} + {b} = {a + b}', 'x', sep=' | ')\nprint('done', end='!')\n",
    '20\n3 + 4 = 7 | x\ndone!'
  ]
)

/* ------------------------------------------------------------------ */
/* P2：类、实例属性、方法、继承、super、类属性                              */
/* ------------------------------------------------------------------ */

outputCases.push(
  [
    'class, __init__, instance attribute and method',
    "class Car:\n    def __init__(self, brand):\n        self.brand = brand\n    def run(self):\n        print('car', self.brand)\nc = Car('比亚迪')\nc.run()\nprint(c.brand)\n",
    'car 比亚迪\n比亚迪\n'
  ],
  [
    'instance attribute shadows class attribute',
    "class A:\n    price = 100\n    def __init__(self):\n        self.price = 200\na = A()\nprint(a.price, A.price)\nA.price = 300\nb = A()\nprint(a.price, A.price, b.price)\n",
    '200 100\n200 300 200\n'
  ],
  [
    'inheritance, super().__init__ and super().run()',
    "class Car:\n    def __init__(self, brand):\n        self.brand = brand\n    def run(self):\n        print('car', self.brand)\nclass ElectricCar(Car):\n    def __init__(self, brand, battery):\n        super().__init__(brand)\n        self.battery = battery\n    def run(self):\n        super().run()\n        print('battery', self.battery)\ne = ElectricCar('比亚迪', 80)\ne.run()\n",
    'car 比亚迪\nbattery 80\n'
  ],
  [
    'inherited __init__, method calling super and returning value',
    "class Counter:\n    def __init__(self, start=0):\n        self.value = start\n    def add(self, n):\n        self.value += n\n        return self.value\nclass StepCounter(Counter):\n    def add(self, n):\n        super().add(n)\n        return self.value\nc = StepCounter(5)\nprint(c.add(3), c.add(4))\n",
    '8 12\n'
  ],
  [
    'class attribute inheritance, pass body and __name__',
    "class Base:\n    kind = 'base'\nclass Child(Base):\n    pass\nprint(Child.kind, Child.__name__, Base.__name__)\n",
    'base Child Base\n'
  ],
  [
    'method calling another method via self',
    "class Greeter:\n    def __init__(self, name):\n        self.name = name\n    def greet(self):\n        return 'Hello, ' + self.name\n    def twice(self):\n        return self.greet() + '!'\ng = Greeter('小明')\nprint(g.twice())\n",
    'Hello, 小明!\n'
  ],
  [
    'CSV 289 style: attribute augmented assignment inside a method',
    "class Course:\n    def __init__(self, licheng):\n        self.licheng = licheng\n    def add_licheng(self, addn):\n        self.licheng += addn\nc = Course(10)\nc.add_licheng(5)\nprint(c.licheng)\n",
    '15\n'
  ]
)

for (const [name, code, expected] of outputCases) {
  expectOutput(name, code, expected)
}

/* ------------------------------------------------------------------ */
/* 错误类型                                                              */
/* ------------------------------------------------------------------ */

const errorCases = [
  ['unpack mismatch raises ValueError', 'x, y = 1, 2, 3\n', 'ValueError'],
  ['unpacking a scalar raises TypeError', 'x, y = 1\n', 'TypeError'],
  ['unknown variable raises NameError', 'print(unknown_name)\n', 'NameError'],
  ['missing dict key raises KeyError', "d = {'a': 1}\nprint(d['b'])\n", 'KeyError'],
  ['set remove missing raises KeyError', 's = {1}\ns.remove(2)\n', 'KeyError'],
  ['tuple item assignment raises TypeError', 'a = (1, 2)\na[0] = 3\n', 'TypeError'],
  ['string item assignment raises TypeError', "s = 'abc'\ns[1] = 'x'\n", 'TypeError'],
  ['in on non-iterable raises TypeError', 'print(1 in 2)\n', 'TypeError'],
  ['missing required argument raises TypeError', 'def f(a):\n    return a\nprint(f())\n', 'TypeError'],
  ['class without __init__ rejects arguments', 'class A:\n    pass\nA(1)\n', 'TypeError'],
  ['index out of range raises IndexError', 'print([1, 2][5])\n', 'IndexError'],
  ['division by zero raises ZeroDivisionError', 'print(1 / 0)\n', 'ZeroDivisionError'],
  ['missing import name raises ImportError', 'from math import not_a_function\n', 'ImportError']
]

for (const [name, code, expectedType] of errorCases) {
  expectError(name, code, expectedType)
}

/* ------------------------------------------------------------------ */
/* 随机数必须可重复，不能依赖系统随机源                                    */
/* ------------------------------------------------------------------ */

;(function testRandomDeterminism () {
  const code = "import random\nprint(random.randint(1, 6))\nprint(random.randint(1, 6))\nprint(random.choice(['a', 'b', 'c']))\nprint(0 <= random.random() < 1)\n"
  const first = pyviz.run(code)
  const second = pyviz.run(code)
  const lines = first.ok ? first.output.trim().split('\n') : []
  const ok = first.ok && second.ok &&
    first.output === second.output &&
    lines.length === 4 &&
    Number(lines[0]) >= 1 && Number(lines[0]) <= 6 &&
    Number(lines[1]) >= 1 && Number(lines[1]) <= 6 &&
    ['a', 'b', 'c'].indexOf(lines[2]) >= 0 &&
    lines[3] === 'True'
  report('random module is deterministic and stays in range', ok,
    'output=' + JSON.stringify(first.output) + (first.ok ? '' : ' error=' + (first.error && first.error.type)))
})()

/* ------------------------------------------------------------------ */
/* 公共 API 与轨迹结构                                                   */
/* ------------------------------------------------------------------ */

;(function testPublicApi () {
  const labels = pyviz.typeLabel('dict') === '字典' && pyviz.typeLabel('set') === '集合' &&
    pyviz.typeLabel('tuple') === '元组' && pyviz.typeLabel('object') === '对象'
  expectTrue('typeLabel supports new value types', labels, 'dict/set/tuple/object labels')
  const supported = Array.isArray(pyviz.supported) &&
    pyviz.supported.indexOf('元组、字典、集合') >= 0 &&
    pyviz.supported.some((item) => item.indexOf('类') >= 0)
  expectTrue('supported list exposes new features', supported, 'entries=' + (pyviz.supported || []).length)
  expectTrue('version was bumped', pyviz.version === '1.2.0', 'version=' + pyviz.version)
})()

;(function testTraceStructure () {
  const def = pyviz.run('def add(a, b=2):\n    return a + b\nprint(add(3))\n')
  const kinds = def.steps.map((step) => step.kind)
  const addVar = def.finalVariables.find((item) => item.name === 'add')
  const okDef = def.ok && def.output === '5\n' && jsonSafe(def) &&
    kinds.indexOf('def') >= 0 && kinds.indexOf('call') >= 0 &&
    kinds.indexOf('return') >= 0 && kinds.indexOf('print') >= 0 &&
    addVar && addVar.type === 'function' && addVar.value.__pytype === 'function' &&
    !def.finalVariables.some((item) => item.name === 'a' || item.name === 'b')
  expectTrue('function trace: call/return steps and local scope', okDef,
    'kinds=' + JSON.stringify(kinds) + ', final=' + def.finalVariables.map((item) => item.name).join(','), def.ok ? '' : def.error && def.error.friendly)

  const loop = pyviz.run('total = 1\nfor i in range(3):\n    total += i\nprint(total)\n')
  const loopStep = loop.steps.find((step) => step.kind === 'for')
  const okLoop = loop.ok && loop.output === '4\n' && jsonSafe(loop) &&
    loopStep && loopStep.loop && loopStep.loop.type === 'for' && loopStep.loop.target === 'i' &&
    loopStep.loop.path && loopStep.loop.path.length === 1 &&
    loop.loops.length === 1 && loop.loops[0].target === 'i'
  expectTrue('loop trace: target and loop path remain compatible', okLoop,
    'target=' + (loopStep && loopStep.loop && loopStep.loop.target))

  const car = pyviz.run("class Car:\n    def __init__(self, brand):\n        self.brand = brand\n    def run(self):\n        print('car', self.brand)\nc = Car('比亚迪')\nc.run()\n")
  const carKinds = car.steps.map((step) => step.kind)
  const cVar = car.finalVariables.find((item) => item.name === 'c')
  const carVar = car.finalVariables.find((item) => item.name === 'Car')
  const okClass = car.ok && car.output === 'car 比亚迪\n' && jsonSafe(car) &&
    carKinds.indexOf('class') >= 0 && carKinds.indexOf('def') >= 0 && carKinds.indexOf('call') >= 0 &&
    carVar && carVar.type === 'class' && carVar.value.__pytype === 'class' &&
    cVar && cVar.type === 'object' && cVar.value.__pytype === 'instance' &&
    cVar.value.class === 'Car' && cVar.value.attrs.brand === '比亚迪'
  expectTrue('class trace: class/def/call steps and JSON-safe instance snapshots', okClass,
    'kinds=' + JSON.stringify(carKinds) + ', c=' + (cVar ? cVar.display : 'missing'))

  const values = pyviz.run("d = {'a': (1, 2)}\ns = {3, 4}\nprint(d, s)\n")
  const dVar = values.finalVariables.find((item) => item.name === 'd')
  const sVar = values.finalVariables.find((item) => item.name === 's')
  const okValues = values.ok && jsonSafe(values) &&
    dVar && dVar.type === 'dict' && dVar.value.__pytype === 'dict' && dVar.value.entries.length === 1 &&
    sVar && sVar.type === 'set' && sVar.value.__pytype === 'set' && sVar.value.items.length === 2
  expectTrue('complex snapshots stay JSON-safe', okValues,
    'd.type=' + (dVar && dVar.type) + ', s.type=' + (sVar && sVar.type))
})()

/* ------------------------------------------------------------------ */
/* 已知暂不支持的 CSV 项（P3 / 外部模块），只记录，不算失败                */
/* ------------------------------------------------------------------ */

const unsupportedCases = [
  ['CSV 333/334/335/340/344  pandas', "import pandas as pd\nprint(pd.DataFrame({'a': [1, 2]}).shape)\n"],
  ['CSV 303  import car（题目自建模块）', 'import car\nprint(car)\n'],
  ['CSV 273  from pets import describe_pet', 'from pets import describe_pet as dp\nprint(dp)\n']
]

for (const [name, code] of unsupportedCases) {
  const result = pyviz.run(code)
  if (result.ok) {
    console.log('INFO  now supported: ' + name + '  output=' + JSON.stringify(result.output))
  } else {
    console.log('UNSUPPORTED (expected)  ' + name + '  -> ' + (result.error && result.error.type) +
      ': ' + (result.error && result.error.friendly))
  }
}

/* ------------------------------------------------------------------ */

console.log('\nfeature tests: ' + passed.length + ' passed, ' + failed.length + ' failed, ' +
  (passed.length + failed.length) + ' total')
if (failed.length) {
  console.log('failed cases: ' + failed.join(' | '))
  process.exitCode = 1
} else {
  assert.ok(true)
}
