// 共用工具：从 index.html 载入测试数据，解析文档中的人物名单表。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export function repoRoot(argv) {
  const i = argv.indexOf('--root');
  return path.resolve(i >= 0 ? argv[i + 1] : process.cwd());
}

// 在沙箱里执行 index.html 的内联脚本，取出数据与函数。
export function loadQuiz(root) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('index.html 中没有找到内联 <script>');
  const el = { onclick: null, innerHTML: '', setAttribute() {}, getAttribute() { return null; }, classList: { add() {}, remove() {}, toggle() {} } };
  const sandbox = {
    document: {
      getElementById: () => el, documentElement: el, querySelectorAll: () => [], querySelector: () => el,
      createElement: () => el, body: { appendChild() {}, removeChild() {} }, execCommand() {},
    },
    window: { addEventListener() {}, scrollTo() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) },
    navigator: {}, localStorage: { getItem() { return null; }, setItem() {} },
    setTimeout: () => 0, console, Math, JSON,
  };
  vm.createContext(sandbox);
  const exportNames = ['PARADIGM_LIST', 'PARADIGMS', 'HISTORIANS', 'BANK', 'AXES', 'AXIS_META',
    'buildSession', 'computeResult', 'getOppositeCode', 'state'];
  const exporter = `;globalThis.__quiz = {${exportNames.map(n => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(',')}};`;
  vm.runInContext(m[1] + exporter, sandbox, { filename: 'index.html<script>' });
  return { html, ...sandbox.__quiz };
}

export function codeOf(vec) {
  return (vec[0] > 0 ? 'I' : 'E') + (vec[1] > 0 ? 'A' : 'S') + (vec[2] > 0 ? 'm' : 'M') +
    (vec[3] > 0 ? 'P' : 'O') + '-' + (vec[4] > 0 ? 'B' : 'T');
}

export function allCodes() {
  const out = [];
  for (const a of 'EI') for (const b of 'SA') for (const c of 'Mm') for (const d of 'OP') for (const e of 'TB') out.push(a + b + c + d + '-' + e);
  return out;
}

// 人名匹配：文档与类型代表人物常用简称（“兰克”对“利奥波德·冯·兰克”），按互相包含判定。
const norm = s => s.replace(/[\s·.]/g, '');
export function findHistorian(HISTORIANS, name) {
  const n = norm(name);
  const exact = HISTORIANS.filter(h => norm(h.name) === n);
  if (exact.length) return exact;
  // 简称优先按姓（最后一段）匹配，避免“兰克”误配到“弗兰克”
  const last = s => norm(s.split('·').pop());
  const bySurname = HISTORIANS.filter(h => last(h.name) === n || last(name) === norm(h.name) || last(h.name) === last(name) && last(name).length >= 2);
  if (bySurname.length) return bySurname;
  return HISTORIANS.filter(h => { const hn = norm(h.name); return hn.includes(n) || n.includes(hn); });
}

// 解析 docs/redesign-32-types.md 的人物表：| # | 人物 | 学科 | 类型 | 坐标 | 依据 |
export function parseRosterTable(root) {
  const f = path.join(root, 'docs', 'redesign-32-types.md');
  if (!fs.existsSync(f)) return null;
  const rows = [];
  fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
    const m = line.match(/^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|\s*([EI][SA][Mm][OP]-[TB])\s*\|\s*\[([^\]]+)\]\s*\|/);
    if (m) rows.push({ line: i + 1, no: +m[1], name: m[2], disc: m[3], code: m[4], vec: m[5].split(',').map(Number) });
  });
  return rows;
}

// 给出某段文字在文件中的行号（找不到返回 0）。
export function lineOf(text, needle) {
  const i = text.indexOf(needle);
  return i < 0 ? 0 : text.slice(0, i).split('\n').length;
}
