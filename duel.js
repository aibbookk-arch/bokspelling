// 대결: 전자칠판에서 두 편이 하는 퀴즈 줄다리기. 문제는 고르기만 나와요
import { $, esc, toast } from './shared/app.js?v=8';
import { W, Q, RANGE, gamePool, markUsed, opts, optText, blankHTML, goodHTML, missHTML, shuffle } from './core.js?v=8';
const WIN = 7, NAMES = ['청팀', '홍팀'];
// t: 선생님이 열었을 때만 있음 { roster, spell(기록), hard, save(결과), card(학생, 장수) }
export function duel(box, { exit, t = null }) {
  let P = { mode: t ? 'one' : 'free', turn: false, range: '1', min: 2, who: ['', ''], team: null }, timers = [], dead = false;
  const stop = () => { timers.forEach(clearInterval); timers = []; };
  const nameOf = k => t?.roster.find(p => p.key === k)?.name || '';
  function setup() {
    stop(); document.body.classList.remove('full'); box.className = '';
    const seg = (id, L, v) => `<div class="row" data-s="${id}">${L.map(([k, n]) => `<button class="btn sm ${String(v) === String(k) ? 'on' : ''}" data-v="${k}">${n}</button>`).join('')}</div>`;
    const sel = i => `<select data-w="${i}" aria-label="${i ? '오른쪽' : '왼쪽'} 학생"><option value="">학생 고르기</option>${t.roster.map(p => `<option value="${p.key}" ${P.who[i] === p.key ? 'selected' : ''}>${p.n}번 ${esc(p.name)}</option>`).join('')}</select>`;
    box.innerHTML = `<div class="row" style="margin-bottom:14px"><h1 class="grow">대결</h1><button class="btn sm" id="dx">돌아가기</button></div><p>맞히면 줄이 우리 편으로 와요. ${WIN}칸을 먼저 당기거나, 시간이 끝났을 때 더 당긴 쪽이 이겨요.</p>
      <div class="card">${t ? `<h3>누가 할까요?</h3>${seg('mode', [['one', '1:1'], ['team', '청홍 릴레이']], P.mode)}${P.mode === 'one' ? `<div class="row" style="margin-top:14px">${sel(0)}<b>대</b>${sel(1)}<button class="btn sm" id="draw">뽑기</button></div>` : `<div class="row" style="margin-top:14px">${seg('split', [['odd', '홀짝 번호'], ['mix', '섞기']], P.split || 'odd')}</div><p class="mut" style="margin:10px 0 0">한 명이 한 문제씩 풀고 맨 뒤로 가요. 다음 차례 이름이 화면에 나와요.</p>`}` : '<p>왼쪽과 오른쪽에 한 명씩, 또는 두 줄로 서서 해요. 기록은 남지 않아요.</p>'}
      <h3 style="margin-top:22px">어디에서 낼까요?</h3>${seg('range', [...RANGE, ...(t?.hard.length >= 5 ? [['x', '우리 반이 많이 틀린 말']] : [])], P.range)}
      <h3 style="margin-top:22px">시간</h3>${seg('min', [[1, '1분'], [2, '2분'], [3, '3분']], P.min)}
      <h3 style="margin-top:22px">누르는 방법</h3>${seg('turn', [['', '둘이 동시에'], ['1', '번갈아 한 문제씩']], P.turn ? '1' : '')}<p class="mut" style="margin:10px 0 0">전자칠판이 두 사람의 손을 한꺼번에 알아보지 못하면 번갈아로 바꿔요.</p></div>
      <button class="btn pri" id="ds" style="font-size:22px;min-height:64px;padding:10px 40px">시작</button>`;
    $('#dx').onclick = exit;
    box.querySelectorAll('[data-s]').forEach(s => s.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { const v = b.dataset.v; P[s.dataset.s] = s.dataset.s === 'min' ? +v : s.dataset.s === 'turn' ? !!v : v; setup(); }));
    box.querySelectorAll('[data-w]').forEach(s => s.onchange = () => { P.who[+s.dataset.w] = s.value; });
    if ($('#draw')) $('#draw').onclick = () => { if (t.roster.length < 2) return toast('등록한 학생이 두 명은 있어야 해요', true); P.who = shuffle(t.roster).slice(0, 2).map(p => p.key); setup(); };
    $('#ds').onclick = () => {
      if (P.mode === 'one' && (!P.who[0] || !P.who[1] || P.who[0] === P.who[1])) return toast('서로 다른 두 학생을 골라 주세요', true);
      if (P.mode === 'team') {
        if (t.roster.length < 2) return toast('등록한 학생이 두 명은 있어야 해요', true);
        const L = P.split === 'mix' ? shuffle(t.roster) : t.roster; P.team = [L.filter((_, i) => i % 2 === 0), L.filter((_, i) => i % 2)].map(x => x.map(p => p.key));
      }
      count();
    };
  }
  function count() {
    document.body.classList.add('full'); let n = 3; const show = () => { box.className = 'arena'; box.innerHTML = `<div class="cd">${n || '시작!'}</div>`; };
    show(); const i = setInterval(() => { n--; if (n < 0) { clearInterval(i); play(); } else show(); }, 800); timers.push(i);
  }
  function hints() {
    if (P.mode === 'one') return P.who.map(k => Math.min(2, Math.max(1, t.spell[k]?.cards || 0)));
    if (P.mode === 'team') return P.team.map(L => 2 + (L.length && L.reduce((a, k) => a + Object.keys(t.spell[k]?.lv || {}).length, 0) / L.length > 3 ? 1 : 0));
    return [1, 1];
  }
  function play() {
    const pool = gamePool(P.range, t?.hard || []), used = [], H = hints(), H0 = [...H], miss = {}, side = [{}, {}], label = i => P.mode === 'one' ? nameOf(P.who[i]) : NAMES[i];
    let pos = 0, left = P.min * 60, over = false, sudden = false, active = 0, idx = 0;
    const draw = () => { const d = { ...pool[idx++ % pool.length], k: 'pick' }; used.push(d); return d; };
    box.className = 'arena';
    box.innerHTML = `<div class="ahead"><b class="n0">${esc(label(0))}</b><span class="clock" id="ck" role="timer"></span><b class="n1">${esc(label(1))}</b><button class="btn sm" id="ab">그만하기</button></div>
      <div class="rope"><i class="mid"></i><div class="line" id="ln"><i class="knot"></i></div></div>
      <div class="halves"><section id="s0"></section><section id="s1"></section></div>`;
    $('#ab').onclick = () => { over = true; setup(); };
    const clock = () => { $('#ck').textContent = sudden ? '마지막 한 문제!' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; };
    const rope = () => { $('#ln').style.transform = `translateX(${pos / WIN * 38}%)`; };
    const nextUp = i => { const L = P.team?.[i]; if (P.mode !== 'team' || !L?.length) return ''; const c = side[i].c || 0; return `<p class="up"><b>${esc(nameOf(L[c % L.length]))}</b><span>다음 ${esc(nameOf(L[(c + 1) % L.length]))}</span></p>`; };
    function ask(i) {
      if (over) return; const d = side[i].d = draw(), o = opts(d), el = $('#s' + i), wait = P.turn && active !== i;
      el.className = wait ? 'wait' : '';
      el.innerHTML = `${nextUp(i)}<p class="qs">${blankHTML(d)}</p><div class="hz">${H[i] > 0 ? `<button class="btn sm hb">힌트 ${H[i]}장</button>` : ''}</div><div class="opts">${o.map((x, j) => `<button class="btn opt" data-o="${j}">${optText(d, x)}</button>`).join('')}</div>`;
      el.querySelectorAll('button').forEach(b => b.disabled = wait);
      const hb = $('.hb', el); if (hb) hb.onpointerdown = e => { e.preventDefault(); if (wait || H[i] <= 0) return; H[i]--; $('.hz', el).innerHTML = `<span class="hinttxt">${esc(W[d.w].hint)}</span>`; };
      // 두 사람이 동시에 눌러도 되도록 click 대신 pointerdown을 씀
      el.querySelectorAll('[data-o]').forEach(b => { b.onpointerdown = e => { e.preventDefault(); pick(i, d, o[+b.dataset.o], b); }; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i, d, o[+b.dataset.o], b); } }; });
    }
    function pick(i, d, a, b) {
      if (over || side[i].d !== d || side[i].lock) return; side[i].lock = true;
      const ok = a === Q(d).good, el = $('#s' + i); side[i].c = (side[i].c || 0) + 1;
      if (ok) { pos += i ? 1 : -1; rope(); } else miss[d.w] = (miss[d.w] || 0) + 1;
      el.classList.add(ok ? 'right' : 'no'); el.querySelectorAll('button').forEach(x => x.disabled = true); b.classList.add('sel');
      $('.qs', el).innerHTML = goodHTML(d); $('.hz', el).innerHTML = ok ? '<b class="big">맞았어요!</b>' : '<b class="big">3초 쉬어요</b>';
      if (Math.abs(pos) >= WIN || (sudden && ok)) return end(pos < 0 || (sudden && ok && i === 0) ? 0 : 1);
      timers.push(setTimeout(() => { side[i].lock = false; if (over) return; if (P.turn) { active = 1 - i; ask(0); ask(1); } else ask(i); }, ok ? 900 : P.turn ? 1800 : 3000));
    }
    function end(win) {
      if (over) return; over = true; stop(); markUsed(used);
      const top3 = Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => +x[0]);
      if (t) t.save({ kind: 'duel', mode: P.mode, range: P.range, names: [label(0), label(1)], win, miss }, P.mode === 'one' ? P.who.map((k, i) => [k, H0[i] - H[i]]) : []);
      timers.push(setTimeout(() => {
        if (dead) return; document.body.classList.remove('full'); box.className = '';
        box.innerHTML = `<h1 style="font-size:clamp(44px,9vw,84px);color:var(--b)">${esc(label(win))} 승리!</h1><p style="font-size:20px;margin:12px 0 20px">두 편 모두 잘했어요. ${top3.length ? '많이 틀린 말을 함께 읽어 봐요.' : ''}</p><div class="row"><button class="btn pri" id="ag">한 판 더</button><button class="btn" id="dx">돌아가기</button></div><div style="margin-top:26px">${missHTML(top3)}</div>`;
        $('#ag').onclick = setup; $('#dx').onclick = exit; scrollTo(0, 0);
      }, 1200));
    }
    clock(); rope(); ask(0); ask(1);
    timers.push(setInterval(() => { if (over || sudden) return; left--; if (left <= 0) { if (pos) return end(pos < 0 ? 0 : 1); sudden = true; } clock(); }, 1000));
  }
  setup();
  return () => { dead = true; stop(); document.body.classList.remove('full'); };
}
