'use strict';

const french = document.documentElement.matches(':lang(fr)');
const menu = document.querySelector('.menu');
const navigation = document.getElementById('navigation');
const mastActions = document.querySelector('.mast-actions');
const desktop = matchMedia(french ? '(min-width: 80em)' : '(min-width: 72em)');
const expanded = () => menu.getAttribute('aria-expanded') === 'true';
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => setMenu(!expanded()));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && expanded()) {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target) && !navigation.contains(event.target)) setMenu(false);
});
// Keep the tab sequence in reading order when the panel becomes an inline nav.
function arrangeHeader() {
  setMenu(false);
  if (desktop.matches) navigation.after(mastActions);
  else menu.before(mastActions);
}
desktop.addEventListener('change', arrangeHeader);
if (desktop.matches) arrangeHeader();

function openAnswer() {
  if (!location.hash) return;
  const answer = document.getElementById(location.hash.slice(1));
  if (answer instanceof HTMLDetailsElement) {
    answer.open = true;
    answer.scrollIntoView();
  }
}
window.addEventListener('hashchange', openAnswer);
openAnswer();

// Only close answers that print preview opened, even on repeated beforeprint events.
let closedAnswers;
window.addEventListener('beforeprint', () => {
  closedAnswers ??= document.querySelectorAll('details:not([open])');
  for (const answer of closedAnswers) answer.open = true;
});
window.addEventListener('afterprint', () => {
  if (!closedAnswers) return;
  for (const answer of closedAnswers) answer.open = false;
  closedAnswers = null;
});

// Connect to Google only in response to the map button.
const mapButton = document.querySelector('.map-button');
if (mapButton) {
  const mapNote = document.getElementById('map-note');
  mapButton.hidden = false;
  mapNote.hidden = false;
  mapButton.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.title = mapButton.dataset.mapTitle;
    frame.referrerPolicy = 'no-referrer';
    frame.src = mapButton.dataset.mapUrl;
    mapButton.closest('.close-page').append(frame);
    mapButton.hidden = true;
    mapNote.hidden = true;
    frame.focus();
  }, { once: true });
}

// Reveal a stroke once, including when a link skips over it. Never scrub on scroll.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
if (!reduced.matches && !navigator.connection?.saveData && !(navigator.deviceMemory <= 2)
    && !(navigator.hardwareConcurrency <= 2) && 'IntersectionObserver' in window) {
  const strokes = document.querySelectorAll('.draw');
  const watcher = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      watcher.unobserve(entry.target);
      entry.target.classList.remove('waiting');
      if (entry.boundingClientRect.bottom > 0) entry.target.classList.add('drawing');
    }
  }, { rootMargin: '100000px 0px -5% 0px' });
  for (const stroke of strokes) {
    stroke.classList.add('waiting');
    watcher.observe(stroke);
  }
  reduced.addEventListener('change', () => {
    watcher.disconnect();
    strokes.forEach(stroke => stroke.classList.remove('waiting', 'drawing'));
  }, { once: true });
}

// Photo links and the plan still open their files when scripting is off.
const gallery = Array.from(document.querySelectorAll('a.photo'));
const plan = document.querySelector('[data-plan]');
if ('HTMLDialogElement' in window && (gallery.length || plan)) {
  const viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.setAttribute('aria-label', french ? 'Visionneuse de photos' : 'Photo viewer');
  viewer.innerHTML = `
    <div class="toolbar">
      <button type="button" data-prev aria-label="${french ? 'Photo précédente' : 'Previous photo'}"><span aria-hidden="true">←</span></button>
      <span role="status"></span>
      <button type="button" data-next aria-label="${french ? 'Photo suivante' : 'Next photo'}"><span aria-hidden="true">→</span></button>
      <button type="button" data-close autofocus>${french ? 'Fermer' : 'Close'}</button>
    </div>
    <div class="stage" tabindex="0" role="region" aria-label="Image"><img alt=""></div>
    <div class="zoom">
      <button type="button" aria-label="${french ? 'Zoom arrière' : 'Zoom out'}" data-out><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h14"/></svg></button>
      <button type="button" aria-label="${french ? 'Zoom 100 %' : 'Reset zoom'}" data-reset>100%</button>
      <button type="button" aria-label="${french ? 'Zoom avant' : 'Zoom in'}" data-in><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h14M10 3v14"/></svg></button>
    </div>`;
  document.body.append(viewer);
  const get = selector => viewer.querySelector(selector);
  const stage = get('.stage');
  const photo = get('img');
  const prev = get('[data-prev]');
  const next = get('[data-next]');
  const slow = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');
  let active, opener, scale, naturalWidth, version = 0;

  function loadDetail() {
    const high = active.dataset.sharp;
    if (!high || photo.dataset.upgrading) return;
    photo.dataset.upgrading = 'true';
    swap(high);
  }

  function swap(stem, then) {
    const id = ++version;
    const copy = new Image();
    copy.src = stem + (active.querySelector('img').currentSrc.endsWith('.avif') ? '.avif' : '.webp');
    copy.decode().then(() => {
      if (version !== id) return;
      if (!active.dataset.sharp) {
        naturalWidth = copy.naturalWidth;
        photo.style.maxWidth = naturalWidth * scale + 'px';
      }
      photo.src = copy.src;
      then?.();
    }).catch(() => {}); // Keep the already visible copy.
  }

  function zoom(to) {
    const x = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth;
    const y = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
    scale = Math.min(4, Math.max(1, to));
    const percent = Math.round(scale * 100);
    photo.style.width = photo.style.height = percent + '%';
    photo.style.maxWidth = naturalWidth ? naturalWidth * scale + 'px' : 'none';
    stage.scrollLeft = x * stage.scrollWidth - stage.clientWidth / 2;
    stage.scrollTop = y * stage.scrollHeight - stage.clientHeight / 2;
    get('[data-reset]').textContent = percent + (french ? ' %' : '%');
    get('[data-out]').disabled = scale === 1;
    get('[data-in]').disabled = scale === 4;
    if (scale > 1) loadDetail();
  }

  function show(link) {
    active = link;
    version++;
    const map = link === plan;
    const original = link.querySelector('img');
    const multiple = !map && gallery.length > 1;
    prev.hidden = next.hidden = !multiple;
    const counter = get('[role="status"]');
    counter.hidden = !multiple && !map;
    counter.textContent = map ? (french ? 'Plan' : 'Entrance map') :
      multiple ? (gallery.indexOf(link) + 1) + (french ? ' sur ' : ' of ') + gallery.length : '';
    // The couch and fireplace photos have no higher-resolution copy.
    naturalWidth = map || link.dataset.sharp ? 0 : original.naturalWidth;
    photo.alt = map ? link.dataset.plan : original.alt;
    photo.src = map ? link.href : original.currentSrc || original.src;
    delete photo.dataset.upgrading;
    if (!viewer.open) viewer.showModal();
    zoom(1);
    if (!map) swap(link.dataset.full, slow ? null : loadDetail);
  }
  function step(by) {
    if (!next.hidden) show(gallery[(gallery.indexOf(active) + by + gallery.length) % gallery.length]);
  }

  for (const trigger of plan ? [...gallery, plan] : gallery) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      opener = trigger;
      show(trigger);
    });
  }
  get('[data-close]').onclick = () => viewer.close();
  get('[data-out]').onclick = () => zoom(scale - .5);
  get('[data-in]').onclick = () => zoom(scale + .5);
  get('[data-reset]').onclick = () => zoom(1);
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  viewer.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') zoom(scale + .5);
    if (event.key === '-') zoom(scale - .5);
    if (scale !== 1 || next.hidden || !['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  });
  viewer.addEventListener('close', () => {
    version++;
    photo.removeAttribute('src');
    opener.focus({ preventScroll: true });
  });
}
