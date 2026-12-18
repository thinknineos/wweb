/* 주요 기업인 모아보기 — app.js (의존성 없음, 정적 파일만 사용) */
(function () {
  'use strict';

  /* ───────────────────────── 데이터 복원 ───────────────────────── */
  const D = window.BI_DATA || { fields: [], pool: [], rows: [], summary: {}, meta: {} };
  const N = window.BI_NEWS || { meta: {}, persons: {}, outlets: [] };
  const E = window.BI_ECONOMY || { interest: [], incidents: [], info: [] };
  const T = window.BI_TOPIC_NEWS || { articles: [] };

  const FIELDS = D.fields;
  const POOL = D.pool;
  const SUMMARY = D.summary || {};
  const PEOPLE = D.rows.map(function (row) {
    const o = {};
    for (let i = 0; i < FIELDS.length; i++) {
      const k = FIELDS[i];
      o[k] = k === 'id' ? row[i] : (row[i] ? POOL[row[i] - 1] : null);
    }
    o._roles = [];
    if (o.rolesJson) {
      try { o._roles = JSON.parse(o.rolesJson); } catch (e) { o._roles = []; }
    }
    return o;
  });
  const BY_ID = new Map(PEOPLE.map(function (p) { return [p.id, p]; }));
  const NEWS_PERSONS = N.persons || {};
  const NEWS_COUNT = {};
  Object.keys(NEWS_PERSONS).forEach(function (k) { NEWS_COUNT[k] = NEWS_PERSONS[k].length; });

  const SHEETS = ['기업집단 총수', '상장사 대표이사', '경제단체·금융', '공공기관장'];
  const SHEET_COUNT = {};
  SHEETS.forEach(function (s) { SHEET_COUNT[s] = 0; });
  PEOPLE.forEach(function (p) {
    (p.sheets || '').split(',').forEach(function (s) { if (SHEET_COUNT[s] != null) SHEET_COUNT[s] += 1; });
  });

  // 검색 색인
  PEOPLE.forEach(function (p) {
    const roleWords = [];
    (p._roles || []).forEach(function (r) {
      roleWords.push(r.org, r.pos, r.duty, r.group, r.industry, r.sd, r.note, r.category, r.pubType, r.ministry);
    });
    p._idx = [p.name, p.duty, p.dutyAll, p.org, p.orgs, p.group, p.market, p.industry, p.sd,
      p.note, p.src, p.sheets, p.status, p.statusAll, p.category, p.pubType, p.ministry,
      p.ticker, p.corpName].concat(roleWords)
      .filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, '');
  });

  /* ───────────────────────── 매체·표기 ───────────────────────── */
  const OUTLET_CATS = [
    { key: 'daily', label: '종합일간' },
    { key: 'alt', label: '탐사·대안' },
    { key: 'biz', label: '경제·IT' },
    { key: 'local', label: '지역일간' }
  ];

  function enc(n) { return encodeURIComponent(n); }
  function gnewsSearch(n, domain) {
    return 'https://news.google.com/search?q=' + encodeURIComponent('"' + n + '" site:' + domain) + '&hl=ko&gl=KR&ceid=KR:ko';
  }
  const SEARCH_URL = {
    chosun: function (n) { return 'https://www.chosun.com/nsearch/?query=' + enc(n); },
    joongang: function (n) { return 'https://www.joongang.co.kr/search?keyword=' + enc(n); },
    donga: function (n) { return 'https://www.donga.com/news/search?query=' + enc(n); },
    khan: function (n) { return 'https://www.khan.co.kr/search/?q=' + enc(n); },
    hani: function (n) { return 'https://search.hani.co.kr/search?searchword=' + enc(n); },
    newstapa: function (n) { return 'https://newstapa.org/search?s=' + enc(n); },
    mediamongu: function (n) { return 'https://www.youtube.com/@mediamongu/search?query=' + enc(n); },
    hankookilbo: function (n) { return 'https://www.hankookilbo.com/search?searchText=' + enc(n); },
    kmib: function (n) { return 'https://www.kmib.co.kr/search/detailSearch?searchWord1=' + enc(n); },
    seoul: function (n) { return 'https://search.seoul.co.kr/?keyword=' + enc(n); },
    munhwa: function (n) { return 'https://www.munhwa.com/search?word=' + enc(n); },
    ohmynews: function (n) { return 'https://www.ohmynews.com/NWS_Web/Search/s_ohmynews_sub.aspx?keyword=' + enc(n); },
    pressian: function (n) { return 'https://www.pressian.com/pages/search?search=' + enc(n); },
    mediatoday: function (n) { return 'https://www.mediatoday.co.kr/news/articleList.html?sc_word=' + enc(n); },
    mk: function (n) { return 'https://www.mk.co.kr/search/news?word=' + enc(n); },
    etnews: function (n) { return 'https://search.etnews.com/etnews/search.html?kwd=' + enc(n); },
    dt: function (n) { return 'https://www.dt.co.kr/search?word=' + enc(n); },
    fnnews: function (n) { return 'https://www.fnnews.com/search?query=' + enc(n); },
    kyeongin: function (n) { return 'https://www.kyeongin.com/search?query=' + enc(n); },
    kyeonggi: function (n) { return 'https://www.kyeonggi.com/news/articleList.html?sc_word=' + enc(n); },
    incheonilbo: function (n) { return 'https://www.incheonilbo.com/news/articleList.html?sc_word=' + enc(n); },
    kado: function (n) { return 'https://www.kado.net/engine_yonhap/search.php?sc_word=' + enc(n); },
    daejonilbo: function (n) { return 'https://www.daejonilbo.com/news/articleList.html?sc_word=' + enc(n); },
    cctoday: function (n) { return 'https://www.cctoday.co.kr/news/articleList.html?sc_word=' + enc(n); },
    jnilbo: function (n) { return 'https://www.jnilbo.com/news/articleList.html?sc_word=' + enc(n); },
    jjan: function (n) { return 'https://www.jjan.kr/news/articleList.html?sc_word=' + enc(n); },
    ksilbo: function (n) { return 'https://www.ksilbo.co.kr/engine_yonhap/search.php?sc_word=' + enc(n); },
    jemin: function (n) { return 'https://www.jemin.com/engine_yonhap/search.php?sc_word=' + enc(n); }
  };

  const DEFAULT_OUTLETS = [
    { code: 'chosun', name: '조선일보', domain: 'chosun.com', cat: 'daily' },
    { code: 'joongang', name: '중앙일보', domain: 'joongang.co.kr', cat: 'daily' },
    { code: 'donga', name: '동아일보', domain: 'donga.com', cat: 'daily' },
    { code: 'khan', name: '경향신문', domain: 'khan.co.kr', cat: 'daily' },
    { code: 'hani', name: '한겨레', domain: 'hani.co.kr', cat: 'daily' },
    { code: 'newstapa', name: '뉴스타파', domain: 'newstapa.org', cat: 'alt' },
    { code: 'mediamongu', name: '미디어몽구', domain: 'youtube.com', cat: 'alt' }
  ];
  const OUTLETS_META = (N.outlets && N.outlets.length) ? N.outlets : DEFAULT_OUTLETS;
  const OUTLET_DEFS = OUTLETS_META.map(function (o) {
    const fn = SEARCH_URL[o.code];
    const dom = (o.domain || '').replace(/^youtube\.com\/@.*$/, 'youtube.com');
    return {
      code: o.code,
      name: o.name || o.code,
      cat: o.cat || 'daily',
      region: o.region || '',
      url: fn ? fn : function (n) { return gnewsSearch(n, dom); }
    };
  });
  const OUTLET_NAME = {};
  const OUTLET_CAT = {};
  OUTLET_DEFS.forEach(function (o) { OUTLET_NAME[o.code] = o.name; OUTLET_CAT[o.code] = o.cat; });
  // 41개 매체 밖 주요 보도 매체(예: YTN·연합뉴스) — 이름 표시용, 41개 매체 버튼 목록에는 넣지 않는다.
  Object.keys(N.extraOutlets || {}).forEach(function (code) { OUTLET_NAME[code] = N.extraOutlets[code]; });

  const MARKET_ORDER = ['코스피', '코스닥', '코넥스'];
  const STATUS_ORDER = ['현직', '임기 만료 후 근무', '확인 필요', '공석'];
  const SHEET_LABEL_SHORT = {
    '기업집단 총수': '총수',
    '상장사 대표이사': '상장사',
    '경제단체·금융': '경제단체',
    '공공기관장': '공공기관'
  };

  const nf = new Intl.NumberFormat('ko-KR');

  /* ───────────────────────── DOM 도우미 ───────────────────────── */
  function el(tag, attrs) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'style') node.setAttribute('style', v);
        else node.setAttribute(k, v);
      });
    }
    if (tag === 'a' && attrs && typeof attrs.href === 'string' && /^https?:\/\//i.test(attrs.href)) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
    for (let i = 2; i < arguments.length; i++) {
      const kid = arguments[i];
      if (kid == null || kid === false) continue;
      if (Array.isArray(kid)) {
        kid.forEach(function (x) { if (x != null && x !== false) node.append(x.nodeType ? x : document.createTextNode(String(x))); });
      } else {
        node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
      }
    }
    return node;
  }
  function statusClass(s) { return String(s || '').replace(/[\s()]/g, ''); }
  function statusBadge(p) {
    const st = p.status;
    if (!st) return null;
    return el('span', { class: 'badge status ' + statusClass(st), text: st });
  }
  function dutyBadge(text) {
    if (!text) return null;
    return el('span', { class: 'badge duty', text: text });
  }
  function outletBadge(code) {
    return el('span', { class: 'obadge', 'data-o': code, 'data-cat': OUTLET_CAT[code] || '', text: OUTLET_NAME[code] || code });
  }
  function sourceBadge(a) {
    if (OUTLET_NAME[a.s]) return outletBadge(a.s);
    return el('span', { class: 'obadge foreign', text: a.src || a.s || '외부' });
  }
  function displayName(p) {
    if (p.name) return p.name;
    if (p.status === '공석') return '공석';
    return '이름 미확인';
  }
  function sheetShort(p) {
    return (p.sheets || '').split(',').map(function (s) { return SHEET_LABEL_SHORT[s] || s; }).join('·');
  }
  function whereText(p) {
    return [p.orgs || p.org, p.sd].filter(Boolean).join(' · ');
  }
  function fmtAssets(v) {
    const n = Number(v);
    if (!n) return null;
    const jo = Math.floor(n / 10000);
    const rest = n % 10000;
    if (jo > 0) return nf.format(jo) + '조 ' + (rest ? nf.format(rest) + '억원' : '원');
    return nf.format(n) + '억원';
  }
  function fmtStart(p) {
    if (!p.start) return null;
    return p.start + (p.startBasis ? ' (' + p.startBasis + ')' : '');
  }

  /* ───────────────────────── 상태 ───────────────────────── */
  const state = {
    tab: 'people',
    q: '',
    sheet: '',
    group: '',
    market: '',
    industry: '',
    sd: '',
    status: '',
    onlyNews: false,
    sort: 'default',
    filtered: [],
    rendered: 0,
    selectedId: null,
    industryExpanded: false
  };
  const CHUNK = 60;

  const $ = function (id) { return document.getElementById(id); };
  const qEl = $('q');
  const clearQEl = $('clear-q');
  const listEl = $('people-list');
  const emptyEl = $('empty-state');
  const moreWrap = $('more-wrap');
  const moreBtn = $('more-btn');
  const detailEl = $('detail');
  const resultsCountEl = $('results-count');
  const sheetChipsEl = $('sheet-chips');
  const groupSelect = $('group-select');
  const marketSelect = $('market-select');
  const industrySelect = $('industry-select');
  const regionSelect = $('region-select');
  const statusSelect = $('status-select');
  const onlyNewsEl = $('only-news');
  const sortSelect = $('sort-select');
  const featuredList = $('featured-list');
  const featuredNote = $('featured-note');
  const featPrev = $('feat-prev');
  const featNext = $('feat-next');

  /* ───────────────────────── 상단 수치 ───────────────────────── */
  $('m-total').textContent = nf.format(PEOPLE.length);
  $('m-ceo').textContent = nf.format(SHEET_COUNT['기업집단 총수'] || 0);
  $('m-listed').textContent = nf.format(SHEET_COUNT['상장사 대표이사'] || 0);
  $('m-econ').textContent = nf.format(SHEET_COUNT['경제단체·금융'] || 0);
  $('m-pub').textContent = nf.format(SHEET_COUNT['공공기관장'] || 0);
  $('m-news').textContent = nf.format((N.meta && N.meta.totalArticles) || 0);
  $('tab-people-count').textContent = nf.format(PEOPLE.length);
  $('tab-group-count').textContent = nf.format(SHEETS.length);

  /* ───────────────────────── 외부 링크 (GitHub Pages판) ───────────────────────── */
  // 외부 웹사이트에는 링크 99개 풀 제한이 없다. 모든 외부 링크는 새 탭에서 연다.
  const STATIC_LINKS = new Map();
  function parkStaticLinks(container) { /* no-op */ }
  function takeStaticLink(url, cls, text) {
    const a = STATIC_LINKS.get(url);
    if (a) {
      a.className = cls || '';
      a.textContent = text || '';
      return a;
    }
    return el('a', { class: cls, href: url, text: text });
  }

  /* ───────────────────────── 📜 지난 정보 (역사 아카이브) ───────────────────────── */
  // history.js가 없거나 비어 있어도 화면이 깨지지 않게 기본값을 둔다.
  const ARCHIVE = window.ARCHIVE_HISTORY || { updatedAt: '', personChanges: {}, pastItems: [] };
  const ARCHIVE_PERSON_EMPTY_NOTE = function () {
    const base = String(ARCHIVE.baseDate || ARCHIVE.updatedAt || '2026-12-17').replace(/-/g, '. ').trim();
    return base + ' 기준 이후 변동 이력이 생기면 이곳에 누적됩니다.';
  };
  const ARCHIVE_LIST_EMPTY_NOTE = '매일 오전 8시 갱신 시 이전 입법·사건·기사 내역이 이곳에 역사처럼 누적됩니다.';

  function archiveDot(d) { return String(d || '').replace(/-/g, '. ').trim(); }

  // 인물 상세 — 그 사람의 변동 이력(시간 역순)
  function archivePersonSection(p) {
    const all = (ARCHIVE.personChanges || {})[String(p.id)] || [];
    const sec = el('section', { class: 'd-sec arch-person' },
      el('h3', {}, '📜 지난 정보 ', el('span', { class: 'num', text: nf.format(all.length) })));
    if (!all.length) {
      sec.appendChild(el('p', { class: 'no-news', text: ARCHIVE_PERSON_EMPTY_NOTE() }));
      return sec;
    }
    const rows = all.map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) {
      if (a.c.date !== b.c.date) return a.c.date < b.c.date ? 1 : -1;
      return b.i - a.i;
    });
    const ol = el('ol', { class: 'hist-list' });
    rows.forEach(function (r) {
      const c = r.c;
      ol.appendChild(el('li', { class: 'hist' },
        el('span', { class: 'hist-date', text: archiveDot(c.date) }),
        el('span', { class: 'hist-field', text: c.field || '변동' }),
        el('span', { class: 'hist-val' },
          el('span', { class: 'hist-before', text: c.before || '없음' }),
          el('span', { class: 'hist-arrow', text: '→', 'aria-hidden': 'true' }),
          el('span', { class: 'hist-after', text: c.after || '없음' })
        )
      ));
    });
    sec.appendChild(ol);
    sec.appendChild(el('p', { class: 'sec-note', text: '갱신 때마다 이전 값을 지우지 않고 쌓아 둡니다 · 최신순' }));
    return sec;
  }

  // 메인 하단 — 날짜별로 쌓인 지난 항목(3단 박스·티커·인물 기사에서 밀려난 것)
  const ARCHIVE_SEC = $('archive-sec');
  const ARCHIVE_TOGGLE = $('archive-toggle');
  const ARCHIVE_BODY = $('archive-body');
  const ARCHIVE_COUNT = $('archive-count');
  const ARCHIVE_NOTE = $('archive-note');
  const ARCHIVE_DAYS = $('archive-days');
  const ARCHIVE_DAY_PAGE = 12;
  let archiveRendered = false;
  let archiveOpen = false;

  function archiveGroups() {
    const items = (ARCHIVE.pastItems || []).filter(function (x) { return x && x.title; });
    const rows = items.map(function (it, i) { return { it: it, i: i }; });
    rows.sort(function (a, b) {
      if (a.it.date !== b.it.date) return a.it.date < b.it.date ? 1 : -1;
      return a.i - b.i;
    });
    const groups = [];
    let cur = null;
    rows.forEach(function (r) {
      if (!cur || cur.date !== r.it.date) { cur = { date: r.it.date, items: [] }; groups.push(cur); }
      cur.items.push(r.it);
    });
    return groups;
  }

  function archiveItemNode(it) {
    return el('li', { class: 'arch-item' },
      el('span', { class: 'arch-sec', text: it.section || '' }),
      el('span', { class: 'arch-title', text: it.title }),
      it.meta ? el('span', { class: 'arch-meta', text: it.meta }) : null
    );
  }

  function renderArchive() {
    if (archiveRendered || !ARCHIVE_DAYS) return;
    archiveRendered = true;
    const groups = archiveGroups();
    const total = groups.reduce(function (n, g) { return n + g.items.length; }, 0);
    if (ARCHIVE_COUNT) ARCHIVE_COUNT.textContent = nf.format(total) + '건';
    if (!groups.length) {
      if (ARCHIVE_NOTE) ARCHIVE_NOTE.textContent = ARCHIVE_LIST_EMPTY_NOTE;
      return;
    }
    if (ARCHIVE_NOTE) ARCHIVE_NOTE.textContent = '갱신 때마다 밀려난 이전 항목을 날짜별로 쌓아 둡니다 · 최근 500건 보관';
    groups.forEach(function (g) {
      const day = el('div', { class: 'arch-day' });
      day.appendChild(el('h4', { class: 'arch-date' },
        archiveDot(g.date) || '—', el('span', { class: 'num', text: nf.format(g.items.length) + '건' })));
      const ul = el('ul', { class: 'arch-list' });
      let shown = 0;
      function add(n) {
        const end = Math.min(g.items.length, shown + n);
        for (; shown < end; shown++) ul.appendChild(archiveItemNode(g.items[shown]));
      }
      add(ARCHIVE_DAY_PAGE);
      const more = el('button', { class: 'more-btn arch-more', type: 'button' });
      function sync() {
        const rest = g.items.length - shown;
        more.hidden = rest <= 0;
        if (rest > 0) more.textContent = '더 보기 (' + nf.format(rest) + '건)';
      }
      more.addEventListener('click', function () { add(ARCHIVE_DAY_PAGE); sync(); });
      sync();
      day.appendChild(ul);
      day.appendChild(more);
      ARCHIVE_DAYS.appendChild(day);
    });
  }

  function setArchive(open) {
    archiveOpen = open;
    ARCHIVE_TOGGLE.setAttribute('aria-expanded', open ? 'true' : 'false');
    ARCHIVE_BODY.hidden = !open;
    if (open) renderArchive();
  }

  if (ARCHIVE_TOGGLE && ARCHIVE_BODY) {
    ARCHIVE_TOGGLE.addEventListener('click', function () { setArchive(!archiveOpen); });
    if (!(ARCHIVE.pastItems || []).length) {
      // 아직 0건 — 안내 문구가 보이도록 펼친 채로 시작한다.
      renderArchive();
      setArchive(true);
    } else {
      if (ARCHIVE_COUNT) ARCHIVE_COUNT.textContent = nf.format(ARCHIVE.pastItems.length) + '건';
      setArchive(false);
    }
  }

  /* ───────────────────────── ① 경제·기업 현안 티커 ───────────────────────── */
  const tickerView = $('ticker-view');
  const tickerTrack = $('ticker-track');
  const tickerList = $('ticker-list');
  const tickerMore = $('ticker-more');

  function startMarquee() {
    const noop = { reset: function () {}, pause: function () {}, resume: function () {} };
    if (!tickerTrack || !tickerView) return noop;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return noop;
    let x = 0, paused = false, last = 0, raf = null;
    const SPEED = 34;
    function step(ts) {
      if (!last) last = ts;
      const dt = Math.min(80, ts - last) / 1000;
      last = ts;
      if (!paused) {
        x -= SPEED * dt;
        const width = tickerTrack.scrollWidth || 0;
        if (width && -x > width + 40) x = tickerView.clientWidth;
        tickerTrack.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
      }
      raf = window.requestAnimationFrame(step);
    }
    raf = window.requestAnimationFrame(step);
    function pause() { paused = true; }
    function resume() { paused = false; last = 0; }
    ['mouseenter', 'touchstart', 'focusin'].forEach(function (ev) { tickerView.addEventListener(ev, pause, { passive: true }); });
    ['mouseleave', 'touchend', 'focusout'].forEach(function (ev) { tickerView.addEventListener(ev, resume, { passive: true }); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (raf) window.cancelAnimationFrame(raf); raf = null; }
      else if (!raf) { last = 0; raf = window.requestAnimationFrame(step); }
    });
    return {
      reset: function () { x = 0; last = 0; tickerTrack.style.transform = 'translateX(0px)'; },
      pause: pause,
      resume: resume
    };
  }

  (function buildTicker() {
    const arts = (T.articles || []).slice();
    if (!arts.length) { $('ticker').hidden = true; return; }

    function paintTrack() {
      parkStaticLinks(tickerTrack);
      tickerTrack.textContent = '';
      arts.forEach(function (a) {
        const item = el('span', { class: 'tk-item' },
          el('span', { class: 'tk-o', text: OUTLET_NAME[a.s] || a.s }),
          takeStaticLink(a.u, 'tk-a', a.t),
          el('span', { class: 'tk-d', text: String(a.d).replace(/-/g, '.') })
        );
        tickerTrack.appendChild(item);
        tickerTrack.appendChild(el('span', { class: 'tk-sep', text: '│' }));
      });
    }

    function paintList() {
      parkStaticLinks(tickerList);
      tickerList.textContent = '';
      arts.forEach(function (a) {
        tickerList.appendChild(el('div', { class: 'tk-row' },
          outletBadge(a.s),
          takeStaticLink(a.u, 'tk-row-a', a.t),
          el('span', { class: 'tk-d', text: String(a.d).replace(/-/g, '.') })
        ));
      });
    }

    let open = false;
    const marquee = startMarquee();
    paintTrack();
    tickerMore.addEventListener('click', function () {
      open = !open;
      tickerMore.textContent = open ? '접기' : '더 보기';
      tickerMore.setAttribute('aria-expanded', open ? 'true' : 'false');
      marquee.pause();
      if (open) {
        parkStaticLinks(tickerTrack);
        tickerTrack.textContent = '';
        marquee.reset();
        tickerList.hidden = false;
        paintList();
      } else {
        tickerList.hidden = true;
        paintTrack();
        marquee.reset();
        marquee.resume();
      }
    });
  })();

  /* ───────────────────────── ② 3단 박스: 경제 뉴스 / 사건·사고 / 경제 정보 ───────────────────────── */
  function renderCaseBox(cfg) {
    const list = $(cfg.list);
    const note = $(cfg.note);
    const toggle = $(cfg.toggle);
    const items = cfg.items || [];
    if (!list) return;
    const PREVIEW = 5;
    const STEP = 10;
    let count = Math.min(PREVIEW, items.length);
    if (note) note.textContent = nf.format(items.length) + '건 · ' + cfg.basis;

    function paint() {
      parkStaticLinks(list);
      list.textContent = '';
      const shown = items.slice(0, count);
      shown.forEach(function (c) {
        const li = el('li', { class: 'case' });
        const metaTop = el('div', { class: 'case-meta' });
        if (c.badge) metaTop.appendChild(el('span', { class: 'case-badge', 'data-b': c.badge, text: c.badge }));
        if (c.tag) metaTop.appendChild(el('span', { class: 'case-court', text: c.tag }));
        if (c.person) metaTop.appendChild(el('span', { class: 'case-person', text: c.person }));
        if (metaTop.childNodes.length) li.appendChild(metaTop);
        li.appendChild(takeStaticLink(c.u, 'case-name', c.t));
        if (c.sum) li.appendChild(el('p', { class: 'case-sum', text: c.sum }));
        const meta = el('div', { class: 'case-meta' });
        meta.appendChild(el('span', { class: 'case-date', text: String(c.date || c.d || '').replace(/-/g, '.') }));
        if (OUTLET_NAME[c.s]) meta.appendChild(outletBadge(c.s));
        else meta.appendChild(sourceBadge(c));
        li.appendChild(meta);
        list.appendChild(li);
      });
      if (toggle) {
        toggle.hidden = items.length <= PREVIEW;
        if (count >= items.length) {
          toggle.textContent = '접기';
        } else {
          const nextAdd = Math.min(STEP, items.length - count);
          toggle.textContent = '더 보기 (+' + nf.format(nextAdd) + '건)';
        }
      }
    }
    if (toggle) {
      toggle.addEventListener('click', function () {
        if (count < items.length) count = Math.min(items.length, count + STEP);
        else count = Math.min(PREVIEW, items.length);
        paint();
      });
    }
    paint();
  }

  renderCaseBox({
    list: 'interest-list', note: 'interest-note', toggle: 'interest-toggle',
    items: (E.interest || []).map(function (a) { return { t: a.t, s: a.s, d: a.d, u: a.u, tag: a.tag }; }),
    basis: '주제별 상위'
  });
  renderCaseBox({
    list: 'incidents-list', note: 'incidents-note', toggle: 'incidents-toggle',
    items: (E.incidents || []).map(function (a) {
      return { t: a.t, s: a.s, d: a.d, u: a.u, tag: a.tag, person: a.name, sum: a.sum };
    }),
    basis: '실제 보도'
  });
  renderCaseBox({
    list: 'info-list', note: 'info-note', toggle: 'info-toggle',
    items: (E.info || []).map(function (a) {
      return { t: a.t, s: a.s, src: a.src, d: a.d, u: a.u, tag: a.tag, sum: a.sum };
    }),
    basis: '상식·해외·혜택'
  });

  /* ───────────────────────── 필터 UI ───────────────────────── */
  (function buildSheetChips() {
    const items = [{ key: '', label: '전체', count: PEOPLE.length }];
    SHEETS.forEach(function (s) { items.push({ key: s, label: s, count: SHEET_COUNT[s] || 0 }); });
    items.forEach(function (it) {
      const b = el('button', { class: 'chip', type: 'button', 'aria-pressed': it.key === '' ? 'true' : 'false' },
        it.label, el('span', { class: 'num', text: nf.format(it.count) }));
      b.dataset.key = it.key;
      b.addEventListener('click', function () {
        state.sheet = it.key;
        sheetChipsEl.querySelectorAll('.chip').forEach(function (c) {
          c.setAttribute('aria-pressed', c.dataset.key === it.key ? 'true' : 'false');
        });
        buildGroupSelect();
        buildMarketSelect();
        refreshList();
      });
      sheetChipsEl.appendChild(b);
    });
  })();

  function inScope(p) {
    if (state.sheet && (p.sheets || '').split(',').indexOf(state.sheet) < 0) return false;
    return true;
  }

  // 선택지에 그룹/시장/업종/지역/상태별 개수를 채운다(현재 시트 범위 기준)
  function optionsFrom(mapFn) {
    const c = {};
    PEOPLE.forEach(function (p) {
      if (!inScope(p)) return;
      mapFn(p).forEach(function (v) { if (v) c[v] = (c[v] || 0) + 1; });
    });
    return c;
  }
  function fillSelect(sel, placeholder, counts, orderFn, desired) {
    const want = desired !== undefined ? desired : sel.value;
    sel.textContent = '';
    sel.appendChild(el('option', { value: '', text: placeholder }));
    let keys = Object.keys(counts);
    if (orderFn) keys.sort(orderFn);
    else keys.sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b, 'ko'); });
    keys.forEach(function (k) {
      sel.appendChild(el('option', { value: k, text: k + ' (' + nf.format(counts[k]) + ')' }));
    });
    sel.value = counts[want] ? want : '';
    return counts[want] ? want : '';
  }

  function buildGroupSelect(desired) {
    const c = optionsFrom(function (p) { return [p.group]; });
    state.group = fillSelect(groupSelect, '기업집단 전체', c, null, desired);
  }
  function buildMarketSelect(desired) {
    const c = optionsFrom(function (p) { return (p.market || '').split(','); });
    state.market = fillSelect(marketSelect, '시장 전체', c, function (a, b) {
      const ia = MARKET_ORDER.indexOf(a), ib = MARKET_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b, 'ko');
    }, desired);
  }
  function buildIndustrySelect(desired) {
    const c = optionsFrom(function (p) { return [p.industry]; });
    state.industry = fillSelect(industrySelect, '업종 전체', c, null, desired);
  }
  function buildRegionSelect(desired) {
    const c = optionsFrom(function (p) { return [p.sd]; });
    state.sd = fillSelect(regionSelect, '지역 전체', c, null, desired);
  }
  function buildStatusSelect(desired) {
    const c = optionsFrom(function (p) { return (p.statusAll || p.status || '').split(','); });
    state.status = fillSelect(statusSelect, '활동 여부 전체', c, function (a, b) {
      const ia = STATUS_ORDER.indexOf(a), ib = STATUS_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b, 'ko');
    }, desired);
  }

  buildGroupSelect(); buildMarketSelect(); buildIndustrySelect(); buildRegionSelect(); buildStatusSelect();

  groupSelect.addEventListener('change', function () { state.group = groupSelect.value; refreshList(); });
  marketSelect.addEventListener('change', function () { state.market = marketSelect.value; refreshList(); });
  industrySelect.addEventListener('change', function () { state.industry = industrySelect.value; refreshList(); });
  regionSelect.addEventListener('change', function () { state.sd = regionSelect.value; refreshList(); });
  statusSelect.addEventListener('change', function () { state.status = statusSelect.value; refreshList(); });

  let qTimer = null;
  qEl.addEventListener('input', function () {
    clearTimeout(qTimer);
    qTimer = setTimeout(function () {
      state.q = qEl.value;
      clearQEl.classList.toggle('show', qEl.value.length > 0);
      refreshList();
    }, 120);
  });
  clearQEl.addEventListener('click', function () {
    qEl.value = '';
    state.q = '';
    clearQEl.classList.remove('show');
    refreshList();
    qEl.focus();
  });
  onlyNewsEl.addEventListener('change', function () { state.onlyNews = onlyNewsEl.checked; refreshList(); });
  sortSelect.addEventListener('change', function () { state.sort = sortSelect.value; refreshList(); });

  /* ───────────────────────── 기사를 모은 주요 인물 ───────────────────────── */
  let topFeaturedId = null;
  (function buildFeatured() {
    const ids = (N.meta && N.meta.targetIds) || Object.keys(NEWS_PERSONS).map(Number);
    const items = ids.map(function (id) { return { p: BY_ID.get(id), n: NEWS_COUNT[String(id)] || 0 }; })
      .filter(function (x) { return x.p && x.n > 0; })
      .sort(function (a, b) { return b.n - a.n || a.p.id - b.p.id; });
    topFeaturedId = items.length ? items[0].p.id : null;
    items.forEach(function (x) {
      const b = el('button', { class: 'fchip', type: 'button', 'aria-label': x.p.name + ' 기사 ' + x.n + '건 보기' },
        displayName(x.p), el('span', { class: 'stamp', text: String(x.n) }));
      b.addEventListener('click', function () { openPerson(x.p.id); });
      featuredList.appendChild(b);
    });
    if (featuredNote) {
      featuredNote.textContent = '기사 ' + nf.format((N.meta && N.meta.totalArticles) || 0) + '건 · ' + items.length + '명';
    }
  })();

  (function setupFeaturedNav() {
    if (!featPrev || !featNext) return;
    const STEP = 280;
    function edges() {
      const max = featuredList.scrollWidth - featuredList.clientWidth;
      const x = featuredList.scrollLeft;
      featPrev.disabled = x <= 2;
      featNext.disabled = max <= 2 || x >= max - 2;
    }
    featPrev.addEventListener('click', function () { featuredList.scrollBy({ left: -STEP, behavior: 'smooth' }); });
    featNext.addEventListener('click', function () { featuredList.scrollBy({ left: STEP, behavior: 'smooth' }); });
    featuredList.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    setTimeout(edges, 60);
    window.addEventListener('load', edges);
  })();

  /* ───────────────────────── 목록 ───────────────────────── */
  function computeFiltered() {
    const q = state.q.trim().toLowerCase().replace(/\s+/g, ' ');
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    const out = [];
    for (let i = 0; i < PEOPLE.length; i++) {
      const p = PEOPLE[i];
      if (state.sheet && (p.sheets || '').split(',').indexOf(state.sheet) < 0) continue;
      if (state.group && p.group !== state.group) continue;
      if (state.market && (p.market || '').split(',').indexOf(state.market) < 0) continue;
      if (state.industry && p.industry !== state.industry) continue;
      if (state.sd && p.sd !== state.sd) continue;
      if (state.status && (p.statusAll || p.status || '').split(',').indexOf(state.status) < 0) continue;
      if (state.onlyNews && !(NEWS_COUNT[String(p.id)] > 0)) continue;
      if (tokens.length) {
        let ok = true;
        for (let t = 0; t < tokens.length; t++) {
          if (p._idx.indexOf(tokens[t]) < 0) { ok = false; break; }
        }
        if (!ok) continue;
      }
      out.push(p);
    }
    if (state.sort === 'name') out.sort(function (a, b) { return displayName(a).localeCompare(displayName(b), 'ko') || a.id - b.id; });
    else if (state.sort === 'news') out.sort(function (a, b) { return (NEWS_COUNT[String(b.id)] || 0) - (NEWS_COUNT[String(a.id)] || 0) || a.id - b.id; });
    else out.sort(function (a, b) { return a.id - b.id; });
    return out;
  }

  function personItem(p) {
    const li = el('li');
    const meta = el('div', { class: 'p-meta' });
    meta.appendChild(el('span', { class: 'p-duty', text: p.dutyAll || p.duty || '—' }));
    if (p.orgs && p.orgs !== (p.dutyAll || '')) {
      meta.appendChild(el('span', { class: 'sep', text: '·' }));
      meta.appendChild(el('span', { class: 'p-org', text: p.orgs }));
    }
    if (p.market) {
      meta.appendChild(el('span', { class: 'sep', text: '·' }));
      meta.appendChild(el('span', { text: p.market.replace(/,/g, '·') }));
    }
    if (p.group) {
      meta.appendChild(el('span', { class: 'sep', text: '·' }));
      meta.appendChild(el('span', { class: 'p-duty2', text: p.group }));
    }
    if (p.sd) {
      meta.appendChild(el('span', { class: 'sep', text: '·' }));
      meta.appendChild(el('span', { text: p.sd }));
    }
    const btn = el('button', { class: 'person', type: 'button', 'data-id': String(p.id) },
      el('div', { class: 'p-top' },
        el('span', { class: 'p-name', text: displayName(p) }),
        el('span', { class: 'p-sheet', text: sheetShort(p) }),
        statusBadge(p),
        (NEWS_COUNT[String(p.id)] > 0) ? el('span', { class: 'p-news', text: '기사 ' + NEWS_COUNT[String(p.id)] }) : null
      ),
      meta
    );
    btn.addEventListener('click', function () { openPerson(p.id); });
    li.appendChild(btn);
    return li;
  }

  function updateResultsCount() {
    const total = state.filtered.length;
    const hasCond = !!(state.q.trim() || state.sheet || state.group || state.market || state.industry || state.sd || state.status || state.onlyNews);
    resultsCountEl.textContent = '';
    if (hasCond) {
      resultsCountEl.append('조건에 맞는 인물 ', el('strong', { text: nf.format(total) }), '명');
      if (state.q.trim()) resultsCountEl.append(' · 검색어 ', el('span', { class: 'q-tag', text: '“' + state.q.trim() + '”' }));
    } else {
      resultsCountEl.append('전체 ', el('strong', { text: nf.format(total) }), '명');
    }
  }

  function appendChunk() {
    if (state.rendered >= state.filtered.length) return;
    const end = Math.min(state.filtered.length, state.rendered + CHUNK);
    const frag = document.createDocumentFragment();
    for (let i = state.rendered; i < end; i++) frag.appendChild(personItem(state.filtered[i]));
    listEl.appendChild(frag);
    state.rendered = end;
    const rest = state.filtered.length - state.rendered;
    moreWrap.hidden = rest <= 0;
    if (rest > 0) moreBtn.textContent = '더 보기 (' + nf.format(rest) + '명 남음)';
    markActive();
  }

  function refreshList() {
    state.filtered = computeFiltered();
    state.rendered = 0;
    listEl.textContent = '';
    emptyEl.hidden = state.filtered.length !== 0;
    if (state.filtered.length === 0) emptyEl.textContent = '조건에 맞는 인물이 없습니다. 검색어나 필터를 바꿔 보세요.';
    updateResultsCount();
    appendChunk();
  }

  moreBtn.addEventListener('click', appendChunk);

  /* ───────────────────────── 상세 패널 ───────────────────────── */
  function markActive() {
    listEl.querySelectorAll('.person.active').forEach(function (n) { n.classList.remove('active'); });
    if (state.selectedId != null) {
      const cur = listEl.querySelector('.person[data-id="' + state.selectedId + '"]');
      if (cur) cur.classList.add('active');
    }
  }

  function openPerson(id) {
    const p = BY_ID.get(id);
    if (!p) return;
    state.selectedId = id;
    renderDetail(p);
    detailEl.classList.add('open');
    detailEl.scrollTop = 0;
    markActive();
  }

  function closeDetail() {
    state.selectedId = null;
    detailEl.classList.remove('open');
    markActive();
  }

  function renderDetail(p) {
    parkStaticLinks(detailEl);
    detailEl.textContent = '';

    const closeBtn = el('button', { class: 'd-close', type: 'button', 'aria-label': '상세 닫기', text: '✕' });
    closeBtn.addEventListener('click', closeDetail);
    detailEl.appendChild(closeBtn);

    detailEl.appendChild(el('p', { class: 'd-kicker', text: (p.sheets || '').split(',').join(' · ') + ' · No. ' + (p.no || p.id) }));
    detailEl.appendChild(el('h2', { class: 'd-name', text: displayName(p) }));
    const badges = el('div', { class: 'd-badges' });
    (p.dutyAll || '').split(' · ').filter(Boolean).forEach(function (d) { badges.appendChild(dutyBadge(d)); });
    if (statusBadge(p)) badges.appendChild(statusBadge(p));
    if (p.market) badges.appendChild(el('span', { class: 'badge plain', text: p.market.replace(/,/g, ' · ') }));
    detailEl.appendChild(badges);

    const lead = [p.orgs || p.org, p.status].filter(Boolean).join(' · ');
    detailEl.appendChild(el('p', { class: 'd-lead', text: lead || '—' }));
    detailEl.appendChild(el('hr', { class: 'd-rule' }));

    // 기본 정보
    const facts = el('dl', { class: 'facts' });
    function fact(k, v) {
      if (!v) return;
      facts.appendChild(el('dt', { text: k }));
      facts.appendChild(el('dd', { text: v }));
    }
    fact('현재 직위·직무', p.dutyAll || p.duty);
    fact('소속', p.orgs || p.org);
    fact('시트 구분', (p.sheets || '').split(',').join(' · '));
    fact('소속 기업집단', p.group);
    fact('시장', p.market ? p.market.replace(/,/g, ' · ') : null);
    fact('업종', p.industry);
    fact('지역', p.sd);
    fact('취임 시기', fmtStart(p));
    fact('임기 종료', p.end);
    fact('활동 여부', p.statusAll ? p.statusAll.split(',').join(' · ') : p.status);
    if (p.rank) fact('기업집단 순위', p.rank + '위');
    if (p.assets) fact('자산총액', fmtAssets(p.assets));
    if (p.affiliates) fact('계열사 수', nf.format(p.affiliates) + '개');
    if (p.firstYear) fact('총수로 처음 나온 해', p.firstYear + '년');
    if (p.designation) fact('지정 구분', p.designation);
    if (p.corpName) fact('총수(동일인) 법인', p.corpName);
    if (p.ticker) fact('종목코드', p.ticker + (p.listedAt ? ' · 상장 ' + p.listedAt : ''));
    if (p.lastChange) fact('최근 대표 변경 공시일', p.lastChange);
    if (p.category) fact('분류', p.category);
    if (p.pubType) fact('공공기관 유형', p.pubType);
    if (p.ministry) fact('주무부처', p.ministry);
    if (p.confirmed) fact('공시 기준일', p.confirmed);
    if (p.note) fact('비고', p.note);
    if (p.linkUrl) {
      facts.appendChild(el('dt', { text: '원표 출처' }));
      facts.appendChild(el('dd', { class: 'sub' }, takeStaticLink(p.linkUrl, 'fact-link', (p.src || '출처') + ' ↗')));
    } else if (p.src) {
      fact('원표 출처', p.src);
    }
    detailEl.appendChild(el('section', { class: 'd-sec' }, el('h3', { text: '기본 정보' }), facts));

    // 📜 지난 정보 — 이 인물의 변동 이력
    detailEl.appendChild(archivePersonSection(p));

    // 겸직·역할
    if ((p._roles || []).length > 1) {
      const roleBox = el('div', { class: 'roles' });
      p._roles.forEach(function (r) {
        const card = el('div', { class: 'role-card' });
        card.appendChild(el('div', { class: 'role-head' },
          el('span', { class: 'role-duty', text: r.duty || r.org || '—' }),
          el('span', { class: 'badge plain', text: r.s })
        ));
        const meta = el('div', { class: 'role-meta' });
        const bits = [];
        if (r.org) bits.push(r.org);
        if (r.group && r.group !== r.org) bits.push('기업집단 ' + r.group);
        if (r.market) bits.push(r.market);
        if (r.industry) bits.push(r.industry);
        if (r.sd) bits.push(r.sd);
        if (r.start) bits.push('취임 ' + r.start + (r.startBasis ? ' (' + r.startBasis + ')' : ''));
        if (r.end) bits.push('임기 끝 ' + r.end);
        if (r.status) bits.push(r.status);
        if (r.category) bits.push(r.category);
        if (r.pubType) bits.push(r.pubType);
        if (r.ministry) bits.push(r.ministry);
        if (r.ticker) bits.push(r.ticker + (r.listedAt ? ' · 상장 ' + r.listedAt : ''));
        if (r.lastChange) bits.push('최근 대표 변경 공시일 ' + r.lastChange);
        if (r.confirmed) bits.push('공시 기준일 ' + r.confirmed);
        if (r.rank) bits.push(r.rank + '위');
        if (r.assets) bits.push('자산총액 ' + fmtAssets(r.assets));
        if (r.affiliates) bits.push('계열사 ' + nf.format(r.affiliates) + '개');
        if (r.firstYear) bits.push('총수 첫 지정 ' + r.firstYear + '년');
        if (r.designation) bits.push(r.designation);
        if (r.corpName) bits.push('총수법인 ' + r.corpName);
        bits.forEach(function (b, i) {
          if (i) meta.appendChild(el('span', { class: 'sep', text: '·' }));
          meta.appendChild(el('span', { text: b }));
        });
        card.appendChild(meta);
        if (r.note) card.appendChild(el('p', { class: 'role-note', text: r.note }));
        if (r.u) card.appendChild(el('p', { class: 'role-note' }, takeStaticLink(r.u, 'fact-link', (r.src || '출처') + ' ↗')));
        else if (r.src) card.appendChild(el('p', { class: 'role-note', text: '출처 · ' + r.src }));
        roleBox.appendChild(card);
      });
      detailEl.appendChild(el('section', { class: 'd-sec' },
        el('h3', {}, '겸직·역할 ', el('span', { class: 'num', text: String(p._roles.length) })), roleBox));
    }

    // 수록 기사
    const arts = NEWS_PERSONS[String(p.id)] || [];
    const artHead = el('h3', {}, '수록 기사 ', el('span', { class: 'num', text: String(arts.length) }));
    const artSec = el('section', { class: 'd-sec' }, artHead);
    if (arts.length) {
      const counts = { all: arts.length };
      const outletCount = {};
      OUTLET_CATS.forEach(function (c) { counts[c.key] = 0; });
      arts.forEach(function (a) {
        outletCount[a.s] = (outletCount[a.s] || 0) + 1;
        const k = OUTLET_CAT[a.s] || 'daily';
        counts[k] = (counts[k] || 0) + 1;
      });
      let filter = 'all';
      const chips = el('div', { class: 'chips art-chips', role: 'group', 'aria-label': '매체 분류 필터' });
      const listBox = el('div', { class: 'art-box' });

      function makeChip(label, key, n) {
        const b = el('button', { class: 'chip sm', type: 'button', 'aria-pressed': filter === key ? 'true' : 'false' },
          label, el('span', { class: 'num', text: String(n) }));
        b.addEventListener('click', function () { filter = key; paint(); });
        return b;
      }
      function paint() {
        chips.textContent = '';
        chips.appendChild(makeChip('전체', 'all', counts.all));
        OUTLET_CATS.forEach(function (c) {
          if (!counts[c.key]) return;
          chips.appendChild(makeChip(c.label, c.key, counts[c.key]));
        });
        if (filter.indexOf('o:') === 0) {
          const code = filter.slice(2);
          chips.appendChild(makeChip(OUTLET_NAME[code] || code, filter, outletCount[code] || 0));
        }
        parkStaticLinks(listBox);
        listBox.textContent = '';
        const rows = arts.filter(function (a) {
          if (filter === 'all') return true;
          if (filter.indexOf('o:') === 0) return a.s === filter.slice(2);
          return (OUTLET_CAT[a.s] || 'daily') === filter;
        });
        if (!rows.length) {
          listBox.appendChild(el('p', { class: 'no-news', text: '이 분류로 수록된 기사가 없습니다.' }));
          return;
        }
        const ol = el('ol', { class: 'arts' });
        rows.forEach(function (a) {
          const li = el('li', { class: 'art' });
          const badge = outletBadge(a.s);
          badge.classList.add('tappable');
          badge.title = (OUTLET_NAME[a.s] || a.s) + ' 기사만 보기';
          badge.addEventListener('click', function () { filter = 'o:' + a.s; paint(); });
          li.appendChild(el('div', { class: 'art-meta' }, badge, el('span', { class: 'art-date', text: a.d.replace(/-/g, '.') })));
          li.appendChild(takeStaticLink(a.u, 'art-title', a.t));
          ol.appendChild(li);
        });
        listBox.appendChild(ol);
      }
      artSec.appendChild(chips);
      artSec.appendChild(listBox);
      artSec.appendChild(el('p', {
        class: 'sec-note',
        text: '최근 1년 기사·영상 기준 · 매체별 최신순 · 매체 배지를 누르면 그 매체 기사만 보입니다. 제목을 누르면 원문이 열립니다.'
      }));
      paint();
    } else {
      artSec.appendChild(el('p', { class: 'no-news', text: '이 사람으로 수록된 기사는 아직 없습니다. 아래 매체 버튼으로 최신 기사를 바로 찾아볼 수 있습니다.' }));
    }
    detailEl.appendChild(artSec);

    // 매체별 바로 검색
    const groups = el('div', { class: 'outlet-groups' });
    OUTLET_CATS.forEach(function (c) {
      const group = OUTLET_DEFS.filter(function (o) { return o.cat === c.key; });
      if (!group.length) return;
      const box = el('div', { class: 'outlet-group' });
      box.appendChild(el('p', { class: 'outlet-group-head' }, c.label, el('span', { class: 'num', text: String(group.length) })));
      const grid = el('div', { class: 'outlet-links' });
      group.forEach(function (o) {
        grid.appendChild(el('a', {
          class: 'outlet-btn', 'data-o': o.code, 'data-cat': o.cat,
          href: o.url(displayName(p)), text: o.name
        }));
      });
      box.appendChild(grid);
      groups.appendChild(box);
    });
    const gurl = 'https://news.google.com/search?q=' + encodeURIComponent('"' + displayName(p) + '"') + '&hl=ko&gl=KR&ceid=KR:ko';
    const gLink = el('a', { class: 'gnews-link', href: gurl, text: '구글 뉴스에서 “' + displayName(p) + '” 전체 기사 보기 ↗' });
    detailEl.appendChild(el('section', { class: 'd-sec', id: 'outlet-search-sec' },
      el('h3', {}, nf.format(OUTLET_DEFS.length) + '개 매체에서 최신 기사 바로 찾기'),
      groups,
      gLink,
      el('p', { class: 'sec-note', text: '버튼을 누르면 각 매체의 기사 검색 결과가 열립니다(일부 매체는 구글 뉴스의 매체 한정 검색).' })
    ));
  }

  /* ───────────────────────── ③ 업종·집단별 탭 ───────────────────────── */
  function renderSummaryStrip() {
    const strip = $('sum-strip');
    strip.textContent = '';
    const multi = (D.meta && D.meta.multiRolePersons) || PEOPLE.filter(function (p) { return (p._roles || []).length > 1; }).length;
    const cells = [
      { k: '전체 인물', v: PEOPLE.length, cls: '' },
      { k: '기업집단 총수', v: SHEET_COUNT['기업집단 총수'] || 0, cls: '' },
      { k: '상장사 대표이사', v: SHEET_COUNT['상장사 대표이사'] || 0, cls: '' },
      { k: '경제단체·금융', v: SHEET_COUNT['경제단체·금융'] || 0, cls: '' },
      { k: '공공기관장', v: SHEET_COUNT['공공기관장'] || 0, cls: '' },
      { k: '겸직 인물', v: multi, cls: '' }
    ];
    cells.forEach(function (c) {
      strip.appendChild(el('div', { class: 'sum-cell ' + c.cls },
        el('span', { class: 'k', text: c.k }),
        el('span', { class: 'v', text: nf.format(Number(c.v) || 0) })
      ));
    });
  }

  function filterTo(cfg) {
    state.sheet = cfg.sheet || '';
    state.group = cfg.group || '';
    state.market = cfg.market || '';
    state.industry = cfg.industry || '';
    state.sd = cfg.sd || '';
    state.status = '';
    state.q = '';
    qEl.value = '';
    clearQEl.classList.remove('show');
    sheetChipsEl.querySelectorAll('.chip').forEach(function (c) {
      c.setAttribute('aria-pressed', c.dataset.key === state.sheet ? 'true' : 'false');
    });
    buildGroupSelect(state.group);
    buildMarketSelect(state.market);
    buildIndustrySelect(state.industry);
    buildRegionSelect(state.sd);
    buildStatusSelect('');
    setTab('people');
    refreshList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function groupCard(title, subLines, counts, onClick) {
    const card = el('article', { class: 'com-card', role: onClick ? 'button' : null, tabindex: onClick ? '0' : null });
    card.appendChild(el('h3', { class: 'com-name', text: title }));
    (subLines || []).forEach(function (s) { if (s) card.appendChild(el('p', { class: 'com-sub', text: s })); });
    const box = el('div', { class: 'com-members' });
    (counts || []).forEach(function (c) {
      if (!c.v) return;
      box.appendChild(el('span', { class: 'm-chip', text: c.k + ' ' + nf.format(c.v) }));
    });
    card.appendChild(box);
    if (onClick) {
      card.addEventListener('click', onClick);
      card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } });
      card.style.cursor = 'pointer';
    }
    return card;
  }

  function buildCounts(fn) {
    const c = {};
    PEOPLE.forEach(function (p) {
      fn(p).forEach(function (v) { if (v) c[v] = (c[v] || 0) + 1; });
    });
    return c;
  }

  function renderGroups() {
    renderSummaryStrip();
    $('org-head').textContent = '';
    $('org-head').append('전체 인물 ', el('strong', { text: nf.format(PEOPLE.length) }), '명 · ',
      '카드를 누르면 그 조건의 인물만 모아 봅니다 (겸직 인물은 각 시트에 함께 셉니다)');

    // 시트별
    const sheetGrid = $('sheet-grid');
    sheetGrid.textContent = '';
    $('sheet-head-num').textContent = String(SHEETS.length);
    SHEETS.forEach(function (s) {
      const n = SHEET_COUNT[s] || 0;
      const subs = [];
      if (s === '기업집단 총수') subs.push('공정위 지정 102개 집단 동일인(법인 대표 포함)');
      if (s === '상장사 대표이사') subs.push('코스피·코스닥·코넥스 상장사 대표');
      if (s === '경제단체·금융') subs.push('경제단체·금융지주·금융협회 대표');
      if (s === '공공기관장') subs.push('공기업·준정부기관·기타공공기관 기관장');
      sheetGrid.appendChild(groupCard(s, subs, [{ k: '인물', v: n }], function () { filterTo({ sheet: s }); }));
    });

    // 시장별
    const marketGrid = $('market-grid');
    marketGrid.textContent = '';
    const mkCounts = buildCounts(function (p) { return (p.market || '').split(','); });
    $('market-head-num').textContent = String(Object.keys(mkCounts).length);
    MARKET_ORDER.forEach(function (m) {
      if (!mkCounts[m]) return;
      marketGrid.appendChild(groupCard(m, ['상장사 대표이사'], [{ k: '인물', v: mkCounts[m] }],
        function () { filterTo({ sheet: '상장사 대표이사', market: m }); }));
    });

    // 주요 기업집단
    const groupGrid = $('group-grid');
    groupGrid.textContent = '';
    const gCounts = buildCounts(function (p) { return [p.group]; });
    const gKeys = Object.keys(gCounts).sort(function (a, b) { return gCounts[b] - gCounts[a] || a.localeCompare(b, 'ko'); });
    $('group-head-num').textContent = nf.format(gKeys.length) + '개';
    gKeys.slice(0, 20).forEach(function (g) {
      groupGrid.appendChild(groupCard(g, ['소속 기업'], [{ k: '인물', v: gCounts[g] }],
        function () { filterTo({ group: g }); }));
    });

    // 업종별
    const indGrid = $('industry-grid');
    indGrid.textContent = '';
    const iCounts = buildCounts(function (p) { return [p.industry]; });
    const iKeys = Object.keys(iCounts).sort(function (a, b) { return iCounts[b] - iCounts[a] || a.localeCompare(b, 'ko'); });
    $('industry-head-num').textContent = nf.format(iKeys.length) + '개';
    const iLimit = state.industryExpanded ? 60 : 18;
    iKeys.slice(0, iLimit).forEach(function (k) {
      indGrid.appendChild(groupCard(k, null, [{ k: '인물', v: iCounts[k] }],
        function () { filterTo({ industry: k }); }));
    });
    const iMoreWrap = $('industry-more-wrap');
    const iMore = $('industry-more');
    iMoreWrap.hidden = iKeys.length <= 18;
    iMore.textContent = state.industryExpanded ? '접기' : '업종 더 보기 (' + (Math.min(60, iKeys.length) - 18) + '개)';
    iMore.onclick = function () { state.industryExpanded = !state.industryExpanded; renderGroups(); };

    // 지역별
    const rGrid = $('region-grid');
    rGrid.textContent = '';
    const rCounts = buildCounts(function (p) { return [p.sd]; });
    const rKeys = Object.keys(rCounts).sort(function (a, b) { return rCounts[b] - rCounts[a] || a.localeCompare(b, 'ko'); });
    $('region-head-num').textContent = nf.format(rKeys.length) + '개';
    rKeys.slice(0, 20).forEach(function (k) {
      rGrid.appendChild(groupCard(k, ['상장사 소재지'], [{ k: '인물', v: rCounts[k] }],
        function () { filterTo({ sd: k }); }));
    });

    // 공공기관 유형
    const ptGrid = $('pubtype-grid');
    ptGrid.textContent = '';
    const ptCounts = {};
    PEOPLE.forEach(function (p) { if (p.pubType) ptCounts[p.pubType] = (ptCounts[p.pubType] || 0) + 1; });
    Object.keys(ptCounts).sort(function (a, b) { return ptCounts[b] - ptCounts[a]; }).forEach(function (k) {
      ptGrid.appendChild(groupCard(k, ['공공기관장'], [{ k: '인물', v: ptCounts[k] }], null));
    });

    // 경제단체 분류
    const ecGrid = $('econcat-grid');
    ecGrid.textContent = '';
    const ecCounts = {};
    PEOPLE.forEach(function (p) { if (p.category) ecCounts[p.category] = (ecCounts[p.category] || 0) + 1; });
    Object.keys(ecCounts).sort(function (a, b) { return ecCounts[b] - ecCounts[a]; }).forEach(function (k) {
      ecGrid.appendChild(groupCard(k, ['경제단체·금융'], [{ k: '인물', v: ecCounts[k] }], null));
    });

    $('mil-note').textContent = '※ 겸직 인물(예: 최태원 SK 총수·대한상의 회장)은 하나의 인물 레코드에 역할을 여러 개 담아 한 번만 세되, 시트별 카드에는 각 시트에 포함해 셉니다.';
  }

  /* ───────────────────────── 탭 ───────────────────────── */
  function setTab(name) {
    state.tab = name;
    document.querySelectorAll('.tab').forEach(function (t) {
      t.setAttribute('aria-selected', t.dataset.tab === name ? 'true' : 'false');
    });
    $('panel-people').hidden = name !== 'people';
    $('panel-groups').hidden = name !== 'groups';
  }
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () { setTab(t.dataset.tab); });
  });

  /* ───────────────────────── 시작 ───────────────────────── */
  renderGroups();
  refreshList();

  if (window.matchMedia && window.matchMedia('(min-width: 960px)').matches) {
    if (topFeaturedId != null) {
      openPerson(topFeaturedId);
      detailEl.scrollTop = 0;
    }
  }

  /* ───────────────────────── 외부 링크 새 탭 열기 보강 (GitHub Pages판) ───────────────────────── */
  (function externalLinkGuard() {
    function mark(a) {
      if (!a || a.nodeType !== 1 || a.tagName !== 'A') return;
      const h = a.getAttribute('href');
      if (h && /^https?:\/\//i.test(h)) {
        if (a.getAttribute('target') !== '_blank') a.setAttribute('target', '_blank');
        if (a.getAttribute('rel') !== 'noopener noreferrer') a.setAttribute('rel', 'noopener noreferrer');
      }
    }
    function scan(root) {
      if (!root || root.nodeType !== 1) return;
      if (root.tagName === 'A') mark(root);
      if (root.querySelectorAll) root.querySelectorAll('a[href]').forEach(mark);
    }
    function start() {
      scan(document.body);
      if (typeof MutationObserver === 'undefined') return;
      new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          m.addedNodes.forEach(function (n) { scan(n); });
        });
      }).observe(document.body, { childList: true, subtree: true });
    }
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
    try {
      var _pid = new URLSearchParams(window.location.search).get('person');
      if (_pid && typeof openPerson === 'function') {
        openPerson(Number(_pid));
      }
    } catch (e) {}
  })();

})();
