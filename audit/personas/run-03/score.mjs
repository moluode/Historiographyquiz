import fs from 'node:fs';
import { loadQuiz } from 'file:///C:/Users/Zihan/Downloads/historiography-quiz/.claude/skills/quiz-audit/scripts/lib.mjs';
const dir = 'C:/Users/Zihan/AppData/Local/Temp/claude/eeb1213833ed5da4/ce964e56-bdb4-448d-a076-da0f12be1f7d/scratchpad/persona2/'; const dir3 = 'C:/Users/Zihan/AppData/Local/Temp/claude/eeb1213833ed5da4/ce964e56-bdb4-448d-a076-da0f12be1f7d/scratchpad/persona3/';
const q = loadQuiz('C:/Users/Zihan/Downloads/historiography-quiz');
const key = JSON.parse(fs.readFileSync(dir + 'key.json', 'utf8'));
const batches = JSON.parse(fs.readFileSync(dir + 'batches.json', 'utf8'));
const L = 'ABCD', AX = ['epist', 'driver', 'scale', 'stance', 'view'], AXN = ['认识论', '动力观', '尺度观', '立场', '视角'];
const pos = [0, 1, 2, 3, 5];
const rows = [], missing = [];
batches.forEach((batch, b) => {
  const f = dir + `ans-${String(b + 1).padStart(2, '0')}.json`;
  if (!fs.existsSync(f)) { batch.forEach(p => missing.push(p.zh)); return; }
  const data = JSON.parse(fs.readFileSync(f, 'utf8'));
  const keys = Object.keys(data);
  batch.forEach((p, i) => {
    const k = keys.find(x => x === p.en) || keys.find(x => x.startsWith(p.en.split(' (')[0])) || keys[i];
    const ans = data[k];
    const answers = new Array(q.BANK.length); let bad = 0;
    for (const [id, kk] of Object.entries(key)) {
      const letter = String(ans?.[id] ?? '').trim().toUpperCase().slice(0, 1);
      const o = kk.opts[L.indexOf(letter)];
      if (!o) { bad++; answers[kk.bi] = undefined; continue; }
      answers[kk.bi] = q.BANK[kk.bi].opts.findIndex(x => x.v === o.v && (x.sub || null) === o.sub);
    }
    const key3 = JSON.parse(fs.readFileSync(dir3 + 'key.json', 'utf8'));
    const g3 = JSON.parse(fs.readFileSync(dir3 + 'groups.json', 'utf8'));
    const gi = g3.findIndex(g => g.some(x => x.zh === p.zh));
    const a3all = JSON.parse(fs.readFileSync(dir3 + 'ans-' + (gi + 1) + '.json', 'utf8'));
    const a3 = a3all[p.en] || a3all[Object.keys(a3all).find(x => x.startsWith(p.en.split(' (')[0]))];
    if (!a3) { console.log('缺新题答案', p.en); }
    for (const [id, kk] of Object.entries(key3)) { const o = kk.opts[L.indexOf(String(a3?.[id] ?? '').trim().toUpperCase().slice(0, 1))]; if (o) answers[kk.bi] = q.BANK[kk.bi].opts.findIndex(x => x.v === o.v && (x.sub || null) === o.sub); }
    q.state.session = q.BANK; q.state.answers = answers;
    const r = q.computeResult();
    const h = q.HISTORIANS.find(x => x.name === p.zh);
    const score = AX.map(ax => { let s = 0, n = 0; q.BANK.forEach((bq, j) => { if (bq.axis === ax && answers[j] !== undefined) { s += bq.opts[answers[j]].v; n++; } }); return n ? s / (2 * n) : 0; });
    const match = pos.map(ci => r.code[ci] === h.code[ci]);
    rows.push({ name: p.zh, preset: h.code, got: r.code, vec: h.vec, score, match, rank: r.proximity.findIndex(x => x.name === p.zh) + 1, top: r.proximity[0].name, note: ans?._note || '', bad });
  });
});
const n = rows.length;
const corr = (a, b) => { const ma = a.reduce((x, y) => x + y) / a.length, mb = b.reduce((x, y) => x + y) / b.length; let s = 0, sa = 0, sb = 0; a.forEach((x, i) => { s += (x - ma) * (b[i] - mb); sa += (x - ma) ** 2; sb += (b[i] - mb) ** 2; }); return s / Math.sqrt(sa * sb); };
let out = `人数 ${n}${missing.length ? `（缺 ${missing.length}：${missing.join('、')}）` : ''}\n`;
out += `五个字母全对 ${rows.filter(r => r.match.every(Boolean)).length}；字母总相符 ${rows.reduce((s, r) => s + r.match.filter(Boolean).length, 0)}/${n * 5}\n`;
out += `本人排第一 ${rows.filter(r => r.rank === 1).length}，前三 ${rows.filter(r => r.rank <= 3).length}，前十 ${rows.filter(r => r.rank <= 10).length}；排名中位数 ${rows.map(r => r.rank).sort((a, b) => a - b)[Math.floor(n / 2)]}\n\n`;
out += '| 维 | 字母相符 | 预设与测得的相关 | 测得均值 | 预设均值 |\n|---|---|---|---|---|\n';
AX.forEach((ax, k) => {
  out += `| ${AXN[k]} | ${rows.filter(r => r.match[k]).length}/${n} | ${corr(rows.map(r => r.vec[k]), rows.map(r => r.score[k])).toFixed(2)} | ${(rows.reduce((s, r) => s + r.score[k], 0) / n).toFixed(2)} | ${(rows.reduce((s, r) => s + r.vec[k], 0) / n).toFixed(2)} |\n`;
});
out += '\n## 逐人\n\n| 人物 | 预设 | 测得 | 不符的维（预设 → 测得） | 本人排名 |\n|---|---|---|---|---|\n';
rows.sort((a, b) => a.match.filter(Boolean).length - b.match.filter(Boolean).length || b.rank - a.rank);
for (const r of rows) {
  const miss = AX.map((ax, k) => r.match[k] ? null : `${AXN[k]} ${r.vec[k].toFixed(2)} → ${r.score[k].toFixed(2)}`).filter(Boolean).join('；');
  out += `| ${r.name} | ${r.preset} | ${r.got} | ${miss || '—'} | ${r.rank} |\n`;
}
fs.writeFileSync(dir3 + 'summary.md', out);
fs.writeFileSync(dir3 + 'rows.json', JSON.stringify(rows, null, 1));
console.log(out);
