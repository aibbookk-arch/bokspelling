import { $, esc, A, F, auth, at, firebaseConfig, initializeApp, toast, errMsg } from './app.js?v=6';
// 선생님 방: 암호 한 칸으로 들어감. 처음 암호를 정하거나 잊었을 때만 구글로 들어감
const ID = 'teacher';                                        // 선생님은 한 명이라 아이디는 화면에 안 보이고 늘 같음
const mailOfT = (id, n) => `t.${id}.${n}@bokclass.app`;
const idOf = u => /^t\.([a-z0-9]{4,16})\.[a-z0-9]{6}@bokclass\.app$/.exec(u?.email || '')?.[1] || '';
const easy = v => /^(.)\1+$/.test(v) || '01234567890123456789'.includes(v) || '98765432109876543210'.includes(v);
const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

export function teacherForm(m, start) {
  m.innerHTML = `<form class="card" id="tf" style="max-width:460px;margin:20px auto 16px"><h1 style="font-size:40px">선생님 방</h1><input autocomplete="username" value="선생님" hidden><label for="tpw">암호</label><input id="tpw" type="password" required maxlength="40" autocomplete="current-password"><div class="row" style="margin-top:18px"><button class="btn pri grow" id="tgo">들어가기</button></div></form>
    <div class="card" style="max-width:460px;margin:0 auto"><p>암호를 아직 안 정했거나 잊었으면 처음 설정한 구글 계정으로 들어가서 정해 주세요.</p><button class="btn" id="g">구글로 들어가기</button></div>`;
  $('#tpw').focus();
  $('#tf').onsubmit = async e => {
    e.preventDefault(); const b = $('#tgo'); b.disabled = true;
    try {
      const t = (await F.getDoc(at.teacher(ID))).data(); if (!t) return toast('아직 암호를 안 정했어요. 구글로 들어가서 정해 주세요.', true);
      await A.signInWithEmailAndPassword(auth, mailOfT(ID, t.n), $('#tpw').value); start();
    } catch (x) { toast(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(x.code) ? '암호가 달라요' : errMsg(x), true); } finally { b.disabled = false; }
  };
  $('#g').onclick = async () => { try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); start(); } catch (x) { toast(errMsg(x), true); } };
}
// 'ok' 선생님, 'new' 아직 관리자를 정하지 않음, 'no' 선생님 계정이 아님
export async function whoAmI() {
  const id = idOf(auth.currentUser);
  if (id) return (await F.getDoc(at.teacher(id))).data()?.uid === auth.currentUser.uid ? 'ok' : 'no';
  const a = await F.getDoc(at.admin()); return !a.exists() ? 'new' : a.data().uid === auth.currentUser.uid ? 'ok' : 'no';
}
/* ---------- 설정: 선생님 방 암호 정하기, 바꾸기 ---------- */
export const hasRoom = id => id === ID;
export const accountCard = id => `<form class="card" id="ac"><h2>선생님 방 암호</h2><p style="margin:8px 0">${hasRoom(id) ? '암호를 바꾸려면 새로 적고 저장해 주세요. 예전 암호는 바로 쓸 수 없게 돼요.' : '암호를 정하면 다음부터 구글 없이 들어올 수 있어요. 맞춤법 앱에서도 같은 암호를 써요.'}</p>
  <input autocomplete="username" value="선생님" hidden><label for="npw">새 암호 (8자 이상)</label><input id="npw" type="password" required minlength="8" maxlength="40" autocomplete="new-password"><label for="npw2">한 번 더</label><input id="npw2" type="password" required maxlength="40" autocomplete="new-password"><div class="row" style="margin-top:14px"><button class="btn pri" id="acs">${hasRoom(id) ? '암호 바꾸기' : '암호 정하기'}</button></div></form>`;
export const ownerId = async () => (await F.getDoc(at.owner())).data()?.id || '';
export function bindAccount(old, done) {
  $('#ac').onsubmit = async e => {
    e.preventDefault(); const id = ID, pw = $('#npw').value, b = $('#acs');
    if (pw.length < 8) return toast('암호는 8자 이상이어야 해요', true);
    if (easy(pw)) return toast('너무 쉬운 암호예요. 다르게 정해 주세요.', true);
    if (pw !== $('#npw2').value) return toast('암호 두 개가 서로 달라요', true);
    b.disabled = true; const app = initializeApp(firebaseConfig, 'acc' + Date.now()), au = A.initializeAuth(app, { persistence: A.inMemoryPersistence });
    try {                                                 // 새 계정을 만든 뒤 연결만 바꿈. 예전 암호는 그 순간부터 쓸 수 없음
      const n = rand(6); await A.createUserWithEmailAndPassword(au, mailOfT(id, n), pw);
      try { const bt = F.writeBatch(at.db()); bt.set(at.teacher(id), { uid: au.currentUser.uid, n }); bt.set(at.owner(), { id }); if (old && old !== id) bt.delete(at.teacher(old)); await bt.commit(); }
      catch (x) { await au.currentUser.delete().catch(() => {}); throw x; }
      if (idOf(auth.currentUser)) { await A.signInWithEmailAndPassword(auth, mailOfT(id, n), pw); }
      toast('저장했어요. 다음부터 이 암호로 들어와요.'); done(id);
    } catch (x) { toast(errMsg(x), true); b.disabled = false; }
  };
}
