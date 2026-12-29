// 랭킹전: 학생 크롬북 화면. 접속 번호로 들어와 선생님이 시작하기를 기다려요
import { $, esc, F, at, local, toast, errMsg } from './shared/app.js?v=5';
import { W, askQ, fbHTML, grade } from './core.js?v=5';
export function joinRank(box, { who, cards, useCard, study, learn, exit }) {
  let offs = [], tick, room = null, mine = null, code = '', M = null, shown = '', H = 0, t0 = 0;
  const LS = 'rank:' + who.key, keep = () => local.set(LS, JSON.stringify(M));
  const stop = () => { offs.forEach(f => f()); offs = []; clearInterval(tick); };
  const wrap = h => { box.className = 'narrow'; box.innerHTML = `<div class="qhead"><button class="btn sm" id="rx">나가기</button><b class="grow" style="text-align:right">${code ? `접속 번호 ${code}` : ''}</b></div>${h}`; $('#rx').onclick = () => { stop(); box.className = ''; exit(); }; };
  function form(msg) {
    stop(); code = ''; shown = ''; local.del(LS);
    wrap(`<h1>랭킹전</h1><p style="margin:12px 0 0">칠판에 있는 접속 번호를 적어요.</p><form id="cf" style="max-width:420px"><label for="cd">접속 번호 4자리</label><input id="cd" inputmode="numeric" maxlength="4" autocomplete="off" style="font:400 56px/1.2 'Do Hyeon',sans-serif;text-align:center;letter-spacing:.2em"><button class="btn pri" style="width:100%;margin-top:14px;min-height:60px" id="cg">들어가기</button></form><p id="cm" role="status" style="margin-top:14px">${esc(msg || '')}</p>`);
    $('#cd').focus(); $('#cf').onsubmit = async e => { e.preventDefault(); const c = $('#cd').value.trim(); if (!/^\d{4}$/.test(c)) return toast('숫자 4자리를 적어 주세요', true); $('#cg').disabled = true; await enter(c); if ($('#cg')) $('#cg').disabled = false; };
  }
  async function enter(c) {
    try {
      const r = await F.getDoc(at.room(who.year, c));
      if (!r.exists()) return form('그런 접속 번호가 없어요. 칠판을 다시 확인해 주세요.');
      const ref = at.roomAns(who.year, c, who.key), a = await F.getDoc(ref);
      if (!a.exists()) { if (['final', 'end'].includes(r.data().state)) return form('이미 끝난 랭킹전이에요.'); await F.setDoc(ref, { a: {} }); }
      stop(); code = c; M = JSON.parse(local.get(LS) || 'null'); if (M?.code !== c) M = { code: c, id: r.data().id, h: 0, log: {}, cards: cards() }; keep();
      H = Math.min(2, Math.max(1, M.cards));
      const bad = x => { console.error(x); toast(errMsg(x), true); };
      offs.push(F.onSnapshot(at.room(who.year, c), d => { if (!d.exists()) return form('랭킹전이 끝났어요.'); room = d.data(); draw(); }, bad),
        F.onSnapshot(ref, d => { mine = d.data() || null; draw(); }, bad));
    } catch (x) { console.error(x); toast(errMsg(x), true); if (!code && !$('#cd')) form('들어가지 못했어요. 다시 해 주세요.'); }
  }
  // 상태가 바뀔 때만 다시 그림. 문제를 푸는 중에는 건드리지 않음
  function draw() {
    if (!room || !mine) return;
    const i = room.i, had = mine.a?.['q' + i], st = room.state === 'q' ? (had ? 'sent' + i : 'q' + i) : room.state === 'show' ? 'show' + i : room.state === 'end' ? (mine.res ? 'end' : 'final') : room.state;
    if (st === shown) return; shown = st; clearInterval(tick);
    if (st === 'wait') return wrap(`<h1>들어왔어요!</h1><p style="font-size:20px;margin:14px 0">선생님이 시작을 누르면 문제가 나와요. 이 화면을 그대로 두고 기다려요.</p><p>힌트는 ${H - M.h}번 쓸 수 있어요.</p>`);
    if (st === 'final') return wrap('<h1>모두 끝났어요!</h1><p style="font-size:20px;margin:14px 0">칠판을 봐요. 곧 순위가 나와요.</p>');
    if (st === 'end') return result();
    if (st.startsWith('q')) return question(i);
    if (st.startsWith('sent')) return wrap(`<h1>답을 냈어요</h1><p style="font-size:20px;margin:14px 0">친구들이 다 풀 때까지 기다려요.</p>`);
    const ok = had && grade(room.q, had.c); if (had && !(i in M.log)) { M.log[i] = [room.q.w, ok]; keep(); }
    wrap(`<b>${i + 1}/${room.n}</b>${fbHTML(room.q, ok, had ? '' : '시간이 끝났어요')}`);
  }
  function question(i) {
    const d = room.q, sec = room.sec; t0 = performance.now();
    wrap(`<div class="qhead"><b>${i + 1}/${room.n}</b><div class="meter"><i id="tb" style="width:100%"></i></div><b id="ts">${sec}초</b></div><div id="qb"></div>`);
    const send = async a => {
      clearInterval(tick); const ms = Math.round(performance.now() - t0);
      try { await F.updateDoc(at.roomAns(who.year, code, who.key), { ['a.q' + i]: { c: a, ms } }); }
      catch (x) { if (x.code !== 'permission-denied') toast(errMsg(x), true); }
    };
    askQ($('#qb'), d, send, { hint: H - M.h > 0 ? { label: `힌트 쓰기 (${H - M.h}번 남음)`, use: () => { M.h++; keep(); useCard(); } } : null });
    tick = setInterval(() => { const left = sec - (performance.now() - t0) / 1000; if (!$('#tb')) return clearInterval(tick); $('#tb').style.width = Math.max(0, left / sec * 100) + '%'; $('#ts').textContent = Math.max(0, Math.ceil(left)) + '초'; if (left <= 0) { clearInterval(tick); $('#qb').querySelectorAll('button').forEach(b => b.disabled = true); } }, 200);
  }
  function result() {
    const r = mine.res, L = Object.values(M.log), wrong = [...new Set(L.filter(x => !x[1]).map(x => x[0]))];
    if (!M.done) { M.done = true; keep(); if (L.length) learn(L.map(([w, ok]) => ({ w, ok }))); }
    wrap(`<p class="score">${r.rank}등</p><h1>${r.n}문제 가운데 ${r.ok}개를 맞혔어요</h1>${r.grow ? '<p class="warn" style="margin:14px 0"><b>성장상!</b> 지난번보다 우리 반에서 가장 많이 올랐어요.</p>' : ''}
      ${wrong.length ? `<h2 style="margin:26px 0 10px">다시 볼 말</h2><p>누르면 바로 공부할 수 있어요. 나의 빌런에도 넣어 두었어요.</p><div class="row">${wrong.map(w => `<button class="btn" data-w="${w}">${esc(W[w].t)}</button>`).join('')}</div>` : '<p style="margin:14px 0;font-size:20px">틀린 말이 하나도 없어요!</p>'}`);
    box.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { stop(); box.className = ''; local.del(LS); study(+b.dataset.w); });
    $('#rx').onclick = () => { stop(); local.del(LS); box.className = ''; exit(); };
  }
  const old = JSON.parse(local.get(LS) || 'null');
  if (old?.code && !old.done) { wrap('<p>다시 들어가는 중이에요…</p>'); enter(old.code); } else form();
  return () => { stop(); box.className = ''; };
}
