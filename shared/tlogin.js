// 선생님 들어오기: 방 코드와 암호로 내 방에 들어가거나, 초대 코드로 방을 새로 만듦. 전체 관리자만 구글로 들어감
import { $, esc, A, F, auth, db, at, firebaseConfig, initializeApp, toast, errMsg, ask, isCode, showCode, clsName, schoolYear, local, appURL } from './app.js?v=8';
import { copy } from './door.js?v=8';
const mailOfT = (code, n) => `t.${code}.${n}@bokclass.app`;
const easy = v => /^(.)\1+$/.test(v) || '01234567890123456789'.includes(v) || '98765432109876543210'.includes(v);
const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const pause = ms => new Promise(r => setTimeout(r, ms));
const stop = say => Object.assign(new Error(say), { say });
export const codeOf = u => /^t\.(\d{6})\.[a-z0-9]{6}@bokclass\.app$/.exec(u?.email || '')?.[1] || '';
const opt = (max, unit, v) => `<option value="">고르기</option>${Array.from({ length: max }, (_, i) => `<option value="${i + 1}" ${i + 1 === +v ? 'selected' : ''}>${i + 1}${unit}</option>`).join('')}`;

/* ---------- 이 기기에서 쓴 방 (코드와 반 이름만, 암호는 기억하지 않음) ---------- */
const myRooms = () => { try { return JSON.parse(local.get('trooms')) || []; } catch { return []; } };
export const remember = (code, name) => local.set('trooms', JSON.stringify([{ code, name }, ...myRooms().filter(r => r.code !== code)].slice(0, 8)));

/* ---------- 방 만들기 ---------- */
// 서버가 막 만든 계정이나 문서를 몇 초 늦게 알아볼 수 있어서 거절되면 잠깐 뒤에 다시 함
async function again(fn, n = 4) { for (let i = 0; ; i++) try { return await fn(); } catch (x) { if (x.code !== 'permission-denied' || i >= n) throw x; await pause(700 * (i + 1)); } }
export async function makeRoom(au, fs, { invite, year, g, c, pw, room = {}, tries = 2 }) {
  const D = p => F.doc(fs, p); let code;
  do code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000); while ((await F.getDoc(D(`teachers/${code}`))).exists());
  const n = rand(6); await A.createUserWithEmailAndPassword(au, mailOfT(code, n), pw); const uid = au.currentUser.uid;
  try { await again(() => F.setDoc(D(`claims/${code}`), { uid, invite, at: F.serverTimestamp() }), tries); }
  catch (x) { await au.currentUser.delete().catch(() => {}); throw x.code === 'permission-denied' ? stop('초대 코드가 맞지 않아요. 다시 확인해 주세요.') : x; }
  await again(() => F.setDoc(D(`teachers/${code}`), { uid, n, year, g, c }));
  await again(() => F.setDoc(D(`years/${code}`), { year, g, c, className: clsName(`${g}-${c}`), closed: false, showAnswers: false, showNames: false, teacher: '', schema: 2, ...room }));
  return code;
}
const pwBad = (a, b) => a.length < 8 ? '암호는 8자 이상이어야 해요' : easy(a) ? '너무 쉬운 암호예요. 다르게 정해 주세요.' : a !== b ? '암호 두 개가 서로 달라요' : '';
const pwBox = (a, b) => `<label for="${a}">선생님 방 암호 (8자 이상)</label><input id="${a}" type="password" required minlength="8" maxlength="40" autocomplete="new-password"><label for="${b}">암호 한 번 더</label><input id="${b}" type="password" required maxlength="40" autocomplete="new-password">`;

/* ---------- 선생님 첫 화면 ---------- */
// roomOf(): 새 방에 넣을 앱의 처음 설정
export function teacherForm(m, start, { roomOf = () => ({}), boss = '' } = {}) {
  const inv = new URLSearchParams(location.search).get('invite'); if (inv) return makeForm(m, start, roomOf, inv);
  const L = myRooms();
  m.innerHTML = `<div class="tdoor"><form class="card" id="tf"><h1 style="font-size:40px">선생님 방</h1>${L.length ? `<p class="mut" style="margin:14px 0 6px">이 기기에서 쓴 방</p><div class="row">${L.map((r, i) => `<button type="button" class="btn sm ${i ? '' : 'on'}" data-room="${r.code}">${esc(r.name)}</button>`).join('')}</div>` : ''}<label for="tid">방 코드 (숫자 6자리)</label><input id="tid" class="codein" inputmode="numeric" maxlength="8" required autocomplete="username" value="${L[0]?.code || ''}"><label for="tpw">암호</label><input id="tpw" type="password" required maxlength="40" autocomplete="current-password"><div class="row" style="margin-top:18px"><button class="btn pri grow" id="tgo">들어가기</button></div></form>
    <div class="card"><h2>처음이신가요?</h2><p style="margin:8px 0 14px">학년도와 반, 암호를 정하면 우리 반 방이 만들어지고 학생 입장 코드와 QR이 나와요.</p><button class="btn ${L.length ? '' : 'pri'}" id="tnew">방 새로 만들기</button></div>
    <p style="text-align:center">${boss ? `<a href="${boss}">전체 관리자</a>` : '<button class="btn sm" id="g">전체 관리자 (구글)</button>'}</p></div>`;
  $(L.length ? '#tpw' : '#tid').focus();
  m.querySelectorAll('[data-room]').forEach(b => b.onclick = () => { $('#tid').value = b.dataset.room; m.querySelectorAll('[data-room]').forEach(x => x.classList.toggle('on', x === b)); $('#tpw').focus(); });
  $('#tnew').onclick = () => makeForm(m, start, roomOf, '');
  $('#tf').onsubmit = async e => {
    e.preventDefault(); const code = $('#tid').value.replace(/\D/g, ''), b = $('#tgo'); if (!isCode(code)) return toast('방 코드는 숫자 6자리예요', true); b.disabled = true;
    try {
      const t = (await F.getDoc(at.door(code))).data(); if (!t) return toast('그런 방이 없어요. 코드를 다시 확인해 주세요.', true);
      await A.signInWithEmailAndPassword(auth, mailOfT(code, t.n), $('#tpw').value); remember(code, `${t.year} ${t.g}-${t.c}`); start();
    } catch (x) { toast(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(x.code) ? '암호가 달라요' : errMsg(x), true); } finally { b.disabled = false; }
  };
  if ($('#g')) $('#g').onclick = async () => { try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); start(); } catch (x) { toast(errMsg(x), true); } };
}
export function makeForm(m, start, roomOf, invite) {
  const y = schoolYear();
  m.innerHTML = `<form class="card tdoor" id="mk"><h1 style="font-size:38px">방 새로 만들기</h1><label for="inv">선생님 초대 코드</label><input id="inv" required autocomplete="off" maxlength="20" value="${esc(invite)}" ${invite ? 'readonly' : ''}><p class="mut" style="margin:6px 0 0">${invite ? '초대 링크로 들어와서 저절로 넣었어요.' : '전체 관리자에게 받은 코드예요.'}</p>
    <div class="seat"><div><label for="ysel">학년도</label><select id="ysel">${[y, +y + 1].map(v => `<option value="${v}">${v}</option>`).join('')}</select></div><div><label for="gsel">학년</label><select id="gsel" required>${opt(6, '학년')}</select></div><div><label for="csel">반</label><select id="csel" required>${opt(10, '반')}</select></div></div>
    ${pwBox('npw', 'npw2')}<div class="row" style="margin-top:20px"><button type="button" class="btn" id="mkno">돌아가기</button><button class="btn pri grow" id="mkgo">방 만들기</button></div></form>`;
  $('#mkno').onclick = () => { if (location.search) location.href = './'; else if (auth.currentUser) start(); else teacherForm(m, start, { roomOf }); };
  $('#mk').onsubmit = async e => {
    e.preventDefault(); const g = +$('#gsel').value, c = +$('#csel').value, year = $('#ysel').value, pw = $('#npw').value, b = $('#mkgo'), bad = pwBad(pw, $('#npw2').value);
    if (!g || !c) return toast('학년과 반을 골라 주세요', true); if (bad) return toast(bad, true);
    b.disabled = true; b.textContent = '만들고 있어요…';
    try {
      const code = await makeRoom(auth, db, { invite: $('#inv').value.trim().toLowerCase(), year, g, c, pw, room: roomOf() });
      remember(code, `${year} ${g}-${c}`); if (location.search) history.replaceState(null, '', './'); toast('방을 만들었어요'); start(true);
    } catch (x) { console.error(x); toast(x.say || errMsg(x), true); b.disabled = false; b.textContent = '방 만들기'; }
  };
}
// {who:'ok', code} 방 선생님, 'boss' 전체 관리자, 'new' 아직 전체 관리자를 정하지 않음, 'no' 연결이 끊긴 계정
export async function whoAmI() {
  const u = auth.currentUser, code = codeOf(u);
  if (code) return (await F.getDoc(at.door(code))).data()?.uid === u.uid ? { who: 'ok', code } : { who: 'no' };
  const a = await F.getDoc(at.admin()); return { who: !a.exists() ? 'new' : a.data().uid === u.uid ? 'boss' : 'no' };
}

/* ---------- 암호 바꾸기: 새 계정을 만든 뒤 문패의 연결만 바꿈. 예전 암호는 그 순간부터 쓸 수 없음 ---------- */
export async function setPass(code, pw) {
  const app = initializeApp(firebaseConfig, 'acc' + Date.now()), au = A.initializeAuth(app, { persistence: A.inMemoryPersistence }), n = rand(6);
  await A.createUserWithEmailAndPassword(au, mailOfT(code, n), pw);
  try { await F.updateDoc(at.door(code), { uid: au.currentUser.uid, n }); } catch (x) { await au.currentUser.delete().catch(() => {}); throw x; }
  if (codeOf(auth.currentUser) === code) await A.signInWithEmailAndPassword(auth, mailOfT(code, n), pw);
}
export const accountCard = () => `<form class="card" id="ac"><h2>암호 바꾸기</h2><p style="margin:8px 0">바꾸면 예전 암호는 바로 쓸 수 없게 돼요. 맞춤법 앱과 선생님 소개 앱에서 같은 암호를 써요.</p>${pwBox('npw', 'npw2')}<div class="row" style="margin-top:14px"><button class="btn pri" id="acs">암호 바꾸기</button></div></form>`;
export function bindAccount(code, done) {
  $('#ac').onsubmit = async e => {
    e.preventDefault(); const pw = $('#npw').value, b = $('#acs'), bad = pwBad(pw, $('#npw2').value); if (bad) return toast(bad, true);
    b.disabled = true; try { await setPass(code, pw); toast('암호를 바꿨어요'); done(); } catch (x) { toast(errMsg(x), true); b.disabled = false; }
  };
}

/* ---------- 전체 관리자: 초대 코드, 방 목록, 암호 다시 정하기 ---------- */
const newInvite = () => F.setDoc(at.invite(), { code: rand(8), at: F.serverTimestamp() });
export async function bossView(m, start, roomOf, check) {
  let inv = (await F.getDoc(at.invite())).data()?.code; if (!inv) { await again(newInvite, 7); inv = (await F.getDoc(at.invite())).data().code; }
  const L = (await F.getDocs(F.collection(db, 'teachers'))).docs.map(d => ({ code: d.id, ...d.data() })).filter(r => isCode(r.code) && r.year).sort((a, b) => b.year - a.year || a.g - b.g || a.c - b.c), link = appURL(`admin/?invite=${inv}`);
  m.innerHTML = `<h1 style="margin-bottom:18px">전체 관리자</h1>
    <div class="card row"><div class="grow"><h2>내 방 만들기</h2><p style="margin:4px 0 0">우리 반에서 쓸 방을 만들어요. 다음부터는 구글 없이 방 코드와 암호로 들어가요.</p></div><button class="btn pri" id="mine">방 만들기</button></div>
    ${check ? '<div class="card"><h2>설치 점검</h2><p style="margin:8px 0 14px">시험용 방 두 개와 학생을 만들어 저장과 잠금이 제대로 되는지 확인하고, 끝나면 지워요.</p><button class="btn pri" id="ck">점검하기</button><div id="ckr" role="status"></div></div>' : ''}
    <details class="more"><summary>더 보기</summary><div class="card"><h2>다른 선생님 초대하기</h2><p style="margin:8px 0">초대 링크를 받은 선생님은 반과 암호만 정하면 자기 방이 생겨요. 초대 코드: <b>${esc(inv)}</b></p><div class="row"><button class="btn" id="cp">초대 링크 복사</button><button class="btn" id="re">초대 코드 바꾸기</button></div></div>
    <div class="card"><h2>만들어진 방 ${L.length}개</h2><p class="mut" style="margin:6px 0 10px">학생 이름과 글은 여기에 나오지 않아요.</p>${L.map(r => `<div class="row" style="border-top:1px solid var(--line);padding:8px 0"><span class="grow"><b>${esc(r.year)}학년도 ${r.g}학년 ${r.c}반</b> <span class="mut">코드 ${showCode(r.code)}</span></span><button class="btn sm" data-pw="${r.code}">암호 다시 정하기</button></div>`).join('') || '<p>아직 없어요.</p>'}</div></details>`;
  $('#mine').onclick = () => makeForm(m, start, roomOf, inv);
  $('#cp').onclick = () => copy(link, '초대 링크를 복사했어요');
  $('#re').onclick = async () => { if (!await ask('초대 코드를 바꿀까요?\n전에 나눠 준 초대 링크로는 방을 만들 수 없게 돼요. 이미 만든 방은 그대로예요.', { ok: '바꾸기' })) return; try { await newInvite(); start(); } catch (x) { toast(errMsg(x), true); } };
  m.querySelectorAll('[data-pw]').forEach(b => b.onclick = () => {
    const d = document.createElement('dialog'), code = b.dataset.pw; d.innerHTML = `<form><h2>방 ${showCode(code)} 암호 다시 정하기</h2><p style="margin:8px 0 0">새 암호를 그 방 선생님께 알려 주세요. 예전 암호는 바로 쓸 수 없게 돼요.</p>${pwBox('rpw', 'rpw2')}<div class="row end" style="margin-top:14px"><button type="button" class="btn" id="rno">취소</button><button class="btn pri" id="rok">저장</button></div></form>`;
    document.body.append(d); d.addEventListener('close', () => d.remove()); d.showModal(); $('#rno', d).onclick = () => d.close();
    $('form', d).onsubmit = async e => { e.preventDefault(); const pw = $('#rpw', d).value, bad = pwBad(pw, $('#rpw2', d).value); if (bad) { d.close(); return toast(bad, true); } $('#rok', d).disabled = true; try { await setPass(code, pw); toast('암호를 다시 정했어요'); } catch (x) { toast(errMsg(x), true); } d.close(); };
  });
  if (check) $('#ck').onclick = check;
}
