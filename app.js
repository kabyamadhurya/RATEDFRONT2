
const KEY  = '310564b2c2a40d45e273aa1f240a53c9';
const BASE = 'https://api.themoviedb.org/3';
const IMGB = 'https://image.tmdb.org/t/p';

async function tmdb(path) {
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${BASE}${path}${sep}api_key=${KEY}&language=en-US`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const imgSrc = (p, s = 'w342')  => p ? `${IMGB}/${s}${p}` : null;
const bdSrc  = (p, s = 'w1280') => p ? `${IMGB}/${s}${p}` : null;
const fmt    = n => n ? parseFloat(n).toFixed(1) : '—';
const yr     = d => d ? d.slice(0, 4) : '—';
const dur    = m => m ? `${Math.floor(m / 60)}h ${m % 60}m` : '—';
const fmtD   = d => d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

let favs  = JSON.parse(localStorage.getItem('vx_fav')   || '[]');
let watch = JSON.parse(localStorage.getItem('vx_watch') || '[]');
let cat   = 'popular';
let page  = 1;
let heroMs = [];
let hIdx  = 0;
let hTimer = null;
let busy  = false;
let curMov = null;
let sTimer = null;
let totalPg = 1;

const movCache = {};

const isFav = id => favs.some(m => m.id === id);
const isWat = id => watch.some(m => m.id === id);

function persist() {
  localStorage.setItem('vx_fav',   JSON.stringify(favs));
  localStorage.setItem('vx_watch', JSON.stringify(watch));
  updateBadges();
}

function updateBadges() {
  const fb = document.getElementById('fbadge');
  const wb = document.getElementById('wbadge');
  if (!fb || !wb) return;
  fb.textContent = favs.length;
  fb.classList.toggle('on', favs.length > 0);
  wb.textContent = watch.length;
  wb.classList.toggle('on', watch.length > 0);
}

function toast(msg, type = 'ok') {
  const ico = type === 'ok' ? '✦' : type === 'err' ? '✗' : '◆';
  const el  = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="ticon">${ico}</span><span>${msg}</span>`;
  const container = document.getElementById('toasts');
  if (container) container.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, 2600);
}

async function loadHero() {
  try {
    const d = await tmdb('/movie/popular?page=1');
    heroMs = d.results.filter(m => m.backdrop_path).slice(0, 6);
    cacheMovies(heroMs);
    showHero(0);
    hTimer = setInterval(() => {
      hIdx = (hIdx + 1) % heroMs.length;
      showHero(hIdx);
    }, 7000);
  } catch(e) { console.error('hero', e); }
}

function showHero(idx) {
  hIdx = idx;
  const m = heroMs[idx];
  if (!m) return;

  const slide = document.getElementById('hs0');
  if (slide) slide.style.backgroundImage = `url(${bdSrc(m.backdrop_path)})`;

  const badge = document.getElementById('heroBadge');
  if (badge) badge.textContent = `● ${idx === 0 ? 'NOW TRENDING' : 'FEATURED #' + (idx + 1)}`;

  const titleEl = document.getElementById('heroTitle');
  if (titleEl) titleEl.textContent = m.title;

  const r = fmt(m.vote_average);
  const y = yr(m.release_date);

  const metaEl = document.getElementById('heroMeta');
  if (metaEl) metaEl.innerHTML = `
    <span class="hero-rating">★ ${r}</span>
    <span class="hero-dot"></span>
    <span class="hero-metaitem">${y}</span>
    <span class="hero-dot"></span>
    <span class="hero-metaitem">${(m.vote_count || 0).toLocaleString()} votes</span>`;

  const descEl = document.getElementById('heroDesc');
  if (descEl) descEl.textContent = (m.overview || '').slice(0, 175) + ((m.overview?.length || 0) > 175 ? '...' : '');

  const actsEl = document.getElementById('heroActs');
  if (actsEl) actsEl.innerHTML = `
    <button class="btn-glow" onclick="openModal(${m.id})">▶ View Details</button>
    <button class="btn-ol" id="hfavbtn" onclick="heroFav(${m.id})">
      ${isFav(m.id) ? '♥ Favorited' : '♡ Add to Favorites'}
    </button>`;
}

function heroFav(id) {
  const m = movCache[id] || heroMs.find(x => x.id === id);
  if (!m) return;
  if (isFav(id)) {
    favs = favs.filter(x => x.id !== id);
    toast('Removed from Favorites');
  } else {
    favs.push(m);
    toast('Added to Favorites ♥');
  }
  persist();
  renderPanels();
  const b = document.getElementById('hfavbtn');
  if (b) b.textContent = isFav(id) ? '♥ Favorited' : '♡ Add to Favorites';
}

const catNames = {
  popular:     'Popular',
  now_playing: 'Now Playing',
  top_rated:   'Top Rated',
  upcoming:    'Upcoming'
};

async function loadMovies(c = 'popular', pg = 1, append = false) {
  if (busy) return;
  busy = true;
  cat = c;
  if (!append) {
    document.getElementById('mgrid').innerHTML = skelCards(12);
    page = 1;
  }
  try {
    const d = await tmdb(`/movie/${c}?page=${pg}`);
    document.getElementById('stxt').textContent = catNames[c] || c;
    document.getElementById('scnt').textContent = `${(d.total_results || 0).toLocaleString()} films`;
    cacheMovies(d.results);
    renderMovies(d.results, append, c);
    page = pg;
    totalPg = d.total_pages || 1;
    const lmbtn = document.getElementById('lmbtn');
    if (lmbtn) lmbtn.style.display = totalPg > pg ? 'flex' : 'none';
  } catch(e) {
    toast('Failed to load films', 'err');
    console.error('loadMovies', e);
  }
  busy = false;
}

function cacheMovies(arr) {
  (arr || []).forEach(m => { if (m && m.id) movCache[m.id] = m; });
}

function renderMovies(movies, append = false, c = 'popular') {
  const grid = document.getElementById('mgrid');
  if (!grid) return;
  if (!append) grid.innerHTML = '';
  if (!movies || !movies.length) {
    if (!append) grid.innerHTML = '<div style="padding:60px;color:var(--text-m);text-align:center;grid-column:1/-1;font-size:14px">No films found</div>';
    return;
  }
  const offset = append ? grid.querySelectorAll('.mcard').length : 0;
  const frag   = document.createDocumentFragment();
  movies.forEach((m, i) => {
    const wrap = document.createElement('div');
    wrap.innerHTML = cardHTML(m, i + offset, c);
    if (wrap.firstElementChild) frag.appendChild(wrap.firstElementChild);
  });
  grid.appendChild(frag);
}

function cardHTML(m, i, c) {
  const p   = imgSrc(m.poster_path);
  const y   = yr(m.release_date);
  const r   = fmt(m.vote_average);
  const fav = isFav(m.id);
  const wat = isWat(m.id);

  let badge = '';
  if (c === 'top_rated' && i < 3)  badge = `<div class="cbadge bg-top">TOP ${i + 1}</div>`;
  else if (c === 'now_playing')     badge = `<div class="cbadge bg-now">NOW</div>`;
  else if (c === 'upcoming')        badge = `<div class="cbadge bg-up">SOON</div>`;

  const rank = (c === 'popular' || c === 'top_rated') && i < 10 ? `<div class="crank">${i + 1}</div>` : '';

  return `<div class="mcard" onclick="openModal(${m.id})" style="animation-delay:${Math.min(i * .04, .5)}s">
    <div class="cpw">
      ${p ? `<img class="cposter" src="${p}" alt="${m.title}" loading="lazy">` : `<div class="noposter">🎬<span>No Image</span></div>`}
      ${badge}${rank}
      <div class="cov">
        <div class="cqacts">
          <button class="cqbtn ${fav ? 'fav' : ''}" onclick="event.stopPropagation();cFav(${m.id},this)" title="Favorite">${fav ? '♥' : '♡'}</button>
          <button class="cqbtn ${wat ? 'wat' : ''}" onclick="event.stopPropagation();cWatch(${m.id},this)" title="Watchlist">${wat ? '✓' : '+'}</button>
        </div>
        <div class="cov-rating">${r}<small>/10</small></div>
      </div>
    </div>
    <div class="cinfo">
      <div class="ctitle">${m.title}</div>
      <div class="cmeta"><span>${y}</span><span class="crating">★ ${r}</span></div>
    </div>
  </div>`;
}

function cFav(id, btn) {
  const m = movCache[id];
  if (isFav(id)) {
    favs = favs.filter(x => x.id !== id);
    btn.className = 'cqbtn';
    btn.textContent = '♡';
    toast('Removed from Favorites');
  } else {
    if (m) favs.push(m);
    btn.className = 'cqbtn fav';
    btn.textContent = '♥';
    toast('Added to Favorites ♥');
  }
  persist();
  renderPanels();
}

function cWatch(id, btn) {
  const m = movCache[id];
  if (isWat(id)) {
    watch = watch.filter(x => x.id !== id);
    btn.className = 'cqbtn';
    btn.textContent = '+';
    toast('Removed from Watchlist');
  } else {
    if (m) watch.push(m);
    btn.className = 'cqbtn wat';
    btn.textContent = '✓';
    toast('Added to Watchlist ✓');
  }
  persist();
  renderPanels();
}

function loadMore() {
  if (busy) return;
  loadMovies(cat, page + 1, true);
}

function skelCards(n) {
  return Array.from({ length: n }).map(() => `
    <div class="mcard" style="pointer-events:none">
      <div class="cpw"><div class="skel" style="width:100%;aspect-ratio:2/3"></div></div>
      <div class="cinfo">
        <div class="skel" style="height:13px;width:82%;margin-bottom:9px"></div>
        <div class="skel" style="height:10px;width:48%"></div>
      </div>
    </div>`).join('');
}

document.getElementById('cattabs').addEventListener('click', e => {
  const b = e.target.closest('.cattab');
  if (!b) return;
  document.querySelectorAll('.cattab').forEach(t => t.classList.remove('on'));
  b.classList.add('on');
  loadMovies(b.dataset.cat, 1, false);
});

const si = document.getElementById('searchInput');
const sd = document.getElementById('searchDrop');

si.addEventListener('input', () => {
  clearTimeout(sTimer);
  const q = si.value.trim();
  if (!q) { sd.classList.remove('open'); return; }
  sTimer = setTimeout(() => doSearch(q), 380);
});

si.addEventListener('keydown', e => {
  if (e.key === 'Escape') { si.blur(); sd.classList.remove('open'); }
});

document.addEventListener('click', e => {
  if (!e.target.closest('.srch-wrap')) sd.classList.remove('open');
});

async function doSearch(q) {
  sd.innerHTML = `<div style="padding:18px;text-align:center;color:var(--text-m);font-size:13px">Searching...</div>`;
  sd.classList.add('open');
  try {
    const d   = await tmdb(`/search/movie?query=${encodeURIComponent(q)}&page=1`);
    const res = (d.results || []).slice(0, 8);
    cacheMovies(res);
    if (!res.length) {
      sd.innerHTML = `<div style="padding:18px;text-align:center;color:var(--text-m);font-size:13px">No results for "${q}"</div>`;
      return;
    }
    sd.innerHTML = res.map(m => {
      const p = imgSrc(m.poster_path, 'w92');
      return `<div class="sdrop-item" onclick="openModal(${m.id});document.getElementById('searchDrop').classList.remove('open')">
        ${p ? `<img class="sdrop-poster" src="${p}" alt="${m.title}">` : `<div class="sdrop-poster" style="background:var(--bg3);display:flex;align-items:center;justify-content:center">🎬</div>`}
        <div>
          <div class="sdrop-title">${m.title}</div>
          <div class="sdrop-meta">${yr(m.release_date)} <span class="sdrop-rating">★ ${fmt(m.vote_average)}</span></div>
        </div>
      </div>`;
    }).join('');
  } catch(e) {
    sd.innerHTML = `<div style="padding:18px;text-align:center;color:var(--text-m);font-size:13px">Search failed</div>`;
  }
}

async function openModal(id) {
  const ov = document.getElementById('modalOv');
  const mc = document.getElementById('modalContent');
  if (!ov || !mc) return;
  ov.classList.add('open');
  mc.innerHTML = `
    <div style="padding:110px;text-align:center">
      <div style="width:36px;height:36px;border:2px solid #ddd;border-top-color:#111;border-radius:50%;animation:spin2 .9s linear infinite;margin:0 auto 14px"></div>
      <div style="font-size:11px;letter-spacing:3px;color:var(--text-m);font-family:'JetBrains Mono',monospace">LOADING</div>
    </div>
    <style>@keyframes spin2{to{transform:rotate(360deg)}}</style>`;

  try {
    const [mov, cred] = await Promise.all([
      tmdb(`/movie/${id}`),
      tmdb(`/movie/${id}/credits`),
    ]);
    curMov = mov;
    movCache[mov.id] = mov;
    renderModal(mov, cred);
  } catch(e) {
    mc.innerHTML = `<div style="padding:80px;text-align:center;color:var(--text-m)">Failed to load details. Please try again.</div>`;
    console.error(e);
  }
}

function renderModal(mov, cred) {
  const fav    = isFav(mov.id);
  const wat    = isWat(mov.id);
  const bg     = bdSrc(mov.backdrop_path);
  const poster = imgSrc(mov.poster_path, 'w342');
  const crew   = cred.crew || [];
  const dir    = crew.find(c => c.job === 'Director');
  const wri    = crew.find(c => c.department === 'Writing' && c.job !== 'Director');
  const genres = mov.genres || [];
  const r      = fmt(mov.vote_average);
  const y      = yr(mov.release_date);

  document.getElementById('modalContent').innerHTML = `
    <div class="mhero">
      ${bg ? `<img class="mhero-img" src="${bg}" alt="${mov.title}">` : `<div style="height:100%;background:var(--bg3)"></div>`}
      <div class="mhero-grad"></div>
      ${poster ? `<img class="mfloat" src="${poster}" alt="${mov.title}">` : ''}
      <div class="mhero-txt">
        <h2 class="mhtitle">${mov.title}</h2>
        ${mov.tagline ? `<p class="mhtagline">"${mov.tagline}"</p>` : ''}
        <div class="mpills">
          <span class="mpill hi">★ ${r}</span>
          <span class="mpill">${y}</span>
          ${dur(mov.runtime) !== '—' ? `<span class="mpill">${dur(mov.runtime)}</span>` : ''}
          <span class="mpill">${(mov.vote_count || 0).toLocaleString()} votes</span>
        </div>
      </div>
    </div>

    <div class="mbody">
      <div class="macts">
        <button class="mact ${fav ? 'red' : 'sec'}" id="mfavbtn" onclick="mFav(${mov.id})">
          ${fav ? '♥ Remove Favorite' : '♡ Add to Favorites'}
        </button>
        <button class="mact ${wat ? 'pri' : 'sec'}" id="mwatbtn" onclick="mWatch(${mov.id})">
          ${wat ? '✓ In Watchlist' : '+ Add to Watchlist'}
        </button>
      </div>

      ${mov.overview ? `<div class="mlbl">Synopsis</div><p class="msynopsis">${mov.overview}</p>` : ''}

      ${genres.length ? `<div class="mgchips">${genres.map(g => `<span class="gchip">${g.name}</span>`).join('')}</div>` : ''}

      <div class="infogrid">
        ${dir ? `<div class="iblock"><div class="ilbl">Director</div><div class="ival">${dir.name}</div></div>` : ''}
        ${wri ? `<div class="iblock"><div class="ilbl">Writer</div><div class="ival">${wri.name}</div></div>` : ''}
        <div class="iblock"><div class="ilbl">Release Date</div><div class="ival">${fmtD(mov.release_date)}</div></div>
        <div class="iblock"><div class="ilbl">Runtime</div><div class="ival">${dur(mov.runtime)}</div></div>
        ${mov.original_language ? `<div class="iblock"><div class="ilbl">Language</div><div class="ival">${mov.original_language.toUpperCase()}</div></div>` : ''}
        ${mov.status ? `<div class="iblock"><div class="ilbl">Status</div><div class="ival">${mov.status}</div></div>` : ''}
      </div>
    </div>`;
}

function mFav(id) {
  const b = document.getElementById('mfavbtn');
  if (isFav(id)) {
    favs = favs.filter(x => x.id !== id);
    if (b) { b.className = 'mact sec'; b.textContent = '♡ Add to Favorites'; }
    toast('Removed from Favorites');
  } else {
    if (curMov) favs.push(curMov);
    if (b) { b.className = 'mact red'; b.textContent = '♥ Remove Favorite'; }
    toast('Added to Favorites ♥');
  }
  persist();
  renderPanels();
}

function mWatch(id) {
  const b = document.getElementById('mwatbtn');
  if (isWat(id)) {
    watch = watch.filter(x => x.id !== id);
    if (b) { b.className = 'mact sec'; b.textContent = '+ Add to Watchlist'; }
    toast('Removed from Watchlist');
  } else {
    if (curMov) watch.push(curMov);
    if (b) { b.className = 'mact pri'; b.textContent = '✓ In Watchlist'; }
    toast('Added to Watchlist ✓');
  }
  persist();
  renderPanels();
}

function closeModal() {
  const ov = document.getElementById('modalOv');
  if (ov) ov.classList.remove('open');
  curMov = null;
}
function handleOvClick(e) {
  if (e.target === document.getElementById('modalOv')) closeModal();
}

function togglePanel(type) {
  const fid    = 'favPanel';
  const wid    = 'watchPanel';
  const isF    = type === 'fav';
  const target = document.getElementById(isF ? fid : wid);
  const other  = document.getElementById(isF ? wid : fid);
  if (!target || !other) return;
  const open = target.classList.contains('open');
  other.classList.remove('open');
  const pback = document.getElementById('pback');
  if (open) {
    target.classList.remove('open');
    if (pback) pback.classList.remove('open');
  } else {
    target.classList.add('open');
    if (pback) pback.classList.add('open');
    renderPanels();
  }
}

function closePanel() {
  document.querySelectorAll('.spanel').forEach(p => p.classList.remove('open'));
  const pback = document.getElementById('pback');
  if (pback) pback.classList.remove('open');
}

function renderPanels() {
  buildPanelList('favList',   favs,  'fav');
  buildPanelList('watchList', watch, 'watch');
}

function buildPanelList(elId, items, type) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!items.length) {
    el.innerHTML = `<div class="pempty">
      <div class="pempty-ico">${type === 'fav' ? '♡' : '▷'}</div>
      <div>Nothing here yet.<br>Start adding films!</div>
    </div>`;
    return;
  }
  el.innerHTML = items.map(m => {
    const p = imgSrc(m.poster_path, 'w92');
    return `<div class="pitem" onclick="openModal(${m.id});closePanel()">
      ${p ? `<img class="pitem-poster" src="${p}" alt="${m.title}">` : `<div class="pitem-poster" style="display:flex;align-items:center;justify-content:center;font-size:18px;background:var(--bg3)">🎬</div>`}
      <div class="pitem-info">
        <div class="pitem-title">${m.title}</div>
        <div class="pitem-meta">${yr(m.release_date)} · <span class="pitem-rating">★ ${fmt(m.vote_average)}</span></div>
      </div>
      <button class="premove" onclick="event.stopPropagation();removePanel('${type}',${m.id})" title="Remove">✕</button>
    </div>`;
  }).join('');
}

function removePanel(type, id) {
  if (type === 'fav') { favs = favs.filter(x => x.id !== id); toast('Removed from Favorites'); }
  else                { watch = watch.filter(x => x.id !== id); toast('Removed from Watchlist'); }
  persist();
  renderPanels();
}

window.addEventListener('scroll', () => {
  const nav = document.getElementById('nav');
  if (nav) nav.classList.toggle('scrolled', window.scrollY > 80);
}, { passive: true });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal();
    closePanel();
    const sd = document.getElementById('searchDrop');
    if (sd) sd.classList.remove('open');
  }
});

(async () => {
  updateBadges();
  renderPanels();
  await Promise.all([loadHero(), loadMovies('popular', 1, false)]);
})();
