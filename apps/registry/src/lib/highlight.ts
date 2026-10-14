export type TokenKind =
  | 'comment'
  | 'string'
  | 'number'
  | 'constant'
  | 'keyword'
  | 'function'
  | 'property'
  | 'variable'
  | 'flag'
  | 'operator'
  | 'punctuation';

export interface Token {
  text: string;
  kind?: TokenKind;
}

type Mode = 'shell' | 'json' | 'python' | 'markdown' | 'text';

/** Maps a code block's display label (for example "Core terminal") to a highlighting mode. */
export function languageMode(label: string): Mode {
  const normalized = label.toLowerCase();
  if (normalized.includes('json')) return 'json';
  if (normalized.startsWith('python')) return 'python';
  if (/^(shell|bash|sh|zsh)\b|terminal|^from /.test(normalized) || normalized.includes('argument')) return 'shell';
  if (normalized.startsWith('markdown')) return 'markdown';
  return 'text';
}

/** Labels such as "After trusting the registry" do not name a language; a command with --options is shell. */
function contentMode(code: string, mode: Mode): Mode {
  return mode === 'text' && /(^|\s)--[a-z][\w-]*/i.test(code) ? 'shell' : mode;
}

export function highlight(code: string, label: string): Token[] {
  switch (contentMode(code, languageMode(label))) {
    case 'shell': return highlightShell(code);
    case 'json': return highlightJson(code);
    case 'python': return highlightPython(code);
    case 'markdown': return highlightMarkdown(code);
    default: return highlightText(code);
  }
}

function push(tokens: Token[], text: string, kind?: TokenKind): void {
  if (!text) return;
  const last = tokens[tokens.length - 1];
  if (last && last.kind === kind) last.text += text;
  else tokens.push(kind ? { text, kind } : { text });
}

const SHELL_KEYWORDS = new Set(['export', 'source', 'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'until', 'case', 'esac', 'function', 'local', 'return']);
/** Keywords after which the next word is itself a command. */
const SHELL_COMMAND_PREFIXES = new Set(['if', 'then', 'else', 'elif', 'do', 'while', 'until']);
const SHELL = /(?<comment>#[^\n]*)|(?<string>"(?:[^"\\]|\\[\s\S])*"|'[^']*')|(?<variable>\$\{[^}\n]*\}|\$[A-Za-z_]\w*)|(?<subshell>\$\()|(?<continuation>\\(?=\n|$))|(?<operator>&&|\|\||[|;<>]|=)|(?<newline>\n)|(?<space>[ \t]+)|(?<word>[^\s"'$|;<>=&\\()]+)|(?<other>[\s\S])/g;

function highlightShell(code: string): Token[] {
  const tokens: Token[] = [];
  let commandPosition = true;
  let continued = false;

  for (const match of code.matchAll(SHELL)) {
    const groups = match.groups ?? {};
    const text = match[0];
    if (groups.newline !== undefined) {
      push(tokens, text);
      commandPosition = !continued;
      continued = false;
    } else if (groups.space !== undefined) {
      push(tokens, text);
    } else if (groups.comment !== undefined) {
      push(tokens, text, 'comment');
    } else if (groups.string !== undefined) {
      if (text.startsWith('"')) pushInterpolatedString(tokens, text);
      else push(tokens, text, 'string');
      commandPosition = false;
    } else if (groups.variable !== undefined) {
      push(tokens, text, 'variable');
      commandPosition = false;
    } else if (groups.subshell !== undefined) {
      push(tokens, text, 'punctuation');
      commandPosition = true;
    } else if (groups.continuation !== undefined) {
      push(tokens, text, 'punctuation');
      continued = true;
    } else if (groups.operator !== undefined) {
      push(tokens, text, text === '=' ? 'punctuation' : 'operator');
      commandPosition = text !== '=' && text !== '<' && text !== '>';
    } else if (groups.word !== undefined) {
      const next = code[(match.index ?? 0) + text.length];
      if (text.startsWith('-')) push(tokens, text, 'flag');
      else if (next === '=') push(tokens, text, 'variable');
      else if (commandPosition) push(tokens, text, SHELL_KEYWORDS.has(text) ? 'keyword' : 'function');
      else push(tokens, text);
      commandPosition = commandPosition && SHELL_COMMAND_PREFIXES.has(text);
    } else {
      push(tokens, text, /[()]/.test(text) ? 'punctuation' : undefined);
    }
  }
  return tokens;
}

function pushInterpolatedString(tokens: Token[], text: string): void {
  for (const part of text.split(/(\$\{[^}\n]*\}|\$[A-Za-z_]\w*|\$\(|\))/)) {
    if (!part) continue;
    if (part.startsWith('${') || /^\$[A-Za-z_]/.test(part)) push(tokens, part, 'variable');
    else if (part === '$(' || part === ')') push(tokens, part, 'punctuation');
    else push(tokens, part, 'string');
  }
}

const JSON_PATTERN = /(?<key>"(?:[^"\\\n]|\\.)*"(?=\s*:))|(?<string>"(?:[^"\\\n]|\\.)*")|(?<number>-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(?<constant>\b(?:true|false|null)\b)|(?<punctuation>[{}[\],:])|(?<other>[\s\S])/g;

function highlightJson(code: string): Token[] {
  const tokens: Token[] = [];
  for (const match of code.matchAll(JSON_PATTERN)) {
    const groups = match.groups ?? {};
    if (groups.key !== undefined) push(tokens, match[0], 'property');
    else if (groups.string !== undefined) push(tokens, match[0], 'string');
    else if (groups.number !== undefined) push(tokens, match[0], 'number');
    else if (groups.constant !== undefined) push(tokens, match[0], 'constant');
    else if (groups.punctuation !== undefined) push(tokens, match[0], 'punctuation');
    else push(tokens, match[0]);
  }
  return tokens;
}

const PYTHON_KEYWORDS = new Set(['and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield']);
const PYTHON_CONSTANTS = new Set(['True', 'False', 'None']);
const PYTHON_BUILTINS = new Set(['callable', 'dict', 'getattr', 'hasattr', 'isinstance', 'len', 'list', 'object', 'print', 'range', 'set', 'setattr', 'str', 'int', 'float', 'tuple', 'type', 'super', 'Exception']);
const PYTHON = /(?<comment>#[^\n]*)|(?<string>(?:[rRbBuUfF]{1,2})?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'))|(?<decorator>@[\w.]+)|(?<number>\b\d+(?:\.\d+)?\b)|(?<word>[A-Za-z_]\w*)|(?<operator>->|[=!<>]=|[-+*/%=<>])|(?<punctuation>[()[\]{}:,.])|(?<other>[\s\S])/g;

function highlightPython(code: string): Token[] {
  const tokens: Token[] = [];
  let depth = 0;
  let previousWord = '';

  for (const match of code.matchAll(PYTHON)) {
    const groups = match.groups ?? {};
    const text = match[0];
    const end = (match.index ?? 0) + text.length;
    if (groups.comment !== undefined) push(tokens, text, 'comment');
    else if (groups.string !== undefined) push(tokens, text, 'string');
    else if (groups.decorator !== undefined) push(tokens, text, 'function');
    else if (groups.number !== undefined) push(tokens, text, 'number');
    else if (groups.word !== undefined) {
      const rest = code.slice(end);
      if (PYTHON_KEYWORDS.has(text)) push(tokens, text, 'keyword');
      else if (PYTHON_CONSTANTS.has(text)) push(tokens, text, 'constant');
      else if (previousWord === 'def' || previousWord === 'class' || /^\s*\(/.test(rest) || PYTHON_BUILTINS.has(text)) push(tokens, text, 'function');
      else if (depth > 0 && /^\s*=(?!=)/.test(rest)) push(tokens, text, 'property');
      else if (/^[A-Z][A-Z0-9_]+$/.test(text)) push(tokens, text, 'constant');
      else push(tokens, text);
      previousWord = text;
      continue;
    } else if (groups.operator !== undefined) push(tokens, text, 'operator');
    else if (groups.punctuation !== undefined) {
      if ('([{'.includes(text)) depth += 1;
      else if (')]}'.includes(text)) depth = Math.max(0, depth - 1);
      push(tokens, text, 'punctuation');
    } else push(tokens, text);
    if (!/^\s+$/.test(text)) previousWord = '';
  }
  return tokens;
}

function highlightMarkdown(code: string): Token[] {
  const tokens: Token[] = [];
  let inFrontMatter = false;
  code.split('\n').forEach((line, index, lines) => {
    if (line.trim() === '---') {
      push(tokens, line, 'punctuation');
      inFrontMatter = index === 0;
    } else if (inFrontMatter && /^[\w-]+:/.test(line)) {
      const colon = line.indexOf(':');
      push(tokens, line.slice(0, colon), 'property');
      push(tokens, ':', 'punctuation');
      push(tokens, line.slice(colon + 1), 'string');
    } else if (/^#{1,6}\s/.test(line)) {
      push(tokens, line, 'keyword');
    } else {
      push(tokens, line);
    }
    if (index < lines.length - 1) push(tokens, '\n');
  });
  return tokens;
}

/** Plain text keeps its words; only flow arrows and tree-drawing glyphs are softened. */
function highlightText(code: string): Token[] {
  const tokens: Token[] = [];
  for (const part of code.split(/(->|→|[├└│]──?|│)/)) {
    if (!part) continue;
    push(tokens, part, /^(->|→|[├└│]──?|│)$/.test(part) ? 'punctuation' : undefined);
  }
  return tokens;
}
