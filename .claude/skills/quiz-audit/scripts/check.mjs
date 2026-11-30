#!/usr/bin/env node
// 机械一致性检查：凡是能用规则判定的问题都在这里查，不需要人判断。
// 用法：node .claude/skills/quiz-audit/scripts/check.mjs [--root <仓库>] [--json <输出路径>] [--sim <次数>]
// 退出码：有 error 时为 1，只有 warn 时为 0。
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, loadQuiz, codeOf, allCodes, findHistorian, parseRosterTable, lineOf } from './lib.mjs';

const argv = process.argv.slice(2);
const root = repoRoot(argv);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const simN = argv.includes('--sim') ? +argv[argv.indexOf('--sim') + 1] : 4000;

const Q = loadQuiz(root);
const { html, PARADIGM_LIST, PARADIGMS, HISTORIANS, BANK, AXES } = Q;
const findings = [];
const add = (level, check, msg, where = '') => findings.push({ level, check, msg, where });
const at = needle => { const l = lineOf(html, needle); return l ? `index.html:${l}` : 'index.html'; };

// ---------- A. 32 型与镜像 ----------
const codes = allCodes();
if (PARADIGM_LIST.length !== 32) add('error', 'types', `PARADIGM_LIST 有 ${PARADIGM_LIST.length} 型，应为 32`);
const seen = new Set();
for (const p of PARADIGM_LIST) {
  if (seen.has(p.code)) add('error', 'types', `类型代码重复：${p.code}`, at(`code: '${p.code}'`));
  seen.add(p.code);
}
for (const c of codes) {
  const p = PARADIGMS[c];
  if (!p) { add('error', 'types', `缺少类型 ${c}`); continue; }
  for (const k of ['name', 'tag', 'motto', 'desc', 'scholars', 'works']) if (!p[k]) add('error', 'types', `${c} 缺少字段 ${k}`, at(`code: '${c}'`));
  for (const k of ['intuition', 'tension', 'dialogue']) if (!p.essay || !p.essay[k]) add('error', 'types', `${c} 缺少解读段落 ${k}`, at(`code: '${c}'`));
  const opp = Q.getOppositeCode(c);
  const d = p.essay?.dialogue || '';
  if (!d.includes(opp)) add('error', 'mirror', `${c} 的镜像段应引用 ${opp}`, at(`code: '${c}'`));
  else if (PARADIGMS[opp] && !d.includes(PARADIGMS[opp].name)) add('error', 'mirror', `${c} 的镜像段引用了 ${opp}，但类型名不是现名“${PARADIGMS[opp].name}”`, at(`code: '${c}'`));
}

// ---------- B. 人物数据 ----------
const names = new Map();
for (const h of HISTORIANS) {
  const w = at(`name: '${h.name}'`);
  if (names.has(h.name)) add('error', 'roster', `人物重复：${h.name}`, w);
  names.set(h.name, h);
  if (!Array.isArray(h.vec) || h.vec.length !== 5) { add('error', 'roster', `${h.name} 的 vec 不是五维`, w); continue; }
  if (h.vec.some(v => typeof v !== 'number' || v < -1 || v > 1)) add('error', 'roster', `${h.name} 的坐标超出 [-1, 1]`, w);
  if (codeOf(h.vec) !== h.code) add('error', 'roster', `${h.name} 的坐标对应 ${codeOf(h.vec)}，标注却是 ${h.code}`, w);
  h.vec.forEach((v, i) => { if (v === 0) add('warn', 'roster', `${h.name} 的第 ${i + 1} 维取 0，类型字母按正负号判定会落到负极`, w); });
  if (!h.desc) add('error', 'roster', `${h.name} 缺少 desc`, w);
  if (typeof h.disc !== 'string') add('error', 'roster', `${h.name} 的 disc 应为字符串`, w);
  for (const k of ['desc', 'note']) if (h[k] && /["<>]/.test(h[k])) add('error', 'roster', `${h.name} 的 ${k} 含有半角引号或尖括号，会破坏 HTML 属性`, w);
}

// ---------- C. 类型代表人物与名单一致 ----------
for (const p of PARADIGM_LIST) {
  for (const raw of p.scholars.split('、')) {
    const name = raw.replace(/（.*?）/g, '').trim();
    if (!name) continue;
    const hit = findHistorian(HISTORIANS, name);
    if (!hit.length) add('warn', 'scholars', `${p.code} 的代表人物“${name}”不在人物名单里`, at(p.scholars));
    else if (hit.length > 1) add('warn', 'scholars', `${p.code} 的代表人物“${name}”匹配到多人：${hit.map(h => h.name).join('、')}`, at(p.scholars));
    else if (hit[0].code !== p.code) add('error', 'scholars', `“${name}”列为 ${p.code} 的代表人物，名单里却是 ${hit[0].code}`, at(p.scholars));
  }
}
const cellCount = {};
HISTORIANS.forEach(h => { cellCount[h.code] = (cellCount[h.code] || 0) + 1; });
for (const c of codes) if (!cellCount[c]) add('error', 'coverage', `${c} 没有任何代表人物`);

// ---------- D. 题库 ----------
for (const ax of AXES) {
  const qs = BANK.filter(q => q.axis === ax);
  if (qs.length < 10) add('error', 'bank', `${ax} 维只有 ${qs.length} 题，至少应为 10`);
  for (const q of qs) {
    const w = at(q.q);
    if (q.opts.length !== 4) { add('error', 'bank', `选项不是 4 个：${q.q}`, w); continue; }
    const vs = q.opts.map(o => o.v).sort((a, b) => a - b).join(',');
    const isSub = q.opts.some(o => o.sub);
    if (ax === 'driver' && !isSub) add('error', 'bank', `动力观题必须是子标签式：${q.q}`, w);
    if (isSub) {
      if (vs !== '-2,-2,2,2') add('error', 'bank', `子标签式题目的分值应为 -2,-2,2,2：${q.q}`, w);
      const want = { epist: ['phil', 'quant', 'herm', 'cons'], driver: ['mat', 'cul', 'ind', 'col'], scale: ['comp', 'total', 'pers', 'local'], stance: ['auto', 'prud', 'chg', 'pres'], view: ['ruler', 'elite', 'ord', 'marg'] }[ax];
      const ok = q.opts.every(o => (o.v < 0 ? want.slice(0, 2) : want.slice(2)).includes(o.sub)) && new Set(q.opts.map(o => o.sub)).size === 4;
      if (!ok) add('error', 'bank', `子标签式题目应各含 ${want.join('/')} 一项，且负极两项、正极两项：${q.q}`, w);
    } else if (vs !== '-2,-1,1,2') add('error', 'bank', `分值应为 -2,-1,1,2：${q.q}`, w);
    const texts = q.opts.map(o => o.t);
    if (new Set(texts).size !== 4) add('error', 'bank', `选项文字重复：${q.q}`, w);
    // 措辞与语气的检查在导向层（lean.mjs scan）
  }
}
const qStd = Q.buildSession('standard').length, qFull = Q.buildSession('full').length;

// ---------- E. 文案里写死的数字 ----------
const nH = HISTORIANS.length;
const texts = [['index.html', html]];
for (const f of ['README.md', 'docs/redesign-32-types.md']) { const p = path.join(root, f); if (fs.existsSync(p)) texts.push([f, fs.readFileSync(p, 'utf8')]); }
for (const [f, t] of texts) {
  const lines = t.split(/\r?\n/);
  lines.forEach((line, i) => {
    // 跳过记录历史改动的行（“18 位 → 70 位”“原 70 人”之类）
    if (/→|原\s*\d+\s*人|此前|上一轮|现行/.test(line)) return;
    for (const m of line.matchAll(/(\d+)\s*位(?:历史)?思想者/g)) if (+m[1] !== nH) add('error', 'counts', `写着 ${m[1]} 位思想者，名单实为 ${nH} 位`, `${f}:${i + 1}`);
    for (const m of line.matchAll(/共\s*(\d+)\s*人/g)) if (f !== 'docs/redesign-32-types.md' || i < 140) if (+m[1] !== nH) add('warn', 'counts', `写着共 ${m[1]} 人，名单实为 ${nH} 人`, `${f}:${i + 1}`);
    if (f === 'docs/redesign-32-types.md') return; // 设计文档记录改动过程，题数以页面和 README 为准
    for (const m of line.matchAll(/(?:共|·|从)\s*(\d+)\s*题/g)) if (![qStd, qFull].includes(+m[1])) add('error', 'counts', `写着 ${m[1]} 题，当前为标准版 ${qStd} / 完整版 ${qFull}`, `${f}:${i + 1}`);
    for (const m of line.matchAll(/每维(?:随机抽)?\s*(\d+)\s*题/g)) if (![qStd / 5, qFull / 5].includes(+m[1])) add('error', 'counts', `写着每维 ${m[1]} 题，当前为 ${qStd / 5} / ${qFull / 5}`, `${f}:${i + 1}`);
  });
}

// ---------- F. 文档人物表与页面同步 ----------
const table = parseRosterTable(root);
if (table) {
  const matched = new Set();
  for (const r of table) {
    const hit = findHistorian(HISTORIANS, r.name);
    const w = `docs/redesign-32-types.md:${r.line}`;
    if (hit.length !== 1) { add('error', 'docs-sync', `文档表第 ${r.no} 号“${r.name}”在页面名单中${hit.length ? '匹配到多人' : '找不到'}`, w); continue; }
    const h = hit[0]; matched.add(h.name);
    if (h.code !== r.code) add('error', 'docs-sync', `“${r.name}”文档为 ${r.code}，页面为 ${h.code}`, w);
    if (h.vec.some((v, i) => Math.abs(v - r.vec[i]) > 1e-9)) add('error', 'docs-sync', `“${r.name}”坐标不一致：文档 [${r.vec}]，页面 [${h.vec}]`, w);
  }
  for (const h of HISTORIANS) if (!matched.has(h.name)) add('error', 'docs-sync', `页面人物“${h.name}”不在文档人物表里`);
  const nos = table.map(r => r.no);
  nos.forEach((n, i) => { if (n !== i + 1) add('warn', 'docs-sync', `文档人物表编号不连续：第 ${i + 1} 行编号为 ${n}`); });
}

// ---------- F2. 文档 32 型总表与页面同步（类型名、代表人物） ----------
{
  const f = 'docs/redesign-32-types.md';
  const docLines = fs.readFileSync(path.join(root, f), 'utf8').split(/\r?\n/);
  const seen = new Set();
  docLines.forEach((line, i) => {
    const m = line.match(/^\| ([EI][AS][mM][OP]-[TB]) \| ([^|]+?) \| ([^|]+?) \|\s*$/);
    if (!m) return;
    const p = PARADIGM_LIST.find(x => x.code === m[1]);
    if (!p) return;
    seen.add(p.code);
    const w = `${f}:${i + 1}`;
    if (m[2] !== p.name) add('error', 'docs-sync', `32 型总表 ${p.code} 名为“${m[2]}”，页面为“${p.name}”`, w);
    if (m[3].replace(/（存疑）$/, '') !== p.scholars) add('error', 'docs-sync', `32 型总表 ${p.code} 的代表人物与页面不同：文档“${m[3]}”，页面“${p.scholars}”`, w);
  });
  for (const p of PARADIGM_LIST) if (!seen.has(p.code)) add('error', 'docs-sync', `32 型总表缺少 ${p.code}`);
}

// ---------- G. 分布与模拟（只给提示） ----------
const singles = codes.filter(c => cellCount[c] === 1);
const crowded = codes.filter(c => cellCount[c] >= 7);
if (crowded.length) add('warn', 'balance', `拥挤格（≥7 人）：${crowded.map(c => c + ' ' + cellCount[c]).join('，')}`);
if (singles.length) add('warn', 'balance', `只有 1 人的格：${singles.join('，')}`);

const st = Q.state;
const top1 = {}; const types = {}; let dialectic = 0;
for (let t = 0; t < simN; t++) {
  st.session = Q.buildSession(t % 2 ? 'full' : 'standard');
  st.answers = st.session.map(() => Math.floor(Math.random() * 4));
  const r = Q.computeResult();
  types[r.code] = (types[r.code] || 0) + 1;
  top1[r.proximity[0].name] = (top1[r.proximity[0].name] || 0) + 1;
  if (r.dialectic) dialectic++;
}
// 理想答题者：每题选与某人坐标同号的最强选项，看能否把此人排到第一。
let selfTop = 0; const notSelf = [];
for (const h of HISTORIANS) {
  st.session = Q.buildSession('full');
  st.answers = st.session.map(q => {
    const k = AXES.indexOf(q.axis), v = h.vec[k];
    if (q.axis === 'driver') {
      const want = v < 0 ? (h.vec[0] > 0 ? 'cul' : 'mat') : (h.vec[4] > 0 ? 'col' : 'ind');
      return q.opts.findIndex(o => o.sub === want);
    }
    // 其余维的子标签式题：人物没有子标签坐标，按符号取该极任一选项，不影响五维得分
    if (q.opts.some(o => o.sub)) return q.opts.findIndex(o => Math.sign(o.v) === Math.sign(v));
    const target = Math.abs(v) >= 0.6 ? Math.sign(v) * 2 : Math.sign(v);
    return q.opts.findIndex(o => o.v === target);
  });
  const r = Q.computeResult();
  if (r.proximity[0].name === h.name) selfTop++; else notSelf.push(h.name);
}
const topShare = Object.entries(top1).sort((a, b) => b[1] - a[1]);
const neverTop = HISTORIANS.filter(h => !top1[h.name]).length;
if (topShare[0][1] / simN > 0.2) add('warn', 'balance', `随机答题时“${topShare[0][0]}”有 ${(100 * topShare[0][1] / simN).toFixed(1)}% 的概率排第一，接近度存在中心偏置`);
const stats = {
  historians: nH, questions: { standard: qStd, full: qFull },
  cells: cellCount, typesReachedInSim: Object.keys(types).length,
  dialecticRate: +(dialectic / simN).toFixed(3),
  top1Leaders: topShare.slice(0, 5).map(([n, c]) => `${n} ${(100 * c / simN).toFixed(1)}%`),
  neverTop1: neverTop, idealSelfTop1: `${selfTop}/${nH}`, idealMisses: notSelf,
};

// ---------- H. 题库设计配额（docs/question-design.md §5–§6，只列缺口，不计入 error / warn） ----------
const SUBS = {
  epist: ['phil', 'quant', 'herm', 'cons'], driver: ['mat', 'cul', 'ind', 'col'],
  scale: ['comp', 'total', 'pers', 'local'], stance: ['auto', 'prud', 'chg', 'pres'], view: ['ruler', 'elite', 'ord', 'marg'],
};
const AXES_LABEL = { epist: '认识论', driver: '动力观', scale: '尺度观', stance: '史家立场', view: '视角' };
const design = [];
const subQs = (qs, s) => qs.filter(q => q.opts.some(o => o.sub === s)).length;
for (const ax of AXES) {
  const qs = BANK.filter(q => q.axis === ax);
  if (qs.some(q => !q.kind || q.stage === undefined || !q.field)) { design.push(`${ax}：有题目缺少 stage / kind / field 标注`); continue; }
  const n = k => qs.filter(q => q.kind === k).length;
  const practice = qs.filter(q => q.kind === 'practice');
  const stages = new Set(practice.map(q => q.stage)).size;
  const field = f => qs.filter(q => q.field === f).length;
  const gaps = [];
  if (n('practice') < 5 || n('practice') > 6) gaps.push(`做法题 ${n('practice')}（应 5–6）`);
  if (n('attitude') !== 2) gaps.push(`态度题 ${n('attitude')}（应 2）`);
  if (n('taste') < 2 || n('taste') > 3) gaps.push(`口味题 ${n('taste')}（应 2–3）`);
  if (ax !== 'stance' && stages < 4) gaps.push(`做法题只覆盖 ${stages} 个环节（应 ≥ 4）`);
  if (field('cul') < 3) gaps.push(`文化与观念 ${field('cul')} 道（应 ≥ 3）`);
  if (ax !== 'epist' && !qs.some(q => q.idea)) gaps.push('没有观念史材料（应 ≥ 1）');
  for (const [f, label] of [['pol', '政治与制度'], ['soc', '社会与经济'], ['geo', '跨地域与环境']]) if (!field(f)) gaps.push(`缺${label}`);
  if (ax !== 'stance' && !qs.some(q => q.silence)) gaps.push('缺“史料匮乏或沉默”情境');
  const thin = SUBS[ax].filter(s => subQs(qs, s) < 4);
  if (thin.length) gaps.push(`子标签不足 4 题：${thin.join('、')}`);
  // 标准版随机抽题时 §6.2 约束被违反的比例
  const k = Math.round(qStd / AXES.length), trials = 10000;
  let bad = 0;
  for (let t = 0; t < trials; t++) {
    const pick = [...qs].sort(() => Math.random() - 0.5).slice(0, k);
    const c = kk => pick.filter(q => q.kind === kk).length;
    const ok = c('practice') >= 4 && c('attitude') >= 1 && c('taste') >= 1 &&
      pick.filter(q => q.field === 'cul').length >= 2 &&
      new Set(pick.filter(q => q.kind === 'practice').map(q => q.stage)).size >= 3 &&
      SUBS[ax].every(s => subQs(pick, s) >= 2);
    if (!ok) bad++;
  }
  gaps.push(`标准版不分层抽样时违反约束 ${(100 * bad / trials).toFixed(0)}%`);
  design.push(`${AXES_LABEL[ax] || ax}：${gaps.join('；')}`);
}

// ---------- 输出 ----------
const errs = findings.filter(f => f.level === 'error'), warns = findings.filter(f => f.level === 'warn');
const out = [];
out.push(`# 机械检查结果\n\nerror ${errs.length} · warn ${warns.length}\n`);
for (const [title, list] of [['Error', errs], ['Warn', warns]]) {
  if (!list.length) continue;
  out.push(`## ${title}\n`);
  for (const f of list) out.push(`- [${f.check}] ${f.msg}${f.where ? ` (${f.where})` : ''}`);
  out.push('');
}
out.push('## 统计\n');
out.push(`- 人物 ${stats.historians}，题目 标准版 ${qStd} / 完整版 ${qFull}`);
out.push(`- 模拟 ${simN} 次：到达类型 ${stats.typesReachedInSim}/32，辩证型 ${(stats.dialecticRate * 100).toFixed(1)}%`);
out.push(`- 随机答题排第一最多的人：${stats.top1Leaders.join('，')}；从未排第一 ${neverTop} 人`);
out.push(`- 理想答题者把本人排到第一：${stats.idealSelfTop1}`);
out.push('\n## 题库设计配额（docs/question-design.md，缺口不计入 error / warn）\n');
for (const d of design) out.push(`- ${d}`);
console.log(out.join('\n'));
if (jsonOut) fs.writeFileSync(path.resolve(root, jsonOut), JSON.stringify({ findings, stats, design }, null, 2));
process.exit(errs.length ? 1 : 0);
