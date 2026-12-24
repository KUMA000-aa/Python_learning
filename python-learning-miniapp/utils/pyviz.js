/**
 * PyViz —— 微信小程序里的离线 Python 子集解释器。
 *
 * 设计目标：
 * - 不依赖任何外部库，不使用 eval / Function，不启动 Python 进程。
 * - run(code) 返回 JSON 安全的执行轨迹，供代码演示页和动画课堂逐步播放。
 * - 面向初学者：错误提示尽量使用中文，并给出可操作的建议。
 *
 * 支持的语法 / 运行能力见文件末尾导出的 supported 列表。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PyViz = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '1.2.0';
  var MAX_STEPS = 600;
  var MAX_LOOP_ITERATIONS = 120;
  var MAX_LIST_ITEMS = 100;
  var MAX_OUTPUT_LENGTH = 8000;
  var MAX_CALL_DEPTH = 80;

  var ASSIGN_OPS = {
    '=': null,
    '+=': '+',
    '-=': '-',
    '*=': '*',
    '/=': '/',
    '//=': '//',
    '%=': '%',
    '**=': '**',
    '|=': '|',
    '&=': '&',
    '^=': '^'
  };

  var COMPARE_OPS = ['==', '!=', '<', '<=', '>', '>=', 'in', 'not in', 'is', 'is not'];

  var TYPE_LABELS = {
    int: '整数',
    float: '小数',
    str: '文本',
    bool: '布尔',
    list: '列表',
    none: '空值',
    tuple: '元组',
    dict: '字典',
    set: '集合',
    object: '对象',
    class: '类',
    function: '函数',
    builtin: '内置函数',
    method: '方法',
    module: '模块',
    dict_view: '字典视图',
    range: '范围'
  };

  var PYTHON_KEYWORDS = [
    'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
    'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally',
    'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
    'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield'
  ];

  var OPERATORS = [
    '//=', '**=', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '&=',
    '|=', '^=', '**', '//', '(', ')', '[', ']', '{', '}', ',', ':', '.', ';',
    '+', '-', '*', '/', '%', '<', '>', '=', '|', '^', '&', '~'
  ];

  /* ------------------------------------------------------------------ */
  /* 通用辅助函数                                                         */
  /* ------------------------------------------------------------------ */

  function hasOwn(object, key) {
    return !!object && Object.prototype.hasOwnProperty.call(object, key);
  }

  function makeError(name, message, friendly, hint, line, col) {
    var error = new Error(message || name || 'Error');
    error.name = name || 'Error';
    error.isPyViz = true;
    error.friendly = friendly || message || '程序出错了。';
    error.hint = hint || '';
    error.line = typeof line === 'number' ? line : 1;
    error.col = typeof col === 'number' ? col : 1;
    return error;
  }

  function isPyVizError(error) {
    return !!(error && error.isPyViz);
  }

  function normalizeError(error) {
    if (!isPyVizError(error)) {
      return {
        type: (error && error.name) || 'Error',
        line: 1,
        col: 1,
        friendly: '程序运行时遇到了问题，请检查这一行的写法。',
        hint: '',
        raw: (error && error.message) || String(error)
      };
    }
    return {
      type: error.name || 'Error',
      line: error.line || 1,
      col: error.col || 1,
      friendly: error.friendly || error.message || '程序出错了。',
      hint: error.hint || '',
      raw: error.message || ''
    };
  }

  function throwType(line, message, friendly, hint) {
    throw makeError('TypeError', message, friendly || message, hint || '', line);
  }

  function isIntegerNumber(value) {
    return typeof value === 'number' && isFinite(value) && Math.floor(value) === value;
  }

  function isPyFloat(value) {
    return value instanceof PyFloat;
  }

  function isNumValue(value) {
    return typeof value === 'number' || value instanceof PyFloat;
  }

  function isNumericLike(value) {
    return typeof value === 'number' || typeof value === 'boolean' || value instanceof PyFloat;
  }

  function numericValue(value) {
    if (value instanceof PyFloat) return value.value;
    return value;
  }

  function numericLikeValue(value) {
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (value instanceof PyFloat) return value.value;
    return value;
  }

  function valueType(value) {
    if (value === null || typeof value === 'undefined') return 'none';
    if (typeof value === 'boolean') return 'bool';
    if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
    if (value instanceof PyFloat) return 'float';
    if (typeof value === 'string') return 'str';
    if (Array.isArray(value)) return 'list';
    if (value instanceof PyTuple) return 'tuple';
    if (value instanceof PyDict) return 'dict';
    if (value instanceof PySet) return 'set';
    if (value instanceof PyDictView) return 'dict_view';
    if (value instanceof RangeValue) return 'range';
    if (value instanceof PyFunction) return 'function';
    if (value instanceof PyBuiltin) return 'builtin';
    if (value instanceof PyBoundMethod) return 'method';
    if (value instanceof PyClass) return 'class';
    if (value instanceof PyInstance) return 'object';
    if (value instanceof PyModule) return 'module';
    if (value instanceof PySuper) return 'object';
    return 'object';
  }

  function typeLabel(type) {
    return TYPE_LABELS[type] || type || '未知';
  }

  function formatFloatNumber(number) {
    if (Number.isNaN(number)) return 'nan';
    if (number === Infinity) return 'inf';
    if (number === -Infinity) return '-inf';
    if (Object.is(number, -0)) return '-0.0';
    var text = String(number);
    if (text.indexOf('e') >= 0 || text.indexOf('E') >= 0) {
      var parts = text.toLowerCase().split('e');
      var exponent = parts[1];
      var sign = exponent.charAt(0) === '-' ? '-' : '+';
      var digits = exponent.replace(/^[+-]/, '');
      while (digits.length < 2) digits = '0' + digits;
      return parts[0] + 'e' + sign + digits;
    }
    if (text.indexOf('.') < 0) return text + '.0';
    return text;
  }

  function quoteString(value) {
    return "'" + String(value)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\t/g, '\\t') + "'";
  }

  function displayValue(value) {
    return displayValueInner(value, []);
  }

  function displayValueInner(value, seen) {
    if (value === null || typeof value === 'undefined') return 'None';
    if (typeof value === 'boolean') return value ? 'True' : 'False';
    if (typeof value === 'number') return String(value);
    if (value instanceof PyFloat) return formatFloatNumber(value.value);
    if (typeof value === 'string') return quoteString(value);
    if (Array.isArray(value)) {
      if (seen.indexOf(value) >= 0) return '[...]';
      seen.push(value);
      var listText = '[' + value.map(function (item) {
        return displayValueInner(item, seen);
      }).join(', ') + ']';
      seen.pop();
      return listText;
    }
    if (value instanceof PyTuple) {
      if (seen.indexOf(value) >= 0) return '(...)';
      seen.push(value);
      var tupleItems = value.items.map(function (item) {
        return displayValueInner(item, seen);
      });
      seen.pop();
      if (tupleItems.length === 1) return '(' + tupleItems[0] + ',)';
      return '(' + tupleItems.join(', ') + ')';
    }
    if (value instanceof PyDict) {
      if (seen.indexOf(value) >= 0) return '{...}';
      seen.push(value);
      var dictText = '{' + value.entries.map(function (entry) {
        return displayValueInner(entry.key, seen) + ': ' + displayValueInner(entry.value, seen);
      }).join(', ') + '}';
      seen.pop();
      return dictText;
    }
    if (value instanceof PySet) {
      if (seen.indexOf(value) >= 0) return '{...}';
      if (!value.items.length) return 'set()';
      seen.push(value);
      var setText = '{' + value.items.map(function (item) {
        return displayValueInner(item, seen);
      }).join(', ') + '}';
      seen.pop();
      return setText;
    }
    if (value instanceof PyDictView) {
      if (seen.indexOf(value) >= 0) return 'dict_view(...)';
      seen.push(value);
      var prefix = value.kind === 'keys' ? 'dict_keys' : value.kind === 'values' ? 'dict_values' : 'dict_items';
      var viewItems = value.items().map(function (item) {
        return displayValueInner(item, seen);
      });
      seen.pop();
      return prefix + '([' + viewItems.join(', ') + '])';
    }
    if (value instanceof RangeValue) {
      if (value.step === 1) return 'range(' + value.start + ', ' + value.stop + ')';
      return 'range(' + value.start + ', ' + value.stop + ', ' + value.step + ')';
    }
    if (value instanceof PyFunction) {
      return '<function ' + (value.name || '<lambda>') + '>';
    }
    if (value instanceof PyBuiltin) {
      return '<built-in function ' + value.name + '>';
    }
    if (value instanceof PyBoundMethod) {
      var ownerName = value.owner && value.owner.name ? value.owner.name + '.' : '';
      return '<bound method ' + ownerName + value.func.name + '>';
    }
    if (value instanceof PyClass) return "<class '__main__." + value.name + "'>";
    if (value instanceof PyInstance) return '<__main__.' + value.cls.name + ' object>';
    if (value instanceof PyModule) return "<module '" + value.name + "'>";
    if (value instanceof PySuper) return '<super object>';
    return String(value);
  }

  function printString(value) {
    if (typeof value === 'string') return value;
    return displayValue(value);
  }

  function isFalsy(value) {
    if (value === null || typeof value === 'undefined') return true;
    if (typeof value === 'boolean') return !value;
    if (typeof value === 'number') return value === 0;
    if (value instanceof PyFloat) return value.value === 0;
    if (typeof value === 'string') return value.length === 0;
    if (Array.isArray(value)) return value.length === 0;
    if (value instanceof PyTuple) return value.items.length === 0;
    if (value instanceof PyDict) return value.entries.length === 0;
    if (value instanceof PySet) return value.items.length === 0;
    if (value instanceof PyDictView) return value.length() === 0;
    if (value instanceof RangeValue) return value.length() === 0;
    return false;
  }

  function valuesEqual(left, right) {
    return valuesEqualInner(left, right, 0);
  }

  function valuesEqualInner(left, right, depth) {
    if (left === right) return true;
    if (depth > 120) return false;
    if (isNumericLike(left) && isNumericLike(right)) {
      return numericLikeValue(left) === numericLikeValue(right);
    }
    if (Array.isArray(left) && Array.isArray(right)) {
      if (left.length !== right.length) return false;
      for (var i = 0; i < left.length; i++) {
        if (!valuesEqualInner(left[i], right[i], depth + 1)) return false;
      }
      return true;
    }
    if (left instanceof PyTuple && right instanceof PyTuple) {
      if (left.items.length !== right.items.length) return false;
      for (var j = 0; j < left.items.length; j++) {
        if (!valuesEqualInner(left.items[j], right.items[j], depth + 1)) return false;
      }
      return true;
    }
    if (left instanceof PyDict && right instanceof PyDict) {
      if (left.entries.length !== right.entries.length) return false;
      for (var k = 0; k < left.entries.length; k++) {
        var entry = left.entries[k];
        var index = right.findIndex(entry.key);
        if (index < 0) return false;
        if (!valuesEqualInner(entry.value, right.entries[index].value, depth + 1)) return false;
      }
      return true;
    }
    if (left instanceof PySet && right instanceof PySet) {
      if (left.items.length !== right.items.length) return false;
      for (var s = 0; s < left.items.length; s++) {
        if (!right.has(left.items[s])) return false;
      }
      return true;
    }
    if (left instanceof RangeValue && right instanceof RangeValue) {
      return left.start === right.start && left.stop === right.stop && left.step === right.step;
    }
    return false;
  }

  function isIdentity(left, right) {
    return left === right;
  }

  function isHashable(value) {
    if (value === null || typeof value === 'undefined') return true;
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return true;
    if (value instanceof PyFloat) return true;
    if (value instanceof PyTuple) {
      for (var i = 0; i < value.items.length; i++) {
        if (!isHashable(value.items[i])) return false;
      }
      return true;
    }
    if (value instanceof RangeValue) return true;
    if (value instanceof PyDictView) return false;
    if (Array.isArray(value) || value instanceof PyDict || value instanceof PySet) return false;
    return true;
  }

  function containsValue(container, needle, line) {
    if (typeof container === 'string') {
      if (typeof needle !== 'string') {
        throwType(line, 'in <string> requires string as left operand',
          '字符串的 in 判断需要一个字符串，例如 "a" in "apple"。');
      }
      return container.indexOf(needle) >= 0;
    }
    if (Array.isArray(container) || container instanceof PyTuple) {
      var items = Array.isArray(container) ? container : container.items;
      for (var i = 0; i < items.length; i++) {
        if (valuesEqual(items[i], needle)) return true;
      }
      return false;
    }
    if (container instanceof PySet) return container.has(needle);
    if (container instanceof PyDict) return container.hasKey(needle);
    if (container instanceof PyDictView) {
      if (container.kind === 'keys') return container.dict.hasKey(needle);
      if (container.kind === 'values') {
        return container.dict.entries.some(function (entry) { return valuesEqual(entry.value, needle); });
      }
      return container.dict.entries.some(function (entry) {
        return valuesEqual(new PyTuple([entry.key, entry.value]), needle);
      });
    }
    if (container instanceof RangeValue) {
      if (needle instanceof PyFloat || typeof needle === 'boolean' || typeof needle !== 'number' || !isIntegerNumber(needle)) return false;
      return needle >= Math.min(container.start, container.stop) && needle < Math.max(container.start, container.stop) &&
        (container.step > 0 ? (needle - container.start) % container.step === 0 : (container.start - needle) % (-container.step) === 0);
    }
    throwType(line, 'argument of type is not iterable',
      'in / not in 的右边需要是字符串、列表、元组、字典、集合或 range。');
  }

  function cloneValue(value) {
    return cloneValueInner(value, []);
  }

  function cloneValueInner(value, seen) {
    if (value === null || typeof value === 'undefined') return null;
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return value;
    if (value instanceof PyFloat) return value.value;
    if (value instanceof PyTuple) {
      if (seen.indexOf(value) >= 0) return null;
      seen.push(value);
      var tuple = { __pytype: 'tuple', items: value.items.map(function (item) { return cloneValueInner(item, seen); }) };
      seen.pop();
      return tuple;
    }
    if (Array.isArray(value)) {
      if (seen.indexOf(value) >= 0) return null;
      seen.push(value);
      var array = value.map(function (item) { return cloneValueInner(item, seen); });
      seen.pop();
      return array;
    }
    if (value instanceof PyDict) {
      if (seen.indexOf(value) >= 0) return null;
      seen.push(value);
      var dict = {
        __pytype: 'dict',
        entries: value.entries.map(function (entry) {
          return [cloneValueInner(entry.key, seen), cloneValueInner(entry.value, seen)];
        })
      };
      seen.pop();
      return dict;
    }
    if (value instanceof PySet) {
      if (seen.indexOf(value) >= 0) return null;
      seen.push(value);
      var set = { __pytype: 'set', items: value.items.map(function (item) { return cloneValueInner(item, seen); }) };
      seen.pop();
      return set;
    }
    if (value instanceof PyDictView) return { __pytype: 'dict_view', kind: value.kind };
    if (value instanceof RangeValue) return { __pytype: 'range', start: value.start, stop: value.stop, step: value.step };
    if (value instanceof PyFunction) return { __pytype: 'function', name: value.name || '<lambda>' };
    if (value instanceof PyBuiltin) return { __pytype: 'builtin', name: value.name };
    if (value instanceof PyBoundMethod) return { __pytype: 'method', name: value.func.name };
    if (value instanceof PyClass) return { __pytype: 'class', name: value.name };
    if (value instanceof PyModule) return { __pytype: 'module', name: value.name };
    if (value instanceof PySuper) return { __pytype: 'super', class: value.cls ? value.cls.name : null };
    if (value instanceof PyInstance) {
      if (seen.indexOf(value) >= 0) return null;
      seen.push(value);
      var attrs = {};
      value.attrs.forEach(function (item, key) {
        attrs[key] = cloneValueInner(item, seen);
      });
      seen.pop();
      return { __pytype: 'instance', class: value.cls.name, attrs: attrs };
    }
    return null;
  }

  function cleanSourceLine(line) {
    return String(line == null ? '' : line).replace(/#.*$/, '').trim();
  }

  function collectSampleInputs(source) {
    var inputs = [];
    var lines = String(source == null ? '' : source).split('\n');
    for (var i = 0; i < lines.length; i++) {
      var match = /^\s*#\s*(?:输入示例|输入|input)\s*[:：]\s*(.*?)\s*$/i.exec(lines[i]);
      if (match) inputs.push(match[1]);
    }
    return inputs;
  }

  /* ------------------------------------------------------------------ */
  /* 值对象                                                               */
  /* ------------------------------------------------------------------ */

  function PyFloat(value) {
    this.value = value;
  }

  function PyTuple(items) {
    this.items = items || [];
  }

  function PyDict(entries) {
    this.entries = entries || [];
  }

  PyDict.prototype.findIndex = function (key) {
    for (var i = 0; i < this.entries.length; i++) {
      if (valuesEqual(this.entries[i].key, key)) return i;
    }
    return -1;
  };

  PyDict.prototype.hasKey = function (key) {
    return this.findIndex(key) >= 0;
  };

  PyDict.prototype.get = function (key, defaultValue) {
    var index = this.findIndex(key);
    if (index < 0) return defaultValue;
    return this.entries[index].value;
  };

  PyDict.prototype.set = function (key, value) {
    var index = this.findIndex(key);
    if (index >= 0) {
      this.entries[index].value = value;
    } else {
      this.entries.push({ key: key, value: value });
    }
  };

  PyDict.prototype.remove = function (key) {
    var index = this.findIndex(key);
    if (index < 0) return false;
    this.entries.splice(index, 1);
    return true;
  };

  function PySet(items) {
    this.items = items || [];
  }

  PySet.prototype.findIndex = function (item) {
    for (var i = 0; i < this.items.length; i++) {
      if (valuesEqual(this.items[i], item)) return i;
    }
    return -1;
  };

  PySet.prototype.has = function (item) {
    return this.findIndex(item) >= 0;
  };

  PySet.prototype.add = function (item) {
    if (!this.has(item)) this.items.push(item);
  };

  PySet.prototype.remove = function (item) {
    var index = this.findIndex(item);
    if (index < 0) return false;
    this.items.splice(index, 1);
    return true;
  };

  function PyDictView(kind, dict) {
    this.kind = kind;
    this.dict = dict;
  }

  PyDictView.prototype.items = function () {
    if (this.kind === 'keys') {
      return this.dict.entries.map(function (entry) { return entry.key; });
    }
    if (this.kind === 'values') {
      return this.dict.entries.map(function (entry) { return entry.value; });
    }
    return this.dict.entries.map(function (entry) { return new PyTuple([entry.key, entry.value]); });
  };

  PyDictView.prototype.length = function () {
    return this.dict.entries.length;
  };

  function RangeValue(start, stop, step) {
    this.start = start;
    this.stop = stop;
    this.step = step;
  }

  RangeValue.prototype.length = function () {
    if (this.step > 0) {
      if (this.start >= this.stop) return 0;
      return Math.ceil((this.stop - this.start) / this.step);
    }
    if (this.start <= this.stop) return 0;
    return Math.ceil((this.stop - this.start) / this.step);
  };

  RangeValue.prototype.toArray = function () {
    var result = [];
    var value = this.start;
    if (this.step > 0) {
      while (value < this.stop) {
        result.push(value);
        value += this.step;
      }
    } else {
      while (value > this.stop) {
        result.push(value);
        value += this.step;
      }
    }
    return result;
  };

  function PyFunction(name, params, body, closure, isLambda, expression, line) {
    this.name = name;
    this.params = params || [];
    this.body = body || null;
    this.closure = closure || null;
    this.isLambda = !!isLambda;
    this.expression = expression || null;
    this.line = line || 0;
    this.owner = null;
  }

  function PyBuiltin(name, fn) {
    this.name = name;
    this.fn = fn;
  }

  function PyModule(name, attrs) {
    this.name = name;
    this.attrs = attrs || new Map();
  }

  function PyClass(name, bases, attrs) {
    this.name = name;
    this.bases = bases || [];
    this.attrs = attrs || new Map();
  }

  function PyInstance(cls) {
    this.cls = cls;
    this.attrs = new Map();
  }

  function PyBoundMethod(func, self, owner) {
    this.func = func;
    this.self = self;
    this.owner = owner || null;
  }

  function PySuper(self, cls) {
    this.self = self;
    this.cls = cls;
  }

  function ControlSignal(type, line, value) {
    this.type = type;
    this.line = line;
    this.value = typeof value === 'undefined' ? null : value;
  }

  /* ------------------------------------------------------------------ */
  /* 词法分析                                                             */
  /* ------------------------------------------------------------------ */

  function Lexer(source) {
    this.source = String(source == null ? '' : source).replace(/\r\n?/g, '\n');
    this.lines = this.source.split('\n');
    this.tokens = [];
    this.indents = [0];
    this.parenDepth = 0;
  }

  Lexer.prototype.tokenize = function () {
    for (var lineIndex = 0; lineIndex < this.lines.length; lineIndex++) {
      var line = this.lines[lineIndex];
      var trimmed = line.replace(/^[ \t]+/, '').replace(/[ \t]+$/, '');
      if (!trimmed || trimmed.charAt(0) === '#') {
        if (this.parenDepth === 0) {
          // 空行和整行注释不产生缩进变化。
        }
        continue;
      }

      var indent = this.measureIndent(line);
      if (this.parenDepth === 0) {
        this.applyIndent(indent, lineIndex + 1);
      }

      this.scanLine(line, lineIndex + 1);

      if (this.parenDepth === 0) {
        this.tokens.push({ type: 'NEWLINE', value: '\n', line: lineIndex + 1, col: line.length + 1 });
      }
    }

    if (this.parenDepth !== 0) {
      throw makeError('SyntaxError', 'unexpected end of input while parsing brackets',
        '括号还没有配对完成，请检查 [ ]、( ) 或 { }。', '', this.lines.length);
    }

    while (this.indents.length > 1) {
      this.indents.pop();
      this.tokens.push({ type: 'DEDENT', value: '', line: this.lines.length, col: 1 });
    }
    this.tokens.push({ type: 'EOF', value: '', line: this.lines.length, col: 1 });
    return this.tokens;
  };

  Lexer.prototype.measureIndent = function (line) {
    var total = 0;
    for (var i = 0; i < line.length; i++) {
      if (line.charAt(i) === ' ') total += 1;
      else if (line.charAt(i) === '\t') total += 4;
      else break;
    }
    return total;
  };

  Lexer.prototype.applyIndent = function (indent, lineNumber) {
    var top = this.indents[this.indents.length - 1];
    if (indent === top) return;
    if (indent > top) {
      this.indents.push(indent);
      this.tokens.push({ type: 'INDENT', value: '', line: lineNumber, col: 1 });
      return;
    }
    while (this.indents.length > 1 && this.indents[this.indents.length - 1] > indent) {
      this.indents.pop();
      this.tokens.push({ type: 'DEDENT', value: '', line: lineNumber, col: 1 });
    }
    if (this.indents[this.indents.length - 1] !== indent) {
      throw makeError('IndentationError', 'unindent does not match any outer indentation level',
        '缩进没有对齐，请检查这一行前面的空格。', '', lineNumber);
    }
  };

  Lexer.prototype.error = function (message, friendly, line, col) {
    throw makeError('SyntaxError', message, friendly || message, '', line, col);
  };

  Lexer.prototype.scanLine = function (line, lineNumber) {
    var i = 0;
    while (i < line.length) {
      var ch = line.charAt(i);
      if (ch === ' ' || ch === '\t' || ch === '\r') {
        i += 1;
        continue;
      }
      if (ch === '#') break;

      if ((ch === 'f' || ch === 'F') && (line.charAt(i + 1) === "'" || line.charAt(i + 1) === '"')) {
        i = this.scanFString(line, i, lineNumber);
        continue;
      }
      if (ch === "'" || ch === '"') {
        i = this.scanString(line, i, lineNumber);
        continue;
      }
      if (ch >= '0' && ch <= '9' || (ch === '.' && line.charAt(i + 1) >= '0' && line.charAt(i + 1) <= '9')) {
        i = this.scanNumber(line, i, lineNumber);
        continue;
      }
      if (this.isNameStart(ch)) {
        i = this.scanName(line, i, lineNumber);
        continue;
      }

      var operator = null;
      for (var k = 0; k < OPERATORS.length; k++) {
        if (line.substr(i, OPERATORS[k].length) === OPERATORS[k]) {
          operator = OPERATORS[k];
          break;
        }
      }
      if (!operator) {
        this.error('unexpected character ' + ch, '这一行出现了不认识的符号：' + ch + '。', lineNumber, i + 1);
      }
      this.tokens.push({ type: 'OP', value: operator, line: lineNumber, col: i + 1 });
      if (operator === '(' || operator === '[' || operator === '{') this.parenDepth += 1;
      if (operator === ')' || operator === ']' || operator === '}') this.parenDepth -= 1;
      i += operator.length;
    }
  };

  Lexer.prototype.isNameStart = function (ch) {
    if (!ch) return false;
    var code = ch.charCodeAt(0);
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' ||
      (code >= 0x4e00 && code <= 0x9fff);
  };

  Lexer.prototype.isNamePart = function (ch) {
    if (!ch) return false;
    var code = ch.charCodeAt(0);
    return this.isNameStart(ch) || (ch >= '0' && ch <= '9') || (code >= 0x4e00 && code <= 0x9fff);
  };

  Lexer.prototype.scanName = function (line, start, lineNumber) {
    var i = start;
    while (i < line.length && this.isNamePart(line.charAt(i))) i += 1;
    this.tokens.push({ type: 'NAME', value: line.slice(start, i), line: lineNumber, col: start + 1 });
    return i;
  };

  Lexer.prototype.scanNumber = function (line, start, lineNumber) {
    var rest = line.slice(start);
    var match = /^(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?/.exec(rest);
    if (!match) this.error('invalid number', '数字的写法不对。', lineNumber, start + 1);
    var text = match[0];
    var isFloat = text.indexOf('.') >= 0 || text.indexOf('e') >= 0 || text.indexOf('E') >= 0;
    this.tokens.push({
      type: 'NUMBER',
      value: text,
      isFloat: isFloat,
      line: lineNumber,
      col: start + 1
    });
    return start + text.length;
  };

  Lexer.prototype.scanString = function (line, start, lineNumber) {
    var quote = line.charAt(start);
    var i = start + 1;
    var value = '';
    while (i < line.length) {
      var ch = line.charAt(i);
      if (ch === '\\') {
        var next = line.charAt(i + 1);
        if (next === 'n') value += '\n';
        else if (next === 't') value += '\t';
        else if (next === 'r') value += '\r';
        else if (next === '\\') value += '\\';
        else if (next === "'") value += "'";
        else if (next === '"') value += '"';
        else if (next === '0') value += '\0';
        else value += next;
        i += 2;
        continue;
      }
      if (ch === quote) {
        this.tokens.push({ type: 'STRING', value: value, line: lineNumber, col: start + 1 });
        return i + 1;
      }
      value += ch;
      i += 1;
    }
    this.error('unterminated string literal', '字符串缺少结尾的引号。', lineNumber, start + 1);
  };

  Lexer.prototype.scanFString = function (line, start, lineNumber) {
    var quote = line.charAt(start + 1);
    var i = start + 2;
    var parts = [];
    var text = '';
    while (i < line.length) {
      var ch = line.charAt(i);
      if (ch === '\\') {
        var next = line.charAt(i + 1);
        if (next === 'n') text += '\n';
        else if (next === 't') text += '\t';
        else if (next === 'r') text += '\r';
        else if (next === '\\') text += '\\';
        else if (next === "'") text += "'";
        else if (next === '"') text += '"';
        else text += next;
        i += 2;
        continue;
      }
      if (ch === quote) {
        if (text) parts.push({ type: 'text', value: text });
        this.tokens.push({ type: 'FSTRING', value: parts, line: lineNumber, col: start + 1 });
        return i + 1;
      }
      if (ch === '{' && line.charAt(i + 1) === '{') {
        text += '{';
        i += 2;
        continue;
      }
      if (ch === '}' && line.charAt(i + 1) === '}') {
        text += '}';
        i += 2;
        continue;
      }
      if (ch === '{') {
        if (text) {
          parts.push({ type: 'text', value: text });
          text = '';
        }
        var expressionStart = i + 1;
        var depth = 0;
        var innerQuote = null;
        var j = expressionStart;
        var closed = false;
        while (j < line.length) {
          var inner = line.charAt(j);
          if (innerQuote) {
            if (inner === '\\') {
              j += 2;
              continue;
            }
            if (inner === innerQuote) innerQuote = null;
            j += 1;
            continue;
          }
          if (inner === "'" || inner === '"') {
            innerQuote = inner;
            j += 1;
            continue;
          }
          if (inner === '{') depth += 1;
          else if (inner === '}') {
            if (depth === 0) {
              parts.push({ type: 'expr', source: line.slice(expressionStart, j) });
              i = j + 1;
              closed = true;
              break;
            }
            depth -= 1;
          }
          j += 1;
        }
        if (!closed) {
          this.error('unterminated f-string expression', 'f-string 里的 { } 没有配对。', lineNumber, expressionStart);
        }
        continue;
      }
      text += ch;
      i += 1;
    }
    this.error('unterminated f-string literal', 'f-string 缺少结尾的引号。', lineNumber, start + 1);
  };

  /* ------------------------------------------------------------------ */
  /* 语法分析                                                             */
  /* ------------------------------------------------------------------ */

  function Parser(tokens, source) {
    this.tokens = tokens;
    this.pos = 0;
    this.source = String(source == null ? '' : source);
    this.lines = this.source.split('\n');
  }

  Parser.prototype.current = function () {
    return this.tokens[this.pos] || {
      type: 'EOF',
      value: '',
      line: this.lines.length || 1,
      col: 1
    };
  };

  Parser.prototype.peek = function (offset) {
    var index = this.pos + (offset || 0);
    return this.tokens[index] || {
      type: 'EOF',
      value: '',
      line: this.lines.length || 1,
      col: 1
    };
  };

  Parser.prototype.isAtEnd = function () {
    return this.current().type === 'EOF';
  };

  Parser.prototype.check = function (type, value) {
    var token = this.current();
    if (token.type !== type) return false;
    if (typeof value === 'undefined') return true;
    return token.value === value;
  };

  Parser.prototype.checkName = function (value) {
    return this.check('NAME', value);
  };

  Parser.prototype.match = function (type, value) {
    if (this.check(type, value)) return this.advance();
    return null;
  };

  Parser.prototype.advance = function () {
    var token = this.current();
    if (!this.isAtEnd()) this.pos += 1;
    return token;
  };

  Parser.prototype.error = function (message, token, friendly, hint) {
    token = token || this.current();
    throw makeError('SyntaxError', message, friendly || message, hint || '', token.line, token.col);
  };

  Parser.prototype.expectOp = function (value) {
    if (this.check('OP', value)) return this.advance();
    var token = this.current();
    this.error('expected ' + value, token, '这里需要一个 ' + value + '。');
  };

  Parser.prototype.expectName = function (value) {
    if (this.current().type !== 'NAME' || (typeof value !== 'undefined' && this.current().value !== value)) {
      var token = this.current();
      this.error('expected name' + (typeof value !== 'undefined' ? ' ' + value : ''), token,
        '这里需要' + (typeof value !== 'undefined' ? ' ' + value : '一个变量名') + '。');
    }
    return this.advance();
  };

  Parser.prototype.expectColon = function () {
    if (this.check('OP', ':')) return this.advance();
    this.error('expected :', this.current(), '这里需要冒号 :。');
  };

  Parser.prototype.endOfStatement = function () {
    if (this.check('NEWLINE')) {
      this.advance();
      return;
    }
    if (this.check('EOF') || this.check('DEDENT')) return;
    this.error('expected newline after statement', this.current(), '这一行结束的地方多写了内容，或缺少换行。');
  };

  Parser.prototype.lineText = function (line) {
    return this.lines[line - 1] || '';
  };

  Parser.prototype.parse = function () {
    var body = [];
    while (!this.isAtEnd()) {
      if (this.check('NEWLINE')) {
        this.advance();
        continue;
      }
      if (this.check('INDENT')) {
        this.error('unexpected indent', this.current(), '这一行前面多缩进了。');
      }
      if (this.check('DEDENT')) {
        this.error('unexpected dedent', this.current(), '缩进对不上了，请检查代码块。');
      }
      body.push(this.statement());
    }
    return { type: 'Program', body: body, line: 1 };
  };

  Parser.prototype.suite = function (ownerLine, ownerLabel) {
    if (!this.check('NEWLINE')) {
      this.error('expected newline after colon', this.current(),
        '冒号后面需要换行，然后写缩进的代码块。');
    }
    this.advance();
    if (!this.check('INDENT')) {
      this.error('expected an indented block', this.current(),
        (ownerLabel || '代码块') + ' 后面需要一个缩进的代码块。');
    }
    this.advance();
    var body = [];
    while (!this.check('DEDENT') && !this.isAtEnd()) {
      if (this.check('NEWLINE')) {
        this.advance();
        continue;
      }
      body.push(this.statement());
    }
    if (this.check('DEDENT')) this.advance();
    if (!body.length) {
      this.error('empty block', this.current(),
        (ownerLabel || '代码块') + ' 里面至少要写一行代码。');
    }
    return body;
  };

  Parser.prototype.statement = function () {
    var token = this.current();
    if (token.type === 'NAME') {
      switch (token.value) {
        case 'if': return this.ifStatement();
        case 'for': return this.forStatement();
        case 'while': return this.whileStatement();
        case 'def': return this.defStatement();
        case 'class': return this.classStatement();
        case 'return': return this.returnStatement();
        case 'import': return this.importStatement();
        case 'from': return this.fromImportStatement();
        case 'break':
        case 'continue':
        case 'pass':
          return this.simpleControlStatement();
        case 'elif':
        case 'else':
          this.error('unexpected ' + token.value, token,
            token.value + ' 前面需要一个对应的 if。');
          break;
        case 'try':
        case 'except':
        case 'finally':
        case 'with':
        case 'raise':
        case 'assert':
        case 'del':
        case 'global':
        case 'nonlocal':
        case 'async':
        case 'await':
        case 'yield':
        case 'match':
        case 'case':
          this.error('unsupported statement ' + token.value, token,
            '这个演示版还没有支持 ' + token.value + ' 语句。');
          break;
      }
    }
    return this.simpleStatement();
  };

  Parser.prototype.ifStatement = function () {
    var token = this.expectName('if');
    return this.parseIf(token, token.line);
  };

  Parser.prototype.parseIf = function (token, ownerLine) {
    var test = this.expression();
    this.expectColon();
    var body = this.suite(ownerLine, token.value || 'if');
    var orelse = null;
    if (this.checkName('elif')) {
      var next = this.advance();
      orelse = [this.parseIf(next, ownerLine)];
    } else if (this.checkName('else')) {
      var elseToken = this.advance();
      this.expectColon();
      orelse = this.suite(elseToken.line, 'else');
    }
    return {
      type: 'If',
      test: test,
      body: body,
      orelse: orelse,
      line: token.line
    };
  };

  Parser.prototype.whileStatement = function () {
    var token = this.expectName('while');
    var test = this.expression();
    this.expectColon();
    var body = this.suite(token.line, 'while');
    return { type: 'While', test: test, body: body, line: token.line };
  };

  Parser.prototype.forStatement = function () {
    var token = this.expectName('for');
    var target = this.parseTargetList();
    this.expectName('in');
    var iterable = this.expressionOrTuple();
    this.expectColon();
    var body = this.suite(token.line, 'for');
    return {
      type: 'For',
      target: target,
      iterable: iterable,
      body: body,
      line: token.line
    };
  };

  Parser.prototype.defStatement = function () {
    var token = this.expectName('def');
    var nameToken = this.expectName();
    this.expectOp('(');
    var params = this.parseParameters(')');
    this.expectOp(')');
    this.expectColon();
    var body = this.suite(token.line, 'def');
    return {
      type: 'Def',
      name: nameToken.value,
      params: params,
      body: body,
      line: token.line
    };
  };

  Parser.prototype.classStatement = function () {
    var token = this.expectName('class');
    var nameToken = this.expectName();
    var bases = [];
    if (this.match('OP', '(')) {
      if (!this.check('OP', ')')) {
        bases.push(this.expression());
        while (this.match('OP', ',')) {
          if (this.check('OP', ')')) break;
          bases.push(this.expression());
        }
      }
      this.expectOp(')');
    }
    this.expectColon();
    var body = this.suite(token.line, 'class');
    return {
      type: 'ClassDef',
      name: nameToken.value,
      bases: bases,
      body: body,
      line: token.line
    };
  };

  Parser.prototype.returnStatement = function () {
    var token = this.advance();
    var value = null;
    if (!this.check('NEWLINE') && !this.check('EOF') && !this.check('DEDENT')) {
      value = this.expressionOrTuple();
    }
    this.endOfStatement();
    return { type: 'Return', value: value, line: token.line };
  };

  Parser.prototype.parseDottedName = function () {
    var parts = [this.expectName().value];
    while (this.match('OP', '.')) {
      parts.push(this.expectName().value);
    }
    return parts.join('.');
  };

  Parser.prototype.importStatement = function () {
    var token = this.expectName('import');
    var imports = [];
    while (true) {
      var nameToken = this.current();
      var module = this.parseDottedName();
      var alias = null;
      if (this.checkName('as')) {
        this.advance();
        alias = this.expectName().value;
      }
      imports.push({ module: module, alias: alias, line: nameToken.line });
      if (!this.match('OP', ',')) break;
    }
    this.endOfStatement();
    return { type: 'Import', imports: imports, line: token.line };
  };

  Parser.prototype.fromImportStatement = function () {
    var token = this.expectName('from');
    var module = this.parseDottedName();
    this.expectName('import');
    var names = [];
    var star = false;
    var parenthesized = !!this.match('OP', '(');
    if (this.match('OP', '*')) {
      star = true;
    } else {
      while (true) {
        var nameToken = this.expectName();
        var alias = null;
        if (this.checkName('as')) {
          this.advance();
          alias = this.expectName().value;
        }
        names.push({ name: nameToken.value, alias: alias, line: nameToken.line });
        if (!this.match('OP', ',')) break;
        if (parenthesized && this.check('OP', ')')) break;
      }
    }
    if (parenthesized) this.expectOp(')');
    this.endOfStatement();
    return {
      type: 'ImportFrom',
      module: module,
      names: names,
      star: star,
      line: token.line
    };
  };

  Parser.prototype.simpleControlStatement = function () {
    var token = this.advance();
    this.endOfStatement();
    if (token.value === 'break') return { type: 'Break', line: token.line };
    if (token.value === 'continue') return { type: 'Continue', line: token.line };
    return { type: 'Pass', line: token.line };
  };

  Parser.prototype.simpleStatement = function () {
    var parts = [];
    while (true) {
      parts.push(this.simpleStatementPart());
      if (this.match('OP', ';')) {
        if (this.check('NEWLINE') || this.isAtEnd()) break;
        continue;
      }
      break;
    }
    this.endOfStatement();
    if (parts.length === 1) return parts[0];
    return { type: 'MultiStatement', statements: parts, line: parts[0].line || 1 };
  };

  Parser.prototype.simpleStatementPart = function () {
    var startToken = this.current();
    if (this.checkName('print') && this.peek(1).type !== 'OP') {
      this.error('python2 print statement', startToken,
        '这个演示版使用 print(...) 函数，请在 print 后面加上括号。');
    }

    var first = this.expressionOrTuple();
    var current = this.current();
    if (current.type === 'OP' && hasOwn(ASSIGN_OPS, current.value)) {
      this.advance();
      if (current.value === '=') {
        this.validateTarget(first, startToken);
        var targets = [first];
        var value = this.expressionOrTuple();
        while (this.current().type === 'OP' && this.current().value === '=') {
          this.advance();
          this.validateTarget(value, startToken);
          targets.push(value);
          value = this.expressionOrTuple();
        }
        return {
          type: 'Assign',
          targets: targets,
          op: '=',
          value: value,
          line: startToken.line
        };
      }
      if (first.type === 'Tuple' || first.type === 'List') {
        this.error('invalid augmented assignment target', startToken,
          '增量赋值（如 +=）的左边只能是一个变量、下标或属性。');
      }
      this.validateTarget(first, startToken);
      var right = this.expressionOrTuple();
      return {
        type: 'Assign',
        targets: [first],
        op: current.value,
        value: right,
        line: startToken.line
      };
    }

    if (first.type === 'Starred') {
      this.error('starred expression', startToken, '星号 * 只能用在元组、列表或函数调用参数里。');
    }
    return {
      type: 'ExpressionStatement',
      expression: first,
      line: startToken.line
    };
  };

  Parser.prototype.validateTarget = function (node, token, allowStarred) {
    if (!node) {
      this.error('invalid assignment target', token,
        '等号左边只能是变量、下标、属性或可解包的目标。');
    }
    if (node.type === 'Variable' || node.type === 'Attribute' || node.type === 'Index') return;
    if (node.type === 'Tuple' || node.type === 'List') {
      var stars = 0;
      for (var i = 0; i < node.elements.length; i++) {
        var element = node.elements[i];
        if (element.type === 'Starred') {
          stars += 1;
          this.validateTarget(element.value, token, false);
        } else {
          this.validateTarget(element, token, true);
        }
      }
      if (stars > 1) {
        this.error('multiple starred targets', token,
          '一次解包只能有一个带星号 * 的变量。');
      }
      return;
    }
    if (node.type === 'Starred') {
      if (allowStarred) {
        this.validateTarget(node.value, token, false);
        return;
      }
      this.error('invalid starred target', token,
        '星号 * 只能出现在解包目标的元组或列表里。');
    }
    this.error('invalid assignment target', token,
      '等号左边只能是变量、下标、属性或可解包的目标。');
  };

  Parser.prototype.expression = function () {
    if (this.checkName('lambda')) return this.lambdaExpression();
    var body = this.orExpression();
    if (this.checkName('if')) {
      var token = this.advance();
      var test = this.orExpression();
      if (!this.checkName('else')) {
        this.error('missing else in conditional expression', this.current(),
          '条件表达式需要写成「值1 if 条件 else 值2」。');
      }
      this.advance();
      var orelse = this.expression();
      return {
        type: 'IfExp',
        test: test,
        body: body,
        orelse: orelse,
        line: body.line || token.line
      };
    }
    return body;
  };

  Parser.prototype.orExpression = function () {
    var left = this.andExpression();
    while (this.checkName('or')) {
      var token = this.advance();
      var right = this.andExpression();
      left = { type: 'BoolOp', op: 'or', left: left, right: right, line: token.line };
    }
    return left;
  };

  Parser.prototype.andExpression = function () {
    var left = this.notExpression();
    while (this.checkName('and')) {
      var token = this.advance();
      var right = this.notExpression();
      left = { type: 'BoolOp', op: 'and', left: left, right: right, line: token.line };
    }
    return left;
  };

  Parser.prototype.notExpression = function () {
    if (this.checkName('not')) {
      var token = this.advance();
      return {
        type: 'UnaryOp',
        op: 'not',
        operand: this.notExpression(),
        line: token.line
      };
    }
    return this.comparisonExpression();
  };

  Parser.prototype.comparisonExpression = function () {
    var left = this.bitOrExpression();
    var ops = [];
    var comparators = [];
    while (true) {
      var op = null;
      var current = this.current();
      if (current.type === 'OP' && COMPARE_OPS.indexOf(current.value) >= 0) {
        op = this.advance().value;
      } else if (this.checkName('in')) {
        this.advance();
        op = 'in';
      } else if (this.checkName('not') && this.peek(1).type === 'NAME' && this.peek(1).value === 'in') {
        this.advance();
        this.advance();
        op = 'not in';
      } else if (this.checkName('is')) {
        this.advance();
        if (this.checkName('not')) {
          this.advance();
          op = 'is not';
        } else {
          op = 'is';
        }
      } else {
        break;
      }
      ops.push(op);
      comparators.push(this.bitOrExpression());
    }
    if (!ops.length) return left;
    return {
      type: 'Compare',
      left: left,
      ops: ops,
      comparators: comparators,
      line: left.line
    };
  };

  Parser.prototype.bitOrExpression = function () {
    var left = this.bitXorExpression();
    while (this.check('OP', '|')) {
      var token = this.advance();
      var right = this.bitXorExpression();
      left = { type: 'BinOp', op: '|', left: left, right: right, line: token.line };
    }
    return left;
  };

  Parser.prototype.bitXorExpression = function () {
    var left = this.bitAndExpression();
    while (this.check('OP', '^')) {
      var token = this.advance();
      var right = this.bitAndExpression();
      left = { type: 'BinOp', op: '^', left: left, right: right, line: token.line };
    }
    return left;
  };

  Parser.prototype.bitAndExpression = function () {
    var left = this.additiveExpression();
    while (this.check('OP', '&')) {
      var token = this.advance();
      var right = this.additiveExpression();
      left = { type: 'BinOp', op: '&', left: left, right: right, line: token.line };
    }
    return left;
  };

  Parser.prototype.additiveExpression = function () {
    var left = this.multiplicativeExpression();
    while (this.check('OP', '+') || this.check('OP', '-')) {
      var token = this.advance();
      var right = this.multiplicativeExpression();
      left = { type: 'BinOp', op: token.value, left: left, right: right, line: token.line };
    }
    return left;
  };

  Parser.prototype.multiplicativeExpression = function () {
    var left = this.unaryExpression();
    while (this.check('OP', '*') || this.check('OP', '/') || this.check('OP', '//') || this.check('OP', '%')) {
      var token = this.advance();
      var right = this.unaryExpression();
      left = { type: 'BinOp', op: token.value, left: left, right: right, line: token.line };
    }
    return left;
  };

  Parser.prototype.unaryExpression = function () {
    if (this.check('OP', '+') || this.check('OP', '-') || this.check('OP', '~')) {
      var token = this.advance();
      return {
        type: 'UnaryOp',
        op: token.value,
        operand: this.unaryExpression(),
        line: token.line
      };
    }
    return this.powerExpression();
  };

  Parser.prototype.powerExpression = function () {
    var left = this.postfixExpression();
    if (this.match('OP', '**')) {
      var token = this.current();
      var right = this.unaryExpression();
      return { type: 'BinOp', op: '**', left: left, right: right, line: left.line || token.line };
    }
    return left;
  };

  Parser.prototype.postfixExpression = function () {
    var expression = this.primaryExpression();
    while (true) {
      if (this.match('OP', '(')) {
        expression = this.finishCall(expression);
      } else if (this.match('OP', '.')) {
        var nameToken = this.expectName();
        expression = {
          type: 'Attribute',
          object: expression,
          name: nameToken.value,
          line: expression.line || nameToken.line
        };
      } else if (this.match('OP', '[')) {
        var bracketToken = this.current();
        var start = null;
        var end = null;
        var step = null;
        if (!this.check('OP', ':')) {
          start = this.expressionOrTuple();
        }
        if (this.match('OP', ':')) {
          if (!this.check('OP', ':') && !this.check('OP', ']')) {
            end = this.expression();
          }
          if (this.match('OP', ':')) {
            if (!this.check('OP', ']')) step = this.expression();
          }
          this.expectOp(']');
          expression = {
            type: 'Slice',
            object: expression,
            start: start,
            end: end,
            step: step,
            line: bracketToken.line
          };
        } else {
          this.expectOp(']');
          expression = {
            type: 'Index',
            object: expression,
            index: start,
            line: bracketToken.line
          };
        }
      } else {
        break;
      }
    }
    return expression;
  };

  Parser.prototype.finishCall = function (callee) {
    var args = [];
    var kwargs = [];
    var spreadKwargs = [];
    if (!this.check('OP', ')')) {
      while (true) {
        if (this.check('OP', '**')) {
          this.advance();
          spreadKwargs.push(this.expression());
        } else if (this.current().type === 'NAME' && this.peek(1).type === 'OP' && this.peek(1).value === '=') {
          var nameToken = this.advance();
          this.advance();
          kwargs.push({
            name: nameToken.value,
            value: this.expression(),
            line: nameToken.line
          });
        } else if (this.check('OP', '*')) {
          var starToken = this.advance();
          args.push({
            type: 'Starred',
            value: this.expression(),
            line: starToken.line
          });
        } else {
          args.push(this.expression());
        }
        if (this.match('OP', ',')) {
          if (this.check('OP', ')')) break;
          continue;
        }
        break;
      }
    }
    this.expectOp(')');
    return {
      type: 'Call',
      callee: callee,
      args: args,
      kwargs: kwargs,
      spreadKwargs: spreadKwargs,
      line: callee.line
    };
  };

  Parser.prototype.parseListElement = function () {
    if (this.check('OP', '*')) {
      var token = this.advance();
      return { type: 'Starred', value: this.expression(), line: token.line };
    }
    return this.expression();
  };

  Parser.prototype.parseTupleElement = function () {
    if (this.check('OP', '*')) {
      var token = this.advance();
      return { type: 'Starred', value: this.expression(), line: token.line };
    }
    return this.expression();
  };

  Parser.prototype.isTupleTerminator = function () {
    var token = this.current();
    if (token.type === 'NEWLINE' || token.type === 'EOF' || token.type === 'DEDENT') return true;
    if (token.type !== 'OP') return false;
    if (token.value === ')' || token.value === ']' || token.value === '}' ||
        token.value === ':' || token.value === ';' || token.value === ',' ||
        token.value === '=') return true;
    return false;
  };

  Parser.prototype.expressionOrTuple = function () {
    var startToken = this.current();
    var first = this.parseTupleElement();
    if (!this.check('OP', ',')) {
      if (first.type === 'Starred') {
        this.error('starred expression', startToken, '星号 * 只能用在元组或列表里。');
      }
      return first;
    }
    var elements = [first];
    while (this.match('OP', ',')) {
      if (this.isTupleTerminator()) break;
      elements.push(this.parseTupleElement());
    }
    return {
      type: 'Tuple',
      elements: elements,
      line: startToken.line
    };
  };

  Parser.prototype.primaryExpression = function () {
    var token = this.current();
    if (token.type === 'NUMBER') {
      this.advance();
      return {
        type: 'Number',
        value: Number(token.value),
        isFloat: !!token.isFloat,
        line: token.line
      };
    }
    if (token.type === 'STRING') {
      this.advance();
      return { type: 'String', value: token.value, line: token.line };
    }
    if (token.type === 'FSTRING') {
      this.advance();
      var parts = [];
      for (var i = 0; i < token.value.length; i++) {
        var part = token.value[i];
        if (part.type === 'text') {
          parts.push({ type: 'text', value: part.value });
        } else {
          parts.push({ type: 'expr', expression: this.parseEmbeddedExpression(part.source, token) });
        }
      }
      return { type: 'FString', parts: parts, line: token.line };
    }
    if (token.type === 'NAME') {
      this.advance();
      if (token.value === 'True') return { type: 'Literal', value: true, line: token.line };
      if (token.value === 'False') return { type: 'Literal', value: false, line: token.line };
      if (token.value === 'None') return { type: 'Literal', value: null, line: token.line };
      return { type: 'Variable', name: token.value, line: token.line };
    }
    if (this.check('OP', '(')) {
      this.advance();
      if (this.match('OP', ')')) {
        return { type: 'Tuple', elements: [], line: token.line };
      }
      var inner = this.expressionOrTuple();
      this.expectOp(')');
      return inner;
    }
    if (this.check('OP', '[')) {
      this.advance();
      if (this.match('OP', ']')) {
        return { type: 'List', elements: [], line: token.line };
      }
      var first = this.parseListElement();
      if (first.type !== 'Starred' && this.checkName('for')) {
        var clauses = this.parseComprehensionClauses();
        this.expectOp(']');
        return {
          type: 'ListComp',
          element: first,
          clauses: clauses,
          line: token.line
        };
      }
      var elements = [first];
      while (this.match('OP', ',')) {
        if (this.check('OP', ']')) break;
        elements.push(this.parseListElement());
      }
      this.expectOp(']');
      return { type: 'List', elements: elements, line: token.line };
    }
    if (this.check('OP', '{')) {
      this.advance();
      if (this.match('OP', '}')) {
        return { type: 'Dict', entries: [], line: token.line };
      }
      var key = this.expression();
      if (this.match('OP', ':')) {
        var value = this.expression();
        if (this.checkName('for')) {
          var dictClauses = this.parseComprehensionClauses();
          this.expectOp('}');
          return {
            type: 'DictComp',
            key: key,
            value: value,
            clauses: dictClauses,
            line: token.line
          };
        }
        var entries = [{ key: key, value: value, line: token.line }];
        while (this.match('OP', ',')) {
          if (this.check('OP', '}')) break;
          var nextKey = this.expression();
          this.expectOp(':');
          var nextValue = this.expression();
          entries.push({ key: nextKey, value: nextValue, line: token.line });
        }
        this.expectOp('}');
        return { type: 'Dict', entries: entries, line: token.line };
      }
      if (this.checkName('for')) {
        var setClauses = this.parseComprehensionClauses();
        this.expectOp('}');
        return {
          type: 'SetComp',
          element: key,
          clauses: setClauses,
          line: token.line
        };
      }
      var setElements = [key];
      while (this.match('OP', ',')) {
        if (this.check('OP', '}')) break;
        setElements.push(this.expression());
      }
      this.expectOp('}');
      return { type: 'Set', elements: setElements, line: token.line };
    }
    this.error('unexpected token ' + token.value, token,
      '这一行的表达式写法不对，请检查括号、逗号或运算符。');
  };

  Parser.prototype.parseComprehensionClauses = function () {
    var clauses = [];
    while (this.checkName('for')) {
      var token = this.advance();
      var target = this.parseTargetList();
      this.expectName('in');
      var iterable = this.orExpression();
      var ifs = [];
      while (this.checkName('if')) {
        this.advance();
        ifs.push(this.orExpression());
      }
      clauses.push({
        target: target,
        iterable: iterable,
        ifs: ifs,
        line: token.line
      });
    }
    if (!clauses.length) {
      this.error('expected comprehension for', this.current(),
        '推导式里需要一个 for 子句。');
    }
    return clauses;
  };

  Parser.prototype.parseTargetList = function () {
    var first = this.parseTargetAtom();
    if (!this.check('OP', ',')) return first;
    var elements = [first];
    while (this.match('OP', ',')) {
      if (this.checkName('in')) break;
      elements.push(this.parseTargetAtom());
    }
    return { type: 'Tuple', elements: elements, line: first.line };
  };

  Parser.prototype.parseTargetAtom = function () {
    if (this.check('OP', '*')) {
      var token = this.advance();
      return { type: 'Starred', value: this.parseTargetAtom(), line: token.line };
    }
    return this.postfixExpression();
  };

  Parser.prototype.lambdaExpression = function () {
    var token = this.expectName('lambda');
    var params = this.parseParameters(':');
    this.expectOp(':');
    var body = this.expression();
    return {
      type: 'Lambda',
      params: params,
      body: body,
      line: token.line
    };
  };

  Parser.prototype.parseParameters = function (endToken) {
    var params = [];
    var mode = 'pos';
    var seenDefault = false;
    var seenVararg = false;
    var seenBareStar = false;
    var seenKwarg = false;
    var names = {};
    if (this.check('OP', endToken)) return params;
    while (true) {
      if (this.check('OP', '**')) {
        var kwToken = this.advance();
        if (seenKwarg) this.error('duplicate **kwargs', kwToken, '一个函数只能有一个 **kwargs 参数。');
        var kwName = this.expectName();
        if (hasOwn(names, kwName.value)) this.error('duplicate parameter', kwName, '参数名重复了：' + kwName.value + '。');
        names[kwName.value] = true;
        seenKwarg = true;
        params.push({ name: kwName.value, default: null, kind: 'kwarg', line: kwToken.line });
      } else if (this.check('OP', '*')) {
        var starToken = this.advance();
        if (seenVararg || seenBareStar || seenKwarg) {
          this.error('duplicate *args', starToken, '一个函数只能有一个 *args 参数。');
        }
        if (this.check('OP', ',') || this.check('OP', endToken)) {
          seenBareStar = true;
          mode = 'kwonly';
          params.push({ name: null, default: null, kind: 'marker', line: starToken.line });
        } else {
          var varargName = this.expectName();
          if (hasOwn(names, varargName.value)) this.error('duplicate parameter', varargName, '参数名重复了：' + varargName.value + '。');
          names[varargName.value] = true;
          seenVararg = true;
          mode = 'kwonly';
          params.push({ name: varargName.value, default: null, kind: 'vararg', line: starToken.line });
        }
      } else {
        if (seenKwarg) {
          this.error('parameter after **kwargs', this.current(), '**kwargs 后面不能再写其他参数。');
        }
        var nameToken = this.expectName();
        if (hasOwn(names, nameToken.value)) {
          this.error('duplicate parameter', nameToken, '参数名重复了：' + nameToken.value + '。');
        }
        names[nameToken.value] = true;
        var defaultValue = null;
        if (this.match('OP', '=')) {
          defaultValue = this.expression();
        }
        var kind = mode === 'kwonly' ? 'kwonly' : 'pos';
        if (kind === 'pos' && defaultValue === null && seenDefault) {
          this.error('non-default argument follows default argument', nameToken,
            '有默认值的参数后面，不能再放没有默认值的参数。');
        }
        if (kind === 'pos' && defaultValue !== null) seenDefault = true;
        params.push({
          name: nameToken.value,
          default: defaultValue,
          kind: kind,
          line: nameToken.line
        });
      }
      if (this.match('OP', ',')) {
        if (this.check('OP', endToken)) break;
        continue;
      }
      break;
    }
    return params;
  };

  Parser.prototype.parseEmbeddedExpression = function (source, token) {
    var text = String(source == null ? '' : source).trim();
    if (!text) {
      this.error('empty f-string expression', token, 'f-string 的花括号里需要写一个表达式。');
    }
    var lexer = new Lexer(text);
    var raw = lexer.tokenize();
    var tokens = [];
    for (var i = 0; i < raw.length; i++) {
      if (raw[i].type === 'NEWLINE' || raw[i].type === 'INDENT' ||
          raw[i].type === 'DEDENT' || raw[i].type === 'EOF') continue;
      tokens.push(raw[i]);
    }
    var parser = new Parser(tokens, text);
    var expression = parser.expression();
    if (!parser.isAtEnd()) {
      parser.error('unexpected token in f-string', parser.current(),
        'f-string 里的表达式写法不对。');
    }
    return expression;
  };

  /* ------------------------------------------------------------------ */
  /* 解释执行                                                             */
  /* ------------------------------------------------------------------ */

  function Interpreter(program, source, options) {
    options = options || {};
    this.program = program;
    this.source = String(source == null ? '' : source).replace(/\r\n?/g, '\n');
    this.lines = this.source.split('\n');
    this.options = options;
    this.env = new Map();
    this.builtins = createBuiltins();
    this.moduleCache = {};
    this.steps = [];
    this.output = '';
    this.error = null;
    this.ok = true;
    this.currentLine = 1;
    this.loopDepth = 0;
    this.loopSequence = 0;
    this.loopStack = [];
    this.loops = [];
    this.branchSequence = 0;
    this.branchStack = [];
    this.callStack = [];
    this.inClassBody = false;
    this.sampleInputs = options.inputs || collectSampleInputs(this.source);
    this.inputIndex = 0;
    this.maxSteps = options.maxSteps || MAX_STEPS;
    this.maxLoopIterations = options.maxLoopIterations || MAX_LOOP_ITERATIONS;
    this.maxOutputLength = options.maxOutputLength || MAX_OUTPUT_LENGTH;
    this.randomState = 123456789;
  }

  Interpreter.prototype.sourceLine = function (line) {
    return this.lines[line - 1] || '';
  };

  Interpreter.prototype.conditionSource = function (line) {
    var text = cleanSourceLine(this.sourceLine(line));
    text = text.replace(/^(?:if|elif|while)\s+/, '');
    text = text.replace(/:\s*$/, '');
    return text.trim();
  };

  Interpreter.prototype.snapshot = function () {
    var variables = [];
    this.env.forEach(function (value, name) {
      variables.push({
        name: name,
        type: valueType(value),
        display: displayValue(value),
        value: cloneValue(value)
      });
    });
    return variables;
  };

  Interpreter.prototype.envDisplays = function () {
    var displays = {};
    this.env.forEach(function (value, name) {
      displays[name] = displayValue(value);
    });
    return displays;
  };

  Interpreter.prototype.changedSince = function (before) {
    var changes = [];
    this.env.forEach(function (value, name) {
      var text = displayValue(value);
      if (hasOwn(before, name) && before[name] !== text) {
        changes.push({ name: name, from: before[name], to: text, isNew: false });
      }
    });
    return changes;
  };

  Interpreter.prototype.loopSnapshot = function () {
    if (!this.loopStack.length) return null;
    var top = this.loopStack[this.loopStack.length - 1];
    var snapshot = {};
    for (var key in top) {
      if (hasOwn(top, key)) snapshot[key] = top[key];
    }
    snapshot.path = this.loopStack.map(function (frame) {
      return {
        id: frame.id,
        type: frame.type,
        line: frame.line,
        depth: frame.depth,
        target: frame.target,
        total: frame.total,
        sourceName: frame.sourceName,
        sourceType: frame.sourceType,
        iteration: frame.iteration,
        index: frame.index,
        bodyRuns: frame.bodyRuns,
        conditionSource: frame.conditionSource,
        conditionResult: frame.conditionResult
      };
    });
    return snapshot;
  };

  Interpreter.prototype.branchSnapshot = function () {
    if (!this.branchStack.length) return null;
    var top = this.branchStack[this.branchStack.length - 1];
    var snapshot = {};
    for (var key in top) {
      if (hasOwn(top, key)) snapshot[key] = top[key];
    }
    snapshot.path = this.branchStack.map(function (frame) {
      return {
        id: frame.id,
        type: frame.type,
        kind: frame.kind,
        line: frame.line,
        condition: frame.condition,
        conditionSource: frame.conditionSource,
        result: frame.result,
        branchIndex: frame.branchIndex,
        totalBranches: frame.totalBranches
      };
    });
    return snapshot;
  };

  Interpreter.prototype.pushStep = function (fields, force) {
    if (!force && this.steps.length >= this.maxSteps) {
      throw makeError('RuntimeError', 'step limit reached',
        '这段程序执行的步骤太多了，先帮你停在这里。', '', this.currentLine);
    }
    fields = fields || {};
    var step = {
      index: this.steps.length,
      line: fields.line || this.currentLine,
      kind: fields.kind || 'expression',
      description: fields.description || '',
      variables: fields.variables || this.snapshot(),
      changed: fields.changed || [],
      output: this.output,
      outputDelta: fields.outputDelta || '',
      condition: fields.condition || null,
      meta: fields.meta || null,
      loop: hasOwn(fields, 'loop') ? fields.loop : this.loopSnapshot(),
      branch: hasOwn(fields, 'branch') ? fields.branch : this.branchSnapshot(),
      error: fields.error || null
    };
    this.steps.push(step);
    return step;
  };

  Interpreter.prototype.addOutput = function (text) {
    this.output += text;
    if (this.output.length > this.maxOutputLength) {
      throw makeError('RuntimeError', 'output limit reached',
        '输出的内容太多了，先帮你停在这里。', '', this.currentLine);
    }
  };

  Interpreter.prototype.recordError = function (error) {
    var normalized = normalizeError(error);
    this.ok = false;
    this.error = normalized;
    this.currentLine = normalized.line || this.currentLine;
    try {
      this.pushStep({
        line: normalized.line,
        kind: 'error',
        description: normalized.friendly,
        changed: [],
        error: normalized
      }, true);
    } catch (ignored) {
      // 记录错误时不能再因为步骤上限而失败。
    }
  };

  Interpreter.prototype.run = function () {
    try {
      this.executeBlock(this.program.body);
    } catch (error) {
      if (error instanceof ControlSignal) {
        var message = '这个关键字只能写在合适的位置。';
        var friendly = '这个关键字只能写在合适的位置。';
        if (error.type === 'break') {
          message = 'break outside loop';
          friendly = 'break 只能写在循环里面。';
        } else if (error.type === 'continue') {
          message = 'continue outside loop';
          friendly = 'continue 只能写在循环里面。';
        } else if (error.type === 'return') {
          message = 'return outside function';
          friendly = 'return 只能写在函数里面。';
        }
        this.recordError(makeError('SyntaxError', message, friendly, '', error.line));
      } else {
        this.recordError(error);
      }
    }
    return {
      ok: this.ok,
      version: VERSION,
      code: this.source,
      steps: this.steps,
      loops: this.loops,
      output: this.output,
      error: this.error,
      finalVariables: this.snapshot(),
      meta: {
        lineCount: this.lines.length,
        stepCount: this.steps.length
      }
    };
  };

  Interpreter.prototype.executeBlock = function (body) {
    for (var i = 0; i < body.length; i++) {
      this.executeStatement(body[i]);
    }
  };

  Interpreter.prototype.executeStatement = function (statement) {
    if (!statement) return;
    this.currentLine = statement.line || this.currentLine;
    switch (statement.type) {
      case 'Assign':
        this.executeAssign(statement);
        return;
      case 'ExpressionStatement':
        this.executeExpressionStatement(statement);
        return;
      case 'MultiStatement':
        for (var i = 0; i < statement.statements.length; i++) {
          this.executeStatement(statement.statements[i]);
        }
        return;
      case 'Import':
        this.executeImport(statement);
        return;
      case 'ImportFrom':
        this.executeImportFrom(statement);
        return;
      case 'If':
        this.executeIf(statement);
        return;
      case 'For':
        this.executeFor(statement);
        return;
      case 'While':
        this.executeWhile(statement);
        return;
      case 'Break':
        this.pushStep({
          line: statement.line,
          kind: 'break',
          description: 'break：跳出当前循环。',
          changed: []
        });
        throw new ControlSignal('break', statement.line);
      case 'Continue':
        this.pushStep({
          line: statement.line,
          kind: 'continue',
          description: 'continue：跳过这一轮，进入下一轮循环。',
          changed: []
        });
        throw new ControlSignal('continue', statement.line);
      case 'Pass':
        this.pushStep({
          line: statement.line,
          kind: 'pass',
          description: 'pass：这一行什么也不做。',
          changed: []
        });
        return;
      case 'Def':
        this.executeDef(statement);
        return;
      case 'ClassDef':
        this.executeClassDef(statement);
        return;
      case 'Return':
        this.executeReturn(statement);
        return;
      default:
        throw makeError('SyntaxError', 'unsupported statement ' + statement.type,
          '这个演示版还不认识这种语句。', '', statement.line || this.currentLine);
    }
  };

  Interpreter.prototype.executeExpressionStatement = function (statement) {
    var beforeOutput = this.output;
    var beforeDisplays = this.envDisplays();
    var value = this.evaluate(statement.expression);
    var delta = this.output.slice(beforeOutput.length);
    var changes = this.changedSince(beforeDisplays);
    if (delta) {
      this.pushStep({
        line: statement.line,
        kind: 'print',
        description: '屏幕输出：' + delta,
        changed: changes,
        outputDelta: delta
      });
      return;
    }
    if (changes.length) {
      var detail = changes.map(function (item) {
        return item.name + ' 从 ' + item.from + ' 变成 ' + item.to;
      }).join('；');
      this.pushStep({
        line: statement.line,
        kind: 'method',
        description: '执行这一行，变量更新：' + detail + '。',
        changed: changes
      });
      return;
    }
    var expressionText = cleanSourceLine(this.sourceLine(statement.line));
    this.pushStep({
      line: statement.line,
      kind: 'expression',
      description: '计算 ' + expressionText + '，得到 ' + displayValue(value) + '。',
      changed: [],
      meta: {
        discarded: true,
        expression: expressionText,
        value: cloneValue(value)
      }
    });
  };

  Interpreter.prototype.describeAssign = function (targets, value, changes) {
    if (targets.length === 1 && targets[0].type === 'Variable') {
      var name = targets[0].name;
      if (changes[0] && changes[0].isNew) {
        return '创建变量 ' + name + '，存入 ' + displayValue(value) + '。';
      }
      return '给变量 ' + name + ' 换成新值：' + (changes[0] ? changes[0].from : '') +
        ' → ' + displayValue(value) + '。';
    }
    if (targets.length === 1 && (targets[0].type === 'Attribute' || targets[0].type === 'Index')) {
      var change = changes[0] || { name: this.expressionLabel(targets[0]), from: '', isNew: true };
      if (change.isNew) {
        return '给 ' + change.name + ' 存入 ' + displayValue(value) + '。';
      }
      return '把 ' + change.name + ' 换成新值：' + change.from + ' → ' + displayValue(value) + '。';
    }
    var labels = [];
    for (var i = 0; i < targets.length; i++) labels.push(this.expressionLabel(targets[i]));
    if (targets.length === 1) {
      return '把 ' + labels[0] + ' 设为 ' + displayValue(value) + '。';
    }
    return '把 ' + labels.join('、') + ' 设为 ' + displayValue(value) + '。';
  };

  Interpreter.prototype.executeAssign = function (statement) {
    var line = statement.line || this.currentLine;
    var beforeDisplays = this.envDisplays();
    var targets = statement.targets || [statement.target];
    var primaryChanges = [];
    var description = '';
    var kind = statement.op === '=' ? 'assign' : 'augassign';

    if (statement.op === '=') {
      var value = this.evaluate(statement.value);
      for (var i = 0; i < targets.length; i++) {
        primaryChanges = primaryChanges.concat(this.assignTarget(targets[i], value, line));
      }
      description = this.describeAssign(targets, value, primaryChanges);
    } else {
      if (targets.length !== 1) {
        throw makeError('SyntaxError', 'invalid augmented assignment target',
          '增量赋值的左边只能有一个目标。', '', line);
      }
      var target = targets[0];
      var ref = this.resolveTarget(target, line);
      if (!ref.exists()) {
        throw makeError('NameError', 'name is not defined',
          '变量 ' + ref.label + ' 还没有创建，不能直接做 ' + statement.op + ' 运算。',
          '先给 ' + ref.label + ' 赋一个初始值，再做增量运算。', line);
      }
      var oldValue = ref.get();
      var rightValue = this.evaluate(statement.value);
      var baseOp = ASSIGN_OPS[statement.op];
      var newValue = this.applyBinary(baseOp, oldValue, rightValue, line);
      ref.set(newValue);
      primaryChanges.push({
        name: ref.label,
        from: displayValue(oldValue),
        to: displayValue(newValue),
        isNew: false
      });
      if (target.type === 'Variable') {
        description = target.name + ' ' + statement.op + ' ' + displayValue(rightValue) +
          '，相当于 ' + displayValue(oldValue) + ' ' + baseOp + ' ' + displayValue(rightValue) +
          ' = ' + displayValue(newValue) + '。变量 ' + target.name + ' 从 ' +
          displayValue(oldValue) + ' 变成 ' + displayValue(newValue) + '。';
      } else {
        description = ref.label + ' ' + statement.op + ' ' + displayValue(rightValue) +
          '，相当于 ' + displayValue(oldValue) + ' ' + baseOp + ' ' + displayValue(rightValue) +
          ' = ' + displayValue(newValue) + '。';
      }
    }

    var primaryNames = {};
    for (var p = 0; p < primaryChanges.length; p++) primaryNames[primaryChanges[p].name] = true;
    var extras = this.changedSince(beforeDisplays).filter(function (item) {
      return !hasOwn(primaryNames, item.name);
    });
    this.pushStep({
      line: line,
      kind: kind,
      description: description,
      changed: primaryChanges.concat(extras)
    });
  };

  Interpreter.prototype.expressionLabel = function (node) {
    if (!node) return '';
    switch (node.type) {
      case 'Variable':
        return node.name;
      case 'Attribute':
        return this.expressionLabel(node.object) + '.' + node.name;
      case 'Index':
        return this.expressionLabel(node.object) + '[' + this.expressionLabel(node.index) + ']';
      case 'Slice':
        return this.expressionLabel(node.object) + '[slice]';
      case 'Tuple':
        var tupleParts = node.elements.map(this.expressionLabel, this);
        return '(' + tupleParts.join(', ') + (tupleParts.length === 1 ? ',' : '') + ')';
      case 'List':
        return '[' + node.elements.map(this.expressionLabel, this).join(', ') + ']';
      case 'Starred':
        return '*' + this.expressionLabel(node.value);
      case 'Number':
        return node.isFloat ? formatFloatNumber(node.value) : String(node.value);
      case 'String':
        return quoteString(node.value);
      case 'Literal':
        if (node.value === true) return 'True';
        if (node.value === false) return 'False';
        if (node.value === null) return 'None';
        return String(node.value);
      case 'Call':
        return this.expressionLabel(node.callee) + '(...)';
      case 'Name':
        return node.name;
      case 'Constant':
        return String(node.value);
      default:
        return '...';
    }
  };

  Interpreter.prototype.resolveTarget = function (target, line) {
    var interp = this;
    if (target.type === 'Variable') {
      var name = target.name;
      return {
        label: name,
        isVariable: true,
        exists: function () { return interp.env.has(name); },
        get: function () { return interp.env.get(name); },
        set: function (value) { interp.env.set(name, value); }
      };
    }
    if (target.type === 'Attribute') {
      var object = this.evaluate(target.object);
      var label = this.expressionLabel(target.object) + '.' + target.name;
      var existed = false;
      try {
        this.getAttribute(object, target.name, line);
        existed = true;
      } catch (error) {
        if (!isPyVizError(error)) throw error;
      }
      return {
        label: label,
        isVariable: false,
        exists: function () { return existed; },
        get: function () { return interp.getAttribute(object, target.name, line); },
        set: function (value) { interp.setAttributeValue(object, target.name, value, line); }
      };
    }
    if (target.type === 'Index') {
      var container = this.evaluate(target.object);
      var key = this.evaluate(target.index);
      var indexLabel = this.expressionLabel(target.object) + '[' + displayValue(key) + ']';
      if (Array.isArray(container)) {
        if (typeof key !== 'number' || !isIntegerNumber(key)) {
          throwType(line, 'list indices must be integers',
            '列表的下标必须是整数，例如 nums[0]。');
        }
        var arrayIndex = key < 0 ? container.length + key : key;
        var arrayExists = arrayIndex >= 0 && arrayIndex < container.length;
        return {
          label: indexLabel,
          isVariable: false,
          exists: function () { return arrayExists; },
          get: function () { return container[arrayIndex]; },
          set: function (value) {
            if (!arrayExists) {
              throw makeError('IndexError', 'list assignment index out of range',
                '列表下标 ' + key + ' 超出了范围。', '', line);
            }
            container[arrayIndex] = value;
          }
        };
      }
      if (container instanceof PyDict) {
        if (!isHashable(key)) {
          throwType(line, 'unhashable type', '列表、字典和集合不能被当作字典的键。');
        }
        var dictExists = container.hasKey(key);
        return {
          label: indexLabel,
          isVariable: false,
          exists: function () { return dictExists; },
          get: function () { return container.get(key); },
          set: function (value) { container.set(key, value); }
        };
      }
      if (container instanceof PyTuple) {
        if (typeof key !== 'number' || !isIntegerNumber(key)) {
          throwType(line, 'tuple indices must be integers', '元组的下标必须是整数。');
        }
        var tupleIndex = key < 0 ? container.items.length + key : key;
        var tupleExists = tupleIndex >= 0 && tupleIndex < container.items.length;
        return {
          label: indexLabel,
          isVariable: false,
          exists: function () { return tupleExists; },
          get: function () { return container.items[tupleIndex]; },
          set: function () {
            throw makeError('TypeError', 'tuple does not support item assignment',
              '元组创建后不能修改里面的元素。', '', line);
          }
        };
      }
      if (typeof container === 'string') {
        if (typeof key !== 'number' || !isIntegerNumber(key)) {
          throwType(line, 'string indices must be integers', '字符串的下标必须是整数。');
        }
        var stringIndex = key < 0 ? container.length + key : key;
        var stringExists = stringIndex >= 0 && stringIndex < container.length;
        return {
          label: indexLabel,
          isVariable: false,
          exists: function () { return stringExists; },
          get: function () { return container.charAt(stringIndex); },
          set: function () {
            throw makeError('TypeError', 'str does not support item assignment',
              '字符串创建后不能修改里面的字符。', '', line);
          }
        };
      }
      if (container instanceof RangeValue) {
        throw makeError('TypeError', 'range object does not support item assignment',
          'range 生成的范围不能修改。', '', line);
      }
      throwType(line, 'object does not support item assignment',
        '只有列表和字典可以用下标赋值。');
    }
    throw makeError('SyntaxError', 'invalid assignment target',
      '等号左边只能是变量、下标、属性或可解包的目标。', '', line);
  };

  Interpreter.prototype.assignTarget = function (target, value, line) {
    if (target.type === 'Tuple' || target.type === 'List') {
      var values = this.toIterable(value, line);
      var elements = target.elements;
      var starIndex = -1;
      for (var i = 0; i < elements.length; i++) {
        if (elements[i].type === 'Starred') starIndex = i;
      }
      var changes = [];
      if (starIndex < 0) {
        if (values.length !== elements.length) {
          throw makeError('ValueError', 'unpacking mismatch',
            '变量数量是 ' + elements.length + '，值的数量是 ' + values.length + '，解包失败。',
            '让等号两边的数量保持一致。', line);
        }
        for (var j = 0; j < elements.length; j++) {
          changes = changes.concat(this.assignTarget(elements[j], values[j], line));
        }
        return changes;
      }
      var beforeCount = starIndex;
      var afterCount = elements.length - starIndex - 1;
      if (values.length < beforeCount + afterCount) {
        throw makeError('ValueError', 'not enough values to unpack',
          '变量数量是 ' + elements.length + '，值的数量是 ' + values.length + '，解包失败。',
          '带星号的变量会接住中间多出来的值。', line);
      }
      for (var b = 0; b < beforeCount; b++) {
        changes = changes.concat(this.assignTarget(elements[b], values[b], line));
      }
      var starValues = values.slice(beforeCount, values.length - afterCount);
      changes = changes.concat(this.assignTarget(elements[starIndex].value, starValues, line));
      for (var a = 0; a < afterCount; a++) {
        changes = changes.concat(this.assignTarget(
          elements[starIndex + 1 + a],
          values[values.length - afterCount + a],
          line
        ));
      }
      return changes;
    }
    if (target.type === 'Starred') {
      throw makeError('SyntaxError', 'invalid starred target',
        '星号 * 只能出现在解包目标的元组或列表里。', '', line);
    }
    var ref = this.resolveTarget(target, line);
    var existed = ref.exists();
    var oldValue = existed ? ref.get() : null;
    ref.set(value);
    return [{
      name: ref.label,
      from: existed ? displayValue(oldValue) : null,
      to: displayValue(value),
      isNew: !existed
    }];
  };

  Interpreter.prototype.prepareParams = function (params) {
    var prepared = [];
    for (var i = 0; i < (params || []).length; i++) {
      var param = params[i];
      var hasDefault = param.default !== null && typeof param.default !== 'undefined';
      prepared.push({
        name: param.name,
        kind: param.kind,
        line: param.line,
        defaultValue: hasDefault ? this.evaluate(param.default) : undefined
      });
    }
    return prepared;
  };

  Interpreter.prototype.paramLabel = function (params) {
    var parts = [];
    for (var i = 0; i < params.length; i++) {
      var param = params[i];
      if (param.kind === 'marker') continue;
      if (param.kind === 'vararg') parts.push('*' + param.name);
      else if (param.kind === 'kwarg') parts.push('**' + param.name);
      else {
        var text = param.name;
        if (typeof param.defaultValue !== 'undefined') text += '=' + displayValue(param.defaultValue);
        parts.push(text);
      }
    }
    return parts.join(', ');
  };

  Interpreter.prototype.executeDef = function (statement) {
    var params = this.prepareParams(statement.params);
    var closure = this.inClassBody ? (this.env.parentEnv || this.env) : this.env;
    var func = new PyFunction(statement.name, params, statement.body, closure, false, null, statement.line);
    this.env.set(statement.name, func);
    this.pushStep({
      line: statement.line,
      kind: 'def',
      description: '定义函数 ' + statement.name + '(' + this.paramLabel(params) + ')。',
      changed: [{
        name: statement.name,
        from: null,
        to: displayValue(func),
        isNew: true
      }]
    });
  };

  Interpreter.prototype.executeReturn = function (statement) {
    var value = statement.value ? this.evaluate(statement.value) : null;
    var frame = this.callStack.length ? this.callStack[this.callStack.length - 1] : null;
    var owner = frame && frame.func ? frame.func.name : '';
    this.pushStep({
      line: statement.line,
      kind: 'return',
      description: (owner && owner !== '<lambda>' ? owner + ' ' : '') + '返回 ' + displayValue(value) + '。',
      changed: []
    });
    throw new ControlSignal('return', statement.line, value);
  };

  Interpreter.prototype.executeIf = function (statement) {
    var result = !isFalsy(this.evaluate(statement.test));
    var conditionSource = this.conditionSource(statement.line);
    var condition = { source: conditionSource, result: result };
    var totalBranches = statement.orelse && statement.orelse.length ? 2 : 1;
    var frame = {
      id: ++this.branchSequence,
      type: 'if',
      kind: 'if',
      line: statement.line,
      condition: condition,
      conditionSource: conditionSource,
      result: result,
      branchIndex: 0,
      totalBranches: totalBranches
    };
    this.branchStack.push(frame);
    try {
      this.pushStep({
        line: statement.line,
        kind: 'if',
        description: '判断 ' + conditionSource + '：' + (result ? '成立' : '不成立') + '。',
        condition: condition,
        meta: { branch: result ? 'then' : 'skip', index: 0, totalBranches: totalBranches },
        changed: []
      });
      if (result) {
        this.executeBlock(statement.body);
      } else if (statement.orelse && statement.orelse.length) {
        frame.branchIndex = 1;
        this.executeBlock(statement.orelse);
      }
    } finally {
      this.branchStack.pop();
    }
  };

  Interpreter.prototype.executeFor = function (statement) {
    var line = statement.line;
    var iterableValue = this.evaluate(statement.iterable);
    var values = this.toIterable(iterableValue, line);
    if (values.length > this.maxLoopIterations) {
      throw makeError('RuntimeError', 'loop limit reached',
        '循环次数太多了，演示版最多循环 ' + this.maxLoopIterations + ' 次。', '', line);
    }
    var targetLabel = this.expressionLabel(statement.target);
    var sourceName = statement.iterable && statement.iterable.type === 'Variable' ? statement.iterable.name : null;
    var sourceType = iterableValue instanceof RangeValue ? 'range' : valueType(iterableValue);
    var loopId = ++this.loopSequence;
    var record = {
      id: loopId,
      type: 'for',
      line: line,
      target: targetLabel,
      total: values.length,
      sourceName: sourceName,
      sourceType: sourceType,
      sequence: this.loops.length + 1
    };
    this.loops.push(record);
    var frame = {
      id: loopId,
      type: 'for',
      line: line,
      depth: this.loopStack.length,
      target: targetLabel,
      total: values.length,
      sourceName: sourceName,
      sourceType: sourceType,
      iteration: 0,
      index: 0,
      bodyRuns: 0,
      conditionSource: null,
      conditionResult: null
    };
    this.loopStack.push(frame);
    this.loopDepth = this.loopStack.length;
    try {
      for (var i = 0; i < values.length; i++) {
        frame.iteration = i + 1;
        frame.index = i;
        frame.bodyRuns += 1;
        var changes = this.assignTarget(statement.target, values[i], line);
        var simpleTarget = statement.target.type === 'Variable';
        this.pushStep({
          line: line,
          kind: 'for',
          description: '第 ' + (i + 1) + ' / ' + values.length + ' 轮循环：从列表里取出 ' +
            displayValue(values[i]) + '，' + (simpleTarget ? '存入变量 ' : '解包存入变量 ') +
            targetLabel + '。',
          changed: changes
        });
        try {
          this.executeBlock(statement.body);
        } catch (signal) {
          if (signal instanceof ControlSignal) {
            if (signal.type === 'break') break;
            if (signal.type === 'continue') continue;
          }
          throw signal;
        }
      }
    } finally {
      this.loopStack.pop();
      this.loopDepth = this.loopStack.length;
    }
  };

  Interpreter.prototype.executeWhile = function (statement) {
    var line = statement.line;
    var conditionSource = this.conditionSource(line);
    var loopId = ++this.loopSequence;
    var record = {
      id: loopId,
      type: 'while',
      line: line,
      target: null,
      total: null,
      sourceName: null,
      sourceType: 'condition',
      conditionSource: conditionSource,
      sequence: this.loops.length + 1
    };
    this.loops.push(record);
    var frame = {
      id: loopId,
      type: 'while',
      line: line,
      depth: this.loopStack.length,
      target: null,
      total: null,
      sourceName: null,
      sourceType: 'condition',
      iteration: 0,
      index: 0,
      bodyRuns: 0,
      conditionSource: conditionSource,
      conditionResult: null
    };
    this.loopStack.push(frame);
    this.loopDepth = this.loopStack.length;
    try {
      while (true) {
        if (frame.iteration >= this.maxLoopIterations) {
          throw makeError('RuntimeError', 'loop limit reached',
            '循环次数太多了，演示版最多循环 ' + this.maxLoopIterations + ' 次。',
            '检查一下循环条件是不是永远为 True。', line);
        }
        var result = !isFalsy(this.evaluate(statement.test));
        frame.iteration += 1;
        frame.index = frame.iteration - 1;
        frame.conditionResult = result;
        var condition = { source: conditionSource, result: result };
        this.pushStep({
          line: line,
          kind: 'while',
          description: '第 ' + frame.iteration + ' 次判断：条件 ' + conditionSource +
            (result ? ' 成立，进入循环体。' : ' 不成立，结束循环。'),
          condition: condition,
          changed: []
        });
        if (!result) break;
        frame.bodyRuns += 1;
        try {
          this.executeBlock(statement.body);
        } catch (signal) {
          if (signal instanceof ControlSignal) {
            if (signal.type === 'break') break;
            if (signal.type === 'continue') continue;
          }
          throw signal;
        }
      }
    } finally {
      this.loopStack.pop();
      this.loopDepth = this.loopStack.length;
    }
  };

  Interpreter.prototype.requireArgCount = function (name, args, count, line) {
    if (args.length !== count) {
      throw makeError('TypeError', 'wrong number of arguments',
        name + '() 需要 ' + count + ' 个参数，现在给了 ' + args.length + ' 个。', '', line);
    }
  };

  Interpreter.prototype.checkKeywordNames = function (kwargs, allowed, line) {
    var keys = Object.keys(kwargs || {});
    for (var i = 0; i < keys.length; i++) {
      if (allowed.indexOf(keys[i]) < 0) {
        throw makeError('TypeError', 'unexpected keyword argument ' + keys[i],
          '这个函数不支持参数 ' + keys[i] + '。',
          allowed.length ? '可以使用的参数：' + allowed.join('、') + '。' : '这个函数不接受关键字参数。',
          line);
      }
    }
  };

  Interpreter.prototype.rejectKeywords = function (name, kwargs, line) {
    this.checkKeywordNames(kwargs, [], line);
  };

  Interpreter.prototype.resolveVariable = function (name) {
    var env = this.env;
    while (env) {
      if (env.has(name)) return { found: true, value: env.get(name) };
      env = env.parentEnv;
    }
    if (this.builtins.has(name)) return { found: true, value: this.builtins.get(name) };
    return { found: false };
  };

  Interpreter.prototype.evaluate = function (node) {
    var line = node.line || this.currentLine;
    switch (node.type) {
      case 'Number':
        return node.isFloat ? new PyFloat(node.value) : node.value;
      case 'String':
        return node.value;
      case 'Literal':
        return node.value;
      case 'Variable':
        var resolved = this.resolveVariable(node.name);
        if (!resolved.found) {
          throw makeError('NameError', 'name ' + node.name + ' is not defined',
            '名字 ' + node.name + ' 还没有定义。',
            '检查一下是不是拼写错了，或者先用 = 给它赋值。', line);
        }
        return resolved.value;
      case 'FString':
        var text = '';
        for (var f = 0; f < node.parts.length; f++) {
          var part = node.parts[f];
          if (part.type === 'text') text += part.value;
          else text += printString(this.evaluate(part.expression));
        }
        return text;
      case 'List':
        return this.evaluateListElements(node.elements, line);
      case 'Tuple':
        return new PyTuple(this.evaluateTupleElements(node.elements, line));
      case 'Dict':
        var dict = new PyDict();
        for (var d = 0; d < node.entries.length; d++) {
          var key = this.evaluate(node.entries[d].key);
          var value = this.evaluate(node.entries[d].value);
          if (!isHashable(key)) {
            throwType(line, 'unhashable type', '列表、字典和集合不能被当作字典的键。');
          }
          dict.set(key, value);
        }
        return dict;
      case 'Set':
        var set = new PySet();
        for (var s = 0; s < node.elements.length; s++) {
          var item = this.evaluate(node.elements[s]);
          if (!isHashable(item)) {
            throwType(line, 'unhashable type', '列表、字典和集合不能放进集合里。');
          }
          set.add(item);
        }
        return set;
      case 'ListComp':
        return this.evaluateComprehension(node, 'list');
      case 'DictComp':
        return this.evaluateComprehension(node, 'dict');
      case 'SetComp':
        return this.evaluateComprehension(node, 'set');
      case 'IfExp':
        return isFalsy(this.evaluate(node.test)) ? this.evaluate(node.orelse) : this.evaluate(node.body);
      case 'Lambda':
        var params = this.prepareParams(node.params);
        return new PyFunction('<lambda>', params, null, this.env, true, node.body, line);
      case 'UnaryOp':
        return this.evaluateUnary(node);
      case 'BinOp':
        var left = this.evaluate(node.left);
        var right = this.evaluate(node.right);
        return this.applyBinary(node.op, left, right, line);
      case 'BoolOp':
        var boolLeft = this.evaluate(node.left);
        if (node.op === 'and') {
          return isFalsy(boolLeft) ? boolLeft : this.evaluate(node.right);
        }
        return isFalsy(boolLeft) ? this.evaluate(node.right) : boolLeft;
      case 'Compare':
        var compareLeft = this.evaluate(node.left);
        for (var c = 0; c < node.ops.length; c++) {
          var compareRight = this.evaluate(node.comparators[c]);
          if (!this.compareValues(compareLeft, compareRight, node.ops[c], line)) return false;
          compareLeft = compareRight;
        }
        return true;
      case 'Call':
        return this.evaluateCall(node);
      case 'Attribute':
        return this.getAttribute(this.evaluate(node.object), node.name, line);
      case 'Index':
        return this.evaluateIndexValue(
          this.evaluate(node.object),
          this.evaluate(node.index),
          line
        );
      case 'Slice':
        return this.evaluateSliceValue(
          this.evaluate(node.object),
          node.start ? this.evaluate(node.start) : null,
          node.end ? this.evaluate(node.end) : null,
          node.step ? this.evaluate(node.step) : null,
          line
        );
      case 'Starred':
        throw makeError('SyntaxError', 'starred expression outside sequence',
          '星号 * 只能用在元组、列表、函数参数或解包目标里。', '', line);
      default:
        throw makeError('SyntaxError', 'unsupported expression ' + node.type,
          '这个演示版还不认识这种表达式。', '', line);
    }
  };

  Interpreter.prototype.evaluateListElements = function (elements, line) {
    var result = [];
    for (var i = 0; i < elements.length; i++) {
      var element = elements[i];
      if (element.type === 'Starred') {
        var items = this.toIterable(this.evaluate(element.value), line);
        for (var s = 0; s < items.length; s++) result.push(items[s]);
      } else {
        result.push(this.evaluate(element));
      }
    }
    if (result.length > MAX_LIST_ITEMS) {
      throw makeError('RuntimeError', 'list too long',
        '列表里的元素太多了，演示版最多放 ' + MAX_LIST_ITEMS + ' 个。', '', line);
    }
    return result;
  };

  Interpreter.prototype.evaluateTupleElements = function (elements, line) {
    var result = [];
    for (var i = 0; i < elements.length; i++) {
      var element = elements[i];
      if (element.type === 'Starred') {
        var items = this.toIterable(this.evaluate(element.value), line);
        for (var s = 0; s < items.length; s++) result.push(items[s]);
      } else {
        result.push(this.evaluate(element));
      }
    }
    return result;
  };

  Interpreter.prototype.evaluateComprehension = function (node, kind) {
    var self = this;
    var outerEnv = this.env;
    var comprehensionEnv = new Map();
    comprehensionEnv.parentEnv = outerEnv;
    this.env = comprehensionEnv;
    var result = kind === 'list' ? [] : kind === 'set' ? new PySet() : new PyDict();
    var run = function (clauseIndex) {
      if (clauseIndex >= node.clauses.length) {
        if (kind === 'list') {
          result.push(self.evaluate(node.element));
        } else if (kind === 'set') {
          var value = self.evaluate(node.element);
          if (!isHashable(value)) {
            throwType(node.line, 'unhashable type', '列表、字典和集合不能放进集合里。');
          }
          result.add(value);
        } else {
          var key = self.evaluate(node.key);
          var dictValue = self.evaluate(node.value);
          if (!isHashable(key)) {
            throwType(node.line, 'unhashable type', '列表、字典和集合不能被当作字典的键。');
          }
          result.set(key, dictValue);
        }
        return;
      }
      var clause = node.clauses[clauseIndex];
      var iterable = self.evaluate(clause.iterable);
      var values = self.toIterable(iterable, node.line);
      for (var i = 0; i < values.length; i++) {
        self.assignTarget(clause.target, values[i], node.line);
        var passes = true;
        for (var j = 0; j < clause.ifs.length; j++) {
          if (isFalsy(self.evaluate(clause.ifs[j]))) {
            passes = false;
            break;
          }
        }
        if (passes) run(clauseIndex + 1);
      }
    };
    try {
      run(0);
    } finally {
      this.env = outerEnv;
    }
    if (kind === 'list' && result.length > MAX_LIST_ITEMS) {
      throw makeError('RuntimeError', 'list too long',
        '推导式生成的列表太长了，演示版最多放 ' + MAX_LIST_ITEMS + ' 个元素。', '', node.line);
    }
    return result;
  };

  Interpreter.prototype.evaluateUnary = function (node) {
    var value = this.evaluate(node.operand);
    var line = node.line || this.currentLine;
    if (node.op === 'not') return isFalsy(value);
    if (node.op === '+') {
      if (!isNumericLike(value)) {
        throwType(line, 'bad operand type for unary +', '正号 + 只能用在数字前面。');
      }
      return value instanceof PyFloat ? new PyFloat(numericValue(value)) : numericLikeValue(value);
    }
    if (node.op === '-') {
      if (!isNumericLike(value)) {
        throwType(line, 'bad operand type for unary -', '负号 - 只能用在数字前面。');
      }
      var number = numericLikeValue(value);
      return value instanceof PyFloat ? new PyFloat(-number) : -number;
    }
    if (node.op === '~') {
      if (typeof value !== 'number' || !isIntegerNumber(value)) {
        throwType(line, 'bad operand type for unary ~', '按位取反 ~ 只能用在整数前面。');
      }
      return ~value;
    }
    throwType(line, 'unsupported unary operator', '不支持这个一元运算符。');
  };

  function repeatArray(items, count, line) {
    if (count <= 0 || items.length === 0) return [];
    if (items.length * count > 10000) {
      throw makeError('RuntimeError', 'sequence too long',
        '重复后的序列太长了，演示版先停在这里。', '', line);
    }
    var result = [];
    for (var i = 0; i < count; i++) {
      for (var j = 0; j < items.length; j++) result.push(items[j]);
    }
    return result;
  }

  function repeatString(text, count, line) {
    if (count <= 0 || text.length === 0) return '';
    if (text.length * count > 100000) {
      throw makeError('RuntimeError', 'string too long',
        '重复后的字符串太长了，演示版先停在这里。', '', line);
    }
    var result = '';
    for (var i = 0; i < count; i++) result += text;
    return result;
  }

  Interpreter.prototype.applyBinary = function (op, left, right, line) {
    if (op === '%' && typeof left === 'string') {
      return this.formatPercent(left, right, line);
    }

    if (left instanceof PySet && right instanceof PySet) {
      if (op === '|') {
        var union = new PySet();
        for (var u = 0; u < left.items.length; u++) union.add(left.items[u]);
        for (var u2 = 0; u2 < right.items.length; u2++) union.add(right.items[u2]);
        return union;
      }
      if (op === '&') {
        var intersection = new PySet();
        for (var n = 0; n < left.items.length; n++) {
          if (right.has(left.items[n])) intersection.add(left.items[n]);
        }
        return intersection;
      }
      if (op === '-') {
        var difference = new PySet();
        for (var m = 0; m < left.items.length; m++) {
          if (!right.has(left.items[m])) difference.add(left.items[m]);
        }
        return difference;
      }
      if (op === '^') {
        var symmetric = new PySet();
        for (var x = 0; x < left.items.length; x++) {
          if (!right.has(left.items[x])) symmetric.add(left.items[x]);
        }
        for (var y = 0; y < right.items.length; y++) {
          if (!left.has(right.items[y])) symmetric.add(right.items[y]);
        }
        return symmetric;
      }
    }

    if (op === '|' && left instanceof PyDict && right instanceof PyDict) {
      var merged = new PyDict();
      for (var d1 = 0; d1 < left.entries.length; d1++) {
        merged.entries.push({ key: left.entries[d1].key, value: left.entries[d1].value });
      }
      for (var d2 = 0; d2 < right.entries.length; d2++) {
        merged.set(right.entries[d2].key, right.entries[d2].value);
      }
      return merged;
    }

    if (op === '+' && Array.isArray(left) && Array.isArray(right)) {
      return left.concat(right);
    }
    if (op === '+' && left instanceof PyTuple && right instanceof PyTuple) {
      return new PyTuple(left.items.concat(right.items));
    }
    if (op === '+' && typeof left === 'string' && typeof right === 'string') {
      return left + right;
    }

    if (op === '*') {
      if (typeof left === 'string' && isIntegerNumber(right)) return repeatString(left, right, line);
      if (typeof right === 'string' && isIntegerNumber(left)) return repeatString(right, left, line);
      if (Array.isArray(left) && isIntegerNumber(right)) return repeatArray(left, right, line);
      if (Array.isArray(right) && isIntegerNumber(left)) return repeatArray(right, left, line);
      if (left instanceof PyTuple && isIntegerNumber(right)) return new PyTuple(repeatArray(left.items, right, line));
      if (right instanceof PyTuple && isIntegerNumber(left)) return new PyTuple(repeatArray(right.items, left, line));
    }

    if ((op === '|' || op === '&' || op === '^') &&
        (typeof left === 'number' || typeof left === 'boolean') &&
        (typeof right === 'number' || typeof right === 'boolean')) {
      var leftInt = typeof left === 'boolean' ? (left ? 1 : 0) : left;
      var rightInt = typeof right === 'boolean' ? (right ? 1 : 0) : right;
      if (!isIntegerNumber(leftInt) || !isIntegerNumber(rightInt)) {
        throwType(line, 'unsupported operand type for bitwise operator', '按位运算只能用在整数之间。');
      }
      if (op === '|') return leftInt | rightInt;
      if (op === '&') return leftInt & rightInt;
      return leftInt ^ rightInt;
    }

    if (isNumericLike(left) && isNumericLike(right)) {
      var leftNumber = numericLikeValue(left);
      var rightNumber = numericLikeValue(right);
      var useFloat = left instanceof PyFloat || right instanceof PyFloat;
      var result;
      if (op === '+') {
        result = leftNumber + rightNumber;
        return useFloat ? new PyFloat(result) : result;
      }
      if (op === '-') {
        result = leftNumber - rightNumber;
        return useFloat ? new PyFloat(result) : result;
      }
      if (op === '*') {
        result = leftNumber * rightNumber;
        return useFloat ? new PyFloat(result) : result;
      }
      if (op === '/') {
        if (rightNumber === 0) {
          throw makeError('ZeroDivisionError', 'division by zero', '不能除以 0。', '', line);
        }
        return new PyFloat(leftNumber / rightNumber);
      }
      if (op === '//') {
        if (rightNumber === 0) {
          throw makeError('ZeroDivisionError', 'division by zero', '不能整除 0。', '', line);
        }
        result = Math.floor(leftNumber / rightNumber);
        return useFloat ? new PyFloat(result) : result;
      }
      if (op === '%') {
        if (rightNumber === 0) {
          throw makeError('ZeroDivisionError', 'modulo by zero', '不能对 0 取余。', '', line);
        }
        result = leftNumber - Math.floor(leftNumber / rightNumber) * rightNumber;
        return useFloat ? new PyFloat(result) : result;
      }
      if (op === '**') {
        if (leftNumber === 0 && rightNumber < 0) {
          throw makeError('ZeroDivisionError', 'zero cannot be raised to a negative power',
            '0 不能做负数次幂。', '', line);
        }
        result = Math.pow(leftNumber, rightNumber);
        if (Number.isNaN(result)) {
          throw makeError('ValueError', 'math domain error',
            '这个幂运算在演示版里没有实数结果。', '', line);
        }
        if (!useFloat && isIntegerNumber(leftNumber) && isIntegerNumber(rightNumber) && rightNumber >= 0) {
          return result;
        }
        return new PyFloat(result);
      }
    }

    throwType(line, 'unsupported operand type(s) for ' + op,
      '这个运算符不能用在 ' + valueType(left) + ' 和 ' + valueType(right) + ' 之间。');
  };

  Interpreter.prototype.compareValues = function (left, right, op, line) {
    if (op === '==') return valuesEqual(left, right);
    if (op === '!=') return !valuesEqual(left, right);
    if (op === 'in') return containsValue(right, left, line);
    if (op === 'not in') return !containsValue(right, left, line);
    if (op === 'is') return isIdentity(left, right);
    if (op === 'is not') return !isIdentity(left, right);

    var order = 0;
    if (isNumericLike(left) && isNumericLike(right)) {
      var a = numericLikeValue(left);
      var b = numericLikeValue(right);
      order = a < b ? -1 : a > b ? 1 : 0;
    } else if (typeof left === 'string' && typeof right === 'string') {
      order = left < right ? -1 : left > right ? 1 : 0;
    } else if ((Array.isArray(left) && Array.isArray(right)) ||
               (left instanceof PyTuple && right instanceof PyTuple)) {
      var leftItems = Array.isArray(left) ? left : left.items;
      var rightItems = Array.isArray(right) ? right : right.items;
      var length = Math.min(leftItems.length, rightItems.length);
      order = 0;
      for (var i = 0; i < length; i++) {
        if (valuesEqual(leftItems[i], rightItems[i])) continue;
        if (this.compareValues(leftItems[i], rightItems[i], '<', line)) order = -1;
        else if (this.compareValues(leftItems[i], rightItems[i], '>', line)) order = 1;
        else {
          throwType(line, 'unorderable types',
            '列表/元组里的元素不能这样比较大小。');
        }
        break;
      }
      if (order === 0 && leftItems.length !== rightItems.length) {
        order = leftItems.length < rightItems.length ? -1 : 1;
      }
    } else if (left instanceof PySet && right instanceof PySet) {
      if (op === '<' || op === '<=') {
        var allIn = true;
        for (var s = 0; s < left.items.length; s++) {
          if (!right.has(left.items[s])) { allIn = false; break; }
        }
        if (op === '<') return allIn && left.items.length < right.items.length;
        return allIn;
      }
      if (op === '>' || op === '>=') {
        var allInRight = true;
        for (var t = 0; t < right.items.length; t++) {
          if (!left.has(right.items[t])) { allInRight = false; break; }
        }
        if (op === '>') return allInRight && left.items.length > right.items.length;
        return allInRight;
      }
    } else {
      throwType(line, 'unorderable types',
        '这两个值不能比较大小：' + valueType(left) + ' 和 ' + valueType(right) + '。');
    }

    if (op === '<') return order < 0;
    if (op === '<=') return order <= 0;
    if (op === '>') return order > 0;
    if (op === '>=') return order >= 0;
    throwType(line, 'unsupported comparison operator', '不支持这个比较运算符。');
  };

  Interpreter.prototype.evaluateIndexValue = function (object, key, line) {
    if (object instanceof PyDict) {
      if (!isHashable(key)) {
        throwType(line, 'unhashable type', '列表、字典和集合不能被当作字典的键。');
      }
      var index = object.findIndex(key);
      if (index < 0) {
        throw makeError('KeyError', 'key not found',
          '字典里没有键 ' + displayValue(key) + '。', '可以先用 in 判断，或者用 get() 取默认值。', line);
      }
      return object.entries[index].value;
    }
    if (Array.isArray(object) || object instanceof PyTuple || typeof object === 'string') {
      if (typeof key !== 'number' || !isIntegerNumber(key)) {
        throwType(line, 'indices must be integers',
          '下标必须是整数，例如 nums[0]。');
      }
      var length;
      var getter;
      if (Array.isArray(object)) {
        length = object.length;
        getter = function (position) { return object[position]; };
      } else if (object instanceof PyTuple) {
        length = object.items.length;
        getter = function (position) { return object.items[position]; };
      } else {
        length = object.length;
        getter = function (position) { return object.charAt(position); };
      }
      var position2 = key < 0 ? length + key : key;
      if (position2 < 0 || position2 >= length) {
        throw makeError('IndexError', 'index out of range',
          '下标 ' + key + ' 超出了范围。', '这个序列的长度是 ' + length + '。', line);
      }
      return getter(position2);
    }
    if (object instanceof RangeValue) {
      if (typeof key !== 'number' || !isIntegerNumber(key)) {
        throwType(line, 'range indices must be integers', 'range 的下标必须是整数。');
      }
      var rangeLength = object.length();
      var rangeIndex = key < 0 ? rangeLength + key : key;
      if (rangeIndex < 0 || rangeIndex >= rangeLength) {
        throw makeError('IndexError', 'range object index out of range',
          'range 下标 ' + key + ' 超出了范围。', '', line);
      }
      return object.start + rangeIndex * object.step;
    }
    throwType(line, 'object is not subscriptable',
      '只有列表、字符串、元组、字典和 range 可以用下标取值。');
  };

  function sliceIndices(length, start, end, step, line) {
    if (step === 0) {
      throw makeError('ValueError', 'slice step cannot be zero',
        '切片步长不能是 0。', '', line);
    }
    var from;
    var to;
    if (step > 0) {
      from = start === null ? 0 : start;
      to = end === null ? length : end;
      if (from < 0) from += length;
      if (to < 0) to += length;
      from = Math.max(0, Math.min(length, from));
      to = Math.max(0, Math.min(length, to));
    } else {
      from = start === null ? length - 1 : start;
      to = end === null ? -1 : end;
      if (from < 0) from += length;
      if (end !== null && to < 0) to += length;
      from = Math.max(-1, Math.min(length - 1, from));
      to = Math.max(-1, Math.min(length - 1, to));
    }
    return { from: from, to: to };
  }

  Interpreter.prototype.evaluateSliceValue = function (object, start, end, step, line) {
    if (start instanceof PyFloat || end instanceof PyFloat || step instanceof PyFloat) {
      throwType(line, 'slice indices must be integers', '切片的开始、结束和步长都必须是整数。');
    }
    if (typeof start === 'boolean' || typeof end === 'boolean' || typeof step === 'boolean') {
      throwType(line, 'slice indices must be integers', '切片的开始、结束和步长都必须是整数。');
    }
    if (start !== null && (typeof start !== 'number' || !isIntegerNumber(start))) {
      throwType(line, 'slice indices must be integers', '切片的开始位置必须是整数。');
    }
    if (end !== null && (typeof end !== 'number' || !isIntegerNumber(end))) {
      throwType(line, 'slice indices must be integers', '切片的结束位置必须是整数。');
    }
    if (step !== null && (typeof step !== 'number' || !isIntegerNumber(step))) {
      throwType(line, 'slice indices must be integers', '切片的步长必须是整数。');
    }
    var stepValue = step === null ? 1 : step;
    if (!Array.isArray(object) && !(object instanceof PyTuple) && typeof object !== 'string') {
      throwType(line, 'object is not sliceable',
        '只有列表、字符串和元组可以做切片。');
    }
    var length = Array.isArray(object) ? object.length : (object instanceof PyTuple ? object.items.length : object.length);
    var bounds = sliceIndices(length, start, end, stepValue, line);
    var indices = [];
    var i;
    if (stepValue > 0) {
      for (i = bounds.from; i < bounds.to; i += stepValue) indices.push(i);
    } else {
      for (i = bounds.from; i > bounds.to; i += stepValue) indices.push(i);
    }
    if (Array.isArray(object)) {
      return indices.map(function (index) { return object[index]; });
    }
    if (object instanceof PyTuple) {
      return new PyTuple(indices.map(function (index) { return object.items[index]; }));
    }
    var text = '';
    for (var k = 0; k < indices.length; k++) text += object.charAt(indices[k]);
    return text;
  };

  Interpreter.prototype.toIterable = function (value, line) {
    if (Array.isArray(value)) return value.slice();
    if (typeof value === 'string') return value.split('');
    if (value instanceof PyTuple) return value.items.slice();
    if (value instanceof PySet) return value.items.slice();
    if (value instanceof PyDict) return value.entries.map(function (entry) { return entry.key; });
    if (value instanceof PyDictView) return value.items();
    if (value instanceof RangeValue) return value.toArray();
    throw makeError('TypeError', 'object is not iterable',
      '这个值不能用于 for 循环、解包或 list()/tuple() 转换。',
      '可以用 range()、列表、字符串、元组、字典或集合。', line);
  };

  Interpreter.prototype.lenValue = function (value, line) {
    if (Array.isArray(value)) return value.length;
    if (typeof value === 'string') return value.length;
    if (value instanceof PyTuple) return value.items.length;
    if (value instanceof PyDict) return value.entries.length;
    if (value instanceof PySet) return value.items.length;
    if (value instanceof PyDictView) return value.length();
    if (value instanceof RangeValue) return value.length();
    throwType(line, 'object has no len()',
      '这个值没有长度。len() 可以用在列表、字符串、元组、字典、集合、range 上。');
  };

  Interpreter.prototype.evaluateCallArguments = function (node, line) {
    var args = [];
    var kwargs = {};
    for (var i = 0; i < node.args.length; i++) {
      var argNode = node.args[i];
      if (argNode.type === 'Starred') {
        var expanded = this.toIterable(this.evaluate(argNode.value), line);
        for (var s = 0; s < expanded.length; s++) args.push(expanded[s]);
      } else {
        args.push(this.evaluate(argNode));
      }
    }
    for (var k = 0; k < node.kwargs.length; k++) {
      var keyword = node.kwargs[k];
      if (hasOwn(kwargs, keyword.name)) {
        throw makeError('TypeError', 'multiple values for keyword argument ' + keyword.name,
          '关键字参数 ' + keyword.name + ' 写重复了。', '', line);
      }
      kwargs[keyword.name] = this.evaluate(keyword.value);
    }
    for (var w = 0; w < node.spreadKwargs.length; w++) {
      var spread = this.evaluate(node.spreadKwargs[w]);
      if (!(spread instanceof PyDict)) {
        throwType(line, 'argument after ** must be a mapping',
          '** 后面需要是一个字典。');
      }
      for (var e = 0; e < spread.entries.length; e++) {
        var entry = spread.entries[e];
        if (typeof entry.key !== 'string') {
          throwType(line, 'keywords must be strings',
            '** 展开的字典里，键必须是字符串。');
        }
        if (hasOwn(kwargs, entry.key)) {
          throw makeError('TypeError', 'multiple values for keyword argument ' + entry.key,
            '关键字参数 ' + entry.key + ' 写重复了。', '', line);
        }
        kwargs[entry.key] = entry.value;
      }
    }
    return { args: args, kwargs: kwargs };
  };

  Interpreter.prototype.evaluateCall = function (node) {
    var line = node.line || this.currentLine;
    if (node.callee.type === 'Attribute') {
      var receiver = this.evaluate(node.callee.object);
      var callArguments = this.evaluateCallArguments(node, line);
      if (Array.isArray(receiver) || typeof receiver === 'string' ||
          receiver instanceof PyTuple || receiver instanceof PyDict ||
          receiver instanceof PySet || receiver instanceof RangeValue) {
        return this.callMethod(receiver, node.callee.name, callArguments.args, callArguments.kwargs, line);
      }
      var method = this.getAttribute(receiver, node.callee.name, line);
      return this.callValue(method, callArguments.args, callArguments.kwargs, line);
    }
    var callee = this.evaluate(node.callee);
    var argumentsObject = this.evaluateCallArguments(node, line);
    return this.callValue(callee, argumentsObject.args, argumentsObject.kwargs, line);
  };

  Interpreter.prototype.callValue = function (callee, args, kwargs, line) {
    if (callee instanceof PyBuiltin) {
      return callee.fn(this, args, kwargs, line);
    }
    if (callee instanceof PyBoundMethod) {
      return this.callFunction(
        callee.func,
        [callee.self].concat(args),
        kwargs,
        line,
        callee.self,
        callee.owner || callee.func.owner
      );
    }
    if (callee instanceof PyFunction) {
      return this.callFunction(callee, args, kwargs, line, null, callee.owner);
    }
    if (callee instanceof PyClass) {
      return this.instantiate(callee, args, kwargs, line);
    }
    throwType(line, 'object is not callable',
      '这个值不能像函数一样调用。', '检查一下函数名有没有写错。');
  };

  Interpreter.prototype.callFunction = function (func, args, kwargs, line, selfArg, owner) {
    if (this.callStack.length >= MAX_CALL_DEPTH) {
      throw makeError('RecursionError', 'maximum recursion depth exceeded',
        '递归调用太深了，先帮你停在这里。', '检查一下递归函数是不是缺少结束条件。', line);
    }

    var localEnv = new Map();
    localEnv.parentEnv = func.closure;
    var positional = args ? args.slice() : [];
    var keywordValues = kwargs || {};
    var usedKeywords = {};
    var params = func.params || [];
    var positionalParams = [];
    var keywordOnlyParams = [];
    var varargParam = null;
    var kwargParam = null;
    for (var i = 0; i < params.length; i++) {
      var param = params[i];
      if (param.kind === 'marker') continue;
      if (param.kind === 'pos') positionalParams.push(param);
      else if (param.kind === 'kwonly') keywordOnlyParams.push(param);
      else if (param.kind === 'vararg') varargParam = param;
      else if (param.kind === 'kwarg') kwargParam = param;
    }

    var positionalIndex = 0;
    for (var p = 0; p < positionalParams.length; p++) {
      var currentParam = positionalParams[p];
      var hasPositional = positionalIndex < positional.length;
      var hasKeyword = hasOwn(keywordValues, currentParam.name);
      if (hasPositional && hasKeyword) {
        throw makeError('TypeError', 'multiple values for argument ' + currentParam.name,
          '参数 ' + currentParam.name + ' 既按位置传了，又按关键字传了。', '', line);
      }
      if (hasPositional) {
        localEnv.set(currentParam.name, positional[positionalIndex]);
        positionalIndex += 1;
      } else if (hasKeyword) {
        localEnv.set(currentParam.name, keywordValues[currentParam.name]);
        usedKeywords[currentParam.name] = true;
      } else if (typeof currentParam.defaultValue !== 'undefined') {
        localEnv.set(currentParam.name, currentParam.defaultValue);
      } else {
        throw makeError('TypeError', 'missing required positional argument ' + currentParam.name,
          '函数 ' + func.name + ' 缺少参数 ' + currentParam.name + '。', '', line);
      }
    }

    if (varargParam) {
      localEnv.set(varargParam.name, new PyTuple(positional.slice(positionalIndex)));
      positionalIndex = positional.length;
    } else if (positionalIndex < positional.length) {
      throw makeError('TypeError', 'too many positional arguments',
        '函数 ' + func.name + ' 收到的参数太多了。', '', line);
    }

    for (var k = 0; k < keywordOnlyParams.length; k++) {
      var keyOnly = keywordOnlyParams[k];
      if (hasOwn(keywordValues, keyOnly.name)) {
        localEnv.set(keyOnly.name, keywordValues[keyOnly.name]);
        usedKeywords[keyOnly.name] = true;
      } else if (typeof keyOnly.defaultValue !== 'undefined') {
        localEnv.set(keyOnly.name, keyOnly.defaultValue);
      } else {
        throw makeError('TypeError', 'missing keyword-only argument ' + keyOnly.name,
          '函数 ' + func.name + ' 缺少关键字参数 ' + keyOnly.name + '。', '', line);
      }
    }

    var remainingKeywords = [];
    var keywordKeys = Object.keys(keywordValues);
    for (var q = 0; q < keywordKeys.length; q++) {
      if (!hasOwn(usedKeywords, keywordKeys[q])) remainingKeywords.push(keywordKeys[q]);
    }
    if (kwargParam) {
      var entries = [];
      for (var r = 0; r < remainingKeywords.length; r++) {
        entries.push({ key: remainingKeywords[r], value: keywordValues[remainingKeywords[r]] });
      }
      localEnv.set(kwargParam.name, new PyDict(entries));
    } else if (remainingKeywords.length) {
      throw makeError('TypeError', 'unexpected keyword argument ' + remainingKeywords[0],
        '函数 ' + func.name + ' 不支持参数 ' + remainingKeywords[0] + '。', '', line);
    }

    var previousEnv = this.env;
    var previousLine = this.currentLine;
    var previousLoopStack = this.loopStack;
    var previousBranchStack = this.branchStack;
    var previousLoopDepth = this.loopDepth;
    var previousInClassBody = this.inClassBody;
    this.env = localEnv;
    this.loopStack = [];
    this.branchStack = [];
    this.loopDepth = 0;
    this.inClassBody = false;
    var frame = {
      func: func,
      self: selfArg || null,
      owner: owner || func.owner || null
    };
    this.callStack.push(frame);
    var result = null;
    try {
      if (!func.isLambda) {
        this.pushStep({
          line: line,
          kind: 'call',
          description: '调用函数 ' + func.name + '(' + args.map(displayValue).join(', ') + ')。',
          changed: []
        });
        this.executeBlock(func.body);
      } else {
        result = this.evaluate(func.expression);
      }
    } catch (signal) {
      if (signal instanceof ControlSignal && signal.type === 'return') {
        result = signal.value;
      } else {
        throw signal;
      }
    } finally {
      this.callStack.pop();
      this.env = previousEnv;
      this.loopStack = previousLoopStack;
      this.branchStack = previousBranchStack;
      this.loopDepth = previousLoopDepth;
      this.inClassBody = previousInClassBody;
      this.currentLine = previousLine;
    }
    return typeof result === 'undefined' ? null : result;
  };

  Interpreter.prototype.formatPercent = function (template, value, line) {
    var result = '';
    var i = 0;
    while (i < template.length) {
      var ch = template.charAt(i);
      if (ch !== '%') {
        result += ch;
        i += 1;
        continue;
      }
      if (template.charAt(i + 1) === '%') {
        result += '%';
        i += 2;
        continue;
      }
      var match = /^%([-+0 ]?)(\d+)?(?:\.(\d+))?([sdf])/.exec(template.slice(i));
      if (!match) {
        throw makeError('ValueError', 'unsupported format character',
          '% 格式化暂时只支持 %s、%d、%f 这几种写法。', '', line);
      }
      var width = match[2] ? parseInt(match[2], 10) : 0;
      var precision = typeof match[3] !== 'undefined' ? parseInt(match[3], 10) : null;
      var spec = match[4];
      var text;
      if (spec === 's') {
        text = printString(value);
      } else {
        var numeric = value;
        if (numeric instanceof PyFloat) numeric = numeric.value;
        else if (typeof numeric === 'boolean') numeric = numeric ? 1 : 0;
        else if (typeof numeric === 'string') numeric = Number(numeric);
        if (typeof numeric !== 'number' || Number.isNaN(numeric)) {
          throw makeError('TypeError', 'a number is required',
            '%' + spec + ' 需要一个数字。', '', line);
        }
        if (spec === 'd') {
          if (!isFinite(numeric)) throw makeError('ValueError', 'cannot convert float infinity to integer',
            '无穷大不能格式化成整数。', '', line);
          text = String(Math.trunc(numeric));
        } else {
          var digits = precision === null ? 6 : precision;
          text = numeric.toFixed(digits);
        }
      }
      if (width > text.length) {
        var padCount = width - text.length;
        var padChar = match[1] === '0' ? '0' : ' ';
        text = new Array(padCount + 1).join(padChar) + text;
      }
      result += text;
      i += match[0].length;
    }
    return result;
  };

  Interpreter.prototype.executeImport = function (statement) {
    var modules = [];
    for (var i = 0; i < statement.imports.length; i++) {
      var item = statement.imports[i];
      var module = this.getModule(item.module, statement.line);
      this.env.set(item.alias || item.module, module);
      modules.push(item.alias ? item.module + '（命名为 ' + item.alias + '）' : item.module);
    }
    var description = modules.length === 1
      ? '导入模块 ' + modules[0] + '，可以使用里面的内容。'
      : '导入模块 ' + modules.join('、') + '，可以使用里面的内容。';
    this.pushStep({
      line: statement.line,
      kind: 'import',
      description: description,
      changed: []
    });
  };

  Interpreter.prototype.executeImportFrom = function (statement) {
    var module = this.getModule(statement.module, statement.line);
    var bound = [];
    if (statement.star) {
      var keys = [];
      module.attrs.forEach(function (value, name) {
        if (name.charAt(0) !== '_') keys.push(name);
      });
      for (var s = 0; s < keys.length; s++) {
        this.env.set(keys[s], module.attrs.get(keys[s]));
        bound.push(keys[s]);
      }
    } else {
      for (var i = 0; i < statement.names.length; i++) {
        var item = statement.names[i];
        if (!module.attrs.has(item.name)) {
          throw makeError('ImportError', 'cannot import name ' + item.name,
            '模块 ' + statement.module + ' 里没有 ' + item.name + '。',
            '检查一下名字有没有写错。', statement.line);
        }
        this.env.set(item.alias || item.name, module.attrs.get(item.name));
        bound.push(item.alias ? item.name + '（命名为 ' + item.alias + '）' : item.name);
      }
    }
    this.pushStep({
      line: statement.line,
      kind: 'import',
      description: '从 ' + statement.module + ' 导入 ' + bound.join('、') + '。',
      changed: []
    });
  };

  Interpreter.prototype.getModule = function (name, line) {
    if (hasOwn(this.moduleCache, name)) return this.moduleCache[name];
    var module = null;
    if (name === 'math') module = createMathModule();
    else if (name === 'random') module = createRandomModule(this);
    else if (name === 'keyword') module = createKeywordModule();
    if (!module) {
      throw makeError('ImportError', 'No module named ' + name,
        '演示版暂时还不支持导入模块 ' + name + '。',
        '目前可以导入 math、random 和 keyword。', line);
    }
    this.moduleCache[name] = module;
    return module;
  };

  Interpreter.prototype.getMRO = function (cls) {
    var result = [cls];
    var seen = [cls];
    var visit = function (current) {
      for (var i = 0; i < current.bases.length; i++) {
        var base = current.bases[i];
        if (seen.indexOf(base) < 0) {
          seen.push(base);
          result.push(base);
          visit(base);
        }
      }
    };
    visit(cls);
    return result;
  };

  Interpreter.prototype.findClassAttr = function (cls, name) {
    var mro = this.getMRO(cls);
    for (var i = 0; i < mro.length; i++) {
      if (mro[i].attrs.has(name)) {
        return { found: true, value: mro[i].attrs.get(name), owner: mro[i] };
      }
    }
    return { found: false, value: null, owner: null };
  };

  Interpreter.prototype.getAttribute = function (object, name, line) {
    if (object instanceof PyModule) {
      if (object.attrs.has(name)) return object.attrs.get(name);
      if (name === '__name__') return object.name;
      throw makeError('AttributeError', 'module has no attribute ' + name,
        '模块 ' + object.name + ' 里没有 ' + name + '。', '', line);
    }
    if (object instanceof PyClass) {
      if (name === '__name__') return object.name;
      var classAttr = this.findClassAttr(object, name);
      if (classAttr.found) return classAttr.value;
      throw makeError('AttributeError', 'class has no attribute ' + name,
        '类 ' + object.name + ' 没有属性 ' + name + '。', '', line);
    }
    if (object instanceof PyInstance) {
      if (name === '__class__') return object.cls;
      if (object.attrs.has(name)) return object.attrs.get(name);
      var instanceAttr = this.findClassAttr(object.cls, name);
      if (instanceAttr.found) {
        if (instanceAttr.value instanceof PyFunction) {
          return new PyBoundMethod(instanceAttr.value, object, instanceAttr.owner);
        }
        if (instanceAttr.value instanceof PyBuiltin) {
          var builtinAttr = instanceAttr.value;
          return new PyBuiltin(builtinAttr.name, function (interp, args, kwargs, callLine) {
            return builtinAttr.fn(interp, [object].concat(args), kwargs, callLine);
          });
        }
        return instanceAttr.value;
      }
      throw makeError('AttributeError', 'object has no attribute ' + name,
        '对象 ' + object.cls.name + ' 没有属性 ' + name + '。', '', line);
    }
    if (object instanceof PySuper) {
      var targetClass = object.self instanceof PyInstance ? object.self.cls : object.self;
      if (!(targetClass instanceof PyClass)) {
        throw makeError('TypeError', 'super() argument must be a class or instance',
          'super() 需要类或对象作为参数。', '', line);
      }
      var mro = this.getMRO(targetClass);
      var startIndex = mro.indexOf(object.cls);
      for (var i = startIndex + 1; i < mro.length; i++) {
        if (mro[i].attrs.has(name)) {
          var value = mro[i].attrs.get(name);
          if (value instanceof PyFunction && object.self instanceof PyInstance) {
            return new PyBoundMethod(value, object.self, mro[i]);
          }
          return value;
        }
      }
      throw makeError('AttributeError', 'super object has no attribute ' + name,
        '父类里没有属性 ' + name + '。', '', line);
    }
    if (object instanceof PyFunction) {
      if (name === '__name__') return object.name;
      throw makeError('AttributeError', 'function has no attribute ' + name,
        '函数没有属性 ' + name + '。', '', line);
    }
    if (Array.isArray(object) || typeof object === 'string' ||
        object instanceof PyTuple || object instanceof PyDict ||
        object instanceof PySet || object instanceof RangeValue) {
      var receiver = object;
      return new PyBuiltin(name, function (interp, args, kwargs, callLine) {
        return interp.callMethod(receiver, name, args, kwargs, callLine);
      });
    }
    throw makeError('AttributeError', 'object has no attribute ' + name,
      '这个值没有属性 ' + name + '。', '', line);
  };

  Interpreter.prototype.setAttributeValue = function (object, name, value, line) {
    if (object instanceof PyInstance) {
      object.attrs.set(name, value);
      return;
    }
    if (object instanceof PyClass) {
      if (name === '__name__') {
        throw makeError('TypeError', 'cannot set __name__',
          '不能修改类的 __name__。', '', line);
      }
      if (value instanceof PyFunction) value.owner = object;
      object.attrs.set(name, value);
      return;
    }
    if (object instanceof PyModule) {
      object.attrs.set(name, value);
      return;
    }
    throw makeError('AttributeError', 'cannot set attribute',
      '不能给 ' + valueType(object) + ' 设置属性。', '', line);
  };

  Interpreter.prototype.instantiate = function (cls, args, kwargs, line) {
    var instance = new PyInstance(cls);
    var found = this.findClassAttr(cls, '__init__');
    if (found.found) {
      var init = found.value;
      if (init instanceof PyFunction) {
        var result = this.callFunction(
          init,
          [instance].concat(args),
          kwargs,
          line,
          instance,
          found.owner || cls
        );
        if (result !== null && typeof result !== 'undefined') {
          throw makeError('TypeError', '__init__() should return None',
            '类的 __init__ 方法不应该返回非 None 的值。', '', line);
        }
      } else if (init instanceof PyBuiltin) {
        var builtinResult = init.fn(this, [instance].concat(args), kwargs, line);
        if (builtinResult !== null && typeof builtinResult !== 'undefined') {
          throw makeError('TypeError', '__init__() should return None',
            '类的 __init__ 方法不应该返回非 None 的值。', '', line);
        }
      } else {
        throwType(line, '__init__ is not callable', '类的 __init__ 不是一个可以调用的方法。');
      }
    } else if (args.length || Object.keys(kwargs || {}).length) {
      throw makeError('TypeError', cls.name + '() takes no arguments',
        '类 ' + cls.name + ' 没有定义 __init__，所以创建对象时不能传参数。', '', line);
    }
    return instance;
  };

  Interpreter.prototype.executeClassDef = function (statement) {
    var bases = [];
    for (var i = 0; i < statement.bases.length; i++) {
      var base = this.evaluate(statement.bases[i]);
      if (!(base instanceof PyClass)) {
        throw makeError('TypeError', 'bases must be classes',
          '继承的父类必须是一个类。', '', statement.line);
      }
      bases.push(base);
    }
    var outerEnv = this.env;
    var classEnv = new Map();
    classEnv.parentEnv = outerEnv;
    var previousInClass = this.inClassBody;
    this.env = classEnv;
    this.inClassBody = true;
    try {
      this.executeBlock(statement.body);
    } finally {
      this.env = outerEnv;
      this.inClassBody = previousInClass;
    }
    var cls = new PyClass(statement.name, bases, new Map());
    classEnv.forEach(function (value, name) {
      if (value instanceof PyFunction) value.owner = cls;
      cls.attrs.set(name, value);
    });
    outerEnv.set(statement.name, cls);
    this.pushStep({
      line: statement.line,
      kind: 'class',
      description: '定义类 ' + statement.name + '。',
      changed: [{
        name: statement.name,
        from: null,
        to: displayValue(cls),
        isNew: true
      }]
    });
  };

  Interpreter.prototype.randomNext = function () {
    this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  };

  Interpreter.prototype.makeRange = function (args, line) {
    if (args.length < 1 || args.length > 3) {
      throw makeError('TypeError', 'range expected 1 to 3 arguments',
        'range() 需要 1 到 3 个整数参数，现在给了 ' + args.length + ' 个。', '', line);
    }
    var numbers = [];
    for (var i = 0; i < args.length; i++) {
      if (typeof args[i] !== 'number' || !isIntegerNumber(args[i])) {
        throwType(line, 'range arguments must be integers',
          'range() 的参数必须是整数。');
      }
      numbers.push(args[i]);
    }
    var start = 0;
    var stop = 0;
    var step = 1;
    if (numbers.length === 1) {
      stop = numbers[0];
    } else if (numbers.length === 2) {
      start = numbers[0];
      stop = numbers[1];
    } else {
      start = numbers[0];
      stop = numbers[1];
      step = numbers[2];
    }
    if (step === 0) {
      throw makeError('ValueError', 'range() arg 3 must not be zero',
        'range() 的步长不能是 0。', '', line);
    }
    var range = new RangeValue(start, stop, step);
    if (range.length() > this.maxLoopIterations) {
      throw makeError('RuntimeError', 'range too long',
        'range() 生成的序列太长了，演示版最多支持 ' + this.maxLoopIterations + ' 个数字。', '', line);
    }
    return range;
  };

  /** 创建一个数字参数检查器。 */
  function numericArgument(interp, value, line, name) {
    if (!isNumericLike(value)) {
      throw makeError('TypeError', 'must be real number',
        name + '() 的参数需要是数字，现在给的是 ' + valueType(value) + '。', '', line);
    }
    return numericLikeValue(value);
  }

  function integerArgument(interp, value, line, name) {
    if (typeof value !== 'number' || !isIntegerNumber(value)) {
      throw makeError('TypeError', 'must be integer',
        name + '() 的参数需要是整数。', '', line);
    }
    return value;
  }

  function createMathModule() {
    var attrs = new Map();
    attrs.set('pi', new PyFloat(Math.PI));
    attrs.set('e', new PyFloat(Math.E));
    attrs.set('tau', new PyFloat(Math.PI * 2));
    attrs.set('inf', new PyFloat(Infinity));
    attrs.set('nan', new PyFloat(NaN));

    function add(name, fn) {
      attrs.set(name, new PyBuiltin(name, fn));
    }

    function unaryFloat(name, fn, domainCheck) {
      add(name, function (interp, args, kwargs, line) {
        interp.checkKeywordNames(kwargs, [], line);
        interp.requireArgCount(name, args, 1, line);
        var value = numericArgument(interp, args[0], line, name);
        var result = fn(value);
        if (Number.isNaN(result) || (domainCheck && !domainCheck(value))) {
          throw makeError('ValueError', 'math domain error',
            '传给 ' + name + '() 的数字不在可以计算的范围内。', '', line);
        }
        return new PyFloat(result);
      });
    }

    function unaryInt(name, fn) {
      add(name, function (interp, args, kwargs, line) {
        interp.checkKeywordNames(kwargs, [], line);
        interp.requireArgCount(name, args, 1, line);
        var value = numericArgument(interp, args[0], line, name);
        return fn(value);
      });
    }

    unaryFloat('sqrt', function (value) { return Math.sqrt(value); }, function (value) { return value >= 0; });
    unaryFloat('fabs', function (value) { return Math.abs(value); });
    unaryFloat('sin', Math.sin);
    unaryFloat('cos', Math.cos);
    unaryFloat('tan', Math.tan);
    unaryFloat('asin', Math.asin, function (value) { return value >= -1 && value <= 1; });
    unaryFloat('acos', Math.acos, function (value) { return value >= -1 && value <= 1; });
    unaryFloat('atan', Math.atan);
    unaryFloat('sinh', Math.sinh);
    unaryFloat('cosh', Math.cosh);
    unaryFloat('tanh', Math.tanh);
    unaryFloat('exp', Math.exp);
    unaryFloat('log10', Math.log10, function (value) { return value > 0; });
    unaryFloat('log2', Math.log2, function (value) { return value > 0; });
    unaryFloat('log', Math.log, function (value) { return value > 0; });
    unaryFloat('degrees', function (value) { return value * 180 / Math.PI; });
    unaryFloat('radians', function (value) { return value * Math.PI / 180; });
    unaryInt('floor', Math.floor);
    unaryInt('ceil', Math.ceil);
    unaryInt('trunc', Math.trunc);

    add('pow', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('pow', args, 2, line);
      var a = numericArgument(interp, args[0], line, 'pow');
      var b = numericArgument(interp, args[1], line, 'pow');
      var result = Math.pow(a, b);
      if (Number.isNaN(result)) {
        throw makeError('ValueError', 'math domain error',
          'math.pow() 的参数不在可以计算的范围内。', '', line);
      }
      return new PyFloat(result);
    });

    add('log', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length < 1 || args.length > 2) {
        throw makeError('TypeError', 'log expected 1 or 2 arguments',
          'log() 需要 1 个或 2 个参数。', '', line);
      }
      var value = numericArgument(interp, args[0], line, 'log');
      if (value <= 0) {
        throw makeError('ValueError', 'math domain error',
          'log() 的参数必须大于 0。', '', line);
      }
      if (args.length === 2) {
        var base = numericArgument(interp, args[1], line, 'log');
        if (base <= 0 || base === 1) {
          throw makeError('ValueError', 'math domain error',
            'log() 的底数必须大于 0 且不能等于 1。', '', line);
        }
        return new PyFloat(Math.log(value) / Math.log(base));
      }
      return new PyFloat(Math.log(value));
    });

    add('atan2', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('atan2', args, 2, line);
      return new PyFloat(Math.atan2(
        numericArgument(interp, args[0], line, 'atan2'),
        numericArgument(interp, args[1], line, 'atan2')
      ));
    });

    add('hypot', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (!args.length) {
        throw makeError('TypeError', 'hypot expected at least 1 argument',
          'hypot() 至少需要 1 个参数。', '', line);
      }
      var sum = 0;
      for (var i = 0; i < args.length; i++) {
        var value = numericArgument(interp, args[i], line, 'hypot');
        sum += value * value;
      }
      return new PyFloat(Math.sqrt(sum));
    });

    add('factorial', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('factorial', args, 1, line);
      var value = args[0];
      if (typeof value !== 'number' || !isIntegerNumber(value) || value < 0) {
        throw makeError('ValueError', 'factorial() only accepts integral values',
          'factorial() 需要一个非负整数。', '', line);
      }
      if (value > 170) {
        throw makeError('OverflowError', 'factorial result too large',
          '阶乘结果太大了，演示版算不出来。', '', line);
      }
      var result = 1;
      for (var i = 2; i <= value; i++) result *= i;
      return result;
    });

    add('gcd', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      var result = 0;
      for (var i = 0; i < args.length; i++) {
        var value = integerArgument(interp, args[i], line, 'gcd');
        var a = Math.abs(result);
        var b = Math.abs(value);
        while (b) {
          var temp = a % b;
          a = b;
          b = temp;
        }
        result = a;
      }
      return result;
    });

    add('isnan', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('isnan', args, 1, line);
      return Number.isNaN(numericArgument(interp, args[0], line, 'isnan'));
    });

    add('isinf', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('isinf', args, 1, line);
      var value = numericArgument(interp, args[0], line, 'isinf');
      return value === Infinity || value === -Infinity;
    });

    add('isfinite', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('isfinite', args, 1, line);
      return isFinite(numericArgument(interp, args[0], line, 'isfinite'));
    });

    add('isclose', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, ['rel_tol', 'abs_tol'], line);
      if (args.length !== 2) {
        throw makeError('TypeError', 'isclose expected 2 arguments',
          'isclose() 需要 2 个位置参数。', '', line);
      }
      var a = numericArgument(interp, args[0], line, 'isclose');
      var b = numericArgument(interp, args[1], line, 'isclose');
      var relTol = hasOwn(kwargs, 'rel_tol') ? numericArgument(interp, kwargs.rel_tol, line, 'isclose') : 1e-09;
      var absTol = hasOwn(kwargs, 'abs_tol') ? numericArgument(interp, kwargs.abs_tol, line, 'isclose') : 0;
      return Math.abs(a - b) <= Math.max(relTol * Math.max(Math.abs(a), Math.abs(b)), absTol);
    });

    add('comb', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('comb', args, 2, line);
      var n = integerArgument(interp, args[0], line, 'comb');
      var k = integerArgument(interp, args[1], line, 'comb');
      if (n < 0 || k < 0) {
        throw makeError('ValueError', 'comb() arguments must be non-negative',
          'comb() 的参数不能是负数。', '', line);
      }
      if (k > n) return 0;
      var result = 1;
      for (var i = 1; i <= k; i++) result = result * (n - k + i) / i;
      return Math.round(result);
    });

    return new PyModule('math', attrs);
  }

  function pythonSeedValue(value) {
    if (typeof value === 'number' && isIntegerNumber(value)) return value >>> 0;
    if (value instanceof PyFloat) return Math.trunc(value.value) >>> 0;
    if (typeof value === 'string') {
      var hash = 2166136261;
      for (var i = 0; i < value.length; i++) {
        hash ^= value.charCodeAt(i);
        hash = Math.imul(hash, 16777619) >>> 0;
      }
      return hash;
    }
    return 123456789;
  }

  function randomNextFromState(state) {
    state.value = (Math.imul(state.value, 1664525) + 1013904223) >>> 0;
    return state.value / 4294967296;
  }

  function createRandomModule(interp) {
    var attrs = new Map();
    function add(name, fn) {
      attrs.set(name, new PyBuiltin(name, fn));
    }

    add('random', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('random', args, 0, line);
      return new PyFloat(current.randomNext());
    });

    add('seed', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      if (args.length > 1) {
        throw makeError('TypeError', 'seed expected at most 1 argument',
          'seed() 最多需要 1 个参数。', '', line);
      }
      current.randomState = args.length ? pythonSeedValue(args[0]) : 123456789;
      return null;
    });

    add('randint', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('randint', args, 2, line);
      var a = integerArgument(current, args[0], line, 'randint');
      var b = integerArgument(current, args[1], line, 'randint');
      if (a > b) {
        throw makeError('ValueError', 'empty range for randint()',
          'randint() 的第一个参数不能大于第二个参数。', '', line);
      }
      return a + Math.floor(current.randomNext() * (b - a + 1));
    });

    add('randrange', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      if (args.length < 1 || args.length > 3) {
        throw makeError('TypeError', 'randrange expected 1 to 3 arguments',
          'randrange() 需要 1 到 3 个整数参数。', '', line);
      }
      var start = 0;
      var stop = 0;
      var step = 1;
      if (args.length === 1) {
        stop = integerArgument(current, args[0], line, 'randrange');
      } else if (args.length === 2) {
        start = integerArgument(current, args[0], line, 'randrange');
        stop = integerArgument(current, args[1], line, 'randrange');
      } else {
        start = integerArgument(current, args[0], line, 'randrange');
        stop = integerArgument(current, args[1], line, 'randrange');
        step = integerArgument(current, args[2], line, 'randrange');
      }
      if (step === 0) {
        throw makeError('ValueError', 'zero step for randrange()',
          'randrange() 的步长不能是 0。', '', line);
      }
      var count = 0;
      if (step > 0) {
        if (start < stop) count = Math.ceil((stop - start) / step);
      } else if (start > stop) {
        count = Math.ceil((stop - start) / step);
      }
      if (count <= 0) {
        throw makeError('ValueError', 'empty range for randrange()',
          'randrange() 的范围里没有数字。', '', line);
      }
      var index = Math.floor(current.randomNext() * count);
      return start + index * step;
    });

    add('choice', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('choice', args, 1, line);
      var items = current.toIterable(args[0], line);
      if (!items.length) {
        throw makeError('IndexError', 'cannot choose from an empty sequence',
          '不能从空序列里随机选一个元素。', '', line);
      }
      return items[Math.floor(current.randomNext() * items.length)];
    });

    add('shuffle', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('shuffle', args, 1, line);
      if (!Array.isArray(args[0])) {
        throwType(line, 'shuffle expects a list', 'shuffle() 只能打乱列表。');
      }
      var list = args[0];
      for (var i = list.length - 1; i > 0; i--) {
        var j = Math.floor(current.randomNext() * (i + 1));
        var temp = list[i];
        list[i] = list[j];
        list[j] = temp;
      }
      return null;
    });

    add('uniform', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('uniform', args, 2, line);
      var a = numericArgument(current, args[0], line, 'uniform');
      var b = numericArgument(current, args[1], line, 'uniform');
      return new PyFloat(a + (b - a) * current.randomNext());
    });

    add('sample', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('sample', args, 2, line);
      var items = current.toIterable(args[0], line);
      var k = integerArgument(current, args[1], line, 'sample');
      if (k < 0 || k > items.length) {
        throw makeError('ValueError', 'sample larger than population',
          'sample() 要取的数量不能超过序列长度。', '', line);
      }
      var pool = items.slice();
      var result = [];
      for (var i = 0; i < k; i++) {
        var j = i + Math.floor(current.randomNext() * (pool.length - i));
        var temp = pool[i];
        pool[i] = pool[j];
        pool[j] = temp;
        result.push(pool[i]);
      }
      return result;
    });

    // random.Random(seed)：独立的有状态随机数对象，便于演示“模块名.类名(...)”。
    var randomClass = new PyClass('Random', [], new Map());
    randomClass.attrs.set('__init__', new PyBuiltin('__init__', function (current, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      if (args.length > 2) {
        throw makeError('TypeError', 'Random expected at most 1 argument',
          'random.Random() 最多需要 1 个种子参数。', '', line);
      }
      var instance = args[0];
      instance._visualRandomState = { value: args.length > 1 ? pythonSeedValue(args[1]) : 123456789 };
      return null;
    }));
    function addRandomMethod(name, fn) {
      randomClass.attrs.set(name, new PyBuiltin(name, function (current, args, kwargs, line) {
        if (!args.length) {
          throwType(line, name + ' needs a random instance', '这个方法需要通过 random.Random() 创建的对象来调用。');
        }
        return fn(current, args[0], args.slice(1), kwargs, line);
      }));
    }
    addRandomMethod('seed', function (current, self, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      if (args.length > 1) {
        throw makeError('TypeError', 'seed expected at most 1 argument',
          'seed() 最多需要 1 个参数。', '', line);
      }
      self._visualRandomState = { value: args.length ? pythonSeedValue(args[0]) : 123456789 };
      return null;
    });
    addRandomMethod('random', function (current, self, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('random', args, 0, line);
      return new PyFloat(randomNextFromState(self._visualRandomState));
    });
    addRandomMethod('randint', function (current, self, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('randint', args, 2, line);
      var a = integerArgument(current, args[0], line, 'randint');
      var b = integerArgument(current, args[1], line, 'randint');
      if (a > b) {
        throw makeError('ValueError', 'empty range for randint()',
          'randint() 的第一个参数不能大于第二个参数。', '', line);
      }
      return a + Math.floor(randomNextFromState(self._visualRandomState) * (b - a + 1));
    });
    addRandomMethod('uniform', function (current, self, args, kwargs, line) {
      current.checkKeywordNames(kwargs, [], line);
      current.requireArgCount('uniform', args, 2, line);
      var a = numericArgument(current, args[0], line, 'uniform');
      var b = numericArgument(current, args[1], line, 'uniform');
      return new PyFloat(a + (b - a) * randomNextFromState(self._visualRandomState));
    });
    attrs.set('Random', randomClass);

    return new PyModule('random', attrs);
  }

  function createKeywordModule() {
    var attrs = new Map();
    attrs.set('kwlist', PYTHON_KEYWORDS.slice());
    attrs.set('iskeyword', new PyBuiltin('iskeyword', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('iskeyword', args, 1, line);
      if (typeof args[0] !== 'string') {
        throwType(line, 'iskeyword() expects a string', 'iskeyword() 需要一个字符串参数。');
      }
      return PYTHON_KEYWORDS.indexOf(args[0]) >= 0;
    }));
    return new PyModule('keyword', attrs);
  }

  function isCallableValue(value) {
    return value instanceof PyFunction || value instanceof PyBuiltin ||
      value instanceof PyBoundMethod || value instanceof PyClass;
  }

  function normalizeBounds(length, startValue, endValue, line) {
    var start = startValue === null || typeof startValue === 'undefined' ? 0 : startValue;
    var end = endValue === null || typeof endValue === 'undefined' ? length : endValue;
    if (typeof start !== 'number' || !isIntegerNumber(start) ||
        typeof end !== 'number' || !isIntegerNumber(end)) {
      throwType(line, 'slice indices must be integers', '开始和结束位置必须是整数。');
    }
    if (start < 0) start += length;
    if (end < 0) end += length;
    start = Math.max(0, Math.min(length, start));
    end = Math.max(0, Math.min(length, end));
    return { start: start, end: end };
  }

  function setFromIterable(interp, value, line, name) {
    if (value instanceof PySet) return value;
    var items = interp.toIterable(value, line);
    var set = new PySet();
    for (var i = 0; i < items.length; i++) {
      if (!isHashable(items[i])) {
        throwType(line, 'unhashable type', name + '() 里的元素必须可以放进集合。');
      }
      set.add(items[i]);
    }
    return set;
  }

  Interpreter.prototype.requireArgRange = function (name, args, min, max, line) {
    if (args.length < min || args.length > max) {
      var expected = min === max ? min : min + ' 到 ' + max;
      throw makeError('TypeError', 'wrong number of arguments',
        name + '() 需要 ' + expected + ' 个参数，现在给了 ' + args.length + ' 个。', '', line);
    }
  };

  Interpreter.prototype.sortValues = function (items, keyFn, reverse, line) {
    var interp = this;
    var decorated = [];
    for (var i = 0; i < items.length; i++) {
      var key = keyFn ? this.callValue(keyFn, [items[i]], {}, line) : items[i];
      decorated.push({ item: items[i], key: key, index: i });
    }
    decorated.sort(function (left, right) {
      var comparison = 0;
      if (!valuesEqual(left.key, right.key)) {
        if (interp.compareValues(left.key, right.key, '<', line)) comparison = -1;
        else if (interp.compareValues(left.key, right.key, '>', line)) comparison = 1;
      }
      if (comparison === 0) return left.index - right.index;
      return reverse ? -comparison : comparison;
    });
    return decorated.map(function (entry) { return entry.item; });
  };

  Interpreter.prototype.callMethod = function (receiver, name, args, kwargs, line) {
    if (Array.isArray(receiver)) return this.callListMethod(receiver, name, args, kwargs, line);
    if (typeof receiver === 'string') return this.callStringMethod(receiver, name, args, kwargs, line);
    if (receiver instanceof PyTuple) return this.callTupleMethod(receiver, name, args, kwargs, line);
    if (receiver instanceof PyDict) return this.callDictMethod(receiver, name, args, kwargs, line);
    if (receiver instanceof PySet) return this.callSetMethod(receiver, name, args, kwargs, line);
    throw makeError('AttributeError', 'object has no method ' + name,
      '只有列表、字符串、元组、字典和集合可以调用方法。', '', line);
  };

  Interpreter.prototype.callListMethod = function (list, name, args, kwargs, line) {
    var self = this;
    if (name === 'append') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('append', args, 1, line);
      list.push(args[0]);
      return null;
    }
    if (name === 'pop') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange('pop', args, 0, 1, line);
      if (!list.length) {
        throw makeError('IndexError', 'pop from empty list',
          '列表是空的，不能 pop。', '', line);
      }
      var popIndex = args.length ? args[0] : list.length - 1;
      if (typeof popIndex !== 'number' || !isIntegerNumber(popIndex)) {
        throwType(line, 'pop index must be integer', 'pop() 的下标必须是整数。');
      }
      if (popIndex < 0) popIndex += list.length;
      if (popIndex < 0 || popIndex >= list.length) {
        throw makeError('IndexError', 'pop index out of range',
          'pop() 的下标 ' + args[0] + ' 超出了列表长度。', '', line);
      }
      return list.splice(popIndex, 1)[0];
    }
    if (name === 'insert') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('insert', args, 2, line);
      if (typeof args[0] !== 'number' || !isIntegerNumber(args[0])) {
        throwType(line, 'insert index must be integer', 'insert() 的下标必须是整数。');
      }
      var insertIndex = args[0];
      if (insertIndex < 0) insertIndex += list.length;
      if (insertIndex < 0) insertIndex = 0;
      if (insertIndex > list.length) insertIndex = list.length;
      list.splice(insertIndex, 0, args[1]);
      return null;
    }
    if (name === 'remove') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('remove', args, 1, line);
      for (var i = 0; i < list.length; i++) {
        if (valuesEqual(list[i], args[0])) {
          list.splice(i, 1);
          return null;
        }
      }
      throw makeError('ValueError', 'list.remove(x): x not in list',
        '列表里没有要删除的元素 ' + displayValue(args[0]) + '。', '', line);
    }
    if (name === 'clear') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('clear', args, 0, line);
      list.length = 0;
      return null;
    }
    if (name === 'reverse') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('reverse', args, 0, line);
      list.reverse();
      return null;
    }
    if (name === 'extend') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('extend', args, 1, line);
      var extended = this.toIterable(args[0], line);
      for (var e = 0; e < extended.length; e++) list.push(extended[e]);
      return null;
    }
    if (name === 'count') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('count', args, 1, line);
      var count = 0;
      for (var c = 0; c < list.length; c++) {
        if (valuesEqual(list[c], args[0])) count += 1;
      }
      return count;
    }
    if (name === 'index') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange('index', args, 1, 3, line);
      var bounds = normalizeBounds(list.length, args[1], args[2], line);
      for (var k = bounds.start; k < bounds.end; k++) {
        if (valuesEqual(list[k], args[0])) return k;
      }
      throw makeError('ValueError', 'value is not in list',
        '列表里没有找到元素 ' + displayValue(args[0]) + '。', '', line);
    }
    if (name === 'copy') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('copy', args, 0, line);
      return list.slice();
    }
    if (name === 'sort') {
      if (args.length) {
        throw makeError('TypeError', 'sort() takes no positional arguments',
          'sort() 不接收位置参数，要排序的值直接写在列表里。', '', line);
      }
      this.checkKeywordNames(kwargs, ['key', 'reverse'], line);
      var keyFn = hasOwn(kwargs, 'key') ? kwargs.key : null;
      if (keyFn !== null && !isCallableValue(keyFn)) {
        throwType(line, 'key must be callable', 'sort() 的 key 参数需要是一个函数。');
      }
      var reverse = hasOwn(kwargs, 'reverse') ? !isFalsy(kwargs.reverse) : false;
      var sorted = this.sortValues(list, keyFn, reverse, line);
      list.length = 0;
      for (var s = 0; s < sorted.length; s++) list.push(sorted[s]);
      return null;
    }
    throw makeError('AttributeError', 'list has no method ' + name,
      '列表没有方法 ' + name + '。', '', line);
  };

  function stripCharacters(text, chars, left, right) {
    var start = 0;
    var end = text.length;
    if (left) {
      while (start < end && (chars === null ? /\s/.test(text.charAt(start)) : chars.indexOf(text.charAt(start)) >= 0)) {
        start += 1;
      }
    }
    if (right) {
      while (end > start && (chars === null ? /\s/.test(text.charAt(end - 1)) : chars.indexOf(text.charAt(end - 1)) >= 0)) {
        end -= 1;
      }
    }
    return text.slice(start, end);
  }

  function countStringOccurrences(text, sub, start, end) {
    if (!sub) return end - start + 1;
    var count = 0;
    var position = start;
    while (position <= end - sub.length) {
      var index = text.indexOf(sub, position);
      if (index < 0 || index + sub.length > end) break;
      count += 1;
      position = index + sub.length;
    }
    return count;
  }

  Interpreter.prototype.callStringMethod = function (text, name, args, kwargs, line) {
    if (name === 'upper' || name === 'lower' || name === 'title' || name === 'capitalize') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount(name, args, 0, line);
      if (name === 'upper') return text.toUpperCase();
      if (name === 'lower') return text.toLowerCase();
      if (name === 'capitalize') return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
      return text.replace(/\w\S*/g, function (word) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      });
    }
    if (name === 'strip' || name === 'lstrip' || name === 'rstrip') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange(name, args, 0, 1, line);
      var chars = null;
      if (args.length) {
        if (typeof args[0] !== 'string') {
          throwType(line, 'strip arg must be string', name + '() 的参数需要是字符串。');
        }
        chars = args[0];
      }
      return stripCharacters(text, chars, name !== 'rstrip', name !== 'lstrip');
    }
    if (name === 'find' || name === 'index') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange(name, args, 1, 3, line);
      if (typeof args[0] !== 'string') {
        throwType(line, name + '() argument must be str', name + '() 的第一个参数需要是字符串。');
      }
      var bounds = normalizeBounds(text.length, args[1], args[2], line);
      var found = bounds.start > bounds.end ? -1 : text.indexOf(args[0], bounds.start);
      if (found >= 0 && found + args[0].length > bounds.end) found = -1;
      if (name === 'index' && found < 0) {
        throw makeError('ValueError', 'substring not found',
          '字符串里没有找到 ' + quoteString(args[0]) + '。', '', line);
      }
      return found;
    }
    if (name === 'replace') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange('replace', args, 2, 3, line);
      if (typeof args[0] !== 'string' || typeof args[1] !== 'string') {
        throwType(line, 'replace() arguments must be str', 'replace() 的前两个参数需要是字符串。');
      }
      if (args[0] === '') {
        throw makeError('ValueError', 'empty old value',
          'replace() 要替换的字符串不能是空的。', '', line);
      }
      var limit = -1;
      if (args.length === 3) {
        if (typeof args[2] !== 'number' || !isIntegerNumber(args[2])) {
          throwType(line, 'replace count must be integer', 'replace() 的第三个参数必须是整数。');
        }
        limit = args[2];
      }
      if (limit === 0) return text;
      if (limit < 0) return text.split(args[0]).join(args[1]);
      var result = '';
      var position2 = 0;
      var replaced = 0;
      while (replaced < limit) {
        var index = text.indexOf(args[0], position2);
        if (index < 0) break;
        result += text.slice(position2, index) + args[1];
        position2 = index + args[0].length;
        replaced += 1;
      }
      result += text.slice(position2);
      return result;
    }
    if (name === 'split') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange('split', args, 0, 1, line);
      if (!args.length || args[0] === null) {
        var trimmed = text.trim();
        return trimmed ? trimmed.split(/\s+/) : [];
      }
      if (typeof args[0] !== 'string') {
        throwType(line, 'split separator must be str', 'split() 的分隔符需要是字符串。');
      }
      if (args[0] === '') {
        throw makeError('ValueError', 'empty separator',
          'split() 的分隔符不能是空字符串。', '', line);
      }
      return text.split(args[0]);
    }
    if (name === 'join') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('join', args, 1, line);
      var items = this.toIterable(args[0], line);
      var strings = [];
      for (var j = 0; j < items.length; j++) {
        if (typeof items[j] !== 'string') {
          throwType(line, 'sequence item must be str',
            'join() 连接的内容必须全是字符串。');
        }
        strings.push(items[j]);
      }
      return strings.join(text);
    }
    if (name === 'startswith' || name === 'endswith') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange(name, args, 1, 3, line);
      var prefixes = [];
      if (typeof args[0] === 'string') prefixes.push(args[0]);
      else if (args[0] instanceof PyTuple) {
        for (var p = 0; p < args[0].items.length; p++) {
          if (typeof args[0].items[p] !== 'string') {
            throwType(line, name + '() tuple must contain str', name + '() 的元组里必须都是字符串。');
          }
          prefixes.push(args[0].items[p]);
        }
      } else {
        throwType(line, name + '() first arg must be str or tuple', name + '() 的第一个参数需要是字符串或字符串元组。');
      }
      var segmentBounds = normalizeBounds(text.length, args[1], args[2], line);
      var segment = text.slice(segmentBounds.start, segmentBounds.end);
      for (var q = 0; q < prefixes.length; q++) {
        if (name === 'startswith') {
          if (segment.indexOf(prefixes[q]) === 0) return true;
        } else if (!prefixes[q].length || segment.slice(-prefixes[q].length) === prefixes[q]) {
          return true;
        }
      }
      return false;
    }
    if (name === 'count') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange('count', args, 1, 3, line);
      if (typeof args[0] !== 'string') {
        throwType(line, 'count() argument must be str', 'count() 的第一个参数需要是字符串。');
      }
      var countBounds = normalizeBounds(text.length, args[1], args[2], line);
      return countStringOccurrences(text, args[0], countBounds.start, countBounds.end);
    }
    if (name === 'isalpha' || name === 'isdigit' || name === 'isspace' || name === 'isupper' || name === 'islower') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount(name, args, 0, line);
      if (!text.length) return false;
      if (name === 'isalpha') return /^[A-Za-z\u4e00-\u9fff]+$/.test(text);
      if (name === 'isdigit') return /^\d+$/.test(text);
      if (name === 'isspace') return /^\s+$/.test(text);
      if (name === 'isupper') return text.toUpperCase() === text && text.toLowerCase() !== text;
      return text.toLowerCase() === text && text.toUpperCase() !== text;
    }
    if (name === 'swapcase') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('swapcase', args, 0, line);
      var swapped = '';
      for (var s = 0; s < text.length; s++) {
        var ch = text.charAt(s);
        swapped += ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase();
      }
      return swapped;
    }
    throw makeError('AttributeError', 'str has no method ' + name,
      '字符串没有方法 ' + name + '。', '', line);
  };

  Interpreter.prototype.callTupleMethod = function (tuple, name, args, kwargs, line) {
    this.checkKeywordNames(kwargs, [], line);
    if (name === 'count') {
      this.requireArgCount('count', args, 1, line);
      var count = 0;
      for (var i = 0; i < tuple.items.length; i++) {
        if (valuesEqual(tuple.items[i], args[0])) count += 1;
      }
      return count;
    }
    if (name === 'index') {
      this.requireArgRange('index', args, 1, 3, line);
      var bounds = normalizeBounds(tuple.items.length, args[1], args[2], line);
      for (var j = bounds.start; j < bounds.end; j++) {
        if (valuesEqual(tuple.items[j], args[0])) return j;
      }
      throw makeError('ValueError', 'tuple.index(x): x not in tuple',
        '元组里没有找到元素 ' + displayValue(args[0]) + '。', '', line);
    }
    throw makeError('AttributeError', 'tuple has no method ' + name,
      '元组没有方法 ' + name + '。', '', line);
  };

  Interpreter.prototype.callDictMethod = function (dict, name, args, kwargs, line) {
    if (name === 'get') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange('get', args, 1, 2, line);
      if (!isHashable(args[0])) throwType(line, 'unhashable type', '字典的键必须是可哈希的值。');
      if (dict.hasKey(args[0])) return dict.get(args[0]);
      return args.length === 2 ? args[1] : null;
    }
    if (name === 'keys' || name === 'values' || name === 'items') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount(name, args, 0, line);
      return new PyDictView(name, dict);
    }
    if (name === 'pop') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange('pop', args, 1, 2, line);
      if (!isHashable(args[0])) throwType(line, 'unhashable type', '字典的键必须是可哈希的值。');
      if (dict.hasKey(args[0])) {
        var value = dict.get(args[0]);
        dict.remove(args[0]);
        return value;
      }
      if (args.length === 2) return args[1];
      throw makeError('KeyError', 'key not found',
        '字典里没有键 ' + displayValue(args[0]) + '。', '', line);
    }
    if (name === 'update') {
      this.requireArgRange('update', args, 0, 1, line);
      if (args.length) {
        var other = args[0];
        if (other instanceof PyDict) {
          for (var i = 0; i < other.entries.length; i++) {
            dict.set(other.entries[i].key, other.entries[i].value);
          }
        } else {
          var pairs = this.toIterable(other, line);
          for (var j = 0; j < pairs.length; j++) {
            var pair = pairs[j];
            var pairItems = null;
            if (Array.isArray(pair)) pairItems = pair;
            else if (pair instanceof PyTuple) pairItems = pair.items;
            else {
              throwType(line, 'cannot convert dictionary update sequence element',
                'update() 需要字典，或者由「键, 值」组成的序列。');
            }
            if (pairItems.length !== 2) {
              throw makeError('ValueError', 'dictionary update sequence element has length ' + pairItems.length,
                'update() 里的每一项都必须是「键, 值」两个元素。', '', line);
            }
            if (!isHashable(pairItems[0])) throwType(line, 'unhashable type', '字典的键必须是可哈希的值。');
            dict.set(pairItems[0], pairItems[1]);
          }
        }
      }
      var keys = Object.keys(kwargs || {});
      for (var k = 0; k < keys.length; k++) dict.set(keys[k], kwargs[keys[k]]);
      return null;
    }
    if (name === 'clear') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('clear', args, 0, line);
      dict.entries.length = 0;
      return null;
    }
    if (name === 'setdefault') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgRange('setdefault', args, 1, 2, line);
      if (!isHashable(args[0])) throwType(line, 'unhashable type', '字典的键必须是可哈希的值。');
      if (dict.hasKey(args[0])) return dict.get(args[0]);
      var defaultValue = args.length === 2 ? args[1] : null;
      dict.set(args[0], defaultValue);
      return defaultValue;
    }
    if (name === 'copy') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('copy', args, 0, line);
      var copy = new PyDict();
      for (var c = 0; c < dict.entries.length; c++) {
        copy.entries.push({ key: dict.entries[c].key, value: dict.entries[c].value });
      }
      return copy;
    }
    if (name === 'popitem') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('popitem', args, 0, line);
      if (!dict.entries.length) {
        throw makeError('KeyError', 'popitem(): dictionary is empty',
          '字典是空的，不能 popitem。', '', line);
      }
      var last = dict.entries.pop();
      return new PyTuple([last.key, last.value]);
    }
    throw makeError('AttributeError', 'dict has no method ' + name,
      '字典没有方法 ' + name + '。', '', line);
  };

  Interpreter.prototype.callSetMethod = function (set, name, args, kwargs, line) {
    if (name === 'add') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('add', args, 1, line);
      if (!isHashable(args[0])) throwType(line, 'unhashable type', '集合里不能放列表、字典或集合。');
      set.add(args[0]);
      return null;
    }
    if (name === 'remove' || name === 'discard') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount(name, args, 1, line);
      if (!isHashable(args[0])) throwType(line, 'unhashable type', '集合里不能放列表、字典或集合。');
      if (!set.remove(args[0]) && name === 'remove') {
        throw makeError('KeyError', 'key not found',
          '集合里没有元素 ' + displayValue(args[0]) + '。', '', line);
      }
      return null;
    }
    if (name === 'update') {
      this.checkKeywordNames(kwargs, [], line);
      for (var i = 0; i < args.length; i++) {
        var items = this.toIterable(args[i], line);
        for (var j = 0; j < items.length; j++) {
          if (!isHashable(items[j])) throwType(line, 'unhashable type', '集合里不能放列表、字典或集合。');
          set.add(items[j]);
        }
      }
      return null;
    }
    if (name === 'union') {
      this.checkKeywordNames(kwargs, [], line);
      var union = new PySet(set.items.slice());
      for (var u = 0; u < args.length; u++) {
        var unionItems = this.toIterable(args[u], line);
        for (var u2 = 0; u2 < unionItems.length; u2++) {
          if (!isHashable(unionItems[u2])) throwType(line, 'unhashable type', '集合里不能放列表、字典或集合。');
          union.add(unionItems[u2]);
        }
      }
      return union;
    }
    if (name === 'intersection') {
      this.checkKeywordNames(kwargs, [], line);
      var others = [];
      for (var k = 0; k < args.length; k++) others.push(setFromIterable(this, args[k], line, 'intersection'));
      var intersection = new PySet();
      for (var m = 0; m < set.items.length; m++) {
        var keep = true;
        for (var n = 0; n < others.length; n++) {
          if (!others[n].has(set.items[m])) { keep = false; break; }
        }
        if (keep) intersection.add(set.items[m]);
      }
      return intersection;
    }
    if (name === 'difference') {
      this.checkKeywordNames(kwargs, [], line);
      var excluded = [];
      for (var d = 0; d < args.length; d++) excluded.push(setFromIterable(this, args[d], line, 'difference'));
      var difference = new PySet();
      for (var e = 0; e < set.items.length; e++) {
        var remove = false;
        for (var f = 0; f < excluded.length; f++) {
          if (excluded[f].has(set.items[e])) { remove = true; break; }
        }
        if (!remove) difference.add(set.items[e]);
      }
      return difference;
    }
    if (name === 'symmetric_difference') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('symmetric_difference', args, 1, line);
      var other = setFromIterable(this, args[0], line, 'symmetric_difference');
      var symmetric = new PySet();
      for (var s = 0; s < set.items.length; s++) {
        if (!other.has(set.items[s])) symmetric.add(set.items[s]);
      }
      for (var t = 0; t < other.items.length; t++) {
        if (!set.has(other.items[t])) symmetric.add(other.items[t]);
      }
      return symmetric;
    }
    if (name === 'issubset') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('issubset', args, 1, line);
      var subsetOther = setFromIterable(this, args[0], line, 'issubset');
      for (var p = 0; p < set.items.length; p++) {
        if (!subsetOther.has(set.items[p])) return false;
      }
      return true;
    }
    if (name === 'issuperset') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('issuperset', args, 1, line);
      var supersetOther = setFromIterable(this, args[0], line, 'issuperset');
      for (var q = 0; q < supersetOther.items.length; q++) {
        if (!set.has(supersetOther.items[q])) return false;
      }
      return true;
    }
    if (name === 'isdisjoint') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('isdisjoint', args, 1, line);
      var disjointOther = setFromIterable(this, args[0], line, 'isdisjoint');
      for (var r = 0; r < set.items.length; r++) {
        if (disjointOther.has(set.items[r])) return false;
      }
      return true;
    }
    if (name === 'copy') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('copy', args, 0, line);
      return new PySet(set.items.slice());
    }
    if (name === 'clear') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('clear', args, 0, line);
      set.items.length = 0;
      return null;
    }
    if (name === 'pop') {
      this.checkKeywordNames(kwargs, [], line);
      this.requireArgCount('pop', args, 0, line);
      if (!set.items.length) {
        throw makeError('KeyError', 'pop from an empty set',
          '集合是空的，不能 pop。', '', line);
      }
      return set.items.pop();
    }
    throw makeError('AttributeError', 'set has no method ' + name,
      '集合没有方法 ' + name + '。', '', line);
  };

  function roundHalfEven(value) {
    var floorValue = Math.floor(value);
    var difference = value - floorValue;
    if (difference < 0.5) return floorValue;
    if (difference > 0.5) return floorValue + 1;
    return Math.abs(floorValue % 2) === 1 ? floorValue + 1 : floorValue;
  }

  Interpreter.prototype.minMaxValue = function (name, args, kwargs, line, isMax) {
    this.checkKeywordNames(kwargs, ['key', 'default'], line);
    if (!args.length) {
      throw makeError('TypeError', name + ' expected at least 1 argument',
        name + '() 至少需要 1 个参数。', '', line);
    }
    var keyFn = hasOwn(kwargs, 'key') ? kwargs.key : null;
    if (keyFn !== null && !isCallableValue(keyFn)) {
      throw makeError('TypeError', 'key must be callable',
        name + '() 的 key 参数需要是一个函数。', '', line);
    }
    var items;
    if (args.length === 1) {
      items = this.toIterable(args[0], line);
      if (!items.length) {
        if (hasOwn(kwargs, 'default')) return kwargs.default;
        throw makeError('ValueError', name + '() arg is an empty sequence',
          name + '() 的参数是空序列，取不到最值。', '', line);
      }
    } else {
      if (hasOwn(kwargs, 'default')) {
        throw makeError('TypeError', 'Cannot specify a default for ' + name + '() with multiple positional arguments',
          name + '() 同时写了多个位置参数和 default，这是不允许的。', '', line);
      }
      items = args;
    }
    var best = items[0];
    var bestKey = keyFn ? this.callValue(keyFn, [best], {}, line) : best;
    for (var i = 1; i < items.length; i++) {
      var key = keyFn ? this.callValue(keyFn, [items[i]], {}, line) : items[i];
      var better = isMax
        ? this.compareValues(key, bestKey, '>', line)
        : this.compareValues(key, bestKey, '<', line);
      if (better) {
        best = items[i];
        bestKey = key;
      }
    }
    return best;
  };

  function createBuiltins() {
    var map = new Map();

    function add(name, fn) {
      map.set(name, new PyBuiltin(name, fn));
    }

    add('print', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, ['sep', 'end'], line);
      var separator = hasOwn(kwargs, 'sep') ? kwargs.sep : ' ';
      var ending = hasOwn(kwargs, 'end') ? kwargs.end : '\n';
      if (typeof separator !== 'string' || typeof ending !== 'string') {
        throw makeError('TypeError', 'sep and end must be strings',
          'print() 的 sep 和 end 参数必须是字符串。', '', line);
      }
      var pieces = [];
      for (var i = 0; i < args.length; i++) pieces.push(printString(args[i]));
      interp.addOutput(pieces.join(separator) + ending);
      return null;
    });

    add('input', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length > 1) {
        throw makeError('TypeError', 'Wrong argument count',
          'input() 最多接受一个提示文字。',
          '例如：input()，或者 input("请输入年龄：")。', line);
      }
      if (interp.inputIndex >= interp.sampleInputs.length) {
        throw makeError('RuntimeError', 'No sample input',
          'input() 需要示例输入，但代码里还没有提供。',
          '在代码最上面写一行 # 输入示例：18，再运行。', line);
      }
      return interp.sampleInputs[interp.inputIndex++];
    });

    add('len', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('len', args, 1, line);
      return interp.lenValue(args[0], line);
    });

    add('range', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      return interp.makeRange(args, line);
    });

    add('int', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, ['base'], line);
      if (args.length === 0) return 0;
      if (args.length > 2) {
        throw makeError('TypeError', 'int() takes at most 2 arguments',
          'int() 最多接受 2 个参数。', '', line);
      }
      var value = args[0];
      var base;
      if (args.length === 2) {
        if (hasOwn(kwargs, 'base')) {
          throw makeError('TypeError', 'multiple values for argument base',
            'int() 的 base 参数写了两次。', '', line);
        }
        base = args[1];
      } else if (hasOwn(kwargs, 'base')) {
        base = kwargs.base;
      }
      if (typeof base !== 'undefined' && base !== null) {
        if (typeof base !== 'number' || !isIntegerNumber(base) || base < 2 || base > 36) {
          throw makeError('ValueError', 'int() base must be >= 2 and <= 36',
            'int() 的 base 参数必须在 2 到 36 之间。', '', line);
        }
        if (typeof value !== 'string') {
          throwType(line, 'int() can\'t convert non-string with explicit base',
            '指定了 base 时，int() 的第一个参数必须是字符串。');
        }
        var text = value.trim();
        var sign = 1;
        if (text.charAt(0) === '+' || text.charAt(0) === '-') {
          if (text.charAt(0) === '-') sign = -1;
          text = text.slice(1);
        }
        if (!text) {
          throw makeError('ValueError', 'invalid literal for int()',
            'int() 不能把这个字符串转换成整数。', '', line);
        }
        var lower = text.toLowerCase();
        if (lower.indexOf('0x') === 0 && base === 16) lower = lower.slice(2);
        else if (lower.indexOf('0o') === 0 && base === 8) lower = lower.slice(2);
        else if (lower.indexOf('0b') === 0 && base === 2) lower = lower.slice(2);
        var digits = '0123456789abcdefghijklmnopqrstuvwxyz';
        var total = 0;
        for (var d = 0; d < lower.length; d++) {
          var digit = digits.indexOf(lower.charAt(d));
          if (digit < 0 || digit >= base) {
            throw makeError('ValueError', 'invalid literal for int()',
              'int() 不能把这个字符串转换成整数。', '', line);
          }
          total = total * base + digit;
        }
        return sign * total;
      }
      if (typeof value === 'boolean') return value ? 1 : 0;
      if (value instanceof PyFloat) return Math.trunc(value.value);
      if (typeof value === 'number') return Math.trunc(value);
      if (typeof value === 'string') {
        var trimmed = value.trim();
        if (!/^[+-]?\d+$/.test(trimmed)) {
          throw makeError('ValueError', 'invalid literal for int()',
            'int() 不能把 ' + quoteString(value) + ' 转换成整数。', '', line);
        }
        return parseInt(trimmed, 10);
      }
      throwType(line, 'int() argument must be a string or a number',
        'int() 只能转换字符串、数字或布尔值。');
    });

    add('float', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length === 0) return new PyFloat(0);
      if (args.length > 1) {
        throw makeError('TypeError', 'float() takes at most 1 argument',
          'float() 最多接受 1 个参数。', '', line);
      }
      var value = args[0];
      if (typeof value === 'boolean') return new PyFloat(value ? 1 : 0);
      if (value instanceof PyFloat) return new PyFloat(value.value);
      if (typeof value === 'number') return new PyFloat(value);
      if (typeof value === 'string') {
        var text = value.trim();
        if (!text) {
          throw makeError('ValueError', 'could not convert string to float',
            'float() 不能把空字符串转换成小数。', '', line);
        }
        var lower = text.toLowerCase();
        if (lower === 'nan' || lower === '+nan' || lower === '-nan') return new PyFloat(NaN);
        if (lower === 'inf' || lower === '+inf' || lower === 'infinity' || lower === '+infinity') {
          return new PyFloat(Infinity);
        }
        if (lower === '-inf' || lower === '-infinity') return new PyFloat(-Infinity);
        var parsed = Number(text);
        if (isNaN(parsed)) {
          throw makeError('ValueError', 'could not convert string to float',
            'float() 不能把 ' + quoteString(value) + ' 转换成小数。', '', line);
        }
        return new PyFloat(parsed);
      }
      throwType(line, 'float() argument must be a string or a number',
        'float() 只能转换字符串、数字或布尔值。');
    });

    add('str', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length === 0) return '';
      if (args.length > 1) {
        throw makeError('TypeError', 'str() takes at most 1 argument',
          'str() 最多接受 1 个参数。', '', line);
      }
      return printString(args[0]);
    });

    add('bool', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length === 0) return false;
      if (args.length > 1) {
        throw makeError('TypeError', 'bool() takes at most 1 argument',
          'bool() 最多接受 1 个参数。', '', line);
      }
      return !isFalsy(args[0]);
    });

    add('abs', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('abs', args, 1, line);
      if (!isNumericLike(args[0])) {
        throwType(line, 'bad operand type for abs()',
          'abs() 的参数需要是数字。');
      }
      if (args[0] instanceof PyFloat) return new PyFloat(Math.abs(args[0].value));
      return Math.abs(numericLikeValue(args[0]));
    });

    add('round', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, ['ndigits'], line);
      if (args.length < 1 || args.length > 2) {
        throw makeError('TypeError', 'round() takes 1 or 2 arguments',
          'round() 需要 1 个或 2 个参数。', '', line);
      }
      var value = args[0];
      if (!isNumericLike(value)) {
        throwType(line, 'type must be number', 'round() 的参数需要是数字。');
      }
      var digits;
      var digitsProvided = false;
      if (args.length === 2) {
        digits = args[1];
        digitsProvided = true;
        if (hasOwn(kwargs, 'ndigits')) {
          throw makeError('TypeError', 'multiple values for argument ndigits',
            'round() 的 ndigits 参数写了两次。', '', line);
        }
      } else if (hasOwn(kwargs, 'ndigits')) {
        digits = kwargs.ndigits;
        digitsProvided = true;
      }
      var number = numericLikeValue(value);
      if (!digitsProvided || digits === null || typeof digits === 'undefined') {
        if (!isFinite(number)) {
          throw makeError('ValueError', 'cannot convert float to integer',
            '无穷大或 NaN 不能转换成整数。', '', line);
        }
        return roundHalfEven(number);
      }
      if (typeof digits !== 'number' || !isIntegerNumber(digits)) {
        throwType(line, 'ndigits must be integer', 'round() 的 ndigits 参数必须是整数。');
      }
      if (value instanceof PyFloat) {
        if (!isFinite(number)) return new PyFloat(number);
        var factor = Math.pow(10, digits);
        return new PyFloat(roundHalfEven(number * factor) / factor);
      }
      if (digits >= 0) return Math.trunc(number);
      var negativeFactor = Math.pow(10, -digits);
      return roundHalfEven(number / negativeFactor) * negativeFactor;
    });

    add('pow', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length < 2 || args.length > 3) {
        throw makeError('TypeError', 'pow() takes 2 or 3 arguments',
          'pow() 需要 2 个或 3 个参数。', '', line);
      }
      if (args.length === 2) {
        if (!isNumericLike(args[0]) || !isNumericLike(args[1])) {
          throwType(line, 'pow() arguments must be numbers', 'pow() 的参数需要是数字。');
        }
        return interp.applyBinary('**', args[0], args[1], line);
      }
      if (typeof args[0] !== 'number' || typeof args[1] !== 'number' || typeof args[2] !== 'number' ||
          !isIntegerNumber(args[0]) || !isIntegerNumber(args[1]) || !isIntegerNumber(args[2])) {
        throwType(line, 'pow() 3rd argument requires integers', '带三个参数的 pow() 只能使用整数。');
      }
      var base = args[0];
      var exponent = args[1];
      var modulus = args[2];
      if (modulus === 0) {
        throw makeError('ValueError', 'pow() 3rd argument cannot be 0',
          'pow() 的第三个参数不能是 0。', '', line);
      }
      if (exponent < 0) {
        throw makeError('ValueError', 'negative exponent with modulus is not supported',
          '演示版暂不支持带取模的负数次幂。', '', line);
      }
      var result = 1 % modulus;
      var currentBase = ((base % modulus) + modulus) % modulus;
      var currentExponent = exponent;
      while (currentExponent > 0) {
        if (currentExponent % 2 === 1) result = (result * currentBase) % modulus;
        currentBase = (currentBase * currentBase) % modulus;
        currentExponent = Math.floor(currentExponent / 2);
      }
      return result;
    });

    add('sum', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, ['start'], line);
      if (args.length < 1 || args.length > 2) {
        throw makeError('TypeError', 'sum() takes 1 or 2 arguments',
          'sum() 需要 1 个或 2 个参数。', '', line);
      }
      var start = 0;
      if (args.length === 2) {
        start = args[1];
        if (hasOwn(kwargs, 'start')) {
          throw makeError('TypeError', 'multiple values for argument start',
            'sum() 的 start 参数写了两次。', '', line);
        }
      } else if (hasOwn(kwargs, 'start')) {
        start = kwargs.start;
      }
      if (!isNumericLike(start)) {
        throwType(line, 'sum() start must be a number',
          'sum() 的 start 参数需要是数字。');
      }
      var items = interp.toIterable(args[0], line);
      var total = start;
      for (var i = 0; i < items.length; i++) {
        if (!isNumericLike(items[i])) {
          throwType(line, 'unsupported operand type for sum()',
            'sum() 只能累加数字。');
        }
        total = interp.applyBinary('+', total, items[i], line);
      }
      return total;
    });

    add('max', function (interp, args, kwargs, line) {
      return interp.minMaxValue('max', args, kwargs, line, true);
    });

    add('min', function (interp, args, kwargs, line) {
      return interp.minMaxValue('min', args, kwargs, line, false);
    });

    add('list', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length > 1) {
        throw makeError('TypeError', 'list() takes at most 1 argument',
          'list() 最多接受 1 个参数。', '', line);
      }
      if (!args.length) return [];
      return interp.toIterable(args[0], line);
    });

    add('tuple', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length > 1) {
        throw makeError('TypeError', 'tuple() takes at most 1 argument',
          'tuple() 最多接受 1 个参数。', '', line);
      }
      if (!args.length) return new PyTuple([]);
      if (args[0] instanceof PyTuple) return args[0];
      return new PyTuple(interp.toIterable(args[0], line));
    });

    add('dict', function (interp, args, kwargs, line) {
      if (args.length > 1) {
        throw makeError('TypeError', 'dict expected at most 1 argument',
          'dict() 最多接受 1 个位置参数。', '', line);
      }
      var result = new PyDict();
      if (args.length) {
        var other = args[0];
        if (other instanceof PyDict) {
          for (var i = 0; i < other.entries.length; i++) {
            result.entries.push({ key: other.entries[i].key, value: other.entries[i].value });
          }
        } else {
          var pairs = interp.toIterable(other, line);
          for (var j = 0; j < pairs.length; j++) {
            var pair = pairs[j];
            var pairItems;
            if (Array.isArray(pair)) pairItems = pair;
            else if (pair instanceof PyTuple) pairItems = pair.items;
            else {
              try {
                pairItems = interp.toIterable(pair, line);
              } catch (error) {
                if (!isPyVizError(error)) throw error;
                throwType(line, 'cannot convert dictionary update sequence element',
                  'dict() 需要「键, 值」成对出现的序列。');
              }
            }
            if (pairItems.length !== 2) {
              throw makeError('ValueError', 'dictionary update sequence element has length ' + pairItems.length,
                'dict() 里的每一项都必须是「键, 值」两个元素。', '', line);
            }
            if (!isHashable(pairItems[0])) {
              throwType(line, 'unhashable type', '字典的键必须是可哈希的值。');
            }
            result.set(pairItems[0], pairItems[1]);
          }
        }
      }
      var keys = Object.keys(kwargs || {});
      for (var k = 0; k < keys.length; k++) result.set(keys[k], kwargs[keys[k]]);
      return result;
    });

    add('set', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length > 1) {
        throw makeError('TypeError', 'set expected at most 1 argument',
          'set() 最多接受 1 个参数。', '', line);
      }
      if (!args.length) return new PySet();
      if (args[0] instanceof PySet) return new PySet(args[0].items.slice());
      return setFromIterable(interp, args[0], line, 'set');
    });

    add('sorted', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, ['key', 'reverse'], line);
      interp.requireArgCount('sorted', args, 1, line);
      var keyFn = hasOwn(kwargs, 'key') ? kwargs.key : null;
      if (keyFn !== null && !isCallableValue(keyFn)) {
        throwType(line, 'key must be callable', 'sorted() 的 key 参数需要是一个函数。');
      }
      var reverse = hasOwn(kwargs, 'reverse') ? !isFalsy(kwargs.reverse) : false;
      var items = interp.toIterable(args[0], line);
      return interp.sortValues(items, keyFn, reverse, line);
    });

    add('reversed', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('reversed', args, 1, line);
      return interp.toIterable(args[0], line).reverse();
    });

    add('zip', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (!args.length) return [];
      var iterables = [];
      var shortest = Infinity;
      for (var i = 0; i < args.length; i++) {
        var items = interp.toIterable(args[i], line);
        iterables.push(items);
        if (items.length < shortest) shortest = items.length;
      }
      var result = [];
      for (var index = 0; index < shortest; index++) {
        var tupleItems = [];
        for (var j = 0; j < iterables.length; j++) tupleItems.push(iterables[j][index]);
        result.push(new PyTuple(tupleItems));
      }
      return result;
    });

    add('enumerate', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, ['start'], line);
      if (args.length < 1 || args.length > 2) {
        throw makeError('TypeError', 'enumerate() takes 1 or 2 arguments',
          'enumerate() 需要 1 个或 2 个参数。', '', line);
      }
      var start = 0;
      if (args.length === 2) {
        start = args[1];
        if (hasOwn(kwargs, 'start')) {
          throw makeError('TypeError', 'multiple values for argument start',
            'enumerate() 的 start 参数写了两次。', '', line);
        }
      } else if (hasOwn(kwargs, 'start')) {
        start = kwargs.start;
      }
      if (typeof start !== 'number' || !isIntegerNumber(start)) {
        throwType(line, 'start must be integer', 'enumerate() 的 start 必须是整数。');
      }
      var items = interp.toIterable(args[0], line);
      var result = [];
      for (var i = 0; i < items.length; i++) {
        result.push(new PyTuple([start + i, items[i]]));
      }
      return result;
    });

    add('map', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length < 2) {
        throw makeError('TypeError', 'map() must have at least two arguments',
          'map() 至少需要 2 个参数：函数和可迭代对象。', '', line);
      }
      if (!isCallableValue(args[0])) {
        throwType(line, 'map() first argument must be callable',
          'map() 的第一个参数需要是一个函数。');
      }
      var iterables = [];
      var shortest = Infinity;
      for (var i = 1; i < args.length; i++) {
        var items = interp.toIterable(args[i], line);
        iterables.push(items);
        if (items.length < shortest) shortest = items.length;
      }
      var result = [];
      for (var index = 0; index < shortest; index++) {
        var callArgs = [];
        for (var j = 0; j < iterables.length; j++) callArgs.push(iterables[j][index]);
        result.push(interp.callValue(args[0], callArgs, {}, line));
      }
      return result;
    });

    add('filter', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('filter', args, 2, line);
      if (args[0] !== null && !isCallableValue(args[0])) {
        throwType(line, 'filter() first argument must be callable or None',
          'filter() 的第一个参数需要是函数，或者 None。');
      }
      var items = interp.toIterable(args[1], line);
      var result = [];
      for (var i = 0; i < items.length; i++) {
        var keep = args[0] === null
          ? !isFalsy(items[i])
          : !isFalsy(interp.callValue(args[0], [items[i]], {}, line));
        if (keep) result.push(items[i]);
      }
      return result;
    });

    add('any', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('any', args, 1, line);
      var items = interp.toIterable(args[0], line);
      for (var i = 0; i < items.length; i++) {
        if (!isFalsy(items[i])) return true;
      }
      return false;
    });

    add('all', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      interp.requireArgCount('all', args, 1, line);
      var items = interp.toIterable(args[0], line);
      for (var i = 0; i < items.length; i++) {
        if (isFalsy(items[i])) return false;
      }
      return true;
    });

    map.set('object', new PyClass('object', [], new Map()));

    add('super', function (interp, args, kwargs, line) {
      interp.checkKeywordNames(kwargs, [], line);
      if (args.length === 0) {
        var frame = null;
        for (var i = interp.callStack.length - 1; i >= 0; i--) {
          if (interp.callStack[i].owner) {
            frame = interp.callStack[i];
            break;
          }
        }
        if (!frame || !frame.self) {
          throw makeError('RuntimeError', 'super(): no arguments',
            '不带参数的 super() 只能写在类的方法里面。', '', line);
        }
        return new PySuper(frame.self, frame.owner);
      }
      if (args.length === 2) {
        if (!(args[0] instanceof PyClass)) {
          throwType(line, 'super() argument 1 must be a class',
            'super() 的第一个参数需要是一个类。');
        }
        if (!(args[1] instanceof PyInstance) && !(args[1] instanceof PyClass)) {
          throwType(line, 'super() argument 2 must be an object or class',
            'super() 的第二个参数需要是对象或类。');
        }
        return new PySuper(args[1], args[0]);
      }
      throw makeError('TypeError', 'super() takes 0 or 2 arguments',
        'super() 需要 0 个或 2 个参数。', '', line);
    });

    return map;
  }

  return {
    version: VERSION,
    run: function (source, options) {
      var code = String(source == null ? '' : source).replace(/\r\n?/g, '\n');
      var program;
      try {
        var lexer = new Lexer(code);
        var tokens = lexer.tokenize();
        var parser = new Parser(tokens, code);
        program = parser.parse();
      } catch (error) {
        return {
          ok: false,
          version: VERSION,
          code: code,
          steps: [],
          loops: [],
          output: '',
          error: normalizeError(error),
          finalVariables: [],
          meta: {
            lineCount: code.split('\n').length,
            stepCount: 0
          }
        };
      }
      var interpreter = new Interpreter(program, code, options);
      return interpreter.run();
    },
    displayValue: displayValue,
    typeLabel: typeLabel,
    supported: [
      '变量与赋值',
      '算术与比较运算',
      'if / elif / else',
      'for / while / break / continue',
      '列表与索引',
      'print / len / range / int / str',
      '元组、字典、集合',
      '下标与属性赋值、增量赋值',
      'in / not in / 条件表达式',
      '列表、字典、集合推导式',
      '函数、默认参数、return、递归',
      '*args / **kwargs 与函数调用解包',
      'lambda、map / filter / sorted / zip / enumerate',
      'import math / random / keyword',
      'from ... import ...（含 as 别名）',
      '类、__init__、继承、super()、类属性'
    ]
  };
});
