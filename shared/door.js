// 학생 입장 안내: 방 코드, QR, 주소. 크게 보기는 전자칠판용
import { $, esc, toast, showCode, joinURL } from './app.js?v=7';
import qrcode from '../lib/qrcode.js?v=7';
export function qrSVG(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR 코드" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
export const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { prompt('길게 눌러 복사해 주세요', text); } };
const plain = code => joinURL(code).replace(/^https?:\/\//, '').replace(/\?.*$/, '');
export const doorHTML = (code, title) => `<div class="card door"><div class="qrbox">${qrSVG(joinURL(code))}</div><div class="dinfo"><h2>${esc(title)} 학생 입장</h2><p class="mut" style="margin:10px 0 0">방 코드</p><b class="dcode">${showCode(code)}</b><ol><li>QR을 찍거나, 첫 화면에서 <b>학생</b>을 누르고 방 코드를 넣어요.</li><li>학년, 반, 번호를 고르고 이름과 비번을 정해요. 다음부터는 번호와 비번만 써요.</li></ol><div class="row"><button class="btn pri" data-door="big">크게 보기</button><button class="btn" data-door="link">학생 링크 복사</button></div></div></div>`;
export function bindDoor(box, code, title) {
  $('[data-door=link]', box).onclick = () => copy(joinURL(code), '학생 링크를 복사했어요');
  $('[data-door=big]', box).onclick = () => {
    const d = document.createElement('dialog'); d.className = 'bigdoor';
    d.innerHTML = `<div class="bd"><div>${qrSVG(joinURL(code))}</div><div><h1>${esc(title)}</h1><p>QR을 찍거나 아래 주소에서<br><b>학생</b>을 누르고 방 코드를 넣어요</p><p class="addr">${esc(plain(code))}</p><b class="dcode">${showCode(code)}</b><form method="dialog"><button class="btn">닫기</button></form></div></div>`;
    document.body.append(d); d.addEventListener('close', () => d.remove()); d.showModal();
  };
}
