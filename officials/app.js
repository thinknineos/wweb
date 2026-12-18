/* 주요 공직자 모아보기 — app.js (의존성 없음, 정적 파일만 사용) */
(function () {
  'use strict';

  /* ───────────────────────── 데이터 복원 ───────────────────────── */
  const D = window.OF_DATA || { fields: [], pool: [], rows: [], summary: {}, meta: {} };
  const N = window.OF_NEWS || { meta: {}, persons: {}, outlets: [] };
  const C = window.OF_CASES || { interest: [], ongoing: [], results: [] };
  const T = window.OF_TOPIC_NEWS || { articles: [] };
  const PC = window.ON_PERSON_CASES || { updatedAt: '', byPerson: {} };
  const PERSON_CASES = PC.byPerson || {};
  const CASE_COUNT = {};
  Object.keys(PERSON_CASES).forEach(function (k) {
    CASE_COUNT[k] = (PERSON_CASES[k] || []).length;
  });

  const FIELDS = D.fields;
  const POOL = D.pool;
  const SUMMARY = D.summary || {};
  const PEOPLE = D.rows.map(function (row) {
    const o = {};
    for (let i = 0; i < FIELDS.length; i++) {
      const k = FIELDS[i];
      o[k] = k === 'id' ? row[i] : (row[i] ? POOL[row[i] - 1] : null);
    }
    return o;
  });
  const BY_ID = new Map(PEOPLE.map(function (p) { return [p.id, p]; }));
  const NEWS_PERSONS = N.persons || {};
  const NEWS_COUNT = {};
  Object.keys(NEWS_PERSONS).forEach(function (k) { NEWS_COUNT[k] = NEWS_PERSONS[k].length; });

  const SHEETS = ['주요공직자', '판사', '헌법재판관', '군판사'];
  const SHEET_COUNT = {};
  SHEETS.forEach(function (s) { SHEET_COUNT[s] = 0; });
  PEOPLE.forEach(function (p) {
    (p.sheets || '').split(',').forEach(function (s) { if (SHEET_COUNT[s] != null) SHEET_COUNT[s] += 1; });
  });

  // 검색 색인
  PEOPLE.forEach(function (p) {
    const caseText = (PERSON_CASES[String(p.id)] || []).map(function (c) {
      return [c.title, c.role, c.summary].filter(Boolean).join(' ');
    }).join(' ');
    p._idx = [p.name, p.pos, p.org, p.orgType, p.field, p.sd, p.note, p.src, p.sheets, p.court, p.actStatus, p.start, p.status, caseText]
      .filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, '');
  });

  /* ───────────────────────── 매체·표기 ───────────────────────── */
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

  const FIELD_ORDER = ['법원', '헌법재판소', '공소청', '중대범죄수사청', '경찰', '행정부', '군사법원'];
  const SD_ORDER = ['서울특별시', '부산광역시', '대구광역시', '인천광역시', '대전광역시', '울산광역시', '세종특별자치시',
    '경기도', '강원특별자치도', '충청북도', '충청남도', '전북특별자치도', '전남광주통합특별시', '경상북도', '경상남도', '제주특별자치도'];
  const STATUS_ORDER = ['재직', '직무대리', '직무정지', '공석', '확인 필요', '활동 중', '활동 중(재판 외)', '활동 안 함'];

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
    if (!p.status) return null;
    return el('span', { class: 'badge status ' + statusClass(p.status), text: p.status });
  }
  function posBadge(p) {
    const label = p.pos || (p.status === '공석' ? '공석' : null);
    if (!label) return null;
    return el('span', { class: 'badge plain', text: label });
  }
  function outletBadge(code) {
    return el('span', { class: 'obadge', 'data-o': code, 'data-cat': OUTLET_CAT[code] || '', text: OUTLET_NAME[code] || code });
  }
  function displayName(p) {
    if (p.name) return p.name;
    if (p.status === '공석') return '공석';
    return '이름 미확인';
  }
  function whereText(p) {
    return [p.org, p.sd].filter(Boolean).join(' · ');
  }

  /* 현재 직위·직무 — 소속·상태 옆에 함께 보여준다(권한대행·겸임·휴직 등) */
  function dutyExtras(p) {
    const out = [];
    const n = p.note || '';
    const m = n.match(/([가-힣]{2,10}\s*(?:권한대행|겸임)|직무대리)/);
    if (m) out.push(m[1].replace(/\s+/g, ' ').trim());
    const act = p.actStatus || '';
    if (/^(휴직|해외연수|퇴직|파견|신임법관 연수 중|대법원 재판연구관)$/.test(act) && out.indexOf(act) < 0) out.push(act);
    return out;
  }

  /* ───────────────────────── 상태 ───────────────────────── */
  const state = {
    tab: 'people',
    q: '',
    sheet: '',
    field: '',
    org: '',
    sd: '',
    status: '',
    onlyNews: false,
    sort: 'default',
    filtered: [],
    rendered: 0,
    selectedId: null,
    orgField: ''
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
  const fieldSelect = $('field-select');
  const orgSelect = $('org-select');
  const sdSelect = $('sd-select');
  const statusSelect = $('status-select');
  const onlyNewsEl = $('only-news');
  const sortSelect = $('sort-select');
  const featuredList = $('featured-list');
  const featuredNote = $('featured-note');
  const featPrev = $('feat-prev');
  const featNext = $('feat-next');

  /* ───────────────────────── 상단 수치 ───────────────────────── */
  $('m-total').textContent = nf.format(PEOPLE.length);
  $('m-judges').textContent = nf.format(SHEET_COUNT['판사'] || 0);
  $('m-const').textContent = nf.format(SHEET_COUNT['헌법재판관'] || 0);
  $('m-orgs').textContent = nf.format((SUMMARY.main || []).filter(function (r) { return r[0] !== '합계'; }).length);
  $('m-news').textContent = nf.format((N.meta && N.meta.totalArticles) || 0);
  $('tab-people-count').textContent = nf.format(PEOPLE.length);
  $('tab-org-count').textContent = nf.format((SUMMARY.main || []).filter(function (r) { return r[0] !== '합계'; }).length);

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

  // 인물 상세 — 과거 주요 이슈(재판 결과·평가·논란) + 갱신 변동 이력(시간 역순)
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
        const kind = it.kind === '논란' ? '논란' : (it.kind === '재판 결과' ? '재판 결과' : (it.kind || '평가·성과'));
        const kindCls = kind === '논란' ? 'is-bad' : (kind === '재판 결과' ? 'is-etc' : 'is-good');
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
    sec.appendChild(el('p', { class: 'sec-note', text: '과거 재판 결과·평가·논란은 공신력 있는 매체·기관 보도 원문으로 확인된 것만 실었습니다 · 제목을 누르면 원문으로 이동 · 최신순' }));
    return sec;
  }

  // 인물 상세 — ⚖️ 담당 재판 · 사건 이력 (person_cases.js)
  // 출처 URL이 있으면 takeStaticLink로 링크를 연결한다 (GitHub Pages에서는 새 탭으로 바로 열림).
  function personCasesSection(p) {
    const rows = PERSON_CASES[String(p.id)] || [];
    if (!rows.length) return null;
    const sec = el('section', { class: 'd-sec d-cases' },
      el('h3', {}, '⚖️ 담당 재판 · 사건 이력 ', el('span', { class: 'num', text: nf.format(rows.length) })));
    const ol = el('ol', { class: 'pcase-list' });
    rows.forEach(function (c) {
      const li = el('li', { class: 'pcase' });
      li.appendChild(el('div', { class: 'pcase-top' },
        el('span', { class: 'pcase-title', text: c.title }),
        c.role ? el('span', { class: 'badge role', text: c.role }) : null,
        c.period ? el('span', { class: 'pcase-period', text: c.period }) : null
      ));
      if (c.summary) li.appendChild(el('p', { class: 'pcase-sum', text: c.summary }));
      if (c.url) {
        li.appendChild(el('p', { class: 'pcase-src' },
          '출처 · ',
          takeStaticLink(c.url, 'fact-link', (c.source || '원문 보기') + ' ↗')));
      } else if (c.source) {
        li.appendChild(el('p', { class: 'pcase-src', text: '출처 · ' + c.source }));
      }
      ol.appendChild(li);
    });
    sec.appendChild(ol);
    sec.appendChild(el('p', { class: 'sec-note', text: '그 사람이 재판부·대법관·재판장·주심·수사 책임자로 맡았던 사건만 실었습니다 · 공개 판결·보도로 확인된 것' }));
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

  /* ───────────────────────── ① 현안 티커 ───────────────────────── */
  const tickerView = $('ticker-view');
  const tickerTrack = $('ticker-track');
  const tickerList = $('ticker-list');
  const tickerMore = $('ticker-more');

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
          el('span', { class: 'tk-d', text: a.d.replace(/-/g, '.') })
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
          el('span', { class: 'tk-d', text: a.d.replace(/-/g, '.') })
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
        parkStaticLinks(tickerTrack);   // 같은 링크를 두 곳에 두지 않는다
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

  function startMarquee() {
    const noop = { reset: function () {}, pause: function () {}, resume: function () {} };
    if (!tickerTrack || !tickerView) return noop;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return noop;
    let x = 0, paused = false, last = 0, raf = null;
    const SPEED = 34; // px per second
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
      reset: function () {
        x = 0;
        last = 0;
        tickerTrack.style.transform = 'translateX(0px)';
      },
      pause: pause,
      resume: resume
    };
  }

  /* ───────────────────────── ② 사건·재판 3단 박스 ───────────────────────── */
  function renderCaseBox(cfg) {
    const list = $(cfg.list);
    const note = $(cfg.note);
    const toggle = $(cfg.toggle);
    const items = cfg.items || [];
    if (!list) return;
    let open = false;
    const PREVIEW = 5;

    if (note) note.textContent = nf.format(items.length) + '건 · ' + cfg.basis;

    function paint() {
      parkStaticLinks(list);
      list.textContent = '';
      const shown = open ? items : items.slice(0, PREVIEW);
      shown.forEach(function (c) {
        const li = el('li', { class: 'case' });
        li.appendChild(takeStaticLink(c.u, 'case-name', c.name || c.t));
        const meta = el('div', { class: 'case-meta' });
        if (c.badge) meta.appendChild(el('span', { class: 'case-badge', 'data-b': c.badge, text: c.badge }));
        if (c.court) meta.appendChild(el('span', { class: 'case-court', text: c.court }));
        meta.appendChild(el('span', { class: 'case-date', text: String(c.date || '').replace(/-/g, '.') }));
        meta.appendChild(outletBadge(c.s));
        li.appendChild(meta);
        list.appendChild(li);
      });
      if (toggle) {
        toggle.hidden = items.length <= PREVIEW;
        toggle.textContent = open ? '접기' : '더 보기 (' + nf.format(items.length - PREVIEW) + '건)';
      }
    }
    if (toggle) toggle.addEventListener('click', function () { open = !open; paint(); });
    paint();
  }

  renderCaseBox({
    list: 'interest-list', note: 'interest-note', toggle: 'interest-toggle',
    items: C.interest || [], basis: '4개 매체 최신순'
  });
  renderCaseBox({
    list: 'ongoing-list', note: 'ongoing-note', toggle: 'ongoing-toggle',
    items: C.ongoing || [], basis: '최근 보도일 순'
  });
  renderCaseBox({
    list: 'results-list', note: 'results-note', toggle: 'results-toggle',
    items: C.results || [], basis: '선고일 최신순'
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
        buildOrgSelect();
        refreshList();
      });
      sheetChipsEl.appendChild(b);
    });
  })();

  function countBy(fn) {
    const c = {};
    PEOPLE.forEach(function (p) { const v = fn(p); if (v) c[v] = (c[v] || 0) + 1; });
    return c;
  }
  function inScope(p) {
    if (state.sheet && (p.sheets || '').split(',').indexOf(state.sheet) < 0) return false;
    if (state.field && p.field !== state.field) return false;
    return true;
  }

  (function buildFieldSelect() {
    const c = countBy(function (p) { return inScope(p) ? p.field : null; });
    const keys = FIELD_ORDER.filter(function (f) { return c[f]; });
    Object.keys(c).forEach(function (f) { if (keys.indexOf(f) < 0) keys.push(f); });
    fieldSelect.appendChild(el('option', { value: '', text: '분야 전체' }));
    keys.forEach(function (f) {
      fieldSelect.appendChild(el('option', { value: f, text: f + ' (' + nf.format(c[f]) + ')' }));
    });
    fieldSelect.addEventListener('change', function () {
      state.field = fieldSelect.value;
      buildOrgSelect();
      refreshList();
    });
  })();

  function buildOrgSelect() {
    orgSelect.textContent = '';
    const c = countBy(function (p) { return inScope(p) ? p.orgType : null; });
    const keys = Object.keys(c).sort(function (a, b) { return c[b] - c[a] || a.localeCompare(b, 'ko'); });
    orgSelect.appendChild(el('option', { value: '', text: '기관 전체' }));
    keys.forEach(function (k) {
      orgSelect.appendChild(el('option', { value: k, text: k + ' (' + nf.format(c[k]) + ')' }));
    });
    if (state.org && !c[state.org]) state.org = '';
    orgSelect.value = state.org;
    fieldSelect.value = state.field;
  }

  (function buildSdSelect() {
    const c = countBy(function (p) { return inScope(p) ? p.sd : null; });
    const keys = SD_ORDER.filter(function (s) { return c[s]; });
    Object.keys(c).forEach(function (s) { if (keys.indexOf(s) < 0) keys.push(s); });
    sdSelect.appendChild(el('option', { value: '', text: '시·도 전체' }));
    keys.forEach(function (s) {
      sdSelect.appendChild(el('option', { value: s, text: s + ' (' + nf.format(c[s]) + ')' }));
    });
    sdSelect.addEventListener('change', function () { state.sd = sdSelect.value; refreshList(); });
  })();

  (function buildStatusSelect() {
    const c = countBy(function (p) { return inScope(p) ? p.status : null; });
    const keys = STATUS_ORDER.filter(function (s) { return c[s]; });
    Object.keys(c).forEach(function (s) { if (keys.indexOf(s) < 0) keys.push(s); });
    statusSelect.appendChild(el('option', { value: '', text: '상태 전체' }));
    keys.forEach(function (s) {
      statusSelect.appendChild(el('option', { value: s, text: s + ' (' + nf.format(c[s]) + ')' }));
    });
    statusSelect.addEventListener('change', function () { state.status = statusSelect.value; refreshList(); });
  })();

  buildOrgSelect();
  orgSelect.addEventListener('change', function () { state.org = orgSelect.value; refreshList(); });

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
      if (state.field && p.field !== state.field) continue;
      if (state.org && p.orgType !== state.org) continue;
      if (state.sd && p.sd !== state.sd) continue;
      if (state.status && p.status !== state.status) continue;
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
    const segs = [el('span', { class: 'seg p-duty', text: p.pos || '' })];
    if (p.org) segs.push(el('span', { class: 'seg', text: p.org }));
    dutyExtras(p).forEach(function (d) { segs.push(el('span', { class: 'seg p-duty2', text: d })); });
    if (p.sd) segs.push(el('span', { class: 'seg', text: p.sd }));
    const btn = el('button', { class: 'person', type: 'button', 'data-id': String(p.id) },
      el('div', { class: 'p-top' },
        el('span', { class: 'p-name', text: displayName(p) }),
        el('span', { class: 'p-sheet', text: (p.sheets || '').split(',').join('·') }),
        statusBadge(p),
        (NEWS_COUNT[String(p.id)] > 0 || CASE_COUNT[String(p.id)] > 0) ? el('span', { class: 'p-chips' },
          (NEWS_COUNT[String(p.id)] > 0) ? el('span', { class: 'p-news', text: '기사 ' + NEWS_COUNT[String(p.id)] }) : null,
          (CASE_COUNT[String(p.id)] > 0) ? el('span', { class: 'p-cases', text: '사건 ' + CASE_COUNT[String(p.id)] }) : null
        ) : null
      ),
      el('div', { class: 'p-meta' },
        p.pos ? segs.shift() : null,
        segs.length ? segs : el('span', { class: 'seg', text: '—' })
      )
    );
    btn.addEventListener('click', function () { openPerson(p.id); });
    li.appendChild(btn);
    return li;
  }

  function updateResultsCount() {
    const total = state.filtered.length;
    const hasCond = !!(state.q.trim() || state.sheet || state.field || state.org || state.sd || state.status || state.onlyNews);
    resultsCountEl.textContent = '';
    if (hasCond) {
      resultsCountEl.append('조건에 맞는 인물·자리 ', el('strong', { text: nf.format(total) }), '건');
      if (state.q.trim()) resultsCountEl.append(' · 검색어 ', el('span', { class: 'q-tag', text: '“' + state.q.trim() + '”' }));
    } else {
      resultsCountEl.append('전체 ', el('strong', { text: nf.format(total) }), '건');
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
    if (rest > 0) moreBtn.textContent = '더 보기 (' + nf.format(rest) + '건 남음)';
    markActive();
  }

  function refreshList() {
    state.filtered = computeFiltered();
    state.rendered = 0;
    listEl.textContent = '';
    emptyEl.hidden = state.filtered.length !== 0;
    if (state.filtered.length === 0) emptyEl.textContent = '조건에 맞는 자리가 없습니다. 검색어나 필터를 바꿔 보세요.';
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

    detailEl.appendChild(el('p', { class: 'd-kicker', text: (p.sheets || '').split(',').join(' · ') + ' · ' + (p.no ? 'No. ' + p.no : '') }));
    detailEl.appendChild(el('h2', { class: 'd-name', text: displayName(p) }));
    detailEl.appendChild(el('div', { class: 'd-badges' }, posBadge(p),
      dutyExtras(p).map(function (d) { return el('span', { class: 'badge duty', text: d }); }),
      statusBadge(p),
      p.field ? el('span', { class: 'badge plain', text: p.field }) : null));

    const lead = [whereText(p), p.pos ? null : p.field].filter(Boolean).join(' · ');
    detailEl.appendChild(el('p', { class: 'd-lead', text: lead || '—' }));
    detailEl.appendChild(el('hr', { class: 'd-rule' }));

    // 기본 정보
    const facts = el('dl', { class: 'facts' });
    function fact(k, v) {
      if (!v) return;
      facts.appendChild(el('dt', { text: k }));
      facts.appendChild(el('dd', { text: v }));
    }
    fact('분야', p.field);
    fact('기관 구분', p.orgType);
    fact('소속', p.org);
    fact('직위', p.pos);
    fact('시·도', p.sd);
    fact('임명일', p.start);
    if (p.court) fact('법원 구분', p.court);
    if (p.startBasis) fact('시작일 근거', p.startBasis);
    if (p.appt) fact('판사 임용일', p.appt);
    if (p.apptBasis) fact('임용일 근거', p.apptBasis);
    if (p.actStatus) fact('활동 상태', p.actStatus);
    if (p.confirmed) fact('확인일', p.confirmed);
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

    // ⚖️ 담당 재판 · 사건 이력
    const caseSec = personCasesSection(p);
    if (caseSec) detailEl.appendChild(caseSec);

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
    detailEl.appendChild(el('section', { class: 'd-sec' },
      el('h3', {}, nf.format(OUTLET_DEFS.length) + '개 매체에서 최신 기사 바로 찾기'),
      groups,
      gLink,
      el('p', { class: 'sec-note', text: '버튼을 누르면 각 매체의 기사 검색 결과가 열립니다(일부 매체는 구글 뉴스의 매체 한정 검색).' })
    ));
  }

  /* ───────────────────────── ③ 기관·분야별 탭 ───────────────────────── */
  const STATUS_KEYS = ['재직', '직무대리', '직무정지', '공석', '확인 필요'];
  const statusCellClass = { '재직': '재직', '직무대리': '직무대리', '직무정지': '직무정지', '공석': '공석', '확인 필요': '확인필요' };

  function renderSummaryStrip() {
    const totalRow = (SUMMARY.main || []).find(function (r) { return r[0] === '합계'; }) || [];
    const strip = $('sum-strip');
    strip.textContent = '';
    const cells = [
      { k: '전체 자리', v: totalRow[7], cls: '' },
      { k: '재직', v: totalRow[2], cls: '재직' },
      { k: '직무대리', v: totalRow[3], cls: '직무대리' },
      { k: '직무정지', v: totalRow[4], cls: '직무정지' },
      { k: '공석', v: totalRow[5], cls: '공석' },
      { k: '확인 필요', v: totalRow[6], cls: '확인필요' }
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
    state.field = cfg.field || '';
    state.org = cfg.orgType || '';
    state.status = '';
    state.sd = '';
    state.q = '';
    qEl.value = '';
    clearQEl.classList.remove('show');
    sheetChipsEl.querySelectorAll('.chip').forEach(function (c) {
      c.setAttribute('aria-pressed', c.dataset.key === state.sheet ? 'true' : 'false');
    });
    fieldSelect.value = state.field;
    buildOrgSelect();
    state.org = cfg.orgType || '';
    orgSelect.value = state.org;
    sdSelect.value = '';
    statusSelect.value = '';
    setTab('people');
    refreshList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function orgCard(title, subLines, counts, onClick) {
    const card = el('article', { class: 'com-card', role: onClick ? 'button' : null, tabindex: onClick ? '0' : null });
    card.appendChild(el('h3', { class: 'com-name', text: title }));
    (subLines || []).forEach(function (s) { card.appendChild(el('p', { class: 'com-sub', text: s })); });
    const box = el('div', { class: 'com-members' });
    counts.forEach(function (c) {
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

  function renderOrgs() {
    renderSummaryStrip();
    const rows = (SUMMARY.main || []).filter(function (r) { return r[0] !== '합계'; });
    const fields = FIELD_ORDER.filter(function (f) { return rows.some(function (r) { return r[0] === f; }); });
    rows.forEach(function (r) { if (fields.indexOf(r[0]) < 0) fields.push(r[0]); });

    $('org-head').textContent = '';
    $('org-head').append('기관 구분 ', el('strong', { text: nf.format(rows.length) }), '개 · ',
      el('strong', { text: nf.format(rows.reduce(function (a, r) { return a + Number(r[7] || 0); }, 0)) }), '자리 · ',
      '카드를 누르면 그 기관의 인물만 모아 봅니다');

    const chips = $('org-field-chips');
    chips.textContent = '';
    const allChip = el('button', { class: 'chip', type: 'button', 'aria-pressed': state.orgField === '' ? 'true' : 'false' },
      '전체 ', el('span', { class: 'num', text: String(rows.length) }));
    allChip.addEventListener('click', function () { state.orgField = ''; renderOrgs(); });
    chips.appendChild(allChip);
    fields.forEach(function (f) {
      const n = rows.filter(function (r) { return r[0] === f; }).length;
      const b = el('button', { class: 'chip', type: 'button', 'aria-pressed': state.orgField === f ? 'true' : 'false' },
        f, el('span', { class: 'num', text: String(n) }));
      b.addEventListener('click', function () { state.orgField = f; renderOrgs(); });
      chips.appendChild(b);
    });

    const grid = $('org-grid');
    grid.textContent = '';
    rows.filter(function (r) { return !state.orgField || r[0] === state.orgField; }).forEach(function (r) {
      const counts = STATUS_KEYS.map(function (k, i) { return { k: k, v: Number(r[2 + i] || 0) }; });
      const card = orgCard(r[1], [r[0] + ' · 전체 ' + nf.format(Number(r[7] || 0)) + '자리'], counts,
        function () { filterTo({ sheet: '주요공직자', field: r[0], orgType: r[1] }); });
      grid.appendChild(card);
    });

    // 판사: 법원 구분
    const jGrid = $('judge-grid');
    jGrid.textContent = '';
    const courtRows = (SUMMARY.judgeCourt || []).filter(function (r) { return r[0] !== '합계'; });
    const jTotal = (SUMMARY.judgeCourt || []).find(function (r) { return r[0] === '합계'; });
    $('judge-head').textContent = '';
    $('judge-head').append('판사 현황 ', el('span', { class: 'num', text: nf.format(jTotal ? jTotal[5] : 0) }), ' · 법원 구분 ', String(courtRows.length), '개');
    courtRows.forEach(function (r) {
      jGrid.appendChild(orgCard(r[0], ['전체 ' + nf.format(Number(r[5] || 0)) + '명'], [
        { k: '활동 중', v: Number(r[1] || 0) },
        { k: '재판 외', v: Number(r[2] || 0) },
        { k: '활동 안 함', v: Number(r[3] || 0) },
        { k: '확인 필요', v: Number(r[4] || 0) }
      ], function () { filterTo({ sheet: '판사', field: '법원', orgType: r[0] }); }));
    });

    // 판사: 활동 상태
    const aGrid = $('activity-grid');
    aGrid.textContent = '';
    const actRows = (SUMMARY.judgeActivity || []).filter(function (r) { return r[0] !== '합계'; });
    actRows.forEach(function (r) {
      const card = el('article', { class: 'com-card' });
      card.appendChild(el('h3', { class: 'com-name', text: r[0] }));
      card.appendChild(el('p', { class: 'com-sub', text: r[1] || '' }));
      card.appendChild(el('div', { class: 'act-row' },
        el('span', { class: 'lbl', text: '인원' }),
        el('span', { class: 'n', text: nf.format(Number(r[2] || 0)) + '명' })
      ));
      aGrid.appendChild(card);
    });

    const notes = (SUMMARY.militaryNotes || []);
    if (notes.length) $('mil-note').textContent = '군판사 · ' + notes.join(' / ');
  }

  /* ───────────────────────── 탭 ───────────────────────── */
  function setTab(name) {
    state.tab = name;
    document.querySelectorAll('.tab').forEach(function (t) {
      t.setAttribute('aria-selected', t.dataset.tab === name ? 'true' : 'false');
    });
    $('panel-people').hidden = name !== 'people';
    $('panel-orgs').hidden = name !== 'orgs';
  }
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () { setTab(t.dataset.tab); });
  });

  /* ───────────────────────── 시작 ───────────────────────── */
  renderOrgs();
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
