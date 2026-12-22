'use strict';

const CONFIG = Object.freeze({
  githubUser: 'MyFlutterPortfolio',
  repoName: 'amorfati',
  fallbackVersion: 'v1.1.0',
  fallbackSizeMB: '33.02',
  fallbackApkUrl: 'https://github.com/MyFlutterPortfolio/amorfati/releases/download/v1.1.0/Amor-Fati-v1.1.0.apk',
  uptodownUrl: '',
  virusTotalUrl: '',
  minDownloadsToShow: 50,
  cacheTtlMs: 15 * 60 * 1000,
  debug: false
});

const CACHE_KEY = 'amorfati_release_cache';
const SHARE_TITLE = 'AMOR FATI — 3D Oflayn Party Game';
const SHARE_TEXT = '1 telefonda 2–4 kishi internetsiz o‘ynaydigan 3D o‘yin. Kanalsiz yuklab ol:';
const DOWNLOAD_IDLE = 'IDLE';
const DOWNLOAD_DOWNLOADING = 'DOWNLOADING';
const DOWNLOAD_STARTED = 'STARTED';
let downloadState = DOWNLOAD_IDLE;
let downloadTimers = [];
let toastTimer = 0;
let releaseData = null;
let platformEventsBound = false;
const byId = (id) => document.getElementById(id);
const isLocalDevelopment = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);

function detectEnvironment() {
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isIPadOS = platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const os = /android/i.test(ua) ? 'android' : (/iPad|iPhone|iPod/i.test(ua) || isIPadOS) ? 'ios' : 'desktop';
  let inAppBrowser = null;
  if (/Instagram/i.test(ua)) inAppBrowser = 'Instagram';
  else if (/(FBAN|FBAV|FB_IAB|FBIOS|FB4A)/i.test(ua)) inAppBrowser = 'Facebook';
  else if (/(BytedanceWebview|TikTok)/i.test(ua)) inAppBrowser = 'TikTok';
  else if (/Telegram/i.test(ua)) inAppBrowser = 'Telegram';
  return { os, isInAppBrowser: Boolean(inAppBrowser), inAppBrowser };
}

function trackEvent(eventName, payload = {}) {
  const safePayload = payload && typeof payload === 'object' ? payload : {};
  try {
    if (typeof window.plausible === 'function') {
      window.plausible(eventName, { props: safePayload });
      return;
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, safePayload);
      return;
    }
    if (CONFIG.debug || isLocalDevelopment) console.info('[AMOR FATI]', eventName, safePayload);
  } catch (error) {
    if (CONFIG.debug || isLocalDevelopment) console.warn('[AMOR FATI] analytics hook failed', error);
  }
}

function getFallbackReleaseData() {
  return {
    version: CONFIG.fallbackVersion,
    sizeMB: CONFIG.fallbackSizeMB,
    apkUrl: CONFIG.fallbackApkUrl,
    downloadCount: 0
  };
}

function readCachedRelease() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw);
    const data = cache && cache.data;
    if (!Number.isFinite(cache.savedAt) || !data || !data.apkUrl || !data.version) return null;
    return { savedAt: cache.savedAt, data };
  } catch (_) {
    return null;
  }
}

async function resolveReleaseData() {
  const cached = readCachedRelease();
  if (cached && Date.now() - cached.savedAt < CONFIG.cacheTtlMs) return cached.data;

  const endpoint = `https://api.github.com/repos/${encodeURIComponent(CONFIG.githubUser)}/${encodeURIComponent(CONFIG.repoName)}/releases`;
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 7000);
    let response;
    try {
      response = await fetch(endpoint, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
        signal: controller.signal
      });
    } finally {
      window.clearTimeout(timeout);
    }
    if (!response.ok) throw new Error(`Release API returned ${response.status}`);
    const releases = await response.json();
    if (!Array.isArray(releases)) throw new Error('Release API response was not a list');

    const apkAssets = releases.flatMap((release) =>
      (Array.isArray(release.assets) ? release.assets : [])
        .filter((asset) => typeof asset.name === 'string' && asset.name.toLowerCase().endsWith('.apk'))
        .map((asset) => ({ release, asset }))
    );
    const downloadCount = apkAssets.reduce((total, row) => total + (Number(row.asset.download_count) || 0), 0);
    const latest = [...releases]
      .filter((release) => Array.isArray(release.assets) && release.assets.some((asset) => asset.name?.toLowerCase().endsWith('.apk')))
      .sort((a, b) => Date.parse(b.published_at || b.created_at || 0) - Date.parse(a.published_at || a.created_at || 0))[0];
    const latestApk = latest?.assets?.find((asset) => asset.name?.toLowerCase().endsWith('.apk'));
    if (!latest || !latestApk || !latestApk.browser_download_url || !Number.isFinite(Number(latestApk.size))) {
      throw new Error('No complete APK asset found in GitHub releases');
    }

    const data = {
      version: String(latest.tag_name || CONFIG.fallbackVersion),
      sizeMB: (Number(latestApk.size) / (1024 * 1024)).toFixed(2),
      apkUrl: latestApk.browser_download_url,
      downloadCount
    };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data })); } catch (_) { /* Private browsing may block storage. */ }
    return data;
  } catch (error) {
    if (cached) return cached.data;
    if (CONFIG.debug || isLocalDevelopment) console.info('[AMOR FATI] Using release fallback.', error);
    return getFallbackReleaseData();
  }
}

function formatDownloadCount(value) {
  return new Intl.NumberFormat('uz-UZ', { maximumFractionDigits: 0 }).format(value);
}

function applyReleaseData(data) {
  releaseData = data || getFallbackReleaseData();
  const version = releaseData.version || CONFIG.fallbackVersion;
  const size = releaseData.sizeMB || CONFIG.fallbackSizeMB;
  const apkUrl = releaseData.apkUrl || CONFIG.fallbackApkUrl;
  ['download-link', 'retry-link', 'footer-download', 'header-download'].forEach((id) => {
    const link = byId(id);
    if (link) link.href = apkUrl;
  });
  if (byId('release-version')) byId('release-version').textContent = version;
  if (byId('footer-version')) byId('footer-version').textContent = version;
  if (byId('release-size')) byId('release-size').textContent = `${size} MB`;

  const count = Number(releaseData.downloadCount) || 0;
  const countNode = byId('download-count');
  const separator = byId('downloads-separator');
  if (count >= CONFIG.minDownloadsToShow) {
    countNode.textContent = `${formatDownloadCount(count)}+ marta yuklab olingan`;
    countNode.hidden = false;
    separator.hidden = false;
  } else {
    countNode.textContent = 'Bepul';
    countNode.hidden = false;
    separator.hidden = false;
  }
}

function showToast(message) {
  const toast = byId('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

async function copyText(value) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(value);
    return true;
  }
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('Clipboard copy was not available');
  return true;
}

async function shareGame(source = 'footer') {
  const url = window.location.href.split('#')[0];
  const environment = detectEnvironment();
  trackEvent('share_click', { source, os: environment.os });
  if (environment.os !== 'desktop' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url });
      return;
    } catch (error) {
      if (error && error.name === 'AbortError') return;
    }
  }
  try {
    await copyText(url);
    trackEvent('copy_link', { source, os: detectEnvironment().os });
    showToast('Havola nusxalandi ✓');
  } catch (_) {
    showToast('Havolani belgilang va nusxalang.');
  }
}

function setDownloadState(nextState) {
  downloadState = nextState;
  const label = byId('download-label');
  const fallback = byId('download-fallback');
  if (label) label.textContent = nextState === DOWNLOAD_DOWNLOADING ? 'Yuklab olinmoqda…' : 'Yuklash boshlandi ✓';
  if (fallback) fallback.hidden = nextState !== DOWNLOAD_STARTED;
}

function highlightInstallSteps() {
  const section = byId('install');
  if (!section) return;
  section.classList.remove('is-highlighted');
  void section.offsetWidth;
  section.classList.add('is-highlighted');
  section.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  window.setTimeout(() => section.classList.remove('is-highlighted'), 2600);
}

function handleDownloadClick(event) {
  if (event) trackEvent('download_click', { os: detectEnvironment().os, version: releaseData?.version || CONFIG.fallbackVersion });
  downloadTimers.forEach((timer) => window.clearTimeout(timer));
  setDownloadState(DOWNLOAD_DOWNLOADING);
  downloadTimers = [
    window.setTimeout(() => {
      setDownloadState(DOWNLOAD_STARTED);
      highlightInstallSteps();
    }, 2000),
    window.setTimeout(() => {
      if (downloadState === DOWNLOAD_STARTED) byId('download-fallback').hidden = false;
    }, 4000)
  ];
}

function initializePlatform() {
  const environment = detectEnvironment();
  const android = byId('android-panel');
  const ios = byId('ios-panel');
  const qr = byId('desktop-qr');
  const warning = byId('webview-warning');
  const copyButton = byId('copy-link');
  const retryHint = byId('webview-retry-hint');
  const footerDownload = byId('footer-download');
  const headerDownload = byId('header-download');

  android.hidden = true;
  ios.hidden = true;
  qr.hidden = true;
  warning.hidden = true;
  if (copyButton) copyButton.hidden = true;
  if (retryHint) retryHint.hidden = true;
  if (footerDownload) footerDownload.hidden = false;
  if (headerDownload) headerDownload.hidden = false;

  if (environment.os === 'ios') {
    ios.hidden = false;
    if (footerDownload) footerDownload.hidden = true;
    if (headerDownload) headerDownload.hidden = true;
    document.querySelectorAll('.install-download').forEach((link) => { link.hidden = true; });
  } else {
    android.hidden = false;
    if (environment.os === 'desktop') {
      qr.hidden = false;
      try { renderQrCode(window.location.href.split('#')[0], byId('qr-output')); }
      catch (_) { renderQrFallback(byId('qr-output')); }
    }
    if (environment.os === 'android' && environment.isInAppBrowser) {
      warning.hidden = false;
      copyButton.hidden = false;
      retryHint.hidden = false;
      warning.dataset.browser = environment.inAppBrowser || 'in-app';
      trackEvent('webview_banner_shown', { browser: environment.inAppBrowser || 'unknown' });
    }
  }

  if (!platformEventsBound) {
    if (copyButton) copyButton.addEventListener('click', async () => {
      try {
        await copyText(window.location.href.split('#')[0]);
        trackEvent('copy_link', { source: 'webview_banner', browser: environment.inAppBrowser || 'unknown' });
        showToast('Havola nusxalandi ✓');
      } catch (_) {
        showToast('Havolani belgilang va nusxalang.');
      }
    });
    if (byId('ios-share')) byId('ios-share').addEventListener('click', () => shareGame('ios_cta'));
    if (byId('share-game')) byId('share-game').addEventListener('click', () => shareGame('footer'));
    ['download-link', 'retry-link', 'footer-download', 'header-download'].forEach((id) => {
      const link = byId(id);
      if (link) link.addEventListener('click', (event) => {
        if (id === 'header-download') {
          event.preventDefault();
          byId('download-link')?.click();
          return;
        }
        handleDownloadClick(event);
      });
    });
    platformEventsBound = true;
  }
  if (byId('uptodown-link') && CONFIG.uptodownUrl) {
    byId('uptodown-link').href = CONFIG.uptodownUrl;
    byId('uptodown-link').hidden = false;
  }
  if (byId('security-note') && CONFIG.virusTotalUrl) {
    byId('virustotal-link').href = CONFIG.virusTotalUrl;
    byId('security-note').hidden = false;
  }
}

function initializeHeader() {
  const header = byId('site-header');
  const hero = byId('top');
  if (!header || !hero) return;
  const observer = new IntersectionObserver(([entry]) => {
    header.classList.toggle('is-scrolled', !entry.isIntersecting);
  }, { threshold: 0.08 });
  observer.observe(hero);
}

function initializeMenu() {
  const button = byId('menu-toggle');
  const nav = byId('primary-nav');
  if (!button || !nav) return;
  const closeMenu = () => {
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Menyuni ochish');
    nav.classList.remove('is-open');
  };
  button.addEventListener('click', () => {
    const isOpen = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!isOpen));
    button.setAttribute('aria-label', isOpen ? 'Menyuni ochish' : 'Menyuni yopish');
    nav.classList.toggle('is-open', !isOpen);
  });
  nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      button.focus();
    }
  });
}

async function initializeGameplay() {
  const video = byId('gameplay-video');
  const poster = byId('gameplay-poster');
  if (!video || !poster || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    try {
      const response = await fetch('assets/gameplay.mp4', { method: 'HEAD', cache: 'no-store' });
      if (!response.ok || !/video/i.test(response.headers.get('content-type') || '')) return;
      video.src = 'assets/gameplay.mp4';
      video.hidden = false;
      poster.hidden = true;
      byId('media-note').textContent = 'O‘yinning o‘zidan olingan qisqa lavha.';
      video.play().catch(() => { video.controls = true; });
    } catch (_) {
      // Poster remains visible when the optional local video has not been added.
    }
  }, { rootMargin: '180px' });
  observer.observe(video.closest('.phone-frame'));
}

function initializeMediaToggle() {
  const video = byId('gameplay-video');
  const poster = byId('gameplay-poster');
  const button = byId('media-toggle');
  const label = byId('media-toggle-label');
  if (!video || !poster || !button || !label) return;
  const sync = () => {
    const playing = !video.paused;
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-label', playing ? 'O‘yin lavhasini pauza qilish' : 'O‘yin lavhasini ijro etish');
    label.textContent = playing ? 'Pauza' : 'Lavhani ko‘rish';
  };
  const prepare = () => {
    if (!video.src) {
      video.src = 'assets/gameplay.mp4';
      video.load();
    }
    video.hidden = false;
    poster.hidden = true;
  };
  button.addEventListener('click', () => {
    if (video.paused) {
      prepare();
      video.play().catch(() => showToast('Lavhani ijro etib bo‘lmadi.'));
    } else {
      video.pause();
    }
  });
  video.addEventListener('play', sync);
  video.addEventListener('pause', sync);
  video.addEventListener('error', () => {
    video.hidden = true;
    poster.hidden = false;
    showToast('Lavha yuklanmadi. Birozdan keyin qayta urinib ko‘ring.');
  });
  sync();
}

function renderQrFallback(target) {
  if (!target) return;
  const url = window.location.href.split('#')[0];
  target.innerHTML = `<a class="qr-text-fallback" href="${url}" target="_blank" rel="noopener">Sahifani telefonda ochish</a>`;
}
const QR_ECC_LOW = Object.freeze({
  1: { data: 19, ecc: 7 },
  2: { data: 34, ecc: 10 },
  3: { data: 55, ecc: 15 },
  4: { data: 80, ecc: 20 },
  5: { data: 108, ecc: 26 }
});

function qrAppendBits(bits, value, count) {
  for (let bit = count - 1; bit >= 0; bit -= 1) bits.push(((value >>> bit) & 1) !== 0);
}

function qrByteData(text, version) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const capacity = QR_ECC_LOW[version].data;
  if (bytes.length > 255 || 4 + 8 + bytes.length * 8 > capacity * 8) return null;
  const bits = [];
  qrAppendBits(bits, 0b0100, 4);
  qrAppendBits(bits, bytes.length, 8);
  bytes.forEach((byte) => qrAppendBits(bits, byte, 8));
  qrAppendBits(bits, 0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8) bits.push(false);
  const words = [];
  for (let offset = 0; offset < bits.length; offset += 8) {
    words.push(bits.slice(offset, offset + 8).reduce((word, bit) => (word << 1) | Number(bit), 0));
  }
  let pad = 0xec;
  while (words.length < capacity) {
    words.push(pad);
    pad ^= 0xec ^ 0x11;
  }
  const ecc = qrReedSolomon(words, QR_ECC_LOW[version].ecc);
  return [...words, ...ecc];
}

function qrGfMultiply(left, right) {
  let product = 0;
  for (let bit = 7; bit >= 0; bit -= 1) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    product ^= ((right >>> bit) & 1) * left;
  }
  return product;
}

function qrReedSolomon(data, degree) {
  let generator = [1];
  let root = 1;
  for (let index = 0; index < degree; index += 1) {
    const next = new Array(generator.length + 1).fill(0);
    generator.forEach((coefficient, i) => {
      next[i] ^= coefficient;
      next[i + 1] ^= qrGfMultiply(coefficient, root);
    });
    generator = next;
    root = qrGfMultiply(root, 2);
  }
  const remainder = new Array(degree).fill(0);
  data.forEach((byte) => {
    const factor = byte ^ remainder[0];
    remainder.shift();
    remainder.push(0);
    for (let index = 0; index < degree; index += 1) {
      remainder[index] ^= qrGfMultiply(generator[index + 1], factor);
    }
  });
  return remainder;
}

function qrBchRemainder(value, polynomial) {
  let remainder = value;
  const polynomialDegree = 31 - Math.clz32(polynomial);
  while (remainder !== 0 && 31 - Math.clz32(remainder) >= polynomialDegree) {
    remainder ^= polynomial << ((31 - Math.clz32(remainder)) - polynomialDegree);
  }
  return remainder;
}

function qrMatrix(text) {
  let version = 0;
  let codewords = null;
  for (let candidate = 1; candidate <= 5; candidate += 1) {
    const result = qrByteData(text, candidate);
    if (result) { version = candidate; codewords = result; break; }
  }
  if (!codewords) throw new Error('URL is too long for the local QR generator.');

  const size = version * 4 + 17;
  const matrix = Array.from({ length: size }, () => new Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFunction = (x, y, dark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    matrix[y][x] = Boolean(dark);
    reserved[y][x] = true;
  };

  const drawFinder = (centerX, centerY) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        setFunction(centerX + dx, centerY + dy, distance !== 2 && distance !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);

  if (version >= 2) {
    const center = version * 4 + 10;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        setFunction(center + dx, center + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }
  for (let index = 8; index < size - 8; index += 1) {
    setFunction(index, 6, index % 2 === 0);
    setFunction(6, index, index % 2 === 0);
  }

  const setFormat = (mask) => {
    const formatData = (0b01 << 3) | mask;
    const format = ((formatData << 10) | qrBchRemainder(formatData << 10, 0x537)) ^ 0x5412;
    const bit = (index) => ((format >>> index) & 1) !== 0;
    for (let index = 0; index <= 5; index += 1) setFunction(8, index, bit(index));
    setFunction(8, 7, bit(6));
    setFunction(8, 8, bit(7));
    setFunction(7, 8, bit(8));
    for (let index = 9; index < 15; index += 1) setFunction(14 - index, 8, bit(index));
    for (let index = 0; index < 8; index += 1) setFunction(size - 1 - index, 8, bit(index));
    for (let index = 8; index < 15; index += 1) setFunction(8, size - 15 + index, bit(index));
    setFunction(8, size - 8, true);
  };
  setFormat(0);

  const bits = codewords.flatMap((word) => Array.from({ length: 8 }, (_, index) => ((word >>> (7 - index)) & 1) !== 0));
  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (reserved[y][x]) continue;
        const raw = bitIndex < bits.length ? bits[bitIndex] : false;
        matrix[y][x] = raw !== ((x + y) % 2 === 0);
        bitIndex += 1;
      }
    }
  }
  setFormat(0);
  return matrix;
}

function renderQrCode(text, target) {
  if (!target) return;
  const matrix = qrMatrix(text);
  const size = matrix.length;
  const path = [];
  matrix.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) path.push(`M${x} ${y}h1v1h-1z`);
  }));
  target.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Yuklab olish sahifasining QR kodi"><title>AMOR FATI yuklab olish havolasi</title><rect width="${size}" height="${size}" fill="#fff"/><path d="${path.join('')}" fill="#111216"/></svg>`;
}

function initialize() {
  initializeMenu();
  initializePlatform();
  initializeHeader();
  initializeGameplay();
  initializeMediaToggle();
  trackEvent('page_view', { os: detectEnvironment().os, source: document.referrer ? 'referral' : 'direct' });
  resolveReleaseData().then(applyReleaseData).catch(() => applyReleaseData(getFallbackReleaseData()));
}

window.AmorFati = Object.freeze({ detectEnvironment, initializePlatform, resolveReleaseData, shareGame, trackEvent, renderQrCode });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
else initialize();

