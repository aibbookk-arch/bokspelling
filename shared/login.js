// 학생 들어오기: 방 코드(또는 QR) → 학년, 반, 번호 → 처음이면 이름과 새 비번, 다음부터는 비번만. 처음 들어오면 그 방 선생님 명단에 저절로 등록됨
import { $, esc, A, F, auth, at, keyOf, cleanName, mailOf, passOf, local, toast, errMsg, isCode, showCode } from './app.js?v=7';
const wrongPin = x => ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(x.code);
const stop = say => Object.assign(new Error(say), { say });
// QR이나 링크로 온 코드가 먼저, 없으면 이 기기에서 지난번에 쓴 코드
export const urlCode = () => { const c = new URLSearchParams(location.search).get('r') || ''; return isCode(c) ? c : ''; };
export function loginForm(box, done) {
  let code = '', door = null, P = null;
  const sel = (id, label, max, unit, v) => `<div><label for="${id}">${label}</label><select id="${id}" required><option value="">고르기</option>${Array.from({ length: max }, (_, i) => `<option value="${i + 1}" ${String(i + 1) === String(v) ? 'selected' : ''}>${i + 1}${unit}</option>`).join('')}</select></div>`;
  async function open(c) {                                                   // 문패를 보고 있는 방인지 확인
    const d = (await F.getDoc(at.door(c))).data(); if (!d) throw stop('그런 방이 없어요. 코드를 다시 확인해 주세요.');
    code = c; door = d; local.set('room', c); P = null; seat();
  }
  function ask(v = '') {
    box.innerHTML = `<form class="card" id="f"><h2>방 코드를 넣어 주세요</h2><label for="rc">선생님이 알려 준 숫자 6자리</label><input id="rc" inputmode="numeric" maxlength="8" required autocomplete="off" class="codein" value="${esc(v)}"><div class="row" style="margin-top:18px"><a class="btn" href="#">처음으로</a><button class="btn pri grow" id="rgo">다음</button></div></form>`;
    $('#rc').focus();
    $('#f').onsubmit = async e => {
      e.preventDefault(); const c = $('#rc').value.replace(/\D/g, ''), b = $('#rgo'); if (!isCode(c)) return toast('방 코드는 숫자 6자리예요', true);
      b.disabled = true; try { await open(c); } catch (x) { toast(x.say || errMsg(x), true); b.disabled = false; }
    };
  }
  function seat() {
    box.innerHTML = `<form class="card" id="f"><h2>나는 누구인가요?</h2><p style="margin:8px 0 0" class="row"><span class="grow">${esc(door.year)}학년도 <b>${door.g}학년 ${door.c}반</b> 방이에요</span><button type="button" class="btn sm" id="rch">다른 방</button></p><div class="seat">${sel('g', '학년', 6, '학년', P?.g || door.g) + sel('c', '반', 10, '반', P?.c || door.c)}${sel('n', '번호', 30, '번', P?.n)}</div><div class="row" style="margin-top:18px"><a class="btn" href="#">처음으로</a><button class="btn pri grow" id="next">다음</button></div></form>`;
    $('#rch').onclick = () => ask();
    $('#f').onsubmit = async e => {
      e.preventDefault(); const g = +$('#g').value, c = +$('#c').value, n = +$('#n').value, b = $('#next');
      if (!g || !c || !n) return toast('학년, 반, 번호를 모두 골라 주세요', true);
      P = { g, c, n, name: '', key: keyOf(g, c, n) }; b.disabled = true;
      try { const s = (await F.getDoc(at.slot(code, P.key))).data(); P.slot = !!s; P.gen = s?.gen || 0; P.joined = !!s?.joined; pin(); }
      catch (x) { toast(x.say || errMsg(x), true); } finally { b.disabled = false; }
    };
  }
  function pin() {
    const inp = (id, label) => `<label for="${id}">${label}</label><input id="${id}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off">`;
    box.innerHTML = `<form class="card" id="f"><h2>${P.g}학년 ${P.c}반 ${P.n}번</h2>${P.joined ? `${inp('pin', '비번 숫자 4자리')}<p class="mut" style="margin:10px 0 0">비번을 만든 적이 없는데 이 화면이 나오면 번호를 다시 확인하고, 그래도 나오면 선생님께 말씀해 주세요.</p>`
      : `<p style="margin:10px 0 0">이름과 나만 아는 비번을 정해요. 다음부터는 번호와 비번만 쓰니까 비번을 꼭 기억해요.</p><label for="nm">이름</label><input id="nm" maxlength="20" required autocomplete="off">${inp('pin', '비번 만들기 (숫자 4자리)')}${inp('pin2', '한 번 더 적기')}`}
      <div class="row" style="margin-top:18px"><button class="btn" type="button" id="other">다시 고르기</button><button class="btn pri grow" id="enter">${P.joined ? '들어가기' : '비번 만들고 들어가기'}</button></div></form>`;
    $('#other').onclick = seat; $(P.joined ? '#pin' : '#nm').focus();
    $('#f').onsubmit = async e => {
      e.preventDefault(); const v = $('#pin').value, b = $('#enter');
      if (!P.joined) { P.name = cleanName($('#nm').value); if (!/^[가-힣a-zA-Z]{2,20}$/.test(P.name)) return toast('이름을 바르게 적어 주세요', true); }
      if (!/^\d{4}$/.test(v)) return toast('비번은 숫자 4자리예요', true);
      if (!P.joined && $('#pin2').value !== v) return toast('비번 두 개가 서로 달라요', true);
      b.disabled = true;
      try { await enter(v); local.set('name', P.name); history.replaceState(null, '', './'); done(); }
      catch (x) { console.error(x); if (auth.currentUser) await A.signOut(auth).catch(() => {}); toast(x.say || (wrongPin(x) ? '비번이 달라요. 잊었으면 선생님께 말씀해 주세요.' : errMsg(x)), true); b.disabled = false; }
    };
  }
  async function enter(v) {
    const y = code, me = at.person(y, P.key), other = '이 번호에 등록된 이름과 달라요. 번호와 이름을 다시 확인해 주세요.';
    if (P.joined) await A.signInWithEmailAndPassword(auth, mailOf(P.key, y, P.gen), passOf(v));
    else {
      let made = false;
      for (let i = 0; ; i++) {                       // 비번만 만들고 끊겼던 번호면 다음 자리로 다시 만듦
        const mail = mailOf(P.key, y, P.gen);
        try { await A.createUserWithEmailAndPassword(auth, mail, passOf(v)); made = true; break; }
        catch (x) { if (x.code !== 'auth/email-already-in-use') throw x; }
        try { await A.signInWithEmailAndPassword(auth, mail, passOf(v)); break; }
        catch (x) { if (!wrongPin(x) || P.slot || i > 4) throw x; P.gen++; }
      }
      if (P.slot) {                                  // 비번을 초기화한 학생: 이름이 맞을 때만 새 비번을 받음
        const r = (await F.getDoc(me)).data();
        if (r && r.name !== P.name) { if (made) await auth.currentUser.delete().catch(() => {}); throw stop(other); }
      }
      try { await F.setDoc(at.slot(y, P.key), { gen: P.gen, joined: true }); }
      catch (x) { if (x.code !== 'permission-denied' || P.slot) throw x; if (made) await auth.currentUser.delete().catch(() => {}); throw stop('이 방은 등록을 마감했어요. 번호를 다시 확인하고, 맞으면 선생님께 말씀해 주세요.'); }
      P.slot = P.joined = true;
    }
    const r = (await F.getDoc(me)).data();
    if (r && !P.name) P.name = r.name;                 // 다시 들어올 때는 등록한 이름을 씀
    if (!r && !P.name) { P.joined = false; pin(); throw stop('이름을 한 번 더 적어 주세요'); }      // 이름 저장 전에 끊겼던 학생
    if (!r) await F.setDoc(me, { name: P.name, g: P.g, c: P.c, n: P.n, at: F.serverTimestamp() });
    else if (r.name !== P.name) throw stop(other);
  }
  box.innerHTML = '<p>여는 중이에요…</p>';
  const c0 = urlCode() || local.get('room') || '';
  if (!isCode(c0)) ask(); else open(c0).catch(x => { ask(c0); toast(x.say || errMsg(x), true); });
}
