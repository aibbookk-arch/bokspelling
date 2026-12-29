// 선생님 화면: 명단(학생이 스스로 등록)과 설정(백업, 지우기). 방 만들기와 설치 점검은 선생님 소개 앱의 전체 관리자 화면에 있음
import { $, esc, F, db, at, toast, ask, askText, errMsg, onClass } from '../shared/app.js?v=8';
const run = fn => async (...a) => { try { await fn(...a); } catch (x) { console.error(x); toast(errMsg(x), true); } };
const INTRO = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'];

/* ---------- 명단 ---------- */
export function roster(m, S, { refresh, home }) {
  const again = async () => { await refresh(); if ($('#rosterview')) show(); };
  function show() {
    m.innerHTML = `<div id="rosterview"><div class="row" style="margin-bottom:14px"><h1 class="grow">명단 ${S.roster.length}명</h1>${S.view.html}<button class="btn sm" id="rf">새로 보기</button><button class="btn sm" id="bk">돌아가기</button></div>
      <p>학생이 방 코드나 QR로 들어오면 여기에 저절로 등록돼요. '우리 선생님을 소개합니다' 앱과 같이 써요.</p>
      ${S.roster.map(p => `<div class="ros"><b>${S.view.cur ? '' : `${p.g}-${p.c} `}${p.n}번 ${esc(p.name)}</b><span class="mut">${S.slots[p.key]?.joined ? '' : '새 비번 기다리는 중'}</span><div class="row"><button class="btn sm" data-name="${p.key}">이름 고치기</button><button class="btn sm" data-reset="${p.key}" ${S.slots[p.key]?.joined ? '' : 'disabled'}>비번 초기화</button><button class="btn sm" data-del="${p.key}">빼기</button></div></div>`).join('') || '<p class="warn">아직 등록한 학생이 없어요. 학생 입장에서 방 코드나 QR을 보여 주세요.</p>'}</div>`;
    $('#bk').onclick = home; $('#rf').onclick = run(again); onClass(m, run(again));
    const each = (k, fn) => m.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = run(() => fn(S.all.find(p => p.key === b.dataset[k]))));
    each('name', async p => {
      const v = await askText(`${p.g}학년 ${p.c}반 ${p.n}번 학생의 이름`, p.name); if (v === null || v === p.name) return;
      if (!/^[가-힣a-zA-Z]{2,20}$/.test(v)) return toast('이름을 바르게 적어 주세요', true);
      await F.updateDoc(at.person(S.y, p.key), { name: v }); await again(); toast('고쳤어요. 학생도 이 이름으로 들어와야 해요.');
    });
    each('reset', async p => {
      if (!await ask(`${p.name} 학생의 비번을 초기화할까요?\n기록은 그대로 남고, 다음에 들어올 때 새 비번을 정해요.`, { ok: '초기화' })) return;
      await F.updateDoc(at.slot(S.y, p.key), { gen: F.increment(1), joined: false }); await again(); toast('초기화했어요');
    });
    each('del', async p => {
      if (!await ask(`${p.name} 학생을 명단에서 뺄까요?\n맞춤법 기록과 선생님 소개 앱에 쓴 글도 함께 지워지고 되돌릴 수 없어요.`, { ok: '빼기', danger: true })) return;
      const bt = F.writeBatch(db); bt.delete(at.spell(S.y, p.key)); INTRO.forEach(q => bt.delete(at.answer(S.y, p.key, q))); bt.delete(at.person(S.y, p.key)); bt.update(at.slot(S.y, p.key), { gen: F.increment(1), joined: false });
      await bt.commit(); await again(); toast('뺐어요. 이 번호로 다시 등록할 수 있어요.');
    });
  }
  show();
}

/* ---------- 설정 ---------- */
export function settings(m, S, { refresh, home, sweep }) {
  m.innerHTML = `<div class="row" style="margin-bottom:14px"><h1 class="grow">설정</h1><button class="btn sm" id="bk">돌아가기</button></div>
    <div class="card"><h2>백업</h2><p style="margin:8px 0 14px">학생 이름과 맞춤법 기록이 들어 있어요. 안전한 곳에 보관해 주세요.</p><button class="btn" id="bu">백업 파일 받기</button></div>
    <div class="card"><h2>맞춤법 기록 지우기</h2><p style="margin:8px 0 14px">${esc(S.room.className)}의 혼자 학습 기록, 대결과 랭킹전 결과를 모두 지워요.</p><button class="btn" id="rm">기록 지우기</button></div>`;
  $('#bk').onclick = home;
  $('#bu').onclick = run(async () => {
    await refresh(); const d = { app: 'bokspelling', schema: 1, room: S.y, year: S.room.year, students: S.all.map(p => ({ grade: p.g, class: p.c, number: p.n, name: p.name, spelling: S.spell[p.key] || null })), games: S.games }, a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' })); a.download = `맞춤법_${S.room.year}학년도_백업.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('백업 파일을 받았어요');
  });
  $('#rm').onclick = run(async () => {
    const w = `${S.room.year} 지우기`; if (!await ask(`${S.room.year}학년도 ${S.room.className}의 맞춤법 기록을 모두 지워요. 명단과 선생님 소개 앱의 글은 남아요.\n되돌릴 수 없으니 백업을 먼저 받아 주세요.\n지우려면 아래에 "${w}"라고 적어 주세요.`, { ok: '모두 지우기', danger: true, type: w })) return;
    await sweep(); const refs = [at.rank(S.y)]; for (const c of [at.spells(S.y), at.games(S.y)]) (await F.getDocs(c)).forEach(d => refs.push(d.ref));
    for (let i = 0; i < refs.length; i += 400) { const bt = F.writeBatch(db); refs.slice(i, i + 400).forEach(r => bt.delete(r)); await bt.commit(); }
    await refresh(); toast('맞춤법 기록을 지웠어요');
  });
}

