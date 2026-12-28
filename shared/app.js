// 모든 화면이 함께 쓰는 기능: 연결, 로그인, 저장, 글자 세기, 소개장 모양
import { firebaseConfig } from '../config.js';
import { initializeApp } from '../lib/firebase-app.js';
import * as A from '../lib/firebase-auth.js';
import * as F from '../lib/firebase-firestore.js';
export { A, F, firebaseConfig, initializeApp };

export const VERSION = 1;
export const ready = !!firebaseConfig.apiKey;
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let app, auth, db;
if (ready) {
  // 관리자 화면은 로그인을 따로 기억해서, 한 컴퓨터에서 학생 화면과 섞이지 않아요
  app = initializeApp(firebaseConfig, location.pathname.includes('/admin/') ? 'admin' : '[DEFAULT]');
  auth = A.getAuth(app);
  db = F.initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
}
export { auth, db };

/* ---------- 저장 위치 ---------- */
export const at = {
  now: () => F.doc(db, 'settings/now'),
  admin: () => F.doc(db, 'settings/admin'),
  year: y => F.doc(db, `years/${y}`),
  roster: y => F.collection(db, `years/${y}/roster`),
  person: (y, k) => F.doc(db, `years/${y}/roster/${k}`),
  answers: y => F.collection(db, `years/${y}/answers`),
  answer: (y, k, q) => F.doc(db, `years/${y}/answers/${k}_${q}`),
  shared: y => F.doc(db, `years/${y}/shared/all`),
  picks: y => F.doc(db, `years/${y}/private/picks`),
  intro: y => F.doc(db, `intros/${y}`),
  // 맞춤법
  spells: y => F.collection(db, `years/${y}/spelling`),
  spell: (y, k) => F.doc(db, `years/${y}/spelling/${k}`),
  rooms: y => F.collection(db, `years/${y}/rooms`),
  room: (y, c) => F.doc(db, `years/${y}/rooms/${c}`),
  roomAnss: (y, c) => F.collection(db, `years/${y}/rooms/${c}/ans`),
  roomAns: (y, c, k) => F.doc(db, `years/${y}/rooms/${c}/ans/${k}`),
  rank: y => F.doc(db, `years/${y}/private/rank`),
  games: y => F.collection(db, `years/${y}/games`),
  game: (y, i) => F.doc(db, `years/${y}/games/${i}`)
};

/* ---------- 이름과 비번 ---------- */
export const cleanName = n => String(n || '').normalize('NFC').replace(/\s+/g, '');
export async function keyOf(name) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bokclass:' + cleanName(name)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
export const mailOf = (key, y, gen) => `${key}-${y}-${gen}@bokclass.app`;
export const passOf = pin => `${pin}-bokclass`;
export function me() {                       // 지금 로그인한 학생
  const m = /^([0-9a-f]{20})-(\d{4})-(\d+)@bokclass\.app$/.exec(auth?.currentUser?.email || '');
  return m && { key: m[1], year: m[2], gen: +m[3] };
}
export const whenAuth = () => new Promise(r => { const off = A.onAuthStateChanged(auth, u => { off(); r(u); }); });

/* ---------- 기기에 임시 저장 ---------- */
export const local = {
  get(k) { try { return localStorage.getItem('bokclass:' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('bokclass:' + k, v); } catch { /* 저장 공간을 못 쓰는 기기 */ } },
  del(k) { try { localStorage.removeItem('bokclass:' + k); } catch { /* 위와 같음 */ } }
};

/* ---------- 안내 ---------- */
export function toast(msg, bad) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.className = 'on' + (bad ? ' bad' : '');
  clearTimeout(t._t); t._t = setTimeout(() => t.className = '', 3800);
}
export function ask(msg, { ok = '네', no = '아니요', danger = false, type = '' } = {}) {
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><p>${esc(msg).replace(/\n/g, '<br>')}</p>${type ? `<input id="ask-type" autocomplete="off" placeholder="${esc(type)}" aria-label="확인 글자">` : ''}
      <div class="row end"><button value="no" class="btn">${esc(no)}</button><button value="ok" class="btn ${danger ? 'red' : 'pri'}">${esc(ok)}</button></div></form>`;
    document.body.append(d); d.showModal();
    d.addEventListener('close', () => {
      const typed = !type || $('input', d).value.trim() === type;
      const yes = d.returnValue === 'ok' && typed;
      if (d.returnValue === 'ok' && !typed) toast('글자가 달라서 멈췄어요', true);
      d.remove(); res(yes);
    });
  });
}
export function errMsg(e) {
  return ({
    'auth/too-many-requests': '여러 번 틀려서 잠시 막혔어요. 조금 뒤에 다시 해 주세요.',
    'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
    'auth/operation-not-allowed': 'Firebase에서 로그인 방법을 아직 켜지 않았어요. 설치 안내 3단계를 확인해 주세요.',
    'auth/unauthorized-domain': 'Firebase 승인된 도메인에 이 주소가 없어요. 설치 안내 7단계를 확인해 주세요.',
    'auth/popup-closed-by-user': '로그인 창이 닫혔어요.',
    'auth/popup-blocked': '로그인 창이 막혔어요. 주소창 오른쪽에서 팝업을 허용해 주세요.',
    'permission-denied': '할 수 없는 일이에요. 선생님께 말씀해 주세요.',
    'unavailable': '인터넷 연결을 확인해 주세요.'
  })[e?.code] || `문제가 생겼어요 (${e?.code || e?.message || '알 수 없음'})`;
}

/* ---------- 새 버전 알림: 저절로 새로고침하지 않음 ---------- */
export async function checkVersion() {
  try {
    const r = await fetch(new URL('../version.json', import.meta.url), { cache: 'no-store' });
    if ((await r.json()).v > VERSION && !$('#newver')) {
      const b = document.createElement('div'); b.id = 'newver';
      b.innerHTML = '<span>새 버전이 있어요. 하던 문제를 마친 뒤 눌러 주세요.</span><button class="btn">새로 열기</button>';
      $('button', b).onclick = () => location.reload();
      document.body.prepend(b);
    }
  } catch { /* 인터넷이 없으면 다음에 확인 */ }
}
checkVersion(); setInterval(checkVersion, 15 * 60e3);

/* ---------- 학년도: 3월부터 다음 해 2월 ---------- */
export const schoolYear = (d = new Date()) => String(d.getMonth() >= 2 ? d.getFullYear() : d.getFullYear() - 1);

