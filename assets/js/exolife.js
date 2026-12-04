const API = 'https://168.107.29.167:8000';
const ko = document.documentElement.lang.startsWith('ko');
const text = ko ? {
  required: '관찰 비밀번호를 입력해 주세요.', connecting: '실험실에 연결하고 있습니다.', live: '실시간 관찰 중',
  password: '비밀번호를 확인해 주세요.', expired: '다시 로그인해 주세요.', offline: '실험실에 연결하지 못했습니다. 잠시 후 다시 연결해 주세요.',
  busy: '다른 관찰창이 연결되어 있습니다. 그 창을 닫은 뒤 다시 연결해 주세요.', stopped: '현재 배양이 실행 중이 아닙니다.',
  rate: '로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.', closed: '관찰을 닫았습니다. 배양은 계속됩니다.',
  culture: '시험관 배양', free: '자율 적응', transition: '회수·세척', hour: '시간', organism: '개체',
  total: '배양 중인 개체', progressing: '이 창을 닫아도 배양은 계속됩니다.',
  authenticating: '비밀번호를 확인하고 있습니다.', statusLoading: '배양 상태를 확인하고 있습니다.',
  moduleLoading: '관찰 화면을 준비하고 있습니다.', streamOpening: '실시간 화면에 연결하고 있습니다.',
  timeout: '서버 응답이 지연되고 있습니다. 다시 연결해 주세요.',
  moduleTimeout: '관찰 화면 준비가 지연되고 있습니다. 다시 연결해 주세요.',
  streamTimeout: '실시간 화면 연결이 지연되고 있습니다. 다시 연결해 주세요.',
  authNetwork: '로그인 서버에 연결하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.'
} : {
  required: 'Password required', connecting: 'Connecting to the laboratory.', live: 'Live observation',
  password: 'Please check the password.', expired: 'Please sign in again.', offline: 'The laboratory could not be reached. Please reconnect shortly.',
  busy: 'Another observation window is connected. Close that window before reconnecting.', stopped: 'Cultivation is not currently running.',
  rate: 'Too many sign-in attempts. Please try again shortly.', closed: 'Observation closed. Cultivation continues.',
  culture: 'Tube culture', free: 'Autonomous adaptation', transition: 'Recovery and rinsing', hour: 'hours', organism: 'Organism',
  total: 'organisms in cultivation', progressing: 'Cultivation continues while this page is closed.',
  authenticating: 'Checking the password.', statusLoading: 'Checking cultivation status.',
  moduleLoading: 'Preparing the observation screen.', streamOpening: 'Connecting the live display.',
  timeout: 'The server response is taking too long. Please reconnect.',
  moduleTimeout: 'Preparing the display is taking too long. Please reconnect.',
  streamTimeout: 'The live display connection is taking too long. Please reconnect.',
  authNetwork: 'The sign-in server could not be reached. Check the connection and try again.'
};
const $ = id => document.getElementById(id);
const form = $('observer-login'), error = $('observer-error'), state = $('observer-state');
const session = $('observer-session'), retry = $('observer-retry'), screen = $('live-screen');
const cameraButtons = [...document.querySelectorAll('[data-camera]')];
let token = '', rfb = null, polling = null, connectionTimer = null, busy = false, leaving = false;
try { token = sessionStorage.getItem('exolife-observer-token') || ''; } catch { /* Tab storage is optional. */ }
function saveToken(value) {
  token = value;
  try { if (value) sessionStorage.setItem('exolife-observer-token', value); else sessionStorage.removeItem('exolife-observer-token'); } catch { /* Keep the session in memory. */ }
}
async function api(path, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let response;
  try { response = await fetch(`${API}${path}`, { method: payload === undefined ? 'GET' : 'POST',
    headers: { ...(payload === undefined ? {} : {'Content-Type':'application/json'}), ...(token ? {Authorization:`Bearer ${token}`} : {}) },
    body: payload === undefined ? undefined : JSON.stringify(payload), cache: 'no-store', signal: controller.signal }); }
  catch (failure) { throw new Error(failure.name === 'AbortError' ? text.timeout : path === '/auth' ? text.authNetwork : text.offline); }
  finally { clearTimeout(timer); }
  if (!response.ok) {
    const failure = new Error(response.status === 401 ? (path === '/auth' ? text.password : text.expired) : response.status === 409 ? text.busy : response.status === 429 ? text.rate : text.offline);
    failure.status = response.status; throw failure;
  }
  return response.json();
}
function controls(enabled) { for (const button of cameraButtons) button.disabled = !enabled; $('observer-member').disabled = !enabled; }
function renderStatus(data) {
  if (!data.running) throw new Error(text.stopped);
  for (const button of cameraButtons) button.setAttribute('aria-pressed', String(Number(button.dataset.camera) === data.camera_index));
  $('observer-member').value = String(data.selected_index);
  $('observer-summary').textContent = ko ? `${data.members.length}${text.total} · ${text.progressing}` : `${data.members.length} ${text.total}. ${text.progressing}`;
  const rows = data.members.map((member, index) => {
    const row = document.createElement('li'), label = document.createElement('strong'), phase = document.createElement('span'), age = document.createElement('span');
    label.textContent = `${text.organism} ${String(index + 1).padStart(2, '0')}`;
    phase.textContent = member.phase === 'CULTURE' ? text.culture : member.phase === 'FREE' ? text.free : text.transition;
    age.textContent = `${(member.age_s / 3600).toLocaleString(ko ? 'ko-KR' : 'en', {minimumFractionDigits: 2, maximumFractionDigits: 2})} / 800 ${text.hour}`;
    row.append(label, phase, age); return row;
  });
  $('observer-members').replaceChildren(...rows);
}
async function poll() {
  try { renderStatus(await api('/status')); }
  catch (failure) {
    if (failure.status === 401) { saveToken(''); form.hidden = false; }
    state.textContent = failure.message;
  }
}
async function connect() {
  if (busy || rfb) return;
  busy = true; leaving = false; error.textContent = ''; retry.hidden = true; state.textContent = text.connecting; controls(false);
  try {
    state.textContent = text.statusLoading;
    renderStatus(await api('/status'));
    state.textContent = text.moduleLoading;
    let moduleTimer;
    let RFB;
    try { ({default:RFB} = await Promise.race([
      import('../vendor/novnc/rfb.min.js?v=20261204.2'),
      new Promise((_,reject) => { moduleTimer = setTimeout(() => reject(new Error(text.moduleTimeout)), 15000); })
    ])); } finally { clearTimeout(moduleTimer); }
    form.hidden = true; session.hidden = false; screen.replaceChildren();
    rfb = new RFB(screen, `${API.replace('https:', 'wss:')}/stream`, {shared:true, wsProtocols:['binary', `exolife.${token}`]});
    const client = rfb;
    state.textContent = text.streamOpening;
    rfb.viewOnly = true; rfb.scaleViewport = true; rfb.resizeSession = false; rfb.background = '#0e1b23';
    rfb.addEventListener('connect', () => {
      if (rfb !== client) return;
      clearTimeout(connectionTimer);
      busy = false; controls(true); state.textContent = text.live; poll(); polling = setInterval(poll, 2500);
    });
    rfb.addEventListener('disconnect', () => {
      if (rfb !== client) return;
      clearTimeout(connectionTimer);
      rfb = null; busy = false; controls(false); clearInterval(polling);
      if (!leaving) { state.textContent = text.offline; retry.hidden = false; }
    });
    rfb.addEventListener('securityfailure', () => { state.textContent = text.expired; });
    connectionTimer = setTimeout(() => {
      if (rfb !== client || !busy) return;
      rfb = null; busy = false; controls(false); client.disconnect();
      state.textContent = text.streamTimeout; retry.hidden = false;
    }, 20000);
  } catch (failure) {
    clearTimeout(connectionTimer);
    if (rfb) { const failed = rfb; rfb = null; try { failed.disconnect(); } catch {} }
    busy = false;
    if (failure.status === 401) { saveToken(''); form.hidden = false; }
    error.textContent = failure.message; state.textContent = token ? failure.message : text.required; retry.hidden = !token;
  }
}
form.addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  const submit = form.querySelector('button'); submit.disabled = true; error.textContent = '';
  state.textContent = text.authenticating;
  try { const result = await api('/auth', {password:$('observer-password').value}); $('observer-password').value = ''; saveToken(result.token); await connect(); }
  catch (failure) { error.textContent = failure.message; state.textContent = token ? failure.message : text.required; }
  finally { submit.disabled = false; }
});
for (const button of cameraButtons) button.addEventListener('click', async () => {
  controls(false);
  try { await api('/camera', {camera_index:Number(button.dataset.camera)}); await poll(); }
  catch (failure) { state.textContent = failure.message; }
  finally { controls(true); }
});
$('observer-member').addEventListener('change', async event => {
  try { await api('/camera', {selected_index:Number(event.target.value)}); await poll(); }
  catch (failure) { state.textContent = failure.message; }
});
$('observer-fullscreen').addEventListener('click', async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await screen.requestFullscreen(); }
  catch { state.textContent = ko ? '이 브라우저에서는 전체 화면을 사용할 수 없습니다.' : 'Fullscreen is unavailable in this browser.'; }
});
$('observer-leave').addEventListener('click', async () => {
  leaving = true; clearTimeout(connectionTimer); clearInterval(polling); if (rfb) { rfb.disconnect(); rfb = null; }
  try { await api('/logout', {}); } catch { /* The display is already disconnected. */ }
  saveToken(''); session.hidden = true; form.hidden = false; retry.hidden = true; state.textContent = text.closed;
});
retry.addEventListener('click', connect);
window.addEventListener('pagehide', () => { leaving = true; clearTimeout(connectionTimer); clearInterval(polling); if (rfb) rfb.disconnect(); });
controls(false); if (token) connect();
