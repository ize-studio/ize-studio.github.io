// Retire cached direct-observer pages. Public viewing uses YouTube only.
try { sessionStorage.removeItem('exolife-observer-token'); } catch {}
if (document.getElementById('observer-login')) {
  const destination = new URL(location.href);
  if (destination.searchParams.get('v') !== '20261205.1') {
    destination.searchParams.set('v', '20261205.1');
    location.replace(destination.href);
  } else {
    document.getElementById('observer-login').remove();
    const message = document.getElementById('observer-state');
    if (message) message.textContent = document.documentElement.lang === 'ko'
      ? '관찰 화면이 YouTube 방송으로 전환됐습니다. 페이지를 새로고침해 주세요.'
      : 'Observation now uses YouTube Live. Please reload this page.';
  }
}
