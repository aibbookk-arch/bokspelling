// 엑셀(.xlsx) 읽기: 외부 프로그램 없이 글자와 숫자만 꺼냄. 돌려주는 값은 시트별 [줄][칸]
export async function readXlsx(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), bad = m => Object.assign(new Error(m), { say: m });
  if (buf[0] === 0xd0 && buf[1] === 0xcf) throw bad('예전 엑셀 파일(.xls)이거나 암호가 걸린 파일이에요. 암호를 풀고 .xlsx로 저장해서 올려 주세요.');
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw bad('엑셀 파일(.xlsx)이 아니에요. 기준 엑셀을 받아서 써 주세요.');
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw bad('파일이 깨졌어요. 다시 저장해서 올려 주세요.');
  const parts = {}, td = new TextDecoder();
  for (let i = 0, p = dv.getUint32(e + 16, true); i < dv.getUint16(e + 10, true); i++) {
    const n = dv.getUint16(p + 28, true);
    parts[td.decode(buf.subarray(p + 46, p + 46 + n)).replace(/\\/g, '/')] = { how: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), at: dv.getUint32(p + 42, true) };
    p += 46 + n + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  const xml = async name => {
    const f = parts[name]; if (!f) return null;
    const s = f.at + 30 + dv.getUint16(f.at + 26, true) + dv.getUint16(f.at + 28, true), raw = buf.subarray(s, s + f.size);
    const t = f.how === 0 ? td.decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    return new DOMParser().parseFromString(t, 'application/xml');
  };
  const all = (x, t) => [...x.getElementsByTagNameNS('*', t)];
  const text = x => all(x, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');   // 윗주는 뺌
  const sst = await xml('xl/sharedStrings.xml'), words = sst ? all(sst, 'si').map(text) : [];
  const names = Object.keys(parts).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return Promise.all(names.map(async n => {
    const rows = [];
    all(await xml(n), 'row').forEach((r, i) => {
      const y = +(r.getAttribute('r') || i + 1) - 1, row = rows[y] = [];
      all(r, 'c').forEach((c, j) => {
        const ref = /^[A-Z]+/.exec(c.getAttribute('r') || ''), x = ref ? [...ref[0]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : j;
        const v = all(c, 'v')[0]?.textContent ?? '', t = c.getAttribute('t');
        row[x] = (t === 's' ? words[+v] : t === 'inlineStr' ? text(c) : v) || '';
      });
    });
    return rows;
  }));
}

// 기준 엑셀 형식("번호", "이름" 칸)에서 학생을 꺼냄. 한 줄이라도 이상하면 아무도 넣지 않고 어디가 문제인지 알려 줌
export function rosterFrom(sheets, cleanName) {
  const fail = m => { throw Object.assign(new Error(m), { say: m }); };
  for (const rows of sheets) for (let h = 0; h < Math.min(rows.length, 20); h++) {
    const head = Array.from(rows[h] || [], v => cleanName(v)), ci = head.indexOf('이름'), cn = head.indexOf('번호');
    if (ci < 0 || cn < 0) continue;
    const L = [], names = new Map(), nums = new Map();
    for (let r = h + 1; r < rows.length; r++) {
      const name = cleanName(rows[r]?.[ci]), num = cleanName(rows[r]?.[cn]);
      if (!name) continue;
      if (/^\d+$/.test(name)) fail(`${r + 1}번째 줄 이름이 숫자예요. 이름을 적어 주세요.`);
      if (name.length > 20) fail(`${r + 1}번째 줄 이름이 너무 길어요.`);
      if (names.has(name)) fail(`${names.get(name)}번째 줄과 ${r + 1}번째 줄 이름이 같아요 (${name}). 뒤에 번호를 붙여 주세요.`);
      const n = num === '' ? null : Number(num);
      if (n !== null && !(Number.isInteger(n) && n > 0 && n < 1000)) fail(`${r + 1}번째 줄 번호를 확인해 주세요 (${num}).`);
      if (n !== null && nums.has(n)) fail(`${n}번이 두 번 있어요 (${nums.get(n)}번째 줄, ${r + 1}번째 줄).`);
      names.set(name, r + 1); if (n !== null) nums.set(n, r + 1);
      L.push({ name, n });
    }
    if (!L.length) fail('이름 칸이 비어 있어요. 노란 칸에 이름을 적고 저장했는지 확인해 주세요.');
    if (L.length > 100) fail(`이름이 ${L.length}명이나 있어요. 우리 반 명단이 맞는지 확인해 주세요.`);
    return L;
  }
  fail('기준 엑셀과 형식이 달라요. 첫 줄에 "번호"와 "이름"이 있어야 해요.');
}
