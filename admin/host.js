// 맞춤법 선생님 화면: 대결 열기, 랭킹전 열기, 학생 기록
import { $, esc, A, F, auth, db, at, ready, whenAuth, toast, ask, errMsg, classView, onClass, local } from '../shared/app.js?v=8';
import { W, T, RANGE, LV, gamePool, markUsed, isGap, Q, grade, tokens, TITLE, blankHTML, optText, opts, fbHTML, missHTML, wordsOf } from '../core.js?v=8';
import { duel } from '../duel.js?v=8';
import { teacherForm, whoAmI } from '../shared/tlogin.js?v=8';
import { doorHTML, bindDoor } from '../shared/door.js?v=8';
import { roster, settings } from './roster.js?v=8';
const m = $('#m'), S = { all: [], roster: [], slots: {}, view: { cur: '', html: '' }, spell: {}, games: [], hard: [] };
const run = fn => async (...a) => { try { await fn(...a); } catch (x) { console.error(x); toast(errMsg(x), true); } };
let leave = null, offs = [], tick = null;
const clean = () => { leave?.(); leave = null; offs.forEach(f => f()); offs = []; clearInterval(tick); m.className = ''; document.body.classList.remove('full'); scrollTo(0, 0); };
const nameOf = k => S.all.find(p => p.key === k)?.name || '(명단에 없음)';
const rangeName = r => r === 'x' ? '우리 반이 많이 틀린 말' : RANGE.find(x => x[0] === String(r))?.[1] || '';
const day = t => { const d = t?.toDate ? t.toDate() : new Date(t || 0); return +d ? `${d.getMonth() + 1}월 ${d.getDate()}일` : ''; };

(async () => {
  if (!ready) { m.innerHTML = '<h1>설치 중이에요</h1>'; return; }
  await whenAuth(); start();
})();
const BOSS = '../../bokclass/admin/';                       // 전체 관리자 화면은 선생님 소개 앱에만 있음
const start = run(async () => {
  if (!auth.currentUser) {
    teacherForm(m, start, { boss: BOSS }); return;
  }
  const w = await whoAmI();
  if (w.who === 'boss' || w.who === 'new') { m.innerHTML = `<h1>전체 관리자예요</h1><p style="margin:14px 0">방 만들기와 초대는 선생님 소개 앱에서 해요. 우리 반 화면은 로그아웃한 뒤 방 코드와 암호로 들어가요.</p><div class="row"><a class="btn pri" href="${BOSS}">전체 관리자 화면 열기</a><button class="btn" id="lo">로그아웃</button></div>`; $('#lo').onclick = async () => { await A.signOut(auth); start(); }; return; }
  if (w.who === 'no') { await A.signOut(auth); teacherForm(m, start, { boss: BOSS }); return toast('선생님 계정이 아니거나 암호가 바뀌었어요. 다시 들어와 주세요.', true); }
  S.y = w.code; S.room = (await F.getDoc(at.year(S.y))).data(); local.set('cls', `${S.room.g}-${S.room.c}`); $('#out').hidden = false; $('#out').onclick = async () => { await A.signOut(auth); location.href = '../'; }; await refresh(); home();
});
async function refresh() {
  const [r, s, g, l] = await Promise.all([F.getDocs(at.roster(S.y)), F.getDocs(at.spells(S.y)), F.getDocs(at.games(S.y)), F.getDocs(at.slots(S.y))]);
  S.all = r.docs.map(d => ({ key: d.id, ...d.data() })); S.view = classView(S.all); S.roster = S.view.roster; S.slots = Object.fromEntries(l.docs.map(d => [d.id, d.data()]));
  S.spell = Object.fromEntries(s.docs.map(d => [d.id, d.data()]));
  S.games = g.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.id - a.id);
  // 반 전체가 틀린 횟수: 혼자 학습과 대결 기록을 더함 (랭킹전에서 틀린 말은 학생 기록에 이미 들어감)
  const c = {}; S.roster.map(p => S.spell[p.key]).filter(Boolean).forEach(d => Object.entries(d.w || {}).forEach(([i, x]) => { if (x.x) c[i] = (c[i] || 0) + x.x; }));
  S.games.filter(g => g.kind === 'duel').forEach(g => Object.entries(g.miss || {}).forEach(([i, n]) => c[i] = (c[i] || 0) + n));
  S.miss = Object.entries(c).map(([i, n]) => [+i, n]).sort((a, b) => b[1] - a[1]); S.hard = S.miss.slice(0, 20).map(x => x[0]);
}

/* ---------- 첫 화면 ---------- */
const home = run(async () => {
  clean(); const old = (await F.getDoc(at.rank(S.y))).data();
  m.innerHTML = `${old ? `<div class="card now"><div class="grow"><h2>하던 랭킹전이 있어요</h2><p>접속 번호 ${old.code}. 이어서 하거나 여기까지로 끝낼 수 있어요.</p></div><button class="btn pri" id="re">이어 하기</button></div>` : ''}
    ${S.view.html ? `<div class="row" style="margin-bottom:18px"><b>어느 반을 볼까요?</b>${S.view.html}</div>` : ''}<div class="modes"><button class="mode pri" id="du"><b>대결 열기</b>전자칠판에서 두 편이 퀴즈 줄다리기를 해요</button><button class="mode pri" id="ra"><b>랭킹전 열기</b>접속 번호를 띄우고, 시작을 누르면 모두 함께 풀어요</button><button class="mode" id="dr"><b>학생 입장</b>방 코드와 QR을 크게 띄워요</button><button class="mode" id="ros"><b>명단</b>등록한 학생을 보고, 이름을 고치거나 비번을 초기화해요</button></div>
    ${S.roster.length ? '' : '<p class="warn" style="margin-top:20px">아직 등록한 학생이 없어요. 학생 입장에서 방 코드나 QR을 보여 주면 학생이 들어오면서 저절로 등록돼요.</p>'}
    <details class="more"><summary>더 보기</summary><div class="modes"><button class="mode" id="rec"><b>학생 기록 보기</b>학생별 레벨, 자주 틀린 말, 지난 결과를 봐요</button><button class="mode" id="set"><b>설정</b>백업, 기록 지우기</button></div></details>`;
  if (S.roster.length) { const act = S.roster.map(p => S.spell[p.key]).filter(d => d?.n), n = act.reduce((a, d) => a + d.n, 0), ok = act.reduce((a, d) => a + (d.ok || 0), 0); $('.modes', m).insertAdjacentHTML('afterend', `<div class="card" style="margin-top:20px"><h2>우리 반 한눈에</h2><p style="margin:8px 0">${S.roster.length}명 중 <b>${act.length}명</b>이 혼자 학습을 했어요.${n ? ` 맞힌 비율은 <b>${Math.round(ok / n * 100)}%</b>예요.` : ''}</p>${S.miss.length ? `<p style="margin:0">가장 많이 틀린 말: ${S.miss.slice(0, 3).map(([i]) => `<b>${esc(W[i].t)}</b>`).join(', ')}</p>` : ''}</div>`); }
  $('#du').onclick = run(async () => { await refresh(); clean(); leave = duel(m, { exit: home, t: { roster: S.roster, spell: S.spell, hard: S.hard, save: saveDuel } }); });
  $('#ra').onclick = run(async () => { await refresh(); rankSetup(); });
  $('#rec').onclick = run(async () => { await refresh(); records(); });
  onClass(m, run(async () => { await refresh(); home(); }));
  $('#ros').onclick = run(async () => { await refresh(); clean(); roster(m, S, { refresh, home }); });
  $('#dr').onclick = () => { clean(); m.innerHTML = `<div class="row" style="margin-bottom:14px"><h1 class="grow">학생 입장</h1><button class="btn sm" id="bk">돌아가기</button></div>${doorHTML(S.y, S.room.className)}<p>선생님 소개 앱과 같은 방이에요. 방 코드와 명단을 같이 써요.</p>`; $('#bk').onclick = home; bindDoor(m, S.y, S.room.className); };
  $('#set').onclick = () => { clean(); settings(m, S, { refresh, home, sweep }); };
  if (old) $('#re').onclick = run(async () => { await refresh(); resume(old); });
});
const saveDuel = run(async (g, used) => {
  const bt = F.writeBatch(db); bt.set(at.game(S.y, String(Date.now())), { ...g, at: F.serverTimestamp() });
  // 쓴 힌트 카드는 가진 만큼만 줄임
  used.forEach(([k, n]) => { const c = Math.min(n, S.spell[k]?.cards || 0); if (c > 0) { bt.update(at.spell(S.y, k), { cards: F.increment(-c) }); S.spell[k].cards -= c; } });
  await bt.commit(); toast('결과를 저장했어요');
});

/* ---------- 랭킹전 ---------- */
const R = { range: '1', n: 15, sec: 20 };
function rankSetup() {
  clean(); const seg = (id, L) => `<div class="row" data-s="${id}">${L.map(([k, n]) => `<button class="btn sm ${String(R[id]) === String(k) ? 'on' : ''}" data-v="${k}">${n}</button>`).join('')}</div>`;
  m.innerHTML = `<div class="row" style="margin-bottom:14px"><h1 class="grow">랭킹전 열기</h1><button class="btn sm" id="bk">돌아가기</button></div>
    <div class="card"><h3>어디에서 낼까요?</h3>${seg('range', [...RANGE, ...(S.hard.length >= 5 ? [['x', '우리 반이 많이 틀린 말']] : [])])}<h3 style="margin-top:22px">문제 수</h3>${seg('n', [[10, '10문제'], [15, '15문제'], [20, '20문제']])}<h3 style="margin-top:22px">한 문제 시간</h3>${seg('sec', [[15, '15초'], [20, '20초'], [30, '30초']])}</div>
    <button class="btn pri" id="op" style="font-size:22px;min-height:64px;padding:10px 40px">접속 번호 만들기</button>`;
  $('#bk').onclick = home;
  m.querySelectorAll('[data-s]').forEach(s => s.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { R[s.dataset.s] = s.dataset.s === 'range' ? b.dataset.v : +b.dataset.v; rankSetup(); }));
  $('#op').onclick = run(async () => {
    $('#op').disabled = true;
    try {
      await sweep();
      const list = gamePool(R.range, S.hard).slice(0, R.n).map((d, i) => { const k = !isGap(Q(d)) && i % 3 === 2 ? 'find' : 'pick'; return { w: d.w, s: d.s, k, c: k === 'find' && Math.random() < .2 }; });
      const code = String(1000 + Math.floor(Math.random() * 9000)), id = String(Date.now()), P = { code, id, list, sec: R.sec, range: R.range }, bt = F.writeBatch(db);
      // 문제 목록은 선생님만 읽는 곳에 두고, 학생에게는 지금 문제 하나만 보냄
      bt.set(at.rank(S.y), P); bt.set(at.room(S.y, code), { id, state: 'wait', i: -1, n: list.length, sec: R.sec, q: null }); await bt.commit(); markUsed(list); resume(P);
    } finally { if ($('#op')) $('#op').disabled = false; }
  });
}
// 지난 접속 번호와 학생이 보낸 답을 지움. 결과는 games에 남아 있음
async function sweep() {
  for (const r of (await F.getDocs(at.rooms(S.y))).docs) { const bt = F.writeBatch(db); (await F.getDocs(at.roomAnss(S.y, r.id))).docs.forEach(d => bt.delete(d.ref)); bt.delete(at.room(S.y, r.id)); await bt.commit(); }
}
const resume = run(async P => {
  clean(); const ref = at.room(S.y, P.code), first = (await F.getDoc(ref)).data();
  if (!first || first.state === 'end') { await F.deleteDoc(at.rank(S.y)); toast('이미 끝난 랭킹전이에요'); return home(); }
  let state = first.state, i = first.i, ans = {}, closing = false, t0 = 0, dead = false; offs.push(() => { dead = true; });
  const upd = d => F.updateDoc(ref, d), n = P.list.length, came = () => Object.keys(ans).filter(k => S.all.some(p => p.key === k)).sort(), done = () => came().filter(k => ans[k].a?.['q' + i]).length;
  // 접속 번호를 띄운 뒤에 처음 등록한 학생이 들어오면 명단을 다시 읽음
  let reading = false;
  const fresh = async () => {
    if (reading || Object.keys(ans).every(k => S.all.some(p => p.key === k))) return; reading = true;
    try { S.all = (await F.getDocs(at.roster(S.y))).docs.map(d => ({ key: d.id, ...d.data() })); } catch (x) { console.error(x); }
    reading = false; if (dead) return; state === 'wait' ? people() : count();
  };
  document.body.classList.add('full');
  const frame = h => { m.className = ''; m.innerHTML = `<div class="board">${h}</div>`; };
  const quit = run(async () => { if (!await ask('여기까지로 순위를 낼까요?', { ok: '끝내고 순위 보기', no: '계속하기' })) return; clearInterval(tick); await finish(state === 'q' ? i : i + 1); });
  function lobby() {
    frame(`<div class="lobby"><div><p style="font-size:26px;margin:0">접속 번호</p><p class="code">${P.code}</p><p style="font-size:20px">맞춤법 앱 → <b>랭킹전</b>에서 이 번호를 적어요.</p><div class="row" style="margin-top:18px"><button class="btn pri" id="go" style="font-size:28px;min-height:76px;padding:10px 60px">시작</button><button class="btn" id="cc">취소</button></div></div><div><h2 id="cn"></h2><div class="come" id="cl"></div></div></div>`);
    $('#cc').onclick = run(async () => { if (!await ask('랭킹전을 취소할까요?', { ok: '취소하기', no: '계속하기' })) return; clean(); await F.deleteDoc(at.rank(S.y)); await sweep(); home(); });
    $('#go').onclick = run(async () => { if (!came().length) return toast('아직 들어온 학생이 없어요', true); $('#go').disabled = true; try { await go(0); } catch (x) { if ($('#go')) $('#go').disabled = false; throw x; } });
    people();
  }
  const people = () => { if (!$('#cl')) return; const L = came(); $('#cn').textContent = `${L.length}명 들어왔어요`; $('#cl').innerHTML = L.map(k => `<span>${esc(nameOf(k))}</span>`).join(''); };
  async function go(k) { const d = P.list[k]; await upd({ state: 'q', i: k, q: d }); state = 'q'; i = k; closing = false; question(); }
  function question() {
    if (dead) return; const d = P.list[i]; t0 = performance.now();
    frame(`<div class="qhead"><b style="font-size:26px">${i + 1}/${n}</b><div class="meter"><i id="tb" style="width:100%"></i></div><b id="dn" style="font-size:26px"></b><button class="btn sm" id="en">끝내기</button></div><p class="qt">${TITLE[d.k]}</p><p class="qs">${d.k === 'pick' ? blankHTML(d) : tokens(d).map(t => esc(t.t)).join(' ')}</p>${d.k === 'pick' ? `<div class="bo">${opts(d).map(x => `<span>${optText(d, x)}</span>`).join('')}</div>` : ''}`);
    $('#en').onclick = quit; count(); clearInterval(tick);
    tick = setInterval(() => { const l = P.sec - (performance.now() - t0) / 1000; if ($('#tb')) $('#tb').style.width = Math.max(0, l / P.sec * 100) + '%'; if (l < -2.5) close(); }, 200);
  }
  const count = () => { if (state !== 'q' || !$('#dn')) return; const a = done(), c = came().length; $('#dn').textContent = `${a}/${c}명 답함`; if (c && a >= c) close(); };
  const close = async () => {
    if (closing || dead) return; closing = true; clearInterval(tick);
    try { await upd({ state: 'show' }); state = 'show'; show(); } catch (x) { closing = false; toast(errMsg(x), true); if (!dead) tick = setInterval(close, 3000); }
  };
  function show() {
    if (dead) return; let left = 8; const last = i + 1 >= n;
    frame(`<div class="qhead"><b style="font-size:26px">${i + 1}/${n}</b><span class="grow"></span><button class="btn" id="ps">잠깐 멈추기</button><button class="btn pri" id="nx"></button><button class="btn sm" id="en">끝내기</button></div>${fbHTML(P.list[i], true, '정답')}`);
    const nx = run(async () => { clearInterval(tick); $('#nx').disabled = true; try { last ? await finish(n) : await go(i + 1); } catch (x) { if ($('#nx')) $('#nx').disabled = false; throw x; } });
    const lab = () => { $('#nx').textContent = `${last ? '순위 보기' : '다음 문제'}${left > 0 ? ` (${left})` : ''}`; }; lab();
    clearInterval(tick); tick = setInterval(() => { left--; if (left <= 0) nx(); else lab(); }, 1000);
    $('#nx').onclick = nx; $('#ps').onclick = () => { clearInterval(tick); left = 0; lab(); $('#ps').remove(); }; $('#en').onclick = quit;
  }
  async function finish(asked) {
    clearInterval(tick); await upd({ state: 'final', i: asked - 1 }); state = 'final'; i = asked - 1;
    if (asked < 1) { clean(); await F.deleteDoc(at.rank(S.y)); await sweep(); return home(); }
    const miss = {}, cap = P.sec * 1000 + 2500, rate = P.list.slice(0, asked).map(() => 0);
    const rows = came().map(k => { let ok = 0, ms = 0; P.list.slice(0, asked).forEach((d, j) => { const a = ans[k].a?.['q' + j]; if (a && grade(d, a.c)) { ok++; rate[j]++; ms += Math.min(cap, Math.max(0, +a.ms || cap)); } else miss[d.w] = (miss[d.w] || 0) + 1; }); return { key: k, name: nameOf(k), ok, ms }; }).sort((a, b) => b.ok - a.ok || a.ms - b.ms);
    rows.forEach((r, j) => { const p = rows[j - 1]; r.rank = p && p.ok === r.ok && p.ms === r.ms ? p.rank : j + 1; });
    // 성장상: 자기의 바로 지난 랭킹전 맞힌 비율과 비교
    const prev = S.games.filter(g => g.kind === 'rank' && g.id < P.id); let grow = null, best = 0;
    rows.forEach(r => { const g = prev.find(g => g.rows.some(x => x.key === r.key)); if (!g) return; const up = r.ok / asked - g.rows.find(x => x.key === r.key).ok / g.n; if (up > best + 1e-9) { best = up; grow = r.key; } });
    const G = { kind: 'rank', range: P.range, n: asked, rows, grow, up: Math.round(best * 100), miss, qs: P.list.slice(0, asked).map((d, j) => ({ w: d.w, s: d.s, k: d.k, c: d.c, ok: rate[j] })) };
    await F.setDoc(at.game(S.y, P.id), { ...G, at: F.serverTimestamp() });
    podium(G);
  }
  // 3등, 2등, 1등 순서로 보여 준 다음 학생 화면에 자기 순위를 띄움
  function podium(G) {
    const groups = [3, 2, 1].map(r => G.rows.filter(x => x.rank === r && x.ok > 0)).filter(x => x.length); let k = 0;
    frame(`<div class="row" style="margin-bottom:20px"><h1 class="grow" style="font-size:clamp(40px,6vw,76px)">랭킹전 결과</h1><span id="ct" class="row"></span></div><div class="pod" id="pd"></div><div id="af"></div>`);
    const step = () => { if (dead) return; if (k < groups.length) { $('#pd').insertAdjacentHTML('afterbegin', groups[k].map(x => `<div class="r${x.rank}"><b>${x.rank}등</b>${esc(x.name)}<small>${x.ok}개 맞힘</small></div>`).join('')); k++; tick = setTimeout(step, 2600); } else after(); };
    const after = run(async () => {
      if (G.grow) $('#pd').insertAdjacentHTML('beforeend', `<div class="gr"><b style="font-size:clamp(28px,3.6vw,50px)">성장상</b>${esc(nameOf(G.grow))}<small>맞힌 비율이 ${G.up}%포인트 올랐어요</small></div>`);
      if (!groups.length) $('#pd').innerHTML = '<p style="font-size:26px">이번에는 어려웠어요. 많이 틀린 말을 함께 읽어 봐요.</p>';
      const top3 = Object.entries(G.miss).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => +x[0]);
      $('#af').innerHTML = `<h2 style="margin:34px 0 6px">우리 반이 많이 틀린 말</h2>${missHTML(top3)}<div id="all" style="margin-top:26px"></div>`;
      $('#ct').innerHTML = '<button class="btn" id="al">전체 순위 보기</button><button class="btn pri" id="ok">마치기</button>';
      $('#al').onclick = () => { $('#all').innerHTML = $('#all').innerHTML ? '' : table(G); $('#al').textContent = $('#all').innerHTML ? '전체 순위 가리기' : '전체 순위 보기'; };
      $('#ok').onclick = run(async () => { await refresh(); home(); });
      const bt = F.writeBatch(db); G.rows.forEach(r => bt.update(at.roomAns(S.y, P.code, r.key), { res: { rank: r.rank, ok: r.ok, n: G.n, grow: G.grow === r.key } })); bt.update(ref, { state: 'end' }); bt.delete(at.rank(S.y)); await bt.commit();
    });
    tick = setTimeout(step, 900);
  }
  await new Promise((res, rej) => { let one = false; offs.push(F.onSnapshot(at.roomAnss(S.y, P.code), r => { ans = Object.fromEntries(r.docs.map(d => [d.id, d.data()])); fresh(); if (!one) { one = true; res(); } else if (state === 'wait') people(); else count(); }, x => { toast(errMsg(x), true); rej(x); })); });
  state === 'wait' ? lobby() : state === 'q' ? question() : state === 'show' ? show() : await finish(i + 1);
});
const table = G => `<div class="tw"><table><thead><tr><th>순위</th><th>이름</th><th>맞힌 개수</th></tr></thead><tbody>${G.rows.map(r => `<tr><td class="n">${r.rank}등</td><td>${esc(r.name)}${G.grow === r.key ? ' (성장상)' : ''}</td><td class="n">${r.ok}/${G.n}</td></tr>`).join('')}</tbody></table></div>`;

/* ---------- 학생 기록 ---------- */
let tab = 'stu';
function records() {
  clean(); const L = S.roster.map(p => { const d = S.spell[p.key] || {}, w = Object.entries(d.w || {}); return { ...p, d, lv: Object.keys(d.lv || {}).length, pct: d.n ? Math.round(d.ok / d.n * 100) : null, bad: w.filter(x => x[1].v === 1).sort((a, b) => b[1].x - a[1].x).map(x => +x[0]) }; });
  const TB = [['stu', '학생별'], ['cls', '우리 반'], ['gam', '지난 결과']], max = S.miss[0]?.[1] || 1;
  m.innerHTML = `<div class="row" style="margin-bottom:14px"><h1 class="grow">학생 기록</h1>${S.view.html}<button class="btn sm" id="bk">돌아가기</button></div><div class="row" style="margin-bottom:20px">${TB.map(([k, n]) => `<button class="btn sm ${tab === k ? 'on' : ''}" data-t="${k}">${n}</button>`).join('')}</div><div id="b"></div>`;
  onClass(m, run(async () => { await refresh(); records(); }));
  $('#bk').onclick = home; m.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; records(); });
  const b = $('#b');
  if (tab === 'stu') {
    b.innerHTML = L.length ? `<div class="tw"><table><thead><tr><th>이름</th><th>통과한 레벨</th><th>맞힌 비율</th><th>자주 틀리는 말</th><th>마지막</th></tr></thead><tbody>${L.map(p => `<tr><td><button class="btn sm" data-p="${p.key}">${S.view.cur ? '' : `${p.g}-${p.c} `}${p.n}번 ${esc(p.name)}</button></td><td class="n">${p.lv}/${LV}</td><td class="n">${p.pct == null ? '-' : p.pct + '%'}</td><td>${p.bad.slice(0, 3).map(i => esc(W[i].t)).join(', ') || '-'}</td><td class="n">${day(p.d.at) || '아직'}</td></tr>`).join('')}</tbody></table></div>` : '<p>아직 등록한 학생이 없어요.</p>';
    b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => one(L.find(p => p.key === x.dataset.p)));
  }
  if (tab === 'cls') b.innerHTML = S.miss.length ? `<p>반 전체가 틀린 횟수예요. 여기에 있는 말로 대결과 랭킹전을 열 수 있어요.</p>${S.miss.slice(0, 20).map(([i, n]) => `<div class="barrow"><b>${esc(W[i].t)}</b><div class="meter"><i style="width:${n / max * 100}%"></i></div><span>${n}번</span></div>`).join('')}` : '<p>아직 기록이 없어요. 학생들이 퀴즈를 풀면 여기에 나와요.</p>';
  if (tab === 'gam') {
    b.innerHTML = S.games.map(g => `<details class="card"><summary style="cursor:pointer;font-weight:700">${day(+g.id)} ${g.kind === 'rank' ? `랭킹전 (${rangeName(g.range)}, ${g.n}문제) 1등 ${g.rows.filter(r => r.rank === 1).map(r => esc(r.name)).join(', ')}` : `대결 (${rangeName(g.range)}) ${esc(g.names[0])} 대 ${esc(g.names[1])}, ${esc(g.names[g.win])} 승리`}</summary><div style="margin-top:14px">${g.kind === 'rank' ? table(g) + `<h3 style="margin:22px 0 6px">문제별로 맞힌 학생</h3>${g.qs.map(q => `<div class="barrow"><b>${esc(W[q.w].t)}</b><div class="meter"><i style="width:${q.ok / g.rows.length * 100}%"></i></div><span>${Math.round(q.ok / g.rows.length * 100)}%</span></div>`).join('')}` : `<p>많이 틀린 말: ${Object.entries(g.miss || {}).sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => esc(W[x[0]].t)).join(', ') || '없음'}</p>`}</div></details>`).join('') || '<p>아직 한 대결이나 랭킹전이 없어요.</p>';
  }
}
function one(p) {
  clean(); const d = p.d, G = S.games.filter(g => g.kind === 'rank' && g.rows.some(r => r.key === p.key));
  m.innerHTML = `<div class="row" style="margin-bottom:14px"><h1 class="grow">${esc(p.name)}</h1><button class="btn sm" id="bk">학생 기록으로</button></div><p>통과한 레벨 <b>${p.lv}/${LV}</b>, 푼 문제 <b>${d.n || 0}개</b>, 맞힌 비율 <b>${p.pct == null ? '-' : p.pct + '%'}</b>, 고친 글 <b>${Object.keys(d.t || {}).length}/${T.length}편</b>, 힌트 카드 <b>${Math.max(0, d.cards || 0)}장</b></p>
    <h2 style="margin:26px 0 10px">아직 못 잡은 말 ${p.bad.length}개</h2><p>${p.bad.map(i => `${esc(W[i].t)} (${d.w[i].x}번)`).join(', ') || '없음'}</p><h2 style="margin:26px 0 10px">잡은 말</h2><p>${Object.keys(d.w || {}).filter(i => d.w[i].v === 2).map(i => esc(W[i].t)).join(', ') || '아직 없음'}</p>
    <h2 style="margin:26px 0 10px">레벨</h2><div class="lvs">${Array.from({ length: LV }, (_, i) => i + 1).map(l => `<div class="lv ${d.lv?.[l] ? 'done' : ''}" style="cursor:default"><b>${l}레벨<span>${d.lv?.[l] ? `${d.lv[l]}/10` : ''}</span></b>${wordsOf(l).slice(0, 3).map(i => esc(W[i].t)).join(', ')} 등</div>`).join('')}</div>
    <h2 style="margin:26px 0 10px">랭킹전</h2><p>${G.map(g => { const r = g.rows.find(r => r.key === p.key); return `${day(+g.id)} ${r.rank}등 (${r.ok}/${g.n})`; }).join(', ') || '아직 없음'}</p>`;
  $('#bk').onclick = records;
}
