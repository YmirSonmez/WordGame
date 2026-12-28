(() => {
'use strict';
const $ = id => document.getElementById(id);
const ALPHABET = [...'ABCÇDEFGHIİJKLMNOÖPRSŞTUÜVYZ'];
const TOPIC_SIZE = 12, SECONDS_PER_Q = 11, SECONDS_PER_SONG = 25;
const upper = s => s.toLocaleUpperCase('tr');
// Türkçe klavyesi olmayanlar için İ/I, Ş/S gibi harfleri eşit sayar.
const fold = s => upper(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z]/g, '');
const ORDER = [...'ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZ'];
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

/* ---------- Soru bankası ---------- */
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const questions = [], groups = [];
{
  let group, topic;
  for (const line of window.BANK.join('\n').split('\n')) {
    const l = line.trim();
    if (!l) continue;
    if (l[0] === '@') groups.push(group = { name: l.slice(2), topics: [] });
    else if (l[0] === '#') group.topics.push(topic = { name: l.slice(2), n: 0 });
    else {
      const [q, a, song] = l.split('|'), all = a.split(',');
      questions.push({ song, id: hash(song ? 'song' + song : q), q, a: all[0], all, letter: all[0][0], topic: topic.name, group: group.name });
      topic.n++;
    }
  }
}

/* ---------- Kayıt ---------- */
const store = {
  get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem('harfiyen.' + k)) }; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('harfiyen.' + k, JSON.stringify(v)); } catch { /* gizli sekme */ } }
};
const settings = store.get('settings', { voice: true, timed: true, party: false, fx: true, puzzle: false });
const seen = store.get('seen', {}), best = store.get('best', {}), daily = store.get('daily', {});

/* ---------- Ses ---------- */
const synth = window.speechSynthesis;
const trVoice = () => {
  const v = synth.getVoices().filter(v => /^tr/i.test(v.lang));
  return v.find(v => /natural|google|premium|enhanced/i.test(v.name)) || v[0];
};
const canSpeak = () => !!synth && (!synth.getVoices().length || !!trVoice());
let speechToken = 0;
function speak(text, done) {
  const token = ++speechToken;
  if (synth) synth.cancel();
  const end = () => { if (token === speechToken) { speechToken++; done?.(); } };
  if (!settings.voice || !canSpeak()) return end();
  const u = new SpeechSynthesisUtterance(text.replace(/\.\.\./g, ' nokta nokta ').replace(/["“”]/g, ''));
  u.lang = 'tr-TR'; u.voice = trVoice() || null; u.rate = 1.02;
  u.onend = u.onerror = end;
  speak.current = u; // Chrome, tutulmayan cümleyi yarıda bırakabiliyor
  synth.speak(u);
  setTimeout(end, 2500 + text.length * 110);
}
const hush = () => { speechToken++; synth?.cancel(); };

/* ---------- Şarkılar: Apple'ın herkese açık 30 saniyelik önizlemeleri ---------- */
const player = new Audio();
let songInfo = {};
const stopSong = () => { player.pause(); document.body.classList.remove('playing'); };
player.onended = stopSong;
player.onplaying = () => document.body.classList.add('playing');
async function loadSongs(qs) {
  const ids = qs.map(q => q.song).filter(id => /^\d+$/.test(id) && !songInfo[id]);
  if (!ids.length) return;
  const r = await fetch(`https://itunes.apple.com/lookup?country=tr&id=${ids}`);
  for (const t of (await r.json()).results) if (t.previewUrl) songInfo[t.trackId] = t;
}
// Numarası bilinmeyen şarkı ("Sanatçı>Ad" ya da "Sanatçı>Ad>arama") sırası gelince aranır.
const plain = s => upper(s || '').normalize('NFD').replace(/[^A-Z0-9]/g, '');
const bare = s => s.replace(/\s*[([].*?[)\]]|\s+-\s+.*$/g, '');
const REMAKE = /remix|live|canlı|karaoke|akustik|acoustic|cover|mix|versi|enstr|instrumental|tribute|senfonik|speed|slowed/i;
const finding = {};
function findSong(key) {
  if (/^\d+$/.test(key) || songInfo[key]) return;
  return finding[key] ||= (async () => {
    const [artist, title, term] = key.split('>');
    const r = await fetch('https://itunes.apple.com/search?' + new URLSearchParams({ term: term || `${artist} ${title}`, country: 'tr', media: 'music', entity: 'song', limit: 25 }));
    const rank = t => (REMAKE.test(t.trackName + t.collectionName) ? 2 : 0) + (plain(t.trackName) === plain(title) ? 0 : 1);
    const found = (await r.json()).results.filter(t => t.previewUrl && plain(t.artistName).includes(plain(artist))
      && (term ? plain(t.trackName).includes(plain(title)) : plain(bare(t.trackName)) === plain(bare(title)))).sort((a, b) => rank(a) - rank(b));
    if (found[0]) songInfo[key] = found[0];
  })().finally(() => { delete finding[key]; });
}
// iPhone, sesi yalnız dokunuşla başlatır; oyuncuyu ilk dokunuşta sessizce açarız.
function unlockPlayer() {
  player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  player.play().catch(() => {});
}

let audio;
function blip(...notes) {
  if (!settings.fx) return;
  try {
    audio ||= new AudioContext();
    audio.resume();
    notes.forEach(([f, at, len = .14]) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + len);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
    });
  } catch { /* ses yoksa sessiz oyna */ }
}
const fx = {
  ok: () => blip([523, 0], [784, .09, .25]), no: () => blip([220, 0, .2], [165, .13, .3]),
  pass: () => blip([392, 0, .1]), key: () => blip([880, 0, .04]), end: () => blip([523, 0], [659, .12], [784, .24], [1047, .36, .4])
};

/* ---------- Tabak ---------- */
const motif = (() => {
  const c = '#12265f', t = '#1597a2', r = '#d23b26';
  const tulip = `<path d="M0-66C-1-78 0-84 0-92" stroke="${c}" stroke-width="2.4" fill="none"/>
    <path d="M0-70C10-73 25-80 27-103 11-99 1-87 0-70ZM0-70C-10-73-25-80-27-103-11-99-1-87 0-70Z" fill="${t}" stroke="${c}" stroke-width="1.3"/>
    <path d="M0-88C-17-94-19-116-12-138-9-126-4-122 0-145 4-122 9-126 12-138 19-116 17-94 0-88Z" fill="${r}" stroke="${c}" stroke-width="1.3"/>
    <path d="M0-95C-6-101-6-112 0-123 6-112 6-101 0-95Z" fill="#f4f7f5"/>`;
  const petals = [...Array(8)].map((_, i) => `<ellipse cy="-8" rx="4" ry="7" fill="${c}" transform="rotate(${i * 45})"/>`).join('');
  const rosette = `<g transform="translate(0-125)">${petals}<circle r="4.2" fill="${r}" stroke="#f4f7f5" stroke-width="1.4"/></g><circle cy="-103" r="3" fill="${t}"/><circle cy="-94" r="2" fill="${c}"/><circle cy="-146" r="2" fill="${t}"/>`;
  let out = `<circle r="199" fill="#f4f7f5"/><circle r="194" fill="none" stroke="${c}" stroke-width="1.6"/><circle r="152" fill="none" stroke="${c}" stroke-width="1.6"/><circle r="149" fill="none" stroke="${t}" stroke-width="1"/><circle r="66" fill="none" stroke="${c}" stroke-width="2"/><circle r="62.5" fill="none" stroke="${t}" stroke-width="1"/>`;
  for (let i = 0; i < 8; i++) out += `<g transform="rotate(${i * 45})">${tulip}</g><g transform="rotate(${i * 45 + 22.5})">${rosette}</g>`;
  return `<svg viewBox="-200 -200 400 400">${out}</svg>`;
})();
function buildPlate(node, letters) {
  node.innerHTML = motif;
  node.style.setProperty('--s', Math.min(8.3, 215 / letters.length) + 'cqw');
  letters.forEach((l, i) => {
    const b = el('b', '', l);
    b.style.setProperty('--a', 360 / letters.length * i + 'deg');
    node.append(b);
  });
  node.append(el('span', 'core'));
}
function paintPlate(node, g) {
  node.querySelectorAll('b').forEach((b, i) => { b.className = (g.state[i] || '') + (g.at === i ? ' now' : ''); });
}

/* ---------- Soru seçimi ---------- */
function rng(seed) { let a = parseInt(hash(seed), 36) | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Önce en az sorulmuş olanlar, eşitlikte rastgele.
const fresh = (list, rand, useSeen) => list.map(q => [useSeen ? seen[q.id] || 0 : 0, rand(), q]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
function pick(mode) {
  const today = dayKey();
  if (mode.type === 'topic') {
    // Görülmemiş sorular bitmeden eskiler gelmez; eşitlikte farklı harfler öne geçer.
    const pool = fresh(questions.filter(q => q.topic === mode.name), Math.random, true), letters = new Set(), out = [];
    while (out.length < TOPIC_SIZE && pool.length) {
      const level = seen[pool[0].id] || 0, i = pool.findIndex(q => (seen[q.id] || 0) === level && !letters.has(q.letter));
      const [q] = pool.splice(Math.max(i, 0), 1);
      letters.add(q.letter); out.push(q);
    }
    return out.sort((a, b) => ORDER.indexOf(a.letter) - ORDER.indexOf(b.letter));
  }
  const isDaily = mode.type === 'daily', rand = isDaily ? rng(today) : Math.random;
  const pool = fresh(questions.filter(q => mode.type === 'group' ? q.group === mode.name : !q.song), rand, !isDaily);
  const usedTopics = new Set();
  return ALPHABET.map(l => {
    const c = pool.filter(q => q.letter === l);
    const level = c.length && (seen[c[0].id] || 0);
    const q = c.find(q => !usedTopics.has(q.topic) && (isDaily || (seen[q.id] || 0) === level)) || c[0];
    if (q) usedTopics.add(q.topic);
    return q;
  }).filter(Boolean);
}
const dayKey = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const modeName = m => ({ mixed: 'Karışık oyun', daily: 'Günün çarkı', group: m.name, topic: m.name })[m.type];

/* ---------- Oyun ---------- */
let game = null, ticker = 0, nextTimer = 0;
function show(id) {
  for (const s of ['home', 'play', 'result', 'puzzle']) $(s).hidden = s !== id;
  window.scrollTo(0, 0);
}
function start(mode) {
  const qs = pick(mode);
  game = { mode, qs, state: qs.map(() => ''), given: qs.map(() => ''), points: qs.map(() => 0), at: -1, typed: '', hints: qs.map(() => 0), phase: 'ask', party: settings.party, songs: !!qs[0].song, total: qs.length * (qs[0].song ? SECONDS_PER_SONG : SECONDS_PER_Q), frozen: false };
  if (game.songs) { unlockPlayer(); game.loading = loadSongs(qs).catch(() => {}); }
  game.left = settings.timed ? game.total : Infinity;
  buildPlate($('plate'), qs.map(q => q.letter));
  game.angle = 0;
  $('play').classList.toggle('party', game.party);
  $('actions').hidden = game.party; $('partyActions').hidden = !game.party;
  $('mic').hidden = !Recognition;
  $('replay').hidden = !game.songs && (!settings.voice || !canSpeak());
  $('songBtn').hidden = !game.songs;
  document.querySelector('.timebar').style.visibility = settings.timed ? '' : 'hidden';
  show('play');
  try { if (history.state !== 'play') history.pushState('play', ''); } catch { /* gömülü çerçeve */ }
  let last = performance.now();
  clearInterval(ticker);
  ticker = setInterval(() => {
    const now = performance.now(), dt = (now - last) / 1000; last = now;
    if (game.phase !== 'ask' || game.frozen || document.hidden) return;
    game.left -= dt;
    drawClock();
    if (game.left <= 0) finish();
  }, 200);
  advance();
}
function advance() {
  clearTimeout(nextTimer);
  stopSong();
  if (!game || game.phase === 'over') return;
  const n = game.qs.length, open = s => s === '' || s === 'pas';
  let at = -1;
  for (let i = 1; i <= n; i++) { const j = (game.at + i + n) % n; if (open(game.state[j])) { at = j; break; } }
  if (at < 0) return finish();
  // Çark hep ileri döner
  const step = 360 / n;
  game.angle -= step * (game.at < 0 ? 0 : (at - game.at + n) % n || n * (n > 1));
  game.at = at; game.typed = ''; game.phase = 'ask';
  const q = game.qs[at];
  seen[q.id] = (seen[q.id] || 0) + (game.state[at] ? 0 : 1);
  store.set('seen', seen);
  if (game.hints[at]) game.typed = q.a.slice(0, game.hints[at] + 1);
  $('plate').style.setProperty('--w', game.angle + 'deg');
  $('plate').querySelector('.core').textContent = q.letter;
  $('qTopic').textContent = q.topic;
  $('question').textContent = q.q;
  $('verdict').textContent = '';
  $('next').hidden = true;
  $('actions').hidden = game.party; $('partyActions').hidden = !game.party;
  $('keyboard').style.visibility = '';
  $('reveal').hidden = $('partyPass').hidden = false;
  $('partyOk').hidden = $('partyNo').hidden = true;
  draw();
  readQuestion();
}
// Tek konu oynanmıyorsa konu da söylenir; soru yalnız dinleyerek anlaşılsın.
const spoken = (q, mode) => `${mode.type === 'topic' ? '' : q.topic.replace(/ \(.*/, '') + '. '}${q.letter} harfi. ${q.q}`;
function readQuestion() {
  const q = game.qs[game.at];
  if (q.song) return playSong(q);
  game.frozen = settings.voice && canSpeak();
  speak(spoken(q, game.mode), () => { if (game) game.frozen = false; });
}
async function playSong(q) {
  const g = game, at = g.at, mine = () => game === g && g.at === at && g.phase === 'ask';
  stopSong();
  g.frozen = true;
  await g.loading;
  await findSong(q.song)?.catch(() => {});
  if (!mine()) return;
  const next = g.qs.slice(at + 1).find((_, i) => !g.state[at + 1 + i]);
  if (next) findSong(next.song)?.catch(() => {}); // sıradaki şarkı beklemesin
  const info = songInfo[q.song];
  try {
    if (!info) throw Error();
    player.src = info.previewUrl;
    await player.play();
    if (!mine() && game?.at !== at) stopSong();
  } catch (e) {
    if (mine()) $('verdict').textContent = e.name === 'NotAllowedError' ? 'Çalmak için plağa dokun.' : 'Bu şarkı çalınamadı. Plağa dokunup yeniden dene ya da pas geç.';
    if (!info) g.loading = loadSongs(g.qs).catch(() => {});
  }
  if (game === g && g.at === at) g.frozen = false;
}
function songCredit(q) {
  const t = songInfo[q.song], a = el('a', '', t ? `${t.artistName}, ${t.trackName}` : '');
  if (t) { a.href = t.trackViewUrl; a.target = '_blank'; a.rel = 'noopener'; a.title = "Apple Music'te aç"; }
  return a;
}
function drawClock() {
  const s = Math.max(0, Math.ceil(game.left)), low = s <= 20;
  $('clock').textContent = isFinite(s) ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
  $('clock').classList.toggle('low', low);
  $('timebar').classList.toggle('low', low);
  if (isFinite(s)) $('timebar').style.transform = `scaleX(${Math.max(0, game.left / game.total)})`;
}
function draw(result) {
  const q = game.qs[game.at], box = $('slots');
  const text = result || game.phase === 'shown' ? q.a : game.typed;
  box.className = 'slots' + (q.a.length > 9 ? ' long' : '') + (result ? ' ' + result : '');
  box.replaceChildren(...[...q.a].map((_, i) => {
    const s = el('span', text[i] ? 'full' : i ? '' : 'ghost', text[i] || (i ? '' : q.letter));
    s.style.setProperty('--i', i);
    return s;
  }));
  box.setAttribute('aria-label', `${q.a.length} harfli, ${q.letter} ile başlıyor. ${text ? 'Yazılan: ' + text : ''}`);
  const count = k => game.state.filter(s => s === k).length;
  $('nOk').textContent = count('ok'); $('nNo').textContent = count('no'); $('nPass').textContent = count('pas');
  $('nOk').ariaLabel = count('ok') + ' doğru'; $('nNo').ariaLabel = count('no') + ' yanlış'; $('nPass').ariaLabel = count('pas') + ' pas';
  $('hint').disabled = game.hints[game.at] >= maxHints(q);
  $('submit').disabled = game.typed.length < 2;
  drawClock();
  paintPlate($('plate'), game);
}
const maxHints = q => Math.min(3, q.a.length - 2);

function type(ch) {
  if (!game || game.phase !== 'ask' || game.party) return;
  const q = game.qs[game.at];
  if (ch === 'Backspace') game.typed = game.typed.slice(0, -1);
  else {
    if (game.typed.length >= q.a.length) return;
    // Baş harfi atlayıp devamını yazan oyuncu için ilk harfi biz koyarız.
    if (!game.typed && fold(ch) !== fold(q.letter)) game.typed = q.letter;
    game.typed += ch;
  }
  fx.key();
  draw();
}
function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}
function matches(text, q) {
  const t = fold(text);
  return q.all.some(a => { const f = fold(a); return t === f || (f.length >= 7 && t[0] === f[0] && distance(t, f) === 1); });
}
function answer() {
  if (game.phase !== 'ask' || game.typed.length < 2) return;
  const q = game.qs[game.at];
  // AARON gibi çift harfle başlayan kelimede baş harfi atlayan oyuncu da haklı.
  settle(matches(game.typed, q) || matches(q.letter + game.typed, q) && q.a[1] === q.letter, game.typed);
}
function settle(ok, text) {
  const i = game.at, q = game.qs[i];
  hush();
  stopListening();
  game.frozen = false;
  game.phase = 'verdict';
  game.state[i] = ok ? 'ok' : 'no';
  game.given[i] = text;
  game.points[i] = ok ? 100 - 25 * game.hints[i] : 0;
  draw(game.state[i]);
  $('verdict').textContent = ok ? `Doğru, ${game.points[i]} puan` : text ? `Olmadı. Senin cevabın: ${text}` : 'Bir dahaki sefere';
  if (q.song) $('verdict').append(' · ', songCredit(q));
  $('actions').hidden = $('partyActions').hidden = true;
  $('next').hidden = false;
  $('keyboard').style.visibility = 'hidden';
  fx[ok ? 'ok' : 'no']();
  const go = ms => { nextTimer = setTimeout(advance, ms); };
  if (q.song) go(4500); // nakarat biraz daha çalsın
  else if (ok || !settings.voice || !canSpeak() || game.party) go(ok ? 1300 : 3200);
  else {
    const since = Date.now();
    speak(`Doğru cevap: ${q.a.toLocaleLowerCase('tr')}`, () => go(Math.max(900, 2800 - (Date.now() - since))));
  }
}
function pass() {
  if (!game || !['ask', 'shown'].includes(game.phase)) return;
  hush(); stopListening(); fx.pass();
  game.frozen = false;
  game.state[game.at] = 'pas';
  advance();
}
function hint() {
  const i = game.at, q = game.qs[i];
  if (game.phase !== 'ask' || game.hints[i] >= maxHints(q)) return;
  game.hints[i]++;
  game.typed = q.a.slice(0, game.hints[i] + 1);
  $('verdict').textContent = `Bu soru artık ${100 - 25 * game.hints[i]} puan`;
  draw();
}
function finish() {
  clearInterval(ticker); clearTimeout(nextTimer); hush(); stopSong(); stopListening();
  game.phase = 'over';
  const g = game, ok = g.state.filter(s => s === 'ok').length, n = g.qs.length, score = g.points.reduce((a, b) => a + b, 0);
  g.at = -1;
  let text = `${score} puan topladın.`;
  if (g.mode.type === 'daily') {
    const old = daily[dayKey()];
    if (!old) { daily[dayKey()] = { ok, n, score }; store.set('daily', daily); }
    else text += ` Bugünün ilk denemesi: ${old.score} puan.`;
  } else if (!g.party) {
    const key = g.mode.type + ':' + (g.mode.name || ''), old = best[key];
    if (!old || score > old.score) { best[key] = { score, ok, n }; store.set('best', best); if (old) text += ` Yeni rekor, önceki ${old.score} puandı.`; }
    else text += ` Rekorun ${old.score} puan.`;
  }
  buildPlate($('endPlate'), g.qs.map(q => q.letter));
  paintPlate($('endPlate'), g);
  $('endPlate').querySelector('.core').textContent = ok;
  $('endMode').textContent = modeName(g.mode);
  $('endScore').textContent = `${ok} / ${n} doğru`;
  $('endText').textContent = text;
  $('review').replaceChildren(...g.qs.map((q, i) => {
    const li = el('li', g.state[i] === 'pas' ? '' : g.state[i]), st = el('strong', '', q.a + ' ');
    if (g.state[i] === 'no' && g.given[i]) st.append(el('small', '', `(senin cevabın: ${g.given[i]})`));
    li.append(el('i', '', q.letter), st, el('p', '', q.q));
    if (q.song) li.append(songCredit(q));
    return li;
  }));
  $('share').textContent = 'Sonucu paylaş';
  show('result');
  $('endScore').focus({ preventScroll: true });
  if (ok) fx.end();
}
function goHome() {
  clearInterval(ticker); clearTimeout(nextTimer); hush(); stopSong(); stopListening();
  game = null; puz = null;
  renderTopics();
  show('home');
}
// Telefonun geri tuşuyla aynı yoldan çık; geçmiş kapalıysa doğrudan dön.
function leave() {
  const g = game || puz;
  try { history.back(); } catch { /* gömülü çerçeve */ }
  setTimeout(() => { if (g && (game || puz) === g) goHome(); }, 250);
}
async function share() {
  const g = game, sq = { ok: '🟦', no: '🟥' };
  const text = `Harfiyen, ${modeName(g.mode)}: ${$('endScore').textContent}\n${g.state.map(s => sq[s] || '🟨').join('')}\n${location.href.split(/[?#]/)[0]}`;
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); $('share').textContent = 'Panoya kopyalandı'; }
  } catch (e) { if (e.name !== 'AbortError') $('share').textContent = 'Kopyalanamadı'; }
}

/* ---------- Sesli cevap ---------- */
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let listener = null;
function stopListening() { if (listener) { const l = listener; listener = null; l.abort(); } $('mic').classList.remove('on'); }
function listen() {
  if (listener) return stopListening();
  if (game.phase !== 'ask') return;
  hush(); stopSong(); game.frozen = true;
  const r = listener = new Recognition(), at = game.at;
  const mine = () => listener === r && game?.at === at && game.phase === 'ask';
  r.lang = 'tr-TR'; r.maxAlternatives = 5;
  r.onresult = e => {
    if (!mine()) return;
    const q = game.qs[at], words = [...e.results[0]].flatMap(a => [a.transcript.replace(/\s/g, ''), ...a.transcript.split(/\s+/)]).filter(Boolean);
    const hit = words.find(w => matches(w, q));
    if (hit) { game.typed = q.a; return settle(true, q.a); }
    // Yanlış duymuş olabilir: yaz ama kararı oyuncuya bırak.
    game.typed = upper(words[0] || '').replace(/[^A-ZÇĞİÖŞÜ]/g, '').slice(0, q.a.length);
    $('verdict').textContent = 'Böyle duydum. Doğruysa cevapla, değilse yeniden söyle.';
    draw();
  };
  r.onerror = e => {
    if (!mine()) return;
    $('verdict').textContent = e.error === 'not-allowed' ? 'Mikrofon izni kapalı. Cevabı yazabilirsin.' : 'Seni duyamadım, yeniden dene.';
  };
  r.onend = () => { if (listener === r) { listener = null; $('mic').classList.remove('on'); } if (game?.at === at) game.frozen = false; };
  $('verdict').textContent = 'Dinliyorum…';
  $('mic').classList.add('on');
  try { r.start(); } catch { r.onend(); }
}

/* ---------- Bulmaca ---------- */
const PZ_COLS = 11, PZ_ROWS = 9;
let puz = null;
// Kelimeleri kesiştirerek yerleştirir: her yeni kelime en az bir harfi paylaşır, yan yana değen olmaz.
function layout(pool, want) {
  const grid = new Map(), words = [], key = (r, c) => r * 100 + c, at = (r, c) => grid.get(key(r, c));
  let r0 = 0, r1 = 0, c0 = 0, c1 = 0;
  const put = (q, r, c, down) => {
    words.push({ q, r, c, down });
    [...q.a].forEach((ch, i) => { const k = down ? key(r + i, c) : key(r, c + i), o = grid.get(k) || { ch, dirs: 0 }; o.dirs |= down ? 2 : 1; grid.set(k, o); });
    const re = r + (down ? q.a.length - 1 : 0), ce = c + (down ? 0 : q.a.length - 1);
    r0 = Math.min(r0, r); c0 = Math.min(c0, c); r1 = Math.max(r1, re); c1 = Math.max(c1, ce);
  };
  const fit = (a, r, c, down) => {
    const n = a.length, dr = down ? 1 : 0, dc = 1 - dr;
    const h = Math.max(r1, r + dr * (n - 1)) - Math.min(r0, r) + 1, w = Math.max(c1, c + dc * (n - 1)) - Math.min(c0, c) + 1;
    if (h > PZ_ROWS || w > PZ_COLS || at(r - dr, c - dc) || at(r + dr * n, c + dc * n)) return -1;
    let cross = 0;
    for (let i = 0; i < n; i++) {
      const y = r + dr * i, x = c + dc * i, o = at(y, x);
      if (o) { if (o.ch !== a[i] || o.dirs & (down ? 2 : 1)) return -1; cross++; }
      else if (at(y + dc, x + dr) || at(y - dc, x - dr)) return -1;
    }
    return cross ? cross * 12 - (h * w - (r1 - r0 + 1) * (c1 - c0 + 1)) * .35 : -1;
  };
  const first = pool.find(q => q.a.length >= 6 && q.a.length <= PZ_COLS) || pool[0];
  put(first, 50, 40, false); r0 = r1 = 50; c0 = 40; c1 = 40 + first.a.length - 1;
  const used = new Set([first.a]);
  while (words.length < want) {
    let best = null, tried = 0;
    for (const q of pool) {
      if (used.has(q.a)) continue;
      for (const [k, o] of grid) if (o.dirs !== 3) for (let i = 0; i < q.a.length; i++) if (q.a[i] === o.ch) {
        const down = o.dirs === 1, r = (k / 100 | 0) - (down ? i : 0), c = k % 100 - (down ? 0 : i), s = fit(q.a, r, c, down);
        if (s > -1 && (!best || s > best.s)) best = { q, r, c, down, s };
      }
      if (best && ++tried >= 14) break;
    }
    if (!best) break;
    put(best.q, best.r, best.c, best.down); used.add(best.q.a);
  }
  return { words: words.map(w => ({ ...w, r: w.r - r0, c: w.c - c0 })), rows: r1 - r0 + 1, cols: c1 - c0 + 1 };
}
function makePuzzle(mode) {
  let list = questions.filter(q => !q.song && q.a[0] !== q.a[1] && q.a.length >= 3 && q.a.length <= PZ_ROWS && (mode.type === 'mixed' || q[mode.type] === mode.name));
  const want = mode.type === 'topic' ? 10 : 12;
  let best = null;
  for (let t = 0; t < 14; t++) {
    let pool = fresh(list, Math.random, true);
    if (mode.type !== 'topic') { // geniş havuzda her konudan bir kelime
      const topics = new Set(), many = mode.type === 'mixed';
      pool = pool.filter(q => !many || !topics.has(q.topic) && topics.add(q.topic)).slice(0, 130);
    }
    const l = layout(pool, want), old = l.words.reduce((n, w) => n + (seen[w.q.id] || 0), 0), s = l.words.length * 20 - l.rows * l.cols * .15 - old * 2;
    if (!best || s > best.s) best = { ...l, s };
  }
  return best;
}
function startPuzzle(mode) {
  const l = makePuzzle(mode), cells = new Map();
  l.words.sort((a, b) => a.r - b.r || a.c - b.c || a.down - b.down);
  let no = 0, last = '';
  l.words.forEach(w => {
    const k = w.r + ',' + w.c;
    if (k !== last) { no++; last = k; }
    w.no = no; w.done = false;
    w.cells = [...w.q.a].map((ch, i) => {
      const r = w.r + (w.down ? i : 0), c = w.c + (w.down ? 0 : i), id = r + ',' + c;
      if (!cells.has(id)) cells.set(id, { r, c, ch, val: '', lock: false, words: [], node: el('button', 'cell') });
      const cell = cells.get(id);
      cell.words.push(w);
      if (!i) { cell.no = no; cell.val = ch; cell.lock = true; } // baş harf bizden
      return cell;
    });
    seen[w.q.id] = (seen[w.q.id] || 0) + 1;
  });
  store.set('seen', seen);
  puz = { mode, words: l.words, cells: [...cells.values()], word: null, cell: null, helps: 0, tail: '', tailUntil: 0, begun: Date.now(), over: false };
  const g = $('pzGrid');
  g.style.setProperty('--cols', l.cols); g.style.setProperty('--rows', l.rows);
  g.replaceChildren(...puz.cells.map(c => {
    c.node.style.gridArea = `${c.r + 1}/${c.c + 1}`;
    c.node.tabIndex = -1;
    c.node.onclick = () => pzSelect(c, puz.cell === c ? c.words.find(w => w !== puz.word) || puz.word : c.words.includes(puz.word) ? puz.word : c.words[0], true);
    return c.node;
  }));
  $('pzList').replaceChildren(...[[false, 'Soldan sağa'], [true, 'Yukarıdan aşağıya']].map(([down, name]) => {
    const box = el('div'), ol = el('ol');
    puz.words.filter(w => w.down === down).forEach(w => {
      const li = el('li'), b = w.node = el('button');
      b.append(el('b', '', w.no), el('span', '', w.q.q));
      b.onclick = () => pzWord(w);
      li.append(b); ol.append(li);
    });
    box.append(el('h3', '', name), ol);
    return box;
  }));
  $('pzMode').textContent = mode.type === 'mixed' ? 'Karışık bulmaca' : mode.name;
  $('puzzle').classList.remove('over');
  $('pzReplay').hidden = !settings.voice || !canSpeak();
  show('puzzle');
  try { if (history.state !== 'play') history.pushState('play', ''); } catch { /* gömülü çerçeve */ }
  pzWord(puz.words[0]);
}
const pzWord = w => pzSelect(w.cells[0], w, true);
function pzSelect(cell, word, read) {
  if (!puz || puz.over) return;
  const changed = word !== puz.word;
  puz.cell = cell; puz.word = word;
  pzDraw();
  if (changed && read) pzRead();
}
const pzRead = () => speak(spoken(puz.word.q, puz.mode));
function pzDraw() {
  for (const c of puz.cells) {
    const w = puz.word;
    c.node.className = 'cell' + (c.words.some(x => x.done) ? ' ok' : '') + (!puz.over && w.cells.includes(c) ? ' in' : '') + (!puz.over && c === puz.cell ? ' now' : '') + (c.lock ? ' lock' : '');
    c.node.replaceChildren(...(c.no ? [el('small', '', c.no)] : []), c.val);
    c.node.setAttribute('aria-label', `${c.r + 1}. satır ${c.c + 1}. sütun, ${c.val || 'boş'}`);
  }
  for (const w of puz.words) { w.node.className = w.done ? 'ok' : w === puz.word && !puz.over ? 'in' : ''; }
  if (!puz.over) puz.word.node.scrollIntoView?.({ block: 'nearest' });
  const n = puz.words.filter(w => w.done).length;
  $('pzCount').textContent = `${n} / ${puz.words.length}`;
  $('pzHelp').disabled = puz.over;
  if (puz.over) return;
  const w = puz.word;
  $('pzTopic').textContent = `${w.no} ${w.down ? 'aşağı' : 'sağa'}, ${w.q.a.length} harf` + (puz.mode.type === 'topic' ? '' : ` · ${w.q.topic}`);
  $('pzClue').textContent = w.q.q;
}
function pzStep(d) {
  const open = puz.words.filter(w => !w.done || w === puz.word), i = open.indexOf(puz.word);
  pzWord(open[(i + d + open.length) % open.length]);
}
function pzType(ch) {
  if (!puz || puz.over) return;
  const { word } = puz, i = word.cells.indexOf(puz.cell);
  if (ch === 'Backspace') {
    const free = c => c.val && !c.lock;
    const c = free(puz.cell) ? puz.cell : word.cells.slice(0, i).reverse().find(free);
    if (c) { c.val = ''; puz.cell = c; }
    return pzDraw();
  }
  // Son harfleri kesişmeden dolan kelime erken biter; yazılmakta olan kalanı yut.
  const extra = Date.now() < puz.tailUntil && puz.tail[0] === fold(ch);
  puz.tail = extra ? puz.tail.slice(1) : '';
  if (extra) return;
  fx.key();
  if (puz.cell.lock) {
    // Kelimeyi baştan sona yazan da, yalnız boşlukları yazan da doğru kareye düşer.
    const next = word.cells.slice(i).find(c => !c.lock);
    if (fold(ch) === fold(puz.cell.ch) || !next) { puz.cell = word.cells[i + 1] || puz.cell; return pzDraw(); }
    puz.cell = next;
  }
  const cell = puz.cell;
  // I/İ, S/Ş gibi harflerde doğru olanı kabul et.
  cell.val = fold(ch) === fold(cell.ch) ? cell.ch : ch;
  pzCheck(cell);
}
function pzCheck(cell) {
  let won = false, wrong = false;
  for (const w of cell.words) if (!w.done && w.cells.every(c => c.val)) {
    if (w.cells.every(c => c.val === c.ch)) { w.done = won = true; w.cells.forEach(c => { c.lock = true; }); }
    else if (w === puz.word) wrong = true;
  }
  if (puz.words.every(w => w.done)) return pzEnd();
  if (won) fx.ok(); else if (wrong) fx.no();
  if (puz.word.done) {
    puz.tail = fold(puz.word.q.a.slice(puz.word.cells.indexOf(cell) + 1)); puz.tailUntil = Date.now() + 1500;
    pzDraw();
    return pzStep(1);
  }
  const cs = puz.word.cells, i = cs.indexOf(cell);
  puz.cell = cs[i + 1] || cell;
  pzDraw();
  if (wrong) for (const c of cs) { c.node.classList.remove('bad'); void c.node.offsetWidth; c.node.classList.add('bad'); }
}
function pzHelp() {
  if (!puz || puz.over) return;
  const good = c => c.val === c.ch, cs = puz.word.cells, c = !good(puz.cell) ? puz.cell : cs.find(c => !good(c));
  if (!c) return;
  c.val = c.ch; c.lock = true; puz.helps++; puz.cell = c;
  pzCheck(c);
}
function pzEnd() {
  puz.over = true;
  hush(); pzDraw(); fx.end();
  const s = Math.round((Date.now() - puz.begun) / 1000);
  $('puzzle').classList.add('over');
  $('pzDone').textContent = 'Bulmaca tamam';
  $('pzDoneText').textContent = `${puz.words.length} kelimeyi ${s >= 60 ? Math.floor(s / 60) + ' dakika ' : ''}${s % 60} saniyede buldun${puz.helps ? `, ${puz.helps} harf aldın` : ', hiç harf almadan'}.`;
  $('pzDone').focus({ preventScroll: true });
}
$('pzHelp').onclick = pzHelp; $('pzPrev').onclick = () => pzStep(-1); $('pzNext').onclick = () => pzStep(1);
$('pzReplay').onclick = () => { if (!puz.over) pzRead(); };
$('pzAgain').onclick = () => startPuzzle(puz.mode); $('pzQuit').onclick = $('pzHome').onclick = leave;
$('puzzle').addEventListener('click', e => { if (e.detail) document.activeElement?.blur(); });
document.addEventListener('keydown', e => {
  if (!puz || puz.over || e.ctrlKey || e.metaKey || e.altKey) return;
  const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  if (move) {
    e.preventDefault();
    const [dr, dc] = move, c = puz.cells.find(c => c.r === puz.cell.r + dr && c.c === puz.cell.c + dc);
    if (c) pzSelect(c, c.words.find(w => w.down === !!dr) || c.words[0], true);
  } else if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest?.('button')) { e.preventDefault(); if (!e.repeat) pzStep(1); }
  else if (e.key === 'Backspace') { e.preventDefault(); pzType(e.key); }
  else if (/^\p{L}$/u.test(e.key)) pzType(upper(e.key));
});

/* ---------- Ana ekran ---------- */
function renderTopics() {
  const want = fold($('search').value);
  const nodes = groups.map(g => {
    const list = g.topics.filter(t => !want || fold(t.name).includes(want) || fold(g.name).includes(want));
    if (!list.length) return null;
    const box = el('div', g.name === 'Dinle ve Bil' ? 'group songs' : 'group'), head = el('div'), chips = el('div', 'chips'), mix = el('button', 'mix', 'Hepsinden karışık');
    mix.dataset.play = 'group'; mix.dataset.name = g.name; mix.setAttribute('aria-label', g.name + ', hepsinden karışık oyna');
    head.append(el('h3', '', g.name), mix);
    for (const t of list) {
      const b = el('button', 'chip', t.name), r = best['topic:' + t.name];
      b.dataset.play = 'topic'; b.dataset.name = t.name;
      if (r) { const m = el('em', '', `${r.ok}/${r.n}`); m.title = 'En iyi sonucun'; b.append(m); }
      chips.append(b);
    }
    box.append(head, chips);
    return box;
  }).filter(Boolean);
  $('groups').replaceChildren(...nodes);
  $('noTopic').hidden = nodes.length > 0;
  const d = daily[dayKey()];
  $('dailyBtn').textContent = d ? `Günün çarkı (${d.ok}/${d.n})` : 'Günün çarkı';
}
const refreshVoiceNote = () => { $('voiceNote').hidden = !settings.voice || canSpeak(); };

buildPlate($('homePlate'), ALPHABET);
$('homePlate').classList.add('spin');
$('homePlate').querySelector('.core').textContent = 'H';
$('bankInfo').textContent = `${groups.reduce((n, g) => n + g.topics.length, 0)} konu, ${questions.length.toLocaleString('tr')} soru.`;
renderTopics();
refreshVoiceNote();
synth?.addEventListener?.('voiceschanged', refreshVoiceNote);

document.querySelectorAll('[data-set]').forEach(i => {
  i.checked = settings[i.dataset.set];
  i.onchange = () => { settings[i.dataset.set] = i.checked; store.set('settings', settings); refreshVoiceNote(); };
});
$('playHint').hidden = !settings.puzzle;
document.querySelectorAll('[name=playAs]').forEach(i => {
  i.checked = (i.value === 'puzzle') === settings.puzzle;
  i.onchange = () => { settings.puzzle = i.value === 'puzzle'; $('playHint').hidden = !settings.puzzle; store.set('settings', settings); };
});
$('search').oninput = renderTopics;
$('home').addEventListener('click', e => { const b = e.target.closest('[data-play]'); if (!b) return;
  const m = { type: b.dataset.play, name: b.dataset.name };
  if (m.type === 'puzzle') startPuzzle({ type: 'mixed' });
  else if (settings.puzzle && (m.type === 'topic' || m.type === 'group') && !b.closest('.songs')) startPuzzle(m);
  else start(m); });

for (const row of ['QWERTYUIOPĞÜ', 'ASDFGHJKLŞİ', 'ZXCVBNMÖÇ']) {
  const d = el('div');
  for (const k of row) { const b = el('button', '', k); b.dataset.key = k; d.append(b); }
  if (row[0] === 'Z') { const b = el('button', 'wide', '⌫'); b.dataset.key = 'Backspace'; b.setAttribute('aria-label', 'Sil'); d.append(b); }
  $('keyboard').append(d);
}
$('pzKeys').append(...[...$('keyboard').children].map(n => n.cloneNode(true)));
$('pzKeys').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (b) pzType(b.dataset.key); });
$('keyboard').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (b) type(b.dataset.key); });

$('submit').onclick = answer; $('pass').onclick = $('partyPass').onclick = pass; $('hint').onclick = hint; $('mic').onclick = listen;
$('replay').onclick = () => { if (game.phase === 'ask') readQuestion(); };
$('songBtn').onclick = () => { if (game.phase !== 'ask') return; if (player.paused) readQuestion(); else stopSong(); };
$('next').onclick = () => { hush(); advance(); };
$('reveal').onclick = () => {
  hush(); game.frozen = false; game.phase = 'shown'; draw();
  $('reveal').hidden = $('partyPass').hidden = true; $('partyOk').hidden = $('partyNo').hidden = false;
};
$('partyOk').onclick = () => settle(true, ''); $('partyNo').onclick = () => settle(false, '');
$('quit').onclick = () => { if (game.state.some(s => s === 'ok' || s === 'no')) finish(); else leave(); };
$('again').onclick = () => start(game.mode); $('share').onclick = share; $('toHome').onclick = leave;
window.addEventListener('popstate', () => { if (game || puz) goHome(); });

// Fareyle basılan düğme odağı tutmasın; Enter ve Boşluk oyuna kalsın.
$('play').addEventListener('click', e => { if (e.detail) document.activeElement?.blur(); });
document.addEventListener('keydown', e => {
  if ($('play').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = e.target.closest?.('button');
  if (e.key === 'Enter' || e.key === ' ') {
    if (onButton && onButton.id !== 'keyboard') return;
    e.preventDefault();
    if (e.repeat) return;
    if (game.phase === 'verdict') { hush(); advance(); }
    else if (e.key === ' ') pass();
    else if (game.party) { if (game.phase === 'ask') $('reveal').click(); }
    else answer();
  } else if (e.key === 'Backspace') { e.preventDefault(); type(e.key); }
  else if (/^\p{L}$/u.test(e.key)) type(upper(e.key));
});
window.addEventListener('pagehide', () => { hush(); stopSong(); });
try { if (history.state === 'play') history.replaceState(null, ''); } catch { /* gömülü çerçeve */ }
})();
