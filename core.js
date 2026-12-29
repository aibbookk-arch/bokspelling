// 맞춤법: 자료 읽기, 문제 만들기, 문제 화면. 혼자 학습·대결·랭킹전이 함께 써요
import { WORDS, TEXTS } from './data.js?v=6';
import { $, esc } from './shared/app.js?v=6';

/* ---------- 자료 ---------- */
export const W = [];
for (const l of WORDS.split('\n')) {
  const k = l[0], v = l.slice(1).trim(), w = W.at(-1);
  if (k === '@') W.push({ t: v, bad: '', rule: '', hint: '', ex: [], q: [] });
  else if (k === '!') w.bad = v; else if (k === '=') w.rule = v; else if (k === '?') w.hint = v; else if (k === 'e') w.ex.push(v);
  else if (k === '-') w.q.push(cut(v)); else if (k === 'x') w.q.push(null);       // x- 로 뺀 문장은 자리만 남김
}
function cut(s) { const m = /^(.*?)\{([^|{}]+)\|([^|{}]+)\}(.*)$/.exec(s); return { pre: m[1], good: m[2], bad: m[3], post: m[4] }; }
export const T = TEXTS.split(/^#/m).filter(x => x.trim()).map(t => { const [h, ...b] = t.trim().split('\n'), [st, kind, title] = h.split('|'); return { st: +st, kind, title, lines: b }; });
export const STAGE = [{ n: '1단계', d: '4학년', a: 0, z: 25, l: [1, 5] }, { n: '2단계', d: '5~6학년', a: 25, z: 55, l: [6, 11] }, { n: '3단계', d: '예비 중등', a: 55, z: 80, l: [12, 16] }];
export const LV = 16, wordsOf = L => [0, 1, 2, 3, 4].map(i => (L - 1) * 5 + i);
export const shuffle = L => { L = [...L]; for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
export const today = () => Math.floor((Date.now() + 9 * 36e5) / 864e5);
const flat = s => s.replace(/\s/g, '');
export const isGap = q => flat(q.good) === flat(q.bad);              // 띄어쓰기만 다른 문제

/* ---------- 문제: {w 말, s 문장, k 종류, c 틀린 곳 없음} ---------- */
export const Q = d => W[d.w].q[d.s];
// 낱말마다 어느 글자부터 어느 글자까지인지 보고, 고칠 곳에 걸친 낱말을 찾음
export function tokens(d) {
  const q = Q(d), mid = d.c ? q.good : q.bad, a = q.pre.length, z = a + mid.length, out = [];
  for (const m of (q.pre + mid + q.post).matchAll(/\S+/g)) out.push({ t: m[0], hit: !d.c && m.index < z && m.index + m[0].length > a });
  return out;
}
const strip = s => s.replace(/[.,?!'"“”]/g, '').replace(/\s+/g, ' ').trim();
export function typedOk(d, v) {
  const q = Q(d), L = /\S*$/.exec(q.pre)[0], R = /^\S*/.exec(q.post)[0], c = isGap(q) ? strip : s => flat(strip(s));
  return [q.good, L + q.good, q.good + R, L + q.good + R].some(x => c(x) === c(v)) && !!v.trim();
}
// 고른 답이 맞는지: 랭킹전에서는 선생님 화면이 이것으로 채점함
export function grade(d, a) {
  if (a == null) return false;
  if (d.k === 'pick') return a === Q(d).good;
  if (d.k === 'find') return d.c ? a === -1 : !!tokens(d)[a]?.hit;
  return typedOk(d, String(a));
}
const gap = s => esc(s).replace(/ /g, '<i class="gap" aria-label="띄어 씀">∨</i>');
export const optText = (d, s) => isGap(Q(d)) ? gap(s) : esc(s);
export const goodHTML = d => { const q = Q(d); return `${esc(q.pre)}<mark>${esc(q.good)}</mark>${esc(q.post)}`; };
export const exHTML = s => esc(s).replace(/\*(.+?)\*/g, '<mark>$1</mark>');
export const TITLE = { pick: '알맞은 말을 골라요', find: '틀린 곳을 눌러요', type: '색칠한 말을 바르게 고쳐 써요', space: '띄어 쓸 곳을 모두 눌러요' };
export const blankHTML = d => { const q = Q(d); return `${esc(q.pre)}<span class="blank" aria-label="빈칸"></span>${esc(q.post)}`; };
export const opts = d => shuffle([Q(d).good, Q(d).bad]);

// 문제 하나를 그리고, 답을 고르면 done(답)을 부름
export function askQ(box, d, done, { hint, order } = {}) {
  const q = Q(d); let used = false;
  const send = a => { if (used) return; used = true; box.querySelectorAll('button,input').forEach(b => b.disabled = true); done(a); };
  let h = `<p class="qt">${TITLE[d.k]}</p>`;
  if (d.k === 'pick') { const o = order || opts(d); h += `<p class="qs">${blankHTML(d)}</p><div class="opts">${o.map((x, i) => `<button class="btn opt" data-o="${i}">${optText(d, x)}</button>`).join('')}</div>`; box._o = o; }
  if (d.k === 'find') h += `<p class="qs words">${tokens(d).map((t, i) => `<button data-i="${i}">${esc(t.t)}</button>`).join(' ')}</p><button class="btn" data-i="-1">틀린 곳이 없어요</button>`;
  if (d.k === 'type') h += `<p class="qs">${esc(q.pre)}<span class="wrong">${esc(q.bad)}</span>${esc(q.post)}</p><form class="row"><input class="grow" id="ty" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="바르게 고친 말" placeholder="바르게 고쳐 써요"><button class="btn pri">확인</button></form>`;
  if (d.k === 'space') { const L = [...flat(q.good)]; h += `<p class="qs">${esc(q.pre)}<span class="sp">${L.map((c, i) => `<b>${esc(c)}</b>${i < L.length - 1 ? `<button type="button" data-g="${i}" aria-label="${esc(c)} 뒤" aria-pressed="false">·</button>` : ''}`).join('')}</span>${esc(q.post)}</p><p class="mut">글자 사이의 점을 눌러요. 모두 붙여 쓰는 말이면 그대로 확인을 눌러요.</p><button class="btn pri" id="spok">확인</button>`; }
  if (hint) h += `<p class="hintbox"><button class="btn sm" id="hb">${esc(hint.label)}</button></p>`;
  box.innerHTML = h;
  box.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { b.classList.add('sel'); send(box._o[+b.dataset.o]); });
  box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { b.classList.add('sel'); send(+b.dataset.i); });
  const f = $('form', box); if (f) { f.onsubmit = e => { e.preventDefault(); const v = $('#ty', box).value; if (v.trim()) send(v); }; if (matchMedia('(hover:hover)').matches) $('#ty', box).focus(); }
  if (d.k === 'space') {
    const on = new Set();
    box.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const i = +b.dataset.g; on.has(i) ? on.delete(i) : on.add(i); b.classList.toggle('on', on.has(i)); b.setAttribute('aria-pressed', on.has(i)); b.textContent = on.has(i) ? '∨' : '·'; });
    $('#spok', box).onclick = () => send([...flat(q.good)].map((c, i) => c + (on.has(i) ? ' ' : '')).join(''));
  }
  if (hint) $('#hb', box).onclick = async e => { const b = e.currentTarget; b.disabled = true; if (await hint.use() !== false) b.parentNode.innerHTML = `<span class="hinttxt">${esc(W[d.w].hint)}</span>`; };
}
// 답을 고른 뒤 보여 주는 칸: 바른 문장과 구별법
export const fbHTML = (d, ok, msg) => `<div class="fb ${ok ? 'good' : 'bad'}" role="status"><b class="big">${msg || (ok ? '맞았어요!' : '아쉬워요')}</b><p class="fs">${d.c ? '틀린 곳이 없는 문장이에요. ' : ''}${goodHTML(d)}</p><p>${esc(W[d.w].rule)}</p></div>`;

/* ---------- 대결과 랭킹전 문제: 문장 7~10번만 씀. 최근에 나온 것은 뒤로 미룸 ---------- */
export const RANGE = [['1', '1단계'], ['2', '2단계'], ['3', '3단계'], ['0', '전체']];
export function gamePool(range, hard) {
  const ws = range === 'x' ? hard : range === '0' ? W.map((_, i) => i) : W.map((_, i) => i).filter(i => i >= STAGE[range - 1].a && i < STAGE[range - 1].z);
  let old = []; try { old = JSON.parse(localStorage.getItem('bokclass:spellused') || '[]'); } catch { /* 처음부터 */ }
  const at = new Map(old.map((x, i) => [x, i])), all = shuffle(ws.flatMap(w => [6, 7, 8, 9].filter(s => W[w].q[s]).map(s => ({ w, s }))));
  all.sort((a, b) => (at.get(a.w * 10 + a.s) ?? -1) - (at.get(b.w * 10 + b.s) ?? -1));
  // 같은 말이 잇달아 나오지 않게, 말마다 한 문장씩 돌아가며 꺼냄
  const out = [], left = [...all];
  while (left.length) { const seen = new Set(); for (let i = 0; i < left.length;) { if (seen.has(left[i].w)) i++; else { seen.add(left[i].w); out.push(left.splice(i, 1)[0]); } } }
  return out;
}
export function markUsed(L) {
  try {
    const k = 'bokclass:spellused', ids = L.map(d => d.w * 10 + d.s), s = new Set(ids), old = JSON.parse(localStorage.getItem(k) || '[]').filter(x => !s.has(x));
    localStorage.setItem(k, JSON.stringify([...old, ...s]));
  } catch { /* 저장 공간을 못 쓰는 기기 */ }
}
export const missHTML = L => L.length ? `<div class="miss">${L.map(w => `<div class="card"><h3>${esc(W[w].t)}</h3><p class="fs">${exHTML(W[w].ex[0])}</p><p>${esc(W[w].rule)}</p></div>`).join('')}</div>` : '<p>모두 잘 알고 있어요!</p>';

/* ---------- 빌런 그림: 말마다 생김새가 달라요 ---------- */
export function villain(i, mode = '') {
  const C = ['#e8483c', '#1d4fb8', '#7a4bc2', '#138a6b', '#d9671e', '#c2347f', '#2b7f9e', '#6d7d1f'], c = mode === 'off' ? '#c5cad6' : C[(i * 5 + (i >> 3)) % 8], b = i % 5, e = (i >> 1) % 4, h = (i * 3 + 1) % 5, m = (i * 7) % 4;
  const body = ['M20 92Q14 34 60 32T100 92Q90 84 80 92T60 92T40 92T20 92Z', 'M24 88Q10 60 30 42Q60 18 90 42Q110 60 96 88Q60 104 24 88Z', 'M26 90L32 44Q60 26 88 44L94 90Q60 98 26 90Z', 'M60 28L98 60Q104 92 60 94Q16 92 22 60Z', 'M22 62Q22 32 60 32T98 62V92H22Z'][b];
  const horn = ['<path d="M38 42L28 18L50 34ZM82 42L92 18L70 34Z"/>', '<path d="M60 34V14"/><circle cx="60" cy="13" r="6"/>', '<path d="M42 38L38 18L54 32L60 12L66 32L82 18L78 38Z"/>', '<path d="M36 44Q18 34 26 18Q32 30 46 36ZM84 44Q102 34 94 18Q88 30 74 36Z"/>', '<path d="M46 34L40 16M60 32V12M74 34L80 16"/>'][h];
  const caught = mode === 'got';
  const eye = caught ? '<path d="M40 58q6-6 12 0M68 58q6-6 12 0" class="l"/>' : ['<circle cx="46" cy="58" r="9"/><circle cx="74" cy="58" r="9"/><circle cx="48" cy="60" r="4" class="k"/><circle cx="72" cy="60" r="4" class="k"/>', '<circle cx="60" cy="56" r="14"/><circle cx="60" cy="59" r="6" class="k"/>', '<path d="M36 52l18 6q-2 9-10 8t-8-14zM84 52l-18 6q2 9 10 8t8-14z"/><circle cx="46" cy="60" r="3" class="k"/><circle cx="74" cy="60" r="3" class="k"/>', '<circle cx="40" cy="58" r="7"/><circle cx="60" cy="52" r="8"/><circle cx="80" cy="58" r="7"/><circle cx="41" cy="59" r="3" class="k"/><circle cx="60" cy="54" r="3.5" class="k"/><circle cx="79" cy="59" r="3" class="k"/>'][e];
  const mouth = caught ? '<path d="M48 74q12 10 24 0" class="l"/>' : ['<path d="M42 74h36l-5 9-6-9-6 9-6-9-6 9z"/>', '<path d="M46 80q14-12 28 0" class="l"/>', '<path d="M44 73q16 18 32 0z" class="k"/><path d="M50 74l4 6 4-6zM62 74l4 6 4-6z"/>', '<path d="M44 78l6-5 6 5 6-5 6 5 6-5" class="l"/>'][m];
  return `<svg viewBox="0 0 120 104" class="vil" aria-hidden="true"><g fill="${c}" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${horn}</g><path d="${body}" fill="${c}"/><g class="f">${eye}${mouth}</g></svg>`;
}
