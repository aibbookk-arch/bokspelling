// 선생님 들어오기: 아이디와 비번. 처음 설정하거나 비번을 잊었을 때만 구글로 들어감
import { $, esc, A, F, auth, at, firebaseConfig, initializeApp, toast, errMsg } from './app.js?v=5';
const mailOfT = (id, n) => `t.${id}.${n}@bokclass.app`;
const idOf = u => /^t\.([a-z0-9]{4,16})\.[a-z0-9]{6}@bokclass\.app$/.exec(u?.email || '')?.[1] || '';
const okId = v => /^[a-z0-9]{4,16}$/.test(v), clean = v => v.trim().toLowerCase();
const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

export function teacherForm(m, start) {
  m.innerHTML = `<form class="card" id="tf" style="max-width:460px"><h1 style="font-size:38px">선생님 들어가기</h1><label for="tid">아이디</label><input id="tid" required maxlength="16" autocomplete="username" autocapitalize="none" spellcheck="false"><label for="tpw">비번</label><input id="tpw" type="password" required maxlength="40" autocomplete="current-password"><div class="row" style="margin-top:18px"><button class="btn pri grow" id="tgo">들어가기</button></div></form>
    <div class="card" style="max-width:460px"><p>아이디를 아직 안 만들었거나 비번을 잊었으면 처음 설정한 구글 계정으로 들어가세요.</p><button class="btn" id="g">구글로 들어가기</button></div>`;
  $('#tf').onsubmit = async e => {
    e.preventDefault(); const id = clean($('#tid').value), b = $('#tgo'), no = () => toast('아이디나 비번이 달라요', true); if (!okId(id)) return no(); b.disabled = true;
    try { const t = (await F.getDoc(at.teacher(id))).data(); if (!t) return no(); await A.signInWithEmailAndPassword(auth, mailOfT(id, t.n), $('#tpw').value); start(); }
    catch (x) { if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(x.code)) no(); else toast(errMsg(x), true); } finally { b.disabled = false; }
  };
  $('#g').onclick = async () => { try { await A.signInWithPopup(auth, new A.GoogleAuthProvider()); start(); } catch (x) { toast(errMsg(x), true); } };
}
// 'ok' 선생님, 'new' 아직 관리자를 정하지 않음, 'no' 선생님 계정이 아님
export async function whoAmI() {
  const id = idOf(auth.currentUser);
  if (id) return (await F.getDoc(at.teacher(id))).data()?.uid === auth.currentUser.uid ? 'ok' : 'no';
  const a = await F.getDoc(at.admin()); return !a.exists() ? 'new' : a.data().uid === auth.currentUser.uid ? 'ok' : 'no';
}
/* ---------- 설정: 아이디와 비번 만들기, 바꾸기 ---------- */
export const accountCard = id => `<form class="card" id="ac"><h2>선생님 아이디와 비번</h2><p style="margin:8px 0">${id ? `지금 아이디는 <b>${esc(id)}</b>예요. 비번이나 아이디를 바꾸려면 새로 적고 저장해 주세요.` : '만들어 두면 다음부터 구글 없이 들어올 수 있어요. 두 앱에서 같이 써요.'}</p>
  <label for="nid">아이디 (영어 소문자와 숫자 4~16자)</label><input id="nid" required maxlength="16" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(id)}"><label for="npw">비번 (8자 이상)</label><input id="npw" type="password" required minlength="8" maxlength="40" autocomplete="new-password"><label for="npw2">비번 한 번 더</label><input id="npw2" type="password" required maxlength="40" autocomplete="new-password"><div class="row" style="margin-top:14px"><button class="btn pri" id="acs">${id ? '바꾸기' : '만들기'}</button></div></form>`;
export const ownerId = async () => (await F.getDoc(at.owner())).data()?.id || '';
export function bindAccount(old, done) {
  $('#ac').onsubmit = async e => {
    e.preventDefault(); const id = clean($('#nid').value), pw = $('#npw').value, b = $('#acs');
    if (!okId(id)) return toast('아이디는 영어 소문자와 숫자 4~16자로 정해 주세요', true);
    if (pw.length < 8) return toast('비번은 8자 이상이어야 해요', true);
    if (pw !== $('#npw2').value) return toast('비번 두 개가 서로 달라요', true);
    b.disabled = true; const app = initializeApp(firebaseConfig, 'acc' + Date.now()), au = A.initializeAuth(app, { persistence: A.inMemoryPersistence });
    try {                                                 // 새 계정을 만든 뒤 연결만 바꿈. 예전 비번은 그 순간부터 쓸 수 없음
      const n = rand(6); await A.createUserWithEmailAndPassword(au, mailOfT(id, n), pw);
      try { const bt = F.writeBatch(at.db()); bt.set(at.teacher(id), { uid: au.currentUser.uid, n }); bt.set(at.owner(), { id }); if (old && old !== id) bt.delete(at.teacher(old)); await bt.commit(); }
      catch (x) { await au.currentUser.delete().catch(() => {}); throw x; }
      if (idOf(auth.currentUser)) { await A.signInWithEmailAndPassword(auth, mailOfT(id, n), pw); }
      toast('저장했어요. 다음부터 이 아이디와 비번으로 들어와요.'); done(id);
    } catch (x) { toast(errMsg(x), true); b.disabled = false; }
  };
}
