/* 시대별 세계 지도 탐색 — Leaflet EPSG:4326 + 빙하기 지형도 + 시대별 역사 경계 */
(function () {
  'use strict';

  var DATA = {
    eras: 'data/eras.json',
    aliases: 'data/aliases.json',
    markers: 'data/markers.json',
    cities: 'data/cities.json',
    searchIndex: 'data/search_index.json',
    events: 'data/events.json',
    cityProfiles: 'data/city_profiles.json',
    eraGuides: 'data/era_guides.json',
    erasEn: 'data/eras_en.json',
    eraGuidesEn: 'data/era_guides_en.json',
    eventsEn: 'data/events_en.json',
    citiesEn: 'data/cities_en.json',
    cityProfilesEn: 'data/city_profiles_en.json',
    markersEn: 'data/markers_en.json',
    polyEn: 'data/poly_en.json',
    polityProfiles: 'data/polity_profiles.json',
    polityProfilesEn: 'data/polity_profiles_en.json',
    climateEvents: 'data/climate_events.json',
    climateEventsEn: 'data/climate_events_en.json',
    archaeoSites: 'data/archaeo_sites.json',
    archaeoSitesEn: 'data/archaeo_sites_en.json',
    periods: 'data/periods.json',
    periodsEn: 'data/periods_en.json',
    slicesIndex: 'data/slices_index.json',
    polityCapitals: 'data/polity_capitals.json',
    polityCapitalsEn: 'data/polity_capitals_en.json',
    boundaryEvents: 'data/boundary_events.json',
    boundaryEventsEn: 'data/boundary_events_en.json'
  };

  var state = {
    eras: [],
    aliases: [],
    markers: [],
    cities: { by_year: {} },
    cityProfiles: {},
    extraCities: [],
    cityProfileMeta: {},
    searchIndex: [],
    events: [],
    eventItems: [],
    eraGuides: [],       // 시대별 특징 가이드 (정치·사상·문화·대표 사건)
    regionalNotes: [],   // 연도별 지역 대표 시대 노트
    polityProfiles: {},  // 정치체별 역사 프로필 (data/polity_profiles.json)
    polityAlias: {},     // 정규화된 이름 → 프로필 id
    polityProfileMeta: {},
    boundaryEvents: null,  // 영역 변경 사건 (data/boundary_events.json)
    yearToEraIndex: {},
    eraIndex: 0,
    currentYear: -20000,  // 연속 연도 상태 (기본: 빙하기 극대기)
    stepUnit: 100,        // ◀▶ 이동 단위: 1·10·50·100·1000년
    viewEra: null,        // 현재 연도에 맞춰 해석한 표시용 시대 (근접 슬라이스 재사용 시 label·approx_note 덮어씀)
    sliceCache: {},     // file -> GeoJSON
    sliceLayer: null,   // L.GeoJSON for the current era
    layers: [],         // feature layers of the current slice
    selectedLayer: null,
    selectedMarkerId: null,
    selectedCityKey: null,
    cityItems: [],      // [{mk, city}] for the current era
    showMarkers: true,
    showCities: true,
    showBorders: true,
    basemap: 'terrain',   // 'terrain' = 고해상도 지형도(기본) · 'ice' = 빙하기 해안선
    searchBase: [],
    searchItems: [],
    searchActive: -1,
    loadToken: 0,
    rendered: false,
    mobileDrawer: null,   // 모바일 상단 드로어: null | 'panel' | 'events'
    eraBadgeOpen: (function () { try { var v = localStorage.getItem('atlas_era_badge_open'); return v === null ? true : v === '1'; } catch (e) { return true; } })(),  // 좌측 상단 연대 배지 펼침 여부 (기본 펼침)
    panelTitle: '',       // 현재 선택된 항목 이름 (모바일 「시기 설명」 버튼에 간략 표시)
    lang: 'ko',           // 'ko' | 'en' (localStorage 'atlas_lang' / ?lang=en)
    en: null,             // English data bundle (lazy-loaded when EN is selected)
    viewExact: true,      // 현재 viewEra가 정확히 일치하는 시대인지
    climateEvents: [],    // 기후변화 이벤트 빠른 이동 버튼 15개 (data/climate_events.json)
    markerCopies: {},     // 마커 동서 복제본 (id → [-360, 0, +360] 오프셋 마커 배열)
    sliceClones: [],      // 현재 슬라이스 폴리곤의 동서 복제본
    viewMode: '2d',       // '2d' = Leaflet 평면 지도(기본) · '3d' = Three.js 3D 지구본(lazy-load)
    archaeoSites: [],     // 선사·초기 신석기 유적지 (data/archaeo_sites.json)
    archaeoItems: [],     // 현재 연도에 표시 중인 유적 마커 [{mk, copies, site}]
    selectedSiteId: null,
    archaeoCopies: {},
    periods: [],          // 연도 범위별 시기 제목·설명 (data/periods.json)
    slicesIndex: null,    // 정확 연도 슬라이스 색인 (data/slices_index.json)
    polityCapitals: [],   // 177개 정치체 수도 핀 (data/polity_capitals.json)
    capitalItems: [],     // 현재 연도에 표시 중인 수도 마커
    capitalActive: [],    // [{cap, idx}] 현재 연도 활성 수도
    capitalCopies: {},
    selectedCapitalId: null,
    desktopPanelOpen: true,   // PC 우측 「시기 설명」 패널 펼침 상태 (localStorage 'atlas_desktop_panel_open')
    desktopEventsOpen: true   // PC 우측 「주요 사건」 패널 펼침 상태 (localStorage 'atlas_desktop_events_open')
  };

  // 3D 지구본 상태 (globe3d.js는 사용자가 3D 버튼을 처음 눌렀을 때만 lazy-load)
  var globe = { inst: null, loading: null, enterToken: 0 };
  var globeEnter = null;

  var SOURCE_CLIO = {
    label: 'Cliopatria — Seshat Global History Databank (CC BY 4.0)',
    url: 'https://github.com/Seshat-Global-History-Databank/cliopatria',
    paper: {
      label: 'Bennett et al. 2025, Scientific Data (DOI 10.1038/s41597-025-04516-9)',
      url: 'https://doi.org/10.1038/s41597-025-04516-9'
    }
  };
  var SOURCE_HB = {
    label: 'historical-basemaps — A. Ourednik (GPL-3.0)',
    url: 'https://github.com/aourednik/historical-basemaps'
  };

  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- 언어 (한국어 | EN) ---------------- */
  // 우선순위: ?lang=en|ko 쿼리(저장됨) → localStorage 'atlas_lang' → 기본 ko
  var initialLang = (function () {
    var q = null;
    try {
      var m = /[?&]lang=(en|ko)(?:&|$)/i.exec(location.search || '');
      if (m) q = m[1].toLowerCase();
    } catch (e) { /* ignore */ }
    if (q === 'en' || q === 'ko') {
      try { localStorage.setItem('atlas_lang', q); } catch (e) { /* ignore */ }
      return q;
    }
    try {
      var s = localStorage.getItem('atlas_lang');
      if (s === 'en' || s === 'ko') return s;
    } catch (e) { /* ignore */ }
    return 'ko';
  })();
  state.lang = initialLang;

  function isEn() { return state.lang === 'en'; }
  function tr(ko, en) { return state.lang === 'en' ? en : ko; }

  // 화면 정적 문구(헤더·버튼·모달 등) 사전. index.html의 data-i18n* 속성으로 적용합니다.
  var I18N = {
    ko: {
      siteTitle: '🌍 시대별 세계 지도 탐색',
      siteSub: '고해상도 지형도·빙하기 해안선 위에 얹은 역사 경계와 주요 사건',
      docTitleSuffix: ' · 🌍 시대별 세계 지도 탐색',
      metaDesc: '고해상도 세계 지형도와 빙하기 해안선 지도 위에서 시대별 국가·지역 경계와 주요 도시, 주요 역사 사건을 찾아보는 인터랙티브 지도. 약 2만 년 전부터 2020년까지, 100년 간격 시간축 위에서 1·10·50·100·1000년 단위로 이동.',
      basemapGroup: '배경 지도 전환',
      basemapLabel: '배경 지도',
      bmTerrainFull: '고해상도 지형도',
      bmTerrainShort: '지형도',
      bmTerrainTitle: '16,200×8,100 고해상도 지형도 (현재의 해안선·국경선)',
      bmIceFull: '빙하기 해안선',
      bmIceShort: '빙하기',
      bmIceTitle: '빙하기 해안선 지도 (약 2만 년 전~기원전 5000년경 해안선)',
      searchPlaceholder: '지역·국가·도시·시대 검색 (예: 낙양, 장안, 고조선, 로마 · 영문 가능)',
      searchAria: '지역·국가·도시·시대 검색',
      toggleMarkers: '빙하기 지역 보기',
      toggleMarkersTitle: '빙하기~기원전 5000년 핵심 지역 마커를 보여 줍니다',
      toggleCities: '주요 도시 · 유적',
      toggleCitiesTitle: '선택한 시대의 세계 주요 도시 5곳과 그 시대에 활동한 선사·신석기 유적을 보여 줍니다',
      toggleBorders: '경계 표시',
      toggleBordersTitle: '선택한 시대의 역사 경계(폴리곤)를 보여 줍니다',
      btnAbout: '출처·안내',
      mapAria: '시대별 세계 지도',
      coordsInit: '위도 · 경도',
      loading: '불러오는 중…',
      mTabbarAria: '지도 정보 접기·펼치기',
      mDescLabel: '시기 설명',
      mEventsLabel: '주요 사건',
      sidebarAria: '시대 상세 정보와 주요 사건',
      panelAria: '선택한 지역 상세 정보',
      panelCloseAria: '시기 설명 닫기',
      eventsPanelAria: '주요 사건',
      eventsCloseAria: '주요 사건 닫기',
      eventsTitle: '📌 주요 사건',
      eventsNote: '사건 카드를 누르면 관련 지역으로 지도가 이동합니다. 출처는 카드의 링크를 참고하세요.',
      sliderAria: '시대 슬라이더 (100년 간격 시대 이동)',
      sliderStart: '약 2만 년 전',
      sliderEnd: '2020년',
      stepLabel: '이동 단위',
      stepAria: '연도 이동 단위 선택',
      quickAria: '시대 빠른 이동',
      aboutTitle: '출처·안내',
      aboutCloseAria: '닫기',
      langSwitchAria: '언어 전환',
      viewGroup: '보기 모드 전환 (2D 지도 · 3D 지구본)',
      viewLabel: '보기',
      view2dFull: '2D 지도',
      view2dShort: '2D',
      view2dTitle: '평면 지도 보기 (기본)',
      view3dFull: '3D 지구본',
      view3dShort: '3D',
      view3dTitle: '3D 지구본 보기 — 구체를 남북·동서로 자유롭게 회전',
      globeAria: '3D 지구본',
      globeHint: '드래그: 자유 회전(북극·남극 너머) · 휠/핀치: 확대·축소 · 클릭: 경계·도시·지역 선택',
      hideLabel: '숨기기',
      hidePanelTitle: '시기 설명 패널 숨기기',
      hidePanelAria: '시기 설명 패널 숨기기',
      hideEventsTitle: '주요 사건 패널 숨기기',
      hideEventsAria: '주요 사건 패널 숨기기',
      restorePanelTitle: '시기 설명 패널 다시 열기',
      restorePanelAria: '시기 설명 패널 다시 열기',
      restoreEventsTitle: '주요 사건 패널 다시 열기',
      restoreEventsAria: '주요 사건 패널 다시 열기'
    },
    en: {
      siteTitle: '🌍 World Map Through the Ages',
      siteSub: 'Historical borders and key events layered over high-res relief and Ice Age coastlines',
      docTitleSuffix: ' · 🌍 World Map Through the Ages',
      metaDesc: 'Interactive map of historical borders, major cities and key events from c. 20,000 years ago to 2020, built on a high-resolution world relief map and an Ice Age coastline map. Move along the timeline in steps of 1, 10, 50, 100 or 1000 years.',
      basemapGroup: 'Switch base map',
      basemapLabel: 'Base map',
      bmTerrainFull: 'High-Res Relief',
      bmTerrainShort: 'Relief',
      bmTerrainTitle: '16,200×8,100 high-resolution relief map (modern coastlines & borders)',
      bmIceFull: 'Ice Age Coast',
      bmIceShort: 'Ice Age',
      bmIceTitle: 'Ice Age coastline map (coastlines c. 20,000 yrs ago – c. 5000 BCE)',
      searchPlaceholder: 'Search regions, countries, cities, eras (e.g. Luoyang, Rome)',
      searchAria: 'Search regions, countries, cities, eras',
      toggleMarkers: 'Ice Age Sites',
      toggleMarkersTitle: 'Show key Ice Age–c. 5000 BCE region markers',
      toggleCities: 'Cities & Sites',
      toggleCitiesTitle: 'Show the five major world cities and the prehistoric/Neolithic sites active in the selected era',
      toggleBorders: 'Borders',
      toggleBordersTitle: 'Show historical borders (polygons) for the selected era',
      btnAbout: 'Sources',
      mapAria: 'World map by era',
      coordsInit: 'Lat · Lon',
      loading: 'Loading…',
      mTabbarAria: 'Expand or collapse map information',
      mDescLabel: 'Period Guide',
      mEventsLabel: 'Key Events',
      sidebarAria: 'Era details and key events',
      panelAria: 'Details of the selected region',
      panelCloseAria: 'Close period guide',
      eventsPanelAria: 'Key events',
      eventsCloseAria: 'Close key events',
      eventsTitle: '📌 Key Events',
      eventsNote: 'Tap an event card to fly the map to its location. See the links on each card for sources.',
      sliderAria: 'Era slider (100-year steps)',
      sliderStart: '~20,000 yrs ago',
      sliderEnd: '2020 CE',
      stepLabel: 'Step',
      stepAria: 'Select year step unit',
      quickAria: 'Quick jump to era',
      aboutTitle: 'Sources & Notes',
      aboutCloseAria: 'Close',
      langSwitchAria: 'Language',
      viewGroup: 'Switch view mode (2D map · 3D globe)',
      viewLabel: 'View',
      view2dFull: '2D Map',
      view2dShort: '2D',
      view2dTitle: 'Flat 2D map (default)',
      view3dFull: '3D Globe',
      view3dShort: '3D',
      view3dTitle: '3D globe — rotate freely across poles and longitudes',
      globeAria: '3D globe',
      globeHint: 'Drag: free rotation (across poles) · wheel/pinch: zoom · click: select a border, city or site',
      hideLabel: 'Hide',
      hidePanelTitle: 'Hide the Period Guide panel',
      hidePanelAria: 'Hide the Period Guide panel',
      hideEventsTitle: 'Hide the Key Events panel',
      hideEventsAria: 'Hide the Key Events panel',
      restorePanelTitle: 'Show the Period Guide panel',
      restorePanelAria: 'Show the Period Guide panel',
      restoreEventsTitle: 'Show the Key Events panel',
      restoreEventsAria: 'Show the Key Events panel'
    }
  };

  function applyStaticI18n() {
    var d = I18N[state.lang] || I18N.ko;
    document.documentElement.lang = state.lang;
    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', d.metaDesc);
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      var k = el.getAttribute('data-i18n');
      if (d[k] != null) el.textContent = d[k];
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-placeholder]'), function (el) {
      var k = el.getAttribute('data-i18n-placeholder');
      if (d[k] != null) el.setAttribute('placeholder', d[k]);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-title]'), function (el) {
      var k = el.getAttribute('data-i18n-title');
      if (d[k] != null) el.setAttribute('title', d[k]);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-aria]'), function (el) {
      var k = el.getAttribute('data-i18n-aria');
      if (d[k] != null) el.setAttribute('aria-label', d[k]);
    });
    // 이동 단위 <option> 문구
    if (els.stepUnit) {
      Array.prototype.forEach.call(els.stepUnit.options, function (opt) {
        var v = opt.value;
        opt.textContent = isEn() ? (v + ' yr') : (v + '년');
      });
    }
    // 출처·안내 모달 본문 (한국어/영어 블록)
    var koBody = document.getElementById('about-body-ko');
    var enBody = document.getElementById('about-body-en');
    if (koBody) koBody.hidden = isEn();
    if (enBody) enBody.hidden = !isEn();
    // 언어 버튼 활성 표시
    Array.prototype.forEach.call(document.querySelectorAll('.lang-btn'), function (b) {
      var on = b.getAttribute('data-lang') === state.lang;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    updateGlobeAttr();
    if (typeof updateEraBadgeUI === 'function') updateEraBadgeUI();
  }

  var els = {
    searchInput: $('search-input'),
    searchResults: $('search-results'),
    toggleMarkers: $('toggle-markers'),
    toggleCities: $('toggle-cities'),
    toggleBorders: $('toggle-borders'),
    btnAbout: $('btn-about'),
    bmTerrain: $('bm-terrain'),
    bmIce: $('bm-ice'),
    basemapBadge: $('basemap-badge'),
    map: $('map'),
    eraBadge: $('era-badge'),
    badgeLabel: $('era-badge-label'),
    badgeTitle: $('era-badge-title'),
    badgeToggle: $('era-badge-toggle'),
    badgeChip: $('era-badge-chip'),
    badgeChipLabel: $('era-badge-chip-label'),
    badgeBody: $('era-badge-body'),
    badgeNote: $('era-badge-note'),
    badgeCount: $('era-badge-count'),
    eraApprox: $('era-approx'),
    coords: $('coords'),
    loading: $('loading'),
    panel: $('panel'),
    panelBody: $('panel-body'),
    panelClose: $('panel-close'),
    prevEra: $('prev-era'),
    nextEra: $('next-era'),
    eraLabel: $('era-label'),
    eraTitle: $('era-title'),
    yearSlider: $('year-slider'),
    stepUnit: $('step-unit'),
    quickButtons: $('quick-buttons'),
    eventsEra: $('events-era'),
    eventsList: $('events-list'),
    eventsClose: $('events-close'),
    sidebar: $('sidebar'),
    mTabbar: $('m-tabbar'),
    mToggleDesc: $('m-toggle-desc'),
    mToggleEvents: $('m-toggle-events'),
    mDescArrow: $('m-desc-arrow'),
    mEventsArrow: $('m-events-arrow'),
    mDescSub: $('m-desc-sub'),
    aboutModal: $('about-modal'),
    aboutClose: $('about-close'),
    toast: $('toast'),
    viewSwitch: $('view-switch'),
    view2d: $('view-2d'),
    view3d: $('view-3d'),
    globeWrap: $('globe-wrap'),
    globeStage: $('globe-stage'),
    globeMsg: $('globe-msg'),
    globeAttr: $('globe-attr'),
    panelHide: $('panel-hide'),
    eventsHide: $('events-hide'),
    restorePanel: $('restore-panel'),
    restoreEvents: $('restore-events')
  };

  /* ---------------- 모바일 상단 드로어 ---------------- */
  var MOBILE_MQ = window.matchMedia ? window.matchMedia('(max-width: 760px)') : null;
  function isMobileLayout() { return !!(MOBILE_MQ && MOBILE_MQ.matches); }

  function updateMobileDrawerUI() {
    var open = state.mobileDrawer;
    var descOpen = open === 'panel';
    var evOpen = open === 'events';
    if (els.sidebar) els.sidebar.setAttribute('data-open', open || '');
    if (els.mToggleDesc) {
      els.mToggleDesc.setAttribute('aria-expanded', descOpen ? 'true' : 'false');
      els.mToggleDesc.setAttribute('aria-label', '시기 설명 ' + (descOpen ? '접기' : '펼치기'));
      els.mToggleDesc.classList.toggle('is-open', descOpen);
      var title = state.panelTitle || '';
      els.mToggleDesc.classList.toggle('has-selection', !!title);
      if (els.mDescSub) {
        els.mDescSub.textContent = title;
        els.mDescSub.hidden = !title;
      }
    }
    if (els.mDescArrow) els.mDescArrow.textContent = descOpen ? '▴' : '▾';
    if (els.mToggleEvents) {
      els.mToggleEvents.setAttribute('aria-expanded', evOpen ? 'true' : 'false');
      els.mToggleEvents.setAttribute('aria-label', '주요 사건 ' + (evOpen ? '접기' : '펼치기'));
      els.mToggleEvents.classList.toggle('is-open', evOpen);
    }
    if (els.mEventsArrow) els.mEventsArrow.textContent = evOpen ? '▴' : '▾';
  }

  function setMobileDrawer(which) {
    if (which !== 'panel' && which !== 'events') which = null;
    state.mobileDrawer = which;
    if (which === 'panel' && els.panel) els.panel.scrollTop = 0;
    updateMobileDrawerUI();
  }

  /* ---------------- PC 우측 패널 접기/펼치기(숨기기) ---------------- */
  var DESKTOP_PANEL_KEY = 'atlas_desktop_panel_open';
  var DESKTOP_EVENTS_KEY = 'atlas_desktop_events_open';
  function readPanelPref(key) {
    try {
      var v = localStorage.getItem(key);
      if (v === '0' || v === 'false') return false;
      if (v === '1' || v === 'true') return true;
    } catch (e) { /* ignore */ }
    return true;
  }
  function savePanelPref(key, open) {
    try { localStorage.setItem(key, open ? '1' : '0'); } catch (e) { /* ignore */ }
  }
  state.desktopPanelOpen = readPanelPref(DESKTOP_PANEL_KEY);
  state.desktopEventsOpen = readPanelPref(DESKTOP_EVENTS_KEY);

  function applyDesktopPanelsUI() {
    var mobile = isMobileLayout();
    var pOpen = !!state.desktopPanelOpen;
    var eOpen = !!state.desktopEventsOpen;
    document.body.classList.toggle('dp-panel-closed', !pOpen);
    document.body.classList.toggle('dp-events-closed', !eOpen);
    if (els.restorePanel) els.restorePanel.hidden = mobile || pOpen;
    if (els.restoreEvents) els.restoreEvents.hidden = mobile || eOpen;
    if (els.panelHide) els.panelHide.setAttribute('aria-expanded', pOpen ? 'true' : 'false');
    if (els.eventsHide) els.eventsHide.setAttribute('aria-expanded', eOpen ? 'true' : 'false');
  }
  function setDesktopPanelOpen(open) {
    state.desktopPanelOpen = !!open;
    savePanelPref(DESKTOP_PANEL_KEY, state.desktopPanelOpen);
    applyDesktopPanelsUI();
    if (state.desktopPanelOpen && els.panel) els.panel.scrollTop = 0;
  }
  function setDesktopEventsOpen(open) {
    state.desktopEventsOpen = !!open;
    savePanelPref(DESKTOP_EVENTS_KEY, state.desktopEventsOpen);
    applyDesktopPanelsUI();
  }
  function ensureDesktopPanelOpen() {
    if (!isMobileLayout() && !state.desktopPanelOpen) setDesktopPanelOpen(true);
  }
  applyDesktopPanelsUI();

  /* ---------------- 유틸 ---------------- */
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtYear(y) {
    if (y == null || isNaN(y)) return '—';
    if (isEn()) return formatEnYear(y);
    if (y < 0) return '기원전 ' + String(Math.abs(y)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '년';
    if (y === 1) return '기원후 1년';
    return y + '년';
  }

  // English date format:
  //   -20000 → LGM · ~20,000 yrs ago ; y < -3500 → N yrs ago (2000 기준 환산) ;
  //   -3500..-1 → N BCE ; 1 → 1 CE ; y >= 2 → N CE
  function formatEnYear(y) {
    y = Math.round(Number(y));
    if (isNaN(y)) return '—';
    if (y <= MIN_YEAR) return 'LGM · ~20,000 yrs ago';
    if (y < -3500) return String(2000 - y).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' yrs ago';
    if (y < 0) return String(-y) + ' BCE';
    if (y === 1) return '1 CE';
    return y + ' CE';
  }

  // 빠른 이동 버튼용 영문 간결 표기: LGM · 15k ago · 7k ago · 3500 BCE · 1 CE · 1500 · 2020
  function formatEnShort(y) {
    y = Math.round(Number(y));
    if (y <= MIN_YEAR) return 'LGM';
    if (y < -3500) {
      var n = 2000 - y;
      if (n % 1000 === 0) return (n / 1000) + 'k ago';
      return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' yrs ago';
    }
    if (y < 0) return String(-y) + ' BCE';
    if (y === 1) return '1 CE';
    return String(y);
  }

  /* ---------------- 연도·이동 단위 유틸 ---------------- */
  var MIN_YEAR = -20000;       // 빙하기 극대기
  var ICE_END_YEAR = -13000;   // 1만 5천 년 전
  var MAX_YEAR = 2020;
  var STEP_UNITS = [1, 10, 50, 100, 1000];

  // 동서 무한 순환 복제본 오프셋 (날짜변견선 좌우 연결)
  var WRAP_OFFSETS = [-360, 0, 360];

  // GeoJSON 좌표를 경도 기준 off도 평행이동 (사본 렌더용; properties는 원본 참조를 유지)
  function shiftGeometry(g, off) {
    if (!g) return g;
    function shiftCoords(c) {
      if (typeof c[0] === 'number') return [c[0] + off, c[1]];
      return c.map(shiftCoords);
    }
    switch (g.type) {
      case 'GeometryCollection':
        return { type: g.type, geometries: g.geometries.map(function (x) { return shiftGeometry(x, off); }) };
      case 'Point':
      case 'LineString':
      case 'Polygon':
      case 'MultiPoint':
      case 'MultiLineString':
      case 'MultiPolygon':
        return { type: g.type, coordinates: shiftCoords(g.coordinates) };
      default:
        return g;
    }
  }

  function shiftFeatureCollection(data, off) {
    if (!data || !data.features) return data;
    return {
      type: 'FeatureCollection',
      features: data.features.map(function (f) {
        return { type: 'Feature', properties: f.properties, geometry: shiftGeometry(f.geometry, off) };
      })
    };
  }

  // 한국어 연대 표기: -20000 → 빙하기 극대기 · 약 2만 년 전, -3500 이전 → N만 N천 N백 N십 N년 전,
  // 기원전 3,500~1년 → 기원전 X,XXX년, 1년 → 기원후 1년, 2년 이상 → X년
  function formatKoreanYear(y) {
    y = Math.round(Number(y));
    if (isNaN(y)) return '—';
    if (y <= MIN_YEAR) return '빙하기 극대기 · 약 2만 년 전';
    if (y < -3500) {
      var n = 2000 - y;   // 기원후 2000년 기준 환산
      var man = Math.floor(n / 10000);
      var cheon = Math.floor((n % 10000) / 1000);
      var baek = Math.floor((n % 1000) / 100);
      var sip = Math.floor((n % 100) / 10);
      var il = n % 10;
      var parts = [];
      if (man) parts.push(man + '만');
      if (cheon) parts.push(cheon + '천');
      if (baek) parts.push(baek + '백');
      if (sip) parts.push(sip + '십');
      if (il) {
        parts.push(String(il));
        return parts.join(' ') + '년 전';
      }
      return parts.join(' ') + ' 년 전';
    }
    if (y < 0) return '기원전 ' + String(-y).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '년';
    if (y === 1) return '기원후 1년';
    return y + '년';
  }

  function clampYear(y) {
    y = Math.round(Number(y));
    if (isNaN(y)) y = MIN_YEAR;
    if (y === 0) y = 1;   // 0년은 없다
    if (y < MIN_YEAR) y = MIN_YEAR;
    if (y > MAX_YEAR) y = MAX_YEAR;
    return y;
  }

  // 검색으로 찾은 최초 등장 연도용 클램프: -13000 미만은 1만 5천 년 전으로
  function clampSearchYear(y) {
    y = Math.round(Number(y));
    if (isNaN(y)) return MIN_YEAR;
    if (y === 0) y = 1;
    if (y < ICE_END_YEAR) y = ICE_END_YEAR;
    if (y > MAX_YEAR) y = MAX_YEAR;
    return y;
  }

  // dir(+1/-1) 방향으로 unit년 이동. 0년 건너뛰기·빙하기·2020년 클램프 포함.
  function stepYear(from, dir, unit) {
    from = clampYear(from);
    unit = Math.max(1, Math.round(Number(unit) || 100));
    var to;
    if (dir > 0) {
      if (from < ICE_END_YEAR) return ICE_END_YEAR;   // 빙하기 극대기(-20000) 다음은 1만 5천 년 전
      to = from + unit;
      if (from < 0 && to >= 0) to += 1;               // 기원전 → 기원후: 0년 건너뛰기
      return Math.min(MAX_YEAR, to);
    }
    if (from <= ICE_END_YEAR) return MIN_YEAR;        // 1만 5천 년 전 이전은 빙하기 극대로
    to = from - unit;
    if (from > 0 && to <= 0) to -= 1;                 // 기원후 → 기원전: 0년 건너뛰기
    if (to < ICE_END_YEAR) return MIN_YEAR;
    return to;
  }

  // 연도 → 정확한 시대(있으면) 또는 가장 가까운 시대(같은 거리면 이른 쪽)
  function resolveYear(rawYear) {
    var y = clampYear(rawYear);
    var exactIdx = getEraIndexByYear(y);
    if (exactIdx >= 0) return { year: y, idx: exactIdx, exact: true };
    var best = 0, bd = Infinity;
    for (var i = 0; i < state.eras.length; i++) {
      var d = Math.abs(state.eras[i].year - y);
      if (d < bd) { bd = d; best = i; }
    }
    return { year: y, idx: best, exact: false };
  }

  function enEra(year) {
    var b = state.en && state.en.eras && state.en.eras.by_year;
    if (!b) return null;
    return b[String(year)] || null;
  }

  // 정확 연도 슬라이스: Cliopatria 원본의 FromYear<=year<=ToYear 로 그 해에 존재하는 정치체만 담은 구간(100년 반올림 없음)
  function exactSliceFor(year) {
    var si = state.slicesIndex;
    if (!si || !si.intervals || !si.intervals.length) return null;
    var meta = si.meta || {};
    if (meta.year_min != null && year < meta.year_min) return null;
    if (meta.year_max != null && year > meta.year_max) return null;
    var arr = si.intervals, lo = 0, hi = arr.length - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1, iv = arr[mid];
      if (year < iv.from) hi = mid - 1;
      else if (year > iv.to) lo = mid + 1;
      else return iv;
    }
    return null;
  }

  // 연도가 속한 시기 제목·설명 (범위별 periods.json)
  function periodForYear(year) {
    var list = state.periods || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].from <= year && year <= list[i].to) return list[i];
    }
    return null;
  }
  function periodEnForYear(year) {
    var list = (state.en && state.en.periods) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].from <= year && year <= list[i].to) return list[i];
    }
    return null;
  }

  function buildViewEra(idx, year, exact) {
    var base = state.eras[idx];
    if (!base) return null;
    var v = {};
    for (var k in base) {
      if (Object.prototype.hasOwnProperty.call(base, k)) v[k] = base[k];
    }
    var sl = exactSliceFor(year);
    var exactData = !!sl || exact;
    v.year = year;
    v.dataYear = sl ? sl.from : base.year;   // 슬라이스·별칭 데이터 기준 연도
    v.isApproxYear = !exactData;
    if (v.cities_year == null) v.cities_year = base.year;
    if (sl) {
      v.file = sl.file;
      v.source = 'cliopatria';
      v.count = sl.count;
      v.isExactSlice = true;
      v.approx_note = '';
    } else {
      v.isExactSlice = false;
    }
    var per = periodForYear(year);
    if (isEn()) {
      var ee = enEra(base.year);
      var pe = periodEnForYear(year);
      v.label = formatEnYear(year);
      v.title = (pe && pe.title) || (ee && ee.title) || base.title || '';
      v.note = (pe && pe.note) || (ee && ee.note) || base.note || '';
      if (!exactData) {
        if (base.source === 'basemap-only' || base.source === 'ice-age-map') {
          v.approx_note = 'No borders/cities data · nearest reference: ' + formatEnYear(base.year);
        } else {
          v.approx_note = 'Nearest border/city reference: ' + formatEnYear(base.year) + (ee && ee.approx_note ? ' · ' + ee.approx_note : '');
        }
      } else if (!sl) {
        v.approx_note = (ee && ee.approx_note) || '';
      }
      return v;
    }
    v.label = formatKoreanYear(year);
    if (per) { v.title = per.title; v.note = per.note; }
    if (!exactData) {
      if (base.source === 'basemap-only' || base.source === 'ice-age-map') {
        v.approx_note = '경계·도시 자료 없음 · 근접 시점: ' + formatKoreanYear(base.year);
      } else {
        v.approx_note = '경계·도시 근접 기준: ' + formatKoreanYear(base.year) + (base.approx_note ? ' · ' + base.approx_note : '');
      }
    } else if (!sl) {
      v.approx_note = base.approx_note || '';
    }
    return v;
  }

  // 경도를 -180~+180으로 정규화 (동서 무한 순환 지도에서 날짜변경선 너머 좌표 표기용)
  function normLng(lng) {
    lng = Number(lng);
    if (isNaN(lng)) return lng;
    return ((lng + 540) % 360) - 180;
  }

  function fmtLatLon(lat, lon) {
    lon = normLng(lon);
    var ns = lat >= 0 ? 'N' : 'S';
    var ew = lon >= 0 ? 'E' : 'W';
    return tr('위도 ', 'Lat ') + Math.abs(lat).toFixed(2) + '°' + ns + tr(' · 경도 ', ' · Lon ') + Math.abs(lon).toFixed(2) + '°' + ew;
  }

  function fmtCoordShort(lat, lon) {
    lon = normLng(lon);
    return Math.abs(lat).toFixed(1) + '°' + (lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(lon).toFixed(1) + '°' + (lon >= 0 ? 'E' : 'W');
  }

  // 화면 중심에서 가장 가까운 동서 사본 좌표로 이동 (날짜변경선 너머 끊김 없이)
  // 호출 형태는 Leaflet과 동일: flyToWrapped([lat, lon], zoom, opts)
  function flyToWrapped(center, zoom, opts) {
    var lat = center ? center[0] : null;
    var lon = center ? center[1] : null;
    if (lat == null || lon == null || isNaN(lat) || isNaN(lon)) {
      map.flyTo(center, zoom, opts);
      return;
    }
    // 3D 지구본 모드: 같은 비행 요청을 구체 회전(쿼터니언 슬레르프)으로 처리합니다.
    if (state.viewMode === '3d' && globe.inst) {
      globe.inst.flyTo(lat, lon, opts || {});
      return;
    }
    try {
      var c = map.getCenter();
      if (c && typeof c.lng === 'number') {
        var d = ((lon - c.lng + 540) % 360) - 180;
        map.flyTo([lat, c.lng + d], zoom, opts);
        return;
      }
    } catch (e) { /* 아래 폴백으로 계속 */ }
    map.flyTo([lat, normLng(lon)], zoom, opts);   // 맵이 아직 준비 전이면 정규화된 좌표로 이동
  }

  var toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.hidden = true; }, 3200);
  }

  function showLoading(on) {
    els.loading.hidden = !on;
  }

  function hashName(name) {
    var h = 2166136261;
    var s = String(name || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hueOf(name) { return hashName(name) % 360; }

  /* ---------------- 지도 초기화 ---------------- */
  var map = L.map('map', {
    crs: L.CRS.EPSG4326,
    minZoom: -1,
    maxZoom: 6,
    zoomSnap: 0,
    zoomDelta: 0.5,
    wheelPxPerZoomLevel: 90,
    preferCanvas: true,
    zoomControl: false,
    attributionControl: true,
    // 동서 무한 순환: maxBounds로 경도를 묶지 않고(타일 noWrap:false + worldCopyJump),
    // 남북(위도)만 maxBounds로 부드럽게 ±90 안으로 유지합니다.
    worldCopyJump: true,
    maxBounds: [[-90, -1000000], [90, 1000000]],
    maxBoundsViscosity: 1.0
  });

  map.attributionControl.setPrefix('Leaflet');
  var MAP_ATTR_TEXT = null;
  function updateMapAttribution() {
    var txt = tr('경계: ', 'Borders: ') +
      '<a href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noopener">Cliopatria</a> (CC BY 4.0) · ' +
      '<a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noopener">historical-basemaps</a> (GPL-3.0)';
    if (MAP_ATTR_TEXT && MAP_ATTR_TEXT !== txt) {
      try { map.attributionControl.removeAttribution(MAP_ATTR_TEXT); } catch (e) { /* ignore */ }
    }
    if (MAP_ATTR_TEXT !== txt) map.attributionControl.addAttribution(txt);
    MAP_ATTR_TEXT = txt;
  }
  updateMapAttribution();

  L.control.zoom({ position: 'bottomleft' }).addTo(map);

  /* ---------------- 배경 지도 (고해상도 지형도 ↔ 빙하기 해안선) ---------------- */
  // 배경 지도는 전용 pane(타일 200, 역사 경계 400 사이)에 두어 어떤 순서로 전환해도
  // 역사 경계·마커가 항상 배경 위에 그려지게 합니다.
  map.createPane('basemapPane');
  map.getPane('basemapPane').style.zIndex = 250;

  // EPSG:4326 세계 지도 타일 레이어(512px WebP, z=0..4 = 2×1 ~ 32×16).
  // Leaflet EPSG:4326 배율은 256·2^zoom 이므로 tileSize 512 + zoomOffset -1 이면
  // 지도 zoom 1 → 타일 z=0(2×1, 1024×512), 지도 zoom 5 → 타일 z=4(32×16, 16384×8192)입니다.
  function makeWorldTileLayer(dir, className, attribution) {
    return L.tileLayer(dir + '/{z}/{x}/{y}.webp', {
      pane: 'basemapPane',
      tileSize: 512,
      zoomOffset: -1,
      minNativeZoom: 1,
      maxNativeZoom: 5,
      minZoom: -1,   // 지도 minZoom(-1)·모바일 초기 줌에서도 타일이 지워지지 않도록
      maxZoom: 6,
      noWrap: false,   // 동서 무한 순환: 경도 방향 타일 반복 허용
      keepBuffer: 2,
      updateWhenIdle: false,
      className: className,
      attribution: attribution
    });
  }

  // 고해상도 지형도: 16200×8100 원본을 512px WebP 타일 682장(z=0..4)으로 잘라 두었습니다.
  var terrainLayer = makeWorldTileLayer('tiles/v3', 'terrain-tiles', '');

  // 빙하기 해안선: 16,384×8,192 마스터(ETOPO 2022 60s −120m 해안선 + Batchelor 2019 · ICE-6G_C · ICE-7G_NA 빙상)를
  // 512px WebP 타일 682장(z=0..4)으로 잘라 두었습니다. (assets/ice-age-world.jpg는 축소본 대체용)
  var ICE_TILES_DIR = 'tiles/ice';
  var iceLayer = ICE_TILES_DIR
    ? makeWorldTileLayer(ICE_TILES_DIR, 'ice-tiles', '')
    : L.imageOverlay('assets/ice-age-world.jpg', [[-90, -180], [90, 180]], {
        pane: 'basemapPane',
        interactive: false,
        className: 'ice-overlay',
        alt: '빙하기 해안선 세계 지형도'
      });

  function updateBasemapAttributions() {
    terrainLayer.options.attribution = tr('고해상도 지형도: 사용자 제작 16,200×8,100 지형도', 'High-res relief: user-made 16,200×8,100 relief map');
    if (iceLayer && iceLayer.options) {
      iceLayer.options.attribution = tr('빙하기 해안선: ETOPO 2022 60s · Batchelor 2019 · ICE-6G_C · ICE-7G_NA 기반 재구성', 'Ice Age coastline: reconstructed from ETOPO 2022 60s · Batchelor 2019 · ICE-6G_C · ICE-7G_NA');
      if (iceLayer.options.alt) iceLayer.options.alt = tr('빙하기 해안선 세계 지형도', 'Ice Age coastline world map');
    }
  }
  updateBasemapAttributions();

  function basemapText(name) {
    if (isEn()) {
      return name === 'ice'
        ? { badge: 'Base map: Ice Age Coast active · switch to High-Res Relief with the top button', toast: 'Switched to the Ice Age coastline map.' }
        : { badge: 'Base map: High-Res Relief active · switch to Ice Age Coast with the top button', toast: 'Switched to the high-resolution relief map.' };
    }
    return name === 'ice'
      ? { badge: '배경 지도: 빙하기 해안선 활성 · 고해상도 지형도는 상단 버튼으로 전환', toast: '빙하기 해안선 지도로 전환했습니다.' }
      : { badge: '배경 지도: 고해상도 지형도 활성 · 빙하기 해안선은 상단 버튼으로 전환', toast: '고해상도 지형도로 전환했습니다.' };
  }

  function updateBasemapUI() {
    var isTerrain = state.basemap === 'terrain';
    if (els.bmTerrain) {
      els.bmTerrain.classList.toggle('active', isTerrain);
      els.bmTerrain.setAttribute('aria-pressed', isTerrain ? 'true' : 'false');
    }
    if (els.bmIce) {
      els.bmIce.classList.toggle('active', !isTerrain);
      els.bmIce.setAttribute('aria-pressed', !isTerrain ? 'true' : 'false');
    }
    var txt = basemapText(state.basemap);
    if (els.basemapBadge) els.basemapBadge.textContent = txt ? txt.badge : '';
    if (els.basemapBadge) els.basemapBadge.setAttribute('data-basemap', state.basemap);
    syncEraOverviewExtra();
    notifyGlobe();
  }

  function setBasemap(name, opts) {
    opts = opts || {};
    if (name !== 'terrain' && name !== 'ice') return;
    var changed = state.basemap !== name;
    state.basemap = name;
    if (name === 'terrain') {
      if (map.hasLayer(iceLayer)) map.removeLayer(iceLayer);
      if (!map.hasLayer(terrainLayer)) terrainLayer.addTo(map);
    } else {
      if (map.hasLayer(terrainLayer)) map.removeLayer(terrainLayer);
      if (!map.hasLayer(iceLayer)) iceLayer.addTo(map);
    }
    updateBasemapUI();
    updateEraUI();
    var era = state.viewEra || state.eras[state.eraIndex];
    if (era) updateCount(state.layers.length);
    // 기후변화 카드의 「빙하기 해안선 지도로 보기」 버튼 상태를 맞추기 위해 시대 개요를 다시 그립니다.
    if (els.panel && els.panel.getAttribute('data-kind') === 'era') showEraOverview();
    // 빙하기 지역 패널이 열려 있으면 배경 안내 문구도 함께 갱신
    if (state.selectedMarkerId && els.panel && els.panel.getAttribute('data-kind') === 'marker') {
      for (var i = 0; i < state.markers.length; i++) {
        if (state.markers[i].id === state.selectedMarkerId) { showMarkerPanel(state.markers[i]); break; }
      }
    }
    if (opts.toast && changed) toast(basemapText(name).toast);
    notifyGlobe();
  }

  setBasemap('terrain');

  var WORLD_BOUNDS = [[-90, -180], [90, 180]];
  // 기본 초기 뷰: 한반도 정중앙 + 첨부 스크린샷(IMG_1884) 구도
  // 서쪽 ~100°E(황허·양사오) ~ 동쪽 ~155°E(일본·홋카이도),
  // 남쪽 ~12°N(대만·필리핀 북부) ~ 북쪽 ~65°N(만주·연해주).
  var DEFAULT_VIEW_BOUNDS = [[12, 100], [65, 155]];
  map.fitBounds(DEFAULT_VIEW_BOUNDS, { animate: false });

  // 리셋 기준 뷰 (디버깅·검증용으로도 노출)
  function setDefaultView(opts) {
    map.fitBounds(DEFAULT_VIEW_BOUNDS, opts || { animate: true });
  }

  var markerLayer = L.layerGroup().addTo(map);
  var polygonLayer = L.layerGroup().addTo(map);
  var cityLayer = L.layerGroup().addTo(map);
  var archaeoLayer = L.layerGroup().addTo(map);
  var capitalLayer = L.layerGroup().addTo(map);

  /* ---------------- 스타일 ---------------- */
  function baseStyle(feature) {
    var name = (feature.properties && feature.properties.name) || '';
    var h = hashName(name);
    var hue = h % 360;
    return {
      fillColor: 'hsl(' + hue + ', 48%, 46%)',
      fillOpacity: 0.28 + (h % 6) * 0.012,
      color: 'hsl(' + hue + ', 42%, 26%)',
      weight: 1.2,
      opacity: 0.85,
      lineJoin: 'round'
    };
  }

  function selectedStyle(feature) {
    var s = baseStyle(feature);
    return {
      fillColor: s.fillColor,
      fillOpacity: Math.min(0.58, s.fillOpacity + 0.22),
      color: '#7c2d12',
      weight: 2.8,
      opacity: 1,
      lineJoin: 'round'
    };
  }

  /* ---------------- 마커 ---------------- */
  var markerObjs = {};

  var TIP_DIR = {
    beringia: 'top', doggerland: 'top', sundaland: 'top', sahul: 'top',
    gulf_oasis: 'bottom', yellow_sea: 'top', nile_delta: 'left', mesopotamia: 'top'
  };

  function updateLabelVisibility() {
    var c = map.getContainer();
    c.classList.toggle('labels-off', map.getZoom() < 3.25);
    c.classList.toggle('city-labels-off', map.getZoom() < 2);
    c.classList.toggle('capital-labels-off', map.getZoom() < 2.4);
    if (typeof updateCityLabelCollision === 'function') updateCityLabelCollision();
  }

  function markerEnName(m) {
    var b = state.en && state.en.markers && state.en.markers.by_id;
    return (b && b[m.id] && b[m.id].name) || m.en || m.name;
  }
  function markerDisplayName(m) { return isEn() ? markerEnName(m) : m.name; }

  function renderMarkers() {
    markerLayer.clearLayers();
    markerObjs = {};
    state.markerCopies = {};
    state.markers.forEach(function (m) {
      var dir = TIP_DIR[m.id] || 'top';
      var icon = L.divIcon({
        className: 'site-marker',
        html: '<span class="dot"></span>',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });
      // 동서 무한 순환: 날짜변경선(베링기아~알래스카~추코트카) 좌우에서도
      // 마커가 끊기지 않도록 [-360, 0, +360] 오프셋 사본을 함께 그립니다.
      var copies = WRAP_OFFSETS.map(function (off) {
        var mk = L.marker([m.lat, m.lon + off], {
          icon: icon,
          title: isEn() ? markerEnName(m) : (m.name + ' (' + m.en + ')'),
          riseOnHover: true,
          zIndexOffset: 500
        });
        mk.bindTooltip(markerDisplayName(m), {
          permanent: true,
          direction: dir,
          offset: dir === 'left' ? [-8, 0] : dir === 'bottom' ? [0, 10] : [0, -10],
          className: 'site-tip'
        });
        mk.on('click', function (e) {
          L.DomEvent.stopPropagation(e);
          goToMarker(m);
        });
        mk.addTo(markerLayer);
        return mk;
      });
      markerObjs[m.id] = copies[WRAP_OFFSETS.indexOf(0)];
      state.markerCopies[m.id] = copies;
    });
    notifyGlobe();
  }

  function setActiveMarker(id) {
    state.selectedMarkerId = id || null;
    Object.keys(state.markerCopies).forEach(function (k) {
      state.markerCopies[k].forEach(function (mk) {
        var el = mk.getElement();
        if (el) el.classList.toggle('active', k === id);
      });
      var el0 = markerObjs[k] && markerObjs[k].getElement();
      if (el0) el0.classList.toggle('active', k === id);
    });
    notifyGlobe();
  }

  /* ---------------- 시대별 주요 도시 ---------------- */
  function cityKey(city, year) { return year + '|' + (city.id || city.en); }

  function setActiveCity(key) {
    state.selectedCityKey = key || null;
    state.cityItems.forEach(function (it) {
      (it.copies || [it.mk]).forEach(function (mk) {
        var el = mk.getElement();
        if (el) el.classList.toggle('active', cityKey(it.city, it.year) === key);
      });
    });
    notifyGlobe();
  }

  function cityDisplayName(c) { return isEn() ? (c.en || c.ko) : c.ko; }

  function renderCities(era) {
    cityLayer.clearLayers();
    state.cityItems = [];
    if (!era || !state.showCities) { notifyGlobe(); return; }
    var cityYear = era.cities_year != null ? era.cities_year : era.year;
    var list = (state.cities && state.cities.by_year && state.cities.by_year[String(cityYear)]) || [];
    // 같은 위치에 표시 중인 수도 핀이 있으면 도시 핀은 생략합니다(수도 핀 우선 병합).
    var capPts = (state.capitalActive || []).map(function (it) { return [it.cap.lat, it.cap.lon]; });
    function nearCapital(c) {
      for (var i = 0; i < capPts.length; i++) {
        if (Math.abs(capPts[i][0] - c.lat) < 0.45 && Math.abs(capPts[i][1] - c.lon) < 0.45) return true;
      }
      return false;
    }
    list.forEach(function (c) {
      if (nearCapital(c)) return;
      var icon = L.divIcon({
        className: 'city-marker',
        html: '<span class="cdot"></span>',
        iconSize: [12, 12],
        iconAnchor: [6, 6]
      });
      // 동서 무한 순환: 도시 마커도 날짜변경선 좌우 사본을 함께 그립니다.
      var copies = WRAP_OFFSETS.map(function (off) {
        var mk = L.marker([c.lat, c.lon + off], {
          icon: icon,
          title: isEn()
            ? c.en + (c.country_en ? ' · ' + c.country_en : '') + (c.pop ? ' · ' + tr('약 ', '~') + Number(c.pop).toLocaleString('en-US') : '')
            : (c.ko + ' (' + c.en + ')' + (c.pop_text ? ' · ' + c.pop_text : '')),
          riseOnHover: true,
          zIndexOffset: 800,
          keyboard: true
        });
        mk.bindTooltip(cityDisplayName(c), {
          permanent: true,
          direction: 'right',
          offset: [7, 0],
          className: 'city-tip'
        });
        mk.on('click', function (e) {
          L.DomEvent.stopPropagation(e);
          selectCity(c, era);
        });
        mk.addTo(cityLayer);
        return mk;
      });
      state.cityItems.push({ mk: copies[WRAP_OFFSETS.indexOf(0)], copies: copies, city: c, year: era.year });
    });
    setTimeout(updateCityLabelCollision, 30);
    notifyGlobe();
  }

  // 겹치는 라벨은 중요도(수도 > 인구 큰 도시 > 유적) 순으로 배치하고 낮은 쪽을 접습니다 (현재 줌 기준).
  function updateCityLabelCollision() {
    if (!state.cityItems.length && !state.archaeoItems.length && !(state.capitalItems || []).length) return;
    var placed = [];
    // 1) 수도 핀 라벨이 최우선
    (state.capitalItems || []).forEach(function (it) {
      var tip = it.mk.getTooltip && it.mk.getTooltip();
      var el = tip && tip.getElement && tip.getElement();
      if (!el) return;
      var p = map.latLngToContainerPoint([it.cap.lat, it.cap.lon]);
      var w = (String(capitalName(it.cap, it.idx)).length * (isEn() ? 7 : 10.5)) + 14;
      var rect = { x: p.x - w / 2, y: p.y - 30, w: w, h: 17 };
      var hit = placed.some(function (r) {
        return !(rect.x + rect.w < r.x || r.x + r.w < rect.x || rect.y + rect.h < r.y || r.y + r.h < rect.y);
      });
      el.classList.toggle('capital-tip-collapsed', hit);
      if (!hit) placed.push(rect);
    });
    var ordered = state.cityItems.slice().sort(function (a, b) {
      return (b.city.pop || 0) - (a.city.pop || 0);
    });
    ordered.forEach(function (it) {
      var tip = it.mk.getTooltip && it.mk.getTooltip();
      var el = tip && tip.getElement && tip.getElement();
      if (!el) return;
      var p = map.latLngToContainerPoint([it.city.lat, it.city.lon]);
      var w = (String(cityDisplayName(it.city)).length * (isEn() ? 7 : 10.5)) + 14;
      var rect = { x: p.x + 8, y: p.y - 8, w: w, h: 16 };
      var hit = placed.some(function (r) {
        return !(rect.x + rect.w < r.x || r.x + r.w < rect.x || rect.y + rect.h < r.y || r.y + r.h < rect.y);
      });
      el.classList.toggle('city-tip-collapsed', hit);
      if (!hit) placed.push(rect);
    });
    state.archaeoItems.forEach(function (it) {
      var tip = it.mk.getTooltip && it.mk.getTooltip();
      var el = tip && tip.getElement && tip.getElement();
      if (!el) return;
      var p = map.latLngToContainerPoint([it.site.lat, it.site.lon]);
      var w = (String(archaeoDisplayName(it.site)).length * (isEn() ? 7 : 10.5)) + 14;
      var rect = { x: p.x - w / 2, y: p.y - 30, w: w, h: 17 };
      var hit = placed.some(function (r) {
        return !(rect.x + rect.w < r.x || r.x + r.w < rect.x || rect.y + rect.h < r.y || r.y + r.h < rect.y);
      });
      el.classList.toggle('archaeo-tip-collapsed', hit);
      if (!hit) placed.push(rect);
    });
  }

  /* ---------------- 선사·초기 신석기 유적지 ---------------- */
  function archaeoSiteEnFor(id) {
    var b = state.en && state.en.archaeoSites && state.en.archaeoSites.by_id;
    return (id && b && b[id]) || null;
  }
  function archaeoDisplayName(s) {
    if (!isEn()) return s.name;
    var e = archaeoSiteEnFor(s.id);
    return (e && e.name) || s.en || s.name;
  }
  // 현재 연도가 from~to 범위 안(양 끝 포함)인 유적 목록
  function activeArchaeoSites(year) {
    if (year == null) return [];
    var out = [];
    (state.archaeoSites || []).forEach(function (s) {
      if (s.from != null && year < s.from) return;
      if (s.to != null && year > s.to) return;
      out.push(s);
    });
    return out;
  }
  function setActiveSite(id) {
    state.selectedSiteId = id || null;
    (state.archaeoItems || []).forEach(function (it) {
      (it.copies || [it.mk]).forEach(function (mk) {
        var el = mk.getElement();
        if (el) el.classList.toggle('active', it.site.id === id);
      });
    });
    notifyGlobe();
  }
  function ensureArchaeoSitesVisible() {
    if (!state.showCities) {
      state.showCities = true;
      if (els.toggleCities) els.toggleCities.checked = true;
      cityLayer.addTo(map);
      var era = state.viewEra || state.eras[state.eraIndex];
      renderCities(era);
      renderArchaeoSites(era);
    }
  }

  function renderArchaeoSites(era) {
    archaeoLayer.clearLayers();
    state.archaeoItems = [];
    state.archaeoCopies = {};
    if (!state.showCities) { notifyGlobe(); return; }
    var list = activeArchaeoSites(state.currentYear);
    if (!list.length) { notifyGlobe(); return; }
    // 같은 위치에 표시 중인 주요 도시 마커가 있으면 중복 표시하지 않습니다 (예: 기원전 5000년의 예리코).
    var cityPts = (state.cityItems || []).map(function (it) { return [it.city.lat, it.city.lon]; });
    function nearCity(s) {
      for (var i = 0; i < cityPts.length; i++) {
        if (Math.abs(cityPts[i][0] - s.lat) < 0.06 && Math.abs(cityPts[i][1] - s.lon) < 0.06) return true;
      }
      return false;
    }
    list.forEach(function (s) {
      if (nearCity(s)) return;
      var icon = L.divIcon({
        className: 'archaeo-marker',
        html: '<span class="adiamond"></span>',
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      // 동서 무한 순환: 유적 마커도 날짜변경선 좌우 사본을 함께 그립니다.
      var copies = WRAP_OFFSETS.map(function (off) {
        var mk = L.marker([s.lat, s.lon + off], {
          icon: icon,
          title: isEn() ? archaeoDisplayName(s) : (s.name + ' (' + s.en + ')'),
          riseOnHover: true,
          zIndexOffset: 700,
          keyboard: true
        });
        mk.bindTooltip(archaeoDisplayName(s), {
          permanent: true,
          direction: 'top',
          offset: [0, -11],
          className: 'archaeo-tip'
        });
        mk.on('click', function (e) {
          L.DomEvent.stopPropagation(e);
          selectArchaeoSite(s);
        });
        mk.addTo(archaeoLayer);
        return mk;
      });
      state.archaeoItems.push({ mk: copies[WRAP_OFFSETS.indexOf(0)], copies: copies, site: s });
      state.archaeoCopies[s.id] = copies;
    });
    if (state.selectedSiteId) setActiveSite(state.selectedSiteId);
    setTimeout(updateCityLabelCollision, 30);
    notifyGlobe();
  }

  function selectArchaeoSite(s) {
    if (!s) return;
    clearSelection();
    setActiveMarker(null);
    setActiveCity(null);
    setActiveCapital(null);
    ensureArchaeoSitesVisible();
    setActiveSite(s.id);
    showArchaeoSitePanel(s);
  }

  function showArchaeoSitePanel(s) {
    if (!s) return;
    var enMode = isEn();
    var sEn = enMode ? archaeoSiteEnFor(s.id) : null;
    var d = sEn || s;
    var mainName = enMode ? ((sEn && sEn.name) || s.en || s.name) : s.name;
    var subName = enMode ? s.name : (s.en || '');
    var typeTxt = enMode ? ((sEn && sEn.type) || s.type) : s.type;
    var periodTxt = enMode ? ((sEn && sEn.period) || s.period) : s.period;
    var locTxt = enMode ? ((sEn && sEn.location) || s.location) : s.location;
    var srcLabels = (sEn && sEn.source_labels) || [];
    var aliases = (s.aliases || []).filter(function (a) {
      var al = String(a).toLowerCase();
      return al !== String(s.name).toLowerCase() && al !== String(s.en || '').toLowerCase();
    });
    var unescoHtml = '';
    if (s.unesco) {
      unescoHtml = '<dt>' + tr('유네스코 세계유산', 'UNESCO World Heritage') + '</dt><dd><a href="https://whc.unesco.org/en/list/' + s.unesco + '/" target="_blank" rel="noopener">No. ' + s.unesco + ' ↗</a></dd>';
    }
    var displayFrom = s.from != null ? Math.max(MIN_YEAR, Math.min(MAX_YEAR, s.from)) : MIN_YEAR;
    var displayTo = s.to != null ? Math.min(MAX_YEAR, Math.max(MIN_YEAR, s.to)) : MAX_YEAR;
    var rangeTxt = fmtYear(displayFrom) + ' ~ ' + fmtYear(displayTo);
    var html = '' +
      '<div class="panel-kicker">' + tr('선사·초기 신석기 유적', 'Prehistoric &amp; Early Neolithic Site') + '</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch archaeo-swatch"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(mainName) + '</h2>' +
          (subName && subName !== mainName ? '<div class="panel-en">' + escapeHtml(subName) + '</div>' : '') +
        '</div>' +
      '</div>' +
      (aliases.length ? '<div class="panel-aliases archaeo-aliases"><span class="archaeo-alias-label">' + tr('다른 이름', 'Also known as') + '</span>' + aliases.map(function (a) {
        return '<span class="alias-chip">' + escapeHtml(a) + '</span>';
      }).join('') + '</div>' : '') +
      '<span class="panel-era archaeo-era">' + escapeHtml(typeTxt) + '</span>' +
      '<dl class="panel-meta">' +
        '<dt>' + tr('활동 시기', 'Period of activity') + '</dt><dd>' + escapeHtml(periodTxt) + '</dd>' +
        '<dt>' + tr('위치', 'Location') + '</dt><dd>' + escapeHtml(locTxt) + '</dd>' +
        '<dt>' + tr('좌표', 'Coordinates') + '</dt><dd>' + escapeHtml(fmtLatLon(s.lat, s.lon)) + '</dd>' +
        unescoHtml +
      '</dl>' +
      '<p class="panel-desc">' + escapeHtml(d.summary) + '</p>' +
      '<div class="panel-sec-title">' + tr('🏛 정치·사회', '🏛 Politics &amp; Society') + '</div>' +
      '<p class="panel-desc archaeo-feature">' + escapeHtml(d.society) + '</p>' +
      '<div class="panel-sec-title">' + tr('📚 문화', '📚 Culture') + '</div>' +
      '<p class="panel-desc archaeo-feature">' + escapeHtml(d.culture) + '</p>' +
      '<div class="panel-sec-title">' + tr('🔎 대표 발견', '🔎 Key discoveries') + '</div>' +
      '<p class="panel-desc archaeo-feature">' + escapeHtml(d.discoveries) + '</p>' +
      '<div class="panel-sec-title">' + tr('검증 출처', 'Verified sources') + '</div>' +
      '<ul class="panel-sources">' +
        s.sources.map(function (src, i) {
          var lab = (enMode && srcLabels[i]) || src.label;
          return '<li><a href="' + escapeHtml(src.url) + '" target="_blank" rel="noopener">' + escapeHtml(lab) + '</a></li>';
        }).join('') +
      '</ul>' +
      '<p class="panel-note">' + tr('※ 활동 연대는 발굴·방사성탄소 연대 등 연구 성과에 따른 추정치이며 학계 견해에 따라 차이가 있을 수 있습니다. 지도에는 100년 단위 시간축에 맞춘 표시 구간(' + escapeHtml(rangeTxt) + ') 안에서 나타납니다.', '※ Dates are estimates from excavation and radiocarbon research and may vary between scholars. On the map the site appears within its display span (' + escapeHtml(rangeTxt) + ') aligned to the 100-year timeline.') + '</p>';
    openPanel(html, 'site', mainName);
    updateHash('');
    notifyGlobe();
  }

  /* ---------------- 177개 정치체 수도 핀 ---------------- */
  function capitalEnList() {
    return (state.en && state.en.polityCapitals) || null;
  }
  function capitalName(cap, idx) {
    if (isEn()) {
      var en = capitalEnList();
      var e = en && en[idx];
      return (e && e.capital_en) || cap.capital_en || cap.capital_ko;
    }
    return cap.capital_ko;
  }
  function capitalPolityName(cap, idx) {
    if (isEn()) {
      var en = capitalEnList();
      var e = en && en[idx];
      return (e && e.polity_en) || cap.polity_en || cap.polity_ko;
    }
    return cap.polity_ko;
  }
  function capitalNote(cap, idx) {
    if (isEn()) {
      var en = capitalEnList();
      var e = en && en[idx];
      return (e && e.note_en) || cap.note_en || '';
    }
    return cap.note_ko || '';
  }
  function activeCapitals(year) {
    var out = [];
    if (year == null) return out;
    (state.polityCapitals || []).forEach(function (c, i) {
      if (c.from != null && year < c.from) return;
      if (c.to != null && year > c.to) return;
      out.push({ cap: c, idx: i });
    });
    return out;
  }
  function setActiveCapital(idx) {
    state.selectedCapitalId = (idx == null) ? null : idx;
    var primary = (idx == null) ? null : ((state.capitalGroupOf || {})[idx] != null ? state.capitalGroupOf[idx] : idx);
    (state.capitalItems || []).forEach(function (it) {
      var on = primary != null && it.idx === primary;
      (it.copies || [it.mk]).forEach(function (mk) {
        var el = mk.getElement();
        if (el) el.classList.toggle('active', on);
      });
    });
    notifyGlobe();
  }
  function renderCapitals(era) {
    capitalLayer.clearLayers();
    state.capitalItems = [];
    state.capitalCopies = {};
    state.capitalGroupOf = {};
    state.capitalActive = activeCapitals(state.currentYear);
    if (!state.showCities || !state.capitalActive.length) { notifyGlobe(); return; }
    // 같은 자리(약 0.12° 이내)에 여러 정치체의 수도가 겹치면 별 핀 하나로 묶고, 카드에서 전환합니다.
    var groups = [], keyMap = {};
    state.capitalActive.forEach(function (it) {
      var k = Math.round(it.cap.lat * 8) + '_' + Math.round(it.cap.lon * 8);
      var g = keyMap[k];
      if (!g) { g = keyMap[k] = { primary: it, members: [] }; groups.push(g); }
      g.members.push(it.idx);
    });
    groups.forEach(function (g) {
      g.members.forEach(function (mi) { state.capitalGroupOf[mi] = g.primary.idx; });
      var it = g.primary;
      var c = it.cap;
      var nm = capitalName(c, it.idx);
      var icon = L.divIcon({
        className: 'capital-marker',
        html: '<span class="capstar">★</span>',
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      });
      var copies = WRAP_OFFSETS.map(function (off) {
        var mk = L.marker([c.lat, c.lon + off], {
          icon: icon,
          title: capitalPolityName(c, it.idx) + ' · ' + nm,
          riseOnHover: true,
          zIndexOffset: 900,
          keyboard: true
        });
        mk.bindTooltip(nm, {
          permanent: true,
          direction: 'top',
          offset: [0, -11],
          className: 'capital-tip'
        });
        mk.on('click', function (e) {
          L.DomEvent.stopPropagation(e);
          selectCapital(it.idx);
        });
        mk.addTo(capitalLayer);
        return mk;
      });
      state.capitalItems.push({ mk: copies[WRAP_OFFSETS.indexOf(0)], copies: copies, cap: c, idx: it.idx, members: g.members });
      state.capitalCopies[it.idx] = copies;
    });
    if (state.selectedCapitalId != null) setActiveCapital(state.selectedCapitalId);
    setTimeout(updateCityLabelCollision, 30);
    notifyGlobe();
  }
  function ensureCapitalsVisible() {
    if (!state.showCities) {
      state.showCities = true;
      if (els.toggleCities) els.toggleCities.checked = true;
      cityLayer.addTo(map);
      var era = state.viewEra || state.eras[state.eraIndex];
      renderCapitals(era);
      renderCities(era);
      renderArchaeoSites(era);
    }
  }
  function selectCapital(idx) {
    var c = (state.polityCapitals || [])[idx];
    if (!c) return;
    clearSelection();
    setActiveMarker(null);
    setActiveCity(null);
    setActiveSite(null);
    ensureCapitalsVisible();
    setActiveCapital(idx);
    showCapitalPanel(c, idx);
  }
  function cityIdForCapital(cap, idx) {
    if (cap.city_id) return cap.city_id;
    if (isEn()) {
      var en = capitalEnList();
      return (en && en[idx] && en[idx].city_id) || null;
    }
    return null;
  }
  function showCapitalPanel(cap, idx) {
    if (!cap) return;
    var enMode = isEn();
    var en = enMode ? capitalEnList() : null;
    var ce = (en && en[idx]) || null;
    var d = ce || cap;
    var mainName = enMode ? ((ce && ce.capital_en) || cap.capital_en || cap.capital_ko) : cap.capital_ko;
    var subName = enMode ? (ce ? ce.capital_ko : cap.capital_ko) : (cap.capital_en || '');
    var polName = enMode ? ((ce && ce.polity_en) || cap.polity_en || cap.polity_ko) : cap.polity_ko;
    var polSub = enMode ? cap.polity_ko : (cap.polity_en || '');
    var prof = (state.polityProfiles || {})[cap.id] || null;
    var profEn = prof ? polityEnProfileFor(prof) : null;
    var era = state.viewEra || state.eras[state.eraIndex];
    var spanTxt = enMode ? ((profEn && profEn.span) || (prof && prof.span) || '') : ((prof && prof.span) || '');
    var noteTxt = capitalNote(cap, idx);
    var periodTxt = fmtYear(cap.from) + ' ~ ' + (cap.to >= MAX_YEAR ? tr('현재', 'present') : fmtYear(cap.to));
    var cityId = cityIdForCapital(cap, idx);
    var cityProf = cityId ? state.cityProfiles[cityId] : null;
    var cityProfEn = (enMode && cityId) ? profileEnFor(cityId) : null;
    var samePlace = [];
    var prim = (state.capitalGroupOf || {})[idx];
    if (prim != null) {
      (state.capitalActive || []).forEach(function (it) {
        if (it.idx !== idx && (state.capitalGroupOf || {})[it.idx] === prim) samePlace.push(it.idx);
      });
    }
    var sameHtml = '';
    if (samePlace.length) {
      var chips = samePlace.map(function (oi) {
        var oc = (state.polityCapitals || [])[oi];
        return '<button type="button" class="alias-chip capital-alt-btn" data-cap-idx="' + oi + '">' + escapeHtml(capitalPolityName(oc, oi)) + ' · ' + escapeHtml(capitalName(oc, oi)) + ' ★</button>';
      }).join(' ');
      sameHtml = '<div class="panel-sec-title">' + tr('같은 자리의 다른 수도 핀', 'Other capital pins at this spot') + '</div><div class="panel-aliases capital-same">' + chips + '</div>';
    }
    var html = '' +
      '<div class="panel-kicker">' + tr('정치체 수도', 'Polity Capital') + ' · ' + escapeHtml(era.label) + '</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch capital-swatch">★</span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(mainName) + '</h2>' +
          (subName && subName !== mainName ? '<div class="panel-en">' + escapeHtml(subName) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<span class="panel-era capital-era">' + escapeHtml(polName) + (polSub && polSub !== polName ? ' · ' + escapeHtml(polSub) : '') + '</span>' +
      '<dl class="panel-meta capital-meta">' +
        '<dt>' + tr('수도', 'Capital') + '</dt><dd>' + escapeHtml(mainName) + (subName && subName !== mainName ? ' <span class="capital-alt">' + escapeHtml(subName) + '</span>' : '') + '</dd>' +
        '<dt>' + tr('소속 정치체', 'Polity') + '</dt><dd>' + escapeHtml(polName) + (polSub && polSub !== polName ? ' (' + escapeHtml(polSub) + ')' : '') + '</dd>' +
        '<dt>' + tr('정치체 존속 기간', 'Polity span') + '</dt><dd>' + escapeHtml(spanTxt || '—') + '</dd>' +
        '<dt>' + tr('이 수도 시기', 'This capital') + '</dt><dd>' + escapeHtml(periodTxt) + '</dd>' +
        '<dt>' + tr('위경도', 'Coordinates') + '</dt><dd>' + escapeHtml(fmtLatLon(cap.lat, cap.lon)) + '</dd>' +
        '<dt>' + tr('시대', 'Era') + '</dt><dd>' + escapeHtml(era.label) + (era.title ? ' · ' + escapeHtml(era.title) : '') + '</dd>' +
      '</dl>' +
      (noteTxt ? '<p class="panel-note capital-note">※ ' + escapeHtml(noteTxt) + '</p>' : '') +
      sameHtml +
      (prof ? buildPolityProfileHtml(prof, profEn, {
          typeLabel: tr('정치체', 'Polity'),
          snapshotPeriod: tr('수도 핀 기준 연도: ', 'Capital pin year: ') + era.label,
          showBoundary: false,
          center: fmtLatLon(cap.lat, cap.lon),
          dataSource: tr('Cliopatria 경계(CC BY 4.0) + 학술 수도 자료', 'Cliopatria borders (CC BY 4.0) + scholarly capital data'),
          eraShortLabel: era.label
        }) : '') +
      (cityProf ? '<div class="panel-sec-title">' + tr('🏙 도시명 이력', '🏙 City Name History') + '</div>' +
        '<p class="panel-note"><button type="button" class="link-btn" id="capital-city-link">' +
          escapeHtml(enMode ? ((cityProfEn && cityProfEn.ko) || cityProf.ko || cityId) : (cityProf.ko || cityId)) + ' ' + tr('도시명 이력 보기', 'city name history') + ' →</button></p>' : '') +
      '<p class="panel-note">' + tr('※ 고대·중세 수도의 좌표는 유적·도시의 대표 위치를 바탕으로 한 근사 좌표입니다. 수도가 옮겨진 경우는 시기별 핀으로 나눠 표시합니다.', '※ Coordinates of ancient and medieval capitals are approximate representative locations of the site or city. Where a capital moved, each phase has its own pin.') + '</p>';
    openPanel(html, 'capital', mainName);
    updateHash('');
    notifyGlobe();
    var linkBtn = document.getElementById('capital-city-link');
    if (linkBtn && cityProf) {
      linkBtn.addEventListener('click', function () {
        showExtraCityPanel(cityProf);
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('.capital-alt-btn'), function (btn) {
      btn.addEventListener('click', function () {
        var oi = Number(btn.getAttribute('data-cap-idx'));
        if (!isNaN(oi)) selectCapital(oi);
      });
    });
  }

  /* ---------------- 도시 이름 이력 프로필 ---------------- */
  function cityProfileFor(c) {
    if (!c) return null;
    var id = c.id;
    return (id && state.cityProfiles[id]) || null;
  }

  function profileEnFor(id) {
    var c = state.en && state.en.cityProfiles && state.en.cityProfiles.cities;
    return (id && c && c[id]) || null;
  }

  function cityEnFor(id) {
    var b = state.en && state.en.cities && state.en.cities.by_id;
    return (id && b && b[id]) || null;
  }

  function shortCityName(name) {
    var s = String(name == null ? '' : name).split(' (')[0].trim();
    return s.replace(/\s*·\s*/g, '·');
  }

  function fmtRange(from, to) {
    if (from == null && to == null) return '';
    if (to == null) return fmtYear(from) + tr(' ~ 현재', ' ~ present');
    if (from == null) return '~ ' + fmtYear(to);
    return fmtYear(from) + ' ~ ' + fmtYear(to);
  }

  function historyMatchesYear(h, year) {
    if (!h) return false;
    if (h.from != null && year < h.from) return false;
    if (h.to != null && year > h.to) return false;
    return true;
  }

  // 현재 보고 있는 시대에 해당하는 시대별 도시명 항목
  function currentHistoryEntry(profile, year) {
    if (!profile || !profile.name_history) return null;
    for (var i = 0; i < profile.name_history.length; i++) {
      var h = profile.name_history[i];
      if (historyMatchesYear(h, year)) return { idx: i, item: h, text: shortCityName(h.name) };
    }
    return null;
  }

  // EN 모드에서 도시명 이력 항목 (같은 인덱스의 영문 번역)
  function historyEntryEn(profEn, idx) {
    return (profEn && profEn.name_history && profEn.name_history[idx]) || null;
  }

  function historyDisplayName(profile, profEn, idx, koText) {
    if (!isEn()) return koText;
    var h = historyEntryEn(profEn, idx);
    return h && h.name ? shortCityName(h.name) : koText;
  }

  function historyNameTokens(name) {
    var out = [];
    var s = String(name == null ? '' : name).trim();
    if (!s) return out;
    out.push(s);
    var m = /^(.*?)\s*\((.*?)\)(.*)$/.exec(s);
    if (m) {
      [m[1], m[2], m[3].replace(/^[\s·]+|[\s·]+$/g, '')].forEach(function (p) {
        if (p && p.trim()) out.push(p.trim());
      });
      m[2].split(/[·\/;,]/).forEach(function (p) { if (p.trim()) out.push(p.trim()); });
    }
    s.replace(/\([^)]*\)/g, '').split(/[·\/;,]/).forEach(function (p) { if (p.trim()) out.push(p.trim()); });
    var seen = {}, res = [];
    out.forEach(function (t) {
      var k = t.toLowerCase();
      if (k && !seen[k]) { seen[k] = true; res.push(t); }
    });
    return res;
  }

  function cityHistoryTimelineHtml(profile, year, profEn) {
    if (!profile || !profile.name_history || !profile.name_history.length) return '';
    var cur = currentHistoryEntry(profile, year);
    var items = profile.name_history.map(function (h, i) {
      var isCur = !!(cur && cur.idx === i);
      var range = fmtRange(h.from, h.to);
      var hEn = isEn() ? historyEntryEn(profEn, i) : null;
      var period = hEn ? hEn.period : (h.period || '');
      var name = hEn ? hEn.name : (h.name || '');
      var note = hEn ? hEn.note : h.note;
      return '<li class="nt-item' + (isCur ? ' is-current' : '') + '" data-cur="' + (isCur ? '1' : '0') + '">' +
        '<div class="nt-rail"><span class="nt-dot"></span></div>' +
        '<div class="nt-body">' +
          '<div class="nt-head"><span class="nt-period">' + escapeHtml(period) + '</span>' +
            (isCur ? '<em class="nt-now">' + tr('지금 보는 시대', 'Current era') + '</em>' : '') + '</div>' +
          '<div class="nt-name">' + escapeHtml(name) + '</div>' +
          (range ? '<div class="nt-years">' + escapeHtml(range) + '</div>' : '') +
          (note ? '<div class="nt-note">' + escapeHtml(note) + '</div>' : '') +
        '</div>' +
      '</li>';
    }).join('');
    var summary = (isEn() && profEn && profEn.summary) ? profEn.summary : (profile.summary || '');
    return '' +
      '<div class="panel-sec-title">' + tr('🏛 시대별 도시명 이력', '🏛 City Name History') + '</div>' +
      '<div class="city-history-summary">' + escapeHtml(summary) + '</div>' +
      '<ol class="name-timeline">' + items + '</ol>';
  }

  function cityAliasesHtml(profile) {
    if (!profile || !profile.aliases || !profile.aliases.length) return '';
    var chips = profile.aliases.map(function (a) {
      return '<span class="alias-chip">' + escapeHtml(a) + '</span>';
    }).join('');
    return '<div class="panel-sec-title">' + tr('검색 별칭', 'Search aliases') + '</div><div class="panel-aliases">' + chips + '</div>';
  }

  function citySourcesHtml(c, profile, profEn, cityEn) {
    var html = '';
    var base = (c && c.sources) || [];
    if (base.length) {
      var baseLabels = (cityEn && cityEn.source_labels) || [];
      html += '<div class="panel-sec-title">' + tr('검증 출처 (인구 데이터)', 'Verified sources (population data)') + '</div>' +
        '<ul class="panel-sources">' + base.map(function (s, i) {
          var lab = (isEn() && baseLabels[i]) || s.label;
          return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(lab) + '</a></li>';
        }).join('') + '</ul>';
    }
    var extra = (profile && profile.sources) || [];
    if (extra.length) {
      var extraLabels = (profEn && profEn.source_labels) || [];
      html += '<div class="panel-sec-title">' + tr('도시명 이력 출처', 'City name history sources') + '</div>' +
        '<ul class="panel-sources history-sources">' + extra.map(function (s, i) {
          var lab = (isEn() && extraLabels[i]) || s.label;
          return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(lab) + '</a></li>';
        }).join('') + '</ul>';
    }
    return html;
  }

  function openCityPopup(c, era) {
    if (isMobileLayout()) return;   // 모바일에서는 「시기 설명」 드로어가 상세 카드를 바로 펼침
    var mk = null;
    for (var i = 0; i < state.cityItems.length; i++) {
      var it = state.cityItems[i];
      if (it.city.id === c.id || (it.city.ko === c.ko && it.city.en === c.en)) { mk = it.mk; break; }
    }
    if (!mk || !mk.bindPopup) return;
    var prof = cityProfileFor(c);
    var profEn = isEn() ? profileEnFor(c.id) : null;
    var cur = prof ? currentHistoryEntry(prof, era.year) : null;
    var curName = cur ? historyDisplayName(prof, profEn, cur.idx, cur.text) : '';
    var hereName = cityDisplayName(c);
    var summary = (isEn() && profEn && profEn.summary) ? profEn.summary : (prof ? prof.summary : '');
    var html = '<div class="city-pop">' +
      '<div class="cp-kicker">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</div>' +
      '<div class="cp-title">' + escapeHtml(hereName) + '<span class="cp-en">' + escapeHtml(isEn() ? c.ko : c.en) + '</span></div>' +
      (cur && curName && curName !== hereName ? '<div class="cp-then">' + tr('당시 이름 ', 'Name then ') + '<strong>' + escapeHtml(curName) + '</strong></div>' : '') +
      (prof ? '<div class="cp-hist"><span class="cp-hist-label">' + tr('🏛 시대별 이름', '🏛 Name history') + '</span>' + escapeHtml(summary) + '</div>' : '') +
      '<div class="cp-hint">' + tr('전체 이력과 출처는 오른쪽 상세 카드에서 볼 수 있습니다.', 'Full history and sources are in the detail panel on the right.') + '</div>' +
      '<button type="button" class="cp-more" data-city-id="' + escapeHtml(c.id || '') + '">' + tr('상세 이력 보기 →', 'View full history →') + '</button>' +
      '</div>';
    mk.unbindPopup();
    mk.bindPopup(html, { className: 'city-detail-pop', maxWidth: 280, minWidth: 220, offset: [0, -2], autoPan: false, closeButton: true });
    mk.openPopup();
  }

  function selectCity(c, era, opts) {
    opts = opts || {};
    clearSelection();
    setActiveMarker(null);
    setActiveSite(null);
    setActiveCapital(null);
    ensureCitiesVisible();
    setActiveCity(cityKey(c, era.year));
    showCityPanel(c, era);
    if (opts.popup !== false && state.viewMode !== '3d') openCityPopup(c, era);
  }

  function showCityPanel(c, era) {
    var enMode = isEn();
    var cEn = enMode ? cityEnFor(c.id) : null;
    var prof = cityProfileFor(c);
    var profEn = enMode ? profileEnFor(c.id) : null;
    var cur = prof ? currentHistoryEntry(prof, era.year) : null;
    var hereName = cityDisplayName(c);
    var curName = cur ? historyDisplayName(prof, profEn, cur.idx, cur.text) : '';
    var polityText;
    var popDisp;
    var descText;
    if (enMode) {
      if (c.polity && c.polity.en) {
        polityText = c.polity.en + (c.country_en ? ' · modern ' + c.country_en : '');
      } else {
        polityText = 'No polity within borders' + (c.country_en ? ' · modern ' + c.country_en : '');
      }
      popDisp = (cEn && cEn.pop_text) || 'No record (early settlement)';
      descText = (cEn && cEn.desc) || '';
    } else {
      if (c.polity && c.polity.ko) {
        polityText = c.polity.ko + (c.polity.en && c.polity.en !== c.polity.ko ? ' (' + c.polity.en + ')' : '') + ' · 현대 ' + c.country_ko;
      } else {
        polityText = '경계 내 정치체 없음 · 현대 ' + c.country_ko;
      }
      popDisp = c.pop_text || '기록 없음 (초기 취락)';
      descText = c.desc || '';
    }
    var thenHtml = '';
    if (prof) {
      if (cur && curName && curName !== hereName) {
        thenHtml = '<div class="panel-then">' + tr('이 시대의 이름 ', 'Name in this era ') + '<strong>' + escapeHtml(curName) + '</strong>' +
          '<span class="panel-then-sub">' + tr('현재 표기: ', 'Modern name: ') + escapeHtml(hereName) + '</span></div>';
      } else {
        thenHtml = '<div class="panel-then">' + tr('이 시대의 이름 ', 'Name in this era ') + '<strong>' + escapeHtml(hereName) + '</strong>' +
          '<span class="panel-then-sub">' + tr('시대별 변천은 아래 이력 참고', 'See the history below for changes over time') + '</span></div>';
      }
    }
    var html = '' +
      '<div class="panel-kicker">' + tr('시대별 주요 도시 · ', 'Major City · ') + escapeHtml(era.label) + ' ' + escapeHtml(era.title) + '</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch city-swatch"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(hereName) + '</h2>' +
          '<div class="panel-en">' + escapeHtml(enMode ? c.ko : c.en) + '</div>' +
        '</div>' +
      '</div>' +
      thenHtml +
      '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' +
      '<dl class="panel-meta">' +
        '<dt>' + tr('소속 정체/지역', 'Polity / region') + '</dt><dd>' + escapeHtml(polityText) + '</dd>' +
        '<dt>' + tr('시대', 'Era') + '</dt><dd>' + escapeHtml(era.label) + ' (' + escapeHtml(era.title) + ')</dd>' +
        '<dt>' + tr('인구 추정', 'Population (est.)') + '</dt><dd>' + escapeHtml(popDisp) + '</dd>' +
        '<dt>' + tr('위경도', 'Coordinates') + '</dt><dd>' + escapeHtml(fmtLatLon(c.lat, c.lon)) + '</dd>' +
      '</dl>' +
      '<p class="panel-desc">' + escapeHtml(descText) + '</p>' +
      cityHistoryTimelineHtml(prof, era.year, profEn) +
      cityAliasesHtml(prof) +
      citySourcesHtml(c, prof, profEn, cEn) +
      '<p class="panel-note">' + tr('※ 인구는 사료·연구에 따른 추정치이며 집계 기준이 시대와 자료마다 다릅니다. 도시 위치는 각 데이터셋이 제시한 좌표를 따랐습니다. 시대별 이름 이력은 주요 왕조·시대 구분을 요약한 것으로, 연대와 명칭은 사료에 따라 차이가 있을 수 있습니다.', '※ Population figures are estimates from historical sources and studies, and the counting basis differs by era and dataset. City locations follow the coordinates given by each dataset. The name history summarizes major dynasties and periods; dates and names may vary between sources.') + '</p>' +
      (era.source === 'approx-bc5000' ? '<p class="panel-note">' + tr('※ 이 시대는 별도 경계·도시 자료가 없어 근접 기준 시점(기원전 5,000년)의 슬라이스·도시 정보를 참고용으로 표시합니다.', '※ This period has no dedicated border/city dataset, so slice and city data from the nearest reference point (5000 BCE) are shown for reference.') + '</p>' : '');
    openPanel(html, 'city', hereName);
    updateHash('');
  }

  // 시대별 상위 5개 도시 자료에 없는 참고 도시(서울·평양·개성·경주 등) 상세 카드
  function showExtraCityPanel(profile, opts) {
    opts = opts || {};
    var enMode = isEn();
    var profEn = enMode ? profileEnFor(profile.id) : null;
    var era = state.viewEra || state.eras[state.eraIndex];
    var year = era ? era.year : null;
    var cur = year != null ? currentHistoryEntry(profile, year) : null;
    var curName = cur ? historyDisplayName(profile, profEn, cur.idx, cur.text) : '';
    var thenHtml = '<div class="panel-then">' + (curName
      ? tr('지금 보는 시대의 이름 ', 'Name in this era ') + '<strong>' + escapeHtml(curName) + '</strong>'
      : tr('시대별 이름 이력은 아래 참고', 'See the name history below')) + '</div>';
    var noteText = enMode ? ((profEn && profEn.note) || '') : (profile.note || '');
    var hereName = enMode ? profile.en : profile.ko;
    var altName = enMode ? profile.ko : profile.en;
    var html = '' +
      '<div class="panel-kicker">' + tr('참고 도시 · 시대별 도시명 이력', 'Reference City · City Name History') + '</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch city-swatch"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(hereName) + '</h2>' +
          '<div class="panel-en">' + escapeHtml(altName) + '</div>' +
        '</div>' +
      '</div>' +
      thenHtml +
      (era ? '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' : '') +
      '<dl class="panel-meta">' +
        '<dt>' + tr('위치', 'Location') + '</dt><dd>' + escapeHtml(fmtLatLon(profile.lat, profile.lon)) + '</dd>' +
        '<dt>' + tr('현대', 'Modern') + '</dt><dd>' + escapeHtml(hereName) + ' (' + escapeHtml(altName) + ')</dd>' +
      '</dl>' +
      (noteText ? '<p class="panel-note extra-city-note">※ ' + escapeHtml(noteText) + '</p>' : '') +
      cityHistoryTimelineHtml(profile, year, profEn) +
      cityAliasesHtml(profile) +
      citySourcesHtml(null, profile, profEn, null) +
      '<p class="panel-note">' + tr('※ 시대별 이름 이력은 주요 왕조·시대 구분을 요약한 것으로, 연대와 명칭은 사료에 따라 차이가 있을 수 있습니다.', '※ The name history summarizes major dynasties and periods; dates and names may vary between sources.') + '</p>';
    openPanel(html, 'city', hereName);
    updateHash('');
    if (opts.fly) flyToWrapped([profile.lat, profile.lon], profile.zoom || 4.5, { duration: 0.8 });
  }

  function ensureCitiesVisible() {
    if (!state.showCities) {
      state.showCities = true;
      if (els.toggleCities) els.toggleCities.checked = true;
      cityLayer.addTo(map);
    }
  }

  /* ---------------- 시대 렌더 ---------------- */
  function getEraIndexByYear(year) {
    for (var i = 0; i < state.eras.length; i++) {
      if (state.eras[i].year === year) return i;
    }
    return -1;
  }

  function updateStepUnitUI() {
    var unit = state.stepUnit;
    if (els.prevEra) {
      els.prevEra.textContent = isEn() ? '◀ ' + unit + ' yr' : '◀ ' + unit + '년';
      els.prevEra.setAttribute('aria-label', isEn() ? 'Move back ' + unit + ' yr' : unit + '년 이전 시대로 이동');
    }
    if (els.nextEra) {
      els.nextEra.textContent = isEn() ? unit + ' yr ▶' : unit + '년 ▶';
      els.nextEra.setAttribute('aria-label', isEn() ? 'Move forward ' + unit + ' yr' : unit + '년 다음 시대로 이동');
    }
    if (els.stepUnit && els.stepUnit.value !== String(unit)) els.stepUnit.value = String(unit);
  }

  /* ---------------- 좌측 상단 연대 배지 접기/펼치기 (localStorage: atlas_era_badge_open) ---------------- */
  function setEraBadgeOpen(open) {
    state.eraBadgeOpen = !!open;
    try { localStorage.setItem('atlas_era_badge_open', state.eraBadgeOpen ? '1' : '0'); } catch (e) { /* ignore */ }
    updateEraBadgeUI();
  }

  function updateEraBadgeUI() {
    var open = state.eraBadgeOpen !== false;
    var en = isEn();
    var eb = els.eraBadge || document.getElementById('era-badge');
    if (eb) eb.classList.toggle('is-collapsed', !open);
    if (els.badgeToggle) {
      els.badgeToggle.textContent = en ? 'Hide ▾' : '접기 ▾';
      els.badgeToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      els.badgeToggle.setAttribute('aria-label', en ? 'Collapse era badge' : '연대 배지 접기');
      els.badgeToggle.setAttribute('title', en ? 'Collapse era badge' : '연대 배지 접기');
    }
    if (els.badgeBody) els.badgeBody.hidden = !open;
    if (els.badgeChipLabel) {
      var label = (els.badgeLabel && els.badgeLabel.textContent) || '';
      var title = (els.badgeTitle && els.badgeTitle.textContent) || '';
      els.badgeChipLabel.textContent = label + (title ? ' · ' + title : '');
    }
    if (els.badgeChip) {
      els.badgeChip.hidden = open;
      els.badgeChip.setAttribute('aria-expanded', open ? 'true' : 'false');
      els.badgeChip.setAttribute('aria-label', en ? 'Expand era badge' : '연대 배지 펼치기');
      els.badgeChip.setAttribute('title', en ? 'Expand era badge' : '연대 배지 펼치기');
    }
  }

  function updateEraUI() {
    var era = state.viewEra || state.eras[state.eraIndex];
    if (!era) return;
    els.yearSlider.value = String(state.eraIndex);
    Array.prototype.forEach.call(els.quickButtons.children, function (btn) {
      var yr = btn.getAttribute('data-year');
      var active = yr !== null && Number(yr) === state.currentYear;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active && btn.scrollIntoView) {
        try {
          btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } catch (err) { /* ignore */ }
      }
    });
    els.eraLabel.textContent = era.label;
    els.eraTitle.textContent = era.title || '';
    els.badgeLabel.textContent = era.label;
    els.badgeTitle.textContent = era.title || '';
    updateEraBadgeUI();
    if (els.eraApprox) {
      if (era.approx_note) {
        els.eraApprox.textContent = era.approx_note;
        els.eraApprox.hidden = false;
      } else {
        els.eraApprox.textContent = '';
        els.eraApprox.hidden = true;
      }
    }
    var note = era.note || '';
    if (isEn()) {
      if (era.source !== 'ice-age-map') {
        if (state.basemap === 'ice') {
          note += ' Background ice sheets and coastlines (orange / dark grey) reflect c. 20,000 yrs ago – c. 5000 BCE.';
        } else {
          note += ' Background: high-resolution modern relief. Switch to the Ice Age coastline map with the "Ice Age Coast" button above.';
        }
      } else if (state.basemap === 'terrain') {
        note += ' Current background: modern relief map. The reconstructed Ice Age coastline (dashed ice sheets, orange land, dark-grey sea) is available via the "Ice Age Coast" button above.';
      }
    } else if (era.source !== 'ice-age-map') {
      if (state.basemap === 'ice') {
        note += ' 배경 지도의 빙상·빙하기 해안선(주황·진회색)은 약 2만 년 전~기원전 5000년경 기준입니다.';
      } else {
        note += ' 배경은 현재 해안선·지형을 담은 고해상도 지형도입니다. 빙하기 해안선 지도는 상단 「빙하기 해안선」 버튼으로 전환할 수 있습니다.';
      }
    } else if (state.basemap === 'terrain') {
      var iceSentence = '배경 지도의 빙상(점선)과 주황색 육지, 진회색 바다를 참고하세요.';
      if (note.indexOf(iceSentence) >= 0) {
        note = note.replace(iceSentence, '지금 배경은 현재의 고해상도 지형도이며, 빙상(점선)·주황색 육지·진회색 바다로 복원한 빙하기 해안선 지도는 상단 「빙하기 해안선」 버튼으로 볼 수 있습니다.');
      } else {
        note += ' 지금 배경은 현재 지형도이며, 빙하기 해안선·빙상 지도는 상단 「빙하기 해안선」 버튼으로 볼 수 있습니다.';
      }
    }
    els.badgeNote.textContent = note;
    els.prevEra.disabled = state.currentYear <= MIN_YEAR;
    els.nextEra.disabled = state.currentYear >= MAX_YEAR;
    updateStepUnitUI();
    document.title = (era.label + (era.title ? ' ' + era.title : '')) + I18N[state.lang].docTitleSuffix;
  }

  function koreanAliasFor(name, year) {
    for (var i = 0; i < state.aliases.length; i++) {
      var a = state.aliases[i];
      if (a.year === year && a.en === name) return a.ko;
    }
    return null;
  }

  // 한글 이름 우선: 데이터에 들어 있는 name_ko → (없으면) 한글 별칭 → 영문 원명
  function koreanNameFor(props, year) {
    if (props && props.name_ko) return props.name_ko;
    var fallback = koreanAliasFor((props && props.name) || '', year);
    return fallback || (props && props.name) || '';
  }

  function updateCount(n) {
    var era = state.viewEra || state.eras[state.eraIndex];
    if (!era) return;
    var cityYear = era.cities_year != null ? era.cities_year : era.year;
    var cityN = ((state.cities && state.cities.by_year && state.cities.by_year[String(cityYear)]) || []).length;
    var siteN = (state.archaeoItems || []).length;
    var capN = (state.capitalItems || []).length;
    if (isEn()) {
      var cityTxtEn = cityN ? ' · Major cities: ' + cityN : '';
      var capTxtEn = capN ? ' · Capitals: ' + capN : '';
      var siteTxtEn = siteN ? ' · Prehistoric sites: ' + siteN : '';
      var withSitesEn = siteN ? ' and ' + siteN + ' prehistoric sites' : '';
      if (era.source === 'cliopatria') {
        els.badgeCount.textContent = 'Polity borders: ' + n + cityTxtEn + capTxtEn + siteTxtEn + ' · Click a border for details';
      } else if (era.source === 'historical-basemaps') {
        els.badgeCount.textContent = 'Cultural regions / groups: ' + n + ' (historical-basemaps)' + cityTxtEn + capTxtEn + siteTxtEn + ' · Click for details';
      } else if (era.source === 'approx-bc5000') {
        els.badgeCount.textContent = 'Cultural regions / groups: ' + n + ' (nearest reference: 5000 BCE)' + cityTxtEn + siteTxtEn + ' · No dataset for this period; the 5000 BCE slice is shown for reference';
      } else if (era.source === 'basemap-only') {
        els.badgeCount.textContent = 'No polity borders or city data · View with the base map' + (siteN ? ' and prehistoric site pins' : '') + siteTxtEn;
      } else if (era.source === 'ice-age-map') {
        els.badgeCount.textContent = 'Tap one of the ' + state.markers.length + ' pins' + withSitesEn + ' for details';
      } else {
        els.badgeCount.textContent = '';
      }
      syncEraOverviewExtra();
      notifyGlobe();
      return;
    }
    var cityTxt = cityN ? ' · 주요 도시 ' + cityN + '곳' : '';
    var capTxt = capN ? ' · 수도 ' + capN + '곳' : '';
    var siteTxt = siteN ? ' · 선사·신석기 유적 ' + siteN + '곳' : '';
    var withSites = siteN ? '와 선사·신석기 유적 ' + siteN + '곳' : '';
    var andSites = siteN ? '과 선사·신석기 유적 ' + siteN + '곳' : '';
    if (era.source === 'cliopatria') {
      els.badgeCount.textContent = '이 시대 정치체 경계 ' + n + '개' + cityTxt + capTxt + siteTxt + ' · 경계를 클릭하면 상세 정보가 열립니다';
    } else if (era.source === 'historical-basemaps') {
      els.badgeCount.textContent = '문화권·집단 ' + n + '개 (historical-basemaps)' + cityTxt + capTxt + siteTxt + ' · 클릭하면 상세 정보';
    } else if (era.source === 'approx-bc5000') {
      els.badgeCount.textContent = '문화권·집단 ' + n + '개 (근접 기준 시점: 기원전 5,000년)' + cityTxt + siteTxt + ' · 별도 자료가 없어 기원전 5,000년 슬라이스를 참고용으로 표시합니다';
    } else if (era.source === 'basemap-only') {
      els.badgeCount.textContent = '정치체 경계·도시 자료 없음 · 배경 지도' + withSites + '으로 보기';
    } else if (era.source === 'ice-age-map') {
      els.badgeCount.textContent = '표시된 핀 ' + state.markers.length + '곳' + andSites + '을 눌러 설명 보기';
    } else {
      els.badgeCount.textContent = '';
    }
    syncEraOverviewExtra();
    notifyGlobe();
  }

  // 모바일 「시기 설명」 드로어의 연대 개요에 상단 배지(개수·배경 지도 안내)를 옮겨 담습니다.
  function syncEraOverviewExtra() {
    var host = document.getElementById('era-overview-extra');
    if (!host) return;
    var cnt = els.badgeCount ? els.badgeCount.textContent : '';
    var bm = els.basemapBadge ? els.basemapBadge.textContent : '';
    host.innerHTML =
      (cnt ? '<p class="era-overview-count">' + escapeHtml(cnt) + '</p>' : '') +
      (bm ? '<div class="era-overview-basemap">' + escapeHtml(bm) + '</div>' : '');
  }

  function clearCurrentSlice() {
    if (state.sliceLayer) {
      polygonLayer.removeLayer(state.sliceLayer);
      state.sliceLayer = null;
    }
    if (state.sliceClones && state.sliceClones.length) {
      state.sliceClones.forEach(function (cl) { polygonLayer.removeLayer(cl); });
      state.sliceClones = [];
    }
    state.layers = [];
    state.selectedLayer = null;
  }

  function clearCityState() {
    state.selectedCityKey = null;
  }

  function loadSliceData(era) {
    if (!era.file) return Promise.resolve(null);
    if (state.sliceCache[era.file]) return Promise.resolve(state.sliceCache[era.file]);
    return fetch(era.file).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (json) {
      state.sliceCache[era.file] = json;
      // 정확 연도 슬라이스가 500여 개이므로 캐시는 최근 40개만 유지합니다.
      var ks = Object.keys(state.sliceCache);
      if (ks.length > 40) {
        for (var ci = 0; ci < ks.length - 40; ci++) {
          if (ks[ci] !== era.file) delete state.sliceCache[ks[ci]];
        }
      }
      return json;
    });
  }

  function renderEra() {
    var era = state.viewEra || state.eras[state.eraIndex];
    var token = ++state.loadToken;
    clearCurrentSlice();
    clearCityState();
    updateEraUI();
    renderCapitals(era);
    renderCities(era);
    renderArchaeoSites(era);
    updateCount(0);
    updateHash('');
    renderEvents(era);
    if (els.panel.getAttribute('data-kind') === 'era') showEraOverview();

    if (!era.file) {
      state.rendered = true;
      return Promise.resolve();
    }

    showLoading(true);
    return loadSliceData(era).then(function (data) {
      if (token !== state.loadToken) return;
      state.sliceLayer = L.geoJSON(data, {
        style: baseStyle,
        onEachFeature: function (feature, lyr) {
          var p = feature.properties || {};
          if (p.name) {
            var tipHtml;
            if (isEn()) {
              tipHtml = '<span class="tip-ko">' + escapeHtml(p.name) + '</span>';
            } else {
              var koTip = koreanNameFor(p, era.dataYear != null ? era.dataYear : era.year);
              tipHtml = '<span class="tip-ko">' + escapeHtml(koTip) + '</span>';
              if (p.name && p.name !== koTip) {
                tipHtml += ' <span class="tip-en">' + escapeHtml(p.name) + '</span>';
              }
            }
            lyr.bindTooltip(tipHtml, { sticky: true, className: 'poly-tip', direction: 'auto' });
          }
          lyr.on('click', function (e) {
            L.DomEvent.stopPropagation(e);
            selectFeature(lyr, feature, { fly: false });
          });
          lyr.on('mouseover', function () {
            if (lyr !== state.selectedLayer) {
              lyr.setStyle({ weight: 2, fillOpacity: Math.min(0.5, baseStyle(feature).fillOpacity + 0.14) });
            }
          });
          lyr.on('mouseout', function () {
            if (lyr !== state.selectedLayer) lyr.setStyle(baseStyle(feature));
          });
        }
      });
      state.layers = [];
      state.sliceLayer.eachLayer(function (l) {
        if (l.feature) state.layers.push(l);
      });
      // 동서 무한 순환: 슬라이스 폴리곤의 [-360, +360] 사본. 사본을 눌러도 원본 경계를 선택합니다.
      state.sliceClones = [];
      WRAP_OFFSETS.forEach(function (off) {
        if (!off) return;
        var clone = L.geoJSON(shiftFeatureCollection(data, off), {
          style: baseStyle,
          onEachFeature: function (feature, lyr) {
            var p = feature.properties || {};
            if (p.name) lyr.bindTooltip(escapeHtml(String(p.name)), { sticky: true, className: 'poly-tip', direction: 'auto' });
            lyr.on('click', function (e) {
              L.DomEvent.stopPropagation(e);
              var orig = null;
              for (var i = 0; i < state.layers.length; i++) {
                if (state.layers[i].feature && state.layers[i].feature.properties === p) { orig = state.layers[i]; break; }
              }
              if (orig) selectFeature(orig, orig.feature, { fly: false });
            });
          }
        });
        state.sliceClones.push(clone);
        if (state.showBorders) polygonLayer.addLayer(clone);
      });
      if (state.showBorders) polygonLayer.addLayer(state.sliceLayer);
      if (token === state.loadToken) {
        updateCount(state.layers.length);
        state.rendered = true;
      }
    }).catch(function (err) {
      if (token !== state.loadToken) return;
      toast(tr('경계 데이터를 불러오지 못했습니다: ', 'Failed to load border data: ') + err.message);
    }).then(function () {
      if (token === state.loadToken) showLoading(false);
    });
  }

  // 연도 이동의 단일 진입점: 연속 연도(state.currentYear)를 정하고 가장 알맞은 슬라이스로 그립니다.
  function setCurrentYear(rawYear, opts) {
    opts = opts || {};
    var r = resolveYear(rawYear);
    state.currentYear = r.year;
    state.eraIndex = r.idx;
    state.viewExact = r.exact;
    state.viewEra = buildViewEra(r.idx, r.year, r.exact);
    map.closePopup();
    clearSelection();
    closePanel();
    setActiveMarker(null);
    setActiveSite(null);
    setActiveCapital(null);
    clearCityState();
    if (isMobileLayout()) setMobileDrawer(null);
    var p = renderEra();
    if (opts.focus) {
      try { els.yearSlider.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    return p;
  }

  function setEra(idx, opts) {
    idx = Math.max(0, Math.min(state.eras.length - 1, idx));
    return setCurrentYear(state.eras[idx].year, opts);
  }

  /* ---------------- 선택·패널 ---------------- */
  function clearSelection() {
    if (state.selectedLayer) {
      try { state.selectedLayer.setStyle(baseStyle(state.selectedLayer.feature)); } catch (e) { /* ignore */ }
      state.selectedLayer = null;
    }
    notifyGlobe();
  }

  function typeLabel(raw, source, typeKo) {
    if (isEn()) {
      var te = String(raw || '').trim();
      if (!te) return source === 'historical-basemaps' ? 'Cultural region (type not listed)' : 'Polity';
      var mapEn = {
        'POLITY': 'Polity (state, city-state, tribal confederation, etc.)',
        'COMMANDERY': 'Han commandery (county-level commandery of Han China)',
        'RELATION': 'Relation (alliance, dependency)',
        'culture': 'Cultural region',
        'state society': 'State society',
        'kingdoms': 'Kingdom',
        'complex farming society / chiefdom': 'Complex farming society / chiefdom',
        'Hunter-Foragers': 'Hunter-gatherer group',
        'hunter-gatherers': 'Hunter-gatherer group'
      };
      return mapEn[te] || te;
    }
    if (typeKo) return typeKo;
    var t = String(raw || '').trim();
    if (!t) return source === 'historical-basemaps' ? '문화권 (유형 미표기)' : '정치체';
    var mapTypes = {
      'POLITY': '정치체 (국가·도시국가·부족 연맹 등)',
      'COMMANDERY': '한 군현 (중국의 군)',
      'RELATION': '관계 (연합·속령 관계)',
      'culture': '문화권',
      'state society': '국가 사회',
      'kingdoms': '왕국',
      'complex farming society / chiefdom': '농경 사회 / 추장 사회',
      'Hunter-Foragers': '수렵채집 집단',
      'hunter-gatherers': '수렵채집 집단'
    };
    return mapTypes[t] || t;
  }

  function precisionLabel(p) {
    if (p === 1) return tr('근사 경계', 'approximate border');
    if (p === 2) return tr('중간 정밀도', 'medium precision');
    if (p === 3) return tr('비교적 정밀', 'relatively precise');
    return '';
  }

  function showEraOverview() {
    var era = state.viewEra || state.eras[state.eraIndex];
    if (!era || !els.panelBody) return;
    var hint = tr(
      '지도에서 지역 경계·도시·빙하기 핀을 클릭하면 상세 정보가 이곳에 표시됩니다. <strong>📌 주요 사건</strong> 카드를 누르면 관련 지역으로 지도가 이동합니다.',
      'Click a border, city or Ice Age pin on the map to see details here. Click a <strong>📌 Key Events</strong> card to fly the map to its location.'
    );
    var html = '' +
      '<div class="panel-kicker">' + tr('현재 연대', 'Current Era') + '</div>' +
      '<span class="era-overview-label">' + escapeHtml(era.label) + '</span>' +
      (era.title ? '<h2 class="era-overview-title">' + escapeHtml(era.title) + '</h2>' : '') +
      '<p class="era-overview-note">' + escapeHtml(era.note || '') + '</p>' +
      (era.approx_note ? '<p class="panel-note">※ ' + escapeHtml(era.approx_note) + '</p>' : '') +
      '<div id="era-overview-extra" class="era-overview-extra"></div>' +
      '<div id="era-guide" class="era-guide"></div>' +
      '<p class="panel-hint">' + hint + '</p>';
    els.panelBody.innerHTML = html;
    els.panel.setAttribute('data-kind', 'era');
    els.panel.scrollTop = 0;
    state.panelTitle = '';
    syncEraOverviewExtra();
    renderEraGuideBlock();
    updateMobileDrawerUI();
  }

  /* ---------------- 시기 특징 가이드 (정치·사상·문화·대표 사건 · 지역 흐름) ---------------- */
  function guideForYear(year) {
    var list = state.eraGuides || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].from <= year && year <= list[i].to) return list[i];
    }
    return null;
  }

  function guideEnFor(id) {
    var g = state.en && state.en.eraGuides && state.en.eraGuides.guides;
    return (g && g[id]) || null;
  }

  function regionalEnFor(id) {
    var g = state.en && state.en.eraGuides && state.en.eraGuides.regional_notes;
    return (g && g[id]) || null;
  }

  function regionalNotesForYear(year) {
    var list = state.regionalNotes || [];
    var active = [];
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (n.from <= year && year <= n.to) active.push(n);
    }
    active.sort(function (a, b) {
      if ((b.priority || 0) !== (a.priority || 0)) return (b.priority || 0) - (a.priority || 0);
      return b.from - a.from;
    });
    return active.slice(0, 5);
  }

  function guideSourceLinks(sources, labelsEn) {
    if (!sources || !sources.length) return '';
    return sources.map(function (s, i) {
      var lab = (isEn() && labelsEn && labelsEn[i]) || s.label;
      return '<a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener" title="' + escapeHtml(lab) + '">' + escapeHtml(lab) + ' ↗</a>';
    }).join('<span class="guide-src-sep"> · </span>');
  }

  function buildEraGuideHtml(year) {
    var guide = guideForYear(year);
    if (!guide) return '';
    var gEn = isEn() ? guideEnFor(guide.id) : null;
    var g = gEn || guide;
    var eventsHtml = (g.events || []).map(function (ev) {
      return '<li>' + escapeHtml(ev) + '</li>';
    }).join('');
    var html = '' +
      '<div class="era-guide-head">' +
        '<span class="era-guide-kicker">' + tr('시대 특징', 'Period Highlights') + '</span>' +
        '<span class="era-guide-range">' + escapeHtml(g.range_label || '') + '</span>' +
      '</div>' +
      '<div class="era-guide-title">' + escapeHtml(g.title || '') + '</div>' +
      '<section class="guide-block">' +
        '<h3 class="guide-h">' + tr('🏛 정치·사회 형태', '🏛 Politics &amp; Society') + '</h3>' +
        '<p class="guide-p">' + escapeHtml(g.politics || '') + '</p>' +
      '</section>' +
      '<section class="guide-block">' +
        '<h3 class="guide-h">' + tr('📚 사상·문화', '📚 Ideas &amp; Culture') + '</h3>' +
        '<p class="guide-p">' + escapeHtml(g.culture || '') + '</p>' +
      '</section>' +
      '<section class="guide-block">' +
        '<h3 class="guide-h">' + tr('⚡ 대표 사건', '⚡ Key Developments') + '</h3>' +
        '<ul class="guide-events">' + eventsHtml + '</ul>' +
      '</section>';

    var regions = regionalNotesForYear(year);
    if (regions.length) {
      var cards = regions.map(function (n, idx) {
        var nEn = isEn() ? regionalEnFor(n.id) : null;
        var r = nEn || n;
        var evs = (r.events || []).map(function (ev) {
          return '<li>' + escapeHtml(ev) + '</li>';
        }).join('');
        var regionName = r.region ? escapeHtml(r.region) + ' · ' : '';
        return '<details class="region-card"' + (idx === 0 ? ' open' : '') + '>' +
          '<summary class="region-summary">' +
            '<span class="region-title"><span class="region-name">' + regionName + '</span>' + escapeHtml(r.title) + '</span>' +
            '<span class="region-range">' + escapeHtml(r.range_label || '') + '</span>' +
          '</summary>' +
          '<div class="region-body">' +
            '<p class="region-line"><span class="region-tag">' + tr('🏛 정치', '🏛 Politics') + '</span>' + escapeHtml(r.politics || '') + '</p>' +
            '<p class="region-line"><span class="region-tag">' + tr('📚 문화', '📚 Culture') + '</span>' + escapeHtml(r.culture || '') + '</p>' +
            '<ul class="region-events">' + evs + '</ul>' +
            '<div class="region-sources">' + guideSourceLinks(n.sources, nEn && nEn.source_labels) + '</div>' +
          '</div>' +
        '</details>';
      }).join('');
      html += '<section class="guide-block guide-regions">' +
        '<h3 class="guide-h">' + tr('🌏 이 시기 주요 지역 흐름', '🌏 Regional Highlights in This Period') + '</h3>' +
        '<div class="region-cards">' + cards + '</div>' +
      '</section>';
    }
    html += '<div class="guide-sources"><span class="guide-src-label">' + tr('출처', 'Sources') + '</span>' + guideSourceLinks(guide.sources, gEn && gEn.source_labels) + '</div>';
    return html;
  }

  /* ---------------- 기후변화 이벤트 (빠른 이동 버튼 + 시기 설명 카드) ---------------- */
  function climateEventForYear(y) {
    var list = state.climateEvents || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].year === y) return list[i];
    }
    return null;
  }

  function climateEnFor(id) {
    var m = state.en && state.en.climateEvents && state.en.climateEvents.events;
    return (m && m[id]) || null;
  }

  function buildClimateCardHtml(year) {
    var ev = climateEventForYear(year);
    if (!ev) return '';
    var eEn = isEn() ? climateEnFor(ev.id) : null;
    var d = eEn || ev;
    var points = (d.points || []).map(function (p) { return '<li>' + escapeHtml(p) + '</li>'; }).join('');
    var sources = (ev.sources || []).map(function (s, i) {
      var lab = (isEn() && eEn && eEn.source_labels && eEn.source_labels[i]) || s.label;
      return '<a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener" title="' + escapeHtml(lab) + '">' + escapeHtml(lab) + ' ↗</a>';
    }).join('<span class="guide-src-sep"> · </span>');
    var iceBtn = ev.ice_hint && state.basemap === 'terrain'
      ? '<div class="climate-ice-hint">' +
          '<button type="button" class="link-btn climate-ice-btn">' + tr('빙하기 해안선 지도로 보기', 'View on the Ice Age Coast map') + '</button>' +
        '</div>' : '';
    return '' +
      '<div class="climate-card" data-climate-id="' + escapeHtml(ev.id) + '">' +
        '<div class="climate-kicker">🌡️ ' + tr('기후변화 이벤트', 'Climate Event') + '</div>' +
        '<div class="climate-title">' + escapeHtml(d.title) + '</div>' +
        '<div class="climate-period">' + escapeHtml(d.period) + '</div>' +
        '<p class="climate-summary">' + escapeHtml(d.summary) + '</p>' +
        (points ? '<ul class="climate-points">' + points + '</ul>' : '') +
        (d.caution ? '<p class="climate-caution">⚠️ ' + escapeHtml(d.caution) + '</p>' : '') +
        iceBtn +
        '<div class="climate-sources"><span class="guide-src-label">' + tr('출처', 'Sources') + '</span>' + sources + '</div>' +
      '</div>';
  }

  function renderEraGuideBlock() {
    var host = document.getElementById('era-guide');
    if (!host) return;
    var climateHtml = buildClimateCardHtml(state.currentYear);
    var html = buildEraGuideHtml(state.currentYear);
    host.innerHTML = climateHtml + html;
    host.hidden = !(climateHtml || html);
  }

  function openPanel(html, kind, title) {
    els.panelBody.innerHTML = html;
    els.panel.setAttribute('data-kind', kind || 'feature');
    els.panel.scrollTop = 0;
    state.panelTitle = title || '';
    // 모바일에서는 항목을 누르면 「시기 설명」 드로어가 지도 상단에서 펼쳐집니다.
    // PC에서는 숨겨 둔 「시기 설명」 패널을 자동으로 펼칩니다.
    if (isMobileLayout()) setMobileDrawer('panel');
    else {
      if (!state.suppressPanelAutoOpen) ensureDesktopPanelOpen();
      updateMobileDrawerUI();
    }
  }

  function closePanel() {
    // 상세 선택이 해제되면 숨기지 않고 현재 연대 개요를 보여 줍니다 (주요 사건 블록은 항상 아래에 유지).
    showEraOverview();
  }

  /* ---------------- 주요 사건 ---------------- */
  function selectEventsForYear(year) {
    var active = [];
    var nearby = [];
    state.events.forEach(function (ev) {
      if (ev.from == null || ev.to == null) return;
      if (ev.from <= year && year <= ev.to) {
        active.push({ ev: ev, fresh: ev.from === year, span: ev.to - ev.from, prio: ev.priority || 3 });
      } else {
        var dist = ev.from > year ? ev.from - year : year - ev.to;
        nearby.push({ ev: ev, dist: dist, prio: ev.priority || 3 });
      }
    });
    active.sort(function (a, b) {
      if (a.fresh !== b.fresh) return a.fresh ? -1 : 1;
      if (b.prio !== a.prio) return b.prio - a.prio;
      if (a.span !== b.span) return a.span - b.span;
      return b.ev.from - a.ev.from;
    });
    var picked = active.slice(0, 4).map(function (x) { return x.ev; });
    if (picked.length < 2) {
      nearby.sort(function (a, b) {
        if (a.dist !== b.dist) return a.dist - b.dist;
        return b.prio - a.prio;
      });
      picked = picked.concat(nearby.slice(0, 2 - picked.length).map(function (x) { return x.ev; }));
    }
    return picked;
  }

  // 시대 인덱스를 넘기면 그 시대 연도로, 인자 없이 부르면 현재 연도로 사건을 고릅니다.
  function selectEventsForEra(idx) {
    if (typeof idx === 'number' && idx >= 0 && state.eras[idx]) {
      return selectEventsForYear(state.eras[idx].year);
    }
    return selectEventsForYear(state.currentYear);
  }

  function eventEnFor(id) {
    var m = state.en && state.en.events && state.en.events.events;
    return (id && m && m[id]) || null;
  }

  function renderEvents(era) {
    if (!els.eventsList) return;
    era = era || state.viewEra || state.eras[state.eraIndex];
    var picked = selectEventsForYear(state.currentYear);
    state.eventItems = picked;
    if (els.eventsEra) {
      els.eventsEra.textContent = era.label + (era.title ? ' · ' + era.title : '');
    }
    els.eventsList.innerHTML = picked.map(function (ev) {
      var clickable = ev.lat != null && ev.lon != null;
      var eEn = isEn() ? eventEnFor(ev.id) : null;
      var dateTxt = eEn ? eEn.date : ev.date;
      var titleTxt = eEn ? eEn.title : ev.title;
      var summaryTxt = eEn ? eEn.summary : ev.summary;
      var srcLabels = (eEn && eEn.source_labels) || [];
      var sources = (ev.sources || []).map(function (s, i) {
        var fullLabel = (isEn() && srcLabels[i]) || s.label || '';
        var shortLabel = fullLabel.split(' — ')[0] || fullLabel;
        return '<a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener" title="' + escapeHtml(fullLabel) + '">' + escapeHtml(shortLabel) + ' ↗</a>';
      }).join('');
      return '<li class="event-card' + (clickable ? ' is-clickable' : '') + '" data-id="' + escapeHtml(ev.id) + '"' +
        (clickable ? ' data-lat="' + ev.lat + '" data-lon="' + ev.lon + '" data-zoom="' + (ev.zoom || 4) + '" tabindex="0"' : '') + '>' +
        '<div class="event-top"><span class="event-badge">' + escapeHtml(dateTxt) + '</span></div>' +
        '<h3 class="event-title">' + escapeHtml(titleTxt) + '</h3>' +
        '<p class="event-summary">' + escapeHtml(summaryTxt) + '</p>' +
        '<div class="event-sources">' + sources + '</div>' +
      '</li>';
    }).join('');
  }

  function focusEventCard(card) {
    if (!card || !card.classList.contains('is-clickable')) return;
    var lat = Number(card.getAttribute('data-lat'));
    var lon = Number(card.getAttribute('data-lon'));
    var zoom = Number(card.getAttribute('data-zoom')) || 4;
    if (isNaN(lat) || isNaN(lon)) return;
    Array.prototype.forEach.call(els.eventsList.querySelectorAll('.event-card.active'), function (c) {
      c.classList.remove('active');
    });
    card.classList.add('active');
    flyToWrapped([lat, lon], Math.max(zoom, 3), { duration: 0.9 });
  }

  if (els.eventsList) {
    els.eventsList.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('a')) return;
      var card = e.target && e.target.closest ? e.target.closest('.event-card') : null;
      focusEventCard(card);
      // 모바일: 사건 카드를 누르면 드로어를 접어 이동한 지도를 바로 보여 줍니다.
      if (card && isMobileLayout() && state.mobileDrawer === 'events') setMobileDrawer(null);
    });
    els.eventsList.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target && e.target.tagName === 'A') return;
      var card = e.target && e.target.closest ? e.target.closest('.event-card') : null;
      if (!card || !card.classList.contains('is-clickable')) return;
      e.preventDefault();
      focusEventCard(card);
      if (isMobileLayout() && state.mobileDrawer === 'events') setMobileDrawer(null);
    });
  }

  function polyNoteEn(note) {
    var n = state.en && state.en.poly && state.en.poly.notes;
    return (n && n[note]) || note;
  }

  function polyLabelEn(label) {
    var l = state.en && state.en.poly && state.en.poly.source_labels;
    return (l && l[label]) || label;
  }

  /* ---------------- 정치체 역사 프로필 (data/polity_profiles.json) ---------------- */
  function normPolityName(s) {
    return String(s == null ? '' : s).trim()
      .replace(/^[\s(]+/, '').replace(/[\s)]+$/, '')
      .replace(/\s+/g, ' ').toLowerCase();
  }

  function polityIdFor(props) {
    var idx = state.polityAlias || {};
    if (!props) return null;
    var cands = [props.name, props.name_ko];
    for (var i = 0; i < cands.length; i++) {
      var k = normPolityName(cands[i]);
      if (k && idx[k]) return idx[k];
    }
    return null;
  }

  function polityProfileFor(props) {
    var id = polityIdFor(props);
    if (!id || !state.polityProfiles) return null;
    return state.polityProfiles[id] || null;
  }

  function polityEnProfileFor(prof) {
    var map = state.en && state.en.polityProfiles && state.en.polityProfiles.profiles;
    return (prof && map && map[prof.id]) || null;
  }

  // 중심 좌표로 대략의 지역을 판별해 era_guides.json의 지역 흐름(한국·중국·일본·서아시아·유럽)과 연결합니다.
  function regionKeyForLatLon(lat, lon) {
    if (lat >= 33 && lat <= 43 && lon >= 124 && lon <= 131) return '한국';
    if (lat >= 24 && lat <= 46 && lon > 127 && lon <= 146) return '일본';
    if (lat >= 18 && lat <= 54 && lon >= 73 && lon <= 135) return '중국';
    if (lat >= 12 && lat <= 45 && lon >= 25 && lon <= 75) return '서아시아';
    if (lat >= 35 && lat <= 72 && lon >= -12 && lon <= 60) return '유럽';
    return '';
  }

  /* ---------------- 영역 변경 사건 (data/boundary_events.json) ----------------
     Cliopatria 스냅샷 폴리곤 조각(지도 경계 구간)의 from/to 연도마다
     실제로 어떤 역사적 전환이 있었는지 보여 줍니다. */
  var BND_FALLBACK = {
    ko: 'Cliopatria 원본의 구간 분할 시점(개별 전환 사건 미등록)',
    en: 'Cliopatria snapshot split point (no recorded transition event)'
  };

  function boundaryData() {
    if (isEn()) return (state.en && state.en.boundaryEvents) || null;
    return state.boundaryEvents || null;
  }

  function boundarySpan(pid, from, to) {
    var be = boundaryData();
    if (!be || !be.spans) return null;
    return be.spans[pid + '|' + from + '|' + to] || null;
  }

  function boundaryYearEvents(year, lat, lon) {
    var be = boundaryData();
    if (!be || !be.years) return [];
    var list = be.years[String(year)];
    if (!list || !list.length) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var ev = list[i];
      if (ev.box) {
        if (!(lat >= ev.box[0] && lat <= ev.box[1] && lon >= ev.box[2] && lon <= ev.box[3])) continue;
      }
      out.push(ev);
      if (out.length >= 2) break;
    }
    return out;
  }

  function boundarySrcHtml(ev) {
    if (!ev || !ev.src || !ev.src.length) return '';
    var be = boundaryData();
    var beKo = state.boundaryEvents;
    var en = isEn();
    var parts = [];
    for (var i = 0; i < ev.src.length; i++) {
      var id = ev.src[i];
      var url = (beKo && beKo.sources && beKo.sources[id]) ? beKo.sources[id].url : '';
      var label = '';
      if (en) label = (be && be.sources && be.sources[id]) || '';
      else label = (be && be.sources && be.sources[id] && be.sources[id].label) || '';
      if (!label && url) label = url;
      if (!url) { if (label) parts.push('<span>' + escapeHtml(label) + '</span>'); continue; }
      parts.push('<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener">' + escapeHtml(label) + '</a>');
    }
    if (!parts.length) return '';
    return '<span class="bnd-src"><span class="bnd-src-label">' + tr('출처', 'Source') + '</span> ' + parts.join(' <span class="bnd-src-sep">·</span> ') + '</span>';
  }

  function boundaryEventRow(ev, role) {
    var yr = isEn() ? formatEnYear(ev.y) : formatKoreanYear(ev.y);
    var roleTxt = role === 'start' ? tr('시작', 'Start') : tr('전환', 'End');
    return '<li class="bnd-ev is-' + role + '">' +
      '<div class="bnd-ev-head">' +
        '<span class="bnd-year">' + escapeHtml(yr) + '</span>' +
        '<span class="bnd-role">' + roleTxt + '</span>' +
        '<span class="bnd-title">' + escapeHtml(ev.t || '') + '</span>' +
      '</div>' +
      (ev.d ? '<p class="bnd-desc">' + escapeHtml(ev.d) + '</p>' : '') +
      boundarySrcHtml(ev) +
    '</li>';
  }

  function buildBoundaryEventHtml(pid, props, rangeTxt, lat, lon) {
    var en = isEn();
    var be = boundaryData();
    var fallback = (be && be.fallback) || (en ? BND_FALLBACK.en : BND_FALLBACK.ko);
    var html = '<dt>' + tr('영역 변경 사건', 'Boundary Change') + '</dt><dd class="bnd-cell">' +
      '<div class="bnd-head"><span class="bnd-range">' + escapeHtml(rangeTxt) + '</span><span class="polity-snap-tag">' + tr('Cliopatria 스냅샷', 'Cliopatria snapshot') + '</span></div>';
    var rows = [];
    var note = '';
    var hasSpan = props && props.from != null && props.to != null;
    if (hasSpan && pid) {
      var sp = boundarySpan(pid, props.from, props.to);
      if (sp) {
        if (sp.s) rows.push(boundaryEventRow(sp.s, 'start'));
        if (sp.e) rows.push(boundaryEventRow(sp.e, 'end'));
        note = sp.n || '';
      }
    } else if (hasSpan) {
      // 프로필이 없는 정치체: 전환 연도 지역 공통 사건으로 대체합니다.
      var sEv = boundaryYearEvents(props.from, lat, lon)[0];
      var eEv = boundaryYearEvents(props.to, lat, lon)[0];
      if (sEv) rows.push(boundaryEventRow({ y: props.from, t: sEv.t, d: sEv.d, src: sEv.src }, 'start'));
      if (eEv && !(sEv && eEv.t === sEv.t)) rows.push(boundaryEventRow({ y: props.to, t: eEv.t, d: eEv.d, src: eEv.src }, 'end'));
      if (props.to === 2024 && !eEv) {
        rows.push(boundaryEventRow({
          y: 2024,
          t: tr('현재 (데이터 수록 마지막 해)', 'Present (last year in the dataset)'),
          d: tr('Cliopatria 데이터 수록 범위의 마지막 해(2024년)입니다.', '2024 is the last year covered by the Cliopatria dataset.')
        }, 'end'));
      }
    }
    if (rows.length) html += '<ul class="bnd-list">' + rows.join('') + '</ul>';
    else html += '<p class="bnd-fallback">' + escapeHtml(fallback) + '</p>';
    if (note) html += '<p class="bnd-note">' + escapeHtml(note) + '</p>';
    html += '</dd>';
    return html;
  }

  function buildPolityProfileHtml(prof, profEn, meta) {
    var en = isEn();
    var d = (en && profEn) ? profEn : prof;
    var events = d.events || [];
    var eventsHtml = events.map(function (ev) { return '<li>' + escapeHtml(ev) + '</li>'; }).join('');
    var sources = (prof.sources || []).map(function (s, i) {
      return { label: (en && profEn && profEn.source_labels && profEn.source_labels[i]) || s.label, url: s.url };
    });
    return '' +
      '<p class="polity-summary"><span class="polity-summary-tag">' + tr('한눈에 보기', 'At a Glance') + '</span>' + escapeHtml(d.summary || '') + '</p>' +
      '<dl class="panel-meta polity-meta">' +
        '<dt>' + tr('유형', 'Type') + '</dt><dd>' + escapeHtml(meta.typeLabel) + '</dd>' +
        (d.capital ? '<dt>' + tr('수도', 'Capital') + '</dt><dd>' + escapeHtml(d.capital) + '</dd>' : '') +
        '<dt>' + tr('역사적 존속', 'Historical Span') + '</dt><dd>' + escapeHtml(d.span || '') + '</dd>' +
        (meta.showBoundary === false ? '' : (meta.isClio === false
          ? '<dt>' + tr('영역 변경 사건', 'Boundary Change') + '</dt><dd>' + escapeHtml(meta.snapshotPeriod) + ' <span class="polity-snap-tag">' + tr('Cliopatria 스냅샷', 'Cliopatria snapshot') + '</span></dd>'
          : buildBoundaryEventHtml(prof.id, meta.props, meta.snapshotPeriod, meta.lat, meta.lon))) +
        '<dt>' + tr('중심 좌표', 'Center') + '</dt><dd>' + escapeHtml(meta.center) + '</dd>' +
        '<dt>' + tr('데이터', 'Data') + '</dt><dd>' + escapeHtml(meta.dataSource) + '</dd>' +
      '</dl>' +
      '<section class="guide-block polity-block"><h3 class="guide-h">' + tr('🏛 정치·사회 형태', '🏛 Politics &amp; Society') + '</h3><p class="guide-p">' + escapeHtml(d.politics || '') + '</p></section>' +
      '<section class="guide-block polity-block"><h3 class="guide-h">' + tr('📚 사상·문화', '📚 Ideas &amp; Culture') + '</h3><p class="guide-p">' + escapeHtml(d.culture || '') + '</p></section>' +
      '<section class="guide-block polity-block"><h3 class="guide-h">' + tr('⚡ 대표 사건', '⚡ Key Events') + '</h3><ul class="guide-events">' + eventsHtml + '</ul></section>' +
      '<div class="panel-sec-title">' + tr('출처', 'Sources') + '</div>' +
      '<ul class="panel-sources polity-sources">' +
        sources.map(function (s) {
          return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(s.label) + '</a></li>';
        }).join('') +
      '</ul>';
  }

  // 개별 프로필이 없는 소규모 정치체: 같은 시점·좌표의 시대 가이드 요약 + 관련 지역 흐름을 함께 보여 줍니다.
  function buildPolityContextHtml(year, lat, lon) {
    var guide = guideForYear(year);
    var gEn = (isEn() && guide) ? guideEnFor(guide.id) : null;
    var g = gEn || guide;
    var region = regionKeyForLatLon(lat, lon);
    var active = regionalNotesForYear(year);
    var related = [];
    for (var i = 0; i < active.length; i++) {
      if (region && active[i].region === region) related.push(active[i]);
    }
    related = related.slice(0, 2);
    var html = '<div class="polity-fallback">' +
      '<div class="polity-fb-head"><span class="polity-fb-title">' + tr('🏛 이 정치체를 둘러싼 시대 맥락', '🏛 Historical Context Around This Polity') + '</span></div>' +
      '<p class="polity-fb-lead">' + tr('이 정치체의 개별 역사 설명은 아직 준비되지 않았습니다. 같은 시대의 시대 설명과 지역 흐름을 참고하세요.', 'A dedicated profile for this polity is not available yet. See the period guide and regional highlights below for context.') + '</p>';
    if (g) {
      var evHtml = (g.events || []).slice(0, 3).map(function (ev) { return '<li>' + escapeHtml(ev) + '</li>'; }).join('');
      html += '<div class="polity-fb-box">' +
        '<div class="polity-fb-box-title"><span>' + escapeHtml(g.title || '') + '</span><span class="region-range">' + escapeHtml(g.range_label || '') + '</span></div>' +
        '<p class="region-line"><span class="region-tag">' + tr('🏛 정치', '🏛 Politics') + '</span>' + escapeHtml(g.politics || '') + '</p>' +
        '<p class="region-line"><span class="region-tag">' + tr('📚 문화', '📚 Culture') + '</span>' + escapeHtml(g.culture || '') + '</p>' +
        (evHtml ? '<ul class="region-events">' + evHtml + '</ul>' : '') +
      '</div>';
    }
    if (related.length) {
      html += '<div class="polity-fb-regions">' + related.map(function (n) {
        var nEn = isEn() ? regionalEnFor(n.id) : null;
        var r = nEn || n;
        var evs = (r.events || []).map(function (ev) { return '<li>' + escapeHtml(ev) + '</li>'; }).join('');
        var regionName = r.region ? escapeHtml(r.region) + ' · ' : '';
        return '<details class="region-card" open>' +
          '<summary class="region-summary">' +
            '<span class="region-title"><span class="region-name">' + regionName + '</span>' + escapeHtml(r.title) + '</span>' +
            '<span class="region-range">' + escapeHtml(r.range_label || '') + '</span>' +
          '</summary>' +
          '<div class="region-body">' +
            '<p class="region-line"><span class="region-tag">' + tr('🏛 정치', '🏛 Politics') + '</span>' + escapeHtml(r.politics || '') + '</p>' +
            '<p class="region-line"><span class="region-tag">' + tr('📚 문화', '📚 Culture') + '</span>' + escapeHtml(r.culture || '') + '</p>' +
            '<ul class="region-events">' + evs + '</ul>' +
            '<div class="region-sources">' + guideSourceLinks(n.sources, nEn && nEn.source_labels) + '</div>' +
          '</div>' +
        '</details>';
      }).join('') + '</div>';
    }
    if (guide && guide.sources) {
      html += '<div class="guide-sources"><span class="guide-src-label">' + tr('출처', 'Sources') + '</span>' + guideSourceLinks(guide.sources, gEn && gEn.source_labels) + '</div>';
    }
    html += '</div>';
    return html;
  }

  function selectFeature(layer, feature, opts) {
    opts = opts || {};
    ensureBordersVisible();
    if (state.selectedLayer && state.selectedLayer !== layer) {
      try { state.selectedLayer.setStyle(baseStyle(state.selectedLayer.feature)); } catch (e) { /* ignore */ }
    }
    state.selectedLayer = layer;
    layer.setStyle(selectedStyle(feature));
    setActiveMarker(null);
    setActiveCity(null);
    setActiveSite(null);
    setActiveCapital(null);

    var p = feature.properties || {};
    var era = state.viewEra || state.eras[state.eraIndex];
    var bounds = layer.getBounds();
    var center = bounds.isValid() ? bounds.getCenter() : null;
    var lat = center ? center.lat : 0;
    var lon = center ? center.lng : 0;
    var prof = polityProfileFor(p);
    var profEn = prof ? polityEnProfileFor(prof) : null;
    var dataYear = era.dataYear != null ? era.dataYear : era.year;
    var centerTxt = fmtLatLon(lat, lon);

    var hue = hueOf(p.name || '');
    var swatch = 'hsl(' + hue + ', 48%, 46%)';
    var enMode = isEn();
    var koName = koreanNameFor(p, era.dataYear != null ? era.dataYear : era.year);
    var enName = p.name || '';
    var unnamed = tr('이름 없는 영역', 'Unnamed area');
    var mainName = enMode ? (enName || unnamed) : (koName || unnamed);
    var subName = enMode ? (koName && enName && koName !== enName ? koName : '') : (enName && enName !== koName ? enName : '');

    var period;
    var desc;
    var sources = [];
    var dataSource;
    var html;

    if (enMode) {
      if (era.source === 'historical-basemaps') {
        period = era.label + ' reference';
        desc = 'A cultural region or group area shown in the historical-basemaps ' + era.label + ' slice. ' +
          'This dataset is a work in progress; borders are simplified approximations of scholarly estimates.';
        if (precisionLabel(p.precision)) desc += ' (Border precision: ' + precisionLabel(p.precision) + '.)';
        sources.push(SOURCE_HB);
      } else if (era.source === 'approx-bc5000') {
        period = 'Nearest reference: 5000 BCE';
        desc = 'No dedicated border dataset exists for this period, so the 5000 BCE (Neolithic) historical-basemaps slice is shown for reference. ' +
          'Borders are simplified approximations of scholarly estimates and differ from the actual borders of the period shown.';
        sources.push(SOURCE_HB);
      } else if (p.note) {
        period = fmtYear(p.from) + ' ~ ' + fmtYear(p.to);
        desc = polyNoteEn(p.note);
        if (Array.isArray(p.sources) && p.sources.length) {
          sources = p.sources.map(function (s) { return { label: polyLabelEn(s.label), url: s.url }; });
        } else {
          sources.push(SOURCE_CLIO);
          sources.push(SOURCE_CLIO.paper);
        }
      } else {
        period = fmtYear(p.from) + ' ~ ' + fmtYear(p.to);
        desc = '';
        sources.push(SOURCE_CLIO);
        sources.push(SOURCE_CLIO.paper);
      }
      dataSource = (era.source === 'historical-basemaps')
        ? 'historical-basemaps (GPL-3.0)'
        : (era.source === 'approx-bc5000'
          ? 'historical-basemaps 5000 BCE slice reused (GPL-3.0)'
          : (p.note ? 'Scholarly approximate border (based on institutional sources)' : 'Cliopatria (CC BY 4.0)'));

      html = '' +
        '<div class="panel-kicker">' + tr('선택한 역사 경계 · ', 'Selected Historical Border · ') + escapeHtml(era.label) + ' ' + escapeHtml(era.title) + '</div>' +
        '<div class="panel-title-row">' +
          '<span class="panel-swatch" style="background:' + swatch + '"></span>' +
          '<div>' +
            '<h2 class="panel-name">' + escapeHtml(mainName) + '</h2>' +
            (subName ? '<div class="panel-en">' + escapeHtml(subName) + '</div>' : '') +
          '</div>' +
        '</div>' +
        '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' +
        (prof
          ? buildPolityProfileHtml(prof, profEn, { typeLabel: typeLabel(p.type, era.source, p.type_ko), snapshotPeriod: period, center: centerTxt, dataSource: dataSource, eraShortLabel: era.label, props: p, lat: lat, lon: lon, isClio: era.source === 'cliopatria' })
          : ('<dl class="panel-meta">' +
              '<dt>Type</dt><dd>' + escapeHtml(typeLabel(p.type, era.source, p.type_ko)) + '</dd>' +
              (era.source === 'cliopatria'
                ? buildBoundaryEventHtml(null, p, period, lat, lon)
                : ('<dt>Period</dt><dd>' + escapeHtml(period) + '</dd>')) +
              '<dt>Center</dt><dd>' + escapeHtml(centerTxt) + '</dd>' +
              '<dt>Data</dt><dd>' + escapeHtml(dataSource) + '</dd>' +
            '</dl>' +
            (desc ? '<p class="panel-desc">' + escapeHtml(desc) + '</p>' : '') +
            (era.source === 'cliopatria' ? buildPolityContextHtml(dataYear, lat, lon) : '') +
            '<div class="panel-sec-title">Sources</div>' +
            '<ul class="panel-sources">' +
              sources.map(function (s) {
                return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(s.label) + '</a></li>';
              }).join('') +
            '</ul>')) +
        '<p class="panel-note">※ Historical borders are approximate references with no legal force. Click any spot to see its latitude and longitude at the bottom left.</p>';
      openPanel(html, 'feature', mainName);
      updateHash(p.name || '');
      notifyGlobe();
      if (opts.fly) {
        var z = opts.zoom || Math.max(map.getZoom(), 4);
        flyToWrapped([lat, lon], z, { duration: 0.75 });
      }
      return;
    }

    if (era.source === 'historical-basemaps') {
      period = era.label + ' 기준';
      desc = 'historical-basemaps의 ' + era.label + ' 슬라이스에 표시된 문화권·집단 영역입니다. ' +
        '이 자료는 작업 중인 데이터로, 경계는 학술적 추정을 단순화한 근사값입니다.';
      if (precisionLabel(p.precision)) desc += ' (경계 정밀도: ' + precisionLabel(p.precision) + ')';
      sources.push(SOURCE_HB);
    } else if (era.source === 'approx-bc5000') {
      period = '근접 기준 시점: 기원전 5,000년';
      desc = '별도 경계 자료가 없는 시대라 기원전 5,000년(신석기) historical-basemaps 슬라이스를 참고용으로 표시합니다. ' +
        '경계는 학술적 추정을 단순화한 근사값이며, 지금 보고 있는 시대의 실제 경계와 다릅니다.';
      sources.push(SOURCE_HB);
    } else if (p.note) {
      // 학술 근사 경계 등 직접 작성한 메모·출처가 있는 피처 (예: 고조선 기원전 600~200년)
      period = fmtYear(p.from) + ' ~ ' + fmtYear(p.to);
      desc = p.note;
      if (Array.isArray(p.sources) && p.sources.length) {
        sources = p.sources.slice();
      } else {
        sources.push(SOURCE_CLIO);
        sources.push(SOURCE_CLIO.paper);
      }
    } else {
      period = fmtYear(p.from) + ' ~ ' + fmtYear(p.to);
      desc = '';
      sources.push(SOURCE_CLIO);
      sources.push(SOURCE_CLIO.paper);
    }

    html = '' +
      '<div class="panel-kicker">선택한 역사 경계 · ' + escapeHtml(era.label) + ' ' + escapeHtml(era.title) + '</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch" style="background:' + swatch + '"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(koName || '이름 없는 영역') + '</h2>' +
          (enName && enName !== koName ? '<div class="panel-en">' + escapeHtml(enName) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' +
      (prof
        ? buildPolityProfileHtml(prof, profEn, {
            typeLabel: typeLabel(p.type, era.source, p.type_ko),
            snapshotPeriod: period,
            center: centerTxt,
            dataSource: (era.source === 'historical-basemaps' ? 'historical-basemaps (GPL-3.0)' : (era.source === 'approx-bc5000' ? 'historical-basemaps 기원전 5,000년 슬라이스 재사용 (GPL-3.0)' : (p.note ? '학술 근사 경계 (기관 자료 기반)' : 'Cliopatria (CC BY 4.0)'))),
            eraShortLabel: era.label,
            props: p, lat: lat, lon: lon, isClio: era.source === 'cliopatria'
          })
        : ('<dl class="panel-meta">' +
            '<dt>유형</dt><dd>' + escapeHtml(typeLabel(p.type, era.source, p.type_ko)) + '</dd>' +
            (era.source === 'cliopatria'
              ? buildBoundaryEventHtml(null, p, period, lat, lon)
              : ('<dt>존속 기간</dt><dd>' + escapeHtml(period) + '</dd>')) +
            '<dt>중심 좌표</dt><dd>' + escapeHtml(centerTxt) + '</dd>' +
            '<dt>데이터</dt><dd>' + (era.source === 'historical-basemaps' ? 'historical-basemaps (GPL-3.0)' : (era.source === 'approx-bc5000' ? 'historical-basemaps 기원전 5,000년 슬라이스 재사용 (GPL-3.0)' : (p.note ? '학술 근사 경계 (기관 자료 기반)' : 'Cliopatria (CC BY 4.0)'))) + '</dd>' +
          '</dl>' +
          (desc ? '<p class="panel-desc">' + escapeHtml(desc) + '</p>' : '') +
          (era.source === 'cliopatria' ? buildPolityContextHtml(dataYear, lat, lon) : '') +
          '<div class="panel-sec-title">출처</div>' +
          '<ul class="panel-sources">' +
            sources.map(function (s) {
              return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(s.label) + '</a></li>';
            }).join('') +
          '</ul>')) +
      '<p class="panel-note">※ 역사 경계는 참고용 근사값이며 법적 효력이 없습니다. 위치를 클릭하면 그 지점의 위도·경도를 왼쪽 아래에 표시합니다.</p>';

    openPanel(html, 'feature', koName || '이름 없는 영역');
    updateHash(p.name || '');
    notifyGlobe();

    if (opts.fly) {
      var zk = opts.zoom || Math.max(map.getZoom(), 4);
      flyToWrapped([lat, lon], zk, { duration: 0.75 });
    }
  }

  function showMarkerPanel(m) {
    var idx = getEraIndexByYear(m.year);
    var era = idx >= 0 ? state.eras[idx] : null;
    var enMode = isEn();
    var mEn = enMode && state.en && state.en.markers && state.en.markers.by_id ? state.en.markers.by_id[m.id] : null;
    var mainName = enMode ? markerEnName(m) : m.name;
    var subName = enMode ? m.name : m.en;
    var descText = (mEn && mEn.desc) || m.desc;
    var labelsEn = (mEn && mEn.source_labels) || [];
    var eraText = era ? (isEn() && enEra(era.year) ? formatEnYear(era.year) + ' (' + (enEra(era.year).title || '') + ')' : escapeHtml(era.label) + ' (' + escapeHtml(era.title) + ')') : '—';
    var basemapHint;
    if (state.basemap === 'terrain') {
      basemapHint = tr('<div class="panel-basemap-hint">이 지역의 빙하기 해안선·육교는 <strong>빙하기 해안선 지도</strong>에서 더 잘 보입니다. <button type="button" class="link-btn" id="panel-switch-ice">빙하기 해안선 지도로 보기</button></div>',
        '<div class="panel-basemap-hint">The Ice Age coastline and land bridges of this region are clearer on the <strong>Ice Age coastline map</strong>. <button type="button" class="link-btn" id="panel-switch-ice">View on the Ice Age Coast map</button></div>');
    } else {
      basemapHint = tr('<div class="panel-basemap-hint is-ice">지금 배경: <strong>빙하기 해안선 지도</strong></div>', '<div class="panel-basemap-hint is-ice">Current background: <strong>Ice Age coastline map</strong></div>');
    }
    var html = '' +
      '<div class="panel-kicker">' + tr('빙하기·고대 핵심 지역', 'Ice Age &amp; Ancient Key Site') + '</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch" style="background:#d97706"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(mainName) + '</h2>' +
          (subName && subName !== mainName ? '<div class="panel-en">' + escapeHtml(subName) + '</div>' : '') +
        '</div>' +
      '</div>' +
      (era ? '<span class="panel-era">' + (isEn() ? escapeHtml(formatEnYear(era.year)) + (enEra(era.year) && enEra(era.year).title ? ' · ' + escapeHtml(enEra(era.year).title) : '') : escapeHtml(era.label) + ' · ' + escapeHtml(era.title)) + '</span>' : '') +
      '<dl class="panel-meta">' +
        '<dt>' + tr('위치', 'Location') + '</dt><dd>' + escapeHtml(fmtLatLon(m.lat, m.lon)) + '</dd>' +
        '<dt>' + tr('보는 시대', 'Viewing era') + '</dt><dd>' + eraText + '</dd>' +
      '</dl>' +
      '<p class="panel-desc">' + escapeHtml(descText) + '</p>' +
      '<div class="panel-sec-title">' + tr('학술 출처', 'Academic sources') + '</div>' +
      '<ul class="panel-sources">' +
        m.sources.map(function (s, i) {
          var lab = (enMode && labelsEn[i]) || s.label;
          return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(lab) + '</a></li>';
        }).join('') +
      '</ul>' +
      '<p class="panel-note">' + tr('※ 수치와 연대는 각 출처 페이지에 적힌 내용을 요약한 것입니다. 해수면·해안선 복원은 연구마다 차이가 있습니다.', '※ Figures and dates summarize what each source page states. Sea-level and coastline reconstructions vary between studies.') + '</p>' +
      basemapHint;
    openPanel(html, 'marker', mainName);
    var swBtn = document.getElementById('panel-switch-ice');
    if (swBtn) {
      swBtn.addEventListener('click', function () { setBasemap('ice', { toast: true }); });
    }
    updateHash('');
  }

  function ensureBordersVisible() {
    if (!state.showBorders) {
      state.showBorders = true;
      els.toggleBorders.checked = true;
      if (state.sliceLayer) polygonLayer.addLayer(state.sliceLayer);
    }
  }

  function ensureMarkersVisible() {
    if (!state.showMarkers) {
      state.showMarkers = true;
      els.toggleMarkers.checked = true;
      markerLayer.addTo(map);
    }
  }

  /* ---------------- 검색 ---------------- */
  function cityCountryEnFor(id) {
    if (!state._countryEn) {
      state._countryEn = {};
      var by = (state.cities && state.cities.by_year) || {};
      Object.keys(by).forEach(function (y) {
        (by[y] || []).forEach(function (c) {
          if (c.id && c.country_en && !state._countryEn[c.id]) state._countryEn[c.id] = c.country_en;
        });
      });
    }
    return (id && state._countryEn[id]) || '';
  }

  function typeShortEn(raw) {
    var t = String(raw || '').trim();
    var m = {
      'POLITY': 'Polity',
      'RELATION': 'Relation',
      'culture': 'Cultural region',
      'state society': 'State society',
      'kingdoms': 'Kingdom',
      'complex farming society / chiefdom': 'Complex farming society / chiefdom',
      'Hunter-Foragers': 'Hunter-gatherer group',
      'hunter-gatherers': 'Hunter-gatherer group'
    };
    return m[t] || t;
  }

  function firstSeenLabel(fy) {
    return isEn() ? ('First seen: ' + formatEnYear(fy)) : ('첫 등장: ' + formatKoreanYear(fy));
  }

  function buildSearchBase() {
    var items = [];
    var nameKeys = {};
    var nameGroups = {};
    var cityGroups = {};
    var enMode = isEn();
    state.searchIndex.forEach(function (n) {
      if (n.kind === 'city') {
        // 같은 도시가 여러 시대에 중복 수록되어 있어도 검색 결과에는 도시당 한 줄로 묶는다.
        var gid = n.id || (n.ko + '|' + n.en);
        var g = cityGroups[gid];
        if (!g) {
          var profEn = enMode ? profileEnFor(n.id) : null;
          var countryEn = enMode ? cityCountryEnFor(n.id) : '';
          g = cityGroups[gid] = {
            kind: 'city',
            main: enMode ? n.en : n.ko,
            sub: enMode
              ? ((countryEn ? countryEn + ' · ' : '') + 'Major city')
              : n.en + ' · ' + (n.country_ko || '') + ' · 주요 도시',
            tag: enMode ? 'Major city' : '주요 도시',
            citySummary: (enMode && profEn && profEn.summary) ? profEn.summary : (n.summary || ''),
            keys: [],
            keySeen: {},
            data: { id: n.id || '', ko: n.ko, en: n.en, country_ko: n.country_ko || '', years: [], aliases: n.aliases || [], extra: false }
          };
          items.push(g);
        }
        g.data.years.push(n.year);
        var extraKeys = (n.keys || []).concat(n.aliases || [], [n.ko, n.en, n.country_ko || '']);
        extraKeys.forEach(function (k) {
          if (!k) return;
          var kl = String(k).toLowerCase();
          if (!g.keySeen[kl]) { g.keySeen[kl] = true; g.keys.push(kl); }
        });
        return;
      }
      nameKeys[n.ko + '|' + n.en + '|' + n.year] = true;
      var gkey = n.ko + '|' + n.en;
      var ng = nameGroups[gkey];
      if (!ng) {
        ng = nameGroups[gkey] = {
          kind: 'name',
          main: enMode ? n.en : n.ko,
          sub: '',
          tag: enMode ? 'Jump to era' : '시대 이동',
          keys: [],
          keySeen: {},
          data: { ko: n.ko, en: n.en, type: n.type || '', type_ko: n.type_ko || '', years: [], year: n.year, firstYear: n.year }
        };
        items.push(ng);
      }
      ng.data.years.push(n.year);
      if (n.year < ng.data.firstYear) ng.data.firstYear = n.year;
      [n.ko, n.en, n.type_ko || ''].forEach(function (k) {
        if (!k) return;
        var kl = String(k).toLowerCase();
        if (!ng.keySeen[kl]) { ng.keySeen[kl] = true; ng.keys.push(kl); }
      });
    });
    // 같은 이름·정치체의 여러 시대 항목을 하나로 묶고 '첫 등장' 연도를 표시한다.
    Object.keys(nameGroups).forEach(function (gk) {
      var ng = nameGroups[gk];
      var fy = ng.data.firstYear;
      ng.data.year = fy;
      ng.firstYear = fy;
      ng.firstLabel = firstSeenLabel(fy);
      ng.sub = enMode
        ? (ng.data.ko + (ng.data.type ? ' · ' + typeShortEn(ng.data.type) : ''))
        : (ng.data.en + (ng.data.type_ko ? ' · ' + ng.data.type_ko : ''));
    });
    // 시대별 상위 5개 도시 자료에 없는 참고 도시(서울·평양·개성·경주 등)도 검색 가능
    state.extraCities.forEach(function (p) {
      var keys = [], seen = {};
      function addKey(k) {
        if (!k) return;
        var kl = String(k).toLowerCase();
        if (!seen[kl]) { seen[kl] = true; keys.push(kl); }
      }
      (p.aliases || []).concat([p.ko, p.en]).forEach(addKey);
      (p.name_history || []).forEach(function (h) { historyNameTokens(h.name).forEach(addKey); });
      var profEn = enMode ? profileEnFor(p.id) : null;
      items.push({
        kind: 'city',
        main: enMode ? p.en : p.ko,
        sub: enMode ? (p.ko + ' · Reference city (no map marker)') : (p.en + ' · 참고 도시 (지도 마커 없음)'),
        tag: enMode ? 'Reference city' : '참고 도시',
        citySummary: (enMode && profEn && profEn.summary) ? profEn.summary : (p.summary || ''),
        keys: keys,
        data: { id: p.id, ko: p.ko, en: p.en, country_ko: '', years: [], aliases: p.aliases || [], extra: true, profile: p }
      });
    });
    // 선사·초기 신석기 유적지도 검색: 이름·영문명·별칭(공백 무시)으로 첫 표시 연도로 이동
    (state.archaeoSites || []).forEach(function (s) {
      var sEn = enMode ? archaeoSiteEnFor(s.id) : null;
      var keys = [], seen = {};
      function addKey(k) {
        if (!k) return;
        var kl = String(k).toLowerCase().trim();
        if (!kl) return;
        if (!seen[kl]) { seen[kl] = true; keys.push(kl); }
        var compact = kl.replace(/\s+/g, '');
        if (compact && !seen[compact]) { seen[compact] = true; keys.push(compact); }
      }
      (s.aliases || []).concat([s.name, s.en]).forEach(addKey);
      var fy = Math.max(MIN_YEAR, s.from != null ? s.from : MIN_YEAR);
      items.push({
        kind: 'site',
        main: enMode ? ((sEn && sEn.name) || s.en) : s.name,
        sub: enMode
          ? (s.name + ' · ' + ((sEn && sEn.type) || s.type) + ' · ' + ((sEn && sEn.location) || s.location))
          : (s.en + ' · ' + s.type + ' · ' + s.location),
        tag: enMode ? 'Prehistoric site' : '선사 유적',
        firstLabel: firstSeenLabel(fy),
        keys: keys,
        data: s
      });
    });
    state.aliases.forEach(function (a) {
      // name_ko 검색 결과와 완전히 같은 별칭은 중복 줄을 만들지 않음
      if (nameKeys[a.ko + '|' + a.en + '|' + a.year]) return;
      var idx = getEraIndexByYear(a.year);
      var era = idx >= 0 ? state.eras[idx] : null;
      var eraEn = era && enMode ? enEra(era.year) : null;
      items.push({
        kind: 'alias',
        main: enMode ? a.en : a.ko,
        sub: enMode
          ? (a.ko + (era ? ' · ' + (eraEn ? eraEn.label + (eraEn.title ? ' · ' + eraEn.title : '') : era.label + ' · ' + era.title) : ''))
          : (a.en + (era ? ' · ' + era.label + ' · ' + era.title : '')),
        tag: enMode ? 'Alias' : '별칭',
        firstLabel: firstSeenLabel(firstYearForAlias(a)),
        keys: [a.ko.toLowerCase(), a.en.toLowerCase()],
        data: a
      });
    });
    state.markers.forEach(function (m) {
      var idx = getEraIndexByYear(m.year);
      var era = idx >= 0 ? state.eras[idx] : null;
      var eraEn = era && enMode ? enEra(era.year) : null;
      var mEnName = markerEnName(m);
      items.push({
        kind: 'marker',
        main: enMode ? mEnName : m.name,
        sub: enMode
          ? (m.name + ' · Ice Age & ancient site' + (era ? ' · ' + (eraEn ? eraEn.label : era.label) : ''))
          : (m.en + ' · 빙하기·고대 지역' + (era ? ' · ' + era.label : '')),
        tag: enMode ? 'Region pin' : '지역 핀',
        keys: [m.name.toLowerCase(), m.en.toLowerCase(), mEnName.toLowerCase()],
        data: m
      });
    });
    state.searchBase = items;
  }

  function scoreItem(q, main, keys) {
    var m = main.toLowerCase();
    if (m === q) return 0;
    if (m.indexOf(q) === 0) return 1;
    if (m.indexOf(q) > 0) return 2;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === q) return 0;
      if (k.indexOf(q) === 0) return 3;
      if (k.indexOf(q) > 0) return 4;
    }
    return -1;
  }

  function aliasForDisplay(item, q) {
    var al = (item.data && item.data.aliases) || [];
    for (var i = 0; i < al.length; i++) {
      var a = String(al[i]);
      if (a.toLowerCase() === q) {
        var ml = String(item.main).toLowerCase();
        var el = String(item.data && item.data.en || '').toLowerCase();
        if (a.toLowerCase() === ml || a.toLowerCase() === el) return null;
        return a;
      }
    }
    return null;
  }

  function matchedKeyFor(keys, q) {
    var sub = null;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k === q) return k;
      if (!sub && k.indexOf(q) >= 0) sub = k;
    }
    return sub;
  }

  function runSearch(q) {
    q = q.trim().toLowerCase();
    state.searchActive = -1;
    if (!q) {
      closeSearch();
      return;
    }
    var results = [];
    var era = state.viewEra || state.eras[state.eraIndex];
    state.searchBase.forEach(function (item) {
      var sc = scoreItem(q, item.main, item.keys);
      if (sc < 0) return;
      var it = item;
      var alias = null;
      if (item.kind === 'city') {
        alias = aliasForDisplay(item, q);
        if (!alias) {
          var mk = matchedKeyFor(item.keys, q);
          if (mk && mk !== String(item.main).toLowerCase() && mk !== String(item.data.en || '').toLowerCase()) alias = mk;
        }
        if (item.data.extra) sc += 0.15;   // 같은 점수면 지도에 있는 도시를 먼저
        var prof = item.data.profile || (item.data.id ? state.cityProfiles[item.data.id] : null);
        var fy = firstAppearanceYear(prof, q, item.data.years);
        it = {
          kind: 'city', main: item.main, sub: item.sub, tag: item.tag,
          citySummary: item.citySummary, keys: item.keys, data: item.data, alias: alias, query: q,
          firstLabel: firstSeenLabel(fy)
        };
      } else if (item.kind === 'name') {
        var inEra = !!(era && item.data.year === era.year);
        if (inEra) sc -= 0.25;
        it = {
          kind: item.kind, main: item.main, sub: item.sub,
          tag: inEra ? tr('지금 시대', 'Current era') : tr('시대 이동', 'Jump to era'), keys: item.keys, data: item.data,
          firstLabel: item.firstLabel
        };
      } else if (item.kind === 'site') {
        // 유적 이름·별칭이 정확히 일치하면 같은 동네의 주요 도시 결과보다 유적 카드를 먼저 보여 줍니다.
        if (String(item.main).toLowerCase() === q || item.keys.indexOf(q) >= 0) sc = -0.35;
        else if (item.data.from <= state.currentYear && state.currentYear <= item.data.to) sc -= 0.2;
      } else if (item.kind === 'alias' && era && item.data.year === era.year) {
        sc -= 0.1;
      }
      results.push({ score: sc, item: it });
    });

    results.sort(function (a, b) {
      if (a.score !== b.score) return a.score - b.score;
      return String(a.item.main).length - String(b.item.main).length;
    });

    // dedupe by kind + main + sub
    var seen = {};
    var out = [];
    for (var i = 0; i < results.length && out.length < 16; i++) {
      var it = results[i].item;
      var key = it.kind + '|' + it.main + '|' + it.sub;
      if (seen[key]) continue;
      seen[key] = true;
      out.push(it);
    }
    state.searchItems = out;
    renderSearchResults(q);
  }

  function prettyAlias(a) {
    var s = String(a == null ? '' : a);
    if (isEn() && /^[a-z][a-z0-9'\- ]+$/.test(s)) {
      return s.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); });
    }
    return s;
  }

  function renderSearchResults(q) {
    if (!state.searchItems.length) {
      els.searchResults.innerHTML = '<li class="search-empty">' + (isEn()
        ? ('No regions, countries or eras match “' + escapeHtml(q) + '”. Try another name (e.g. Luoyang, Chang’an, Gojoseon, Rome).')
        : ('‘' + escapeHtml(q) + '’에 맞는 지역·국가·시대가 없습니다. 다른 이름(예: 낙양, 장안, 고조선, 로마)으로 검색해 보세요.')) + '</li>';
      els.searchResults.hidden = false;
      els.searchInput.setAttribute('aria-expanded', 'true');
      return;
    }
    els.searchResults.innerHTML = state.searchItems.map(function (it, i) {
      var mainHtml = escapeHtml(it.main);
      if (it.alias) mainHtml += ' <span class="res-alias">(' + escapeHtml(prettyAlias(it.alias)) + ')</span>';
      return '<li class="search-item' + (i === state.searchActive ? ' active' : '') + '" role="option" data-idx="' + i + '">' +
        '<span class="res-main">' + mainHtml + '<em class="res-tag">' + escapeHtml(it.tag) + '</em>' +
          (it.firstLabel ? '<em class="res-first">' + escapeHtml(it.firstLabel) + '</em>' : '') + '</span>' +
        '<span class="res-sub">' + escapeHtml(it.sub) + '</span>' +
        (it.citySummary ? '<span class="res-hist">' + tr('🏛 시대별: ', '🏛 History: ') + escapeHtml(it.citySummary) + '</span>' : '') +
      '</li>';
    }).join('');
    els.searchResults.hidden = false;
    els.searchInput.setAttribute('aria-expanded', 'true');
  }

  function closeSearch() {
    els.searchResults.hidden = true;
    els.searchResults.innerHTML = '';
    els.searchInput.setAttribute('aria-expanded', 'false');
    state.searchItems = [];
    state.searchActive = -1;
  }

  function handleSearchSelect(item) {
    if (!item) return;
    closeSearch();
    els.searchInput.value = item.kind === 'feature' ? item.main : item.main;
    els.searchInput.blur();
    if (item.kind === 'alias') {
      goToAlias(item.data);
    } else if (item.kind === 'marker') {
      goToMarker(item.data);
    } else if (item.kind === 'site') {
      goToSite(item.data);
    } else if (item.kind === 'city') {
      if (item.data && item.data.extra) goToCitySearch(item.data, item.query || item.main);
      else goToCitySearch(item.data, item.query || item.alias || item.main);
    } else if (item.kind === 'name') {
      goToName(item.data);
    } else if (item.kind === 'feature') {
      selectFeature(item.data, item.data.feature, { fly: true, zoom: Math.max(map.getZoom(), 4.5) });
    }
  }

  function goToName(n) {
    // 첫 등장 연도로 이동(연속 연도일 수 있음) 후 그 슬라이스에서 이름이 맞는 경계를 고른다.
    return setCurrentYear(n.year).then(function () {
      var layer = null;
      for (var i = 0; i < state.layers.length; i++) {
        var f = state.layers[i].feature;
        if (f && f.properties && (f.properties.name === n.en || (n.ko && f.properties.name_ko === n.ko))) { layer = state.layers[i]; break; }
      }
      if (layer) {
        selectFeature(layer, layer.feature, { fly: true, zoom: Math.max(map.getZoom(), 4.5) });
      } else {
        toast(tr('‘' + n.ko + '’ 경계를 이 시대에서 찾지 못했습니다.', 'No border for “' + n.en + '” was found in this era.'));
      }
    });
  }

  function goToAlias(a) {
    // 별칭이 가리키는 정치체가 search_index.json에 처음 등장하는 연도로 이동
    return setCurrentYear(firstYearForAlias(a)).then(function () {
      var layer = null;
      for (var i = 0; i < state.layers.length; i++) {
        var f = state.layers[i].feature;
        if (f && f.properties && (f.properties.name === a.en || (a.ko && f.properties.name_ko === a.ko))) { layer = state.layers[i]; break; }
      }
      if (layer) {
        selectFeature(layer, layer.feature, { fly: true, zoom: a.zoom });
      } else {
        ensureBordersVisible();
        flyToWrapped([a.lat, a.lon], a.zoom, { duration: 0.75 });
        var era = state.viewEra || state.eras[state.eraIndex];
        openPanel('' +
          '<div class="panel-kicker">' + tr('검색 결과 · ', 'Search Result · ') + escapeHtml(era.label) + ' ' + escapeHtml(era.title) + '</div>' +
          '<div class="panel-title-row"><span class="panel-swatch" style="background:#d97706"></span><div><h2 class="panel-name">' + escapeHtml(isEn() ? a.en : a.ko) + '</h2><div class="panel-en">' + escapeHtml(isEn() ? a.ko : a.en) + '</div></div></div>' +
          '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' +
          '<dl class="panel-meta"><dt>' + tr('중심 좌표', 'Center') + '</dt><dd>' + escapeHtml(fmtLatLon(a.lat, a.lon)) + '</dd></dl>' +
          '<p class="panel-desc">' + tr('이 시대 슬라이스에서 ‘' + escapeHtml(a.en) + '’ 경계를 찾지 못했습니다. 대략적인 위치로 이동했습니다.', 'No border for “' + escapeHtml(a.en) + '” was found in this era’s slice. Moved to its approximate location.') + '</p>', 'alias', isEn() ? a.en : a.ko);
      }
    });
  }

  function goToSite(s) {
    if (!s) return;
    // 첫 표시 연도(100년 시간축 이전은 빙하기 극대기로 클램프)로 이동한 뒤 그 유적 카드를 엽니다.
    var target = clampYear(Math.max(MIN_YEAR, s.from != null ? s.from : MIN_YEAR));
    return setCurrentYear(target).then(function () {
      ensureArchaeoSitesVisible();
      setActiveSite(s.id);
      flyToWrapped([s.lat, s.lon], s.zoom || 5, { duration: 0.8 });
      showArchaeoSitePanel(s);
    });
  }

  function goToMarker(m) {
    var idx = getEraIndexByYear(m.year);
    var p = idx >= 0 ? setEra(idx) : Promise.resolve();
    return p.then(function () {
      ensureMarkersVisible();
      setActiveMarker(m.id);
      flyToWrapped([m.lat, m.lon], m.zoom, { duration: 0.8 });
      showMarkerPanel(m);
    });
  }

  // 검색어가 쓰이던 시기(시대별 도시명 이력)에 맞춰 이동할 시대를 고른다.
  function tokenMatchScore(q, token) {
    var a = String(token == null ? '' : token).toLowerCase().trim();
    if (!a) return 0;
    if (a === q) return 3;
    if (q.length >= 2 && a.indexOf(q) >= 0) return 2;
    return 0;
  }

  // 괄호 안 표기·공백을 뺀 비교용 이름 (예: '낙양(洛陽)' → '낙양')
  function normName(s) {
    return String(s == null ? '' : s).replace(/\([^)]*\)/g, '').replace(/\s+/g, '').toLowerCase();
  }

  function matchedHistoryFor(profile, q) {
    var matched = [];
    if (!profile || !profile.name_history) return matched;
    var qn = normName(q);
    profile.name_history.forEach(function (h, i) {
      var name = String(h.name || '');
      var primary = name.split(' (')[0].trim();
      var segs = primary.split(/\s*·\s*/);
      var sc = 0;
      // 1순위: 괄호 앞 대표 이름(또는 · 로 나눈 이름 조각)이 검색어와 일치
      if (primary.toLowerCase() === q || (qn && normName(primary) === qn)) sc = 4;
      else {
        for (var si = 0; si < segs.length; si++) {
          if (segs[si].trim().toLowerCase() === q || (qn && normName(segs[si]) === qn)) { sc = 4; break; }
        }
      }
      if (!sc) {
        historyNameTokens(name).forEach(function (t) {
          var tl = String(t == null ? '' : t).toLowerCase().trim();
          if (!tl) return;
          if (tl === q || (qn && normName(tl) === qn)) sc = Math.max(sc, 3);
          else if (tokenMatchScore(q, t) === 2 || (qn.length >= 2 && normName(tl).indexOf(qn) >= 0)) sc = Math.max(sc, 2);
        });
      }
      if (sc >= 2) matched.push({ i: i, h: h, sc: sc });
    });
    matched.sort(function (a, b) { return b.sc - a.sc || a.i - b.i; });
    return matched;
  }

  // 도시의 대표·현대 이름인지 (예: 서울·평양·뤄양) — 옛 이름 검색과 구분
  function isRepresentativeName(profile, q) {
    if (!profile) return false;
    var qn = normName(q);
    if (!qn) return false;
    return qn === normName(profile.ko) || qn === normName(profile.en) || (profile.id && qn === String(profile.id).toLowerCase());
  }

  // 검색어가 도시의 name_history에서 처음 나타나는 연도.
  // 옛 이름(예: 왕검성·낙양)은 그 이름이 일치하는 가장 이른 행의 from,
  // 대표/현대 이름(예: 서울·평양)이거나 일치하는 이름이 없으면 name_history의 가장 이른 from
  // (또는 cities.json의 가장 이른 연도)을 연속 연도로 돌려줍니다.
  function firstAppearanceYear(profile, q, years) {
    var ql = String(q || '').toLowerCase().trim();
    if (profile && profile.name_history && profile.name_history.length) {
      var matched = isRepresentativeName(profile, ql) ? [] : matchedHistoryFor(profile, ql);
      var pool = matched.length ? matched : profile.name_history.map(function (h, i) { return { i: i, h: h, sc: 0 }; });
      var best = null;
      pool.forEach(function (m) {
        var f = m.h && m.h.from;
        if (f == null || isNaN(Number(f))) return;
        if (best == null || Number(f) < best) best = Number(f);
      });
      if (best != null) return clampSearchYear(best);
    }
    if (years && years.length) {
      var ys = years.map(Number).filter(function (v) { return !isNaN(v); });
      if (ys.length) return clampSearchYear(Math.min.apply(null, ys));
    }
    return MIN_YEAR;
  }

  // 별칭(정치체)이 search_index.json에 처음 등장하는 연도
  function firstYearForAlias(a) {
    var best = null;
    state.searchIndex.forEach(function (n) {
      if (n.kind === 'city') return;
      if (n.ko === a.ko && n.en === a.en) { if (best == null || n.year < best) best = n.year; }
    });
    if (best == null) {
      state.searchIndex.forEach(function (n) {
        if (n.kind === 'city') return;
        if (n.en === a.en) { if (best == null || n.year < best) best = n.year; }
      });
    }
    if (best == null) best = a.year;
    return clampSearchYear(best);
  }

  function goToCitySearch(data, q) {
    var ql = String(q || '').toLowerCase().trim();
    if (data.extra && data.profile) {
      var p = data.profile;
      // 왕검성처럼 옛 이름으로 검색하면 그 이름이 처음 등장한 연도(고조선 전승 시기)로 이동합니다.
      var target = firstAppearanceYear(p, ql, null);
      return setCurrentYear(target).then(function () {
        flyToWrapped([p.lat, p.lon], p.zoom || 4.5, { duration: 0.8 });
        showExtraCityPanel(p);
      });
    }
    var prof = state.cityProfiles[data.id] || null;
    var year = firstAppearanceYear(prof, ql, data.years);
    return setCurrentYear(year).then(function () {
      ensureCitiesVisible();
      var era = state.viewEra || state.eras[state.eraIndex];
      if (!era) return;
      // 근접 기준 연도의 도시 목록에 없으면(예: 25년 → 기원후 1년 슬라이스에 낙양 없음),
      // 검색 결과가 가진 도시 연도 중 가장 가까운 연도의 목록에서 이 도시를 찾습니다.
      var cityYear = era.cities_year != null ? era.cities_year : era.year;
      var tried = {};
      var candYears = [cityYear];
      (data.years || []).forEach(function (y) { candYears.push(Number(y)); });
      candYears = candYears.filter(function (y, i) { return !isNaN(y) && candYears.indexOf(y) === i; }).sort(function (a, b) {
        return Math.abs(a - year) - Math.abs(b - year);
      });
      var full = null;
      for (var ci = 0; ci < candYears.length && !full; ci++) {
        if (tried[String(candYears[ci])]) continue;
        tried[String(candYears[ci])] = true;
        var list = (state.cities.by_year && state.cities.by_year[String(candYears[ci])]) || [];
        for (var i = 0; i < list.length; i++) {
          if ((data.id && list[i].id === data.id) || (list[i].ko === data.ko && list[i].en === data.en)) { full = list[i]; break; }
        }
      }
      if (!full) return;
      flyToWrapped([full.lat, full.lon], 4.5, { duration: 0.8 });
      selectCity(full, era);
    });
  }

  function goToCity(c) {
    var idx = getEraIndexByYear(c.year);
    var p = idx >= 0 ? setEra(idx) : Promise.resolve();
    return p.then(function () {
      ensureCitiesVisible();
      var era = state.viewEra || state.eras[state.eraIndex];
      if (!era) return;
      flyToWrapped([c.lat, c.lon], 4.5, { duration: 0.8 });
      var list = (state.cities.by_year && state.cities.by_year[String(c.year)]) || [];
      var full = null;
      for (var i = 0; i < list.length; i++) {
        if ((c.id && list[i].id === c.id) || (list[i].ko === c.ko && list[i].en === c.en)) { full = list[i]; break; }
      }
      selectCity(full || c, era);
    });
  }

  /* ---------------- 해시 ---------------- */
  function updateHash(featureName) {
    if (!state.viewEra) return;
    var parts = ['y=' + state.currentYear];
    var name = featureName !== undefined ? featureName : (state.selectedLayer && state.selectedLayer.feature && state.selectedLayer.feature.properties.name);
    if (name) parts.push('p=' + encodeURIComponent(name));
    try {
      history.replaceState(null, '', '#' + parts.join('&'));
    } catch (e) { /* ignore */ }
  }

  function readHash() {
    var raw = (location.hash || '').replace(/^#/, '');
    var out = { year: null, name: '' };
    if (!raw) return out;
    raw.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 0) return;
      var k = kv.slice(0, i);
      var v = decodeURIComponent(kv.slice(i + 1));
      if (k === 'y' && v !== '' && !isNaN(Number(v))) out.year = Number(v);
      if (k === 'p') out.name = v;
    });
    return out;
  }

  /* ---------------- 보기 모드: 2D 지도 | 3D 지구본 (lazy-load) ---------------- */
  function updateViewUI() {
    var is3d = state.viewMode === '3d';
    if (els.view2d) {
      els.view2d.classList.toggle('active', !is3d);
      els.view2d.setAttribute('aria-pressed', !is3d ? 'true' : 'false');
    }
    if (els.view3d) {
      els.view3d.classList.toggle('active', is3d);
      els.view3d.setAttribute('aria-pressed', is3d ? 'true' : 'false');
    }
    document.body.classList.toggle('view-3d', is3d);
  }

  function updateGlobeAttr() {
    if (!els.globeAttr) return;
    var clio = '<a href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noopener">Cliopatria</a> (CC BY 4.0)';
    var hb = '<a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noopener">historical-basemaps</a> (GPL-3.0)';
    els.globeAttr.innerHTML = isEn()
      ? ('3D globe: Three.js r128 (MIT) · 4096×2048 texture from tiles z=2 · Borders: ' + clio + ' · ' + hb)
      : ('3D 지구본: Three.js r128 (MIT) · 타일 z=2 기반 4096×2048 텍스처 · 경계: ' + clio + ' · ' + hb);
  }

  function updateGlobeMsg(kind) {
    if (!els.globeMsg) return;
    if (!kind || kind === 'hide') {
      els.globeMsg.hidden = true;
      els.globeMsg.textContent = '';
      els.globeMsg.classList.remove('is-error');
      return;
    }
    if (kind === 'loading') {
      els.globeMsg.textContent = tr('3D 지구본 불러오는 중…', 'Loading 3D globe…');
      els.globeMsg.classList.remove('is-error');
      els.globeMsg.hidden = false;
    } else if (kind === 'error') {
      els.globeMsg.textContent = tr('3D 지구본을 표시하지 못했습니다.', 'Could not display the 3D globe.');
      els.globeMsg.classList.add('is-error');
      els.globeMsg.hidden = false;
    }
  }

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('script load failed: ' + src)); };
      document.head.appendChild(s);
    });
  }

  function ensureGlobeLibs() {
    if (window.AtlasGlobe) return Promise.resolve(window.AtlasGlobe);
    if (globe.loading) return globe.loading;
    globe.loading = loadScriptOnce('assets/three/three.min.js')
      .then(function () { return loadScriptOnce('globe3d.js?v=20261230b'); })
      .then(function () {
        if (!window.AtlasGlobe) throw new Error('AtlasGlobe missing');
        return window.AtlasGlobe;
      })
      .catch(function (err) {
        globe.loading = null;
        throw err;
      });
    return globe.loading;
  }

  // 3D 지구본에 넘기는 현재 장면 스냅샷 (경계·도시·마커·선택 상태)
  function makeGlobeScene() {
    var era = state.viewEra || state.eras[state.eraIndex];
    var slice = (era && era.file && state.sliceCache[era.file]) || null;
    var cityYear = era ? (era.cities_year != null ? era.cities_year : era.year) : null;
    var cityList = (cityYear != null && state.cities && state.cities.by_year && state.cities.by_year[String(cityYear)]) || [];
    var selectedProps = (state.selectedLayer && state.selectedLayer.feature) ? state.selectedLayer.feature.properties : null;
    return {
      basemap: state.basemap,
      lang: state.lang,
      showBorders: state.showBorders,
      showCities: state.showCities,
      showMarkers: state.showMarkers,
      slice: slice,
      selectedProps: selectedProps,
      cities: cityList.map(function (c) {
        return {
          lat: c.lat, lon: c.lon,
          name: cityDisplayName(c),
          active: !!era && cityKey(c, era.year) === state.selectedCityKey,
          ref: c
        };
      }),
      sites: (state.archaeoItems || []).map(function (it) {
        var s = it.site;
        return { lat: s.lat, lon: s.lon, name: archaeoDisplayName(s), active: s.id === state.selectedSiteId, ref: s };
      }),
      capitals: (state.capitalItems || []).map(function (it) {
        return {
          lat: it.cap.lat, lon: it.cap.lon,
          name: capitalName(it.cap, it.idx),
          active: it.idx === state.selectedCapitalId,
          ref: it.idx
        };
      }),
      markers: state.markers.map(function (m) {
        return { lat: m.lat, lon: m.lon, name: markerDisplayName(m), active: m.id === state.selectedMarkerId, ref: m };
      })
    };
  }

  function notifyGlobe() {
    if (state.viewMode !== '3d' || !globe.inst) return;
    try { globe.inst.refresh(makeGlobeScene()); } catch (e) { /* ignore */ }
  }

  function makeGlobeApi() {
    return {
      tr: tr,
      toast: toast,
      getScene: makeGlobeScene,
      onSelectFeature: function (props) {
        var layer = null;
        for (var i = 0; i < state.layers.length; i++) {
          if (state.layers[i].feature && state.layers[i].feature.properties === props) { layer = state.layers[i]; break; }
        }
        if (layer) selectFeature(layer, layer.feature, { fly: false });
      },
      onSelectCity: function (c) {
        var era = state.viewEra || state.eras[state.eraIndex];
        if (c && era) selectCity(c, era, { popup: false });
      },
      onSelectSite: function (s) { selectArchaeoSite(s); },
      onSelectCapital: function (idx) { selectCapital(idx); },
      onSelectMarker: function (m) { goToMarker(m); },
      onEmptyClick: function () {
        if (isMobileLayout() && state.mobileDrawer) setMobileDrawer(null);
        if (els.panel.getAttribute('data-kind') !== 'era') {
          clearSelection();
          closePanel();
          setActiveMarker(null);
          setActiveCity(null);
          setActiveSite(null);
          setActiveCapital(null);
          updateHash('');
        }
      },
      onCoords: function (lat, lng) {
        var ln = normLng(lng);
        els.coords.textContent = tr('위도 ', 'Lat ') + Math.abs(lat).toFixed(2) + '°' + (lat >= 0 ? 'N' : 'S') +
          tr(' · 경도 ', ' · Lon ') + Math.abs(ln).toFixed(2) + '°' + (ln >= 0 ? 'E' : 'W');
      },
      onMsg: function (kind) { updateGlobeMsg(kind); },
      onFatal: function () {
        if (state.viewMode !== '3d') return;
        toast(tr('3D 그래픽을 표시하지 못해 2D 지도로 돌아갑니다.', 'Could not display 3D graphics; returning to the 2D map.'));
        if (globe.inst) {
          try { globe.inst.destroy(); } catch (e) { /* ignore */ }
          globe.inst = null;
        }
        exit3D();
      }
    };
  }

  function enter3D() {
    if (globeEnter) return globeEnter;
    var token = ++globe.enterToken;
    if (els.globeWrap) els.globeWrap.hidden = false;
    updateGlobeMsg('loading');
    if (els.view3d) els.view3d.classList.add('is-loading');
    globeEnter = ensureGlobeLibs().then(function (AtlasGlobe) {
      if (token !== globe.enterToken) return;   // 로딩 중에 2D로 돌아감
      if (!globe.inst) {
        try { globe.inst = AtlasGlobe.create(els.globeStage, makeGlobeApi()); }
        catch (e) { console.warn('3D globe init failed:', e); globe.inst = null; }
        if (!globe.inst) {
          if (els.globeWrap) els.globeWrap.hidden = true;
          updateGlobeMsg('hide');
          toast(tr('이 기기에서는 3D 지구본(WebGL)을 표시할 수 없어 2D 지도를 유지합니다.', 'This device cannot display the 3D globe (WebGL); staying on the 2D map.'));
          return;
        }
      }
      var c = null;
      try { c = map.getCenter(); } catch (e2) { /* ignore */ }
      var lat = c ? c.lat : 38.5;
      var lng = c ? normLng(c.lng) : 127.5;
      state.viewMode = '3d';
      updateViewUI();
      if (isMobileLayout() && state.mobileDrawer) setMobileDrawer(null);
      globe.inst.show({ lat: lat, lng: lng, scene: makeGlobeScene() });
      updateGlobeAttr();
    }).catch(function (err) {
      console.warn('3D globe load failed:', err);
      state.viewMode = '2d';
      if (globe.inst) { try { globe.inst.hide(); } catch (e3) { /* ignore */ } }
      if (els.globeWrap) els.globeWrap.hidden = true;
      updateViewUI();
      updateGlobeMsg('hide');
      toast(tr('3D 지구본을 불러오지 못해 2D 지도로 돌아갑니다.', 'Could not load the 3D globe; returning to the 2D map.'));
    }).then(function () {
      if (els.view3d) els.view3d.classList.remove('is-loading');
      globeEnter = null;
    });
    return globeEnter;
  }

  function exit3D() {
    globe.enterToken++;
    globeEnter = null;
    var was3d = state.viewMode === '3d';
    var ctr = null;
    if (was3d && globe.inst) {
      try { ctr = globe.inst.getCenter(); } catch (e) { /* ignore */ }
    }
    if (globe.inst) globe.inst.hide();
    state.viewMode = '2d';
    if (els.globeWrap) els.globeWrap.hidden = true;
    updateViewUI();
    updateGlobeMsg('hide');
    if (els.view3d) els.view3d.classList.remove('is-loading');
    if (was3d && ctr && !isNaN(ctr.lat) && !isNaN(ctr.lng)) {
      try {
        var cur = map.getCenter();
        var d = ((normLng(ctr.lng) - cur.lng + 540) % 360) - 180;
        map.setView([Math.max(-85, Math.min(85, ctr.lat)), cur.lng + d], map.getZoom(), { animate: false });
      } catch (e2) { /* ignore */ }
    }
    try { map.invalidateSize(); } catch (e3) { /* ignore */ }
    return Promise.resolve();
  }

  function setViewMode(mode) {
    mode = mode === '3d' ? '3d' : '2d';
    if (mode === '3d') {
      if (state.viewMode === '3d' && globe.inst) return Promise.resolve();
      return enter3D();
    }
    return exit3D();
  }

  /* ---------------- UI 이벤트 ---------------- */
  function buildQuickButtons() {
    els.quickButtons.innerHTML = '';
    var list = state.climateEvents || [];
    list.forEach(function (ev) {
      var eEn = isEn() ? climateEnFor(ev.id) : null;
      var d = eEn || ev;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qbtn climate-qbtn';
      b.setAttribute('data-year', String(ev.year));
      b.setAttribute('role', 'tab');
      b.textContent = '🌡️ ' + d.btn;
      b.title = d.title + ' · ' + d.period;
      b.addEventListener('click', function () {
        setCurrentYear(ev.year).then(function () {
          // 기후변화 버튼을 누르면 시기 설명(기후 카드)을 바로 보여 줍니다.
          if (isMobileLayout()) setMobileDrawer('panel');
          else {
            ensureDesktopPanelOpen();
            if (els.sidebar) els.sidebar.scrollTop = 0;
          }
        });
      });
      els.quickButtons.appendChild(b);
    });
    els.yearSlider.max = String(state.eras.length - 1);
  }

  /* ---------------- 언어 전환 (한국어 | EN) ---------------- */
  function ensureEnData() {
    if (state.en) return Promise.resolve(state.en);
    if (state._enPromise) return state._enPromise;
    state._enPromise = Promise.all([
      fetchJson(DATA.erasEn),
      fetchJson(DATA.eraGuidesEn),
      fetchJson(DATA.eventsEn),
      fetchJson(DATA.citiesEn),
      fetchJson(DATA.cityProfilesEn),
      fetchJson(DATA.markersEn),
      fetchJson(DATA.polyEn),
      fetchJson(DATA.polityProfilesEn),
      fetchJson(DATA.climateEventsEn).catch(function () { return { events: {} }; }),
      fetchJson(DATA.archaeoSitesEn).catch(function () { return { by_id: {} }; }),
      fetchJson(DATA.periodsEn).catch(function () { return { periods: [] }; }),
      fetchJson(DATA.polityCapitalsEn).catch(function () { return { capitals: [] }; }),
      fetchJson(DATA.boundaryEventsEn).catch(function () { return null; })
    ]).then(function (r) {
      state.en = {
        eras: r[0], eraGuides: r[1], events: r[2], cities: r[3],
        cityProfiles: r[4], markers: r[5], poly: r[6], polityProfiles: r[7],
        climateEvents: r[8], archaeoSites: r[9],
        periods: (r[10] && r[10].periods) || [],
        polityCapitals: (r[11] && r[11].capitals) || [],
        boundaryEvents: r[12] || null
      };
      return state.en;
    }).catch(function (err) {
      state._enPromise = null;
      throw err;
    });
    return state._enPromise;
  }

  function setLang(lang) {
    lang = lang === 'en' ? 'en' : 'ko';
    if (lang === state.lang) return Promise.resolve();
    var apply = function () {
      // 전환 전 상태 기억 (상세 카드·검색 결과 유지)
      var selFeatureName = (state.selectedLayer && state.selectedLayer.feature && state.selectedLayer.feature.properties) ? state.selectedLayer.feature.properties.name : null;
      var selCityKey = state.selectedCityKey;
      var selMarkerId = state.selectedMarkerId;
      var selSiteId = state.selectedSiteId;
      var hadSearch = !els.searchResults.hidden && els.searchInput.value.trim();

      state.lang = lang;
      try { localStorage.setItem('atlas_lang', lang); } catch (e) { /* ignore */ }
      try {
        var u = new URL(location.href);
        if (u.searchParams.has('lang')) {
          u.searchParams.set('lang', lang);
          history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash);
        }
      } catch (e) { /* ignore */ }

      applyStaticI18n();
      updateMapAttribution();
      // 활성 배경 레이어를 먼저 내려 예전 언어의 attribution을 지운 뒤, 새 문구로 다시 올립니다.
      var hadTerrain = map.hasLayer(terrainLayer);
      var hadIce = map.hasLayer(iceLayer);
      if (hadTerrain) map.removeLayer(terrainLayer);
      if (hadIce) map.removeLayer(iceLayer);
      updateBasemapAttributions();
      if (hadTerrain) terrainLayer.addTo(map);
      if (hadIce) iceLayer.addTo(map);

      state.viewEra = buildViewEra(state.eraIndex, state.currentYear, state.viewExact);
      buildQuickButtons();
      renderMarkers();
      if (selMarkerId) setActiveMarker(selMarkerId);
      buildSearchBase();
      if (hadSearch) runSearch(els.searchInput.value);
      updateBasemapUI();

      state.suppressPanelAutoOpen = true;
      return renderEra().then(function () {
        updateMobileDrawerUI();
        if (selFeatureName) {
          for (var i = 0; i < state.layers.length; i++) {
            var f = state.layers[i].feature;
            if (f && f.properties && f.properties.name === selFeatureName) {
              selectFeature(state.layers[i], f, { fly: false });
              break;
            }
          }
        } else if (selCityKey) {
          for (var j = 0; j < state.cityItems.length; j++) {
            var it = state.cityItems[j];
            if (cityKey(it.city, it.year) === selCityKey) {
              selectCity(it.city, state.viewEra || state.eras[state.eraIndex], { popup: false });
              break;
            }
          }
        } else if (selMarkerId) {
          for (var k = 0; k < state.markers.length; k++) {
            if (state.markers[k].id === selMarkerId) { showMarkerPanel(state.markers[k]); break; }
          }
        } else if (selSiteId) {
          for (var q = 0; q < state.archaeoSites.length; q++) {
            if (state.archaeoSites[q].id === selSiteId) {
              ensureArchaeoSitesVisible();
              setActiveSite(selSiteId);
              showArchaeoSitePanel(state.archaeoSites[q]);
              break;
            }
          }
        }
      }).then(function () {
        state.suppressPanelAutoOpen = false;
      }, function (err) {
        state.suppressPanelAutoOpen = false;
        throw err;
      });
    };
    if (lang === 'en' && !state.en) {
      return ensureEnData().then(apply).catch(function (err) {
        toast(tr('영문 데이터를 불러오지 못해 한국어로 유지합니다: ', 'Could not load English data; staying in Korean: ') + (err && err.message ? err.message : err));
      });
    }
    return Promise.resolve().then(apply);
  }

  Array.prototype.forEach.call(document.querySelectorAll('.lang-btn'), function (btn) {
    btn.addEventListener('click', function () {
      setLang(btn.getAttribute('data-lang'));
    });
  });

  els.yearSlider.addEventListener('input', function () {
    setEra(Number(els.yearSlider.value));
  });
  els.prevEra.addEventListener('click', function () { setCurrentYear(stepYear(state.currentYear, -1, state.stepUnit)); });
  els.nextEra.addEventListener('click', function () { setCurrentYear(stepYear(state.currentYear, 1, state.stepUnit)); });
  if (els.stepUnit) {
    els.stepUnit.addEventListener('change', function () {
      var u = Number(els.stepUnit.value);
      if (STEP_UNITS.indexOf(u) < 0) u = 100;
      state.stepUnit = u;
      updateStepUnitUI();
    });
  }
  els.panelClose.addEventListener('click', function () {
    clearSelection();
    setActiveSite(null);
    closePanel();
    updateHash('');
    if (isMobileLayout()) setMobileDrawer(null);
  });
  if (els.eventsClose) {
    els.eventsClose.addEventListener('click', function () {
      setMobileDrawer(null);
    });
  }
  // PC 우측 패널 숨기기 / 복원 버튼
  if (els.panelHide) {
    els.panelHide.addEventListener('click', function () { setDesktopPanelOpen(false); });
  }
  if (els.eventsHide) {
    els.eventsHide.addEventListener('click', function () { setDesktopEventsOpen(false); });
  }
  if (els.restorePanel) {
    els.restorePanel.addEventListener('click', function () { setDesktopPanelOpen(true); });
  }
  if (els.restoreEvents) {
    els.restoreEvents.addEventListener('click', function () { setDesktopEventsOpen(true); });
  }
  // 좌측 상단 연대 배지 접기 / 펼치기
  if (els.badgeToggle) {
    els.badgeToggle.addEventListener('click', function () {
      setEraBadgeOpen(false);
      if (els.badgeChip) { try { els.badgeChip.focus(); } catch (e) { /* ignore */ } }
    });
  }
  if (els.badgeChip) {
    els.badgeChip.addEventListener('click', function () {
      setEraBadgeOpen(true);
      if (els.badgeToggle) { try { els.badgeToggle.focus(); } catch (e) { /* ignore */ } }
    });
  }
  updateEraBadgeUI();
  if (els.mToggleDesc) {
    els.mToggleDesc.addEventListener('click', function () {
      setMobileDrawer(state.mobileDrawer === 'panel' ? null : 'panel');
    });
  }
  if (els.mToggleEvents) {
    els.mToggleEvents.addEventListener('click', function () {
      setMobileDrawer(state.mobileDrawer === 'events' ? null : 'events');
    });
  }
  if (MOBILE_MQ) {
    var onMqChange = function () { state.mobileDrawer = null; updateMobileDrawerUI(); applyDesktopPanelsUI(); };
    if (MOBILE_MQ.addEventListener) MOBILE_MQ.addEventListener('change', onMqChange);
    else if (MOBILE_MQ.addListener) MOBILE_MQ.addListener(onMqChange);
  }

  els.toggleMarkers.addEventListener('change', function () {
    state.showMarkers = els.toggleMarkers.checked;
    if (state.showMarkers) markerLayer.addTo(map);
    else map.removeLayer(markerLayer);
    if (!state.showMarkers) setActiveMarker(null);
    notifyGlobe();
  });

  if (els.toggleCities) {
    els.toggleCities.addEventListener('change', function () {
      state.showCities = els.toggleCities.checked;
      var era = state.viewEra || state.eras[state.eraIndex];
      if (state.showCities) {
        cityLayer.addTo(map);
        capitalLayer.addTo(map);
        renderCapitals(era);
        renderCities(era);
        renderArchaeoSites(era);
      } else {
        cityLayer.clearLayers();
        state.cityItems = [];
        capitalLayer.clearLayers();
        state.capitalItems = [];
        state.capitalActive = [];
        setActiveCapital(null);
        archaeoLayer.clearLayers();
        state.archaeoItems = [];
        clearCityState();
        setActiveSite(null);
        var kind = els.panel.getAttribute('data-kind');
        if (kind === 'city' || kind === 'site' || kind === 'capital') {
          closePanel();
        }
      }
      updateCount(state.layers.length);
      notifyGlobe();
    });
  }

  els.toggleBorders.addEventListener('change', function () {
    state.showBorders = els.toggleBorders.checked;
    if (state.showBorders) {
      if (state.sliceLayer) polygonLayer.addLayer(state.sliceLayer);
      if (state.sliceClones) state.sliceClones.forEach(function (cl) { polygonLayer.addLayer(cl); });
    } else {
      polygonLayer.clearLayers();
      clearSelection();
    }
    notifyGlobe();
  });

  Array.prototype.forEach.call(document.querySelectorAll('.bm-btn'), function (btn) {
    btn.addEventListener('click', function () {
      setBasemap(btn.getAttribute('data-basemap'), { toast: true });
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('.vw-btn'), function (btn) {
    btn.addEventListener('click', function () {
      setViewMode(btn.getAttribute('data-view'));
    });
  });

  els.btnAbout.addEventListener('click', function () {
    els.aboutModal.hidden = false;
  });
  els.aboutClose.addEventListener('click', function () {
    els.aboutModal.hidden = true;
  });
  els.aboutModal.addEventListener('click', function (e) {
    if (e.target === els.aboutModal) els.aboutModal.hidden = true;
  });

  // 검색
  els.searchInput.addEventListener('input', function () {
    runSearch(els.searchInput.value);
  });
  els.searchInput.addEventListener('focus', function () {
    if (els.searchInput.value.trim()) runSearch(els.searchInput.value);
  });
  els.searchInput.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeSearch(); els.searchInput.blur(); return; }
    if (!state.searchItems.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      var n = state.searchItems.length;
      var next = e.key === 'ArrowDown'
        ? (state.searchActive + 1 + n) % n
        : (state.searchActive - 1 + n) % n;
      state.searchActive = next;
      Array.prototype.forEach.call(els.searchResults.children, function (li, i) {
        li.classList.toggle('active', i === next);
        if (i === next && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
      });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      var i = state.searchActive >= 0 ? state.searchActive : 0;
      handleSearchSelect(state.searchItems[i]);
    }
  });
  els.searchResults.addEventListener('mousedown', function (e) {
    var li = e.target.closest ? e.target.closest('.search-item') : null;
    if (!li) return;
    e.preventDefault();
    var idx = Number(li.getAttribute('data-idx'));
    handleSearchSelect(state.searchItems[idx]);
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('.search-wrap')) closeSearch();
  });
  // 도시 팝업의 「상세 이력 보기」 버튼: 데스크톱은 카드 상단으로, 모바일은 「시기 설명」 드로어를 다시 연다.
  document.addEventListener('click', function (e) {
    var iceBtn = e.target && e.target.closest ? e.target.closest('.climate-ice-btn') : null;
    if (iceBtn) {
      e.preventDefault();
      setBasemap('ice', { toast: true });
      return;
    }
    var btn = e.target && e.target.closest ? e.target.closest('.cp-more') : null;
    if (!btn) return;
    e.preventDefault();
    map.closePopup();
    var id = btn.getAttribute('data-city-id');
    if (isMobileLayout()) {
      for (var i = 0; i < state.cityItems.length; i++) {
        if (state.cityItems[i].city.id === id) {
          selectCity(state.cityItems[i].city, state.viewEra || state.eras[state.eraIndex]);
          break;
        }
      }
    } else if (els.sidebar) {
      els.sidebar.scrollTop = 0;
      if (els.panel) els.panel.scrollTop = 0;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!els.aboutModal.hidden) { els.aboutModal.hidden = true; return; }
      if (isMobileLayout() && state.mobileDrawer) { setMobileDrawer(null); return; }
      if (els.panel.getAttribute('data-kind') !== 'era') { clearSelection(); closePanel(); updateHash(''); return; }
      if (!els.searchResults.hidden) closeSearch();
    }
  });

  // 지도 이벤트
  map.on('mousemove', function (e) {
    var lng = normLng(e.latlng.lng);
    els.coords.textContent = tr('위도 ', 'Lat ') + Math.abs(e.latlng.lat).toFixed(2) + '°' + (e.latlng.lat >= 0 ? 'N' : 'S') +
      tr(' · 경도 ', ' · Lon ') + Math.abs(lng).toFixed(2) + '°' + (lng >= 0 ? 'E' : 'W');
  });
  map.on('click', function (e) {
    var lng = normLng(e.latlng.lng);
    els.coords.textContent = tr('위도 ', 'Lat ') + Math.abs(e.latlng.lat).toFixed(2) + '°' + (e.latlng.lat >= 0 ? 'N' : 'S') +
      tr(' · 경도 ', ' · Lon ') + Math.abs(lng).toFixed(2) + '°' + (lng >= 0 ? 'E' : 'W');
    if (isMobileLayout() && state.mobileDrawer) setMobileDrawer(null);
    if (els.panel.getAttribute('data-kind') !== 'era') {
      clearSelection();
      closePanel();
      setActiveMarker(null);
      setActiveCity(null);
      setActiveSite(null);
      setActiveCapital(null);
      updateHash('');
    }
  });
  map.on('zoomend', updateLabelVisibility);
  map.on('zoom', updateLabelVisibility);

  /* ---------------- 시작 ---------------- */
  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
      return r.json();
    });
  }

  Promise.all([
    fetchJson(DATA.eras),
    fetchJson(DATA.aliases),
    fetchJson(DATA.markers),
    fetchJson(DATA.searchIndex),
    fetchJson(DATA.cities),
    fetchJson(DATA.events),
    fetchJson(DATA.cityProfiles),
    fetchJson(DATA.eraGuides),
    fetchJson(DATA.polityProfiles).catch(function () { return {}; }),
    fetchJson(DATA.climateEvents).catch(function () { return { events: [] }; }),
    fetchJson(DATA.archaeoSites).catch(function () { return { sites: [] }; }),
    fetchJson(DATA.periods).catch(function () { return { periods: [] }; }),
    fetchJson(DATA.slicesIndex).catch(function () { return null; }),
    fetchJson(DATA.polityCapitals).catch(function () { return { capitals: [] }; }),
    fetchJson(DATA.boundaryEvents).catch(function () { return null; })
  ]).then(function (res) {
    state.eras = res[0];
    state.aliases = res[1];
    state.markers = res[2];
    state.searchIndex = res[3];
    state.cities = res[4];
    state.events = (res[5] && res[5].events) || [];
    state.cityProfiles = (res[6] && res[6].cities) || {};
    state.cityProfileMeta = (res[6] && res[6].meta) || {};
    state.eraGuides = (res[7] && res[7].guides) || [];
    state.regionalNotes = (res[7] && res[7].regional_notes) || [];
    state.polityProfiles = (res[8] && res[8].profiles) || {};
    state.polityAlias = (res[8] && res[8].alias_index) || {};
    state.polityProfileMeta = (res[8] && res[8].meta) || {};
    state.climateEvents = (res[9] && res[9].events) || [];
    state.archaeoSites = (res[10] && res[10].sites) || [];
    state.periods = (res[11] && res[11].periods) || [];
    state.slicesIndex = res[12] || null;
    state.polityCapitals = (res[13] && res[13].capitals) || [];
    state.boundaryEvents = res[14] || null;
    state.extraCities = Object.keys(state.cityProfiles).map(function (k) {
      return state.cityProfiles[k];
    }).filter(function (p) { return p && p.map === false; });
    state.yearToEraIndex = {};
    state.eras.forEach(function (e, i) { state.yearToEraIndex[String(e.year)] = i; });
    state.eventServerMeta = (res[5] && res[5].meta) || {};

    buildQuickButtons();
    renderMarkers();
    buildSearchBase();
    updateLabelVisibility();
    applyStaticI18n();

    var h = readHash();
    var startYear = h.year !== null ? clampYear(h.year) : MIN_YEAR;
    var startResolved = resolveYear(startYear);
    state.currentYear = startResolved.year;
    state.eraIndex = startResolved.idx;
    state.viewExact = startResolved.exact;

    // ?lang=en 이나 저장된 EN 설정으로 시작하는 경우: 영문 데이터를 먼저 불러온 뒤 그립니다.
    var ready = isEn() ? ensureEnData().catch(function (err) {
      console.warn('English data failed to load; falling back to Korean.', err);
      state.lang = 'ko';
      try { localStorage.setItem('atlas_lang', 'ko'); } catch (e) { /* ignore */ }
    }) : Promise.resolve();

    return ready.then(function () {
      applyStaticI18n();
      buildQuickButtons();
      renderMarkers();
      buildSearchBase();
      state.viewEra = buildViewEra(startResolved.idx, startResolved.year, startResolved.exact);
      updateStepUnitUI();
      updateBasemapUI();
      updateViewUI();
      return renderEra().then(function () {
        if (h.name) {
          var found = null;
          for (var i = 0; i < state.layers.length; i++) {
            if (state.layers[i].feature.properties.name === h.name) { found = state.layers[i]; break; }
          }
          if (found) {
            selectFeature(found, found.feature, { fly: true, zoom: Math.max(map.getZoom(), 4) });
          }
        }
      });
    });
  }).then(function () {
    // 한국어 첫 화면을 그린 뒤 영문 데이터를 미리 받아 두어 EN 버튼 클릭 시 즉시 전환되게 합니다.
    setTimeout(function () {
      if (!state.en) ensureEnData().catch(function () { /* ignore prefetch error */ });
    }, 350);
  }).catch(function (err) {
    console.error(err);
    toast(tr('지도 데이터를 불러오지 못했습니다: ', 'Failed to load map data: ') + err.message);
  });

  // 디버깅·검증용으로 상태를 노출 (읽기 전용)
  window.__atlas = {
    state: state,
    map: map,
    markerLayer: markerLayer,
    polygonLayer: polygonLayer,
    cityLayer: cityLayer,
    archaeoLayer: archaeoLayer,
    terrainLayer: terrainLayer,
    iceLayer: iceLayer,
    goToAlias: goToAlias,
    goToName: goToName,
    goToMarker: goToMarker,
    goToCity: goToCity,
    goToCitySearch: goToCitySearch,
    showExtraCityPanel: showExtraCityPanel,
    cityProfileFor: cityProfileFor,
    selectCity: selectCity,
    selectEventsForEra: selectEventsForEra,
    renderEvents: renderEvents,
    showEraOverview: showEraOverview,
    polityIdFor: polityIdFor,
    polityProfileFor: polityProfileFor,
    buildPolityContextHtml: buildPolityContextHtml,
    buildBoundaryEventHtml: buildBoundaryEventHtml,
    boundarySpan: boundarySpan,
    setEraBadgeOpen: setEraBadgeOpen,
    updateEraBadgeUI: updateEraBadgeUI,
    selectFeature: selectFeature,
    guideForYear: guideForYear,
    regionalNotesForYear: regionalNotesForYear,
    buildEraGuideHtml: buildEraGuideHtml,
    setEra: setEra,
    setCurrentYear: setCurrentYear,
    stepYear: stepYear,
    formatKoreanYear: formatKoreanYear,
    formatEnYear: formatEnYear,
    formatEnShort: formatEnShort,
    setLang: setLang,
    ensureEnData: ensureEnData,
    selectEventsForYear: selectEventsForYear,
    firstAppearanceYear: firstAppearanceYear,
    firstYearForAlias: firstYearForAlias,
    setBasemap: setBasemap,
    setViewMode: setViewMode,
    globe: globe,
    makeGlobeScene: makeGlobeScene,
    setMobileDrawer: setMobileDrawer,
    isMobileLayout: isMobileLayout,
    setDefaultView: setDefaultView,
    climateEventForYear: climateEventForYear,
    buildClimateCardHtml: buildClimateCardHtml,
    archaeoSiteEnFor: archaeoSiteEnFor,
    archaeoDisplayName: archaeoDisplayName,
    activeArchaeoSites: activeArchaeoSites,
    renderArchaeoSites: renderArchaeoSites,
    selectArchaeoSite: selectArchaeoSite,
    showArchaeoSitePanel: showArchaeoSitePanel,
    goToSite: goToSite,
    setActiveSite: setActiveSite,
    capitalLayer: capitalLayer,
    exactSliceFor: exactSliceFor,
    periodForYear: periodForYear,
    activeCapitals: activeCapitals,
    renderCapitals: renderCapitals,
    selectCapital: selectCapital,
    showCapitalPanel: showCapitalPanel,
    capitalName: capitalName,
    capitalPolityName: capitalPolityName,
    setActiveCapital: setActiveCapital,
    setDesktopPanelOpen: setDesktopPanelOpen,
    setDesktopEventsOpen: setDesktopEventsOpen,
    applyDesktopPanelsUI: applyDesktopPanelsUI
  };
})();
