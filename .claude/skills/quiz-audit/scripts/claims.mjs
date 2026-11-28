#!/usr/bin/env node
// 条目清单与审查台账。
// 把页面与定义文档拆成可审查的条目，每条带内容哈希；与 audit/ledger.json 比对，
// 只把新增、改动或仍未了结的条目放进本轮队列，已核实且未改动的条目不再重查。
//
// 用法：
//   node claims.mjs scan   [--root R] [--all] [--kind fact,placement,...]   生成 audit/queue.json
//   node claims.mjs record <results.json> --round N [--root R]              把本轮结论写入台账
//   node claims.mjs status [--root R]                                       台账概况与未了结条目
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { repoRoot, loadQuiz } from './lib.mjs';

const argv = process.argv.slice(2);
const cmd = argv[0];
const root = repoRoot(argv);
const auditDir = path.join(root, 'audit');
const ledgerPath = path.join(auditDir, 'ledger.json');
const opt = k => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
const today = () => new Date().toISOString().slice(0, 10);

// 已了结的状态：内容不变就不再进入队列
const CLOSED = new Set(['ok', 'fixed', 'wontfix']);

function loadLedger() {
  if (!fs.existsSync(ledgerPath)) return { version: 1, entries: {} };
  return JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
}
function saveLedger(l) {
  fs.mkdirSync(auditDir, { recursive: true });
  fs.writeFileSync(ledgerPath, JSON.stringify(l, null, 2) + '\n');
}

// 把 dimensions.md 按 “## ” 一级小节切开（每一维一节），节内改动会触发该维全部归类重审。
function dimensionSections() {
  const f = path.join(root, 'docs', 'dimensions.md');
  if (!fs.existsSync(f)) return [];
  const out = []; let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^## (.+)/);
    if (m) { cur = { title: m[1].trim(), text: '' }; out.push(cur); continue; }
    if (cur) cur.text += line + '\n';
  }
  return out;
}
// 小节标题 → 受影响的维度序号（0–4），总则与混淆表影响全部维度
function axesOfSection(title) {
  if (/认识论/.test(title)) return [0];
  if (/动力观/.test(title)) return [1];
  if (/尺度/.test(title)) return [2];
  if (/立场/.test(title)) return [3];
  if (/视角/.test(title)) return [4];
  if (/总则|混淆/.test(title)) return [0, 1, 2, 3, 4];
  return [];
}

function buildClaims() {
  const Q = loadQuiz(root);
  const claims = [];
  const push = (id, kind, text, extra = {}) => claims.push({ id, kind, text, hash: hash(text), ...extra });
  for (const h of Q.HISTORIANS) {
    push(`h:${h.name}:desc`, 'fact', h.desc, { who: h.name });
    if (h.note) push(`h:${h.name}:note`, 'fact', h.note, { who: h.name, priority: 'high' });
    if (h.disc) push(`h:${h.name}:disc`, 'fact', h.disc, { who: h.name });
    push(`h:${h.name}:placement`, 'placement', `${h.code} [${h.vec.join(', ')}] ${h.desc}`, { who: h.name, code: h.code, vec: h.vec });
  }
  for (const p of Q.PARADIGM_LIST) {
    push(`p:${p.code}:works`, 'fact', `${p.scholars}｜${p.works}`, { code: p.code });
    push(`p:${p.code}:motto`, 'fact', p.motto, { code: p.code });
    push(`p:${p.code}:text`, 'consistency', [p.name, p.tag, p.desc, p.essay.intuition, p.essay.tension, p.essay.dialogue].join('\n'), { code: p.code });
  }
  Q.BANK.forEach((q, i) => push(`q:${q.axis}:${i}`, 'wording', q.q + '\n' + q.opts.map(o => `${o.v}${o.sub ? '/' + o.sub : ''} ${o.t}`).join('\n'), { axis: q.axis }));
  for (const s of dimensionSections()) push(`d:${s.title}`, 'definition', s.text, { axes: axesOfSection(s.title) });
  return claims;
}

if (cmd === 'scan') {
  const claims = buildClaims();
  const ledger = loadLedger().entries;
  const kinds = opt('--kind')?.split(',');
  const all = argv.includes('--all');
  // 定义小节改动 → 受影响维度的全部归类条目重审
  const changedAxes = new Set();
  for (const c of claims.filter(c => c.kind === 'definition')) {
    const e = ledger[c.id];
    if (e && e.hash !== c.hash) c.axes.forEach(a => changedAxes.add(a));
  }
  const queue = [];
  for (const c of claims) {
    const e = ledger[c.id];
    let reason = null;
    if (all) reason = '全量';
    else if (!e) reason = '新条目';
    else if (e.hash !== c.hash) reason = '内容改动';
    else if (!CLOSED.has(e.status)) reason = `上轮未了结（${e.status}）`;
    else if (c.kind === 'placement' && changedAxes.size) reason = `定义改动，影响维度 ${[...changedAxes].map(a => a + 1).join('、')}`;
    if (reason && (!kinds || kinds.includes(c.kind))) queue.push({ ...c, reason, previous: e || null });
  }
  // 内容已从页面删除的台账条目
  const ids = new Set(claims.map(c => c.id));
  const removed = Object.keys(ledger).filter(id => !ids.has(id));
  fs.mkdirSync(auditDir, { recursive: true });
  fs.writeFileSync(path.join(auditDir, 'queue.json'), JSON.stringify({ generated: today(), total: claims.length, queue, removed }, null, 2) + '\n');
  const by = {}; queue.forEach(q => { by[q.kind] = (by[q.kind] || 0) + 1; });
  console.log(`条目共 ${claims.length}，本轮待审 ${queue.length}：${Object.entries(by).map(([k, n]) => `${k} ${n}`).join('，') || '无'}`);
  if (changedAxes.size) console.log(`定义改动涉及维度：${[...changedAxes].map(a => a + 1).join('、')}，相关归类已全部入队`);
  if (removed.length) console.log(`台账中有 ${removed.length} 条已不在页面上（可在 record 时清理）：${removed.slice(0, 8).join('，')}${removed.length > 8 ? '…' : ''}`);
  console.log('队列已写入 audit/queue.json');
} else if (cmd === 'record') {
  const file = argv[1];
  const round = +opt('--round');
  if (!file || !round) { console.error('用法：claims.mjs record <results.json> --round N'); process.exit(2); }
  const results = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
  const claims = new Map(buildClaims().map(c => [c.id, c]));
  const ledger = loadLedger();
  let n = 0;
  for (const r of results) {
    const c = claims.get(r.id);
    if (r.status === 'removed') { delete ledger.entries[r.id]; n++; continue; }
    if (!c) { console.error(`跳过：页面上没有条目 ${r.id}`); continue; }
    // 记录的是“修复之后”的内容哈希：先改文件，再 record
    ledger.entries[r.id] = {
      hash: c.hash, kind: c.kind, status: r.status, round, checked: today(),
      source: r.source || ledger.entries[r.id]?.source || '', comment: r.comment || '',
    };
    n++;
  }
  saveLedger(ledger);
  console.log(`已写入 ${n} 条，台账共 ${Object.keys(ledger.entries).length} 条`);
} else if (cmd === 'status') {
  const ledger = loadLedger().entries;
  const claims = buildClaims();
  const by = {}; Object.values(ledger).forEach(e => { by[e.status] = (by[e.status] || 0) + 1; });
  const stale = claims.filter(c => ledger[c.id] && ledger[c.id].hash !== c.hash).length;
  const unseen = claims.filter(c => !ledger[c.id]).length;
  console.log(`条目 ${claims.length}｜台账 ${Object.keys(ledger).length}｜从未审查 ${unseen}｜审查后又改动 ${stale}`);
  console.log('状态：' + (Object.entries(by).map(([k, v]) => `${k} ${v}`).join('，') || '台账为空'));
  const open = Object.entries(ledger).filter(([, e]) => !CLOSED.has(e.status));
  for (const [id, e] of open) console.log(`- 未了结 ${id}（${e.status}，第 ${e.round} 轮）${e.comment ? '：' + e.comment : ''}`);
} else {
  console.log('用法：claims.mjs scan | record <results.json> --round N | status');
  process.exit(2);
}
