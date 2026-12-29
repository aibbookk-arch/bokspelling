// 학생 화면: 혼자 학습, 랭킹전 들어가기, 대결 해 보기
import { $, esc, A, F, auth, at, ready, me, whenAuth, local, toast, ask, errMsg } from './shared/app.js?v=8';
import { W, T, Q, STAGE, LV, wordsOf, shuffle, today, isGap, askQ, fbHTML, grade, typedOk, exHTML, villain } from './core.js?v=8';
import { joinRank } from './rank.js?v=8';
import { duel } from './duel.js?v=8';
import { gate } from './login.js?v=8';
import { urlCode } from './shared/login.js?v=8';
const m = $('#m'), top = $('#top');
let who = null, ref = null, name = '', S = null, delta = 0, key = 'spell:guest', busy = false;
const fresh = () => ({ lv: {}, w: {}, t: {}, boss: {}, n: 0, ok: 0, v10: 0, start: 0 });
const word = i => (S.w[i] ??= { p: 0, o: 0, x: 0, v: 0, s: 0, sd: 0, d: 0, r: 0 });

/* ---------- 저장: 기기에 먼저, 그다음 Firebase. 끊기면 기기에 남았다가 다음에 올라감 ---------- */
const keep = dirty => local.set(key, JSON.stringify({ S, delta, dirty }));
async function save() {
  if (!ref) { keep(false); return 'guest'; }
  const { cards, ...body } = S, d = delta;
  keep(true);
  const p = F.setDoc(ref, { ...body, cards: F.increment(d), at: F.serverTimestamp() }, { merge: true }).then(() => { delta -= d; keep(delta !== 0); return 'ok'; });
  const r = await Promise.race([p.catch(x => { console.error(x); return x.code === 'permission-denied' ? 'deny' : 'off'; }), new Promise(r => setTimeout(r, 7000, 'off'))]);
  if (r === 'deny') toast('저장하지 못했어요. 첫 화면에서 다시 들어와 주세요.', true);
  if (r === 'off') toast('인터넷이 끊겨서 이 기기에 저장했어요. 다시 들어오면 올라가요.', true);
  return r;
}
async function load() {
  let L = null; try { L = JSON.parse(local.get(key)); } catch { /* 처음 */ }
  if (!ref) { S = { ...fresh(), cards: 0, ...(L?.S || {}) }; return; }
  const r = (await F.getDoc(ref)).data();
  if (L?.dirty) { S = { ...fresh(), ...L.S, cards: (r?.cards || 0) + (L.delta || 0) }; delta = L.delta || 0; await save(); }
  else S = { ...fresh(), cards: 0, ...(r || {}) };
  delete S.at;
}
const cards = () => Math.max(0, Math.min(5, S.cards || 0));
function gain() { if (cards() >= 5) return false; S.cards = cards() + 1; delta++; return true; }
export const useCard = () => { if (cards() > 0) { S.cards = cards() - 1; delta--; save(); } };

/* ---------- 시작 ---------- */
(async () => {
  try {
    if (ready) {
      await whenAuth(); who = me();
      if (auth.currentUser && (!who || (urlCode() && who.year !== urlCode()))) { await A.signOut(auth); who = null; }      // 다른 방 QR로 왔거나 예전 방식 계정이면 다시 로그인
    }
    if (!who && (!local.get('spell:try') || location.hash === '#student' || urlCode())) return gate(top, m, () => location.reload());
    if (who) { name = local.get('name') || ''; key = `spell:${who.year}:${who.key}`; ref = at.spell(who.year, who.key); }
    await load(); $('#who').textContent = name || '그냥 해 보기'; $('#out').hidden = false; if (!who) $('#out').textContent = '첫 화면';
    $('#out').onclick = async () => { if (who) { await A.signOut(auth); local.del('name'); } local.del('spell:try'); history.replaceState(null, '', './'); location.reload(); };
    addEventListener('hashchange', route); route();
  } catch (x) {
    console.error(x);
    // 선생님이 비번을 초기화했거나 명단에서 뺀 학생
    if (x.code === 'permission-denied' && who) { await A.signOut(auth); toast('다시 들어와 주세요. 비번이 초기화됐으면 새로 만들어요.'); return setTimeout(() => location.reload(), 1800); }
    m.innerHTML = '<h1>열지 못했어요</h1><p style="margin:12px 0">인터넷을 확인하고 다시 열어 주세요.</p><button class="btn pri" onclick="location.reload()">다시 열기</button>'; toast(errMsg(x), true); }
})();
function go(h) { if (location.hash === h || (!location.hash && !h)) route(); else if (h) location.hash = h; else { history.pushState(null, '', location.pathname); route(); } }
let leave = null;
function route() {
  if (leave) { leave(); leave = null; }
  top.innerHTML = ''; m.className = ''; scrollTo(0, 0); document.body.classList.remove('full');
  const h = location.hash.slice(1), [p, a] = h.split('/');
  if (p === 'solo') return solo();
  if (p === 'duel') { leave = duel(m, { exit: () => go('') }); return; }
  if (p === 'rank' && who) { leave = joinRank(m, { who, cards, useCard, study: a => { location.hash = 'w/' + a; }, learn: learnFromGame, exit: () => go('') }); return; }
  if (p === 'dex') return dex();
  if (p === 'fix') return a ? fix(+a) : fixList();
  if (p === 'w') return study([+a], () => go('#solo'), '혼자 학습으로');
  home();
}

/* ---------- 맞춤법 첫 화면 ---------- */
const level = () => { let l = 1; while (l <= LV && S.lv[l]) l++; return Math.min(LV, Math.max(l, S.start || 1)); };
const got = () => Object.values(S.w).filter(x => x.v === 2).length;
const vils = () => Object.keys(S.w).filter(i => S.w[i].v === 1).map(Number).sort((a, b) => S.w[b].x - S.w[a].x);
const open = l => l === 1 || !!S.lv[l] || !!S.lv[l - 1] || l <= (S.start || 0);
// 오늘 할 것 하나: 풀던 퀴즈 → 복습 → 첫 레벨 찾기 → 다음 레벨 → 빌런. auto에 적어 두면 혼자 학습 화면이 열리자마자 시작함
let auto = '';
function todo() {
  const R = JSON.parse(local.get(key + ':quiz') || 'null'), D = due(), V = vils(), n = Object.keys(S.lv).length;
  if (R) return ['풀던 퀴즈 이어 하기', '#res'];
  if (D.length) return [`오늘의 복습 ${D.length}문제`, '#rev'];
  if (!n && !S.start) return ['내 레벨 찾기 15문제', '#plc'];
  if (n < LV && !S.lv[level()]) return [`${level()}레벨 도전하기`, `[data-l="${level()}"]`];
  return V.length ? ['빌런 잡기 10문제', '#vil'] : null;
}
function home() {
  const L = level(), all = Object.keys(S.lv).length, go1 = todo();
  top.innerHTML = `<div class="top"><div><div><h1>맞춤법 빌런 잡기</h1><p>${all >= LV ? '16레벨을 모두 통과했어요!' : `지금 <b>${L}레벨</b>이에요.`} 힌트 카드 <b>${cards()}장</b></p>${go1 ? `<button class="btn pri today" id="td"><small>오늘 할 것</small>${go1[0]}</button>` : ''}</div>${villain(wordsOf(L)[0])}</div></div>`;
  m.innerHTML = `<div class="modes"><button class="mode ${go1 ? '' : 'pri'}" data-g="#solo"><b>혼자 학습</b>헷갈리는 말을 배우고 퀴즈를 풀어요. 힌트 카드도 모아요</button>
    <button class="mode" data-g="#duel"><b>대결</b>전자칠판에서 두 편이 퀴즈 줄다리기를 해요</button>
    <button class="mode" data-g="#rank"><b>랭킹전</b>선생님이 알려 준 접속 번호로 들어가요</button></div>
    ${who ? '' : `<p style="margin:22px 0 0" class="row"><span class="mut grow">지금은 그냥 해 보기예요. 기록이 이 기기에만 남아요.</span><a class="btn sm" href="#student" onclick="setTimeout(() => location.reload())">내 이름으로 들어가기</a></p>`}`;
  if (go1) $('#td').onclick = () => { auto = go1[1]; go('#solo'); };
  m.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { if (b.dataset.g === '#rank' && !who) return toast('랭킹전은 내 이름으로 들어와야 할 수 있어요', true); go(b.dataset.g); });
}

/* ---------- 혼자 학습 ---------- */
const due = () => Object.keys(S.w).map(Number).filter(i => { const w = S.w[i]; return w.d && w.r < 3 && today() >= w.d + [1, 7, 30][w.r]; }).sort((a, b) => S.w[a].d - S.w[b].d).slice(0, 5);
const stageDone = s => { for (let l = STAGE[s].l[0]; l <= STAGE[s].l[1]; l++) if (!S.lv[l]) return false; return true; };
function solo() {
  const cur = level(), D = due(), V = vils(), R = JSON.parse(local.get(key + ':quiz') || 'null'), first = !Object.keys(S.lv).length && !S.start;
  const card = (t, p, id, b, cls = '') => `<div class="card now"><div class="grow"><h2>${t}</h2><p>${p}</p></div><button class="btn ${cls}" id="${id}">${b}</button></div>`;
  m.innerHTML = `<div class="row" style="margin-bottom:18px"><h1 class="grow">혼자 학습</h1><button class="btn sm" id="hm">맞춤법 첫 화면</button></div>
    ${R ? card('풀던 퀴즈가 있어요', `${R.i + 1}번 문제부터 이어서 풀 수 있어요.`, 'res', '이어 하기', 'pri') : ''}
    ${first ? card('나에게 맞는 레벨 찾기', '15문제를 풀면 어디서 시작하면 좋을지 알려 줘요. 1레벨부터 해도 돼요.', 'plc', '확인 문제 풀기', 'pri') : ''}
    ${D.length ? card('오늘의 복습', `전에 배운 말 ${D.length}개를 다시 확인해요. 건너뛰어도 돼요.`, 'rev', '복습하기', 'pri') : ''}
    ${V.length ? card(`나의 빌런 ${V.length}마리`, `가장 센 빌런: ${V.slice(0, 3).map(i => esc(W[i].t)).join(', ')}. 사흘에 걸쳐 세 번 맞히면 잡아요.`, 'vil', '빌런 잡기') : ''}
    <div class="row"><button class="btn" id="dex">빌런 도감 (${got()}마리 잡음)</button><button class="btn" id="fx">글 고치기 (${Object.keys(S.t).length}/60)</button><span class="grow"></span><b>힌트 카드 ${cards()}/5</b></div>
    ${STAGE.map((s, k) => `<section class="stage"><h2>${s.n}<span>${s.d}</span></h2><div class="lvs">${Array.from({ length: s.l[1] - s.l[0] + 1 }, (_, i) => s.l[0] + i).map(l => `<button class="lv ${S.lv[l] ? 'done' : l === cur ? 'cur' : ''}" data-l="${l}" ${open(l) ? '' : 'disabled'}><b>${l}레벨<span>${S.lv[l] ? '통과' : ''}</span></b>${wordsOf(l).slice(0, 3).map(i => esc(W[i].t)).join(', ')} 등</button>`).join('')}
      <button class="lv boss ${S.boss[k] ? 'done' : ''}" data-b="${k}" ${stageDone(k) ? '' : 'disabled'}><b>빌런 대장전<span>${S.boss[k] ? '승리' : ''}</span></b>${stageDone(k) ? '글 세 편에 숨은 빌런을 찾아요' : `${s.n}를 다 통과하면 열려요`}</button></div></section>`).join('')}`;
  $('#hm').onclick = () => go(''); $('#dex').onclick = () => go('#dex'); $('#fx').onclick = () => go('#fix');
  if (R) $('#res').onclick = () => quiz(R);
  if (first) $('#plc').onclick = () => quiz({ kind: 'place', list: STAGE.flatMap(s => shuffle(Array.from({ length: s.z - s.a }, (_, i) => s.a + i)).slice(0, 5).map(w => ({ w, s: Math.floor(Math.random() * 6), k: 'pick' }))), i: 0, out: [] });
  if (D.length) $('#rev').onclick = () => quiz({ kind: 'review', list: D.map((w, i) => next(w, i)), i: 0, out: [] });
  if (V.length) $('#vil').onclick = () => quiz({ kind: 'vil', list: Array.from({ length: 10 }, (_, i) => next(V[i % V.length], i)), i: 0, out: [] });
  m.querySelectorAll('[data-l]').forEach(b => b.onclick = () => startLevel(+b.dataset.l));
  const a = auto; auto = ''; if (a) $(a, m)?.click();
  m.querySelectorAll('[data-b]').forEach(b => b.onclick = () => boss(+b.dataset.b));
}
// 그 말의 문장을 차례로 꺼냄. 다 쓰면 가장 오래전에 푼 문장부터 다시 나옴
function next(w, n) {
  const x = word(w); let s = x.p % 6, g = 0;
  while (!W[w].q[s] && g++ < 6) s = (s + 1) % 6;
  x.p = (s + 1) % 6;
  const q = W[w].q[s], k = isGap(q) ? ['pick', 'space'][n % 2] : ['find', 'type', 'pick'][n % 3];
  return { w, s, k, c: k === 'find' && Math.random() < .2 };
}
function startLevel(l) {
  study(wordsOf(l), () => levelQuiz(l), '퀴즈 풀기', { t: `${l}레벨`, skip: () => levelQuiz(l) });
}
function levelQuiz(l) {
  const ws = wordsOf(l), a = shuffle(ws).map((w, i) => next(w, i)), b = shuffle(ws).map((w, i) => next(w, i + 1));
  if (a.at(-1).w === b[0].w) b.push(b.shift());
  quiz({ kind: 'level', l, list: [...a, ...b], i: 0, out: [] });
}
// 공부 → 예시 문장
function study(ws, done, label, o = {}) {
  let i = 0; m.className = 'narrow';
  (function show() {
    const w = W[ws[i]], x = ws[i];
    m.innerHTML = `<div class="qhead"><button class="btn sm" id="q">그만하기</button><div class="meter"><i style="width:${i / ws.length * 100}%"></i></div><b>${o.t ? o.t + ' ' : ''}${i + 1}/${ws.length}</b></div>
      <div class="study">${villain(x)}<div><h1>${esc(w.t)}</h1>${w.bad ? `<p class="bads">${esc(w.bad)}</p>` : ''}<p class="rule">${esc(w.rule)}</p><div id="ex"><button class="btn pri" id="se">예시 문장 보기</button></div></div></div>
      ${o.skip && i === 0 ? '<p style="margin:30px 0 0"><button class="btn sm" id="sk">다 아는 말이에요. 바로 퀴즈 풀기</button></p>' : ''}`;
    $('#q').onclick = () => { m.className = ''; go('#solo'); }; if ($('#sk')) $('#sk').onclick = o.skip;
    $('#se').onclick = () => {
      $('#ex').innerHTML = `<ul class="exs">${w.ex.map(e => `<li>${exHTML(e)}</li>`).join('')}</ul><div class="row" style="margin-top:18px">${i ? '<button class="btn" id="pv">이전</button>' : ''}<button class="btn pri" id="nx">${i < ws.length - 1 ? '다음 말' : label}</button></div>`;
      $('#nx').onclick = () => { if (++i < ws.length) { show(); scrollTo(0, 0); } else done(); }; if ($('#pv')) $('#pv').onclick = () => { i--; show(); }; $('#nx').focus({ preventScroll: true });
    };
  })();
}
// 퀴즈: 푸는 중에는 이 기기에 임시로 남겨 둠
function quiz(R) {
  m.className = 'narrow'; const save1 = () => local.set(key + ':quiz', JSON.stringify(R));
  if (R.i >= R.list.length) return finish(R);
  save1(); const d = R.list[R.i], name = { level: `${R.l}레벨`, place: '확인 문제', review: '오늘의 복습', vil: '나의 빌런' }[R.kind];
  m.innerHTML = `<div class="qhead"><button class="btn sm" id="q">그만하기</button><div class="meter"><i style="width:${R.i / R.list.length * 100}%"></i></div><b>${name} ${R.i + 1}/${R.list.length}</b></div><div id="qb"></div><div id="fb"></div>`;
  $('#q').onclick = () => { m.className = ''; go('#solo'); }; scrollTo(0, 0);
  askQ($('#qb'), d, a => {
    const ok = grade(d, a); R.out.push(ok); R.i++; save1();
    $('#fb').innerHTML = fbHTML(d, ok) + `<div class="row" style="margin-top:16px"><button class="btn pri" id="nx">${R.i < R.list.length ? '다음 문제' : '결과 보기'}</button></div>`;
    $('#nx').onclick = () => quiz(R); $('#nx').focus({ preventScroll: true }); $('#nx').scrollIntoView({ block: 'nearest' });
  });
}
function count(w, ok) { const x = word(w); S.n++; if (ok) { S.ok++; x.o++; } else { x.x++; x.v = 1; x.s = 0; } return x; }
async function finish(R) {
  if (busy) return; busy = true; local.del(key + ':quiz'); m.className = 'narrow';
  const n = R.out.filter(Boolean).length, tot = R.list.length, D = today(); let h = '', L1 = null, wrong = [...new Set(R.list.filter((d, i) => !R.out[i]).map(d => d.w))];
  if (R.kind === 'place') {
    const c = k => R.out.slice(k * 5, k * 5 + 5).filter(Boolean).length; S.start = c(0) >= 4 ? (c(1) >= 4 ? 12 : 6) : 1;
    h = `<h1>${S.start}레벨부터 해 봐요</h1><p style="margin:14px 0">15문제 가운데 ${n}개를 맞혔어요. ${S.start > 1 ? '앞 레벨도 언제든 할 수 있고, 통과하면 힌트 카드를 받아요.' : '처음부터 차근차근 하면 금세 늘어요.'}</p>`; L1 = ['시작하기', () => startLevel(S.start)];
  } else {
    R.list.forEach((d, i) => { const ok = R.out[i], was = word(d.w).v, x = count(d.w, ok);
      if (R.kind === 'review') { if (ok) x.r++; else { x.d = D; x.r = 0; } }
      if (R.kind === 'vil' && ok && was === 1 && x.sd !== D) { x.s++; x.sd = D; if (x.s >= 3) x.v = 2; } });
    if (R.kind === 'level') {
      const pass = n >= 8, firstTime = pass && !S.lv[R.l]; let c = false;
      if (pass) { S.lv[R.l] = Math.max(S.lv[R.l] || 0, n); wordsOf(R.l).forEach(w => { const x = word(w); if (!x.d) x.d = D; }); if (firstTime) c = gain(); }
      h = `<p class="score">${n}/${tot}</p><h1>${pass ? `${R.l}레벨 통과!` : '조금만 더 해 봐요'}</h1><p style="margin:14px 0">${pass ? (c ? '힌트 카드 1장을 받았어요. 대결과 랭킹전에서 쓸 수 있어요.' : firstTime ? '힌트 카드가 이미 5장이라 더 받지 못했어요. 랭킹전에서 써 보세요.' : '다시 풀어도 거뜬하네요.') : '8개를 맞히면 통과예요. 틀린 말만 다시 보고 다른 문장으로 풀어요.'}${wrong.length ? ' 틀린 말은 나의 빌런에 들어갔어요.' : ''}</p>`;
      L1 = !pass ? ['틀린 말 다시 보기', () => study(wrong, () => levelQuiz(R.l), '다시 퀴즈 풀기')] : R.l < LV ? [`${R.l + 1}레벨 하기`, () => startLevel(R.l + 1)] : ['글 고치기 하기', () => go('#fix')];
    }
    if (R.kind === 'review') h = `<p class="score">${n}/${tot}</p><h1>복습 끝!</h1><p style="margin:14px 0">잊을 때쯤 다시 만나면 오래 기억해요.</p>`;
    if (R.kind === 'vil') { const c = n >= 7 && gain(), g = [...new Set(R.list.map(d => d.w))].filter(w => S.w[w].v === 2); h = `<p class="score">${n}/${tot}</p><h1>${g.length ? `빌런 ${g.length}마리를 잡았어요!` : '빌런이 약해졌어요'}</h1><p style="margin:14px 0">${g.length ? g.map(w => esc(W[w].t)).join(', ') + '. ' : '다른 날에 또 맞혀야 잡을 수 있어요. '}${c ? '힌트 카드 1장을 받았어요.' : n < 7 ? '7개를 맞히면 힌트 카드를 받아요.' : '힌트 카드는 5장까지 모아요.'}</p>`; L1 = vils().length ? ['한 번 더 잡기', () => { go('#solo'); $('#vil')?.click(); }] : null; }
  }
  m.innerHTML = `${h}<div class="row">${L1 ? `<button class="btn pri" id="l1">${L1[0]}</button>` : ''}<button class="btn" id="bk">혼자 학습으로</button></div><p class="mut" id="sv" style="margin-top:14px">저장하는 중이에요…</p>${wrong.length && R.kind !== 'place' ? `<h2 style="margin:30px 0 4px">틀린 말</h2><ul class="exs">${wrong.map(w => `<li>${esc(W[w].t)}<p class="mut" style="font-weight:400;margin:4px 0 0">${esc(W[w].rule)}</p></li>`).join('')}</ul>` : ''}`;
  if (L1) $('#l1').onclick = () => { m.className = ''; L1[1](); }; $('#bk').onclick = () => { m.className = ''; go('#solo'); }; scrollTo(0, 0);
  const r = await save(); busy = false; if ($('#sv')) $('#sv').textContent = { ok: '저장됐어요.', guest: '이 기기에 저장했어요.', off: '이 기기에 저장했어요. 다시 들어오면 올라가요.', deny: '저장하지 못했어요.' }[r];
}
// 랭킹전에서 틀린 말도 나의 빌런으로
function learnFromGame(L) { L.forEach(({ w, ok }) => count(w, ok)); save(); }

/* ---------- 빌런 도감 ---------- */
function dex() {
  m.innerHTML = `<div class="row" style="margin-bottom:6px"><h1 class="grow">빌런 도감</h1><button class="btn sm" id="bk">혼자 학습으로</button></div><p style="margin-bottom:20px">배운 말은 색이 나타나요. 빨간 테두리는 아직 못 잡은 나의 빌런이에요. 누르면 다시 공부할 수 있어요.</p>
    <div class="dex">${W.map((w, i) => { const x = S.w[i], st = !x || !(x.o + x.x) ? 'off' : x.v === 2 ? 'got' : ''; return `<button class="btn" style="display:block;padding:12px;font-size:15px" data-w="${i}">${villain(i, st)}${esc(w.t)}<small class="mut" style="display:block;font-weight:400;font-size:13px">${st === 'off' ? '아직 안 만남' : x.v === 2 ? '잡았다!' : x.v === 1 ? `나의 빌런 ${x.s}/3` : '배운 말'}</small></button>`; }).join('')}</div>`;
  m.querySelectorAll('[data-w]').forEach(b => { const x = S.w[b.dataset.w]; if (x?.v === 1) b.style.borderColor = 'var(--r)'; if (x?.v === 2) { b.style.borderColor = '#138a6b'; b.style.background = '#e5f4ec'; } if (!x) b.style.borderColor = 'var(--line)'; b.onclick = () => { location.hash = 'w/' + b.dataset.w; }; });
  $('#bk').onclick = () => go('#solo');
}

/* ---------- 글 고치기 ---------- */
function fixList() {
  m.innerHTML = `<div class="row" style="margin-bottom:6px"><h1 class="grow">글 고치기</h1><button class="btn sm" id="bk">혼자 학습으로</button></div><p>글에 숨은 틀린 말을 찾아 바르게 고쳐요. 한 번 푼 글도 다시 풀 수 있어요.</p>${STAGE.map((s, k) => `<section class="stage"><h2>${s.n}<span>${s.d}</span></h2><div class="lvs">${T.map((t, i) => t.st === k + 1 ? `<button class="lv ${S.t[i] != null ? 'done' : ''}" data-i="${i}">${esc(t.kind)}<b style="font-size:21px">${esc(t.title)}</b>${S.t[i] != null ? `맞힌 비율 ${S.t[i]}%` : '아직 안 풂'}</button>` : '').join('')}</div></section>`).join('')}`;
  $('#bk').onclick = () => go('#solo'); m.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { location.hash = 'fix/' + b.dataset.i; });
}
const words = t => {                         // 글을 낱말로 나누되, 고칠 곳은 한 덩어리로 둠
  const who = /^([^\s:]{1,5}): /.exec(t), body = who ? t.slice(who[0].length) : t, out = [];
  for (const p of body.match(/[^\s{]*\{[^}]*\}[^\s]*|\S+/g) || []) { const x = /^(.*?)\{([^|]+)\|([^}]+)\}(.*)$/.exec(p); out.push(x ? { pre: x[1], good: x[2], bad: x[3], post: x[4] } : { t: p }); }
  return { who: who?.[1], out };
};
function runText(i, head, done) {
  const t = T[i], L = t.lines.map(words), A = L.flatMap(l => l.out), tot = A.filter(x => x.good).length; let ok = 0, left = tot;
  m.className = 'narrow';
  m.innerHTML = `<div class="qhead"><button class="btn sm" id="q">그만하기</button><b class="grow" style="text-align:right">${head}</b></div><h1>${esc(t.title)}</h1><p style="margin:8px 0 0">${esc(t.kind)} <b id="lf"></b></p><div class="txt">${(() => { let n = 0; return L.map(l => `<p>${l.who ? `<b class="who">${esc(l.who)}</b>` : ''}${l.out.map(x => `<button data-n="${n++}">${esc(x.good ? x.pre + x.bad + x.post : x.t)}</button>`).join(' ')}</p>`).join(''); })()}</div><div id="ed"></div>`;
  const say = () => { $('#lf').textContent = left ? `틀린 곳이 ${left}군데 남았어요` : '모두 찾았어요!'; };
  const settle = (b, x, good) => { b.outerHTML = `<span class="${good ? 'fix' : 'told'}">${esc(x.pre + x.good + x.post)}</span>`; left--; if (good) ok++; say(); };
  const idle = msg => {
    $('#ed').innerHTML = left ? `<div class="row"><p class="grow" style="margin:0">${msg || '틀린 곳을 누르면 고칠 수 있어요.'}</p><button class="btn sm" id="tell">못 찾겠어요. 하나 알려 주세요</button></div>` : `<div class="row"><p class="grow" style="margin:0">${msg || ''}</p><button class="btn pri" id="fin">다 했어요</button></div>`;
    if (left) $('#tell').onclick = () => { const b = [...m.querySelectorAll('[data-n]')].find(b => A[b.dataset.n].good), x = A[b.dataset.n]; settle(b, x, false); idle(`바른 표기: <mark>${esc(x.pre + x.good + x.post)}</mark>`); };
    else { $('#fin').onclick = () => done(ok, tot); $('#fin').focus({ preventScroll: true }); }
  };
  $('#q').onclick = () => { m.className = ''; go(location.hash.startsWith('#fix') ? '#fix' : '#solo'); };
  m.querySelectorAll('[data-n]').forEach(b => b.onclick = () => {
    const x = A[b.dataset.n]; m.querySelectorAll('.txt .sel').forEach(s => s.classList.remove('sel'));
    if (!x.good) return idle(`'${esc(x.t)}': 여기는 맞게 썼어요. 다른 곳을 살펴보세요.`);
    b.classList.add('sel'); let tries = 0;
    $('#ed').innerHTML = `<form class="card" style="background:var(--soft);border:0"><label for="fx" style="margin-top:0">찾았어요! 바르게 고쳐 써요: ${esc(x.pre + x.bad + x.post)}</label><div class="row"><input id="fx" class="grow" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn pri">고치기</button></div><p id="fm" role="status" style="margin:10px 0 0"></p></form>`;
    $('#fx').focus({ preventScroll: true }); $('#ed').scrollIntoView({ block: 'nearest' });
    $('#ed form').onsubmit = e => {
      e.preventDefault(); const v = $('#fx').value; if (!v.trim()) return;
      const c = s => s.replace(/[.,?!'"“”]/g, '').replace(/\s+/g, x.good.replace(/\s/g, '') === x.bad.replace(/\s/g, '') ? ' ' : '').trim();
      if ([x.good, x.pre + x.good + x.post, x.good + x.post, x.pre + x.good].some(g => c(g) === c(v))) { settle(b, x, true); idle('잘 고쳤어요!'); }
      else if (++tries >= 2) { settle(b, x, false); idle(`바른 표기: <mark>${esc(x.pre + x.good + x.post)}</mark>`); }
      else $('#fm').textContent = '아직 틀린 곳이 있어요. 한 번 더 해 봐요.';
    };
  });
  say(); idle(); scrollTo(0, 0);
}
function fix(i) {
  if (!T[i]) return fixList();
  runText(i, `${STAGE[T[i].st - 1].n} 글 고치기`, (ok, tot) => {
    const p = Math.round(ok / tot * 100); S.t[i] = Math.max(S.t[i] ?? 0, p); save();
    const same = T.map((t, j) => j).filter(j => T[j].st === T[i].st && S.t[j] == null), nx = same[0] ?? T.findIndex((t, j) => S.t[j] == null);
    m.innerHTML = `<p class="score">${ok}/${tot}</p><h1>${ok === tot ? '모두 고쳤어요!' : '글 한 편을 끝냈어요'}</h1><p style="margin:14px 0">찾아서 바르게 고친 곳이 ${ok}군데예요.</p><div class="row">${nx >= 0 ? '<button class="btn pri" id="n">다음 글</button>' : ''}<button class="btn" id="b">글 목록</button></div>`;
    if (nx >= 0) $('#n').onclick = () => { location.hash = 'fix/' + nx; }; $('#b').onclick = () => { m.className = ''; go('#fix'); }; scrollTo(0, 0);
  });
}
function boss(k) {
  const L = T.map((t, i) => i).filter(i => T[i].st === k + 1).slice(-3); let n = 0, ok = 0, tot = 0;
  (function one() {
    if (n < 3) return runText(L[n], `빌런 대장전 ${n + 1}/3`, (a, b) => { ok += a; tot += b; S.t[L[n]] = Math.max(S.t[L[n]] ?? 0, Math.round(a / b * 100)); n++; one(); });
    const win = ok >= tot * .8; if (win) S.boss[k] = Math.max(S.boss[k] || 0, Math.round(ok / tot * 100)); save();
    m.innerHTML = `<div style="width:170px">${villain(k * 7 + 3, win ? 'got' : '')}</div><p class="score">${ok}/${tot}</p><h1>${win ? `${STAGE[k].n} 빌런 대장을 잡았어요!` : '대장이 도망갔어요'}</h1><p style="margin:14px 0">${win ? '이제 이 단계의 말은 헷갈리지 않아요.' : '열 군데 가운데 여덟 군데꼴로 고치면 이겨요. 다시 도전해요!'}</p><div class="row">${win ? '' : '<button class="btn pri" id="r">다시 도전</button>'}<button class="btn" id="b">혼자 학습으로</button></div>`;
    if (!win) $('#r').onclick = () => boss(k); $('#b').onclick = () => { m.className = ''; go('#solo'); }; scrollTo(0, 0);
  })();
}
