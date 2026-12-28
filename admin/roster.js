// 선생님 화면: 명단(직접 적기, 엑셀)과 설정(백업, 새 학년도, 지우기, 설치 점검)
import { $, esc, A, F, db, at, firebaseConfig, initializeApp, keyOf, cleanName, mailOf, passOf, toast, ask, errMsg } from '../shared/app.js?v=1';
import { readXlsx, rosterFrom } from '../shared/xlsx.js?v=1';
const run = fn => async (...a) => { try { await fn(...a); } catch (x) { console.error(x); toast(errMsg(x), true); } };
const INTRO = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'];
let msg = '', busy = false;

/* ---------- 명단 ---------- */
export function roster(m, S, { refresh, home }) {
  const again = async () => { await refresh(); if ($('#rosterview')) show(); };
  function show() {
    m.innerHTML = `<div id="rosterview"><div class="row" style="margin-bottom:14px"><h1 class="grow">명단</h1><button class="btn sm" id="bk">돌아가기</button></div>
      <p>학생은 첫 화면에서 자기 이름을 눌러 들어와요. 이름과 비번은 '우리 선생님을 소개합니다' 앱과 같이 써요.</p>
      <div class="card"><h2>엑셀로 넣기</h2><p style="margin-top:8px">기준 엑셀에 이름을 채워 올리면 바로 들어가요. 이미 있는 학생의 기록과 비번은 그대로예요.</p><div class="row"><a class="btn" href="./roster.xlsx?v=1" download="명단_기준.xlsx">기준 엑셀 받기</a><button class="btn pri" id="xup" ${busy ? 'disabled' : ''}>엑셀 올리기</button><input type="file" id="xf" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></div><p id="xmsg" role="status" style="margin:12px 0 0" class="${msg ? 'warn' : ''}">${esc(msg || (busy ? '명단을 넣는 중이에요…' : ''))}</p></div>
      <div class="card"><h2>직접 적어 넣기</h2><p style="margin-top:8px">한 줄에 한 명씩 적어요. 이름이 같으면 뒤에 번호를 붙여요. 예: 김하늘3</p><textarea id="names" rows="5" aria-label="학생 이름"></textarea><div class="row" style="margin-top:12px"><button class="btn pri" id="add">명단에 넣기</button></div></div>
      <h2 style="margin:26px 0 10px">${S.roster.length}명</h2>${S.roster.map(p => `<div class="ros"><b>${esc(p.name)}</b><span class="mut">${p.joined ? '비번 만듦' : '아직 안 들어옴'}</span><div class="row"><button class="btn sm" data-reset="${p.key}" ${p.joined ? '' : 'disabled'}>비번 초기화</button><button class="btn sm" data-del="${p.key}">빼기</button></div></div>`).join('')}</div>`;
    $('#bk').onclick = home;
    $('#add').onclick = run(async () => {
      const raw = $('#names').value.split(/[\n,\t]+/).map(cleanName).filter(Boolean), L = [...new Set(raw)];
      if (raw.length !== L.length) return toast('같은 이름이 두 번 있어요. 뒤에 번호를 붙여 주세요.', true);
      if (!L.length) return toast('이름을 적어 주세요', true);
      $('#add').disabled = true;
      try { const r = await add(L.map(name => ({ name }))); msg = ''; await again(); toast(`${r.add}명을 넣었어요`); } finally { if ($('#add')) $('#add').disabled = false; }
    });
    $('#xup').onclick = () => $('#xf').click();
    $('#xf').onchange = async e => {
      const f = e.target.files[0]; if (!f || busy) return; busy = true; msg = ''; show();
      try {
        const r = await add(rosterFrom(await readXlsx(f), cleanName));
        msg = `${r.add}명을 새로 넣었어요.${r.same ? ` ${r.same}명은 이미 있어서 그대로 뒀어요.` : ''}${r.gone.length ? ` 엑셀에 없는 학생: ${r.gone.join(', ')}. 전학 갔으면 아래에서 빼 주세요.` : ''}`;
      } catch (x) { console.error(x); msg = `넣지 않았어요. ${x.say || errMsg(x)}`; }
      finally { busy = false; await again().catch(() => { if ($('#rosterview')) show(); }); }
    };
    const who = b => S.roster.find(p => p.key === (b.dataset.reset || b.dataset.del));
    m.querySelectorAll('[data-reset]').forEach(b => b.onclick = run(async () => {
      const p = who(b); if (!await ask(`${p.name} 학생의 비번을 초기화할까요?\n기록은 그대로 남고, 다음에 들어올 때 새 비번을 정해요.`, { ok: '초기화' })) return;
      await F.updateDoc(at.person(S.y, p.key), { gen: p.gen + 1, joined: false }); await again(); toast('초기화했어요');
    }));
    m.querySelectorAll('[data-del]').forEach(b => b.onclick = run(async () => {
      const p = who(b); if (!await ask(`${p.name} 학생을 명단에서 뺄까요?\n맞춤법 기록과 선생님 소개 앱에 쓴 글도 함께 지워지고 되돌릴 수 없어요.`, { ok: '빼기', danger: true })) return;
      const bt = F.writeBatch(db); bt.delete(at.spell(S.y, p.key)); INTRO.forEach(q => bt.delete(at.answer(S.y, p.key, q))); bt.delete(at.person(S.y, p.key)); await bt.commit(); await again(); toast('뺐어요');
    }));
  }
  // 새 학생만 더하고, 이미 있는 학생은 번호만 맞춤
  async function add(L) {
    await refresh();
    const have = new Map(S.roster.map(p => [p.key, p])), bt = F.writeBatch(db), seen = new Set(); let n = 0, last = Math.max(0, ...S.roster.map(p => p.n), ...L.map(p => p.n || 0));
    for (const p of L) { const k = await keyOf(p.name), old = have.get(k); seen.add(k); if (!old) { bt.set(at.person(S.y, k), { name: p.name, n: p.n ?? ++last, gen: 0, joined: false }); n++; } else if (p.n && old.n !== p.n) bt.update(at.person(S.y, k), { n: p.n }); }
    await bt.commit(); return { add: n, same: L.length - n, gone: S.roster.filter(p => !seen.has(p.key)).map(p => p.name) };
  }
  msg = ''; show();
}

/* ---------- 설정 ---------- */
export function settings(m, S, { refresh, home, sweep }) {
  m.innerHTML = `<div class="row" style="margin-bottom:14px"><h1 class="grow">설정</h1><button class="btn sm" id="bk">돌아가기</button></div>
    <div class="card"><h2>설치 점검</h2><p style="margin:8px 0 14px">시험용 학생 두 명으로 저장과 잠금이 제대로 되는지 확인하고, 끝나면 지워요. 학생에게 나눠 주기 전에 한 번 눌러 주세요.</p><button class="btn pri" id="ck">점검하기</button><div id="ckr" role="status"></div></div>
    <div class="card"><h2>백업</h2><p style="margin:8px 0 14px">학생 이름과 맞춤법 기록이 들어 있어요. 안전한 곳에 보관해 주세요.</p><button class="btn" id="bu">백업 파일 받기</button></div>
    <div class="card"><h2>새 학년도</h2><p style="margin:8px 0 14px">지금은 ${esc(S.y)}학년도예요. 새 학년도를 만들면 명단이 비고 기록이 새로 시작돼요. 선생님 소개 앱도 함께 넘어가요.</p><button class="btn" id="ny">${+S.y + 1}학년도 만들기</button></div>
    <div class="card"><h2>맞춤법 기록 지우기</h2><p style="margin:8px 0 14px">${esc(S.y)}학년도의 혼자 학습 기록, 대결과 랭킹전 결과를 모두 지워요.</p><button class="btn" id="rm">기록 지우기</button></div>`;
  $('#bk').onclick = home; $('#ck').onclick = run(check);
  $('#bu').onclick = run(async () => {
    await refresh(); const d = { app: 'bokspelling', schema: 1, year: S.y, students: S.roster.map(p => ({ name: p.name, spelling: S.spell[p.key] || null })), games: S.games }, a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' })); a.download = `맞춤법_${S.y}학년도_백업.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('백업 파일을 받았어요');
  });
  $('#ny').onclick = run(async () => {
    const n = String(+S.y + 1); if (!await ask(`${n}학년도를 만들까요?\n명단을 새로 넣어야 하고, 선생님 소개 앱의 ${S.y}학년도 글쓰기도 닫혀요. 지난 기록은 지워지지 않아요.`, { ok: '만들기' })) return;
    if ((await F.getDoc(at.year(n))).exists()) return toast(`${n}학년도가 이미 있어요`, true);
    const old = (await F.getDoc(at.year(S.y))).data(), bt = F.writeBatch(db);
    bt.set(at.year(n), { ...old, year: n, open: false, showAnswers: false, showNames: false }); bt.update(at.year(S.y), { open: false }); bt.set(at.now(), { year: n, schema: 1 }); await bt.commit();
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
  const [k1, k2] = await Promise.all([keyOf('점검1' + stamp), keyOf('점검2' + stamp)]);
  const D = p => F.doc(d2, p);
  try {
    const bt = F.writeBatch(db);
    bt.set(at.year(y), { year: y, className: '점검', questions: [], notice: '', min: 20, open: false, showAnswers: false, showNames: false, schema: 1 });
    [k1, k2].forEach((k, n) => bt.set(at.person(y, k), { name: '점검', n, gen: 0, joined: false }));
    await bt.commit();
    await can('학생이 비번을 정하고 들어온다', () => A.createUserWithEmailAndPassword(au, mailOf(k1, y, 0), passOf('1234')));
    await cannot('올해가 아닌 명단은 못 본다', () => F.getDocs(F.collection(d2, `years/${y}/roster`)));
    await cannot('학생은 설정을 못 바꾼다', () => F.updateDoc(D(`years/${y}`), { open: true }));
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
    await F.updateDoc(at.person(y, k1), { gen: 1 });
    await cannot('비번을 초기화하면 예전 비번으로는 못 읽는다', () => F.getDoc(D(`years/${y}`)));
  } catch (x) { line(false, errMsg(x)); }
  finally {
    try { await au.currentUser?.delete(); } catch { /* 시험 계정이 남아도 쓸 수 있는 것은 없음 */ }
    try { const bt = F.writeBatch(db); (await F.getDocs(at.roster(y))).forEach(d => bt.delete(d.ref)); (await F.getDocs(at.spells(y))).forEach(d => bt.delete(d.ref)); (await F.getDocs(at.roomAnss(y, '1111'))).forEach(d => bt.delete(d.ref)); bt.delete(at.room(y, '1111')); bt.delete(at.game(y, '1')); bt.delete(at.year(y)); await bt.commit(); } catch (x) { line(false, '시험 자료 지우기: ' + errMsg(x)); }
    const ok = R.length === 12 && R.every(Boolean);
    out.insertAdjacentHTML('beforeend', `<p class="warn"><b>${ok ? '모두 통과했어요. 써도 좋아요.' : '문제가 있어요. 학생에게 나눠 주지 말고, 이 화면을 찍어 알려 주세요.'}</b></p>`);
    if ($('#ck')) $('#ck').disabled = false;
  }
}
