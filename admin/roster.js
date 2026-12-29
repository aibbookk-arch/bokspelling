// 선생님 화면: 명단(학생이 스스로 등록)과 설정(백업, 새 학년도, 지우기, 설치 점검)
import { $, esc, A, F, db, at, firebaseConfig, initializeApp, keyOf, mailOf, passOf, toast, ask, askText, errMsg, onClass } from '../shared/app.js?v=5';
const run = fn => async (...a) => { try { await fn(...a); } catch (x) { console.error(x); toast(errMsg(x), true); } };
const INTRO = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'];

/* ---------- 명단 ---------- */
export function roster(m, S, { refresh, home }) {
  const again = async () => { await refresh(); if ($('#rosterview')) show(); };
  function show() {
    m.innerHTML = `<div id="rosterview"><div class="row" style="margin-bottom:14px"><h1 class="grow">명단 ${S.roster.length}명</h1>${S.view.html}<button class="btn sm" id="rf">새로 보기</button><button class="btn sm" id="bk">돌아가기</button></div>
      <p>학생이 첫 화면에서 번호와 이름을 넣고 들어오면 여기에 저절로 등록돼요. '우리 선생님을 소개합니다' 앱과 같이 써요.</p>
      ${S.roster.map(p => `<div class="ros"><b>${S.view.cur ? '' : `${p.g}-${p.c} `}${p.n}번 ${esc(p.name)}</b><span class="mut">${S.slots[p.key]?.joined ? '' : '새 비번 기다리는 중'}</span><div class="row"><button class="btn sm" data-name="${p.key}">이름 고치기</button><button class="btn sm" data-reset="${p.key}" ${S.slots[p.key]?.joined ? '' : 'disabled'}>비번 초기화</button><button class="btn sm" data-del="${p.key}">빼기</button></div></div>`).join('') || '<p class="warn">아직 등록한 학생이 없어요. 첫 화면 주소를 학생에게 알려 주세요.</p>'}</div>`;
    $('#bk').onclick = home; $('#rf').onclick = run(again); onClass(m, run(again));
    const each = (k, fn) => m.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = run(() => fn(S.all.find(p => p.key === b.dataset[k]))));
    each('name', async p => {
      const v = await askText(`${p.g}학년 ${p.c}반 ${p.n}번 학생의 이름`, p.name); if (v === null || v === p.name) return;
      if (!/^[가-힣a-zA-Z]{2,20}$/.test(v)) return toast('이름을 바르게 적어 주세요', true);
      await F.updateDoc(at.person(S.y, p.key), { name: v }); await again(); toast('고쳤어요. 학생도 이 이름으로 들어와야 해요.');
    });
    each('reset', async p => {
      if (!await ask(`${p.name} 학생의 비번을 초기화할까요?\n기록은 그대로 남고, 다음에 들어올 때 새 비번을 정해요.`, { ok: '초기화' })) return;
      await F.updateDoc(at.slot(S.y, p.key), { gen: F.increment(1), joined: false }); await again(); toast('초기화했어요');
    });
    each('del', async p => {
      if (!await ask(`${p.name} 학생을 명단에서 뺄까요?\n맞춤법 기록과 선생님 소개 앱에 쓴 글도 함께 지워지고 되돌릴 수 없어요.`, { ok: '빼기', danger: true })) return;
      const bt = F.writeBatch(db); bt.delete(at.spell(S.y, p.key)); INTRO.forEach(q => bt.delete(at.answer(S.y, p.key, q))); bt.delete(at.person(S.y, p.key)); bt.update(at.slot(S.y, p.key), { gen: F.increment(1), joined: false });
      await bt.commit(); await again(); toast('뺐어요. 이 번호로 다시 등록할 수 있어요.');
    });
  }
  show();
}

/* ---------- 설정 ---------- */
export function settings(m, S, { refresh, home, sweep }) {
  m.innerHTML = `<div class="row" style="margin-bottom:14px"><h1 class="grow">설정</h1><button class="btn sm" id="bk">돌아가기</button></div>
    <div class="card"><h2>설치 점검</h2><p style="margin:8px 0 14px">시험용 학생 두 명으로 저장과 잠금이 제대로 되는지 확인하고, 끝나면 지워요. 학생에게 나눠 주기 전에 한 번 눌러 주세요.</p><button class="btn pri" id="ck">점검하기</button><div id="ckr" role="status"></div></div>
    <div class="card"><h2>백업</h2><p style="margin:8px 0 14px">학생 이름과 맞춤법 기록이 들어 있어요. 안전한 곳에 보관해 주세요.</p><button class="btn" id="bu">백업 파일 받기</button></div>
    <div class="card"><h2>새 학년도</h2><p style="margin:8px 0 14px">지금은 ${esc(S.y)}학년도예요. 새 학년도를 만들면 학생이 새로 등록하고 기록이 새로 시작돼요. 선생님 소개 앱도 함께 넘어가요.</p><button class="btn" id="ny">${+S.y + 1}학년도 만들기</button></div>
    <div class="card"><h2>맞춤법 기록 지우기</h2><p style="margin:8px 0 14px">${esc(S.y)}학년도의 혼자 학습 기록, 대결과 랭킹전 결과를 모두 지워요.</p><button class="btn" id="rm">기록 지우기</button></div>`;
  $('#bk').onclick = home; $('#ck').onclick = run(check);
  $('#bu').onclick = run(async () => {
    await refresh(); const d = { app: 'bokspelling', schema: 1, year: S.y, students: S.all.map(p => ({ grade: p.g, class: p.c, number: p.n, name: p.name, spelling: S.spell[p.key] || null })), games: S.games }, a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' })); a.download = `맞춤법_${S.y}학년도_백업.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('백업 파일을 받았어요');
  });
  $('#ny').onclick = run(async () => {
    const n = String(+S.y + 1); if (!await ask(`${n}학년도를 만들까요?\n학생이 새로 등록해야 하고, 선생님 소개 앱의 ${S.y}학년도 글쓰기도 닫혀요. 지난 기록은 지워지지 않아요.`, { ok: '만들기' })) return;
    if ((await F.getDoc(at.year(n))).exists()) return toast(`${n}학년도가 이미 있어요`, true);
    const old = (await F.getDoc(at.year(S.y))).data(), bt = F.writeBatch(db);
    bt.set(at.year(n), { ...old, year: n, closed: false, showAnswers: false, showNames: false }); bt.update(at.year(S.y), { closed: true }); bt.set(at.now(), { year: n, schema: 1, ...(old.g ? { g: old.g, c: old.c } : {}) }); await bt.commit();
    toast(`${n}학년도를 만들었어요`); setTimeout(() => location.reload(), 900);
  });
  $('#rm').onclick = run(async () => {
    const w = `${S.y} 지우기`; if (!await ask(`${S.y}학년도의 맞춤법 기록을 모두 지워요. 명단과 선생님 소개 앱의 글은 남아요.\n되돌릴 수 없으니 백업을 먼저 받아 주세요.\n지우려면 아래에 "${w}"라고 적어 주세요.`, { ok: '모두 지우기', danger: true, type: w })) return;
    await sweep(); const refs = [at.rank(S.y)]; for (const c of [at.spells(S.y), at.games(S.y)]) (await F.getDocs(c)).forEach(d => refs.push(d.ref));
    for (let i = 0; i < refs.length; i += 400) { const bt = F.writeBatch(db); refs.slice(i, i + 400).forEach(r => bt.delete(r)); await bt.commit(); }
    await refresh(); toast('맞춤법 기록을 지웠어요');
  });
}

/* ---------- 설치 점검: 실제 Firebase에서 규칙이 막아야 할 것을 막는지 확인 ---------- */
async function check() {
  const y = '1000', out = $('#ckr'), R = [], stamp = Date.now();
  const line = (ok, t) => { R.push(ok); out.insertAdjacentHTML('beforeend', `<p style="margin:8px 0"><b style="color:${ok ? 'var(--b)' : 'var(--r)'}">${ok ? '통과' : '문제'}</b> ${esc(t)}</p>`); };
  const can = async (t, f) => { try { await f(); line(true, t); } catch (x) { line(false, `${t} (${x.code || x.message})`); } };
  const cannot = async (t, f) => { try { await f(); line(false, t); } catch (x) { line(x.code === 'permission-denied', t + (x.code === 'permission-denied' ? '' : ` (${x.code || x.message})`)); } };
  out.innerHTML = '<p>점검하는 중이에요…</p>'; $('#ck').disabled = true;
  const app2 = initializeApp(firebaseConfig, 'check' + stamp), au = A.initializeAuth(app2, { persistence: A.inMemoryPersistence }), d2 = F.initializeFirestore(app2, { experimentalAutoDetectLongPolling: true });
  const k1 = keyOf(1, 1, 1), k2 = keyOf(1, 1, 2), gen = stamp % 1e9, who = n => ({ name: '점검학생', g: 1, c: 1, n, at: F.serverTimestamp() });
  const D = p => F.doc(d2, p);
  try {
    const bt = F.writeBatch(db);
    bt.set(at.year(y), { year: y, className: '점검', questions: [], notice: '', min: 20, showAnswers: false, showNames: false, schema: 1 });
    bt.set(at.slot(y, k2), { gen: 0, joined: true }); bt.set(at.person(y, k2), who(2));
    await bt.commit();
    await can('학생이 비번을 정하고 들어온다', () => A.createUserWithEmailAndPassword(au, mailOf(k1, y, gen), passOf('1234')));
    await cannot('다른 번호로는 등록할 수 없다', () => F.setDoc(D(`years/${y}/slots/${keyOf(1, 1, 3)}`), { gen, joined: true }));
    await can('학년, 반, 번호, 이름이 선생님 명단에 등록된다', async () => { await F.setDoc(D(`years/${y}/slots/${k1}`), { gen, joined: true }); await F.setDoc(D(`years/${y}/roster/${k1}`), who(1)); });
    await cannot('등록한 이름을 학생이 바꾸지 못한다', () => F.updateDoc(D(`years/${y}/roster/${k1}`), { name: '다른이름' }));
    await cannot('다른 학생의 이름은 못 본다', () => F.getDoc(D(`years/${y}/roster/${k2}`)));
    await cannot('학생은 명단을 한꺼번에 못 본다', () => F.getDocs(F.collection(d2, `years/${y}/roster`)));
    await cannot('학생은 설정을 못 바꾼다', () => F.updateDoc(D(`years/${y}`), { closed: true }));
    const sp = k => D(`years/${y}/spelling/${k}`), an = k => D(`years/${y}/rooms/1111/ans/${k}`), room = d => F.setDoc(at.room(y, '1111'), { id: '1', state: 'wait', i: -1, n: 2, sec: 20, q: null, ...d });
    await F.setDoc(at.spell(y, k2), { cards: 0 }); await F.setDoc(at.game(y, '1'), { kind: 'rank' }); await room({});
    await can('맞춤법 기록을 저장하고 읽는다', async () => { await F.setDoc(sp(k1), { lv: { 1: 9 }, w: {}, t: {}, boss: {}, n: 10, ok: 9, v10: 0, start: 0, cards: F.increment(1), at: F.serverTimestamp() }, { merge: true }); await F.getDoc(sp(k1)); });
    await cannot('다른 학생의 맞춤법 기록은 못 읽는다', () => F.getDoc(sp(k2)));
    await can('접속 번호로 랭킹전에 들어온다', async () => { await F.getDoc(D(`years/${y}/rooms/1111`)); await F.setDoc(an(k1), { a: {} }); });
    await cannot('시작하기 전에는 답을 못 낸다', () => F.updateDoc(an(k1), { 'a.q0': { c: '돼', ms: 1 } }));
    await room({ state: 'q', i: 0 });
    await can('지금 문제에 답한다', () => F.updateDoc(an(k1), { 'a.q0': { c: '돼', ms: 1 } }));
    await cannot('낸 답은 못 바꾼다', () => F.updateDoc(an(k1), { 'a.q0': { c: '되', ms: 1 } }));
    await cannot('다음 문제에 미리 답하지 못한다', () => F.updateDoc(an(k1), { 'a.q1': { c: '돼', ms: 1 } }));
    await cannot('학생은 접속 번호 목록과 전체 순위를 못 본다', async () => { let open = 0; for (const c of ['rooms', 'games']) try { await F.getDocs(F.collection(d2, `years/${y}/${c}`)); open++; } catch (x) { if (x.code !== 'permission-denied') throw x; } if (!open) throw { code: 'permission-denied' }; });
    await F.updateDoc(at.slot(y, k1), { gen: F.increment(1), joined: false });
    await cannot('비번을 초기화하면 예전 비번으로는 못 읽는다', () => F.getDoc(D(`years/${y}`)));
  } catch (x) { line(false, errMsg(x)); }
  finally {
    try { await au.currentUser?.delete(); } catch { /* 시험 계정이 남아도 쓸 수 있는 것은 없음 */ }
    try { const bt = F.writeBatch(db); for (const c of [at.roster(y), at.slots(y)]) (await F.getDocs(c)).forEach(d => bt.delete(d.ref)); (await F.getDocs(at.spells(y))).forEach(d => bt.delete(d.ref)); (await F.getDocs(at.roomAnss(y, '1111'))).forEach(d => bt.delete(d.ref)); bt.delete(at.room(y, '1111')); bt.delete(at.game(y, '1')); bt.delete(at.year(y)); await bt.commit(); } catch (x) { line(false, '시험 자료 지우기: ' + errMsg(x)); }
    const ok = R.length === 16 && R.every(Boolean);
    out.insertAdjacentHTML('beforeend', `<p class="warn"><b>${ok ? '모두 통과했어요. 써도 좋아요.' : '문제가 있어요. 학생에게 나눠 주지 말고, 이 화면을 찍어 알려 주세요.'}</b></p>`);
    if ($('#ck')) $('#ck').disabled = false;
  }
}
