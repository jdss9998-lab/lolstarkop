// LOLSTARKOP 전적 검색: 어플(LolNative)이 op.gg 공개 창구에서 받아 온 전적을 그린다.
var LolSearch = (() => {
  const DD = 'https://ddragon.leagueoflegends.com', native = window.LolNative, waits = new Map();
  let seq = 0, art = null;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const num = v => Number(v) || 0, comma = v => Math.round(num(v)).toLocaleString('ko-KR'), signed = v => (v > 0 ? '+' : '') + comma(v);
  const QUEUE = { SOLORANKED: '솔로랭크', FLEXRANKED: '자유랭크', NORMAL: '일반', ARAM: '칼바람', ARENA: '아레나', URF: '우르프', BOT: '봇전', SWIFTPLAY: '신속 대전', QUICKPLAY: '빠른 대전' };
  const TIER = { IRON: '아이언', BRONZE: '브론즈', SILVER: '실버', GOLD: '골드', PLATINUM: '플래티넘', EMERALD: '에메랄드', DIAMOND: '다이아몬드', MASTER: '마스터', GRANDMASTER: '그랜드마스터', CHALLENGER: '챌린저' };
  const LANE = { TOP: '탑', JUNGLE: '정글', MID: '미드', ADC: '원딜', SUPPORT: '서폿' };

  // 응답은 "class 이름: 칸,칸" 줄들과 이름(값,값) 모양이다. 객체로 바꾼다.
  function parse(text) {
    const cls = {}, at = text.search(/\n\s*\n/), head = at < 0 ? '' : text.slice(0, at), s = at < 0 ? text : text.slice(at);
    for (const m of head.matchAll(/^class (\w+): (.*)$/gm)) cls[m[1]] = m[2].split(',').map(x => x.trim());
    let i = 0;
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    const list = end => { const out = []; ws(); if (s[i] === end) { i++; return out; } for (; ;) { out.push(val()); ws(); const c = s[i++]; if (c === end) return out; if (c !== ',') throw Error('형식'); } };
    function val() {
      ws();
      if (s[i] === '[') { i++; return list(']'); }
      if (s[i] === '"') { const a = i++; while (i < s.length && s[i] !== '"') i += s[i] === '\\' ? 2 : 1; i++; const q = s.slice(a, i); try { return JSON.parse(q); } catch { return q.slice(1, -1); } }
      const m = /^[-\w.+]+/.exec(s.slice(i, i + 80)); if (!m) throw Error('형식'); i += m[0].length;
      if (s[i] === '(') { i++; const v = list(')'), f = cls[m[0]] || [], o = {}; v.forEach((x, k) => o[f[k] || k] = x); return o; }
      return { null: null, None: null, true: true, True: true, false: false, False: false }[m[0]] ?? (isNaN(m[0]) ? (/^(null|None)$/.test(m[0]) ? null : m[0]) : Number(m[0]));
    }
    return val();
  }
  window.lolReply = (id, status, body) => { const w = waits.get(id); if (w) { waits.delete(id); w(status, body); } };
  function call(tool, args) {
    return new Promise((ok, no) => {
      const id = 'q' + (++seq), t = setTimeout(() => { waits.delete(id); no(Error('시간이 너무 오래 걸립니다. 다시 해 보세요.')); }, 30000);
      waits.set(id, (status, body) => {
        clearTimeout(t);
        try {
          if (status !== 200) throw Error(status ? '전적 서버가 바쁩니다. 잠시 뒤 다시 해 보세요.' : '인터넷 연결을 확인하세요.');
          const j = JSON.parse(body), txt = j.result?.content?.[0]?.text ?? '';
          if (j.error || j.result?.isError) throw Error(/not found/i.test(j.error?.message ?? txt) ? '없는 아이디' : '전적을 받지 못했습니다. 잠시 뒤 다시 해 보세요.');
          ok(parse(txt).data);
        } catch (e) { no(e instanceof SyntaxError || e.message === '형식' ? Error('전적 형식이 바뀌어 읽지 못했습니다.') : e); }
      });
      native.call(id, tool, JSON.stringify({ region: 'KR', lang: 'ko_KR', client_app: 'LOLSTARKOP/1.0', ...args }));
    });
  }
  // 챔피언·아이템 그림 주소 (라이엇 공식)
  async function pictures() {
    if (art) return art;
    try {
      const v = (await (await fetch(DD + '/api/versions.json')).json())[0], c = (await (await fetch(`${DD}/cdn/${v}/data/ko_KR/champion.json`)).json()).data, by = {}, ap = {};
      for (const k in c) { by[c[k].key] = c[k].image.full; const f = c[k].info ?? {}; if (num(f.magic) + num(f.attack)) ap[c[k].key] = num(f.magic) > num(f.attack); }
      art = { v, by, ap };
    } catch { return { v: '', by: {} }; }
    return art;
  }
  const champ = (a, id, name) => a.by[id] ? `<img class="ch" loading="lazy" alt="${esc(name)}" src="${DD}/cdn/${a.v}/img/champion/${esc(a.by[id])}">` : `<span class="ch"></span>`;
  const item = (a, id) => a.v && num(id) > 0 ? `<img class="it" loading="lazy" alt="" src="${DD}/cdn/${a.v}/img/item/${num(id)}.png">` : '';
  const cs = s => num(s.minion_kill) + num(s.neutral_minion_kill);
  const split = id => { const t = id.normalize('NFC').trim(), i = t.lastIndexOf('#'), k = /^(.+?)\s*[-_]?kr1$/i.exec(t); return i < 0 ? [k ? k[1].trim() : t, 'KR1'] : [t.slice(0, i).trim(), t.slice(i + 1).trim() || 'KR1']; };
  const web = id => { const [n, t] = split(id); return 'https://op.gg/ko/lol/summoners/kr/' + encodeURIComponent(n) + '-' + encodeURIComponent(t); };

  // 룬·아이템 이름과 방어 아이템 여부. 못 받으면 그 줄만 빠진다.
  let extra = null;
  async function dictionary(a) {
    if (extra || !a.v) return extra ?? { rune: {}, item: {} };
    const get = f => fetch(`${DD}/cdn/${a.v}/data/ko_KR/${f}.json`).then(r => r.json());
    try {
      const [ru, it] = await Promise.all([get('runesReforged'), get('item')]), rune = {}, item = {};
      for (const t of ru) for (const s of t.slots) for (const r of s.runes) rune[r.id] = r.name;
      for (const k in it.data) { const s = it.data[k].stats ?? {}; item[k] = { mr: num(s.FlatSpellBlockMod) > 0, ar: num(s.FlatArmorMod) > 0 }; }
      extra = { rune, item };
    } catch { return { rune: {}, item: {} }; }
    return extra;
  }
  // 상대별로 지킬 것 (배포용 상대법과 같은 내용)
  const KEEP = {
    126: ['미니언 뒤에 서서 Q 가리기', '망치로 붙었을 때만 싸우기', '레벨 2 뒤지면 포탑 아래 파밍'], 517: ['E 빠졌을 때만 들어가기', '체력이 낮으면 먼저 귀환', '돈이 많이 모이면 들고 있지 말고 귀환'],
    86: ['Q 빠졌을 때만 때리기', 'E 돌 때 붙어 있지 않기', '앞서면 쫓지 말고 포탑 방패'], 887: ['앞서면 싸움 말고 포탑 치기', 'W 쿨일 때만 견제', '헤르메스 + 마법 저항 파편'],
    83: ['무덤 많은 곳에서 싸우지 않기', '솔킬 뒤 바로 귀환', '요릭이 가는 라인 따라가기'], 420: ['촉수 없는 쪽에서만 견제', '영혼 뽑히면 그냥 빠지기', 'R 켜지면 맞서지 않기'],
    106: ['짧게 치고 빠지기', '회복 감소 아이템 일찍', 'R 켜지면 끝날 때까지 빼기'], 799: ['돌진이 끝난 뒤에 때리기', '솔킬 뒤엔 포탑 방패 → 귀환', '앞설 때 혼자 깊이 가지 않기'],
  };
  const clock = s => Math.floor(num(s) / 60) + ':' + String(Math.floor(num(s) % 60)).padStart(2, '0');
  const day = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const teamKills = (g, p) => num((g.teams ?? []).find(t => t.key === p.team_key)?.game_stat?.champion_kill);
  const flow = s => (s.op_score_timeline ?? []).filter(x => x && typeof x.score === 'number');
  const at = (tl, m) => tl.find(x => num(x.second) === m * 60)?.score;

  // PC 프로그램(Core.cs의 Analyzer.Draft)과 같은 항목으로 쓴다. op.gg가 안 주는 것(분 단위 골드·CS, 데스 시각)은 끝난 뒤 성적과 경기 점수로 대신한다.
  function notes(g, op, all, a, dic) {
    const p = g.participants[0], s = p.stats, o = op?.stats, on = op?.champion_name ?? '', min = num(g.game_length_second) / 60, tl = flow(s);
    const rift = g.game_map === 'SUMMONERS_RIFT', farm = rift && /^(TOP|MID|ADC)$/.test(p.position), sup = p.position === 'SUPPORT';
    const mates = all.filter(x => x.team_key === p.team_key), foes = all.filter(x => x.team_key !== p.team_key), dmg = x => num(x.stats?.total_damage_dealt_to_champions);
    const sumD = l => l.reduce((x, y) => x + dmg(y), 0), kills = teamKills(g, p), kp = kills ? 100 * (num(s.kill) + num(s.assist)) / kills : null, share = sumD(mates) ? 100 * dmg(p) / sumD(mates) : null;
    const dc = o && !sup ? cs(s) - cs(o) : 0, dg = o ? num(s.gold_earned) - num(o.gold_earned) : 0, d30 = min ? num(s.death) * 30 / min : 0, cpm = min ? cs(s) / min : 0, end = tl.at(-1)?.score, s15 = at(tl, 15);
    let drop = 0, from = 0; for (let m = 1; m + 5 <= min; m++) { const x = at(tl, m), y = at(tl, m + 5); if (x != null && y != null && x - y > drop) { drop = x - y; from = m; } }
    const good = [], bad = [], fix = [], early = [], mu = [], bd = [];

    if (dc >= 10) good.push(`CS를 ${on}보다 ${dc}개 더 먹었습니다.`);
    if (dg >= 1000) good.push(`라인 상대보다 ${comma(dg)}골드 더 벌었습니다.`);
    if (o && !sup && dmg(p) >= dmg(op) * 1.2 && dmg(p) - dmg(op) >= 3000) good.push(`챔피언 피해량이 ${on}보다 ${comma(dmg(p) - dmg(op))} 많습니다.`);
    if (num(s.death) === 0) good.push('한 번도 죽지 않았습니다.'); else if (d30 <= 3) good.push(`${num(s.death)}번만 죽었습니다.`);
    if (kp >= 50) good.push(`팀 킬의 ${Math.round(kp)}%에 관여했습니다.`);
    if (share >= 27) good.push(`팀 피해량의 ${Math.round(share)}%를 넣었습니다.`);
    if (num(s.op_score_rank) >= 1 && num(s.op_score_rank) <= 3) good.push(`경기 점수가 10명 중 ${num(s.op_score_rank)}등입니다.`);
    if (s15 != null && s15 < 4.7 && end >= 5.3) good.push(`15분에는 ${s15.toFixed(1)}점으로 밀렸는데 ${end.toFixed(1)}점까지 끌어올렸습니다.`);
    if (!good.length) good.push('기록에서 크게 앞선 지표는 없습니다. 아래 못한 것부터 보세요.');

    if (dc <= -10) bad.push(`CS가 ${on}보다 ${-dc}개 적습니다.`);
    if (dg <= -1000) bad.push(`라인 상대보다 ${comma(-dg)}골드 덜 벌었습니다.`);
    if (num(s.death) >= 5 && d30 > 5) bad.push(`${num(s.death)}번 죽었습니다. 30분으로 치면 ${d30.toFixed(1)}번입니다. (5번 이하가 목표)`);
    if (drop >= .8) bad.push(`${from}분~${from + 5}분 사이에 경기 점수가 ${drop.toFixed(1)}점 떨어졌습니다.`);
    if (farm && min >= 15 && cpm < 6) bad.push(`CS가 분당 ${cpm.toFixed(1)}개로 느립니다.`);
    if (kp != null && kp < 38) bad.push(`킬 관여가 ${Math.round(kp)}%로 낮습니다.`);
    if (share != null && !sup && share < 15) bad.push(`팀 피해량의 ${Math.round(share)}%만 넣었습니다.`);
    if (rift && min >= 20 && num(s.vision_wards_bought_in_game) === 0) bad.push('제어 와드를 한 번도 사지 않았습니다.');
    if (!bad.length) bad.push('기록에서 크게 아쉬운 점은 보이지 않습니다.');

    if (num(s.death) >= 5 && d30 > 5) fix.push(farm ? '혼자 사이드를 밀 때 적이 3명 이상 안 보이면 바로 빠지세요. 체력이 절반 아래면 교환하지 말고 귀환하세요.' : rift && sup ? '시야를 잡으러 혼자 들어가지 말고 아군과 같이 움직이세요. 원딜보다 먼저 물리지 않게 한 걸음 뒤에 서세요.' : rift ? '아군이 도와줄 수 없는 곳에서는 싸우지 말고, 적 여럿이 보이면 바로 빠지세요.' : '먼저 들어가지 말고 아군이 들어간 뒤에 따라 들어가세요.');
    if (drop >= .8) fix.push(`리플레이에서 ${from}분~${from + 5}분을 보세요. 무엇 때문에 점수가 떨어졌는지 여기서 보입니다.`);
    if (dc <= -10 || (farm && min >= 15 && cpm < 6)) fix.push('교환보다 막타를 먼저 챙기고, 한타가 없을 때는 사이드 웨이브 하나를 받고 합류하세요.');
    if (rift && kp != null && kp < 38) fix.push(farm ? '오브젝트가 나오기 40초 전에 웨이브를 밀어 넣고 이동하세요.' : '오브젝트가 나오기 40초 전에 먼저 가서 자리를 잡으세요.');
    if (rift && min >= 20 && num(s.vision_wards_bought_in_game) === 0) fix.push('귀환할 때마다 제어 와드를 하나 사세요.');
    if (!fix.length) fix.push('이번 판은 큰 습관 문제가 없습니다. 이 방식을 그대로 유지하세요.');

    if (rift && tl.length) {
      const v = [5, 10, 15].map(m => [m, at(tl, m)]).filter(x => x[1] != null);
      if (v.length) early.push(v.map(([m, x]) => `${m}분 ${x.toFixed(1)}점`).join(', ') + '.');
      const l = v.at(-1); if (l) early.push(l[1] >= 5.3 ? `${l[0]}분까지 앞선 채로 시작했습니다.` : l[1] <= 4.7 ? `${l[0]}분까지 밀렸습니다. 초반 교환과 귀환 시점을 다시 보세요.` : `${l[0]}분까지는 비슷했습니다.`);
    }
    if (op) {
      mu.push(`${on} ${num(o.kill)}/${num(o.death)}/${num(o.assist)} · CS ${cs(o)} · ${comma(o.gold_earned)}골드.`);
      if (op.items_names?.length) mu.push(`${on} 아이템: ${op.items_names.filter(Boolean).join(', ')}.`);
      if (p.position === 'TOP') mu.push(...(KEEP[op.champion_id] ?? []));
    }
    const fd = sumD(foes);
    if (rift && fd && foes.every(x => a.ap?.[x.champion_id] != null)) {
      const mag = 100 * sumD(foes.filter(x => a.ap[x.champion_id])) / fd, its = p.items ?? [], known = its.some(i => dic.item[i]);
      bd.push(`적 팀 피해의 약 ${Math.round(mag)}%가 마법 챔피언에게서 나왔습니다.`);
      if (known && mag >= 55 && !its.some(i => dic.item[i]?.mr)) bd.push('마법 피해가 많은데 마법 저항 아이템이 없습니다. 헤르메스의 발걸음부터 고려하세요.');
      if (known && mag <= 35 && !its.some(i => dic.item[i]?.ar)) bd.push('물리 피해가 많은데 방어력 아이템이 없습니다. 판금 장화나 방어력 아이템을 고려하세요.');
    }
    if (p.items_names?.length) bd.push(`최종 아이템: ${p.items_names.filter(Boolean).join(', ')}.`);
    const ru = dic.rune[p.rune?.primary_rune_id]; if (ru) bd.push(`핵심 룬: ${ru}.`);
    return [['잘한 것', 'good', good], ['못한 것', 'bad', bad], ['고칠 점', 'fix', fix.slice(0, 3)], ['초반 흐름', '', early], ['상대할 때', '', mu], ['아이템·룬', '', bd]].filter(x => x[2].length)
      .map(([t, c, l]) => `<h4 class="${c}">${t} <small>자동</small></h4><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('');
  }
  // 한 줄 평: 이겼는지와 10명 중 경기 점수 순위로 정한다
  function verdict(s) {
    const w = s.result === 'WIN', r = num(s.op_score_rank); if (r < 1 || r > 10) return '';
    return (w ? r <= 3 ? '크게 활약해서 이긴 판' : r <= 6 ? '제 몫을 하고 이긴 판' : '팀 덕을 본 승리' : r <= 4 ? '잘했지만 팀이 진 판' : r <= 7 ? '힘이 조금 모자랐던 판' : '많이 밀려서 진 판') + ` · 경기 점수 10명 중 ${r}등`;
  }
  function chart(s) {
    const tl = flow(s); if (tl.length < 4) return '';
    const T = num(tl.at(-1).second) || 1, max = Math.max(1, ...tl.map(x => Math.abs(x.score - 5))), pts = tl.map(x => (300 * num(x.second) / T).toFixed(1) + ',' + (40 - 36 * (x.score - 5) / max).toFixed(1)).join(' ');
    const mark = (n, v) => `<span>${n} <b class="${+v.toFixed(1) >= 5 ? 'up' : 'dn'}">${v.toFixed(1)}</b></span>`;
    return `<h4>분 단위 경기 점수 <small>가운데 선이 5점</small></h4><svg viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true"><line class="zero" x1="0" x2="300" y1="40" y2="40"/><polyline points="${pts}"/></svg><p class="marks">${[5, 10, 15, 20].filter(m => m * 60 < T && at(tl, m) != null).map(m => mark(m + '분', at(tl, m))).join('')}${mark('끝', tl.at(-1).score)}</p>`;
  }

  async function run(id, box) {
    const [game_name, tag_line] = split(id), who = { game_name, tag_line };
    const [a, prof, hist] = await Promise.all([pictures(),
      call('lol_get_summoner_profile', { ...who, desired_output_fields: ['data.summoner.league_stats[].{game_type,lose,win}', 'data.summoner.league_stats[].tier_info.{division,lp,tier}', 'data.summoner.most_champions.champion_stats[].{assist,champion_name,death,id,kill,lose,play,win}'] }),
      call('lol_list_summoner_matches', { ...who, limit: 20, desired_output_fields: ['data.game_history'] })]);
    const su = prof?.summoner ?? {}, games = (hist?.game_history ?? []).filter(g => g?.participants?.[0]?.stats);
    const rank = t => { const l = (su.league_stats ?? []).find(x => x.game_type === t), i = l?.tier_info; if (!i?.tier) return `<div class="rk none"><span>${QUEUE[t]}</span><i>?</i><b>배치 없음</b></div>`;
      const w = num(l.win), n = w + num(l.lose), name = `${TIER[i.tier] ?? esc(i.tier)}${/MASTER|CHALL/.test(i.tier) ? '' : ' ' + num(i.division)}`;
      return `<div class="rk ${TIER[i.tier] ? i.tier : ''}"><span>${QUEUE[t]}</span>${TIER[i.tier] ? `<img src="tier-${i.tier.toLowerCase()}.png" alt="">` : '<i>?</i>'}<b>${name}</b><em>${num(i.lp)}점</em><small>${w}승 ${num(l.lose)}패${n ? ' · ' + Math.round(100 * w / n) + '%' : ''}</small></div>`; };
    const real = games.filter(g => /^(WIN|LOSE)$/.test(g.participants[0].stats.result)), st = real.map(g => g.participants[0].stats), won = st.filter(s => s.result === 'WIN').length;
    const sum = k => st.reduce((x, s) => x + num(s[k]), 0);
    // 분당 CS는 CS를 먹는 라인의 협곡 게임만, 킬 관여는 팀 킬이 있는 게임만 센다.
    const lane = real.filter(g => g.game_map === 'SUMMONERS_RIFT' && g.participants[0].position !== 'SUPPORT'), min = lane.reduce((x, g) => x + num(g.game_length_second), 0) / 60;
    const kps = real.map(g => { const p = g.participants[0], k = teamKills(g, p); return k ? 100 * (num(p.stats.kill) + num(p.stats.assist)) / k : null; }).filter(x => x != null);
    const res = s => s.result === 'WIN' ? ['w', '승'] : s.result === 'LOSE' ? ['l', '패'] : ['', '무효'];
    const strip = games.map((g, i) => { const p = g.participants[0], r = res(p.stats); return `<a href="#s${i}" class="${r[0]}">${champ(a, p.champion_id, p.champion_name)}<b>${r[1]}</b></a>`; }).reverse().join('');
    const tops = (su.most_champions?.champion_stats ?? []).slice(0, 5).map(c => `<li>${champ(a, c.id, c.champion_name)}<b>${esc(c.champion_name)}</b><span>${num(c.play)}판 <em class="${c.win / c.play >= .5 ? 'w' : 'l'}">${Math.round(100 * num(c.win) / (num(c.play) || 1))}%</em></span></li>`).join('');
    const rows = games.map((g, i) => {
      const p = g.participants[0], s = p.stats, r = res(s);
      return `<details class="card" id="s${i}" data-i="${i}"><summary>${champ(a, p.champion_id, p.champion_name)}<span class="t"><b>${esc(p.champion_name)}<span class="vs"></span></b><small>${esc(QUEUE[g.game_type] ?? g.game_type)}${LANE[p.position] ? ' ' + LANE[p.position] : ''} · ${day(g.created_at)} · ${num(s.kill)}/${num(s.death)}/${num(s.assist)} · CS ${cs(s)} · ${clock(g.game_length_second)}</small></span><strong class="${r[0]}">${r[1]}</strong></summary><div class="in"></div></details>`;
    }).join('');
    box.innerHTML = `<div class="sr"><header><h1>${esc(game_name)} <small>#${esc(tag_line)}</small></h1><p class="dim">최근 ${st.length}판 · ${won}승 ${st.length - won}패</p><div class="rks">${rank('SOLORANKED')}${rank('FLEXRANKED')}</div>
      <div class="strip">${strip}</div>
      ${st.length ? `<dl class="nums"><div><dt>판당 데스</dt><dd>${(sum('death') / st.length).toFixed(1)}</dd></div><div><dt>평균 KDA</dt><dd>${((sum('kill') + sum('assist')) / Math.max(1, sum('death'))).toFixed(2)}</dd></div><div><dt>분당 CS</dt><dd>${min ? (lane.reduce((x, g) => x + cs(g.participants[0].stats), 0) / min).toFixed(1) : '-'}</dd></div><div><dt>킬 관여</dt><dd>${kps.length ? Math.round(kps.reduce((x, y) => x + y, 0) / kps.length) + '%' : '-'}</dd></div></dl>` : ''}</header>
      <nav><div><a href="#sgames">게임 노트</a>${tops ? '<a href="#stops">많이 한 챔피언</a>' : ''}</div></nav>
      <main><h2 id="sgames">게임 노트</h2>${rows || '<p>최근 게임이 없습니다. op.gg에서 전적 갱신을 누르면 나올 수 있습니다.</p>'}
      ${tops ? `<h2 id="stops">많이 한 챔피언</h2><ul class="top">${tops}</ul>` : ''}
      <p class="foot">노트는 op.gg 기록으로 자동으로 쓴 것입니다. op.gg는 분 단위 골드와 죽은 시각을 주지 않아서 경기 점수(0~10점)로 대신합니다.</p>
      <p class="foot"><a href="${esc(web(id))}">op.gg에서 보기</a></p><p class="foot">전적 제공: OP.GG. LOLSTARKOP은 라이엇 게임즈가 만들거나 보증하는 어플이 아닙니다. League of Legends와 Riot Games는 Riot Games, Inc.의 상표입니다.</p></main></div>`;

    // 게임 상세는 화면에 보이는 카드부터 두 개씩 받는다(상대 챔피언 이름용). 누른 카드는 바로 받는다.
    const got = new Map(), wait = [], root = box.firstElementChild; let busy = 0;
    const load = i => { if (!got.has(i)) { const q = full(games[i], who); got.set(i, q); q.then(r => { const v = root.querySelector(`#s${i} .vs`); if (r.op) v.innerHTML = ` <em>vs</em> ${esc(r.op.champion_name)}`; }, () => got.delete(i)); } return got.get(i); };
    const next = () => { while (busy < 2 && wait.length && root.isConnected) { busy++; load(wait.shift()).catch(() => { }).then(() => { busy--; next(); }); } };
    const see = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { see.unobserve(e.target); wait.push(+e.target.dataset.i); } next(); });
    root.querySelectorAll('details').forEach(d => {
      if (LANE[games[d.dataset.i].participants[0].position]) see.observe(d);
      d.fill = () => d.dataset.got ? d.filling : (d.filling = detail(d, games[d.dataset.i], load(+d.dataset.i), a));
      d.addEventListener('toggle', () => { if (d.open) d.fill(); });
    });
  }
  async function full(g, who) {
    const r = await call('lol_get_summoner_game_detail', { game_id: g.id, created_at: g.created_at, focus_riot_id: who.game_name + '#' + who.tag_line, desired_output_fields: ['data.game_detail.teams[].game_stat.{is_win,champion_kill,gold_earned}', 'data.game_detail.teams[].participants[].{champion_id,champion_name,is_target,position,team_key,items_names[]}', 'data.game_detail.teams[].participants[].summoner.{game_name,tagline}', 'data.game_detail.teams[].participants[].stats.{assist,champion_level,death,gold_earned,kill,minion_kill,neutral_minion_kill,total_damage_dealt_to_champions}'] });
    const teams = r?.game_detail?.teams ?? [], all = teams.flatMap(t => t.participants ?? []), my = g.participants[0];
    const me = all.find(p => p.is_target === true) ?? all.find(p => p.champion_id === my.champion_id && p.team_key === my.team_key);
    return { teams, all, me, op: me && all.find(p => p.team_key !== me.team_key && p.position && p.position === me.position && p.stats) };
  }
  async function detail(d, g, loading, a) {
    const box = d.querySelector('.in'), p = g.participants[0], s = p.stats; d.dataset.got = 1; box.innerHTML = '<p class="dim">받아 오는 중…</p>';
    try {
      const [{ teams, all, me, op }, dic] = await Promise.all([loading, dictionary(a)]);
      const cmp = op ? [['CS', cs(me.stats) - cs(op.stats)], ['골드', me.stats.gold_earned - op.stats.gold_earned], ['피해량', me.stats.total_damage_dealt_to_champions - op.stats.total_damage_dealt_to_champions], ['데스', me.stats.death - op.stats.death, 1]] : [];
      const max = Math.max(1, ...all.map(x => num(x.stats?.total_damage_dealt_to_champions))), valid = /^(WIN|LOSE)$/.test(s.result) && num(g.game_length_second) >= 300;
      if (valid) d.dataset.sum = verdict(s);
      box.innerHTML = `<p class="row">${(p.items ?? []).map(x => item(a, x)).join('')}</p>`
        + (valid ? chart(s) : '')
        + (cmp.length ? `<h4>라인 상대 ${esc(op.champion_name)}보다</h4><ul class="cmp">${cmp.map(([n, v, bad]) => `<li>${n}<b class="${v === 0 ? '' : (bad ? v < 0 : v > 0) ? 'w' : 'l'}">${signed(v)}</b></li>`).join('')}</ul>` : '')
        + (valid ? notes(g, op, all, a, dic) : '<p class="dim">일찍 끝난 무효 게임이라 노트를 쓰지 않았습니다.</p>')
        + `<details class="ten"><summary>10명 전체 성적</summary>` + teams.map(t => `<h4 class="${t.game_stat?.is_win ? 'fix' : 'bad'}">${t.game_stat?.is_win ? '이긴' : '진'} 팀 · ${num(t.game_stat?.champion_kill)}킬</h4><ul class="tm">${(t.participants ?? []).map(x => `<li class="${x === me ? 'me' : ''}">${champ(a, x.champion_id, x.champion_name)}<button type="button" data-id="${esc((x.summoner?.game_name ?? '') + '#' + (x.summoner?.tagline ?? ''))}">${esc(x.summoner?.game_name || '이름 없음')}</button><span>${num(x.stats?.kill)}/${num(x.stats?.death)}/${num(x.stats?.assist)} · CS ${cs(x.stats ?? {})}</span><i style="width:${Math.round(100 * num(x.stats?.total_damage_dealt_to_champions) / max)}%"></i></li>`).join('')}</ul>`).join('') + '<p class="foot">막대는 챔피언에게 준 피해량입니다. 이름을 누르면 그 사람의 전적을 봅니다.</p></details>';
    } catch (e) { delete d.dataset.got; box.innerHTML = `<p>${esc(e.message)} 접었다가 다시 펴 보세요.</p>`; }
  }
  return { ready: !!native, run, web, parse };
})();
