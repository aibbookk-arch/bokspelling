// 첫 화면: 학생은 이름을 골라 비번으로, 선생님은 구글로 들어감
import { $, esc, A, F, auth, at, ready, mailOf, passOf, local, toast, errMsg } from './shared/app.js?v=1';
import { villain } from './core.js?v=1';
export function gate(top, m, done) {
  let now;
  top.innerHTML = `<div class="top first"><div><div class="grow"><h1>맞춤법 빌런 잡기</h1><p>헷갈리는 말 80개를 잡아 봐요.</p><div id="login"></div></div>${villain(0)}</div></div>`;
  m.innerHTML = '<div class="row"><p class="grow" style="margin:0">이름이 명단에 없어도 해 볼 수 있어요. 기록은 이 기기에만 남아요.</p><button class="btn" id="try">그냥 해 보기</button></div>';
  $('#try').onclick = () => { local.set('spell:try', '1'); history.replaceState(null, '', './'); done(); };
  const box = $('#login'), draw = () => location.hash === '#student' ? form() : doors();
  addEventListener('hashchange', draw);
  const doors = () => { box.innerHTML = '<p style="margin:18px 0 0">누구인가요?</p><div class="who"><a class="stu" href="#student"><b>학생</b>내 이름을 골라 들어가요</a><a href="./admin/"><b>선생님</b>구글 계정으로 들어가요</a></div>'; };
  async function form() {
    if (!ready) { box.innerHTML = '<p class="card">아직 설치 중이에요.</p>'; return; }
    box.innerHTML = '<p style="margin-top:18px">명단을 여는 중이에요…</p>';
    try {
      now = (await F.getDoc(at.now())).data();
      const L = now ? (await F.getDocs(at.roster(now.year))).docs.map(d => ({ key: d.id, ...d.data() })).sort((a, b) => a.n - b.n) : [];
      if (location.hash !== '#student') return;
      box.innerHTML = L.length
        ? `<h2 style="margin-top:18px">내 이름을 골라요</h2><div class="names">${L.map(p => `<button class="btn" data-k="${p.key}">${esc(p.name)}</button>`).join('')}</div><p style="margin:16px 0 0"><a href="#">처음으로</a></p>`
        : '<div class="card"><p>아직 명단이 없어요. 선생님께 말씀해 주세요.</p><a href="#">처음으로</a></div>';
      box.querySelectorAll('[data-k]').forEach(b => b.onclick = () => pinForm(b.dataset.k, b));
    } catch (x) { box.innerHTML = '<div class="card"><p>명단을 열지 못했어요.</p><button class="btn" id="re">다시 열기</button></div>'; $('#re').onclick = form; toast(errMsg(x), true); }
  }
  // 비번 칸. 처음 들어오는 학생은 스스로 비번을 만듦
  async function pinForm(key, b) {
    b.disabled = true; let p;
    try { p = (await F.getDoc(at.person(now.year, key))).data(); } catch (x) { toast(errMsg(x), true); }
    b.disabled = false; if (!p) return;
    const pin = (id, label) => `<label for="${id}">${label}</label><input id="${id}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off">`;
    box.innerHTML = `<form class="card" id="f"><h2>${esc(p.name)}</h2>${p.joined ? pin('pin', '비번 숫자 4자리')
      : `<p style="margin:10px 0 0">처음이네요! 나만 아는 비번을 만들어요. 다음에 들어올 때도 쓰니까 꼭 기억해요.</p>${pin('pin', '비번 만들기 (숫자 4자리)')}${pin('pin2', '한 번 더 적기')}`}
      <div class="row" style="margin-top:18px"><button class="btn" type="button" id="other">다른 이름</button><button class="btn pri grow" id="enter">${p.joined ? '들어가기' : '비번 만들고 들어가기'}</button></div></form>`;
    $('#other').onclick = form; $('#f').onsubmit = e => { e.preventDefault(); enter(key, p); }; $('#pin').focus();
  }
  async function enter(key, p) {
    const pin = $('#pin').value, b = $('#enter');
    if (!/^\d{4}$/.test(pin)) return toast('비번은 숫자 4자리예요', true);
    if (!p.joined && $('#pin2').value !== pin) return toast('비번 두 개가 서로 달라요', true);
    b.disabled = true;
    try {
      const mail = mailOf(key, now.year, p.gen);
      if (p.joined) await A.signInWithEmailAndPassword(auth, mail, passOf(pin));
      else {
        try { await A.createUserWithEmailAndPassword(auth, mail, passOf(pin)); }
        catch (x) { if (x.code === 'auth/email-already-in-use') await A.signInWithEmailAndPassword(auth, mail, passOf(pin)); else throw x; }
        await F.updateDoc(at.person(now.year, key), { joined: true });
      }
      local.set('name', p.name); history.replaceState(null, '', './'); done();
    } catch (x) {
      toast(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(x.code) ? '비번이 달라요. 잊었으면 선생님께 말씀해 주세요.' : errMsg(x), true);
    } finally { b.disabled = false; }
  }
  draw();
}
