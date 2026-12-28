// Soru bankasını denetler: node tools/check.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'data'), BANK = [], errors = [], seen = new Set();
for (const f of fs.readdirSync(dir)) new Function('BANK', fs.readFileSync(path.join(dir, f), 'utf8'))(BANK);
let topic = '', questions = 0;
const topics = {}, letters = {};
for (const line of BANK.join('\n').split('\n').map(l => l.trim()).filter(Boolean)) {
  if (line[0] === '@') continue;
  if (line[0] === '#') { topic = line.slice(2); if (topic in topics) errors.push('Konu iki kez var: ' + topic); topics[topic] = 0; continue; }
  const [q, a, song, extra] = line.split('|');
  if (!q || !a || extra !== undefined || (song !== undefined && !/^(\d+|[^>]+>[^>]+(>[^>]+)?)$/.test(song))) { errors.push('Biçim hatalı: ' + line); continue; }
  for (const w of a.split(',')) if (!/^[A-ZÇĞİÖŞÜ]{2,16}$/.test(w)) errors.push(`Cevap tek ve büyük harfli kelime olmalı: ${line}`);
  for (const key of [song ? 'şarkı ' + song : q, topic + '|' + a.split(',')[0]]) { if (seen.has(key)) errors.push(`Tekrar (${topic}): ${line}`); seen.add(key); }
  topics[topic]++; questions++; letters[a[0]] = (letters[a[0]] || 0) + 1;
}
for (const [t, n] of Object.entries(topics)) if (n < 12) errors.push(`${t}: en az 12 soru gerekli, ${n} var`);
for (const l of 'ABCÇDEFGHIİJKLMNOÖPRSŞTUÜVYZ') if (!letters[l]) errors.push(l + ' harfiyle başlayan cevap yok');
console.log(`${Object.keys(topics).length} konu, ${questions} soru`);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
