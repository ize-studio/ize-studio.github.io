/* Only the five public snapshot files are read. Records never become HTML. */
(() => {
  'use strict';
  const root = document.getElementById('exolife-records');
  if (!root) return;
  const ko = root.dataset.lang === 'ko';
  const tr = (en, kr) => ko ? kr : en;
  const missing = tr('Not measured / recorded', '미측정·미기록');
  const status = document.getElementById('records-status');
  const content = document.getElementById('records-content');
  const base = new URL(root.dataset.root, location.href);
  const names = ['latest.json', 'daily-summary.csv', 'latest.png', 'videos.json', 'manifest.json'];
  const el = (tag, text, parent) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = ko ? String(text).replace(/^organism-0*(\d+)$/, '개체 $1').replace(/^CULTURE$/, '배양').replace(/^RECORDED$/, '기록 완료') : String(text);
    if (parent) parent.append(node);
    return node;
  };
  const num = (v, suffix = '') => typeof v === 'number' && Number.isFinite(v)
    ? `${v.toLocaleString(ko ? 'ko-KR' : 'en-US', {maximumFractionDigits: 3})}${suffix}` : missing;
  const date = v => typeof v === 'string' && Number.isFinite(Date.parse(v))
    ? (ko ? new Date(v).toISOString().replace('T', ' ').replace('Z','') : new Date(v).toISOString()) : missing;
  function pairs(parent, rows) {
    const dl = el('dl', undefined, parent);
    for (const [k, v] of rows) { el('dt', k, dl); el('dd', v ?? missing, dl); }
  }
  // RFC 4180 quoted cells, including embedded newlines and doubled quotes.
  function csv(text) {
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') { if (quoted && text[i + 1] === '"') {cell += '"'; i++;} else quoted = !quoted; }
      else if (c === ',' && !quoted) {row.push(cell); cell = '';}
      else if (c === '\n' && !quoted) {row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = '';}
      else cell += c;
    }
    if (quoted) throw Error('CSV');
    if (cell || row.length) {row.push(cell); rows.push(row);}
    const headers = rows.shift();
    if (!headers || new Set(headers).size !== headers.length) throw Error('CSV header');
    return rows.filter(r => r.some(Boolean)).map(r => {
      if (r.length !== headers.length) throw Error('CSV row');
      return Object.fromEntries(headers.map((h, i) => [h, r[i]]));
    });
  }
  function link(parent, text, url) {
    const a = el('a', text, parent); a.href = url; a.rel = 'noopener noreferrer'; return a;
  }
  async function load() {
    const blobs = await Promise.all(names.map(async n => {
      const response = await fetch(new URL(n, base), {cache: 'no-store'});
      if (!response.ok) throw Error('Missing file');
      const data = await response.arrayBuffer();
      if (data.byteLength > 5 * 1024 * 1024) throw Error('File size');
      return data;
    }));
    const decode = b => new TextDecoder('utf-8', {fatal:true}).decode(b);
    const manifest = JSON.parse(decode(blobs[4]));
    if (manifest.schema_version !== 1) throw Error('Schema');
    for (let i = 0; i < 4; i++) {
      const expected = manifest.files?.[names[i]];
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', blobs[i]))]
        .map(b => b.toString(16).padStart(2, '0')).join('');
      if (!expected || expected.bytes !== blobs[i].byteLength || expected.sha256 !== hash) throw Error('Snapshot mismatch');
    }
    const d = JSON.parse(decode(blobs[0])), videos = JSON.parse(decode(blobs[3]));
    if (d.schema_version !== 1 || d.simulation !== true || !Array.isArray(d.members) || d.members.length !== 5
        || !Number.isFinite(Date.parse(d.observed_at_utc)) || !(d.stale_after_s > 0)
        || !['manual_snapshot', 'weekly_snapshot'].includes(d.update_mode)) throw Error('Snapshot schema');
    const stale = (Date.now() - Date.parse(d.observed_at_utc)) / 1000 > d.stale_after_s;
    status.textContent = stale ? tr('Archived observation from the earlier run.', '이전 배양에서 보관한 기록입니다.')
      : tr('Snapshot at the recorded observation time.', '표시된 기준시각의 스냅샷입니다.');
    pairs(content, [
      [tr('Data as of (UTC)', '데이터 기준시각 (협정 세계시)'), date(d.observed_at_utc)],
      [tr('Recording started (UTC)', '기록 시작 (협정 세계시)'), date(d.recording_started_at_utc)],
      [tr('Recording Day', '기록 일차'), num(d.recording_day)],
      [tr('Verified actual wall time', '확인된 실제 가동시간'), num(d.verified_wall_s, tr(' s','초'))],
      [tr('Update mode', '갱신 방식'), d.update_mode === 'weekly_snapshot' ? tr('Weekly snapshot', '주간 스냅샷') : tr('Manual snapshot', '수동 스냅샷')],
      [tr('Stale after', '업데이트 대기 기준'), num(d.stale_after_s, tr(' s','초'))],
      [tr('State at observation', '관측 당시 상태'), d.runtime_at_observation?.state],
      [tr('Measured speed', '측정 배속'), num(d.runtime_at_observation?.speed_x, '×')],
      [tr('Memory (PSS)', '메모리 (비례 상주)'), num(d.runtime_at_observation?.proportional_memory_bytes, tr(' B','바이트'))]
    ]);
    const common = [];
    const shared = ['phase', 'simulated_age_s', 'sequence', 'tactile_sites'];
    const labels = {
      phase:tr('Phase', '단계'), simulated_age_s:tr('Simulated age (s)', '시뮬레이션 나이 (초)'),
      sequence:tr('Engine processing count', '엔진 처리 횟수'), tactile_sites:tr('Tactile sensor sites', '촉각 센서 수')
    };
    for (const key of shared) if (d.members.every(m => m[key] === d.members[0][key])) common.push(key);
    el('h3', tr('Shared observations', '공통 관측'), content);
    pairs(content, common.map(k => [labels[k], k === 'phase' ? d.members[0][k] : num(d.members[0][k])]));
    const cards = el('div', undefined, content); cards.className = 'record-members';
    for (const m of d.members) {
      const card = el('section', undefined, cards); card.className = 'record-member';
      el('h3', m.id, card);
      const w = m.last_recorded_window;
      pairs(card, [
        ...shared.filter(k => !common.includes(k)).map(k => [labels[k], k === 'phase' ? m[k] : num(m[k])]),
        [tr('Joint angles FL / FR / RL / RR / neck (°)', '관절 각도 앞좌 / 앞우 / 뒤좌 / 뒤우 / 목 (°)'), Array.isArray(m.joint_angles_deg) && m.joint_angles_deg.length === 5 ? m.joint_angles_deg.map(v => num(v)).join(' / ') : missing],
        [tr('Last tick joint motion', '최근 틱 관절 움직임'), num(m.last_tick_joint_motion_deg, '°')],
        [tr('Vocal pulses (cumulative)', '누적 발성 펄스'), num(m.vocal_pulses)],
        [tr('Window ended (UTC)', '최근 기록 구간 종료 (협정 세계시)'), date(w?.recorded_at_utc)],
        [tr('Wall / simulated interval', '실제 / 시뮬레이션 구간'), `${num(w?.wall_interval_s, tr(' s','초'))} / ${num(w?.simulated_interval_s, tr(' s','초'))}`],
        [tr('Distance', '이동거리'), num(w?.distance_m, tr(' m','미터'))],
        [tr('Joint motion in window', '구간 관절 움직임'), num(w?.joint_motion_deg, '°')],
        [tr('Moving simulated time', '움직인 시뮬레이션 시간'), num(w?.moving_sim_s, tr(' s','초'))],
        [tr('Contact starts', '접촉 시작'), num(w?.contact_starts)]
      ]);
    }
    el('h3', tr('Observation image', '관찰 이미지'), content);
    const image = el('img', undefined, content); image.width = 800; image.height = 500;
    image.alt = tr('Recorded view of the simulated laboratory', '가상 실험실의 실제 관찰 화면');
    image.src = URL.createObjectURL(new Blob([blobs[2]], {type:'image/png'}));
    image.addEventListener('error', () => {image.hidden = true; el('p', missing, content);});
    el('p', `${tr('Captured (UTC)', '촬영시각 (협정 세계시)')}: ${date(d.latest_image?.captured_at_utc)}`, content);
    el('h3', tr('Day 0 / 7 / 14 / 21 / 30', '0·7·14·21·30일째 비교'), content);
    const wrap = el('div', undefined, content); wrap.className = 'record-table'; wrap.tabIndex = 0;
    const table = el('table', undefined, wrap);
    el('caption', tr('Recorded windows, not necessarily complete days. Different coverage is not evidence of learning.', '하루 전체가 아닐 수 있는 실제 관측 구간입니다. 관측 범위가 다른 합계로 학습 향상을 판단하지 않습니다.'), table);
    const cols = [['recording_day','Day','일차'],['organism_id','Organism','개체'],['status','Status','상태'],['rows','Rows','행 수'],['first_utc','From (UTC)','시작 (협정 세계시)'],['last_utc','To (UTC)','종료 (협정 세계시)'],['sim_s','Simulation (s)','시뮬레이션 (초)'],['distance_m','Distance (m)','이동 (미터)'],['joint_motion_deg','Joint motion (°)','관절 변화 (°)'],['moving_sim_s','Moving (sim s)','움직인 시간 (모의 초)'],['collision_starts','Contacts','접촉'],['activity_fraction','Activity fraction','활동 비율']];
    const head = el('tr', undefined, el('thead', undefined, table));
    cols.forEach(c => {const th = el('th', ko ? c[2] : c[1], head); th.scope = 'col';});
    const body = el('tbody', undefined, table);
    for (const row of csv(decode(blobs[1])).sort((a,b) => a.recording_day - b.recording_day)) {
      const line = el('tr', undefined, body);
      for (const [key] of cols) {
        let value = row[key];
        if (key === 'status') value = value === 'NOT_YET_RECORDED' ? tr('Not yet recorded', '미기록') : value;
        else if (key.endsWith('_utc')) value = date(value);
        else if (!['organism_id'].includes(key)) value = value === '' || value == null ? missing : num(Number(value));
        el('td', value ?? missing, line);
      }
    }
    link(content, tr('Download summary CSV', '집계 파일 다운로드'), new URL(names[1], base));
    el('h3', tr('Recorded videos', '녹화 영상'), content);
    for (const item of videos.items ?? []) {
      const p = el('p', `${date(item.recorded_at_utc)} · ${num(item.duration_s, tr(' s','초'))} · `, content);
      let url; try {url = new URL(item.url);} catch {url = null;}
      if (item.status === 'published' && url?.protocol === 'https:' && !url.username && !url.password)
        link(p, tr('Watch video', '영상 보기'), url);
      else el('span', tr('Awaiting publication', '공개 준비 중'), p);
    }
    content.hidden = false;
  }
  load().catch(() => {
    content.replaceChildren(); content.hidden = true;
    status.textContent = tr('Records unavailable or inconsistent. Please try again later.', '기록이 누락되었거나 일치하지 않습니다. 나중에 다시 확인해 주세요.');
  });
})();
