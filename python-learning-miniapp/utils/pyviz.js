/*
 * pyviz.js — a tiny, deterministic Python subset interpreter for teaching.
 *
 * It does not execute arbitrary JavaScript and does not need a Python runtime.
 * The interpreter records a JSON-friendly trace after every meaningful step so
 * a UI can play the program back like a video.
 *
 * Supported subset:
 *   variables, numbers, strings, booleans, None, lists
 *   arithmetic / comparison / boolean operators
 *   assignment, augmented assignment
 *   if / elif / else, for ... in range()/list/str, while, break, continue, pass
 *   assignment/compound statements with semicolons
 *   print() with sep/end keyword arguments, max/min/list/input stubs
 *   list / string indexing and slicing, common list/string methods
 *   input() returns sample values from lines like: # 输入示例：18
 *   list / string indexing
 *
 * This file is UMD: it can be loaded by a browser <script> tag, required by
 * Node.js for tests, or copied into a WeChat Mini Program utils folder.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PyViz = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '1.1.0';
  var MAX_STEPS = 600;
  var MAX_LOOP_ITERATIONS = 120;
  var MAX_LIST_ITEMS = 100;
  var MAX_OUTPUT_LENGTH = 8000;

  var ASSIGN_OPS = {
    '=': null,
    '+=': '+',
    '-=': '-',
    '*=': '*',
    '/=': '/',
    '//=': '//',
    '%=': '%',
    '**=': '**'
  };

  var COMPARE_OPS = ['==', '!=', '<', '<=', '>', '>='];

  var TYPE_LABELS = {
    int: '整数',
    float: '小数',
    str: '字符串',
    bool: '布尔值',
    list: '列表',
    none: '空值'
  };

  function makeError(name, message, friendly, hint, line, col) {
    var error = new Error(message);
    error.name = name;
    error.friendly = friendly || message;
    error.hint = hint || '';
    error.line = line || 1;
    error.col = col || 0;
    error.isPyViz = true;
    return error;
  }

  function normalizeError(error) {
    if (error && error.isPyViz) {
      return {
        type: error.name || 'Error',
        line: error.line || 1,
        col: error.col || 0,
        friendly: error.friendly || error.message,
        hint: error.hint || '',
        raw: error.message || ''
      };
    }
    return {
      type: 'InternalError',
      line: error && error.line ? error.line : 1,
      col: 0,
      friendly: '运行器遇到了一点问题，暂时无法继续。',
      hint: '可以把这段代码反馈给课程维护者。',
      raw: error && error.message ? String(error.message) : 'Unknown error'
    };
  }

  function valueType(value) {
    if (value === null || value === undefined) return 'none';
    if (typeof value === 'boolean') return 'bool';
    if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
    if (typeof value === 'string') return 'str';
    if (Array.isArray(value)) return 'list';
    return 'unknown';
  }

  function cloneValue(value) {
    if (Array.isArray(value)) return value.map(cloneValue);
    return value;
  }

  function quoteString(value) {
    return "'" + String(value)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\t/g, '\\t') + "'";
  }

  // How a value appears inside the variable inspector.
  function displayValue(value) {
    if (value === null || value === undefined) return 'None';
    if (typeof value === 'boolean') return value ? 'True' : 'False';
    if (typeof value === 'number') {
      if (Number.isNaN(value)) return 'nan';
      if (!Number.isFinite(value)) return value > 0 ? 'inf' : '-inf';
      return String(value);
    }
    if (typeof value === 'string') return quoteString(value);
    if (Array.isArray(value)) return '[' + value.map(displayValue).join(', ') + ']';
    return String(value);
  }

  // How print() renders a value: strings lose their quotes, lists keep them.
  function printString(value) {
    if (value === null || value === undefined) return 'None';
    if (typeof value === 'boolean') return value ? 'True' : 'False';
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return '[' + value.map(displayValue).join(', ') + ']';
    return displayValue(value);
  }

  function isFalsy(value) {
    if (value === null || value === undefined || value === false) return true;
    if (value === 0) return true;
    if (value === '') return true;
    if (Array.isArray(value) && value.length === 0) return true;
    return false;
  }

  function valuesEqual(left, right) {
    if (Array.isArray(left) || Array.isArray(right)) {
      if (!Array.isArray(left) || !Array.isArray(right)) return false;
      if (left.length !== right.length) return false;
      for (var i = 0; i < left.length; i += 1) {
        if (!valuesEqual(left[i], right[i])) return false;
      }
      return true;
    }
    return left === right;
  }

  function cleanSourceLine(line) {
    return String(line || '')
      .replace(/^\s+/, '')
      .replace(/\s+#.*$/, '')
      .replace(/\s*:\s*$/, '')
      .trim();
  }

  // (1) Treat human-authored sample inputs as deterministic input() values.
  function collectSampleInputs(source) {
    var values = [];
    String(source || '').split('\n').forEach(function (line) {
      var match = line.match(/^\s*#\s*(?:输入示例|输入|input)\s*[:：]\s*(.*?)\s*$/i);
      if (match) values.push(match[1]);
    });
    return values;
  }

  // (2) A tiny stand-in for the `keyword` module, just enough for lessons.
  function makeKeywordModule() {
    return {
      __module: 'keyword',
      kwlist: [
        'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await',
        'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except',
        'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is',
        'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try',
        'while', 'with', 'yield'
      ]
    };
  }

  // -------------------------------------------------------------------------
  // Lexer
  // -------------------------------------------------------------------------

  function Lexer(source) {
    this.source = String(source == null ? '' : source).replace(/\r\n?/g, '\n');
    this.lines = this.source.split('\n');
    this.tokens = [];
    this.indents = [0];
    this.lineNumber = 1;
  }

  Lexer.prototype.error = function (message, friendly, hint, line, col) {
    throw makeError('SyntaxError', message, friendly, hint, line || this.lineNumber, col || 0);
  };

  Lexer.prototype.emit = function (type, value, line, col) {
    this.tokens.push({ type: type, value: value, line: line, col: col || 0 });
  };

  Lexer.prototype.measureIndent = function (raw) {
    var col = 0;
    var index = 0;
    while (index < raw.length && (raw[index] === ' ' || raw[index] === '\t')) {
      col += raw[index] === '\t' ? 4 : 1;
      index += 1;
    }
    return { indent: col, start: index };
  };

  Lexer.prototype.tokenize = function () {
    for (var i = 0; i < this.lines.length; i += 1) {
      var raw = this.lines[i];
      var measured = this.measureIndent(raw);
      var start = measured.start;
      var indent = measured.indent;
      var lineNo = i + 1;

      // Blank lines and whole-line comments never affect Python indentation.
      if (start >= raw.length || raw[start] === '#') continue;

      if (indent > this.indents[this.indents.length - 1]) {
        this.indents.push(indent);
        this.emit('INDENT', null, lineNo, 0);
      } else if (indent < this.indents[this.indents.length - 1]) {
        while (indent < this.indents[this.indents.length - 1]) {
          this.indents.pop();
          this.emit('DEDENT', null, lineNo, 0);
        }
        if (indent !== this.indents[this.indents.length - 1]) {
          this.error(
            'Indentation does not match any outer level',
            '缩进没有和上面的代码对齐。',
            '同一层的代码要使用相同的缩进；Python 通常用 4 个空格。',
            lineNo,
            indent
          );
        }
      }

      this.scanLine(raw, start, lineNo);
      this.emit('NEWLINE', null, lineNo, raw.length);
    }

    var lastLine = Math.max(1, this.lines.length);
    while (this.indents.length > 1) {
      this.indents.pop();
      this.emit('DEDENT', null, lastLine, 0);
    }
    this.emit('EOF', null, lastLine, 0);
    return this.tokens;
  };

  Lexer.prototype.scanLine = function (raw, start, lineNo) {
    var i = start;
    while (i < raw.length) {
      var ch = raw[i];

      if (ch === ' ' || ch === '\t') {
        i += 1;
        continue;
      }

      if (ch === '#') break;

      // f-string：记录文本片段和 {表达式} 片段，交给解释器格式化。
      if ((ch === 'f' || ch === 'F') && (raw[i + 1] === '"' || raw[i + 1] === "'")) {
        var fquote = raw[i + 1];
        var fparts = [];
        var ftext = '';
        var fpos = i + 2;
        var fclosed = false;
        while (fpos < raw.length) {
          var fcurrent = raw[fpos];
          if (fcurrent === '\\') {
            var fnext = raw[fpos + 1];
            if (fnext === 'n') ftext += '\n';
            else if (fnext === 't') ftext += '\t';
            else if (fnext === 'r') ftext += '\r';
            else if (fnext === '\\') ftext += '\\';
            else if (fnext === '"') ftext += '"';
            else if (fnext === "'") ftext += "'";
            else if (fnext === undefined) {
              this.error('Unfinished escape sequence', '字符串里的反斜杠后面缺少内容。',
                '检查一下引号或转义字符是否完整。', lineNo, fpos);
            } else ftext += fnext;
            fpos += 2;
            continue;
          }
          if (fcurrent === fquote) {
            fclosed = true;
            fpos += 1;
            break;
          }
          if (fcurrent === '{') {
            if (raw[fpos + 1] === '{') {
              ftext += '{';
              fpos += 2;
              continue;
            }
            if (ftext) {
              fparts.push({ type: 'text', value: ftext });
              ftext = '';
            }
            var exprStart = fpos + 1;
            var exprEnd = raw.indexOf('}', exprStart);
            if (exprEnd === -1) {
              this.error('Unterminated f-string expression', 'f-string 里的花括号没有闭合。',
                '例如：f"你好，{name}"。', lineNo, fpos);
            }
            var exprSource = raw.slice(exprStart, exprEnd).trim();
            if (!exprSource) {
              this.error('Empty f-string expression', 'f-string 的花括号里不能为空。',
                '花括号里要写变量名或表达式，例如 {name}。', lineNo, fpos);
            }
            fparts.push({ type: 'expr', source: exprSource });
            fpos = exprEnd + 1;
            continue;
          }
          if (fcurrent === '}') {
            if (raw[fpos + 1] === '}') {
              ftext += '}';
              fpos += 2;
              continue;
            }
            this.error('Unexpected f-string brace', 'f-string 里出现了多余的右花括号。',
              '需要输出花括号时写双份：{{ 或 }}。', lineNo, fpos);
          }
          ftext += fcurrent;
          fpos += 1;
        }
        if (!fclosed) {
          this.error('Unterminated f-string literal', 'f-string 没有闭合。',
            'f-string 开头和结尾都要有同一种引号。', lineNo, i);
        }
        if (ftext) fparts.push({ type: 'text', value: ftext });
        this.emit('FSTRING', fparts, lineNo, i + 1);
        i = fpos;
        continue;
      }

      if (ch === '"' || ch === "'") {
        var quote = ch;
        var j = i + 1;
        var out = '';
        var closed = false;
        while (j < raw.length) {
          var current = raw[j];
          if (current === '\\') {
            var next = raw[j + 1];
            if (next === 'n') out += '\n';
            else if (next === 't') out += '\t';
            else if (next === 'r') out += '\r';
            else if (next === '\\') out += '\\';
            else if (next === '"') out += '"';
            else if (next === "'") out += "'";
            else if (next === '0') out += '\0';
            else if (next === undefined) {
              this.error(
                'Unfinished escape sequence',
                '字符串里的反斜杠后面缺少内容。',
                '检查一下引号或转义字符是否完整。',
                lineNo,
                j
              );
            } else out += next;
            j += 2;
            continue;
          }
          if (current === quote) {
            closed = true;
            j += 1;
            break;
          }
          out += current;
          j += 1;
        }
        if (!closed) {
          this.error(
            'Unterminated string literal',
            '字符串没有闭合。',
            '字符串开头和结尾都要有同一种引号，例如 "你好"。',
            lineNo,
            i
          );
        }
        this.emit('STRING', out, lineNo, i + 1);
        i = j;
        continue;
      }

      if (ch >= '0' && ch <= '9') {
        var rest = raw.slice(i);
        var numberMatch = rest.match(/^(?:\d+\.\d*|\.\d+|\d+)/);
        var literal = numberMatch ? numberMatch[0] : ch;
        this.emit('NUMBER', Number(literal), lineNo, i + 1);
        i += literal.length;
        continue;
      }

      if (/[A-Za-z_\u4e00-\u9fff]/.test(ch)) {
        var nameStart = i;
        i += 1;
        while (i < raw.length && /[A-Za-z0-9_\u4e00-\u9fff]/.test(raw[i])) i += 1;
        this.emit('NAME', raw.slice(nameStart, i), lineNo, nameStart + 1);
        continue;
      }

      var matched = null;
      var operators = [
        '//=', '**=',
        '**', '//', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=',
        '=', '+', '-', '*', '/', '%', '<', '>', '(', ')', '[', ']', ',', ':', '.', ';'
      ];
      for (var k = 0; k < operators.length; k += 1) {
        if (raw.slice(i, i + operators[k].length) === operators[k]) {
          matched = operators[k];
          break;
        }
      }

      if (!matched) {
        this.error(
          'Unexpected character "' + ch + '"',
          '这一行有一个看不懂的符号：' + ch + '。',
          '检查是否误用了中文标点，或者使用了本关还没支持的语法。',
          lineNo,
          i
        );
      }

      this.emit('OP', matched, lineNo, i + 1);
      i += matched.length;
    }
  };

  // -------------------------------------------------------------------------
  // Parser
  // -------------------------------------------------------------------------

  function Parser(tokens, source) {
    this.tokens = tokens;
    this.source = String(source == null ? '' : source).replace(/\r\n?/g, '\n');
    this.lines = this.source.split('\n');
    this.currentIndex = 0;
  }

  Parser.prototype.current = function () {
    return this.tokens[this.currentIndex];
  };

  Parser.prototype.peek = function (offset) {
    return this.tokens[this.currentIndex + (offset || 0)] || this.tokens[this.tokens.length - 1];
  };

  Parser.prototype.check = function (type, value) {
    var token = this.current();
    if (!token || token.type !== type) return false;
    if (value !== undefined && token.value !== value) return false;
    return true;
  };

  Parser.prototype.checkName = function (name) {
    return this.check('NAME', name);
  };

  Parser.prototype.match = function (type, value) {
    if (this.check(type, value)) {
      return this.tokens[this.currentIndex++];
    }
    return null;
  };

  Parser.prototype.advance = function () {
    return this.tokens[this.currentIndex++];
  };

  Parser.prototype.isAtEnd = function () {
    return this.check('EOF');
  };

  Parser.prototype.error = function (message, friendly, hint, token) {
    var t = token || this.current() || { line: 1 };
    throw makeError('SyntaxError', message, friendly, hint, t.line || 1, t.col || 0);
  };

  Parser.prototype.expectOp = function (op, friendly, hint) {
    if (this.check('OP', op)) return this.advance();
    this.error('Expected "' + op + '"', friendly || ('这里应该有一个 ' + op + '。'), hint || '', this.current());
  };

  Parser.prototype.expectName = function (name, friendly) {
    if (this.checkName(name)) return this.advance();
    this.error('Expected "' + name + '"', friendly || ('这里应该出现 ' + name + '。'), '', this.current());
  };

  Parser.prototype.expectColon = function (context) {
    if (this.check('OP', ':')) return this.advance();
    this.error(
      'Expected ":"',
      '这一行末尾少了冒号（英文的 :）。',
      'if / elif / else / for / while 这一行的末尾都要写英文冒号。',
      this.current()
    );
  };

  Parser.prototype.endOfStatement = function () {
    if (this.match('NEWLINE')) return;
    if (this.check('DEDENT') || this.isAtEnd()) return;

    var token = this.current();
    if (token.type === 'NAME' && (token.value === 'else' || token.value === 'elif')) {
      this.error(
        'Unexpected branch keyword',
        '这个分支的位置不太对。',
        '检查上一段缩进，以及 else / elif 是否和对应的 if 对齐。',
        token
      );
    }
    if (token.type === 'OP' && token.value === '=') {
      this.error(
        'Unexpected assignment',
        '这一行的等号位置不对。',
        '先检查变量名和表达式，例如 x = x + 1。判断相等要用 ==。',
        token
      );
    }
    this.error(
      'Unexpected token',
      '这一行还有看不懂的内容：' + describeToken(token) + '。',
      '检查这一行是否多写了符号，或者把一条语句拆成了两行。',
      token
    );
  };

  function describeToken(token) {
    if (!token) return '行末';
    if (token.type === 'NEWLINE') return '换行';
    if (token.type === 'EOF') return '行末';
    if (token.type === 'STRING') return '字符串';
    if (token.type === 'INDENT' || token.type === 'DEDENT') return '缩进';
    return String(token.value);
  }

  Parser.prototype.lineText = function (line) {
    return cleanSourceLine(this.lines[line - 1] || '');
  };

  Parser.prototype.parse = function () {
    var body = [];
    while (!this.isAtEnd()) {
      if (this.match('NEWLINE')) continue;
      if (this.check('INDENT')) {
        this.error(
          'Unexpected indent',
          '这一行突然多缩进了。',
          '只有属于 if / for / while 的代码块才需要缩进；同一层的语句要左对齐。',
          this.current()
        );
      }
      if (this.check('DEDENT')) {
        this.error(
          'Unexpected dedent',
          '这一行的缩进比代码块需要的更靠左。',
          '检查这一行是否应该属于上面的代码块。',
          this.current()
        );
      }
      body.push(this.statement());
    }
    return { type: 'Program', body: body };
  };

  Parser.prototype.suite = function (ownerLine, ownerLabel) {
    if (this.match('NEWLINE')) {
      // Consume the line break after the colon.
    } else if (this.check('EOF')) {
      this.error(
        'Expected an indented block',
        ownerLabel + ' 后面还没有代码。',
        '在冒号下一行写代码，并向右缩进 4 个空格。',
        { line: ownerLine, col: 0 }
      );
    } else {
      this.error(
        'Expected a new line after colon',
        '冒号后面的代码需要换行并缩进。',
        '不要把 if / for / while 的代码块写在同一行。',
        this.current()
      );
    }

    if (!this.check('INDENT')) {
      var line = this.current().line || ownerLine;
      this.error(
        'Expected an indented block',
        ownerLabel + ' 下面的代码需要缩进。',
        '在冒号下一行向右缩进 4 个空格，再写属于它的代码。',
        { line: line, col: this.current().col || 0 }
      );
    }
    this.advance();

    var body = [];
    while (!this.check('DEDENT') && !this.isAtEnd()) {
      if (this.match('NEWLINE')) continue;
      if (this.check('INDENT')) {
        this.error(
          'Unexpected indent',
          '这一行缩进得太多了。',
          '检查同一代码块里的语句是否保持相同缩进。',
          this.current()
        );
      }
      body.push(this.statement());
    }

    if (this.check('DEDENT')) this.advance();
    if (body.length === 0) {
      this.error(
        'Expected an indented block',
        ownerLabel + ' 后面还没有可执行的代码。',
        '代码块里至少要有一条语句，可以先用 pass 占位。',
        { line: ownerLine, col: 0 }
      );
    }
    return body;
  };

  Parser.prototype.statement = function () {
    var token = this.current();

    if (token.type === 'NAME') {
      switch (token.value) {
        case 'if':
          return this.ifStatement();
        case 'for':
          return this.forStatement();
        case 'while':
          return this.whileStatement();
        case 'break':
          this.advance();
          this.endOfStatement();
          return { type: 'Break', line: token.line };
        case 'continue':
          this.advance();
          this.endOfStatement();
          return { type: 'Continue', line: token.line };
        case 'pass':
          this.advance();
          this.endOfStatement();
          return { type: 'Pass', line: token.line };
        case 'elif':
        case 'else':
          this.error(
            'Unexpected branch keyword',
            token.value + ' 前面还没有对应的 if。',
            'elif / else 要和它对应的 if 顶格对齐。',
            token
          );
          break;
        case 'import':
          return this.importStatement();
        case 'return':
        case 'def':
        case 'class':
        case 'from':
        case 'try':
        case 'except':
        case 'with':
        case 'lambda':
          this.error(
            'Unsupported syntax',
            '这个演示版本还没有支持 ' + token.value + ' 语句。',
            '当前关卡覆盖变量、判断、循环和列表；后续关卡会继续扩展。',
            token
          );
          break;
        default:
          break;
      }
    }

    return this.simpleStatement();
  };

  Parser.prototype.ifStatement = function () {
    var start = this.expectName('if');
    var branches = [];

    var test = this.expression();
    this.rejectAssignmentInCondition();
    this.expectColon('if 条件');
    var body = this.suite(start.line, 'if');
    branches.push({ test: test, body: body, line: start.line });

    while (this.checkName('elif')) {
      var elifToken = this.advance();
      var elifTest = this.expression();
      this.rejectAssignmentInCondition();
      this.expectColon('elif 条件');
      var elifBody = this.suite(elifToken.line, 'elif');
      branches.push({ test: elifTest, body: elifBody, line: elifToken.line });
    }

    var orelse = null;
    if (this.checkName('else')) {
      var elseToken = this.advance();
      this.expectColon('else');
      orelse = this.suite(elseToken.line, 'else');
    }

    return { type: 'If', branches: branches, orelse: orelse, line: start.line };
  };

  Parser.prototype.rejectAssignmentInCondition = function () {
    if (this.check('OP', '=')) {
      this.error(
        'Assignment used in condition',
        '条件里的等号写法不对：一个 = 是赋值，判断是否相等要用 ==。',
        '例如：if age == 18: 而不是 if age = 18:',
        this.current()
      );
    }
    if (this.check('OP', '>')) {
      // A helpful case for the common "=>" mistake.
      this.error(
        'Invalid comparison',
        '条件里的符号顺序反了。',
        '大于或等于要写成 >=，两个字符的顺序不能反。',
        this.current()
      );
    }
  };

  Parser.prototype.forStatement = function () {
    var start = this.expectName('for');
    if (!this.check('NAME')) {
      this.error(
        'Expected a loop variable',
        'for 后面要先写一个变量名。',
        '例如：for score in scores:',
        this.current()
      );
    }
    var target = this.advance();
    this.expectName('in', 'for 循环里要写 in，例如 for score in scores:');
    var iterable = this.expression();
    this.expectColon('for 循环');
    var body = this.suite(start.line, 'for');
    return {
      type: 'For',
      target: target.value,
      iterable: iterable,
      body: body,
      line: start.line
    };
  };

  Parser.prototype.whileStatement = function () {
    var start = this.expectName('while');
    var test = this.expression();
    this.rejectAssignmentInCondition();
    this.expectColon('while 条件');
    var body = this.suite(start.line, 'while');
    return { type: 'While', test: test, body: body, line: start.line };
  };

  Parser.prototype.importStatement = function () {
    var start = this.expectName('import');
    if (!this.check('NAME')) {
      this.error(
        'Expected a module name',
        'import 后面要写模块名。',
        '例如：import keyword',
        this.current()
      );
    }
    var names = [];
    do {
      var moduleName = this.advance();
      names.push(moduleName.value);
      if (this.checkName('as')) {
        this.error(
          'Unsupported syntax',
          '这个演示版本还不支持 import ... as ...。',
          '直接写 import keyword 即可。',
          this.current()
        );
      }
    } while (this.match('OP', ',') && !this.check('NEWLINE') && !this.isAtEnd());
    this.endOfStatement();
    return { type: 'Import', names: names, line: start.line };
  };

  Parser.prototype.simpleStatement = function () {
    var line = this.current().line;
    var parts = [];

    do {
      parts.push(this.simpleStatementPart());
      if (!this.check('OP', ';')) break;
      this.advance();
      if (this.check('NEWLINE') || this.check('EOF') || this.isAtEnd()) break;
    } while (true);

    this.endOfStatement();
    if (parts.length === 1) return parts[0];
    return { type: 'MultiStatement', body: parts, line: line };
  };

  Parser.prototype.simpleStatementPart = function () {
    var token = this.current();
    var line = token.line;

    if (token.type === 'NAME' && this.peek(1) && this.peek(1).type === 'OP' &&
        Object.prototype.hasOwnProperty.call(ASSIGN_OPS, this.peek(1).value)) {
      var name = this.advance();
      var op = this.advance();
      if (this.check('NEWLINE') || this.check('EOF')) {
        this.error(
          'Missing value after assignment',
          '等号后面还缺少要存入的值。',
          '例如：x = 3，或者用 x = x + 1 更新变量。',
          this.current()
        );
      }
      var value = this.expression();
      return { type: 'Assign', name: name.value, op: op.value, value: value, line: line };
    }

    // Catch the Python 2 style print statement before the generic error.
    if (token.type === 'NAME' && token.value === 'print' &&
        this.peek(1) && this.peek(1).type !== 'OP') {
      this.error(
        'Print is a function',
        'print 后面需要用括号把要输出的内容包起来。',
        '正确写法例如：print(x) 或 print("你好")。',
        token
      );
    }

    var expression = this.expression();

    if (this.check('OP') && Object.prototype.hasOwnProperty.call(ASSIGN_OPS, this.current().value)) {
      this.error(
        'Invalid assignment target',
        '等号左边只能是一个变量名。',
        '如果想把计算结果存起来，先赋值给一个变量，例如 total = a + b。',
        this.current()
      );
    }

    return { type: 'ExpressionStatement', expression: expression, line: line };
  };

  Parser.prototype.expression = function () {
    return this.orExpression();
  };

  Parser.prototype.orExpression = function () {
    var left = this.andExpression();
    while (this.checkName('or')) {
      var operator = this.advance();
      var right = this.andExpression();
      left = { type: 'BoolOp', op: 'or', left: left, right: right, line: operator.line };
    }
    return left;
  };

  Parser.prototype.andExpression = function () {
    var left = this.notExpression();
    while (this.checkName('and')) {
      var operator = this.advance();
      var right = this.notExpression();
      left = { type: 'BoolOp', op: 'and', left: left, right: right, line: operator.line };
    }
    return left;
  };

  Parser.prototype.notExpression = function () {
    if (this.checkName('not')) {
      var operator = this.advance();
      return {
        type: 'UnaryOp',
        op: 'not',
        operand: this.notExpression(),
        line: operator.line
      };
    }
    return this.comparisonExpression();
  };

  Parser.prototype.comparisonExpression = function () {
    var left = this.additiveExpression();
    var pairs = [];
    while (this.current().type === 'OP' && COMPARE_OPS.indexOf(this.current().value) !== -1) {
      var operator = this.advance();
      var right = this.additiveExpression();
      pairs.push({ op: operator.value, right: right, line: operator.line });
    }
    if (pairs.length === 0) return left;
    return { type: 'Compare', left: left, pairs: pairs, line: left.line };
  };

  Parser.prototype.additiveExpression = function () {
    var left = this.multiplicativeExpression();
    while (this.check('OP', '+') || this.check('OP', '-')) {
      var operator = this.advance();
      var right = this.multiplicativeExpression();
      left = { type: 'BinOp', op: operator.value, left: left, right: right, line: operator.line };
    }
    return left;
  };

  Parser.prototype.multiplicativeExpression = function () {
    var left = this.unaryExpression();
    while (this.check('OP', '*') || this.check('OP', '/') ||
           this.check('OP', '//') || this.check('OP', '%')) {
      var operator = this.advance();
      var right = this.unaryExpression();
      left = { type: 'BinOp', op: operator.value, left: left, right: right, line: operator.line };
    }
    return left;
  };

  Parser.prototype.unaryExpression = function () {
    if (this.check('OP', '+') || this.check('OP', '-')) {
      var operator = this.advance();
      return {
        type: 'UnaryOp',
        op: operator.value,
        operand: this.unaryExpression(),
        line: operator.line
      };
    }
    return this.powerExpression();
  };

  Parser.prototype.powerExpression = function () {
    var left = this.postfixExpression();
    if (this.check('OP', '**')) {
      var operator = this.advance();
      var right = this.unaryExpression();
      return { type: 'BinOp', op: '**', left: left, right: right, line: operator.line };
    }
    return left;
  };

  Parser.prototype.postfixExpression = function () {
    var expression = this.primaryExpression();
    while (true) {
      if (this.check('OP', '(')) {
        var callLine = this.advance().line;
        var args = [];
        var kwargs = [];
        if (!this.check('OP', ')')) {
          while (true) {
            if (this.check('OP', ')')) break;
            if (this.current().type === 'NAME' && this.peek(1) &&
                this.peek(1).type === 'OP' && this.peek(1).value === '=') {
              var key = this.advance();
              this.advance();
              kwargs.push({ name: key.value, value: this.expression(), line: key.line });
            } else {
              args.push(this.expression());
            }
            if (!this.match('OP', ',')) break;
          }
        }
        this.expectOp(')', '函数调用的括号没有闭合。', '检查左括号和右括号是否成对出现。');
        expression = {
          type: 'Call',
          callee: expression,
          args: args,
          kwargs: kwargs,
          line: callLine
        };
      } else if (this.check('OP', '.')) {
        var dot = this.advance();
        if (!this.check('NAME')) {
          this.error(
            'Expected an attribute name',
            '点号后面应该写方法名或属性名。',
            '例如：guests.append("Tom")。',
            this.current()
          );
        }
        var attribute = this.advance();
        expression = {
          type: 'Attribute',
          object: expression,
          name: attribute.value,
          line: dot.line
        };
      } else if (this.check('OP', '[')) {
        var indexLine = this.advance().line;
        var start = null;
        if (!this.check('OP', ':') && !this.check('OP', ']')) {
          start = this.expression();
        }
        if (this.check('OP', ':')) {
          this.advance();
          var end = null;
          var step = null;
          if (!this.check('OP', ':') && !this.check('OP', ']')) {
            end = this.expression();
          }
          if (this.check('OP', ':')) {
            this.advance();
            if (!this.check('OP', ']')) step = this.expression();
          }
          this.expectOp(']', '切片没有闭合。', '切片的写法例如：nums[1:4] 或 nums[::-1]。');
          expression = {
            type: 'Slice',
            object: expression,
            start: start,
            end: end,
            step: step,
            line: indexLine
          };
        } else {
          if (start === null) {
            this.error(
              'Expected a list index',
              '方括号里面还缺少位置。',
              '列表取值要写完整，例如 scores[0]。',
              this.current()
            );
          }
          this.expectOp(']', '方括号没有闭合。', '列表取值要写完整，例如 scores[0]。');
          expression = { type: 'Index', object: expression, index: start, line: indexLine };
        }
      } else {
        break;
      }
    }
    return expression;
  };

  Parser.prototype.parseEmbeddedExpression = function (source, token) {
    try {
      var snippet = String(source) + '\n';
      var lexer = new Lexer(snippet);
      var parser = new Parser(lexer.tokenize(), snippet);
      var program = parser.parse();
      if (program.body.length === 1 && program.body[0].type === 'ExpressionStatement') {
        return program.body[0].expression;
      }
    } catch (error) {
      this.error(
        'Invalid f-string expression',
        'f-string 花括号里的内容看不懂：' + source,
        '花括号里可以写变量名或简单表达式，例如 {name} 或 {a + b}。',
        token
      );
    }
    this.error(
      'Invalid f-string expression',
      'f-string 花括号里的内容看不懂：' + source,
      '花括号里可以写变量名或简单表达式，例如 {name} 或 {a + b}。',
      token
    );
  };

  Parser.prototype.primaryExpression = function () {
    var token = this.current();

    if (token.type === 'NUMBER') {
      this.advance();
      return { type: 'Number', value: token.value, line: token.line };
    }

    if (token.type === 'STRING') {
      this.advance();
      return { type: 'String', value: token.value, line: token.line };
    }

    if (token.type === 'FSTRING') {
      this.advance();
      var fparts = [];
      for (var fi = 0; fi < token.value.length; fi += 1) {
        var fpart = token.value[fi];
        if (fpart.type === 'text') {
          fparts.push({ type: 'text', value: fpart.value });
        } else {
          fparts.push({ type: 'expr', expression: this.parseEmbeddedExpression(fpart.source, token) });
        }
      }
      return { type: 'FString', parts: fparts, line: token.line };
    }

    if (token.type === 'NAME') {
      this.advance();
      if (token.value === 'True') return { type: 'Literal', value: true, line: token.line };
      if (token.value === 'False') return { type: 'Literal', value: false, line: token.line };
      if (token.value === 'None') return { type: 'Literal', value: null, line: token.line };
      return { type: 'Variable', name: token.value, line: token.line };
    }

    if (this.check('OP', '[')) {
      var listToken = this.advance();
      var elements = [];
      if (!this.check('OP', ']')) {
        do {
          if (this.check('OP', ']')) break;
          elements.push(this.expression());
        } while (this.match('OP', ','));
      }
      this.expectOp(']', '列表的方括号没有闭合。', '列表要写成 [值1, 值2] 的形式。');
      return { type: 'List', elements: elements, line: listToken.line };
    }

    if (this.check('OP', '(')) {
      this.advance();
      var inner = this.expression();
      this.expectOp(')', '括号没有闭合。', '检查左右括号是否成对。');
      return inner;
    }

    this.error(
      'Expected an expression',
      '这里应该是一个值，但读到的是“' + describeToken(token) + '”。',
      '可以写数字、字符串、变量名，或者它们的运算结果。',
      token
    );
  };

  // -------------------------------------------------------------------------
  // Interpreter
  // -------------------------------------------------------------------------

  function ControlSignal(type, line) {
    this.type = type;
    this.line = line;
  }

  function Interpreter(program, source, options) {
    this.program = program;
    this.source = source;
    this.lines = source.split('\n');
    this.options = options || {};
    this.env = new Map();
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
    this.modules = {};
    this.sampleInputs = Array.isArray(this.options.inputs)
      ? this.options.inputs.slice()
      : collectSampleInputs(source);
    this.inputIndex = 0;
    this.maxSteps = this.options.maxSteps || MAX_STEPS;
    this.maxLoopIterations = this.options.maxLoopIterations || MAX_LOOP_ITERATIONS;
    this.maxOutputLength = this.options.maxOutputLength || MAX_OUTPUT_LENGTH;
  }

  Interpreter.prototype.sourceLine = function (line) {
    return cleanSourceLine(this.lines[line - 1] || '');
  };

  Interpreter.prototype.conditionSource = function (line) {
    return this.sourceLine(line).replace(/^(if|elif|while)\s+/, '');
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

  Interpreter.prototype.loopSnapshot = function () {
    if (!this.loopStack.length) return null;
    var frames = this.loopStack.map(function (frame) {
      return {
        id: frame.id,
        type: frame.type,
        line: frame.line,
        depth: frame.depth,
        target: frame.target || null,
        iteration: frame.iteration || 0,
        total: frame.total == null ? null : frame.total,
        bodyRuns: frame.bodyRuns || 0,
        conditionSource: frame.conditionSource || null,
        conditionResult: frame.conditionResult == null ? null : frame.conditionResult,
        index: frame.index == null ? null : frame.index
      };
    });
    var inner = frames[frames.length - 1];
    return {
      id: inner.id,
      type: inner.type,
      line: inner.line,
      depth: inner.depth,
      target: inner.target,
      iteration: inner.iteration,
      total: inner.total,
      bodyRuns: inner.bodyRuns,
      conditionSource: inner.conditionSource,
      conditionResult: inner.conditionResult,
      index: inner.index,
      path: frames
    };
  };

  Interpreter.prototype.branchSnapshot = function () {
    if (!this.branchStack.length) return null;
    var frames = this.branchStack.map(function (frame, index) {
      return {
        id: frame.id,
        kind: frame.kind,
        line: frame.line,
        depth: index,
        conditionSource: frame.conditionSource || null,
        result: frame.result,
        branchIndex: frame.branchIndex == null ? null : frame.branchIndex,
        totalBranches: frame.totalBranches == null ? null : frame.totalBranches
      };
    });
    var inner = frames[frames.length - 1];
    return {
      id: inner.id,
      kind: inner.kind,
      line: inner.line,
      depth: inner.depth,
      conditionSource: inner.conditionSource,
      result: inner.result,
      branchIndex: inner.branchIndex,
      totalBranches: inner.totalBranches,
      path: frames
    };
  };

  Interpreter.prototype.pushStep = function (fields, force) {
    if (!force && this.steps.length >= this.maxSteps) {
      throw makeError(
        'RuntimeError',
        'Step limit reached',
        '这段程序执行的步骤太多了，先帮你停在这里。',
        '检查循环的条件是否真的会结束，或者把循环次数改小一点。',
        this.currentLine
      );
    }
    var step = {
      index: this.steps.length,
      line: fields.line || this.currentLine,
      kind: fields.kind || 'step',
      description: fields.description || '',
      variables: this.snapshot(),
      changed: fields.changed || [],
      output: this.output,
      outputDelta: fields.outputDelta || '',
      condition: fields.condition || null,
      meta: fields.meta || null,
      loop: this.loopSnapshot(),
      branch: this.branchSnapshot(),
      error: fields.error || null
    };
    this.steps.push(step);
    return step;
  };

  Interpreter.prototype.addOutput = function (text) {
    if (this.output.length + text.length > this.maxOutputLength) {
      throw makeError(
        'RuntimeError',
        'Output limit reached',
        '输出的内容太多了，先停在这里。',
        '检查循环是否在重复输出同一段内容。',
        this.currentLine
      );
    }
    this.output += text;
  };

  Interpreter.prototype.run = function () {
    try {
      this.executeBlock(this.program.body);
    } catch (error) {
      if (error instanceof ControlSignal) {
        var friendly = error.type === 'break'
          ? 'break 只能写在循环里面。'
          : 'continue 只能写在循环里面。';
        var converted = makeError(
          'SyntaxError',
          error.type + ' outside loop',
          friendly,
          '把它放进 for 或 while 的代码块中。',
          error.line
        );
        this.recordError(converted);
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

  Interpreter.prototype.recordError = function (error) {
    this.ok = false;
    var normalized = normalizeError(error);
    if (!normalized.line || normalized.line < 1) normalized.line = this.currentLine || 1;
    this.error = normalized;
    var previous = this.steps.length ? this.steps[this.steps.length - 1] : null;
    if (previous && previous.kind === 'error' && previous.line === normalized.line &&
        previous.error && previous.error.friendly === normalized.friendly) {
      return;
    }
    this.pushStep({
      line: normalized.line,
      kind: 'error',
      description: normalized.friendly,
      error: normalized
    }, true);
  };

  Interpreter.prototype.executeBlock = function (body) {
    for (var i = 0; i < body.length; i += 1) {
      this.executeStatement(body[i]);
    }
  };

  Interpreter.prototype.executeStatement = function (statement) {
    this.currentLine = statement.line;
    switch (statement.type) {
      case 'Assign':
        return this.executeAssign(statement);
      case 'ExpressionStatement':
        return this.executeExpressionStatement(statement);
      case 'MultiStatement':
        return this.executeBlock(statement.body);
      case 'Import':
        return this.executeImport(statement);
      case 'If':
        return this.executeIf(statement);
      case 'For':
        return this.executeFor(statement);
      case 'While':
        return this.executeWhile(statement);
      case 'Break':
        this.pushStep({ line: statement.line, kind: 'break', description: '跳出当前循环。' });
        throw new ControlSignal('break', statement.line);
      case 'Continue':
        this.pushStep({ line: statement.line, kind: 'continue', description: '跳过本轮剩余代码，直接开始下一轮。' });
        throw new ControlSignal('continue', statement.line);
      case 'Pass':
        this.pushStep({ line: statement.line, kind: 'pass', description: 'pass 什么也不做，只是占住这个位置。' });
        return undefined;
      default:
        throw makeError('InternalError', 'Unknown statement', '运行器遇到了未知语句。', '', statement.line);
    }
  };

  Interpreter.prototype.executeImport = function (statement) {
    this.currentLine = statement.line;
    var names = statement.names || [];
    for (var i = 0; i < names.length; i += 1) {
      if (names[i] !== 'keyword') {
        throw makeError(
          'ImportError',
          'Unsupported module',
          '演示版暂时只能导入 keyword 模块，还不能导入 ' + names[i] + '。',
          '这一步先用变量和示例数据来演示同一个概念。',
          statement.line
        );
      }
      this.modules[names[i]] = makeKeywordModule();
    }
    this.pushStep({
      line: statement.line,
      kind: 'import',
      description: '导入模块 ' + names.join('、') + '，可以使用里面的内容。'
    });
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
      if (Object.prototype.hasOwnProperty.call(before, name)) {
        var now = displayValue(value);
        if (before[name] !== now) {
          changes.push({ name: name, from: before[name], to: now, isNew: false });
        }
      }
    });
    return changes;
  };

  Interpreter.prototype.executeAssign = function (statement) {
    this.currentLine = statement.line;
    var beforeDisplays = this.envDisplays();
    var right = this.evaluate(statement.value);
    var existed = this.env.has(statement.name);
    var oldValue = existed ? this.env.get(statement.name) : undefined;
    var newValue = right;

    if (statement.op !== '=') {
      if (!existed) {
        throw makeError(
          'NameError',
          'Variable used before assignment',
          '变量 ' + statement.name + ' 还没有被创建，不能直接累加。',
          '先用 ' + statement.name + ' = 一个初始值 创建它。',
          statement.line
        );
      }
      var baseOp = ASSIGN_OPS[statement.op];
      newValue = this.applyBinary(baseOp, oldValue, right, statement.line);
    }

    this.env.set(statement.name, newValue);

    var oldDisplay = existed ? displayValue(oldValue) : null;
    var newDisplay = displayValue(newValue);
    var description;
    if (statement.op === '=') {
      description = existed
        ? '给变量 ' + statement.name + ' 换成新值：' + oldDisplay + ' → ' + newDisplay + '。'
        : '创建变量 ' + statement.name + '，存入 ' + newDisplay + '。';
    } else {
      var opWithoutEquals = ASSIGN_OPS[statement.op];
      description = statement.name + ' ' + statement.op + ' ' + displayValue(right) +
        '，相当于 ' + oldDisplay + ' ' + opWithoutEquals + ' ' + displayValue(right) +
        ' = ' + newDisplay + '。变量 ' + statement.name + ' 从 ' + oldDisplay +
        ' 变成 ' + newDisplay + '。';
    }

    var changed = [{
      name: statement.name,
      from: oldDisplay,
      to: newDisplay,
      isNew: !existed
    }];
    var extraChanges = this.changedSince(beforeDisplays).filter(function (change) {
      return change.name !== statement.name;
    });
    if (extraChanges.length) changed = changed.concat(extraChanges);

    this.pushStep({
      line: statement.line,
      kind: statement.op === '=' ? 'assign' : 'augassign',
      description: description,
      changed: changed
    });
  };

  Interpreter.prototype.executeExpressionStatement = function (statement) {
    this.currentLine = statement.line;
    var beforeOutput = this.output;
    var beforeDisplays = this.envDisplays();
    var result = this.evaluate(statement.expression);
    var delta = this.output.slice(beforeOutput.length);
    var changes = this.changedSince(beforeDisplays);
    var source = this.sourceLine(statement.line);

    if (delta) {
      this.pushStep({
        line: statement.line,
        kind: 'print',
        description: '屏幕输出：' + delta.replace(/\n$/, ''),
        outputDelta: delta,
        changed: changes
      });
      return;
    }

    if (changes.length) {
      var changedText = changes.map(function (change) {
        return change.name + ' ' + change.from + ' → ' + change.to;
      }).join('；');
      this.pushStep({
        line: statement.line,
        kind: 'method',
        description: '执行 ' + source + '，变量更新：' + changedText + '。',
        changed: changes
      });
      return;
    }

    var description;
    if (result === null || result === undefined) {
      description = '执行 ' + source + '，这一步没有改变变量。';
    } else {
      description = '计算 ' + source + '，得到 ' + displayValue(result) +
        '。但这个结果没有存进变量，所以变量不会变化。';
    }
    this.pushStep({
      line: statement.line,
      kind: 'expression',
      description: description,
      meta: {
        discarded: true,
        expression: source,
        value: result === null || result === undefined ? null : displayValue(result)
      }
    });
  };

  Interpreter.prototype.executeIf = function (statement) {
    var lastSource = '';
    for (var i = 0; i < statement.branches.length; i += 1) {
      var branch = statement.branches[i];
      this.currentLine = branch.line;
      var result = this.evaluate(branch.test);
      var truthy = !isFalsy(result);
      var source = this.conditionSource(branch.line);
      lastSource = source;
      var description;

      if (truthy) {
        description = '条件 ' + source + ' 成立，进入这个分支。';
      } else if (i < statement.branches.length - 1) {
        description = '条件 ' + source + ' 不成立，继续看下一个分支。';
      } else if (statement.orelse) {
        description = '条件 ' + source + ' 不成立，进入 else 分支。';
      } else {
        description = '条件 ' + source + ' 不成立，跳过这一段。';
      }

      if (truthy) {
        var frame = {
          id: ++this.branchSequence,
          kind: 'then',
          line: statement.line,
          conditionSource: source,
          result: true,
          branchIndex: i + 1,
          totalBranches: statement.branches.length
        };
        this.branchStack.push(frame);
        try {
          this.pushStep({
            line: branch.line,
            kind: 'if',
            description: description,
            condition: {
              source: source,
              result: true
            },
            meta: {
              branch: 'then',
              index: i + 1,
              totalBranches: statement.branches.length
            }
          });
          this.executeBlock(branch.body);
        } finally {
          this.branchStack.pop();
        }
        return;
      }

      this.pushStep({
        line: branch.line,
        kind: 'if',
        description: description,
        condition: {
          source: source,
          result: false
        },
        meta: {
          branch: 'skip',
          index: i + 1,
          totalBranches: statement.branches.length
        }
      });
    }

    if (statement.orelse) {
      var elseFrame = {
        id: ++this.branchSequence,
        kind: 'else',
        line: statement.line,
        conditionSource: lastSource,
        result: false,
        branchIndex: null,
        totalBranches: statement.branches.length
      };
      this.branchStack.push(elseFrame);
      try {
        this.executeBlock(statement.orelse);
      } finally {
        this.branchStack.pop();
      }
    }
  };

  Interpreter.prototype.toIterable = function (value) {
    if (value instanceof RangeValue) {
      return value.toArray();
    }
    if (Array.isArray(value)) {
      return value.map(cloneValue);
    }
    if (typeof value === 'string') {
      return value.split('');
    }
    throw makeError(
      'TypeError',
      'Value is not iterable',
      'for 循环里需要一个可以逐个取出的东西，例如列表、字符串或 range()。',
      '例如：for score in scores: 或 for i in range(3):',
      this.currentLine
    );
  };

  Interpreter.prototype.executeFor = function (statement) {
    this.currentLine = statement.line;
    var iterable = this.evaluate(statement.iterable);
    var values = this.toIterable(iterable);

    if (values.length > this.maxLoopIterations) {
      throw makeError(
        'RuntimeError',
        'Loop limit reached',
        '这次要循环的次数太多，先帮你停在这里。',
        '演示版最多循环 ' + this.maxLoopIterations + ' 次，可以把列表改短一些。',
        statement.line
      );
    }

    var loopId = ++this.loopSequence;
    var sourceName = statement.iterable.type === 'Variable' ? statement.iterable.name : null;
    var sourceType = iterable instanceof RangeValue ? 'range' : valueType(iterable);
    this.loops.push({
      id: loopId,
      type: 'for',
      line: statement.line,
      target: statement.target,
      total: values.length,
      sourceName: sourceName,
      sourceType: sourceType,
      sequence: values.map(function (value) { return displayValue(value); })
    });
    var frame = {
      id: loopId,
      type: 'for',
      line: statement.line,
      depth: this.loopStack.length,
      target: statement.target,
      iteration: 0,
      total: values.length,
      index: null,
      bodyRuns: 0,
      conditionSource: null,
      conditionResult: null
    };

    this.loopDepth += 1;
    this.loopStack.push(frame);
    try {
      for (var i = 0; i < values.length; i += 1) {
        this.currentLine = statement.line;
        var existed = this.env.has(statement.target);
        var oldValue = existed ? this.env.get(statement.target) : undefined;
        var newValue = values[i];
        this.env.set(statement.target, newValue);
        frame.iteration = i + 1;
        frame.index = i;
        frame.bodyRuns = i + 1;

        this.pushStep({
          line: statement.line,
          kind: 'for',
          description: '第 ' + (i + 1) + ' / ' + values.length + ' 轮循环：从列表里取出 ' +
            displayValue(newValue) + '，存入变量 ' + statement.target + '。',
          changed: [{
            name: statement.target,
            from: existed ? displayValue(oldValue) : null,
            to: displayValue(newValue),
            isNew: !existed
          }],
          meta: {
            iteration: i + 1,
            total: values.length
          }
        });

        try {
          this.executeBlock(statement.body);
        } catch (signal) {
          if (!(signal instanceof ControlSignal)) throw signal;
          if (signal.type === 'break') break;
          if (signal.type !== 'continue') throw signal;
        }
      }
    } finally {
      this.loopStack.pop();
      this.loopDepth -= 1;
    }
  };

  Interpreter.prototype.executeWhile = function (statement) {
    var loopId = ++this.loopSequence;
    var source = this.conditionSource(statement.line);
    this.loops.push({
      id: loopId,
      type: 'while',
      line: statement.line,
      target: null,
      total: null,
      sourceName: null,
      sourceType: 'condition',
      conditionSource: source
    });
    var frame = {
      id: loopId,
      type: 'while',
      line: statement.line,
      depth: this.loopStack.length,
      target: null,
      iteration: 0,
      total: null,
      index: null,
      bodyRuns: 0,
      conditionSource: source,
      conditionResult: null
    };

    this.loopDepth += 1;
    this.loopStack.push(frame);
    var iteration = 0;
    try {
      while (true) {
        if (iteration >= this.maxLoopIterations) {
          throw makeError(
            'RuntimeError',
            'Loop limit reached',
            '循环运行了很多次还没有结束，先帮你停下。',
            '检查一下 while 的条件，确保循环体里有让条件变化的一步。',
            statement.line
          );
        }

        this.currentLine = statement.line;
        var condition = this.evaluate(statement.test);
        var truthy = !isFalsy(condition);
        iteration += 1;
        frame.iteration = iteration;
        frame.conditionResult = truthy;

        this.pushStep({
          line: statement.line,
          kind: 'while',
          description: '第 ' + iteration + ' 次判断：条件 ' + source + ' ' +
            (truthy ? '成立，执行循环体。' : '不成立，结束循环。'),
          condition: { source: source, result: truthy },
          meta: { iteration: iteration }
        });

        if (!truthy) break;
        frame.bodyRuns = iteration;

        try {
          this.executeBlock(statement.body);
        } catch (signal) {
          if (!(signal instanceof ControlSignal)) throw signal;
          if (signal.type === 'break') break;
          if (signal.type !== 'continue') throw signal;
        }
      }
    } finally {
      this.loopStack.pop();
      this.loopDepth -= 1;
    }
  };

  Interpreter.prototype.evaluate = function (expression) {
    switch (expression.type) {
      case 'Number':
      case 'String':
      case 'Literal':
        return expression.value;

      case 'FString':
        var fstring = '';
        for (var fsi = 0; fsi < expression.parts.length; fsi += 1) {
          var fspart = expression.parts[fsi];
          if (fspart.type === 'text') {
            fstring += fspart.value;
          } else {
            fstring += printString(this.evaluate(fspart.expression));
          }
        }
        return fstring;

      case 'Variable':
        if (this.env.has(expression.name)) return this.env.get(expression.name);
        if (Object.prototype.hasOwnProperty.call(this.modules, expression.name)) {
          return this.modules[expression.name];
        }
        throw makeError(
          'NameError',
          'Variable is not defined',
          '变量 ' + expression.name + ' 还没有被创建，不能直接使用。',
          '先给它赋值，例如：' + expression.name + ' = 3',
          expression.line
        );

      case 'List':
        if (expression.elements.length > MAX_LIST_ITEMS) {
          throw makeError(
            'RuntimeError',
            'List is too long',
            '这个列表太长了，演示版先只支持 ' + MAX_LIST_ITEMS + ' 个元素。',
            '',
            expression.line
          );
        }
        return expression.elements.map(this.evaluate.bind(this));

      case 'UnaryOp':
        return this.evaluateUnary(expression);

      case 'BinOp':
        var left = this.evaluate(expression.left);
        var right = this.evaluate(expression.right);
        return this.applyBinary(expression.op, left, right, expression.line);

      case 'Compare':
        return this.evaluateCompare(expression);

      case 'BoolOp':
        var boolLeft = this.evaluate(expression.left);
        if (expression.op === 'and') {
          return isFalsy(boolLeft) ? boolLeft : this.evaluate(expression.right);
        }
        return isFalsy(boolLeft) ? this.evaluate(expression.right) : boolLeft;

      case 'Call':
        return this.evaluateCall(expression);

      case 'Index':
        return this.evaluateIndex(expression);

      case 'Attribute':
        return this.evaluateAttribute(expression);

      case 'Slice':
        return this.evaluateSlice(expression);

      default:
        throw makeError(
          'InternalError',
          'Unknown expression',
          '运行器遇到了一个不认识的表达式。',
          '',
          expression.line
        );
    }
  };

  Interpreter.prototype.evaluateUnary = function (expression) {
    var operand = this.evaluate(expression.operand);
    if (expression.op === 'not') return isFalsy(operand);
    if (expression.op === '+') {
      if (typeof operand !== 'number' || Array.isArray(operand)) {
        throw this.typeError('一元 + 需要作用在数字上。', expression.line);
      }
      return operand;
    }
    if (expression.op === '-') {
      if (typeof operand !== 'number' || Array.isArray(operand)) {
        throw this.typeError('一元 - 需要作用在数字上。', expression.line);
      }
      return -operand;
    }
    throw this.typeError('不认识的运算符 ' + expression.op + '。', expression.line);
  };

  Interpreter.prototype.typeError = function (friendly, line) {
    return makeError(
      'TypeError',
      'Unsupported operand type',
      friendly,
      '检查一下参与运算的值是不是同一种类型，例如字符串和数字不能直接相加。',
      line || this.currentLine
    );
  };

  Interpreter.prototype.applyBinary = function (op, left, right, line) {
    if (op === '%' && typeof left === 'string') {
      return this.formatPercent(left, right, line);
    }
    var leftIsNumber = typeof left === 'number' && !Array.isArray(left);
    var rightIsNumber = typeof right === 'number' && !Array.isArray(right);

    if (op === '+') {
      if (leftIsNumber && rightIsNumber) return left + right;
      if (typeof left === 'string' && typeof right === 'string') return left + right;
      if (Array.isArray(left) && Array.isArray(right)) return left.concat(cloneValue(right));
      throw this.typeError('无法把 ' + displayValue(left) + ' 和 ' + displayValue(right) +
        ' 直接相加。字符串只能和字符串相加。', line);
    }

    if (op === '*') {
      if (leftIsNumber && rightIsNumber) return left * right;
      if (typeof left === 'string' && rightIsNumber) return left.repeat(Math.max(0, Math.floor(right)));
      if (typeof right === 'string' && leftIsNumber) return right.repeat(Math.max(0, Math.floor(left)));
      if (Array.isArray(left) && rightIsNumber) {
        var repeated = [];
        for (var i = 0; i < Math.max(0, Math.floor(right)); i += 1) repeated = repeated.concat(left);
        return repeated;
      }
      throw this.typeError('无法把 ' + displayValue(left) + ' 和 ' + displayValue(right) + ' 相乘。', line);
    }

    if (!leftIsNumber || !rightIsNumber) {
      throw this.typeError('运算符 ' + op + ' 需要两个数字，但拿到了 ' +
        displayValue(left) + ' 和 ' + displayValue(right) + '。', line);
    }

    if (op === '-') return left - right;
    if (op === '/') {
      if (right === 0) {
        throw makeError('ZeroDivisionError', 'Division by zero', '不能除以 0。',
          '检查一下除数是不是 0，或者循环里有没有漏掉初始值。', line);
      }
      return left / right;
    }
    if (op === '//') {
      if (right === 0) {
        throw makeError('ZeroDivisionError', 'Division by zero', '不能整除 0。',
          '检查一下除数是不是 0。', line);
      }
      return Math.floor(left / right);
    }
    if (op === '%') {
      if (right === 0) {
        throw makeError('ZeroDivisionError', 'Modulo by zero', '不能对 0 取余。',
          '检查一下除数是不是 0。', line);
      }
      return left - Math.floor(left / right) * right;
    }
    if (op === '**') {
      var power = Math.pow(left, right);
      if (!Number.isFinite(power)) {
        throw this.typeError('这次幂运算的结果太大，演示版无法显示。', line);
      }
      return power;
    }
    throw this.typeError('还不认识运算符 ' + op + '。', line);
  };

  Interpreter.prototype.evaluateCompare = function (expression) {
    var left = this.evaluate(expression.left);
    for (var i = 0; i < expression.pairs.length; i += 1) {
      var pair = expression.pairs[i];
      var right = this.evaluate(pair.right);
      var matches = this.compareValues(pair.op, left, right, pair.line);
      if (!matches) return false;
      left = right;
    }
    return true;
  };

  Interpreter.prototype.compareValues = function (op, left, right, line) {
    if (op === '==') return valuesEqual(left, right);
    if (op === '!=') return !valuesEqual(left, right);

    var bothNumbers = typeof left === 'number' && typeof right === 'number';
    var bothStrings = typeof left === 'string' && typeof right === 'string';
    if (!bothNumbers && !bothStrings) {
      throw this.typeError('不能直接比较 ' + displayValue(left) + ' 和 ' +
        displayValue(right) + ' 的大小。', line);
    }

    if (op === '<') return left < right;
    if (op === '<=') return left <= right;
    if (op === '>') return left > right;
    if (op === '>=') return left >= right;
    throw this.typeError('还不认识比较符号 ' + op + '。', line);
  };

  Interpreter.prototype.evaluateIndex = function (expression) {
    var object = this.evaluate(expression.object);
    var index = this.evaluate(expression.index);
    if (typeof index !== 'number' || !Number.isInteger(index)) {
      throw makeError(
        'TypeError',
        'List index must be an integer',
        '列表的位置必须是整数，例如 scores[0]。',
        'Python 的位置从 0 开始数。',
        expression.line
      );
    }

    if (Array.isArray(object) || typeof object === 'string') {
      var length = object.length;
      var actualIndex = index < 0 ? length + index : index;
      if (actualIndex < 0 || actualIndex >= length) {
        throw makeError(
          'IndexError',
          'Index out of range',
          '这个位置超出了范围：' + index + '。',
          '当前长度为 ' + length + '，位置从 0 到 ' + Math.max(0, length - 1) + '。',
          expression.line
        );
      }
      return object[actualIndex];
    }

    throw makeError(
      'TypeError',
      'Value is not subscriptable',
      '只有列表和字符串可以用 [位置] 取值。',
      '',
      expression.line
    );
  };

  Interpreter.prototype.evaluateAttribute = function (expression) {
    var object = this.evaluate(expression.object);
    if (object && object.__module === 'keyword') {
      if (expression.name === 'kwlist') return object.kwlist.slice();
      throw makeError(
        'AttributeError',
        'Unknown module attribute',
        'keyword 模块里没有名为 ' + expression.name + ' 的内容。',
        '本节课用到的属性是 keyword.kwlist。',
        expression.line
      );
    }
    throw makeError(
      'AttributeError',
      'Unsupported attribute access',
      '这个演示版只支持列表和字符串的方法调用。',
      '例如：guests.append("Tom")、name.strip()。',
      expression.line
    );
  };

  Interpreter.prototype.evaluateSlice = function (expression) {
    var object = this.evaluate(expression.object);
    if (!Array.isArray(object) && typeof object !== 'string') {
      throw makeError(
        'TypeError',
        'Value is not sliceable',
        '只有列表和字符串可以做切片。',
        '切片写法例如：scores[1:3]。',
        expression.line
      );
    }
    var start = expression.start ? this.evaluate(expression.start) : null;
    var end = expression.end ? this.evaluate(expression.end) : null;
    var step = expression.step ? this.evaluate(expression.step) : 1;
    var values = { start: start, end: end, step: step };
    Object.keys(values).forEach(function (key) {
      var value = values[key];
      if (value === null) return;
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        throw makeError(
          'TypeError',
          'Slice arguments must be integers',
          '切片的位置和步长都要是整数。',
          '例如：scores[1:4:2]。',
          expression.line
        );
      }
    });
    if (step === 0) {
      throw makeError(
        'ValueError',
        'Slice step cannot be zero',
        '切片的步长不能是 0。',
        '如果不写步长，默认是 1。',
        expression.line
      );
    }

    var length = object.length;
    var result = [];
    if (step > 0) {
      var from = start === null ? 0 : (start < 0 ? Math.max(length + start, 0) : Math.min(start, length));
      var to = end === null ? length : (end < 0 ? Math.max(length + end, 0) : Math.min(end, length));
      for (var i = from; i < to; i += step) result.push(object[i]);
    } else {
      var fromBack = start === null ? length - 1 : (start < 0 ? length + start : start);
      if (fromBack < -1) fromBack = -1;
      if (fromBack >= length) fromBack = length - 1;
      var toBack = end === null ? -1 : (end < 0 ? length + end : end);
      if (toBack < -1) toBack = -1;
      if (toBack >= length) toBack = length - 1;
      for (var j = fromBack; j > toBack; j += step) result.push(object[j]);
    }
    return typeof object === 'string' ? result.join('') : result;
  };

  Interpreter.prototype.evaluateCallArguments = function (expression) {
    var args = [];
    var kwargs = {};
    var i;
    for (i = 0; i < expression.args.length; i += 1) {
      args.push(this.evaluate(expression.args[i]));
    }
    var keywordArgs = expression.kwargs || [];
    for (i = 0; i < keywordArgs.length; i += 1) {
      var keyword = keywordArgs[i];
      if (Object.prototype.hasOwnProperty.call(kwargs, keyword.name)) {
        throw makeError(
          'TypeError',
          'Duplicate keyword argument',
          '关键字参数 ' + keyword.name + ' 写了两次。',
          '每个关键字参数只保留一个。',
          expression.line
        );
      }
      kwargs[keyword.name] = this.evaluate(keyword.value);
    }
    return { args: args, kwargs: kwargs };
  };

  Interpreter.prototype.checkKeywordNames = function (kwargs, allowed, line) {
    var keys = Object.keys(kwargs || {});
    for (var i = 0; i < keys.length; i += 1) {
      if (allowed.indexOf(keys[i]) === -1) {
        throw makeError(
          'TypeError',
          'Unexpected keyword argument',
          '这里不支持参数 ' + keys[i] + '。',
          '检查一下参数名，或者去掉 ' + keys[i] + '=...。',
          line
        );
      }
    }
  };

  Interpreter.prototype.rejectKeywords = function (name, kwargs, line) {
    var keys = Object.keys(kwargs || {});
    if (keys.length) {
      throw makeError(
        'TypeError',
        'Unexpected keyword argument',
        name + '() 暂不支持关键字参数 ' + keys[0] + '。',
        '去掉 ' + keys[0] + '=... 再试试。',
        line
      );
    }
  };

  Interpreter.prototype.evaluateCall = function (expression) {
    if (expression.callee.type === 'Attribute') {
      var receiver = this.evaluate(expression.callee.object);
      var methodArgs = this.evaluateCallArguments(expression);
      return this.callMethod(receiver, expression.callee.name, methodArgs.args, methodArgs.kwargs, expression.line);
    }
    if (expression.callee.type !== 'Variable') {
      throw makeError(
        'TypeError',
        'Unsupported call target',
        '这个演示版只支持直接调用内置函数或列表、字符串的方法。',
        '可以试试 print()、len()、range()。',
        expression.line
      );
    }

    var name = expression.callee.name;
    var evaluated = this.evaluateCallArguments(expression);
    var args = evaluated.args;
    var kwargs = evaluated.kwargs;

    if (name === 'print') {
      this.checkKeywordNames(kwargs, ['sep', 'end'], expression.line);
      var sep = kwargs.sep === undefined ? ' ' : kwargs.sep;
      var end = kwargs.end === undefined ? '\n' : kwargs.end;
      if (typeof sep !== 'string' || typeof end !== 'string') {
        throw this.typeError('print 的 sep 和 end 参数必须是字符串。', expression.line);
      }
      var text = args.map(printString).join(sep) + end;
      this.addOutput(text);
      return null;
    }

    this.rejectKeywords(name, kwargs, expression.line);

    if (name === 'input') {
      if (args.length > 1) {
        throw makeError(
          'TypeError',
          'Wrong argument count',
          'input() 最多接受一个提示文字。',
          '例如：input()，或者 input("请输入年龄：")。',
          expression.line
        );
      }
      if (this.inputIndex >= this.sampleInputs.length) {
        throw makeError(
          'RuntimeError',
          'No sample input',
          'input() 需要示例输入，但代码里还没有提供。',
          '在代码最上面写一行 # 输入示例：18，再运行。',
          expression.line
        );
      }
      return this.sampleInputs[this.inputIndex++];
    }

    if (name === 'len') {
      this.requireArgCount(name, args, 1, expression.line);
      if (Array.isArray(args[0]) || typeof args[0] === 'string') return args[0].length;
      throw this.typeError('len() 只能用来量列表或字符串的长度。', expression.line);
    }

    if (name === 'range') {
      return this.makeRange(args, expression.line);
    }

    if (name === 'int') {
      this.requireArgCount(name, args, 1, expression.line);
      if (typeof args[0] === 'boolean') return args[0] ? 1 : 0;
      if (typeof args[0] === 'number') return Math.trunc(args[0]);
      if (typeof args[0] === 'string' && /^[+-]?\d+$/.test(args[0].trim())) {
        return parseInt(args[0].trim(), 10);
      }
      throw this.typeError('int() 无法把这个值变成整数：' + displayValue(args[0]) + '。', expression.line);
    }

    if (name === 'float') {
      this.requireArgCount(name, args, 1, expression.line);
      var floatValue = typeof args[0] === 'number' ? args[0] : Number(args[0]);
      if (typeof args[0] === 'boolean') return args[0] ? 1 : 0;
      if (!Number.isNaN(floatValue)) return floatValue;
      throw this.typeError('float() 无法把这个值变成小数：' + displayValue(args[0]) + '。', expression.line);
    }

    if (name === 'str') {
      this.requireArgCount(name, args, 1, expression.line);
      return printString(args[0]);
    }

    if (name === 'abs') {
      this.requireArgCount(name, args, 1, expression.line);
      if (typeof args[0] !== 'number') {
        throw this.typeError('abs() 只接受数字。', expression.line);
      }
      return Math.abs(args[0]);
    }

    if (name === 'sum') {
      this.requireArgCount(name, args, 1, expression.line);
      if (!Array.isArray(args[0])) {
        throw this.typeError('sum() 只接受列表。', expression.line);
      }
      var total = 0;
      for (var i = 0; i < args[0].length; i += 1) {
        if (typeof args[0][i] !== 'number') {
          throw this.typeError('sum() 只能累加数字。', expression.line);
        }
        total += args[0][i];
      }
      return total;
    }

    if (name === 'max' || name === 'min') {
      if (args.length === 0) {
        throw makeError(
          'TypeError',
          'Wrong argument count',
          name + '() 至少需要一个参数。',
          '例如：' + name + '(scores)。',
          expression.line
        );
      }
      var items;
      if (args.length === 1 && (Array.isArray(args[0]) || typeof args[0] === 'string')) {
        items = Array.prototype.slice.call(args[0]);
      } else {
        items = args.slice();
      }
      if (!items.length) {
        throw makeError(
          'ValueError',
          'Empty argument',
          name + '() 不能用于空列表。',
          '先确认列表里有元素。',
          expression.line
        );
      }
      var best = items[0];
      for (var m = 1; m < items.length; m += 1) {
        if (this.compareValues(name === 'max' ? '>' : '<', items[m], best, expression.line)) {
          best = items[m];
        }
      }
      return best;
    }

    if (name === 'list') {
      if (args.length > 1) {
        throw makeError(
          'TypeError',
          'Wrong argument count',
          'list() 最多接受一个参数。',
          '例如：list(range(1, 5))。',
          expression.line
        );
      }
      if (!args.length) return [];
      if (Array.isArray(args[0])) return args[0].slice();
      if (typeof args[0] === 'string') return args[0].split('');
      if (args[0] instanceof RangeValue) return args[0].toArray();
      throw this.typeError('list() 暂时只支持列表、字符串或 range()。', expression.line);
    }

    throw makeError(
      'NameError',
      'Unsupported built-in function',
      '演示版还不认识函数 ' + name + '()。',
      '当前支持 print、len、range、int、str、float、abs、sum、max、min、list、input。',
      expression.line
    );
  };

  Interpreter.prototype.callMethod = function (receiver, name, args, kwargs, line) {
    if (Array.isArray(receiver)) {
      return this.callListMethod(receiver, name, args, kwargs, line);
    }
    if (typeof receiver === 'string') {
      return this.callStringMethod(receiver, name, args, kwargs, line);
    }
    throw makeError(
      'AttributeError',
      'Unsupported method',
      '只有列表和字符串可以调用方法。',
      '例如：guests.append("Tom")、name.strip()。',
      line
    );
  };

  Interpreter.prototype.callListMethod = function (list, name, args, kwargs, line) {
    this.checkKeywordNames(kwargs, name === 'sort' ? ['reverse'] : [], line);

    if (name === 'append') {
      this.requireArgCount(name, args, 1, line);
      list.push(cloneValue(args[0]));
      return null;
    }

    if (name === 'pop') {
      if (args.length > 1) {
        throw makeError('TypeError', 'Wrong argument count', 'pop() 最多接受一个位置参数。',
          '例如：guests.pop() 或 guests.pop(0)。', line);
      }
      if (!list.length) {
        throw makeError('IndexError', 'Pop from empty list', '空列表不能再弹出元素。',
          '先确认列表里有内容。', line);
      }
      var popIndex = args.length ? args[0] : list.length - 1;
      if (typeof popIndex !== 'number' || !Number.isInteger(popIndex)) {
        throw makeError('TypeError', 'List index must be an integer', 'pop() 的位置必须是整数。',
          '例如：guests.pop(0)。', line);
      }
      if (popIndex < 0) popIndex += list.length;
      if (popIndex < 0 || popIndex >= list.length) {
        throw makeError('IndexError', 'Index out of range', '这个位置超出了列表范围：' + popIndex + '。',
          '列表长度是 ' + list.length + '，位置从 0 开始。', line);
      }
      return list.splice(popIndex, 1)[0];
    }

    if (name === 'insert') {
      this.requireArgCount(name, args, 2, line);
      var insertIndex = args[0];
      if (typeof insertIndex !== 'number' || !Number.isInteger(insertIndex)) {
        throw makeError('TypeError', 'List index must be an integer', 'insert() 的第一个参数必须是整数位置。',
          '例如：guests.insert(1, "Tom")。', line);
      }
      if (insertIndex < 0) insertIndex = Math.max(0, list.length + insertIndex);
      if (insertIndex > list.length) insertIndex = list.length;
      list.splice(insertIndex, 0, cloneValue(args[1]));
      return null;
    }

    if (name === 'remove') {
      this.requireArgCount(name, args, 1, line);
      var found = -1;
      for (var r = 0; r < list.length; r += 1) {
        if (valuesEqual(list[r], args[0])) { found = r; break; }
      }
      if (found === -1) {
        throw makeError('ValueError', 'Value not in list', '列表里没有找到要删除的元素。',
          '先用 print() 看看列表里有什么。', line);
      }
      list.splice(found, 1);
      return null;
    }

    if (name === 'clear') {
      this.requireArgCount(name, args, 0, line);
      list.length = 0;
      return null;
    }

    if (name === 'sort') {
      this.requireArgCount(name, args, 0, line);
      var reverse = kwargs.reverse === undefined ? false : kwargs.reverse;
      if (typeof reverse !== 'boolean') {
        throw this.typeError('sort(reverse=...) 的 reverse 必须是 True 或 False。', line);
      }
      if (!list.length) return null;
      var firstType = typeof list[0];
      if (firstType !== 'number' && firstType !== 'string') {
        throw this.typeError('演示版暂时只能排序数字列表或字符串列表。', line);
      }
      for (var s = 1; s < list.length; s += 1) {
        if (typeof list[s] !== firstType) {
          throw this.typeError('列表里的元素类型要相同，才能比较大小。', line);
        }
      }
      var direction = reverse ? -1 : 1;
      list.sort(function (a, b) {
        if (a < b) return -direction;
        if (a > b) return direction;
        return 0;
      });
      return null;
    }

    if (name === 'reverse') {
      this.requireArgCount(name, args, 0, line);
      list.reverse();
      return null;
    }

    throw makeError(
      'AttributeError',
      'Unsupported list method',
      '列表没有方法 ' + name + '()。',
      '常见方法：append、pop、insert、remove、sort、reverse。',
      line
    );
  };

  Interpreter.prototype.callStringMethod = function (text, name, args, kwargs, line) {
    this.checkKeywordNames(kwargs, [], line);

    if (name === 'upper' || name === 'lower' || name === 'title' || name === 'capitalize') {
      this.requireArgCount(name, args, 0, line);
      if (name === 'upper') return text.toUpperCase();
      if (name === 'lower') return text.toLowerCase();
      if (name === 'capitalize') {
        if (!text.length) return text;
        return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
      }
      return text.toLowerCase().replace(/(^|[\s\-'\(])([a-z])/g, function (match, before, letter) {
        return before + letter.toUpperCase();
      });
    }

    if (name === 'strip' || name === 'lstrip' || name === 'rstrip') {
      if (args.length > 1) {
        throw makeError('TypeError', 'Wrong argument count', name + '() 最多接受一个字符集合。',
          '例如：text.strip() 或 text.strip(" ")。', line);
      }
      var chars = args.length ? args[0] : null;
      if (chars !== null && typeof chars !== 'string') {
        throw this.typeError(name + '() 的参数必须是一个字符串。', line);
      }
      var startIndex = 0;
      var endIndex = text.length;
      var shouldTrim = function (character) {
        return chars === null ? /\s/.test(character) : chars.indexOf(character) !== -1;
      };
      if (name !== 'rstrip') {
        while (startIndex < endIndex && shouldTrim(text.charAt(startIndex))) startIndex += 1;
      }
      if (name !== 'lstrip') {
        while (endIndex > startIndex && shouldTrim(text.charAt(endIndex - 1))) endIndex -= 1;
      }
      return text.slice(startIndex, endIndex);
    }

    if (name === 'find') {
      if (args.length < 1 || args.length > 2) {
        throw makeError('TypeError', 'Wrong argument count', 'find() 需要 1 个或 2 个参数。',
          '例如：text.find("day")。', line);
      }
      if (typeof args[0] !== 'string') {
        throw this.typeError('find() 要查找的内容必须是字符串。', line);
      }
      var startAt = args.length > 1 ? args[1] : 0;
      if (typeof startAt !== 'number' || !Number.isInteger(startAt)) {
        throw this.typeError('find() 的起始位置必须是整数。', line);
      }
      if (startAt < 0) startAt = Math.max(text.length + startAt, 0);
      return text.indexOf(args[0], startAt);
    }

    if (name === 'replace') {
      this.requireArgCount(name, args, 2, line);
      if (typeof args[0] !== 'string' || typeof args[1] !== 'string') {
        throw this.typeError('replace() 的两个参数都必须是字符串。', line);
      }
      if (!args[0].length) throw this.typeError('replace() 要替换的内容不能是空字符串。', line);
      return text.split(args[0]).join(args[1]);
    }

    if (name === 'split') {
      if (args.length > 1) {
        throw makeError('TypeError', 'Wrong argument count', 'split() 最多接受一个分隔符。',
          '例如：text.split(",")。', line);
      }
      if (!args.length) {
        var trimmed = text.trim();
        if (!trimmed.length) return [];
        return trimmed.split(/\s+/);
      }
      if (typeof args[0] !== 'string') {
        throw this.typeError('split() 的分隔符必须是字符串。', line);
      }
      if (!args[0].length) throw this.typeError('split() 的分隔符不能是空字符串。', line);
      return text.split(args[0]);
    }

    throw makeError(
      'AttributeError',
      'Unsupported string method',
      '字符串没有方法 ' + name + '()。',
      '常见方法：upper、lower、title、strip、find、replace、split。',
      line
    );
  };

  Interpreter.prototype.formatPercent = function (template, value, line) {
    var output = '';
    var used = false;
    for (var i = 0; i < template.length; i += 1) {
      var ch = template.charAt(i);
      if (ch !== '%') {
        output += ch;
        continue;
      }
      if (template.charAt(i + 1) === '%') {
        output += '%';
        i += 1;
        continue;
      }
      var rest = template.slice(i + 1);
      var match = rest.match(/^([0-9]+)?(?:\.([0-9]+))?([sdf])/);
      if (!match) {
        throw this.typeError('字符串里的 % 后面需要是 s、d 或 f，或者用 %% 表示百分号。', line);
      }
      if (used) {
        throw this.typeError('演示版的一次格式化只支持一个占位符。', line);
      }
      used = true;
      var width = match[1] ? parseInt(match[1], 10) : 0;
      var precision = match[2] ? parseInt(match[2], 10) : null;
      var spec = match[3];
      var replacement;
      if (spec === 's') {
        replacement = printString(value);
      } else {
        var numberValue = typeof value === 'number' ? value : Number(value);
        if (typeof value === 'boolean' || Number.isNaN(numberValue)) {
          throw this.typeError('格式 ' + spec + ' 需要数字。', line);
        }
        replacement = spec === 'd'
          ? String(Math.trunc(numberValue))
          : numberValue.toFixed(precision === null ? 6 : precision);
      }
      while (replacement.length < width) replacement = ' ' + replacement;
      output += replacement;
      i += match[0].length;
    }
    if (!used) {
      throw this.typeError('字符串里没有可以填入的 % 占位符。', line);
    }
    return output;
  };

  Interpreter.prototype.requireArgCount = function (name, args, count, line) {
    if (args.length !== count) {
      throw makeError(
        'TypeError',
        'Wrong argument count',
        name + '() 需要 ' + count + ' 个参数，现在给了 ' + args.length + ' 个。',
        '检查括号里的内容，参数之间用英文逗号隔开。',
        line
      );
    }
  };

  Interpreter.prototype.makeRange = function (args, line) {
    if (args.length < 1 || args.length > 3) {
      throw makeError(
        'TypeError',
        'Wrong argument count',
        'range() 需要 1 到 3 个参数。',
        '例如：range(3)、range(1, 4)，或 range(0, 6, 2)。',
        line
      );
    }
    for (var i = 0; i < args.length; i += 1) {
      if (typeof args[i] !== 'number' || !Number.isInteger(args[i])) {
        throw makeError(
          'TypeError',
          'Range arguments must be integers',
          'range() 的参数需要是整数。',
          '例如：range(3) 会得到 0、1、2。',
          line
        );
      }
    }

    var start = args.length === 1 ? 0 : args[0];
    var stop = args.length === 1 ? args[0] : args[1];
    var step = args.length === 3 ? args[2] : 1;
    if (step === 0) {
      throw makeError('ValueError', 'Range step cannot be zero',
        'range() 的步长不能是 0。', '例如 range(0, 5, 2) 表示每次增加 2。', line);
    }

    var range = new RangeValue(start, stop, step);
    if (range.length() > this.maxLoopIterations) {
      throw makeError(
        'RuntimeError',
        'Range is too long',
        '这个 range() 生成的数字太多了，演示版先不支持这么长的循环。',
        '把范围改小一点再试试。',
        line
      );
    }
    return range;
  };

  function RangeValue(start, stop, step) {
    this.start = start;
    this.stop = stop;
    this.step = step;
  }

  RangeValue.prototype.toArray = function () {
    var result = [];
    if (this.step > 0) {
      for (var i = this.start; i < this.stop; i += this.step) result.push(i);
    } else {
      for (var j = this.start; j > this.stop; j += this.step) result.push(j);
    }
    return result;
  };

  RangeValue.prototype.length = function () {
    return this.toArray().length;
  };

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  function run(source, options) {
    var code = String(source == null ? '' : source).replace(/\r\n?/g, '\n');
    var lines = code.split('\n');
    var tokens;
    var program;

    try {
      var lexer = new Lexer(code);
      tokens = lexer.tokenize();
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
          lineCount: lines.length,
          stepCount: 0
        }
      };
    }

    var interpreter = new Interpreter(program, code, options);
    return interpreter.run();
  }

  return {
    version: VERSION,
    run: run,
    displayValue: displayValue,
    typeLabel: function (type) { return TYPE_LABELS[type] || type; },
    supported: [
      '变量与赋值',
      '算术与比较运算',
      'if / elif / else',
      'for / while / break / continue',
      '列表与索引',
      'print / len / range / int / str'
    ]
  };
});
