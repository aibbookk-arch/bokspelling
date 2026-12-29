// 학생 들어오기: 학년, 반, 번호를 고르고 이름을 적음. 처음이면 비번을 만들고 선생님 명단에 저절로 등록됨
import { $, esc, A, F, auth, at, keyOf, cleanName, mailOf, passOf, local, toast, errMsg } from './app.js?v=5';
const wrongPin = x => ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(x.code);
const stop = say => Object.assign(new Error(say), { say });
export function loginForm(box, done) {
  let now, P = null; const old = (local.get('seat') || '').split('-');       // 학년과 반은 이 기기에 기억해 둠
  const sel = (id, label, max, unit, v) => `<div><label for="${id}">${label}</label><select id="${id}" required><option value="">고르기</option>${Array.from({ length: max }, (_, i) => `<option value="${i + 1}" ${String(i + 1) === String(v) ? 'selected' : ''}>${i + 1}${unit}</option>`).join('')}</select></div>`;
  const clsOfNow = () => `${now?.g || ''}-${now?.c || ''}`;
  function seat() {
    const my = now?.g && now?.c;                                             // 선생님이 우리 반을 정했으면 번호만 고름
    box.innerHTML = `<form class="card" id="f"><h2>${my ? `${now.g}학년 ${now.c}반, 나는 누구인가요?` : '나는 누구인가요?'}</h2><div class="seat">${my ? '' : sel('g', '학년', 6, '학년', P?.g || old[0]) + sel('c', '반', 10, '반', P?.c || old[1])}${sel('n', '번호', 30, '번', P?.n)}</div>
      <label for="nm">이름</label><input id="nm" maxlength="20" required autocomplete="off" value="${esc(P?.name || '')}"><div class="row" style="margin-top:18px"><a class="btn" href="#">처음으로</a><button class="btn pri grow" id="next">다음</button></div></form>`;
    $('#f').onsubmit = async e => {
      e.preventDefault(); const name = cleanName($('#nm').value), g = my ? now.g : +$('#g').value, c = my ? now.c : +$('#c').value, n = +$('#n').value, b = $('#next');
      if (!g || !c || !n) return toast(my ? '번호를 골라 주세요' : '학년, 반, 번호를 모두 골라 주세요', true);
      if (!/^[가-힣a-zA-Z]{2,20}$/.test(name)) return toast('이름을 바르게 적어 주세요', true);
      P = { g, c, n, name, key: keyOf(g, c, n) }; b.disabled = true;
      try {
        const was = clsOfNow(); now = (await F.getDoc(at.now())).data(); if (!now) throw stop('아직 준비 중이에요. 선생님께 말씀해 주세요.');
        if (was !== clsOfNow()) { P = null; seat(); return toast('선생님이 반을 바꿨어요. 다시 골라 주세요.', true); }
        const s = (await F.getDoc(at.slot(now.year, P.key))).data(); P.slot = !!s; P.gen = s?.gen || 0; P.joined = !!s?.joined; pin();
      } catch (x) { toast(x.say || errMsg(x), true); } finally { b.disabled = false; }
    };
  }
  function pin() {
    const inp = (id, label) => `<label for="${id}">${label}</label><input id="${id}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off">`;
    box.innerHTML = `<form class="card" id="f"><h2>${P.g}학년 ${P.c}반 ${P.n}번 ${esc(P.name)}</h2>${P.joined ? `${inp('pin', '비번 숫자 4자리')}<p class="mut" style="margin:10px 0 0">비번을 만든 적이 없는데 이 화면이 나오면 번호를 다시 확인하고, 그래도 나오면 선생님께 말씀해 주세요.</p>`
      : `<p style="margin:10px 0 0">처음이네요! 학년, 반, 번호, 이름이 맞는지 보고 나만 아는 비번을 만들어요. 다음에 들어올 때도 쓰니까 꼭 기억해요.</p>${inp('pin', '비번 만들기 (숫자 4자리)')}${inp('pin2', '한 번 더 적기')}`}
      <div class="row" style="margin-top:18px"><button class="btn" type="button" id="other">다시 고르기</button><button class="btn pri grow" id="enter">${P.joined ? '들어가기' : '비번 만들고 들어가기'}</button></div></form>`;
    $('#other').onclick = seat; $('#pin').focus();
    $('#f').onsubmit = async e => {
      e.preventDefault(); const v = $('#pin').value, b = $('#enter');
      if (!/^\d{4}$/.test(v)) return toast('비번은 숫자 4자리예요', true);
      if (!P.joined && $('#pin2').value !== v) return toast('비번 두 개가 서로 달라요', true);
      b.disabled = true;
      try { await enter(v); local.set('name', P.name); local.set('seat', `${P.g}-${P.c}`); history.replaceState(null, '', './'); done(); }
      catch (x) { console.error(x); if (auth.currentUser) await A.signOut(auth).catch(() => {}); toast(x.say || (wrongPin(x) ? '비번이 달라요. 잊었으면 선생님께 말씀해 주세요.' : errMsg(x)), true); b.disabled = false; }
    };
  }
  async function enter(v) {
    const y = now.year, me = at.person(y, P.key), other = '이 번호에 등록된 이름과 달라요. 번호와 이름을 다시 확인해 주세요.';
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
      await F.setDoc(at.slot(y, P.key), { gen: P.gen, joined: true }); P.slot = P.joined = true;
    }
    const r = (await F.getDoc(me)).data();
    if (!r) await F.setDoc(me, { name: P.name, g: P.g, c: P.c, n: P.n, at: F.serverTimestamp() });
    else if (r.name !== P.name) throw stop(other);
  }
  box.innerHTML = '<p>여는 중이에요…</p>';
  F.getDoc(at.now()).then(d => { now = d.data(); }).catch(() => {}).finally(seat);
}
