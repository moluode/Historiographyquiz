import fs from 'node:fs';
import { loadQuiz } from 'file:///C:/Users/Zihan/Downloads/historiography-quiz/.claude/skills/quiz-audit/scripts/lib.mjs';
const dir = 'C:/Users/Zihan/AppData/Local/Temp/claude/eeb1213833ed5da4/ce964e56-bdb4-448d-a076-da0f12be1f7d/scratchpad/persona/';
const q = loadQuiz('C:/Users/Zihan/Downloads/historiography-quiz');
const key = JSON.parse(fs.readFileSync(dir + 'key.json', 'utf8'));
const L = 'ABCD';
const AX = ['epist', 'driver', 'scale', 'stance', 'view'];
const runs = { wallerstein: '伊曼纽尔·沃勒斯坦', ranke: '利奥波德·冯·兰克', burke: '埃德蒙·伯克', phillips: 'U.B. 菲利普斯', chatterjee: '帕沙·查特吉' };
const out = {};
for (const [file, name] of Object.entries(runs)) {
  const p = dir + `ans-${file}.json`;
  if (!fs.existsSync(p)) { console.log(name, '— 未完成'); continue; }
  const ans = JSON.parse(fs.readFileSync(p, 'utf8'));
  const answers = new Array(q.BANK.length);
  const why = {};
  for (const [id, k] of Object.entries(key)) {
    const a = ans[id]; const letter = (a && (a.a || a.answer || a)) || '';
    const o = k.opts[L.indexOf(String(letter).trim().toUpperCase())];
    if (!o) throw new Error(`${name} ${id} 无效答案 ${JSON.stringify(a)}`);
    answers[k.bi] = q.BANK[k.bi].opts.findIndex(x => x.v === o.v && (x.sub || null) === o.sub);
    why[k.bi] = a.why || '';
  }
  q.state.session = q.BANK; q.state.answers = answers;
  const r = q.computeResult();
  const h = q.HISTORIANS.find(x => x.name === name);
  const rank = r.proximity.findIndex(x => x.name === name) + 1;
  const axScore = AX.map(ax => { const qs = q.BANK.map((b, i) => [b, i]).filter(([b]) => b.axis === ax); const s = qs.reduce((t, [b, i]) => t + b.opts[answers[i]].v, 0); return +(s / (qs.length * 2)).toFixed(2); });
  out[name] = { preset: h.code, presetVec: h.vec, got: r.code, axScore, selfRank: rank, top5: r.proximity.slice(0, 5).map(x => `${x.name}`), sub: r.sub, dialectic: r.dialectic, answers, why };
  console.log(`\n## ${name}\n预设 ${h.code} [${h.vec.join(', ')}]\n测得 ${r.code}  各维得分（−1…1）[${axScore.join(', ')}]\n本人在接近度中排第 ${rank}；前五：${out[name].top5.join('、')}\n子标签 ${JSON.stringify(r.sub)}${r.dialectic ? '（辩证型）' : ''}`);
}
fs.writeFileSync(dir + 'results.json', JSON.stringify(out, null, 1));
