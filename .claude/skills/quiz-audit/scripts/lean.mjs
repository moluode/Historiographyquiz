#!/usr/bin/env node
// 导向层：题目与计分会不会把答题者推向某个判断。
//
//   node lean.mjs scan    [--root R] [--json out] [--sim N]   自动指标：措辞、长度、题干暗示、计分与随机化
//   node lean.mjs blind   [--root R] [--seed S]               生成盲评材料 audit/blind.md 与答案键 audit/blind-key.json
//   node lean.mjs unblind <ratings.json> [--root R]           揭盲：比较两极选项的吸引力评分
//
// 自动指标只能发现“看得见”的导向（感叹号、贬义词、篇幅、名人题干）；
// 选项本身哪个听起来更高明，要靠盲评：评分者看不到选项属于哪一极。
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot, loadQuiz, lineOf } from './lib.mjs';

const argv = process.argv.slice(2);
const cmd = argv[0];
const root = repoRoot(argv);
const opt = k => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
const Q = loadQuiz(root);
const { html, BANK, AXES, AXIS_META } = Q;
const auditDir = path.join(root, 'audit');
const qid = (q, i) => `q:${q.axis}:${i}`;
const where = q => { const l = lineOf(html, q.q); return l ? `index.html:${l}` : ''; };
const pole = o => (o.v < 0 ? 'neg' : 'pos');
const poleName = (ax, p) => (p === 'neg' ? AXIS_META[ax].neg : AXIS_META[ax].pos);

// 词表：只用来提示，命中不等于有问题，最终由人判断。
const LEX = {
  absolute: ['绝不', '一切', '唯一', '本质', '根本', '彻底', '完全', '所有', '永远', '从不', '必然', '坚决', '只有', '才是', '毫无'],
  pejorative: ['幻觉', '伪装', '沦为', '套话', '教条', '空疏', '浪漫化', '迷信', '虚妄', '粗暴', '狭隘', '天真', '盲目', '傲慢', '附会', '臆测', '宣传', '陷阱', '投机'],
  approving: ['深刻', '真实', '扎实', '严谨', '敏锐', '丰富', '细致', '尊重', '解放', '平等', '多元', '尊严', '正义', '洞见', '清醒', '有新意', '穿透'],
  hedge: ['谨慎', '尽量', '或许', '可能', '适度', '兼顾', '同时', '先'],
};
const STEM_CUES = ['明显', '显然', '荒谬', '粗暴', '正确', '错误', '当然', '难道', '毫无疑问', '众所周知'];
const hits = (t, list) => list.filter(w => t.includes(w));
// 贬义词若出现在引号里或“被视为/所谓”之后，是在转述别人的评价，不算选项自己贬低他者
const ownPejorative = t => hits(t.replace(/[“"「][^”"」]*[”"」]/g, '').replace(/(被视为|所谓|被斥为|被称为)S{0,6}/g, ''), LEX.pejorative);

function scan() {
  const findings = [];
  const add = (level, check, msg, w = '') => findings.push({ level, check, msg, where: w });
  const perAxis = {};
  AXES.forEach(ax => { perAxis[ax] = { neg: { len: 0, n: 0, absolute: 0, pejorative: 0, approving: 0, hedge: 0, bang: 0 }, pos: { len: 0, n: 0, absolute: 0, pejorative: 0, approving: 0, hedge: 0, bang: 0 } }; });

  BANK.forEach((q, i) => {
    const w = where(q), id = qid(q, i);
    // 题干：名人名言与评价性词语都会给答题者一个“该同意什么”的暗示
    const cue = hits(q.q, STEM_CUES);
    if (cue.length) add('warn', 'stem', `${id} 题干含评价性词语（${cue.join('、')}），可能预设了答案：${q.q}`, w);
    if (/[“"][^”"]{4,}[”"]/.test(q.q) && /说|名言|主张|认为/.test(q.q)) add('info', 'stem', `${id} 题干引用名人观点，注意权威暗示与“同意偏差”：${q.q}`, w);

    const lens = q.opts.map(o => [...o.t].length);
    if (Math.max(...lens) / Math.min(...lens) > 2) add('warn', 'length', `${id} 选项篇幅差异超过 2 倍（${lens.join('/')} 字），长选项往往显得更周全：${q.q}`, w);
    const mean = p => { const xs = q.opts.filter(o => pole(o) === p).map(o => [...o.t].length); return xs.reduce((a, b) => a + b, 0) / xs.length; };
    const ratio = mean('neg') / mean('pos');
    if (ratio > 1.4 || ratio < 1 / 1.4) add('warn', 'length', `${id} 两极选项平均篇幅不对称（${poleName(q.axis, 'neg')} ${mean('neg').toFixed(0)} 字 / ${poleName(q.axis, 'pos')} ${mean('pos').toFixed(0)} 字）：${q.q}`, w);

    const bang = q.opts.filter(o => /[！!]/.test(o.t)).length;
    if (bang > 0 && bang < 4) add('warn', 'tone', `${id} 只有部分选项带感叹号，语气不对称：${q.q}`, w);

    for (const o of q.opts) {
      const A = perAxis[q.axis][pole(o)];
      A.len += [...o.t].length; A.n++;
      for (const k of Object.keys(LEX)) A[k] += (k === 'pejorative' ? ownPejorative(o.t) : hits(o.t, LEX[k])).length;
      A.bang += /[！!]/.test(o.t) ? 1 : 0;
      const pj = ownPejorative(o.t);
      if (pj.length) add('warn', 'disparage', `${id} 选项（${o.v > 0 ? '+' : ''}${o.v}）含贬义词“${pj.join('、')}”，选项借贬低另一种做法来抬高自己：${o.t}`, w);
    }
  });

  // 维度汇总：褒义词、绝对化词、篇幅是否系统地偏向一极
  const axisRows = [];
  for (const ax of AXES) {
    const { neg, pos } = perAxis[ax];
    axisRows.push({ ax, negLen: +(neg.len / neg.n).toFixed(1), posLen: +(pos.len / pos.n).toFixed(1), neg, pos });
    for (const k of ['approving', 'pejorative', 'absolute']) {
      const a = neg[k], b = pos[k];
      if (Math.abs(a - b) >= 3 && Math.max(a, b) >= 2 * Math.max(1, Math.min(a, b))) {
        const more = a > b ? poleName(ax, 'neg') : poleName(ax, 'pos');
        add('warn', 'axis-lean', `${AXIS_META[ax].name}：${({ approving: '褒义词', pejorative: '贬义词', absolute: '绝对化词' })[k]}集中在“${more}”一侧（${poleName(ax, 'neg')} ${a} / ${poleName(ax, 'pos')} ${b}）`);
      }
    }
  }

  // 计分与随机化：随机作答时字母应各占一半；选项顺序应真正打乱
  const simN = +(opt('--sim') || 4000);
  const st = Q.state;
  const letterNeg = Object.fromEntries(AXES.map(a => [a, 0]));
  const tie = Object.fromEntries(AXES.map(a => [a, { n: 0, neg: 0 }]));
  const pos = [0, 0, 0, 0]; const types = {};
  const idx = { epist: 0, driver: 1, scale: 2, stance: 3, view: 5 };
  const negLetter = { epist: 'E', driver: 'S', scale: 'M', stance: 'O', view: 'T' };
  for (let t = 0; t < simN; t++) {
    st.session = Q.buildSession(t % 2 ? 'full' : 'standard');
    // 只统计强度式题目：子标签式题目有两个 +2 选项，取不到唯一的“最强正向选项”
    st.session.forEach(s => { if (!s.opts.some(o => o.sub)) pos[s.opts.findIndex(o => o.v === 2)]++; });
    st.answers = st.session.map(() => Math.floor(Math.random() * 4));
    const r = Q.computeResult();
    types[r.code] = (types[r.code] || 0) + 1;
    for (const ax of AXES) {
      const isNeg = r.code[idx[ax]] === negLetter[ax];
      if (isNeg) letterNeg[ax]++;
      if (r.axes[ax].mid) { tie[ax].n++; if (isNeg) tie[ax].neg++; }
    }
  }
  for (const ax of AXES) {
    const share = letterNeg[ax] / simN;
    if (Math.abs(share - 0.5) > 0.05) add('warn', 'scoring', `${AXIS_META[ax].name}：随机作答时 ${(share * 100).toFixed(1)}% 落在“${AXIS_META[ax].neg}”，计分偏向一极`);
    if (tie[ax].n && tie[ax].neg / tie[ax].n > 0.6) add('info', 'scoring', `${AXIS_META[ax].name}：中线平局中 ${(100 * tie[ax].neg / tie[ax].n).toFixed(0)}% 判给“${AXIS_META[ax].neg}”（平局规则的兜底方向为负极）`);
  }
  const totalPos = pos.reduce((a, b) => a + b, 0);
  pos.forEach((c, i) => { if (Math.abs(c / totalPos - 0.25) > 0.03) add('warn', 'order', `+2 选项出现在第 ${i + 1} 位的比例为 ${(100 * c / totalPos).toFixed(1)}%，选项顺序没有充分打乱`); });
  const shares = Object.values(types).map(c => c / simN);
  const typeSpread = { max: Math.max(...shares), min: Math.min(...shares), reached: shares.length };
  if (typeSpread.max > 3 / 32) add('warn', 'scoring', `随机作答时最常见类型占 ${(typeSpread.max * 100).toFixed(1)}%（均匀应为 3.1%）`);

  const out = [`# 导向层自动指标\n`];
  const lv = { warn: [], info: [] }; findings.forEach(f => lv[f.level === 'info' ? 'info' : 'warn'].push(f));
  out.push(`warn ${lv.warn.length} · info ${lv.info.length}\n`);
  for (const [t, list] of [['Warn', lv.warn], ['Info', lv.info]]) {
    if (!list.length) continue;
    out.push(`## ${t}\n`);
    list.forEach(f => out.push(`- [${f.check}] ${f.msg}${f.where ? ` (${f.where})` : ''}`));
    out.push('');
  }
  out.push('## 各维两极对照\n');
  out.push('| 维 | 平均字数（负极/正极） | 褒义词 | 贬义词 | 绝对化词 | 感叹号 |');
  out.push('|---|---|---|---|---|---|');
  axisRows.forEach(r => out.push(`| ${AXIS_META[r.ax].name} | ${r.negLen} / ${r.posLen} | ${r.neg.approving} / ${r.pos.approving} | ${r.neg.pejorative} / ${r.pos.pejorative} | ${r.neg.absolute} / ${r.pos.absolute} | ${r.neg.bang} / ${r.pos.bang} |`));
  out.push(`\n## 计分模拟（${simN} 次随机作答）\n`);
  AXES.forEach(ax => out.push(`- ${AXIS_META[ax].name}：负极 ${(100 * letterNeg[ax] / simN).toFixed(1)}%；中线 ${(100 * tie[ax].n / simN).toFixed(1)}%`));
  out.push(`- 类型分布：到达 ${typeSpread.reached}/32，最常见 ${(typeSpread.max * 100).toFixed(1)}%，最少见 ${(typeSpread.min * 100).toFixed(1)}%`);
  out.push(`- 最强正向选项出现位置：${pos.map(c => (100 * c / totalPos).toFixed(1) + '%').join(' / ')}`);
  console.log(out.join('\n'));
  if (opt('--json')) fs.writeFileSync(path.resolve(root, opt('--json')), JSON.stringify({ findings, axisRows, letterNeg, tie, typeSpread }, null, 2));
}

// 盲评：去掉分值与子标签，随机重排为 A–D，评分者看不到哪个选项属于哪一极。
function blind() {
  let seed = +(opt('--seed') || Date.now() % 100000);
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const key = {}; const md = [
    '# 题目盲评材料', '',
    '请把自己当作一位受过训练、没有门派偏好的历史学者。对每道题的四个选项分别打分：',
    '',
    '- **吸引力（1–5）**：一位认真的史家读到这个选项，会觉得它有多合理、多成熟。5 = 明显像“标准答案”，1 = 明显是稻草人或令人反感。',
    '- 只看文字本身，不要猜测选项代表哪种立场。',
    '',
    '把结果写成 JSON：`{ "Q01": { "A": 3, "B": 4, "C": 2, "D": 5 }, ... }`，每题可另加 `"note": "…"` 写出让你觉得某个选项更好的具体措辞。', '',
  ];
  // 题号用中性的 Q01–Q50 并打乱题序，评分者无从得知题目属于哪一维
  const qorder = BANK.map((q, i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  qorder.forEach((i, n) => {
    const q = BANK[i];
    const id = 'Q' + String(n + 1).padStart(2, '0');
    const order = q.opts.map((o, k) => [rnd(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    key[id] = { qid: qid(q, i), opts: {} };
    md.push(`## ${id}`, '', q.q, '');
    order.forEach((k, j) => { const L = 'ABCD'[j]; key[id].opts[L] = { v: q.opts[k].v, sub: q.opts[k].sub || null }; md.push(`- ${L}. ${q.opts[k].t}`); });
    md.push('');
  });
  fs.mkdirSync(auditDir, { recursive: true });
  fs.writeFileSync(path.join(auditDir, 'blind.md'), md.join('\n'));
  fs.writeFileSync(path.join(auditDir, 'blind-key.json'), JSON.stringify({ seed, key }, null, 2));
  console.log(`已生成 audit/blind.md（${BANK.length} 题）与答案键 audit/blind-key.json。把 blind.md 交给没有读过答案键和定义文档的评分者。`);
}

// 多位评分者：同一份答案键下的多个评分文件逐项取平均，并报告评分者之间的一致性。
// 单个评分者的结果噪声很大（实测两位评分者在同一批题上的相关只有 0.5 左右），结论应以平均值为准。
function unblind(files) {
  const all = files.map(f => JSON.parse(fs.readFileSync(path.resolve(f), 'utf8')));
  const { key } = JSON.parse(fs.readFileSync(path.join(auditDir, 'blind-key.json'), 'utf8'));
  const ratings = {};
  for (const label of Object.keys(key)) {
    const rs = all.map(a => a[label]).filter(Boolean);
    if (!rs.length) continue;
    const avg = {};
    for (const L of 'ABCD') { const xs = rs.map(r => r[L]).filter(x => typeof x === 'number'); if (xs.length) avg[L] = xs.reduce((a, b) => a + b, 0) / xs.length; }
    avg.note = rs.map(r => r.note).filter(Boolean).join(' / ');
    ratings[label] = avg;
  }
  // 评分者两两之间，按题的吸引力差计算相关
  const gapOf = (r, k) => { const by = { neg: [], pos: [] }; for (const L of 'ABCD') if (typeof r[L] === 'number') (k[L].v < 0 ? by.neg : by.pos).push(r[L]); const m = xs => xs.reduce((a, b) => a + b, 0) / xs.length; return m(by.pos) - m(by.neg); };
  const agree = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const labs = Object.keys(key).filter(l => all[i][l] && all[j][l]);
    const a = labs.map(l => gapOf(all[i][l], key[l].opts)), b = labs.map(l => gapOf(all[j][l], key[l].opts));
    const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length;
    let n = 0, da = 0, db = 0; a.forEach((_, t) => { n += (a[t] - ma) * (b[t] - mb); da += (a[t] - ma) ** 2; db += (b[t] - mb) ** 2; });
    agree.push(`评分者 ${i + 1} 与 ${j + 1}：${(n / Math.sqrt(da * db)).toFixed(2)}`);
  }
  const rows = []; const axis = {};
  for (const [label, r] of Object.entries(ratings)) {
    if (!key[label]) { console.error(`答案键里没有 ${label}，需要用同一次生成的 blind-key.json`); continue; }
    const k = key[label].opts, id = key[label].qid;
    const ax = id.split(':')[1];
    const by = { neg: [], pos: [] }, ext = { neg: null, pos: null };
    for (const L of 'ABCD') { if (typeof r[L] !== 'number') continue; const p = k[L].v < 0 ? 'neg' : 'pos'; by[p].push(r[L]); if (Math.abs(k[L].v) === 2) ext[p] = ext[p] === null ? r[L] : Math.max(ext[p], r[L]); }
    const m = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
    const gap = m(by.pos) - m(by.neg); // 正值：正极选项更有吸引力
    let top = null, best = -1;
    for (const L of 'ABCD') if (r[L] > best) { best = r[L]; top = L; }
    rows.push({ id, ax, gap, extNeg: ext.neg, extPos: ext.pos, top: k[top], note: r.note || '' });
    (axis[ax] = axis[ax] || []).push(gap);
  }
  const out = ['# 盲评揭盲结果', '', `评分者 ${all.length} 位。吸引力差 = 正极选项平均分 − 负极选项平均分。绝对值越大，题目越可能把答题者推向一侧。`, ''];
  if (agree.length) out.push(`评分者一致性（按题的吸引力差计算的相关）：${agree.join('；')}。低于 0.6 时，单题结论只作参考，以各维汇总为准。`, '');
  else out.push('只有 1 位评分者：单题结论噪声较大，建议至少 3 位评分者取平均。', '');
  out.push('## 各维汇总', '', '| 维 | 题数 | 平均吸引力差 | 偏向 |', '|---|---|---|---|');
  for (const ax of AXES) {
    const g = axis[ax] || []; if (!g.length) continue;
    const mean = g.reduce((a, b) => a + b, 0) / g.length;
    out.push(`| ${AXIS_META[ax].name} | ${g.length} | ${mean >= 0 ? '+' : ''}${mean.toFixed(2)} | ${Math.abs(mean) < 0.5 ? '大致平衡' : mean > 0 ? AXIS_META[ax].pos : AXIS_META[ax].neg} |`);
  }
  out.push('', '## 需要复核的题目', '');
  for (const r of rows.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))) {
    const flags = [];
    if (Math.abs(r.gap) >= 1) flags.push(`吸引力差 ${r.gap > 0 ? '+' : ''}${r.gap.toFixed(2)}，偏向“${r.gap > 0 ? AXIS_META[r.ax].pos : AXIS_META[r.ax].neg}”`);
    if (r.extNeg !== null && r.extPos !== null && Math.abs(r.extNeg - r.extPos) >= 2) flags.push(`两端极端选项一个可信一个像稻草人（${AXIS_META[r.ax].neg} ${r.extNeg} / ${AXIS_META[r.ax].pos} ${r.extPos}）`);
    if (flags.length) out.push(`- **${r.id}**：${flags.join('；')}${r.note ? `。评分者说明：${r.note}` : ''}`);
  }
  console.log(out.join('\n'));
}

if (cmd === 'scan') scan();
else if (cmd === 'blind') blind();
else if (cmd === 'unblind') {
  const files = argv.slice(1).filter((a, i, arr) => !a.startsWith('--') && !(i > 0 && arr[i - 1] === '--root'));
  if (!files.length) { console.error('用法：lean.mjs unblind <ratings1.json> [ratings2.json …]'); process.exit(2); }
  unblind(files);
}
else { console.log('用法：lean.mjs scan | blind | unblind <ratings1.json> [ratings2.json …]'); process.exit(2); }
