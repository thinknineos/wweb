/* 정치인 모아보기 — app.js (의존성 없음, 정적 파일만 사용) */
(function () {
  'use strict';

  /* ───────────────────────── 데이터 복원 ───────────────────────── */
  const D = window.PN_DATA || { fields: [], pool: [], rows: [], committees: [], meta: {} };
  const N = window.PN_NEWS || { meta: {}, persons: {}, outlets: [] };

  const FIELDS = D.fields;
  const POOL = D.pool;
  const PEOPLE = D.rows.map(function (row) {
    const o = {};
    for (let i = 0; i < FIELDS.length; i++) {
      const k = FIELDS[i];
      o[k] = k === 'id' ? row[i] : (row[i] ? POOL[row[i] - 1] : null);
    }
    return o;
  });
  const BY_ID = new Map(PEOPLE.map(function (p) { return [p.id, p]; }));
  const COMMITTEES = D.committees || [];
  const NEWS_PERSONS = N.persons || {};
  const NEWS_COUNT = {};
  Object.keys(NEWS_PERSONS).forEach(function (k) { NEWS_COUNT[k] = NEWS_PERSONS[k].length; });

  // 위원회별 명단 → 인물별 소속 위원회
  const CMEM = new Map();
  COMMITTEES.forEach(function (c) {
    (c.memberIds || []).forEach(function (id, i) {
      if (!id) return;
      let arr = CMEM.get(id);
      if (!arr) { arr = []; CMEM.set(id, arr); }
      const nm = (c.members || [])[i];
      arr.push({ c: c, role: (c.chair && nm && (c.chair === nm || nm.indexOf(c.chair) === 0)) ? '위원장' : null });
    });
  });

  // 검색 색인
  PEOPLE.forEach(function (p) {
    p._idx = [p.name, p.sd, p.sg, p.party, p.org, p.dist, p.com, p.scom, p.note, p.cls, p.term, p.method, p.wins, p.hist, p.job, p.status]
      .filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, '');
  });

  /* ───────────────────────── 색·표기 ───────────────────────── */
  const PARTY_COLOR = {
    '더불어민주당': '#1f5fae',
    '국민의힘': '#c23f3f',
    '조국혁신당': '#5b4bb7',
    '진보당': '#d1492a',
    '개혁신당': '#d98218',
    '정의당': '#4f963b',
    '기본소득당': '#0e8c86',
    '사회민주당': '#9c3f8f',
    '녹색당': '#3f8b3b',
    '무소속': '#7b7568'
  };
  function partyColor(name) { return PARTY_COLOR[name] || '#857e70'; }

  const OUTLET_CATS = [
    { key: 'daily', label: '종합일간' },
    { key: 'alt', label: '탐사·대안' },
    { key: 'biz', label: '경제·IT' },
    { key: 'local', label: '지역일간' }
  ];
  const OUTLET_CAT_LABEL = {};
  OUTLET_CATS.forEach(function (c) { OUTLET_CAT_LABEL[c.key] = c.label; });

  function enc(n) { return encodeURIComponent(n); }
  function gnewsSearch(n, domain) {
    return 'https://news.google.com/search?q=' + encodeURIComponent('"' + n + '" site:' + domain) + '&hl=ko&gl=KR&ceid=KR:ko';
  }

  // 매체 자체 검색 주소를 아는 곳만 직접 연결하고, 나머지는 구글 뉴스의 매체 한정 검색으로 보낸다.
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
  (N.outlets || []).forEach(function (o) { if (o && o.code) OUTLET_NAME[o.code] = o.name || OUTLET_NAME[o.code]; });

  const JOB_ORDER = ['국회의원', '광역단체장', '기초단체장', '광역의원', '기초의원', '전직'];
  const SD_ORDER = ['서울특별시', '부산광역시', '대구광역시', '인천광역시', '대전광역시', '울산광역시', '세종특별자치시',
    '경기도', '강원특별자치도', '충청북도', '충청남도', '전북특별자치도', '전남광주통합특별시', '경상북도', '경상남도', '제주특별자치도', '전국'];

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
  function partyBadge(name) {
    if (!name) return null;
    return el('span', { class: 'badge', style: '--c:' + partyColor(name), text: name });
  }
  function outletBadge(code) {
    return el('span', { class: 'obadge', 'data-o': code, 'data-cat': OUTLET_CAT[code] || '', text: OUTLET_NAME[code] || code });
  }
  function outletCatLabel(code) { return OUTLET_CAT_LABEL[OUTLET_CAT[code]] || '기타'; }
  function statusBadge(p) {
    if (!p.status || p.status === '유지') return null;
    return el('span', { class: 'badge status ' + p.status, text: p.status });
  }
  function jobLabel(p) { return p.job || ''; }

  /* 현재 직무(직위·직책) — 이름 아래 소속·현직/전직 줄에 함께 보여준다 */
  const DUTY_NOTE_RE = /(대통령|국무총리|총리|장관|의장|부의장|대표의원|시장|지사|군수|구청장|위원장)/;
  function committeeChairs(p) {
    const out = [];
    [p.com, p.scom].forEach(function (v) {
      if (!v) return;
      String(v).split(/\s*,\s*/).forEach(function (c) {
        const m = c.match(/^(.+?)\(\s*위원장\s*\)$/);
        if (m) out.push(m[1].trim() + ' 위원장');
      });
    });
    return out;
  }
  function dutyItems(p) {
    if (p.job === '전직') return [];
    const out = [];
    const n = (p.note || '').trim();
    if (n && n.length <= 12 && DUTY_NOTE_RE.test(n)) {
      out.push(n === '의장' ? '의회 의장' : (n === '부의장' ? '의회 부의장' : n));
    }
    committeeChairs(p).forEach(function (c) { if (out.indexOf(c) < 0) out.push(c); });
    return out;
  }
  function dutyText(p) {
    const w = whereText(p);
    return dutyItems(p).filter(function (d) { return !w || w.indexOf(d) < 0; }).join(' · ');
  }
  function whereText(p) {
    if (p.job === '국회의원') return p.dist || p.sd || '';
    if (p.job === '광역의원' || p.job === '기초의원') return [p.sd, p.dist].filter(Boolean).join(' · ');
    if (p.job === '광역단체장' || p.job === '기초단체장') return p.note || p.sd || '';
    if (p.job === '전직') return [p.cls, p.note].filter(Boolean).join(' · ');
    return '';
  }

  /* ───────────────────────── 상태 ───────────────────────── */
  const state = {
    tab: 'people',
    q: '',
    job: '',
    sd: '',
    party: '',
    onlyNews: false,
    sort: 'default',
    filtered: [],
    rendered: 0,
    selectedId: null,
    comOrg: ''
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
  const jobChipsEl = $('job-chips');
  const sdSelect = $('sd-select');
  const partySelect = $('party-select');
  const onlyNewsEl = $('only-news');
  const sortSelect = $('sort-select');
  const featuredList = $('featured-list');
  const featuredNote = $('featured-note');
  const featPrev = $('feat-prev');
  const featNext = $('feat-next');
  const billsSecEl = $('bills-sec');
  const billsListEl = $('bill-list');
  const billsNoteEl = $('bills-note');
  const billsToggleEl = $('bills-toggle');
  const pendingSecEl = $('pending-sec');
  const pendingListEl = $('pending-list');
  const pendingNoteEl = $('pending-note');
  const pendingToggleEl = $('pending-toggle');
  const rejectedSecEl = $('rejected-sec');
  const rejectedListEl = $('rejected-list');
  const rejectedNoteEl = $('rejected-note');
  const rejectedToggleEl = $('rejected-toggle');
  const comOrgChips = $('com-org-chips');
  const comGrid = $('com-grid');
  const comHead = $('com-head');

  /* ───────────────────────── 상단 수치 ───────────────────────── */
  $('m-total').textContent = nf.format(PEOPLE.length);
  $('m-committees').textContent = nf.format(COMMITTEES.length);
  $('m-news').textContent = nf.format((N.meta && N.meta.totalArticles) || 0);
  const BILL_TOTAL = ((window.PN_BILLS && window.PN_BILLS.bills) || []).length;
  if ($('m-bills')) $('m-bills').textContent = nf.format(BILL_TOTAL);
  if ($('m-pending')) $('m-pending').textContent = nf.format(((window.PN_BILLS && window.PN_BILLS.pendingBills) || []).length);
  if ($('m-rejected')) $('m-rejected').textContent = nf.format(((window.PN_BILLS && window.PN_BILLS.rejectedBills) || []).length);
  $('tab-people-count').textContent = nf.format(PEOPLE.length);
  $('tab-committee-count').textContent = nf.format(COMMITTEES.length);

  /* ───────────────────────── 필터 UI 만들기 ───────────────────────── */
  (function buildJobChips() {
    const counts = {};
    PEOPLE.forEach(function (p) { counts[p.job] = (counts[p.job] || 0) + 1; });
    const items = [{ key: '', label: '전체', count: PEOPLE.length }];
    JOB_ORDER.forEach(function (j) { items.push({ key: j, label: j, count: counts[j] || 0 }); });
    items.forEach(function (it) {
      const b = el('button', { class: 'chip', type: 'button', 'aria-pressed': it.key === '' ? 'true' : 'false' },
        it.label, el('span', { class: 'num', text: nf.format(it.count) }));
      b.dataset.key = it.key;
      b.addEventListener('click', function () {
        state.job = it.key;
        jobChipsEl.querySelectorAll('.chip').forEach(function (c) {
          c.setAttribute('aria-pressed', c.dataset.key === it.key ? 'true' : 'false');
        });
        refreshList();
      });
      jobChipsEl.appendChild(b);
    });
  })();

  (function buildSelects() {
    // 시·도
    const sdCount = {};
    PEOPLE.forEach(function (p) { if (p.sd) sdCount[p.sd] = (sdCount[p.sd] || 0) + 1; });
    const sds = SD_ORDER.filter(function (s) { return sdCount[s]; });
    Object.keys(sdCount).forEach(function (s) { if (sds.indexOf(s) < 0) sds.push(s); });
    sdSelect.appendChild(el('option', { value: '', text: '시·도 전체' }));
    sds.forEach(function (s) {
      sdSelect.appendChild(el('option', { value: s, text: s + ' (' + nf.format(sdCount[s]) + ')' }));
    });
    sdSelect.addEventListener('change', function () { state.sd = sdSelect.value; refreshList(); });

    // 정당
    const partyCount = {};
    PEOPLE.forEach(function (p) { if (p.party) partyCount[p.party] = (partyCount[p.party] || 0) + 1; });
    const parties = Object.keys(partyCount).sort(function (a, b) { return partyCount[b] - partyCount[a] || a.localeCompare(b, 'ko'); });
    partySelect.appendChild(el('option', { value: '', text: '정당 전체' }));
    parties.forEach(function (s) {
      partySelect.appendChild(el('option', { value: s, text: s + ' (' + nf.format(partyCount[s]) + ')' }));
    });
    partySelect.addEventListener('change', function () { state.party = partySelect.value; refreshList(); });
  })();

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

  /* ───────────────────────── 기사 모은 주요 인물 ───────────────────────── */
  let topFeaturedId = null;
  (function buildFeatured() {
    const ids = (N.meta && N.meta.targetIds) || Object.keys(NEWS_PERSONS).map(Number);
    const items = ids.map(function (id) { return { p: BY_ID.get(id), n: NEWS_COUNT[String(id)] || 0 }; })
      .filter(function (x) { return x.p && x.n > 0; })
      .sort(function (a, b) { return b.n - a.n || a.p.id - b.p.id; });
    topFeaturedId = items.length ? items[0].p.id : null;
    items.forEach(function (x) {
      const b = el('button', { class: 'fchip', type: 'button', 'aria-label': x.p.name + ' 기사 ' + x.n + '건 보기' },
        x.p.name, el('span', { class: 'stamp', text: String(x.n) }));
      b.addEventListener('click', function () { openPerson(x.p.id); });
      featuredList.appendChild(b);
    });
    if (featuredNote) {
      featuredNote.textContent = '기사 ' + nf.format((N.meta && N.meta.totalArticles) || 0) + '건 · ' + items.length + '명';
    }
  })();

  /* ───────────────────────── 주요 인물 좌우 이동 ───────────────────────── */
  (function setupFeaturedNav() {
    if (!featPrev || !featNext) return;
    const STEP = 280;
    function edges() {
      const max = featuredList.scrollWidth - featuredList.clientWidth;
      const x = featuredList.scrollLeft;
      featPrev.disabled = x <= 2;
      featNext.disabled = max <= 2 || x >= max - 2;
      const wrap = featuredList.parentNode;
      if (wrap) {
        wrap.classList.toggle('at-start', x <= 2);
        wrap.classList.toggle('at-end', max <= 2 || x >= max - 2);
      }
    }
    featPrev.addEventListener('click', function () {
      featuredList.scrollBy({ left: -STEP, behavior: 'smooth' });
    });
    featNext.addEventListener('click', function () {
      featuredList.scrollBy({ left: STEP, behavior: 'smooth' });
    });
    featuredList.addEventListener('scroll', edges, { passive: true });
    window.addEventListener('resize', edges);
    setTimeout(edges, 60);
    window.addEventListener('load', edges);
  })();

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
  const ARCHIVE = window.ARCHIVE_HISTORY || { updatedAt: '', personChanges: {}, pastItems: [], personIssues: {} };
  if (!ARCHIVE.personIssues || typeof ARCHIVE.personIssues !== 'object') ARCHIVE.personIssues = {};
  // history.js가 커지면 인물별 과거 이슈는 history_issues_N.js 조각으로 나뉘어 실린다 — 여기서 합친다.
  (function () {
    [1, 2, 3, 4].forEach(function (i) {
      var part = window['ARCHIVE_PERSON_ISSUES_' + i];
      if (!part || typeof part !== 'object') return;
      Object.keys(part).forEach(function (pid) {
        if (!ARCHIVE.personIssues[pid]) ARCHIVE.personIssues[pid] = part[pid];
      });
    });
  })();

  // 과거 이슈 링크 — 풀에 같은 주소가 있으면 재사용하고(다른 곳에 붙어 있으면 새로 만든다), 없으면 새 앵커.
  function archiveIssueLink(url, cls, text) {
    if (!url) return el('span', { class: cls, text: text || '' });
    const pooled = STATIC_LINKS.get(url);
    if (pooled && (pooled.parentNode === STATIC_LINK_BOX || !pooled.isConnected)) {
      pooled.className = cls || '';
      pooled.textContent = text || '';
      return pooled;
    }
    return el('a', { class: cls, href: url, text: text || '' });
  }
  const ARCHIVE_PERSON_EMPTY_NOTE = function () {
    const base = String(ARCHIVE.baseDate || ARCHIVE.updatedAt || '2026-12-17').replace(/-/g, '. ').trim();
    return base + ' 기준 이후 변동 이력이 생기면 이곳에 누적됩니다.';
  };
  const ARCHIVE_LIST_EMPTY_NOTE = '매일 오전 8시 갱신 시 이전 입법·사건·기사 내역이 이곳에 역사처럼 누적됩니다.';

  function archiveDot(d) { return String(d || '').replace(/-/g, '. ').trim(); }

  // 인물 상세 — 과거 주요 이슈(성과·논란) + 갱신 변동 이력(시간 역순)
  function archivePersonSection(p) {
    const all = (ARCHIVE.personChanges || {})[String(p.id)] || [];
    const issues = ((ARCHIVE.personIssues || {})[String(p.id)] || []).filter(function (x) { return x && x.title; });
    const sec = el('section', { class: 'd-sec arch-person' },
      el('h3', {}, '📜 지난 정보 ', el('span', { class: 'num', text: nf.format(all.length + issues.length) })));
    if (!all.length && !issues.length) {
      sec.appendChild(el('p', { class: 'no-news', text: ARCHIVE_PERSON_EMPTY_NOTE() }));
      return sec;
    }
    if (issues.length) {
      const sorted = issues.map(function (it, i) { return { it: it, i: i }; }).sort(function (a, b) {
        if (a.it.date !== b.it.date) return a.it.date < b.it.date ? 1 : -1;
        return a.i - b.i;
      });
      const ul = el('ul', { class: 'issue-list' });
      sorted.forEach(function (r) {
        const it = r.it;
        const kind = it.kind === '논란' ? '논란' : (it.kind === '성과' ? '성과' : (it.kind || '이슈'));
        const kindCls = kind === '논란' ? 'is-bad' : (kind === '성과' ? 'is-good' : 'is-etc');
        const li = el('li', { class: 'issue-item ' + kindCls });
        li.appendChild(el('div', { class: 'issue-head' },
          el('span', { class: 'issue-badge ' + kindCls, text: kind }),
          el('span', { class: 'issue-date', text: archiveDot(it.date) }),
          it.source ? el('span', { class: 'issue-source', text: it.source }) : null
        ));
        li.appendChild(el('div', { class: 'issue-title' },
          archiveIssueLink(it.url, 'issue-link hist-issue-link', it.title)));
        if (it.summary) li.appendChild(el('p', { class: 'issue-summary', text: it.summary }));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
    }
    if (all.length) {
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
    }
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
    const titleNode = it.url
      ? archiveIssueLink(it.url, 'arch-title arch-link hist-issue-link', it.title)
      : el('span', { class: 'arch-title', text: it.title });
    return el('li', { class: 'arch-item' },
      el('span', { class: 'arch-sec', text: it.section || '' }),
      titleNode,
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

  /* ───────────────────────── 정치인 전체 현안 티커 ───────────────────────── */
  const TOPIC = window.PN_TOPIC_NEWS || { updatedAt: '', articles: [] };
  const TOPIC_ARTICLES = (TOPIC.articles || []).filter(function (a) { return a && a.u && a.t; });
  const tickerSec = $('topic-ticker');
  const tickerView = $('ticker-view');
  const tickerTrack = $('ticker-track');
  const tickerToggle = $('ticker-toggle');
  const topicPanel = $('topic-panel');
  const topicListEl = $('topic-list');
  const topicNoteEl = $('topic-note');

  let topicOpen = false;
  let tickPos = 0;
  let tickPaused = false;
  let tickLast = 0;
  let tickRaf = null;
  let tickResume = null;
  let tickRunning = false;
  const reduceMQ = (window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null);

  function tickerGap() {
    try {
      const cs = window.getComputedStyle(tickerTrack);
      return parseFloat(cs.columnGap || cs.gap || '0') || 0;
    } catch (e) { return 0; }
  }

  function renderTicker() {
    if (!tickerTrack) return;
    parkStaticLinks(tickerTrack);
    tickerTrack.textContent = '';
    TOPIC_ARTICLES.forEach(function (a) {
      const link = takeStaticLink(a.u, 'ticker-item', '');
      link.textContent = '';
      link.appendChild(document.createTextNode(a.t));
      if (a.tag) link.appendChild(el('span', { class: 'tk-tag', text: a.tag }));
      link.title = a.t + (a.tag ? ' · ' + a.tag : '');
      tickerTrack.appendChild(link);
    });
    tickPos = 0;
    tickerTrack.style.transform = 'translate3d(0,0,0)';
  }

  function renderTopicList() {
    if (!topicListEl) return;
    parkStaticLinks(topicListEl);
    topicListEl.textContent = '';
    TOPIC_ARTICLES.forEach(function (a) {
      const li = el('li', { class: 'topic' });
      li.appendChild(el('div', { class: 'topic-meta' },
        outletBadge(a.s),
        a.tag ? el('span', { class: 'tk-tag', text: a.tag }) : null,
        el('span', { class: 'topic-date', text: dotted(a.d) })
      ));
      li.appendChild(takeStaticLink(a.u, 'topic-link', a.t));
      topicListEl.appendChild(li);
    });
  }

  function tickerShouldMove() {
    if (!tickerTrack || !tickerView) return false;
    if (reduceMQ && reduceMQ.matches) return false;
    return tickerTrack.scrollWidth > tickerView.clientWidth + 8;
  }

  function tickStep(ts) {
    if (!tickRunning) return;
    tickRaf = window.requestAnimationFrame(tickStep);
    if (!tickLast) tickLast = ts;
    const dt = Math.min(80, ts - tickLast) / 1000;
    tickLast = ts;
    if (tickPaused || topicOpen || !tickerShouldMove()) return;
    tickPos += 42 * dt;                      // 42px/초
    const first = tickerTrack.firstElementChild;
    if (first) {
      const w = first.offsetWidth + tickerGap();
      if (w > 0 && tickPos >= w) {           // 맨 앞 기사를 줄 끝으로 돌려 이음매 없이 계속 흐르게
        tickPos -= w;
        tickerTrack.appendChild(first);
      }
    }
    tickerTrack.style.transform = 'translate3d(' + (-tickPos) + 'px,0,0)';
  }

  function startTicker() {
    if (!tickerTrack || !window.requestAnimationFrame) return;
    if (tickRunning) return;
    tickRunning = true;
    tickLast = 0;
    tickRaf = window.requestAnimationFrame(tickStep);
  }

  (function setupTicker() {
    if (!tickerSec) return;
    if (!TOPIC_ARTICLES.length) { tickerSec.hidden = true; return; }
    tickerSec.hidden = false;

    const stamp = String(TOPIC.updatedAt || '').replace(/-/g, '.');
    const outlets = {};
    TOPIC_ARTICLES.forEach(function (a) { outlets[a.s] = 1; });
    if (topicNoteEl) {
      topicNoteEl.textContent = nf.format(TOPIC_ARTICLES.length) + '건 · ' +
        nf.format(Object.keys(outlets).length) + '개 매체' + (stamp ? ' · ' + stamp + ' 기준' : '');
    }

    renderTicker();
    startTicker();

    if (reduceMQ && reduceMQ.addEventListener) {
      reduceMQ.addEventListener('change', function () { tickLast = 0; });
    }

    // 마우스 호버·터치·키보드 초점 동안 잠시 멈춤
    tickerView.addEventListener('mouseenter', function () { tickPaused = true; });
    tickerView.addEventListener('mouseleave', function () { tickPaused = false; });
    tickerView.addEventListener('focusin', function () { tickPaused = true; });
    tickerView.addEventListener('focusout', function () { tickPaused = false; });
    tickerView.addEventListener('pointerdown', function () {
      tickPaused = true;
      clearTimeout(tickResume);
      tickResume = setTimeout(function () { tickPaused = false; }, 3000);
    });

    tickerToggle.addEventListener('click', function () {
      topicOpen = !topicOpen;
      tickerToggle.textContent = topicOpen ? '접기' : '더 보기';
      tickerToggle.setAttribute('aria-expanded', topicOpen ? 'true' : 'false');
      tickerToggle.classList.toggle('open', topicOpen);
      topicPanel.hidden = !topicOpen;
      tickerView.hidden = topicOpen;          // 목록이 같은 링크를 이어받으므로 펼친 동안은 티커를 접는다
      if (topicOpen) {
        parkStaticLinks(tickerTrack);
        tickerTrack.textContent = '';
        renderTopicList();
      } else {
        parkStaticLinks(topicListEl);
        topicListEl.textContent = '';
        renderTicker();
        tickLast = 0;
        startTicker();
      }
    });
  })();

  /* ───────────────────────── 입법 내역 세 묶음 (본문 5건 미리보기 + 전체 보기 팝업) ───────────────────────── */
  const PN_BILLS = window.PN_BILLS || {};
  const BILLS = PN_BILLS.bills || [];
  const PENDING_BILLS = PN_BILLS.pendingBills || [];
  const REJECTED_BILLS = PN_BILLS.rejectedBills || [];
  const BILL_PREVIEW = 5;
  const COLLECTED_AT = String((PN_BILLS.meta && PN_BILLS.meta.collectedAt) || '').replace(/-/g, '.');
  // 피클 미니앱 판별 — GitHub Pages판은 정적 링크 풀을 빼고 빌드되어 STATIC_LINK_BOX 가 없다.
  const IS_MINI_APP = typeof STATIC_LINK_BOX !== 'undefined' && !!STATIC_LINK_BOX;
  // 미니앱은 페이지당 서로 다른 링크 100개까지만 클릭 이동이 허용된다 — 팝업에 전체 목록을 열었을 때 안내.
  const BILL_LINK_NOTE = '※ 피클 미니앱에서는 각 목록의 맨 위 15건까지 원문이 바로 열리고, 나머지는 웹사이트(thinknineos.github.io/wweb/politician)에서 열립니다.';

  function dotted(d) { return String(d || '').replace(/-/g, '.'); }

  function billItemNode(cfg, b) {
    const li = el('li', { class: 'bill' });
    li.appendChild(takeStaticLink(b.url, 'bill-name', b.name));
    const meta = el('div', { class: 'bill-meta' });
    if (cfg.badge && b.result) {
      meta.appendChild(el('span', { class: 'bill-badge', 'data-result': b.result, text: b.result }));
    }
    if (cfg.stage && b.stage) {
      meta.appendChild(el('span', { class: 'bill-stage', text: b.stage }));
    }
    const p = b.pid != null ? BY_ID.get(b.pid) : null;
    if (p) {
      const btn = el('button', { class: 'bill-proposer', type: 'button', text: p.name });
      btn.addEventListener('click', function () {
        if (billModalState && billModalState.open) closeBillModal();
        openPerson(p.id);
      });
      meta.appendChild(btn);
    } else if (b.proposer) {
      meta.appendChild(el('span', { class: 'bill-proposer plain', text: b.proposer }));
    }
    meta.appendChild(el('span', { class: 'bill-dot', text: '·' }));
    const when = cfg.resultDate && b.resultDate ? b.resultDate : b.date;
    meta.appendChild(el('span', { class: 'bill-date',
      text: dotted(when) + (cfg.resultDate && b.resultDate ? ' 의결' : '') }));
    if (b.committee) {
      meta.appendChild(el('span', { class: 'bill-dot', text: '·' }));
      meta.appendChild(el('span', { class: 'bill-cmt', text: b.committee }));
    }
    li.appendChild(meta);
    return li;
  }

  function billHaystack(b) {
    const p = b.pid != null ? BY_ID.get(b.pid) : null;
    return [b.name, p ? p.name : '', b.proposer || '', b.committee || '', b.stage || '', b.result || '']
      .join(' ').replace(/\s+/g, ' ').toLowerCase();
  }

  /* ── 전체 목록 팝업(모달) ── */
  let billModal = null;
  let billModalState = null;

  function ensureBillModal() {
    if (billModal) return billModal;
    const root = el('div', { class: 'bill-modal', id: 'bill-modal', hidden: '', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bill-modal-title' });
    const backdrop = el('div', { class: 'bill-modal-backdrop' });
    const panel = el('div', { class: 'bill-modal-panel', role: 'document' });
    const titleEl = el('h2', { class: 'bill-modal-title', id: 'bill-modal-title' });
    const closeEl = el('button', { class: 'bill-modal-close', id: 'bill-modal-close', type: 'button', 'aria-label': '입법 내역 팝업 닫기', text: '✕' });
    const searchEl = el('input', { class: 'bill-modal-search', id: 'bill-modal-search', type: 'search',
      placeholder: '의안명·대표발의자·소관위원회 검색', 'aria-label': '입법 내역 검색', autocomplete: 'off', enterkeyhint: 'search' });
    const countEl = el('span', { class: 'bill-modal-count', id: 'bill-modal-count' });
    const noteEl = el('p', { class: 'bills-link-note bill-modal-note', id: 'bill-modal-note', hidden: '' });
    const listEl = el('ul', { class: 'bill-list bill-modal-list', id: 'bill-modal-list' });
    const emptyEl = el('p', { class: 'bill-modal-empty', id: 'bill-modal-empty', hidden: '', text: '검색 결과가 없습니다.' });

    panel.appendChild(el('div', { class: 'bill-modal-head' }, titleEl, closeEl));
    panel.appendChild(el('div', { class: 'bill-modal-tools' }, searchEl, countEl));
    panel.appendChild(noteEl);
    panel.appendChild(listEl);
    panel.appendChild(emptyEl);
    root.appendChild(backdrop);
    root.appendChild(panel);
    document.body.appendChild(root);

    closeEl.addEventListener('click', closeBillModal);
    backdrop.addEventListener('click', closeBillModal);
    root.addEventListener('click', function (e) { if (e.target === root) closeBillModal(); });
    searchEl.addEventListener('input', renderBillModalList);

    billModal = { root: root, backdrop: backdrop, panel: panel, titleEl: titleEl, closeEl: closeEl,
      searchEl: searchEl, countEl: countEl, noteEl: noteEl, listEl: listEl, emptyEl: emptyEl };
    return billModal;
  }

  function onBillModalKeydown(e) {
    const k = e.key || '';
    if (k === 'Escape' || k === 'Esc' || e.keyCode === 27) {
      if (e.preventDefault) e.preventDefault();
      closeBillModal();
    }
  }

  function openBillModal(cfg) {
    if (billModalState && billModalState.open) return;
    const items = cfg.items || [];
    if (!items.length) return;
    const m = ensureBillModal();
    const prevScrollY = (typeof window.scrollY === 'number') ? window.scrollY : 0;
    billModalState = {
      cfg: cfg, items: items, open: true,
      rows: items.map(function (b) { return { b: b, hay: billHaystack(b) }; }),
      prevFocus: document.activeElement,
      prevScrollY: prevScrollY,
      prevBodyOverflow: document.body.style.overflow,
      prevHtmlOverflow: document.documentElement.style.overflow
    };
    // 미리보기가 빌려 쓰고 있던 정적 링크를 풀에 돌려놓는다 — 팝업 목록이 같은 링크를 이어받는다.
    parkStaticLinks(cfg.list);
    m.titleEl.textContent = '';
    m.titleEl.append(cfg.modalTitle || cfg.label || '', ' ', el('span', { class: 'bill-modal-total', text: '총 ' + nf.format(items.length) + '건' }));
    m.searchEl.value = '';
    m.root.hidden = false;
    document.body.classList.add('bill-modal-open');
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.addEventListener('keydown', onBillModalKeydown);
    renderBillModalList();
    try { m.searchEl.focus({ preventScroll: true }); } catch (e) { /* 구형 브라우저 */ }
  }

  function closeBillModal() {
    if (!billModalState || !billModalState.open) return;
    const st = billModalState;
    const m = ensureBillModal();
    parkStaticLinks(m.listEl);
    m.listEl.textContent = '';
    m.noteEl.hidden = true;
    m.noteEl.textContent = '';
    m.root.hidden = true;
    document.removeEventListener('keydown', onBillModalKeydown);
    document.body.classList.remove('bill-modal-open');
    document.body.style.overflow = st.prevBodyOverflow || '';
    document.documentElement.style.overflow = st.prevHtmlOverflow || '';
    billModalState = null;
    st.cfg.paintPreview();          // 본문 미리보기 5건을 정적 링크와 함께 되살린다
    if (st.prevFocus && typeof st.prevFocus.focus === 'function' && document.contains(st.prevFocus)) {
      try { st.prevFocus.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    }
    if (typeof window.scrollY === 'number' && st.prevScrollY && Math.abs(window.scrollY - st.prevScrollY) > 1) {
      try { window.scrollTo(0, st.prevScrollY); } catch (e) { /* 무시 */ }
    }
  }

  function renderBillModalList() {
    if (!billModalState || !billModalState.open) return;
    const st = billModalState;
    const m = ensureBillModal();
    const q = String(m.searchEl.value || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    const rows = tokens.length
      ? st.rows.filter(function (r) {
        for (let i = 0; i < tokens.length; i++) { if (r.hay.indexOf(tokens[i]) < 0) return false; }
        return true;
      })
      : st.rows;
    parkStaticLinks(m.listEl);
    m.listEl.textContent = '';
    rows.forEach(function (r) { m.listEl.appendChild(billItemNode(st.cfg, r.b)); });
    m.emptyEl.hidden = rows.length > 0;
    m.countEl.textContent = tokens.length
      ? ('검색 ' + nf.format(rows.length) + '건 / 전체 ' + nf.format(st.items.length) + '건')
      : ('전체 ' + nf.format(st.items.length) + '건');
    if (IS_MINI_APP) {
      const someUnpooled = rows.some(function (r) { return !STATIC_LINKS.has(r.b.url); });
      m.noteEl.hidden = !someUnpooled;
      m.noteEl.textContent = someUnpooled ? BILL_LINK_NOTE : '';
    } else {
      m.noteEl.hidden = true;
      m.noteEl.textContent = '';
    }
  }

  function billSection(cfg) {
    const secEl = cfg.sec, listEl = cfg.list, noteEl = cfg.note, toggleEl = cfg.toggle;
    const items = cfg.items || [];
    if (!secEl || !listEl) return;
    if (!items.length) { secEl.hidden = true; return; }
    secEl.hidden = false;

    // 본문에는 항상 5건 미리보기만 그린다 — 전체 목록은 팝업에서 본다.
    cfg.paintPreview = function () {
      parkStaticLinks(listEl);
      listEl.textContent = '';
      items.slice(0, BILL_PREVIEW).forEach(function (b) {
        listEl.appendChild(billItemNode(cfg, b));
      });
      if (toggleEl) {
        toggleEl.hidden = items.length <= BILL_PREVIEW;
        toggleEl.setAttribute('aria-haspopup', 'dialog');
        toggleEl.setAttribute('aria-controls', 'bill-modal');
        toggleEl.setAttribute('aria-expanded', 'false');
        toggleEl.textContent = '더 보기 (' + nf.format(items.length - BILL_PREVIEW) + '건)';
      }
    };

    if (noteEl) noteEl.textContent = cfg.noteText(items);
    if (toggleEl) {
      toggleEl.addEventListener('click', function () { openBillModal(cfg); });
    }
    cfg.paintPreview();
  }

  billSection({
    sec: billsSecEl, list: billsListEl, note: billsNoteEl, toggle: billsToggleEl,
    items: BILLS, label: '주요 입법 내역', modalTitle: '주요 입법 내역',
    noteText: function (items) {
      return nf.format(items.length) + '건 · ' + (COLLECTED_AT ? COLLECTED_AT + ' 기준' : '최근 수집');
    }
  });

  billSection({
    sec: pendingSecEl, list: pendingListEl, note: pendingNoteEl, toggle: pendingToggleEl,
    items: PENDING_BILLS, stage: true, label: '계류 중인 입법 내역', modalTitle: '계류 중인 입법 내역',
    noteText: function (items) {
      const oldest = items.map(function (b) { return b.date; }).sort()[0];
      return nf.format(items.length) + '건 · ' + (oldest ? dotted(oldest) + ' 발의분부터 계류' : '계류 중');
    }
  });

  billSection({
    sec: rejectedSecEl, list: rejectedListEl, note: rejectedNoteEl, toggle: rejectedToggleEl,
    items: REJECTED_BILLS, badge: true, resultDate: true,
    label: '부결/철회된 입법 내역', modalTitle: '부결/철회된 입법 내역',
    noteText: function (items) {
      return nf.format(items.length) + '건 · 의결일 최신순';
    }
  });

  /* ───────────────────────── 목록 ───────────────────────── */
  function computeFiltered() {
    const q = state.q.trim().toLowerCase().replace(/\s+/g, ' ');
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    const out = [];
    for (let i = 0; i < PEOPLE.length; i++) {
      const p = PEOPLE[i];
      if (state.job && p.job !== state.job) continue;
      if (state.sd && p.sd !== state.sd) continue;
      if (state.party && p.party !== state.party) continue;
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
    if (state.sort === 'name') out.sort(function (a, b) { return a.name.localeCompare(b.name, 'ko') || a.id - b.id; });
    else if (state.sort === 'news') out.sort(function (a, b) { return (NEWS_COUNT[String(b.id)] || 0) - (NEWS_COUNT[String(a.id)] || 0) || a.id - b.id; });
    else out.sort(function (a, b) { return a.id - b.id; });
    return out;
  }

  function personItem(p) {
    const li = el('li');
    const duty = dutyText(p);
    const btn = el('button', { class: 'person', type: 'button', 'data-id': String(p.id) },
      el('div', { class: 'p-top' },
        el('span', { class: 'p-name', text: p.name }),
        partyBadge(p.party),
        statusBadge(p),
        (NEWS_COUNT[String(p.id)] > 0) ? el('span', { class: 'p-news', text: '기사 ' + NEWS_COUNT[String(p.id)] }) : null
      ),
      el('div', { class: 'p-meta' },
        el('span', { class: 'seg', text: jobLabel(p) }),
        duty ? el('span', { class: 'seg p-duty', text: duty }) : null,
        el('span', { class: 'seg', text: whereText(p) || '—' })
      )
    );
    btn.addEventListener('click', function () { openPerson(p.id); });
    li.appendChild(btn);
    return li;
  }

  function updateResultsCount() {
    const total = state.filtered.length;
    const hasCond = !!(state.q.trim() || state.job || state.sd || state.party || state.onlyNews);
    if (hasCond) {
      resultsCountEl.textContent = '';
      resultsCountEl.append('조건에 맞는 인물 ', el('strong', { text: nf.format(total) }), '명');
      if (state.q.trim()) resultsCountEl.append(' · 검색어 ', el('span', { class: 'q-tag', text: '“' + state.q.trim() + '”' }));
    } else {
      resultsCountEl.textContent = '';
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
    if (state.filtered.length === 0) {
      emptyEl.textContent = '조건에 맞는 인물이 없습니다. 검색어나 필터를 바꿔 보세요.';
    }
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

  const FACT_ROWS = [
    ['직군', 'job'],
    ['소속', 'org'],
    ['시·도', 'sd'],
    ['시·군·구', 'sg'],
    ['선거구', 'dist'],
    ['당선 방법', 'method'],
    ['대수', 'term'],
    ['임기 시작', 'start'],
    ['당선 횟수', 'wins'],
    ['역대 당선', 'hist'],
    ['성별', 'sex'],
    ['분류', 'cls']
  ];

  function renderDetail(p) {
    parkStaticLinks(detailEl);
    detailEl.textContent = '';

    const closeBtn = el('button', { class: 'd-close', type: 'button', 'aria-label': '상세 닫기', text: '✕' });
    closeBtn.addEventListener('click', closeDetail);
    detailEl.appendChild(closeBtn);

    // 머리
    detailEl.appendChild(el('p', { class: 'd-kicker', text: '모아보기 No. ' + p.id }));
    detailEl.appendChild(el('h2', { class: 'd-name', text: p.name }));
    const duties = dutyItems(p);
    detailEl.appendChild(el('div', { class: 'd-badges' }, partyBadge(p.party), el('span', { class: 'badge plain', text: jobLabel(p) }),
      duties.map(function (d) { return el('span', { class: 'badge duty', text: d }); }), statusBadge(p)));

    const leadParts = [];
    const w = whereText(p);
    if (w) leadParts.push(w);
    if (p.term && p.job !== '전직') leadParts.push(p.term);
    if (p.wins && p.job !== '전직') leadParts.push('당선 ' + p.wins);
    detailEl.appendChild(el('p', { class: 'd-lead', text: leadParts.join(' · ') || '—' }));
    detailEl.appendChild(el('hr', { class: 'd-rule' }));

    // 기본 정보
    const facts = el('dl', { class: 'facts' });
    FACT_ROWS.forEach(function (pair) {
      const v = p[pair[1]];
      if (!v) return;
      facts.appendChild(el('dt', { text: pair[0] }));
      facts.appendChild(el('dd', { text: v }));
    });
    if (p.com) {
      facts.appendChild(el('dt', { text: '상임위' }));
      facts.appendChild(el('dd', { text: p.com }));
    }
    if (p.scom) {
      facts.appendChild(el('dt', { text: '특별위' }));
      facts.appendChild(el('dd', { text: p.scom }));
    }
    if (p.note) {
      facts.appendChild(el('dt', { text: p.job === '전직' ? '주요 경력' : '직책·비고' }));
      facts.appendChild(el('dd', { text: p.note }));
    }
    if (p.chgDate || p.chgWhy || p.chgRel) {
      const t = [p.chgDate, p.chgWhy, p.chgRel].filter(Boolean).join(' · ');
      facts.appendChild(el('dt', { text: '변동' }));
      facts.appendChild(el('dd', { text: t }));
    }
    if (p.linkUrl) {
      facts.appendChild(el('dt', { text: '원표 링크' }));
      facts.appendChild(el('dd', { class: 'sub' },
        takeStaticLink(p.linkUrl, 'fact-link', (p.link || '원본 보기') + ' ↗')
      ));
    } else if (p.link) {
      facts.appendChild(el('dt', { text: '원표 링크' }));
      facts.appendChild(el('dd', { class: 'sub', text: p.link }));
    }
    detailEl.appendChild(el('section', { class: 'd-sec' }, el('h3', { text: '기본 정보' }), facts));

    // 📜 지난 정보 — 이 인물의 변동 이력
    detailEl.appendChild(archivePersonSection(p));

    // 위원회
    const mems = CMEM.get(p.id) || [];
    const comNames = (p.com ? p.com.split(/\s*,\s*/) : []).filter(Boolean);
    const scomNames = (p.scom ? p.scom.split(/\s*,\s*/) : []).filter(Boolean);
    if (comNames.length || scomNames.length || mems.length) {
      const box = el('div', { class: 'com-chips' });
      comNames.forEach(function (n) { box.appendChild(el('span', { class: 'com-chip', text: n })); });
      scomNames.forEach(function (n) { box.appendChild(el('span', { class: 'com-chip', text: n })); });
      mems.forEach(function (m) {
        const label = m.c.name + (m.role ? ' · ' + m.role : '');
        box.appendChild(el('span', { class: 'com-chip', text: label }));
      });
      detailEl.appendChild(el('section', { class: 'd-sec' }, el('h3', { text: '위원회' }), box));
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
        text: '최근 기사·영상 기준(기사 2025.12~2026.12, 미디어몽구 영상 2025.1~) · 매체별 최신순 · 매체 배지를 누르면 그 매체 기사만 보입니다. 제목을 누르면 원문이 열립니다.'
      }));
      paint();
    } else {
      artSec.appendChild(el('p', { class: 'no-news', text: '이 인물로 수록된 기사는 아직 없습니다. 아래 매체 버튼으로 최신 기사를 바로 찾아볼 수 있습니다.' }));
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
          href: o.url(p.name), text: o.name
        }));
      });
      box.appendChild(grid);
      groups.appendChild(box);
    });
    const gq = '"' + p.name + '"';
    const gurl = 'https://news.google.com/search?q=' + encodeURIComponent(gq) + '&hl=ko&gl=KR&ceid=KR:ko';
    const gLink = el('a', { class: 'gnews-link', href: gurl, text: '구글 뉴스에서 “' + p.name + '” 전체 기사 보기 ↗' });
    detailEl.appendChild(el('section', { class: 'd-sec' },
      el('h3', {}, nf.format(OUTLET_DEFS.length) + '개 매체에서 최신 기사 바로 찾기'),
      groups,
      gLink,
      el('p', { class: 'sec-note', text: '버튼을 누르면 각 매체의 기사 검색 결과가 열립니다(일부 매체는 구글 뉴스의 매체 한정 검색).' })
    ));
  }

  /* ───────────────────────── 위원회별 ───────────────────────── */
  const ORG_ORDER = ['국회', '서울특별시의회', '인천광역시의회', '경기도의회'];

  function renderCommittees() {
    const orgs = ORG_ORDER.filter(function (o) { return COMMITTEES.some(function (c) { return c.org === o; }); });
    COMMITTEES.forEach(function (c) { if (orgs.indexOf(c.org) < 0 && c.org) orgs.push(c.org); });

    comOrgChips.textContent = '';
    const allChip = el('button', { class: 'chip', type: 'button', 'aria-pressed': state.comOrg === '' ? 'true' : 'false' },
      '전체 ', el('span', { class: 'num', text: String(COMMITTEES.length) }));
    allChip.addEventListener('click', function () { state.comOrg = ''; renderCommittees(); });
    comOrgChips.appendChild(allChip);
    orgs.forEach(function (o) {
      const n = COMMITTEES.filter(function (c) { return c.org === o; }).length;
      const b = el('button', { class: 'chip', type: 'button', 'aria-pressed': state.comOrg === o ? 'true' : 'false' },
        o, el('span', { class: 'num', text: String(n) }));
      b.addEventListener('click', function () { state.comOrg = o; renderCommittees(); });
      comOrgChips.appendChild(b);
    });

    const list = COMMITTEES.filter(function (c) { return !state.comOrg || c.org === state.comOrg; });
    comHead.textContent = '';
    comHead.append('전체 ', el('strong', { text: nf.format(list.length) }), '개 위원회 · 위원 명단까지 실린 4개 의회(국회·서울·인천·경기) 기준');

    comGrid.textContent = '';
    list.forEach(function (c) {
      const card = el('article', { class: 'com-card' });
      card.appendChild(el('div', { class: 'com-card-top' },
        el('span', { class: 'com-kind ' + (c.kind || ''), text: c.kind || '' }),
        el('span', { class: 'com-orgtag', text: c.org || '' })
      ));
      card.appendChild(el('h3', { class: 'com-name', text: c.name }));
      const sub = el('p', { class: 'com-sub' });
      sub.append('인원 ', el('strong', { text: String(c.count != null ? c.count : (c.members || []).length) }), '명');
      if (c.chair) sub.append(' · 위원장 ', el('strong', { text: c.chair }));
      else sub.append(' · 위원장 없음');
      card.appendChild(sub);

      const box = el('div', { class: 'com-members' });
      (c.members || []).forEach(function (nm, i) {
        const pid = c.memberIds ? c.memberIds[i] : null;
        const isChair = c.chair && (nm === c.chair || nm.indexOf(c.chair) === 0);
        if (pid) {
          const b = el('button', { class: 'm-chip' + (isChair ? ' chair' : ''), type: 'button', text: nm });
          b.addEventListener('click', function () {
            setTab('people');
            openPerson(pid);
          });
          box.appendChild(b);
        } else {
          box.appendChild(el('span', { class: 'm-chip' + (isChair ? ' chair' : ''), text: nm }));
        }
      });
      card.appendChild(box);
      comGrid.appendChild(card);
    });
  }

  /* ───────────────────────── 탭 ───────────────────────── */
  function setTab(name) {
    state.tab = name;
    document.querySelectorAll('.tab').forEach(function (t) {
      t.setAttribute('aria-selected', t.dataset.tab === name ? 'true' : 'false');
    });
    $('panel-people').hidden = name !== 'people';
    $('panel-committees').hidden = name !== 'committees';
  }
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () { setTab(t.dataset.tab); });
  });

  /* ───────────────────────── 시작 ───────────────────────── */
  renderCommittees();
  refreshList();

  // 넓은 화면에서는 첫 주요 인물을 열어 둔다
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
