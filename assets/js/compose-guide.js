(async () => {
  const root = document.querySelector('[data-compose-branch]');
  if (!root) return;
  const branch = root.dataset.composeBranch;
  const repo = 'ize-studio/ize-compose';
  const github = 'https://github.com/' + repo;
  const raw = 'https://raw.githubusercontent.com/' + repo + '/' + branch + '/';
  const source = github + '/blob/' + branch + '/';
  const status = root.querySelector('[role=status]');
  const target = root.querySelector('[data-readme]');
  const ko = document.documentElement.lang === 'ko';
  const allowed = new Set('article section div p span h1 h2 h3 h4 h5 h6 hr br a img figure figcaption blockquote ol ul li pre code kbd samp strong em b i del sub sup table thead tbody tr th td details summary'.split(' '));
  function safeURL(value, base) {
    if (!value) return '';
    try {
      const url = new URL(value, base);
      return url.protocol === 'https:' ? url.href : '';
    } catch { return ''; }
  }
  function copy(node, parent) {
    if (node.nodeType === 3) return parent.append(node.data);
    if (node.nodeType !== 1 || !allowed.has(node.localName) || node.classList.contains('anchor')) return;
    const el = document.createElement(node.localName);
    const attr = key => node.getAttribute(key);
    if (/^h[1-6]$/.test(node.localName)) {
      const id = node.id || node.parentElement?.querySelector('a.anchor')?.id;
      if (id) el.id = 'guide-' + id.replace(/^user-content-/, '');
    }
    if (node.localName === 'img') {
      const src = safeURL(attr('src'), raw);
      if (!src) return;
      el.src = src.replace(github + '/blob/', 'https://raw.githubusercontent.com/' + repo + '/');
      el.alt = attr('alt') || '';
      el.loading = 'lazy';
    }
    if (node.localName === 'a') {
      const href = attr('href') || '';
      const url = safeURL(href, source);
      if (href.startsWith('#')) el.href = '#guide-' + href.slice(1).replace(/^user-content-/, '');
      else if (url === github + '/blob/emulator/ize-compose-emulator.md') el.href = root.dataset.emulator;
      else if (url) el.href = url;
    }
    for (const child of node.childNodes) copy(child, el);
    parent.append(el);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('https://api.github.com/repos/' + repo + '/contents/README.md?ref=' + branch, {
      headers: { Accept: 'application/vnd.github.html+json' },
      cache: 'no-cache', credentials: 'omit', signal: controller.signal
    });
    if (!response.ok) throw new Error('README unavailable');
    const template = document.createElement('template');
    template.innerHTML = await response.text();
    const fragment = document.createDocumentFragment();
    for (const node of template.content.childNodes) copy(node, fragment);
    if (!fragment.querySelector('h1') || !fragment.textContent.trim()) throw new Error('Unexpected format');
    target.replaceChildren(fragment);
    root.dataset.source = 'github';
    status.hidden = true;
  } catch {
    status.textContent = ko ? '최신 문서를 불러오지 못해 저장해 둔 내용을 표시합니다. 위의 GitHub 저장소에서 최신 내용을 확인하세요.' : 'Showing a saved copy. Open the GitHub repository above for the latest version.';
    root.dataset.source = 'saved';
  } finally {
    clearTimeout(timeout);
  }
})();
