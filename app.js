// LOLSTARKOP 폰 앱: 잠긴 data.json 을 받아 풀어서 보여 준다.
{
  const $ = id => document.getElementById(id), KEY = 'lolstarkop.key';
  let pack = null, shown = '', busy = false, searching = false;
  const LAST = 'lolstarkop.last';
  const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const b64 = u => btoa(String.fromCharCode(...u));
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const keep = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { } };

  // #태그, 띄어쓰기, 대소문자는 달라도 된다. PC 프로그램(Phone.cs)의 Plain 과 같아야 한다.
  const plain = id => id.normalize('NFC').split('#')[0].replace(/\s/g, '').toLowerCase();
  async function derive(id, p) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(plain(id)), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(p.salt), iterations: p.iter }, base, 512));
  }
  // 확인값이 맞을 때만 푼다. 아이디가 다르면 null.
  async function open(raw, p) {
    const iv = bytes(p.iv), ct = bytes(p.data), all = new Uint8Array(iv.length + ct.length);
    all.set(iv); all.set(ct, iv.length);
    const mk = await crypto.subtle.importKey('raw', raw.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (!await crypto.subtle.verify('HMAC', mk, bytes(p.mac), all)) return null;
    const ek = await crypto.subtle.importKey('raw', raw.slice(0, 32), 'AES-CBC', false, ['decrypt']);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, ek, ct));
  }
  function render(html) {
    const app = $('app'), opened = [...app.querySelectorAll('details[open]')].map(d => d.id), y = scrollY;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    app.replaceChildren(...doc.querySelectorAll('style'), ...doc.body.childNodes);
    hint();
    opened.forEach(i => { const d = i && $(i); if (d) d.open = true; });
    scrollTo(0, y);
    $('lock').classList.add('top'); $('msg').textContent = '';
  }
  function note(t) { $('bar').textContent = t; $('bar').hidden = false; clearTimeout(note.t); note.t = setTimeout(() => $('bar').hidden = true, 2500); }
  // 다른 사람 전적: 어플에서는 바로 보여 주고, 웹에서는 op.gg로 보낸다.
  async function search(id) {
    const m = $('msg'); m.textContent = '';
    if (!LolSearch.ready) {
      m.textContent = '전적 검색은 내 어플에서만 됩니다. 여기서는 ';
      const a = document.createElement('a'); a.href = LolSearch.web(id); a.textContent = 'op.gg에서 보기'; m.append(a); return;
    }
    m.textContent = '전적을 찾는 중…';
    try {
      const page = document.createElement('div'); await LolSearch.run(id, page);
      searching = true; $('app').replaceChildren(...page.childNodes); hint(); $('lock').classList.add('top'); m.textContent = ''; $('pw').value = id; $('back').hidden = !load(); scrollTo(0, 0);
      try { localStorage.setItem(LAST, id); } catch { }
    } catch (e) { m.textContent = e.message === '없는 아이디' ? '이 아이디를 찾지 못했습니다. #태그까지 정확히 넣어 보세요. 예: 닉네임#KR1' : e.message; }
  }
  $('app').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (b) search(b.dataset.id); });
  // 위쪽 챔피언 그림을 누르면 그 판 요약을 띄운다. 내용은 아래 게임 카드에 적힌 노트에서 앞줄만 가져온다.
  let sheetId = '';
  const box = $('sheet'), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  function hint() { const s = $('app').querySelector('.strip'); if (s) s.after(el('p', 'dim', '그림을 누르면 그 판 요약이 나옵니다.')); }
  function paint(card) {
    const h = el('div', 'h'), out = [h]; h.append(...[...card.querySelector('summary').children].map(x => x.cloneNode(true)));
    const win = !!card.querySelector('summary strong.w'), last = [...card.querySelectorAll('.marks b')].at(-1), ahead = last?.classList.contains('up');
    const v = card.dataset.sum || (card.closest('.sr') || !last ? '' : win ? (ahead ? '라인 상대보다 앞서고 이긴 판' : '라인 상대에게는 밀렸지만 이긴 판') : ahead ? '라인 상대보다 앞섰지만 진 판' : '라인 상대에게 밀리고 진 판');
    if (v) out.push(el('p', 'v', v));
    for (const [c, t, n] of [['good', '잘한 것', 3], ['bad', '못한 것', 3], ['fix', '고칠 점', 2]]) {
      const ul = card.querySelector(`.in > h4.${c} + ul`); if (!ul) continue;
      const u = el('ul'); u.append(...[...ul.children].slice(0, n).map(x => el('li', '', x.textContent))); out.push(el('h4', c, t), u);
    }
    if (out.length < 3) out.push(el('p', '', card.querySelector('.in > p:not(.row)')?.textContent || '이 판은 적을 내용이 없습니다.'));
    $('sum').replaceChildren(...out);
  }
  async function peek(id) {
    const card = $(id); if (!card) return;
    sheetId = id; $('sum').replaceChildren(el('p', '', '그 판을 분석하는 중…')); if (!box.open) box.showModal(); box.scrollTop = 0;
    if (card.fill) await card.fill();
    if (sheetId === id && box.open) paint(card);
  }
  $('app').addEventListener('click', e => { const a = e.target.closest('.strip a'); if (a) { e.preventDefault(); peek(a.getAttribute('href').slice(1)); } });
  box.addEventListener('click', e => { if (e.target === box && e.clientY < box.getBoundingClientRect().top) box.close(); });
  $('shut').addEventListener('click', () => box.close());
  $('more').addEventListener('click', () => { box.close(); const c = $(sheetId); if (c) { c.open = true; c.scrollIntoView({ block: 'start' }); } });
  $('back').addEventListener('click', () => { searching = false; shown = ''; $('back').hidden = true; $('pw').value = ''; try { localStorage.removeItem(LAST); } catch { } refresh(); });
  function ask(msg) { $('app').replaceChildren(); $('lock').classList.remove('top'); $('msg').textContent = msg || ''; }

  async function refresh() {
    if (busy) return; busy = true;
    try {
      const r = await fetch('data.json', { cache: 'no-cache' });
      if (!r.ok) throw 0;
      pack = await r.json();
      if (searching || pack.mac === shown) return;
      const k = load();
      if (!k || k.salt !== pack.salt) { ask(k ? '아이디를 다시 한 번 넣으세요.' : ''); return; }
      const html = await open(bytes(k.key), pack);
      if (html === null) { ask('아이디를 다시 넣으세요.'); return; }
      const again = shown !== ''; shown = pack.mac; render(html);
      if (again) note('새 내용으로 바뀌었습니다');
    } catch { if (!shown && !searching) ask('아직 받아올 내용이 없거나 인터넷이 안 됩니다.'); }
    finally { busy = false; }
  }
  $('lock').addEventListener('submit', async e => {
    e.preventDefault();
    const pw = $('pw').value.trim(); if (!plain(pw)) return;
    $('go').disabled = true; $('msg').textContent = ''; $('pw').blur();
    try {
      // 내 노트가 있는 아이디면 노트를, 아니면 전적을 보여 준다.
      if (pack) {
        const raw = await derive(pw, pack), html = await open(raw, pack);
        if (html !== null) { keep({ salt: pack.salt, key: b64(raw) }); searching = false; $('back').hidden = true; try { localStorage.removeItem(LAST); } catch { } $('pw').value = ''; shown = pack.mac; render(html); scrollTo(0, 0); return; }
      }
      await search(pw);
    } finally { $('go').disabled = false; }
  });
  // 화면 자체가 바뀌었으면(index.html의 app.js?v=번호) 다시 연다. 어플은 닫지 않으면 옛 화면을 계속 들고 있기 때문이다.
  // 화면을 고칠 때는 index.html의 번호를 꼭 올린다. 검색하던 사람은 LAST로 다시 열린다.
  const ver = t => (/app\.js\?v=(\d+)/.exec(t) || [])[1];
  async function renew() {
    try {
      const r = await fetch('./', { cache: 'no-cache' }); if (!r.ok) return;
      const now = ver(await r.text()), mine = ver(document.querySelector('script[src^="app.js"]').getAttribute('src'));
      if (!now || now === mine || document.activeElement === $('pw') || box.open) return;
      if (sessionStorage.getItem('lolstarkop.ver') === now) return;   // 같은 번호로는 한 번만: 끝없이 다시 열리지 않게
      sessionStorage.setItem('lolstarkop.ver', now); location.reload();
    } catch { }
  }
  // 앱을 다시 열 때, 그리고 켜 둔 동안 2분마다 새 내용을 확인한다.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); renew(); } });
  setInterval(() => { if (!document.hidden) { refresh(); renew(); } }, 120000);
  renew();   // 처음 열 때도 확인한다
  // 예전에 저장해 둔 화면을 지운다(sw.js 설명 참고).
  if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(a => a.forEach(r => r.unregister())).catch(() => { });
  if ('caches' in window) caches.delete('lolstarkop-1').catch(() => { });
  let last = null; try { last = localStorage.getItem(LAST); } catch { }
  if (last && LolSearch.ready) search(last).then(refresh); else refresh();
}
