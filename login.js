// 첫 화면: 학생은 방 코드나 QR로, 선생님은 방 코드와 암호로 들어감
import { $, ready, local } from './shared/app.js?v=7';
import { loginForm, urlCode } from './shared/login.js?v=7';
import { villain } from './core.js?v=7';
export function gate(top, m, done) {
  top.innerHTML = `<div class="top first"><div><div class="grow"><h1>맞춤법 빌런 잡기</h1><p>헷갈리는 말 80개를 잡아 봐요.</p><div id="login"></div></div>${villain(0)}</div></div>`;
  m.innerHTML = '<div class="row"><p class="grow" style="margin:0">등록하지 않고 해 볼 수도 있어요. 기록은 이 기기에만 남아요.</p><button class="btn" id="try">그냥 해 보기</button></div>';
  $('#try').onclick = () => { local.set('spell:try', '1'); history.replaceState(null, '', './'); done(); };
  const box = $('#login'), draw = () => {
    if (location.hash !== '#student' && !urlCode()) box.innerHTML = '<p style="margin:18px 0 0">누구인가요?</p><div class="who"><a class="stu" href="#student"><b>학생</b>방 코드나 QR로 들어가요</a><a href="./admin/"><b>선생님</b>방을 만들고 관리해요</a></div>';
    else if (ready) loginForm(box, done); else box.innerHTML = '<p class="card">아직 설치 중이에요.</p>';
  };
  addEventListener('hashchange', () => { if (!location.hash && location.search) history.replaceState(null, '', './'); draw(); }); draw();
}
