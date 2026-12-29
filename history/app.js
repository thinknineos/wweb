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
    cityProfiles: 'data/city_profiles.json'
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
    yearToEraIndex: {},
    eraIndex: 0,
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
    panelTitle: ''        // 현재 선택된 항목 이름 (모바일 「시기 설명」 버튼에 간략 표시)
  };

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
    badgeLabel: $('era-badge-label'),
    badgeTitle: $('era-badge-title'),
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
    toast: $('toast')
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

  /* ---------------- 유틸 ---------------- */
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtYear(y) {
    if (y == null || isNaN(y)) return '—';
    if (y < 0) return '기원전 ' + String(Math.abs(y)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '년';
    if (y === 1) return '기원후 1년';
    return y + '년';
  }

  function fmtLatLon(lat, lon) {
    var ns = lat >= 0 ? 'N' : 'S';
    var ew = lon >= 0 ? 'E' : 'W';
    return '위도 ' + Math.abs(lat).toFixed(2) + '°' + ns + ' · 경도 ' + Math.abs(lon).toFixed(2) + '°' + ew;
  }

  function fmtCoordShort(lat, lon) {
    return Math.abs(lat).toFixed(1) + '°' + (lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(lon).toFixed(1) + '°' + (lon >= 0 ? 'E' : 'W');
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
    maxBounds: [[-92, -182], [92, 182]],
    maxBoundsViscosity: 0.8,
    worldCopyJump: false
  });

  map.attributionControl.setPrefix('Leaflet');
  map.attributionControl.addAttribution(
    '경계: <a href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noopener">Cliopatria</a> (CC BY 4.0) · ' +
    '<a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noopener">historical-basemaps</a> (GPL-3.0)'
  );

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
      minZoom: -1,   // 지도 minZoom(-1)·모바일 초기 줌(-0.39)에서도 타일이 지워지지 않도록
      maxZoom: 6,
      bounds: [[-90, -180], [90, 180]],
      noWrap: true,
      keepBuffer: 2,
      updateWhenIdle: false,
      className: className,
      attribution: attribution
    });
  }

  // 고해상도 지형도: 16200×8100 원본을 512px WebP 타일 682장(z=0..4)으로 잘라 두었습니다.
  var terrainLayer = makeWorldTileLayer('tiles/v3', 'terrain-tiles', '고해상도 지형도: 사용자 제작 16,200×8,100 지형도');

  // 빙하기 해안선: 16,384×8,192 마스터(ETOPO 2022 60s −120m 해안선 + Batchelor 2019 · ICE-6G_C · ICE-7G_NA 빙상)를
  // 512px WebP 타일 682장(z=0..4)으로 잘라 두었습니다. (assets/ice-age-world.jpg는 축소본 대체용)
  var ICE_TILES_DIR = 'tiles/ice';
  var iceLayer = ICE_TILES_DIR
    ? makeWorldTileLayer(ICE_TILES_DIR, 'ice-tiles', '빙하기 해안선: ETOPO 2022 60s · Batchelor 2019 · ICE-6G_C · ICE-7G_NA 기반 재구성')
    : L.imageOverlay('assets/ice-age-world.jpg', [[-90, -180], [90, 180]], {
        pane: 'basemapPane',
        interactive: false,
        className: 'ice-overlay',
        alt: '빙하기 해안선 세계 지형도'
      });

  var BASEMAP_TEXT = {
    terrain: {
      badge: '배경 지도: 고해상도 지형도 활성 · 빙하기 해안선은 상단 버튼으로 전환',
      toast: '고해상도 지형도로 전환했습니다.'
    },
    ice: {
      badge: '배경 지도: 빙하기 해안선 활성 · 고해상도 지형도는 상단 버튼으로 전환',
      toast: '빙하기 해안선 지도로 전환했습니다.'
    }
  };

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
    var txt = BASEMAP_TEXT[state.basemap];
    if (els.basemapBadge) els.basemapBadge.textContent = txt ? txt.badge : '';
    if (els.basemapBadge) els.basemapBadge.setAttribute('data-basemap', state.basemap);
    syncEraOverviewExtra();
  }

  function setBasemap(name, opts) {
    opts = opts || {};
    if (!BASEMAP_TEXT[name]) return;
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
    var era = state.eras[state.eraIndex];
    if (era) updateCount(state.layers.length);
    // 빙하기 지역 패널이 열려 있으면 배경 안내 문구도 함께 갱신
    if (state.selectedMarkerId && els.panel && els.panel.getAttribute('data-kind') === 'marker') {
      for (var i = 0; i < state.markers.length; i++) {
        if (state.markers[i].id === state.selectedMarkerId) { showMarkerPanel(state.markers[i]); break; }
      }
    }
    if (opts.toast && changed) toast(BASEMAP_TEXT[name].toast);
  }

  setBasemap('terrain');

  var WORLD_BOUNDS = [[-90, -180], [90, 180]];
  map.fitBounds(WORLD_BOUNDS, { animate: false });
  map.setMaxBounds([[-95, -185], [95, 185]]);

  var markerLayer = L.layerGroup().addTo(map);
  var polygonLayer = L.layerGroup().addTo(map);
  var cityLayer = L.layerGroup().addTo(map);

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
    if (typeof updateCityLabelCollision === 'function') updateCityLabelCollision();
  }

  function renderMarkers() {
    markerLayer.clearLayers();
    markerObjs = {};
    state.markers.forEach(function (m) {
      var dir = TIP_DIR[m.id] || 'top';
      var icon = L.divIcon({
        className: 'site-marker',
        html: '<span class="dot"></span>',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });
      var mk = L.marker([m.lat, m.lon], {
        icon: icon,
        title: m.name + ' (' + m.en + ')',
        riseOnHover: true,
        zIndexOffset: 500
      });
      mk.bindTooltip(m.name, {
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
      markerObjs[m.id] = mk;
    });
  }

  function setActiveMarker(id) {
    state.selectedMarkerId = id || null;
    Object.keys(markerObjs).forEach(function (k) {
      var el = markerObjs[k].getElement();
      if (el) el.classList.toggle('active', k === id);
    });
  }

  /* ---------------- 시대별 주요 도시 ---------------- */
  function cityKey(city, year) { return year + '|' + (city.id || city.en); }

  function setActiveCity(key) {
    state.selectedCityKey = key || null;
    state.cityItems.forEach(function (it) {
      var el = it.mk.getElement();
      if (el) el.classList.toggle('active', cityKey(it.city, it.year) === key);
    });
  }

  function renderCities(era) {
    cityLayer.clearLayers();
    state.cityItems = [];
    if (!era || !state.showCities) return;
    var cityYear = era.cities_year != null ? era.cities_year : era.year;
    var list = (state.cities && state.cities.by_year && state.cities.by_year[String(cityYear)]) || [];
    list.forEach(function (c) {
      var icon = L.divIcon({
        className: 'city-marker',
        html: '<span class="cdot"></span>',
        iconSize: [12, 12],
        iconAnchor: [6, 6]
      });
      var mk = L.marker([c.lat, c.lon], {
        icon: icon,
        title: c.ko + ' (' + c.en + ')' + (c.pop_text ? ' · ' + c.pop_text : ''),
        riseOnHover: true,
        zIndexOffset: 800,
        keyboard: true
      });
      mk.bindTooltip(c.ko, {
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
      state.cityItems.push({ mk: mk, city: c, year: era.year });
    });
    setTimeout(updateCityLabelCollision, 30);
  }

  // 겹치는 도시 라벨은 인구가 큰 도시를 우선해 낮은 쪽을 접습니다 (현재 줌 기준).
  function updateCityLabelCollision() {
    if (!state.cityItems.length) return;
    var placed = [];
    var ordered = state.cityItems.slice().sort(function (a, b) {
      return (b.city.pop || 0) - (a.city.pop || 0);
    });
    ordered.forEach(function (it) {
      var tip = it.mk.getTooltip && it.mk.getTooltip();
      var el = tip && tip.getElement && tip.getElement();
      if (!el) return;
      var p = map.latLngToContainerPoint([it.city.lat, it.city.lon]);
      var w = (String(it.city.ko).length * 10.5) + 14;
      var rect = { x: p.x + 8, y: p.y - 8, w: w, h: 16 };
      var hit = placed.some(function (r) {
        return !(rect.x + rect.w < r.x || r.x + r.w < rect.x || rect.y + rect.h < r.y || r.y + r.h < rect.y);
      });
      el.classList.toggle('city-tip-collapsed', hit);
      if (!hit) placed.push(rect);
    });
  }

  /* ---------------- 도시 이름 이력 프로필 ---------------- */
  function cityProfileFor(c) {
    if (!c) return null;
    var id = c.id;
    return (id && state.cityProfiles[id]) || null;
  }

  function shortCityName(name) {
    var s = String(name == null ? '' : name).split(' (')[0].trim();
    return s.replace(/\s*·\s*/g, '·');
  }

  function fmtRange(from, to) {
    if (from == null && to == null) return '';
    if (to == null) return fmtYear(from) + ' ~ 현재';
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

  function cityHistoryTimelineHtml(profile, year) {
    if (!profile || !profile.name_history || !profile.name_history.length) return '';
    var cur = currentHistoryEntry(profile, year);
    var items = profile.name_history.map(function (h, i) {
      var isCur = !!(cur && cur.idx === i);
      var range = fmtRange(h.from, h.to);
      return '<li class="nt-item' + (isCur ? ' is-current' : '') + '" data-cur="' + (isCur ? '1' : '0') + '">' +
        '<div class="nt-rail"><span class="nt-dot"></span></div>' +
        '<div class="nt-body">' +
          '<div class="nt-head"><span class="nt-period">' + escapeHtml(h.period || '') + '</span>' +
            (isCur ? '<em class="nt-now">지금 보는 시대</em>' : '') + '</div>' +
          '<div class="nt-name">' + escapeHtml(h.name || '') + '</div>' +
          (range ? '<div class="nt-years">' + escapeHtml(range) + '</div>' : '') +
          (h.note ? '<div class="nt-note">' + escapeHtml(h.note) + '</div>' : '') +
        '</div>' +
      '</li>';
    }).join('');
    return '' +
      '<div class="panel-sec-title">🏛 시대별 도시명 이력</div>' +
      '<div class="city-history-summary">' + escapeHtml(profile.summary || '') + '</div>' +
      '<ol class="name-timeline">' + items + '</ol>';
  }

  function cityAliasesHtml(profile) {
    if (!profile || !profile.aliases || !profile.aliases.length) return '';
    var chips = profile.aliases.map(function (a) {
      return '<span class="alias-chip">' + escapeHtml(a) + '</span>';
    }).join('');
    return '<div class="panel-sec-title">검색 별칭</div><div class="panel-aliases">' + chips + '</div>';
  }

  function citySourcesHtml(c, profile) {
    var html = '';
    var base = (c && c.sources) || [];
    if (base.length) {
      html += '<div class="panel-sec-title">검증 출처 (인구 데이터)</div>' +
        '<ul class="panel-sources">' + base.map(function (s) {
          return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(s.label) + '</a></li>';
        }).join('') + '</ul>';
    }
    var extra = (profile && profile.sources) || [];
    if (extra.length) {
      html += '<div class="panel-sec-title">도시명 이력 출처</div>' +
        '<ul class="panel-sources history-sources">' + extra.map(function (s) {
          return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(s.label) + '</a></li>';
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
    var cur = prof ? currentHistoryEntry(prof, era.year) : null;
    var html = '<div class="city-pop">' +
      '<div class="cp-kicker">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</div>' +
      '<div class="cp-title">' + escapeHtml(c.ko) + '<span class="cp-en">' + escapeHtml(c.en) + '</span></div>' +
      (cur && cur.text && cur.text !== c.ko ? '<div class="cp-then">당시 이름 <strong>' + escapeHtml(cur.text) + '</strong></div>' : '') +
      (prof ? '<div class="cp-hist"><span class="cp-hist-label">🏛 시대별 이름</span>' + escapeHtml(prof.summary) + '</div>' : '') +
      '<div class="cp-hint">전체 이력과 출처는 오른쪽 상세 카드에서 볼 수 있습니다.</div>' +
      '<button type="button" class="cp-more" data-city-id="' + escapeHtml(c.id || '') + '">상세 이력 보기 →</button>' +
      '</div>';
    mk.unbindPopup();
    mk.bindPopup(html, { className: 'city-detail-pop', maxWidth: 280, minWidth: 220, offset: [0, -2], autoPan: false, closeButton: true });
    mk.openPopup();
  }

  function selectCity(c, era, opts) {
    opts = opts || {};
    clearSelection();
    setActiveMarker(null);
    ensureCitiesVisible();
    setActiveCity(cityKey(c, era.year));
    showCityPanel(c, era);
    if (opts.popup !== false) openCityPopup(c, era);
  }

  function showCityPanel(c, era) {
    var polityText;
    if (c.polity && c.polity.ko) {
      polityText = c.polity.ko + (c.polity.en && c.polity.en !== c.polity.ko ? ' (' + c.polity.en + ')' : '') + ' · 현대 ' + c.country_ko;
    } else {
      polityText = '경계 내 정치체 없음 · 현대 ' + c.country_ko;
    }
    var prof = cityProfileFor(c);
    var cur = prof ? currentHistoryEntry(prof, era.year) : null;
    var thenHtml = '';
    if (prof) {
      if (cur && cur.text && cur.text !== c.ko) {
        thenHtml = '<div class="panel-then">이 시대의 이름 <strong>' + escapeHtml(cur.text) + '</strong>' +
          '<span class="panel-then-sub">현재 표기: ' + escapeHtml(c.ko) + '</span></div>';
      } else {
        thenHtml = '<div class="panel-then">이 시대의 이름 <strong>' + escapeHtml(c.ko) + '</strong>' +
          '<span class="panel-then-sub">시대별 변천은 아래 이력 참고</span></div>';
      }
    }
    var html = '' +
      '<div class="panel-kicker">시대별 주요 도시 · ' + escapeHtml(era.label) + ' ' + escapeHtml(era.title) + '</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch city-swatch"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(c.ko) + '</h2>' +
          '<div class="panel-en">' + escapeHtml(c.en) + '</div>' +
        '</div>' +
      '</div>' +
      thenHtml +
      '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' +
      '<dl class="panel-meta">' +
        '<dt>소속 정체/지역</dt><dd>' + escapeHtml(polityText) + '</dd>' +
        '<dt>시대</dt><dd>' + escapeHtml(era.label) + ' (' + escapeHtml(era.title) + ')</dd>' +
        '<dt>인구 추정</dt><dd>' + escapeHtml(c.pop_text || '기록 없음 (초기 취락)') + '</dd>' +
        '<dt>위경도</dt><dd>' + escapeHtml(fmtLatLon(c.lat, c.lon)) + '</dd>' +
      '</dl>' +
      '<p class="panel-desc">' + escapeHtml(c.desc || '') + '</p>' +
      cityHistoryTimelineHtml(prof, era.year) +
      cityAliasesHtml(prof) +
      citySourcesHtml(c, prof) +
      '<p class="panel-note">※ 인구는 사료·연구에 따른 추정치이며 집계 기준이 시대와 자료마다 다릅니다. 도시 위치는 각 데이터셋이 제시한 좌표를 따랐습니다. 시대별 이름 이력은 주요 왕조·시대 구분을 요약한 것으로, 연대와 명칭은 사료에 따라 차이가 있을 수 있습니다.</p>' +
      (era.source === 'approx-bc5000' ? '<p class="panel-note">※ 이 시대는 별도 경계·도시 자료가 없어 근접 기준 시점(기원전 5,000년)의 슬라이스·도시 정보를 참고용으로 표시합니다.</p>' : '');
    openPanel(html, 'city', c.ko);
    updateHash('');
  }

  // 시대별 상위 5개 도시 자료에 없는 참고 도시(서울·평양·개성·경주 등) 상세 카드
  function showExtraCityPanel(profile, opts) {
    opts = opts || {};
    var era = state.eras[state.eraIndex];
    var year = era ? era.year : null;
    var cur = year != null ? currentHistoryEntry(profile, year) : null;
    var thenHtml = '<div class="panel-then">' + (cur && cur.text ? '지금 보는 시대의 이름 <strong>' + escapeHtml(cur.text) + '</strong>' : '시대별 이름 이력은 아래 참고') + '</div>';
    var html = '' +
      '<div class="panel-kicker">참고 도시 · 시대별 도시명 이력</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch city-swatch"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(profile.ko) + '</h2>' +
          '<div class="panel-en">' + escapeHtml(profile.en) + '</div>' +
        '</div>' +
      '</div>' +
      thenHtml +
      (era ? '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' : '') +
      '<dl class="panel-meta">' +
        '<dt>위치</dt><dd>' + escapeHtml(fmtLatLon(profile.lat, profile.lon)) + '</dd>' +
        '<dt>현대</dt><dd>' + escapeHtml(profile.ko) + ' (' + escapeHtml(profile.en) + ')</dd>' +
      '</dl>' +
      (profile.note ? '<p class="panel-note extra-city-note">※ ' + escapeHtml(profile.note) + '</p>' : '') +
      cityHistoryTimelineHtml(profile, year) +
      cityAliasesHtml(profile) +
      citySourcesHtml(null, profile) +
      '<p class="panel-note">※ 시대별 이름 이력은 주요 왕조·시대 구분을 요약한 것으로, 연대와 명칭은 사료에 따라 차이가 있을 수 있습니다.</p>';
    openPanel(html, 'city', profile.ko);
    updateHash('');
    if (opts.fly) map.flyTo([profile.lat, profile.lon], profile.zoom || 4.5, { duration: 0.8 });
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

  function updateEraUI() {
    var era = state.eras[state.eraIndex];
    if (!era) return;
    els.yearSlider.value = String(state.eraIndex);
    Array.prototype.forEach.call(els.quickButtons.children, function (btn) {
      var active = Number(btn.getAttribute('data-idx')) === state.eraIndex;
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
    if (era.source !== 'ice-age-map') {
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
    els.prevEra.disabled = state.eraIndex === 0;
    els.nextEra.disabled = state.eraIndex === state.eras.length - 1;
    document.title = (era.label + (era.title ? ' ' + era.title : '')) + ' · 🌍 시대별 세계 지도 탐색';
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
    var era = state.eras[state.eraIndex];
    if (!era) return;
    var cityYear = era.cities_year != null ? era.cities_year : era.year;
    var cityN = ((state.cities && state.cities.by_year && state.cities.by_year[String(cityYear)]) || []).length;
    var cityTxt = cityN ? ' · 주요 도시 ' + cityN + '곳' : '';
    if (era.source === 'cliopatria') {
      els.badgeCount.textContent = '이 시대 정치체 경계 ' + n + '개' + cityTxt + ' · 경계를 클릭하면 상세 정보가 열립니다';
    } else if (era.source === 'historical-basemaps') {
      els.badgeCount.textContent = '문화권·집단 ' + n + '개 (historical-basemaps)' + cityTxt + ' · 클릭하면 상세 정보';
    } else if (era.source === 'approx-bc5000') {
      els.badgeCount.textContent = '문화권·집단 ' + n + '개 (근접 기준 시점: 기원전 5,000년)' + cityTxt + ' · 별도 자료가 없어 기원전 5,000년 슬라이스를 참고용으로 표시합니다';
    } else if (era.source === 'basemap-only') {
      els.badgeCount.textContent = '정치체 경계·도시 자료 없음 · 배경 지도와 빙하기 지역 핀으로 보기';
    } else if (era.source === 'ice-age-map') {
      els.badgeCount.textContent = '표시된 핀 ' + state.markers.length + '곳을 눌러 설명 보기';
    } else {
      els.badgeCount.textContent = '';
    }
    syncEraOverviewExtra();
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
      return json;
    });
  }

  function renderEra() {
    var era = state.eras[state.eraIndex];
    var token = ++state.loadToken;
    clearCurrentSlice();
    clearCityState();
    updateEraUI();
    updateCount(0);
    updateHash('');
    renderCities(era);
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
            var koTip = koreanNameFor(p, era.year);
            var tipHtml = '<span class="tip-ko">' + escapeHtml(koTip) + '</span>';
            if (p.name && p.name !== koTip) {
              tipHtml += ' <span class="tip-en">' + escapeHtml(p.name) + '</span>';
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
      if (state.showBorders) polygonLayer.addLayer(state.sliceLayer);
      if (token === state.loadToken) {
        updateCount(state.layers.length);
        state.rendered = true;
      }
    }).catch(function (err) {
      if (token !== state.loadToken) return;
      toast('경계 데이터를 불러오지 못했습니다: ' + err.message);
    }).then(function () {
      if (token === state.loadToken) showLoading(false);
    });
  }

  function setEra(idx, opts) {
    opts = opts || {};
    idx = Math.max(0, Math.min(state.eras.length - 1, idx));
    state.eraIndex = idx;
    map.closePopup();
    clearSelection();
    closePanel();
    setActiveMarker(null);
    clearCityState();
    if (isMobileLayout()) setMobileDrawer(null);
    var p = renderEra();
    if (opts.focus) {
      try { els.yearSlider.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    return p;
  }

  /* ---------------- 선택·패널 ---------------- */
  function clearSelection() {
    if (state.selectedLayer) {
      try { state.selectedLayer.setStyle(baseStyle(state.selectedLayer.feature)); } catch (e) { /* ignore */ }
      state.selectedLayer = null;
    }
  }

  function typeLabel(raw, source, typeKo) {
    if (typeKo) return typeKo;
    var t = String(raw || '').trim();
    if (!t) return source === 'historical-basemaps' ? '문화권 (유형 미표기)' : '정치체';
    var mapTypes = {
      'POLITY': '정치체 (국가·도시국가·부족 연맹 등)',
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
    if (p === 1) return '근사 경계';
    if (p === 2) return '중간 정밀도';
    if (p === 3) return '비교적 정밀';
    return '';
  }

  function showEraOverview() {
    var era = state.eras[state.eraIndex];
    if (!era || !els.panelBody) return;
    var html = '' +
      '<div class="panel-kicker">현재 연대</div>' +
      '<span class="era-overview-label">' + escapeHtml(era.label) + '</span>' +
      (era.title ? '<h2 class="era-overview-title">' + escapeHtml(era.title) + '</h2>' : '') +
      '<p class="era-overview-note">' + escapeHtml(era.note || '') + '</p>' +
      (era.approx_note ? '<p class="panel-note">※ ' + escapeHtml(era.approx_note) + '</p>' : '') +
      '<div id="era-overview-extra" class="era-overview-extra"></div>' +
      '<p class="panel-hint">지도에서 지역 경계·도시·빙하기 핀을 클릭하면 상세 정보가 이곳에 표시됩니다. <strong>📌 주요 사건</strong> 카드를 누르면 관련 지역으로 지도가 이동합니다.</p>';
    els.panelBody.innerHTML = html;
    els.panel.setAttribute('data-kind', 'era');
    els.panel.scrollTop = 0;
    state.panelTitle = '';
    syncEraOverviewExtra();
    updateMobileDrawerUI();
  }

  function openPanel(html, kind, title) {
    els.panelBody.innerHTML = html;
    els.panel.setAttribute('data-kind', kind || 'feature');
    els.panel.scrollTop = 0;
    state.panelTitle = title || '';
    // 모바일에서는 항목을 누르면 「시기 설명」 드로어가 지도 상단에서 펼쳐집니다.
    if (isMobileLayout()) setMobileDrawer('panel');
    else updateMobileDrawerUI();
  }

  function closePanel() {
    // 상세 선택이 해제되면 숨기지 않고 현재 연대 개요를 보여 줍니다 (주요 사건 블록은 항상 아래에 유지).
    showEraOverview();
  }

  /* ---------------- 주요 사건 ---------------- */
  function selectEventsForEra(idx) {
    var i = (idx == null) ? state.eraIndex : idx;
    var active = [];
    var nearby = [];
    state.events.forEach(function (ev) {
      var fi = state.yearToEraIndex[String(ev.from)];
      var ti = state.yearToEraIndex[String(ev.to)];
      if (fi == null || ti == null) return;
      if (fi <= i && i <= ti) {
        active.push({ ev: ev, fresh: fi === i, span: ti - fi, fi: fi, prio: ev.priority || 3 });
      } else {
        var dist = fi > i ? fi - i : i - ti;
        nearby.push({ ev: ev, dist: dist, prio: ev.priority || 3 });
      }
    });
    active.sort(function (a, b) {
      if (a.fresh !== b.fresh) return a.fresh ? -1 : 1;
      if (b.prio !== a.prio) return b.prio - a.prio;
      if (a.span !== b.span) return a.span - b.span;
      return b.fi - a.fi;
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

  function renderEvents(era) {
    if (!els.eventsList) return;
    var picked = selectEventsForEra(state.eraIndex);
    state.eventItems = picked;
    if (els.eventsEra) {
      els.eventsEra.textContent = era.label + (era.title ? ' · ' + era.title : '');
    }
    els.eventsList.innerHTML = picked.map(function (ev) {
      var clickable = ev.lat != null && ev.lon != null;
      var sources = (ev.sources || []).map(function (s) {
        var fullLabel = s.label || '';
        var shortLabel = fullLabel.split(' — ')[0] || fullLabel;
        return '<a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener" title="' + escapeHtml(fullLabel) + '">' + escapeHtml(shortLabel) + ' ↗</a>';
      }).join('');
      return '<li class="event-card' + (clickable ? ' is-clickable' : '') + '" data-id="' + escapeHtml(ev.id) + '"' +
        (clickable ? ' data-lat="' + ev.lat + '" data-lon="' + ev.lon + '" data-zoom="' + (ev.zoom || 4) + '" tabindex="0"' : '') + '>' +
        '<div class="event-top"><span class="event-badge">' + escapeHtml(ev.date) + '</span></div>' +
        '<h3 class="event-title">' + escapeHtml(ev.title) + '</h3>' +
        '<p class="event-summary">' + escapeHtml(ev.summary) + '</p>' +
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
    map.flyTo([lat, lon], Math.max(zoom, 3), { duration: 0.9 });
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

    var p = feature.properties || {};
    var era = state.eras[state.eraIndex];
    var bounds = layer.getBounds();
    var center = bounds.isValid() ? bounds.getCenter() : null;
    var lat = center ? center.lat : 0;
    var lon = center ? center.lng : 0;

    var hue = hueOf(p.name || '');
    var swatch = 'hsl(' + hue + ', 48%, 46%)';
    var koName = koreanNameFor(p, era.year);
    var enName = p.name || '';

    var period;
    var desc;
    var sources = [];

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
      if (p.type === 'RELATION') {
        desc = 'Cliopatria(Seshat Global History Databank)의 ' + era.label + ' 스냅샷에 포함된 관계 영역으로, 두 정치체 사이의 연합·속령 등의 관계를 나타냅니다. ' +
          '경계는 여러 역사 해석 가운데 하나를 단순화한 근사값입니다.';
      } else {
        desc = 'Cliopatria(Seshat Global History Databank)의 ' + era.label + ' 스냅샷에 포함된 정치체 영역입니다. ' +
          '경계는 역사가들의 해석을 바탕으로 단순화한 근사값이며, 실제 지배 범위와 다를 수 있습니다.';
      }
      sources.push(SOURCE_CLIO);
      sources.push(SOURCE_CLIO.paper);
    }

    var html = '' +
      '<div class="panel-kicker">선택한 역사 경계 · ' + escapeHtml(era.label) + ' ' + escapeHtml(era.title) + '</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch" style="background:' + swatch + '"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(koName || '이름 없는 영역') + '</h2>' +
          (enName && enName !== koName ? '<div class="panel-en">' + escapeHtml(enName) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' +
      '<dl class="panel-meta">' +
        '<dt>유형</dt><dd>' + escapeHtml(typeLabel(p.type, era.source, p.type_ko)) + '</dd>' +
        '<dt>존속 기간</dt><dd>' + escapeHtml(period) + '</dd>' +
        '<dt>중심 좌표</dt><dd>' + escapeHtml(fmtLatLon(lat, lon)) + '</dd>' +
        '<dt>데이터</dt><dd>' + (era.source === 'historical-basemaps' ? 'historical-basemaps (GPL-3.0)' : (era.source === 'approx-bc5000' ? 'historical-basemaps 기원전 5,000년 슬라이스 재사용 (GPL-3.0)' : (p.note ? '학술 근사 경계 (기관 자료 기반)' : 'Cliopatria (CC BY 4.0)'))) + '</dd>' +
      '</dl>' +
      '<p class="panel-desc">' + escapeHtml(desc) + '</p>' +
      '<div class="panel-sec-title">출처</div>' +
      '<ul class="panel-sources">' +
        sources.map(function (s) {
          return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(s.label) + '</a></li>';
        }).join('') +
      '</ul>' +
      '<p class="panel-note">※ 역사 경계는 참고용 근사값이며 법적 효력이 없습니다. 위치를 클릭하면 그 지점의 위도·경도를 왼쪽 아래에 표시합니다.</p>';

    openPanel(html, 'feature', koName || '이름 없는 영역');
    updateHash(p.name || '');

    if (opts.fly) {
      var z = opts.zoom || Math.max(map.getZoom(), 4);
      map.flyTo([lat, lon], z, { duration: 0.75 });
    }
  }

  function showMarkerPanel(m) {
    var idx = getEraIndexByYear(m.year);
    var era = idx >= 0 ? state.eras[idx] : null;
    var html = '' +
      '<div class="panel-kicker">빙하기·고대 핵심 지역</div>' +
      '<div class="panel-title-row">' +
        '<span class="panel-swatch" style="background:#d97706"></span>' +
        '<div>' +
          '<h2 class="panel-name">' + escapeHtml(m.name) + '</h2>' +
          '<div class="panel-en">' + escapeHtml(m.en) + '</div>' +
        '</div>' +
      '</div>' +
      (era ? '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' : '') +
      '<dl class="panel-meta">' +
        '<dt>위치</dt><dd>' + escapeHtml(fmtLatLon(m.lat, m.lon)) + '</dd>' +
        '<dt>보는 시대</dt><dd>' + (era ? escapeHtml(era.label) + ' (' + escapeHtml(era.title) + ')' : '—') + '</dd>' +
      '</dl>' +
      '<p class="panel-desc">' + escapeHtml(m.desc) + '</p>' +
      '<div class="panel-sec-title">학술 출처</div>' +
      '<ul class="panel-sources">' +
        m.sources.map(function (s) {
          return '<li><a href="' + escapeHtml(s.url) + '" target="_blank" rel="noopener">' + escapeHtml(s.label) + '</a></li>';
        }).join('') +
      '</ul>' +
      '<p class="panel-note">※ 수치와 연대는 각 출처 페이지에 적힌 내용을 요약한 것입니다. 해수면·해안선 복원은 연구마다 차이가 있습니다.</p>' +
      (state.basemap === 'terrain'
        ? '<div class="panel-basemap-hint">이 지역의 빙하기 해안선·육교는 <strong>빙하기 해안선 지도</strong>에서 더 잘 보입니다. ' +
          '<button type="button" class="link-btn" id="panel-switch-ice">빙하기 해안선 지도로 보기</button></div>'
        : '<div class="panel-basemap-hint is-ice">지금 배경: <strong>빙하기 해안선 지도</strong></div>');
    openPanel(html, 'marker', m.name);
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
  function buildSearchBase() {
    var items = [];
    var nameKeys = {};
    var cityGroups = {};
    state.searchIndex.forEach(function (n) {
      if (n.kind === 'city') {
        // 같은 도시가 여러 시대에 중복 수록되어 있어도 검색 결과에는 도시당 한 줄로 묶는다.
        var gid = n.id || (n.ko + '|' + n.en);
        var g = cityGroups[gid];
        if (!g) {
          g = cityGroups[gid] = {
            kind: 'city',
            main: n.ko,
            sub: n.en + ' · ' + (n.country_ko || '') + ' · 주요 도시',
            tag: '주요 도시',
            citySummary: n.summary || '',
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
      var idx = getEraIndexByYear(n.year);
      var era = idx >= 0 ? state.eras[idx] : null;
      items.push({
        kind: 'name',
        main: n.ko,
        sub: n.en + (n.type_ko ? ' · ' + n.type_ko : '') + (era ? ' · ' + era.label + ' · ' + era.title : ''),
        tag: '시대 이동',
        keys: [n.ko.toLowerCase(), n.en.toLowerCase(), (n.type_ko || '').toLowerCase()],
        data: n
      });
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
      items.push({
        kind: 'city',
        main: p.ko,
        sub: p.en + ' · 참고 도시 (지도 마커 없음)',
        tag: '참고 도시',
        citySummary: p.summary || '',
        keys: keys,
        data: { id: p.id, ko: p.ko, en: p.en, country_ko: '', years: [], aliases: p.aliases || [], extra: true, profile: p }
      });
    });
    state.aliases.forEach(function (a) {
      // name_ko 검색 결과와 완전히 같은 별칭은 중복 줄을 만들지 않음
      if (nameKeys[a.ko + '|' + a.en + '|' + a.year]) return;
      var idx = getEraIndexByYear(a.year);
      var era = idx >= 0 ? state.eras[idx] : null;
      items.push({
        kind: 'alias',
        main: a.ko,
        sub: a.en + (era ? ' · ' + era.label + ' · ' + era.title : ''),
        tag: '별칭',
        keys: [a.ko.toLowerCase(), a.en.toLowerCase()],
        data: a
      });
    });
    state.markers.forEach(function (m) {
      var idx = getEraIndexByYear(m.year);
      var era = idx >= 0 ? state.eras[idx] : null;
      items.push({
        kind: 'marker',
        main: m.name,
        sub: m.en + ' · 빙하기·고대 지역' + (era ? ' · ' + era.label : ''),
        tag: '지역 핀',
        keys: [m.name.toLowerCase(), m.en.toLowerCase()],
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
    var era = state.eras[state.eraIndex];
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
        it = {
          kind: 'city', main: item.main, sub: item.sub, tag: item.tag,
          citySummary: item.citySummary, keys: item.keys, data: item.data, alias: alias, query: q
        };
      } else if (item.kind === 'name') {
        var inEra = !!(era && item.data.year === era.year);
        if (inEra) sc -= 0.25;
        it = {
          kind: item.kind, main: item.main, sub: item.sub,
          tag: inEra ? '지금 시대' : '시대 이동', keys: item.keys, data: item.data
        };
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

  function renderSearchResults(q) {
    if (!state.searchItems.length) {
      els.searchResults.innerHTML = '<li class="search-empty">‘' + escapeHtml(q) + '’에 맞는 지역·국가·시대가 없습니다. 다른 이름(예: 낙양, 장안, 고조선, 로마)으로 검색해 보세요.</li>';
      els.searchResults.hidden = false;
      els.searchInput.setAttribute('aria-expanded', 'true');
      return;
    }
    els.searchResults.innerHTML = state.searchItems.map(function (it, i) {
      var mainHtml = escapeHtml(it.main);
      if (it.alias) mainHtml += ' <span class="res-alias">(' + escapeHtml(it.alias) + ')</span>';
      return '<li class="search-item' + (i === state.searchActive ? ' active' : '') + '" role="option" data-idx="' + i + '">' +
        '<span class="res-main">' + mainHtml + '<em class="res-tag">' + escapeHtml(it.tag) + '</em></span>' +
        '<span class="res-sub">' + escapeHtml(it.sub) + '</span>' +
        (it.citySummary ? '<span class="res-hist">🏛 시대별: ' + escapeHtml(it.citySummary) + '</span>' : '') +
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
    var idx = getEraIndexByYear(n.year);
    var p = idx >= 0 ? setEra(idx) : Promise.resolve();
    return p.then(function () {
      var layer = null;
      for (var i = 0; i < state.layers.length; i++) {
        var f = state.layers[i].feature;
        if (f && f.properties && f.properties.name === n.en) { layer = state.layers[i]; break; }
      }
      if (layer) {
        selectFeature(layer, layer.feature, { fly: true, zoom: Math.max(map.getZoom(), 4.5) });
      } else {
        toast('‘' + n.ko + '’ 경계를 이 시대에서 찾지 못했습니다.');
      }
    });
  }

  function goToAlias(a) {
    var idx = getEraIndexByYear(a.year);
    var p = idx >= 0 ? setEra(idx) : Promise.resolve();
    return p.then(function () {
      var layer = null;
      for (var i = 0; i < state.layers.length; i++) {
        var f = state.layers[i].feature;
        if (f && f.properties && f.properties.name === a.en) { layer = state.layers[i]; break; }
      }
      if (layer) {
        selectFeature(layer, layer.feature, { fly: true, zoom: a.zoom });
      } else {
        ensureBordersVisible();
        map.flyTo([a.lat, a.lon], a.zoom, { duration: 0.75 });
        var era = state.eras[state.eraIndex];
        openPanel('' +
          '<div class="panel-kicker">검색 결과 · ' + escapeHtml(era.label) + ' ' + escapeHtml(era.title) + '</div>' +
          '<div class="panel-title-row"><span class="panel-swatch" style="background:#d97706"></span><div><h2 class="panel-name">' + escapeHtml(a.ko) + '</h2><div class="panel-en">' + escapeHtml(a.en) + '</div></div></div>' +
          '<span class="panel-era">' + escapeHtml(era.label) + ' · ' + escapeHtml(era.title) + '</span>' +
          '<dl class="panel-meta"><dt>중심 좌표</dt><dd>' + escapeHtml(fmtLatLon(a.lat, a.lon)) + '</dd></dl>' +
          '<p class="panel-desc">이 시대 슬라이스에서 ‘' + escapeHtml(a.en) + '’ 경계를 찾지 못했습니다. 대략적인 위치로 이동했습니다.</p>', 'alias', a.ko);
      }
    });
  }

  function goToMarker(m) {
    var idx = getEraIndexByYear(m.year);
    var p = idx >= 0 ? setEra(idx) : Promise.resolve();
    return p.then(function () {
      ensureMarkersVisible();
      setActiveMarker(m.id);
      map.flyTo([m.lat, m.lon], m.zoom, { duration: 0.8 });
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

  function matchedHistoryFor(profile, q) {
    var matched = [];
    if (!profile || !profile.name_history) return matched;
    profile.name_history.forEach(function (h, i) {
      var name = String(h.name || '');
      var primary = name.split(' (')[0].trim();
      var segs = primary.split(/\s*·\s*/);
      var sc = 0;
      // 1순위: 괄호 앞 대표 이름(또는 · 로 나눈 이름 조각)이 검색어와 정확히 같음
      if (primary.toLowerCase() === q) sc = 4;
      else {
        for (var si = 0; si < segs.length; si++) {
          if (segs[si].trim().toLowerCase() === q) { sc = 4; break; }
        }
      }
      if (!sc) {
        historyNameTokens(name).forEach(function (t) {
          var ts = tokenMatchScore(q, t);
          if (ts === 3) sc = Math.max(sc, 3);
          else if (ts === 2) sc = Math.max(sc, 2);
        });
      }
      if (sc >= 2) matched.push({ i: i, h: h, sc: sc });
    });
    matched.sort(function (a, b) { return b.sc - a.sc || a.i - b.i; });
    return matched;
  }

  function pickCityYearForQuery(data, profile, q) {
    var years = (data.years || []).slice().sort(function (a, b) { return a - b; });
    if (!years.length) return null;
    var era = state.eras[state.eraIndex];
    var curYear = era ? era.year : null;
    var matched = matchedHistoryFor(profile, q);
    // 지금 보고 있는 시대가 검색어가 쓰이던 시기와 겹치고, 그 시대에 이 도시가 있으면 그대로 둔다.
    if (curYear != null && years.indexOf(curYear) >= 0) {
      if (!matched.length || matched.some(function (m) { return historyMatchesYear(m.h, curYear); })) return curYear;
    }
    if (matched.length) {
      var topSc = matched[0].sc;
      var top = matched.filter(function (m) { return m.sc === topSc; });
      var inSpan = years.filter(function (y) {
        return top.some(function (m) { return historyMatchesYear(m.h, y); });
      });
      if (inSpan.length) return inSpan[inSpan.length - 1];   // 그 이름이 쓰이던 시대 중 가장 늦은 시기
      var ref = top[0].h;
      var best = null, bd = Infinity;
      years.forEach(function (y) {
        var d = 0;
        if (ref.from != null && y < ref.from) d = ref.from - y;
        if (ref.to != null && y > ref.to) d = y - ref.to;
        if (d < bd) { bd = d; best = y; }
      });
      if (best != null) return best;
    }
    return years[years.length - 1];   // 최근 대표 시대
  }

  function pickEraYearForExtra(profile, q) {
    var matched = matchedHistoryFor(profile, q);
    var ref = matched.length ? matched[0].h : (profile.name_history || [])[0];
    if (!ref) return state.eras.length ? state.eras[state.eras.length - 1].year : null;
    var from = ref.from != null ? ref.from : (ref.to != null ? ref.to : 0);
    if (ref.to == null) {
      // 현재까지 이어지는 이름이면 가장 최근 시대
      var latestEra = null;
      state.eras.forEach(function (e) { if (e.year >= from) latestEra = e.year; });
      if (latestEra != null) return latestEra;
    }
    var to = ref.to != null ? ref.to : from;
    var mid = from + (to - from) / 2;
    var best = null, bd = Infinity;
    state.eras.forEach(function (e) {
      var d = Math.abs(e.year - mid);
      if (d < bd) { bd = d; best = e.year; }
    });
    return best;
  }

  function goToCitySearch(data, q) {
    var ql = String(q || '').toLowerCase().trim();
    if (data.extra && data.profile) {
      var p = data.profile;
      var ey = pickEraYearForExtra(p, ql);
      var eidx = ey != null ? getEraIndexByYear(ey) : -1;
      var ep = eidx >= 0 ? setEra(eidx) : Promise.resolve();
      return ep.then(function () {
        map.flyTo([p.lat, p.lon], p.zoom || 4.5, { duration: 0.8 });
        showExtraCityPanel(p);
      });
    }
    var prof = state.cityProfiles[data.id] || null;
    var year = pickCityYearForQuery(data, prof, ql);
    if (year == null) {
      var ys = (data.years || []).slice().sort(function (a, b) { return a - b; });
      year = ys.length ? ys[ys.length - 1] : state.eras[state.eraIndex].year;
    }
    var idx = getEraIndexByYear(year);
    var p2 = idx >= 0 ? setEra(idx) : Promise.resolve();
    return p2.then(function () {
      ensureCitiesVisible();
      var era = state.eras[state.eraIndex];
      if (!era) return;
      var list = (state.cities.by_year && state.cities.by_year[String(era.year)]) || [];
      var full = null;
      for (var i = 0; i < list.length; i++) {
        if ((data.id && list[i].id === data.id) || (list[i].ko === data.ko && list[i].en === data.en)) { full = list[i]; break; }
      }
      if (!full) return;
      map.flyTo([full.lat, full.lon], 4.5, { duration: 0.8 });
      selectCity(full, era);
    });
  }

  function goToCity(c) {
    var idx = getEraIndexByYear(c.year);
    var p = idx >= 0 ? setEra(idx) : Promise.resolve();
    return p.then(function () {
      ensureCitiesVisible();
      var era = state.eras[state.eraIndex];
      if (!era) return;
      map.flyTo([c.lat, c.lon], 4.5, { duration: 0.8 });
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
    var era = state.eras[state.eraIndex];
    if (!era) return;
    var parts = ['y=' + era.year];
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

  /* ---------------- UI 이벤트 ---------------- */
  function buildQuickButtons() {
    els.quickButtons.innerHTML = '';
    state.eras.forEach(function (era, i) {
      if (!era.quick) return;   // 주요 분기점만 표시 (100년 단위 전체는 슬라이더·◀▶ 버튼으로 이동)
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qbtn';
      b.setAttribute('data-idx', String(i));
      b.setAttribute('role', 'tab');
      b.textContent = era.short;
      b.title = era.label + (era.title ? ' · ' + era.title : '');
      b.addEventListener('click', function () { setEra(i); });
      els.quickButtons.appendChild(b);
    });
    els.yearSlider.max = String(state.eras.length - 1);
  }

  els.yearSlider.addEventListener('input', function () {
    setEra(Number(els.yearSlider.value));
  });
  els.prevEra.addEventListener('click', function () { setEra(state.eraIndex - 1); });
  els.nextEra.addEventListener('click', function () { setEra(state.eraIndex + 1); });
  els.panelClose.addEventListener('click', function () {
    clearSelection();
    closePanel();
    updateHash('');
    if (isMobileLayout()) setMobileDrawer(null);
  });
  if (els.eventsClose) {
    els.eventsClose.addEventListener('click', function () {
      setMobileDrawer(null);
    });
  }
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
    var onMqChange = function () { state.mobileDrawer = null; updateMobileDrawerUI(); };
    if (MOBILE_MQ.addEventListener) MOBILE_MQ.addEventListener('change', onMqChange);
    else if (MOBILE_MQ.addListener) MOBILE_MQ.addListener(onMqChange);
  }

  els.toggleMarkers.addEventListener('change', function () {
    state.showMarkers = els.toggleMarkers.checked;
    if (state.showMarkers) markerLayer.addTo(map);
    else map.removeLayer(markerLayer);
    if (!state.showMarkers) setActiveMarker(null);
  });

  if (els.toggleCities) {
    els.toggleCities.addEventListener('change', function () {
      state.showCities = els.toggleCities.checked;
      var era = state.eras[state.eraIndex];
      if (state.showCities) {
        cityLayer.addTo(map);
        renderCities(era);
      } else {
        cityLayer.clearLayers();
        state.cityItems = [];
        clearCityState();
        if (els.panel.getAttribute('data-kind') === 'city') {
          closePanel();
        }
      }
    });
  }

  els.toggleBorders.addEventListener('change', function () {
    state.showBorders = els.toggleBorders.checked;
    if (state.showBorders) {
      if (state.sliceLayer) polygonLayer.addLayer(state.sliceLayer);
    } else {
      polygonLayer.clearLayers();
      clearSelection();
    }
  });

  Array.prototype.forEach.call(document.querySelectorAll('.bm-btn'), function (btn) {
    btn.addEventListener('click', function () {
      setBasemap(btn.getAttribute('data-basemap'), { toast: true });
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
    var btn = e.target && e.target.closest ? e.target.closest('.cp-more') : null;
    if (!btn) return;
    e.preventDefault();
    map.closePopup();
    var id = btn.getAttribute('data-city-id');
    if (isMobileLayout()) {
      for (var i = 0; i < state.cityItems.length; i++) {
        if (state.cityItems[i].city.id === id) {
          selectCity(state.cityItems[i].city, state.eras[state.eraIndex]);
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
    els.coords.textContent = '위도 ' + Math.abs(e.latlng.lat).toFixed(2) + '°' + (e.latlng.lat >= 0 ? 'N' : 'S') +
      ' · 경도 ' + Math.abs(e.latlng.lng).toFixed(2) + '°' + (e.latlng.lng >= 0 ? 'E' : 'W');
  });
  map.on('click', function (e) {
    els.coords.textContent = '위도 ' + Math.abs(e.latlng.lat).toFixed(2) + '°' + (e.latlng.lat >= 0 ? 'N' : 'S') +
      ' · 경도 ' + Math.abs(e.latlng.lng).toFixed(2) + '°' + (e.latlng.lng >= 0 ? 'E' : 'W');
    if (isMobileLayout() && state.mobileDrawer) setMobileDrawer(null);
    if (els.panel.getAttribute('data-kind') !== 'era') {
      clearSelection();
      closePanel();
      setActiveMarker(null);
      setActiveCity(null);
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
    fetchJson(DATA.cityProfiles)
  ]).then(function (res) {
    state.eras = res[0];
    state.aliases = res[1];
    state.markers = res[2];
    state.searchIndex = res[3];
    state.cities = res[4];
    state.events = (res[5] && res[5].events) || [];
    state.cityProfiles = (res[6] && res[6].cities) || {};
    state.cityProfileMeta = (res[6] && res[6].meta) || {};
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

    var h = readHash();
    var idx = 0;
    if (h.year !== null) {
      var hi = getEraIndexByYear(h.year);
      if (hi >= 0) idx = hi;
    }
    state.eraIndex = idx;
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
  }).catch(function (err) {
    console.error(err);
    toast('지도 데이터를 불러오지 못했습니다: ' + err.message);
  });

  // 디버깅·검증용으로 상태를 노출 (읽기 전용)
  window.__atlas = {
    state: state,
    map: map,
    markerLayer: markerLayer,
    polygonLayer: polygonLayer,
    cityLayer: cityLayer,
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
    setEra: setEra,
    setBasemap: setBasemap,
    setMobileDrawer: setMobileDrawer,
    isMobileLayout: isMobileLayout
  };
})();
