import fs from 'node:fs';
import { loadQuiz } from 'file:///C:/Users/Zihan/Downloads/historiography-quiz/.claude/skills/quiz-audit/scripts/lib.mjs';
const dir = 'C:/Users/Zihan/AppData/Local/Temp/claude/eeb1213833ed5da4/ce964e56-bdb4-448d-a076-da0f12be1f7d/scratchpad/persona2/';
const q = loadQuiz('C:/Users/Zihan/Downloads/historiography-quiz');
const EN = {
  '钱大昕': 'Qian Daxin (1728–1804)', '陈寅恪': 'Chen Yinke (1890–1969)', '劳雷尔·撒切尔·乌尔里克': 'Laurel Thatcher Ulrich', '修昔底德': 'Thucydides', '塔西佗': 'Tacitus',
  '詹姆斯·C·斯科特': 'James C. Scott', 'C.L.R. 詹姆斯': 'C. L. R. James', '爱德华·吉本': 'Edward Gibbon', '利奥波德·冯·兰克': 'Leopold von Ranke', '查尔斯·蒂利': 'Charles Tilly',
  '弗雷德里克·库珀': 'Frederick Cooper (historian of Africa)', '司马迁': 'Sima Qian', '司马光': 'Sima Guang', '托马斯·麦考莱': 'Thomas Babington Macaulay', '霍华德·津恩': 'Howard Zinn',
  '伊本·赫勒敦': 'Ibn Khaldun', '保罗·肯尼迪': 'Paul Kennedy', '西达·斯考切波': 'Theda Skocpol', '费尔南·布罗代尔': 'Fernand Braudel', '阿尔弗雷德·克罗斯比': 'Alfred W. Crosby',
  '佩里·安德森': 'Perry Anderson', '马哈茂德·马姆达尼': 'Mahmood Mamdani', '卡尔·马克思': 'Karl Marx', '伊曼纽尔·沃勒斯坦': 'Immanuel Wallerstein', '埃里克·沃尔夫': 'Eric R. Wolf',
  '瞿同祖': 'Ch\'ü T\'ung-tsu (Qu Tongzu)', '傅衣凌': 'Fu Yiling', '费孝通': 'Fei Xiaotong', '黄宗智': 'Philip C. C. Huang', '查尔斯·比尔德': 'Charles A. Beard',
  '乔治·鲁德': 'George Rudé', '诺贝特·埃利亚斯': 'Norbert Elias', '莱因哈特·科泽勒克': 'Reinhart Koselleck', '托马斯·库恩': 'Thomas S. Kuhn', '顾颉刚': 'Gu Jiegang',
  '菲利普·阿里耶斯': 'Philippe Ariès', '爱德华·萨义德': 'Edward Said', '迪佩什·查克拉巴蒂': 'Dipesh Chakrabarty', '帕沙·查特吉': 'Partha Chatterjee', '杜赞奇': 'Prasenjit Duara',
  '西尔维娅·费德里奇': 'Silvia Federici', '琼·斯科特': 'Joan Wallach Scott', '阿尼瓦尔·基哈诺': 'Aníbal Quijano', '克利福德·格尔茨': 'Clifford Geertz', '勒华拉杜里': 'Emmanuel Le Roy Ladurie',
  '斯蒂芬·格林布拉特': 'Stephen Greenblatt', '安·劳拉·斯托勒': 'Ann Laura Stoler', '米歇尔·福柯': 'Michel Foucault', '米歇尔-罗尔夫·特鲁约': 'Michel-Rolph Trouillot', '斯皮瓦克': 'Gayatri Chakravorty Spivak',
  '萨迪亚·哈特曼': 'Saidiya Hartman', '昆廷·斯金纳': 'Quentin Skinner', '柯林武德': 'R. G. Collingwood', '林恩·亨特': 'Lynn Hunt', '卡洛·金茨堡': 'Carlo Ginzburg',
  '史景迁': 'Jonathan D. Spence', '托马斯·卡莱尔': 'Thomas Carlyle', '海登·怀特': 'Hayden White', '卡罗琳·斯蒂德曼': 'Carolyn Steedman', '沙希德·阿明': 'Shahid Amin',
  '雅各布·布克哈特': 'Jacob Burckhardt', '彼得·伯克': 'Peter Burke (cultural historian)', '贝奈戴托·克罗齐': 'Benedetto Croce', '特赖奇克': 'Heinrich von Treitschke', 'E.P. 汤普森': 'E. P. Thompson',
  'W.E.B. 杜波依斯': 'W. E. B. Du Bois', '塞德里克·罗宾逊': 'Cedric J. Robinson', '安东·德·科姆': 'Anton de Kom', '古哈': 'Ranajit Guha', '儒勒·米什莱': 'Jules Michelet',
  '钱穆': 'Qian Mu', '托克维尔': 'Alexis de Tocqueville', '伊波利特·泰纳': 'Hippolyte Taine', '埃德蒙·伯克': 'Edmund Burke', '理查德·派普斯': 'Richard Pipes',
  '格特鲁德·希梅尔法布': 'Gertrude Himmelfarb', '尼尔·弗格森': 'Niall Ferguson', '杰弗里·埃尔顿': 'Geoffrey Elton', '迈克尔·奥克肖特': 'Michael Oakeshott', '弗朗索瓦·孚雷': 'François Furet',
  '约瑟夫·德·迈斯特': 'Joseph de Maistre', '奥斯瓦尔德·斯宾格勒': 'Oswald Spengler', '瓦尔特·弗兰克': 'Walter Frank (Nazi-era historian)', '焦阿基诺·沃尔佩': 'Gioacchino Volpe', '平泉澄': 'Hiraizumi Kiyoshi',
  '特奥多尔·席德尔': 'Theodor Schieder (his Nazi-era Ostforschung)', '奥托·布伦纳': 'Otto Brunner', '维尔纳·孔策': 'Werner Conze (his Nazi-era Ostforschung)', 'U.B. 菲利普斯': 'Ulrich Bonnell Phillips', '威廉·邓宁': 'William Archibald Dunning',
  '马克·布洛赫': 'Marc Bloch', '吕西安·费弗尔': 'Lucien Febvre', '欧内斯特·拉布鲁斯': 'Ernest Labrousse', '皮埃尔·古贝尔': 'Pierre Goubert', '皮埃尔·肖努': 'Pierre Chaunu',
  '雅克·勒高夫': 'Jacques Le Goff', '乔治·杜比': 'Georges Duby', '罗贝尔·芒德鲁': 'Robert Mandrou', '米歇尔·伏维尔': 'Michel Vovelle', '罗杰·夏蒂埃': 'Roger Chartier',
};
const names = q.HISTORIANS.map(h => h.name);
for (const n of names) if (!EN[n]) throw new Error('no EN ' + n);
const sh = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 问卷
const L = 'ABCD', key = {};
let md = '# 史学问卷\n\n';
sh(q.BANK.map((_, i) => i)).forEach((bi, k) => {
  const id = 'Q' + String(k + 1).padStart(2, '0'); const it = q.BANK[bi]; const o = sh(it.opts);
  key[id] = { bi, opts: o.map(x => ({ v: x.v, sub: x.sub || null })) };
  md += `## ${id}\n\n${it.q}\n\n${o.map((x, j) => `- ${L[j]}. ${x.t}`).join('\n')}\n\n`;
});
fs.writeFileSync(dir + 'questionnaire.md', md);
fs.writeFileSync(dir + 'key.json', JSON.stringify(key));
// 20 批，每批 5 人，随机混合
const order = sh(names); const batches = [];
for (let b = 0; b < 20; b++) batches.push(order.slice(b * 5, b * 5 + 5).map(n => ({ zh: n, en: EN[n] })));
fs.writeFileSync(dir + 'batches.json', JSON.stringify(batches, null, 1));
console.log(Object.keys(key).length, batches.length, batches.map(b => b.length).join(','));
