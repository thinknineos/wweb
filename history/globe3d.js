/* =====================================================================
   3D 지구본 보기 모드 — Three.js r128 (로컬 번들) + 쿼터니언 자유 회전
   - EPSG:4326 등거리원통 텍스처(4096×2048)를 SphereGeometry에 1:1로 입힘
   - 드래그: 화면 축 기준 트랙볼 회전 — 북극·남극을 넘어 반대편까지 제한 없음
   - 휠 / 핀치: 확대·축소
   - 경계 오버레이: 현재 시대 GeoJSON을 4096×2048 캔버스에 그려 CanvasTexture로 얹음
   - 마커·유적·도시: 2D 캔버스에 투영해 표시(지구 반대편·지평선 너머는 자동 숨김)
   - 클릭: Raycaster로 구체 교차점 → 위경도 → 마커/유적/도시/정치체 선택
   app.js가 사용자가 「3D」 버튼을 처음 눌렀을 때만 이 파일과
   assets/three/three.min.js 를 불러옵니다(기본 2D 화면은 그대로).
   ===================================================================== */
(function () {
  'use strict';

  if (!window.THREE) return; // three.min.js가 먼저 로드되어야 합니다.
  var THREE = window.THREE;

  var TEX_W = 4096, TEX_H = 2048;
  var R = 1;
  var FOV = 40;          // 세로 화각(도)
  var FILL = 0.9;        // 화면 짧은 변에서 구체가 차지하는 비율(근사)
  var Z_MIN = 0.06, Z_MAX = 2.2;
  var MIN_DIST = 1.45;   // 너무 가까워져 텍스처가 과도하게 확대(어안)되는 것을 막는 최소 카메라 거리
  var RAD = Math.PI / 180;

  /* 2D 지도(app.js)와 같은 색을 내기 위한 FNV-1a 해시 */
  function hashName(name) {
    var h = 2166136261;
    var s = String(name || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /* 위경도 → 구체 위 좌표 (SphereGeometry UV와 동일한 규약)
     phi = (lng + 180)°, theta = (90 - lat)°
     x = -r·cos(phi)·sin(theta), y = r·cos(theta), z = r·sin(phi)·sin(theta) */
  function latLngToVec3(lat, lng, r) {
    var phi = (lng + 180) * RAD;
    var theta = (90 - Math.max(-90, Math.min(90, lat))) * RAD;
    var sinT = Math.sin(theta);
    return new THREE.Vector3(
      -r * Math.cos(phi) * sinT,
      r * Math.cos(theta),
      r * Math.sin(phi) * sinT
    );
  }

  function vec3ToLatLng(v) {
    var len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1;
    var y = Math.max(-1, Math.min(1, v.y / len));
    var lat = 90 - Math.acos(y) / RAD;
    var lng = Math.atan2(v.z, -v.x) / RAD - 180;
    lng = ((lng + 180) % 360 + 360) % 360 - 180;
    return { lat: lat, lng: lng };
  }

  /* (lat, lng)이 화면 정면(+Z)에 오고 북쪽이 위(+Y)로 오도록 하는 회전.
     지점의 (동쪽, 북쪽, 바깥) 단위벡터를 월드 (X, Y, Z)로 보내는 행렬을 쿼터니언으로 변환합니다.
     (setFromUnitVectors만 쓰면 고위도에서 북극이 옆으로 기울어지므로 기저를 직접 맞춥니다.) */
  function quatForCenter(lat, lng) {
    var v = latLngToVec3(lat, lng, 1);
    var phi = (lng + 180) * RAD;
    var la = lat * RAD;
    var ex = Math.sin(phi), ez = Math.cos(phi);
    var nx = Math.cos(phi) * Math.sin(la), ny = Math.cos(la), nz = -Math.sin(phi) * Math.sin(la);
    var m = new THREE.Matrix4();
    m.set(
      ex, 0, ez, 0,
      nx, ny, nz, 0,
      v.x, v.y, v.z, 0,
      0, 0, 0, 1
    );
    var q = new THREE.Quaternion();
    q.setFromRotationMatrix(m);
    q.normalize();
    return q;
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ---------- 경계 폴리곤 클릭 판정 (레이캐스팅) ---------- */
  function pointInRing(lon, lat, ring) {
    var inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function pointInPolygon(lon, lat, rings) {
    if (!rings || !rings.length) return false;
    if (!pointInRing(lon, lat, rings[0])) return false;
    for (var i = 1; i < rings.length; i++) {
      if (pointInRing(lon, lat, rings[i])) return false;   // 구멍
    }
    return true;
  }

  function findFeatureAt(slice, lat, lon) {
    var feats = (slice && slice.features) || [];
    for (var i = feats.length - 1; i >= 0; i--) {   // 나중에 그린(위에 놓인) 것부터
      var f = feats[i], g = f && f.geometry;
      if (!g) continue;
      var hit = false;
      if (g.type === 'Polygon') hit = pointInPolygon(lon, lat, g.coordinates);
      else if (g.type === 'MultiPolygon') {
        for (var k = 0; k < g.coordinates.length && !hit; k++) hit = pointInPolygon(lon, lat, g.coordinates[k]);
      }
      if (hit) return f;
    }
    return null;
  }

  /* =====================================================================
     create(stage, api)
     api: tr(ko,en), toast(msg), getScene(), onSelectFeature(props),
          onSelectCity(city), onSelectMarker(marker), onEmptyClick(),
          onCoords(lat,lng), onMsg('loading'|'hide'|'error'), onFatal(reason)
     ===================================================================== */
  function create(stage, api) {
    if (!stage || !window.THREE) return null;

    var canvas = document.createElement('canvas');
    canvas.id = 'globe-canvas';
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    } catch (e) {
      return null;
    }
    if (!renderer || !renderer.getContext || !renderer.getContext()) {
      try { renderer.dispose(); } catch (e2) { /* ignore */ }
      return null;
    }

    var labelCanvas = document.createElement('canvas');
    labelCanvas.id = 'globe-labels';
    labelCanvas.setAttribute('aria-hidden', 'true');
    stage.appendChild(canvas);
    stage.appendChild(labelCanvas);
    var labelCtx = labelCanvas.getContext('2d');

    renderer.setClearColor(0x000000, 0);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 100);
    camera.position.set(0, 0, 3);
    camera.up.set(0, 1, 0);

    var group = new THREE.Group();   // 지구본 본체 + 경계 오버레이 (같은 쿼터니언으로 회전)
    scene.add(group);

    // --- 지구본 본체 ---
    var earthMat = new THREE.MeshBasicMaterial({ color: 0x24415f });
    var earth = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), earthMat);
    group.add(earth);

    // --- 대기 광채 (림 라이트, 구체 바깥 테두리만 은은하게) ---
    var glowMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: [
        'varying vec3 vN; varying vec3 vP;',
        'void main(){',
        '  vN = normalize(normalMatrix * normal);',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  vP = mv.xyz;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vN; varying vec3 vP;',
        'void main(){',
        '  vec3 vd = normalize(-vP);',
        '  float rim = 1.0 - abs(dot(normalize(vN), vd));',
        '  rim = pow(rim, 2.4);',
        '  gl_FragColor = vec4(0.42, 0.66, 0.95, rim * 0.6);',
        '}'
      ].join('\n')
    });
    var glow = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 48, 32), glowMat);
    scene.add(glow);

    // --- 경계 오버레이 캔버스(4096×2048) → 구체 표면 CanvasTexture ---
    var polyCanvas = document.createElement('canvas');
    polyCanvas.width = TEX_W;
    polyCanvas.height = TEX_H;
    var polyCtx = polyCanvas.getContext('2d');
    var polyTex = new THREE.CanvasTexture(polyCanvas);
    polyTex.wrapS = THREE.RepeatWrapping;
    polyTex.wrapT = THREE.ClampToEdgeWrapping;
    polyTex.minFilter = THREE.LinearMipmapLinearFilter;
    polyTex.magFilter = THREE.LinearFilter;
    polyTex.generateMipmaps = true;
    var overlayMat = new THREE.MeshBasicMaterial({ map: polyTex, transparent: true, depthWrite: false });
    var overlay = new THREE.Mesh(new THREE.SphereGeometry(R * 1.0015, 96, 64), overlayMat);
    overlay.renderOrder = 1;
    group.add(overlay);

    // --- 텍스처 로딩 ---
    var texLoader = new THREE.TextureLoader();
    var textures = {};
    var texWait = {};
    var maxAniso = 1;
    try { maxAniso = renderer.capabilities.getMaxAnisotropy() || 1; } catch (e3) { maxAniso = 1; }

    function loadTexture(name, cb) {
      if (textures[name]) { if (cb) cb(textures[name]); return; }
      if (texWait[name]) { if (cb) texWait[name].push(cb); return; }
      texWait[name] = cb ? [cb] : [];
      texLoader.load('assets/' + name + '.webp', function (tex) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = maxAniso;
        textures[name] = tex;
        var cbs = texWait[name] || [];
        delete texWait[name];
        cbs.forEach(function (fn) { try { fn(tex); } catch (e4) { /* ignore */ } });
      }, undefined, function () {
        var cbs = texWait[name] || [];
        delete texWait[name];
        cbs.forEach(function (fn) { try { fn(null); } catch (e5) { /* ignore */ } });
      });
    }

    // --- 상태 ---
    var active = false;
    var width = 1, height = 1, dpr = 1;
    var fitDist = 3;
    var zoomFactor = 1;
    var anim = null;
    var rafId = 0;
    var sceneData = null;
    var currentBasemap = null;
    var lastSlice = null, lastSel = null, lastShowBorders = null, lastLang = null;
    var hitPoints = [];
    var pointers = {};
    var dragState = null;
    var pinch = null;
    var prefetched = {};
    var destroyed = false;

    var ray = new THREE.Raycaster();
    var tmpV = new THREE.Vector3();
    var tmpV2 = new THREE.Vector3();
    var tmpQ = new THREE.Quaternion();
    var tmpQ2 = new THREE.Quaternion();
    var Z_AXIS = new THREE.Vector3(0, 0, 1);

    /* ---------- 크기·카메라 ---------- */
    function computeFit() {
      var fovY = FOV * RAD;
      var fovX = 2 * Math.atan(Math.tan(fovY / 2) * (width / height));
      var half = Math.min(fovY, fovX) / 2 * FILL;
      fitDist = R / Math.sin(Math.max(0.05, half));
    }

    function applyDistance() {
      var dist = Math.max(MIN_DIST, fitDist * zoomFactor);
      camera.position.set(0, 0, dist);
      camera.lookAt(0, 0, 0);
    }

    function resize() {
      var rect = stage.getBoundingClientRect();
      var w = Math.max(1, Math.round(rect.width));
      var h = Math.max(1, Math.round(rect.height));
      if (w <= 1 || h <= 1) return;
      width = w; height = h;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      labelCanvas.width = Math.max(1, Math.round(width * dpr));
      labelCanvas.height = Math.max(1, Math.round(height * dpr));
      labelCanvas.style.width = '100%';
      labelCanvas.style.height = '100%';
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      computeFit();
      applyDistance();
      scheduleRender();
    }

    /* ---------- 경계 오버레이 그리기 ---------- */
    function drawPolygons(sc) {
      var ctx = polyCtx;
      var W = TEX_W, H = TEX_H;
      ctx.clearRect(0, 0, W, H);
      if (!sc || !sc.showBorders || !sc.slice || !sc.slice.features) {
        polyTex.needsUpdate = true;
        return;
      }
      var feats = sc.slice.features;
      var sel = sc.selectedProps || null;

      function traceGeometry(g) {
        var polys = g.type === 'Polygon' ? [g.coordinates] : (g.type === 'MultiPolygon' ? g.coordinates : []);
        for (var pi = 0; pi < polys.length; pi++) {
          var rings = polys[pi];
          for (var ri = 0; ri < rings.length; ri++) {
            var ring = rings[ri];
            for (var i = 0; i < ring.length; i++) {
              var x = (ring[i][0] + 180) / 360 * W;
              var y = (90 - ring[i][1]) / 180 * H;
              if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.closePath();
          }
        }
      }

      function paint(f, isSel) {
        var p = f.properties || {};
        var geo = f.geometry;
        if (!geo) return;
        var h = hashName(p.name || '');
        var hue = h % 360;
        var baseA = 0.28 + (h % 6) * 0.012;
        var fillA = isSel ? Math.min(0.58, baseA + 0.22) : baseA;
        ctx.beginPath();
        traceGeometry(geo);
        ctx.fillStyle = 'hsla(' + hue + ', 48%, 46%, ' + fillA.toFixed(3) + ')';
        ctx.fill('evenodd');
        ctx.lineWidth = isSel ? 3.6 : 1.5;
        ctx.strokeStyle = isSel ? '#7c2d12' : 'hsl(' + hue + ', 42%, 26%)';
        ctx.globalAlpha = isSel ? 1 : 0.85;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      for (var i = 0; i < feats.length; i++) {
        if (sel && feats[i].properties === sel) continue;
        paint(feats[i], false);
      }
      if (sel) {
        for (var j = 0; j < feats.length; j++) {
          if (feats[j].properties === sel) paint(feats[j], true);
        }
      }
      polyTex.needsUpdate = true;
    }

    /* ---------- 배경 텍스처 ---------- */
    function applyBasemap(name) {
      var texName = name === 'ice' ? 'globe-ice' : 'globe-v3';
      if (textures[texName]) {
        earthMat.map = textures[texName];
        earthMat.color.setHex(0xffffff);
        earthMat.needsUpdate = true;
        if (api.onMsg) api.onMsg('hide');
        scheduleRender();
        prefetchOther(texName);
        return;
      }
      if (api.onMsg) api.onMsg('loading');
      loadTexture(texName, function (tex) {
        if (currentBasemap !== name) return;       // 그 사이 다른 배경으로 바뀜
        if (!tex) { if (api.onFatal) api.onFatal('texture'); return; }
        earthMat.map = tex;
        earthMat.color.setHex(0xffffff);
        earthMat.needsUpdate = true;
        if (api.onMsg) api.onMsg('hide');
        scheduleRender();
        prefetchOther(texName);
      });
    }

    function prefetchOther(texName) {
      var other = texName === 'globe-ice' ? 'globe-v3' : 'globe-ice';
      if (prefetched[other]) return;
      prefetched[other] = true;
      setTimeout(function () {
        if (!active || destroyed) return;
        loadTexture(other, function () { /* 캐시만 */ });
      }, 1400);
    }

    /* ---------- 라벨·마커 (2D 캔버스 오버레이) ---------- */
    function drawLabels() {
      var ctx = labelCtx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      hitPoints = [];
      if (!sceneData) return;

      var dist = camera.position.z;
      var qWorld = group.quaternion;
      var placed = [];

      function project(lat, lng) {
        tmpV.copy(latLngToVec3(lat, lng, R)).applyQuaternion(qWorld);
        // 카메라(0,0,dist) 쪽을 향하는 반구만 보임: p·(C−p) > 0  ⇔  p.z·dist > R²
        if (tmpV.z * dist <= R * R + 0.0005) return null;
        var depth = tmpV.z;
        tmpV.project(camera);
        if (tmpV.z > 1 || tmpV.z < -1) return null;
        return { x: (tmpV.x * 0.5 + 0.5) * width, y: (-tmpV.y * 0.5 + 0.5) * height, depth: depth };
      }

      function overlaps(r) {
        for (var i = 0; i < placed.length; i++) {
          var p = placed[i];
          if (!(r.x + r.w < p.x || p.x + p.w < r.x || r.y + r.h < p.y || p.y + p.h < r.y)) return true;
        }
        return false;
      }

      function drawLabelBox(text, x, y, opts) {
        ctx.font = opts.font;
        var tw = ctx.measureText(text).width;
        var w = Math.ceil(tw) + opts.padX * 2;
        var h = opts.h;
        x = Math.max(4, Math.min(width - w - 4, x));
        y = Math.max(4, Math.min(height - h - 4, y));
        var rect = { x: x, y: y, w: w, h: h };
        if (overlaps(rect)) return null;
        placed.push(rect);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1;
        roundRect(ctx, rect.x, rect.y, w, h, opts.radius);
        ctx.fillStyle = opts.bg;
        ctx.fill();
        ctx.restore();
        if (opts.border) {
          roundRect(ctx, rect.x, rect.y, w, h, opts.radius);
          ctx.strokeStyle = opts.border;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.fillStyle = opts.color;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(text, rect.x + opts.padX, rect.y + h / 2 + 0.5);
        return rect;
      }

      function drawMarkerDot(pt, isActive) {
        var r = isActive ? 8.6 : 7;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fillStyle = isActive ? '#b91c1c' : '#d97706';
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#fffdf8';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r + 2.4, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = isActive ? 'rgba(185,28,28,0.5)' : 'rgba(180,83,9,0.55)';
        ctx.stroke();
      }

      function drawCityDot(pt, isActive) {
        var r = isActive ? 6.8 : 5.5;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        if (isActive) {
          ctx.fillStyle = '#8c2f39';
        } else {
          var g = ctx.createRadialGradient(pt.x - r * 0.35, pt.y - r * 0.4, r * 0.15, pt.x, pt.y, r * 1.05);
          g.addColorStop(0, '#f0cf7a');
          g.addColorStop(0.55, '#c08a2e');
          g.addColorStop(1, '#8c2f39');
          ctx.fillStyle = g;
        }
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff8e8';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r + 1.8, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = isActive ? 'rgba(192,138,46,0.7)' : 'rgba(122,31,43,0.6)';
        ctx.stroke();
      }

      var FONT_MARK = '600 10.5px "Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';
      var FONT_CITY = '800 10.5px "Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';
      var FONT_SITE = '700 10.5px "Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';

      // 선사·초기 신석기 유적지: 청록 다이아몬드 (활성 시 테라코타)
      function drawSiteDiamond(pt, isActive) {
        var r = isActive ? 7.6 : 6.4;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(Math.PI / 4);
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2;
        if (isActive) {
          ctx.fillStyle = '#b45309';
        } else {
          var gg = ctx.createLinearGradient(-r, -r, r, r);
          gg.addColorStop(0, '#14b8a6');
          gg.addColorStop(1, '#0f766e');
          ctx.fillStyle = gg;
        }
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(Math.PI / 4);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#fffdf8';
        ctx.strokeRect(-r, -r, r * 2, r * 2);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = isActive ? 'rgba(180,83,9,0.6)' : 'rgba(15,118,110,0.6)';
        ctx.strokeRect(-(r + 2), -(r + 2), (r + 2) * 2, (r + 2) * 2);
        ctx.restore();
      }

      // 1) 빙하기 지역 마커 (아래층)
      if (sceneData.showMarkers && sceneData.markers) {
        for (var mi = 0; mi < sceneData.markers.length; mi++) {
          var m = sceneData.markers[mi];
          var mp = project(m.lat, m.lon);
          if (!mp) continue;
          drawMarkerDot(mp, m.active);
          hitPoints.push({ x: mp.x, y: mp.y, r: 16, kind: 'marker', ref: m.ref });
          drawLabelBox(m.name, mp.x, mp.y - 11 - 17, {
            font: FONT_MARK, padX: 6, h: 17, radius: 6,
            bg: 'rgba(43,33,24,0.86)', color: '#f6ecd8', border: null
          });
        }
      }

      // 1.8) 정치체 수도 핀: 금색 원형 별 (도시 위, 최상위)
      function drawCapitalStar(pt, isActive) {
        var r = isActive ? 8.8 : 7.2;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.4)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        if (isActive) {
          ctx.fillStyle = '#b45309';
        } else {
          var gc = ctx.createRadialGradient(pt.x - r * 0.35, pt.y - r * 0.4, r * 0.15, pt.x, pt.y, r * 1.05);
          gc.addColorStop(0, '#ffe9a8');
          gc.addColorStop(0.55, '#d9a13a');
          gc.addColorStop(1, '#8a5a0a');
          ctx.fillStyle = gc;
        }
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.lineWidth = 2; 
        ctx.strokeStyle = '#fffdf6';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r + 1.9, 0, Math.PI * 2);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = isActive ? 'rgba(180,83,9,0.75)' : 'rgba(138,90,10,0.65)';
        ctx.stroke();
        ctx.fillStyle = isActive ? '#fff7e0' : '#5a3a05';
        ctx.font = '700 9px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', pt.x, pt.y + 0.5);
        ctx.textAlign = 'left';
      }

      var FONT_CAP = '800 10.5px "Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';

      // 1.5) 선사·초기 신석기 유적지 (마커 위, 도시 아래)
      if (sceneData.showCities && sceneData.sites) {
        for (var si = 0; si < sceneData.sites.length; si++) {
          var st = sceneData.sites[si];
          var sp = project(st.lat, st.lon);
          if (!sp) continue;
          drawSiteDiamond(sp, st.active);
          hitPoints.push({ x: sp.x, y: sp.y, r: 16, kind: 'site', ref: st.ref });
          drawLabelBox(st.name, sp.x - 8, sp.y + 10, {
            font: FONT_SITE, padX: 5, h: 16, radius: 5,
            bg: 'rgba(240,253,250,0.94)', color: '#115e59', border: '#5eaaa0'
          });
        }
      }

      // 2) 주요 도시 (위층)
      if (sceneData.showCities && sceneData.cities) {
        for (var ci = 0; ci < sceneData.cities.length; ci++) {
          var c = sceneData.cities[ci];
          var cp = project(c.lat, c.lon);
          if (!cp) continue;
          drawCityDot(cp, c.active);
          hitPoints.push({ x: cp.x, y: cp.y, r: 15, kind: 'city', ref: c.ref });
          drawLabelBox(c.name, cp.x + 9, cp.y - 8, {
            font: FONT_CITY, padX: 5, h: 16, radius: 5,
            bg: 'rgba(255,252,243,0.94)', color: '#6b1d24', border: '#c9a86a'
          });
        }
      }

      // 3) 정치체 수도 (최상위: 금색 별 핀 + 라벨)
      if (sceneData.showCities && sceneData.capitals) {
        for (var ki = 0; ki < sceneData.capitals.length; ki++) {
          var kc = sceneData.capitals[ki];
          var kp = project(kc.lat, kc.lon);
          if (!kp) continue;
          drawCapitalStar(kp, kc.active);
          hitPoints.push({ x: kp.x, y: kp.y, r: 16, kind: 'capital', ref: kc.ref });
          drawLabelBox(kc.name, kp.x - 8, kp.y - 28, {
            font: FONT_CAP, padX: 5, h: 16, radius: 5,
            bg: 'rgba(255,250,235,0.95)', color: '#7a4a06', border: '#d9a441'
          });
        }
      }
    }

    /* ---------- 렌더 루프 (필요할 때만) ---------- */
    function scheduleRender() {
      if (!active || destroyed || rafId) return;
      rafId = window.requestAnimationFrame(tick);
    }

    function tick(now) {
      rafId = 0;
      if (!active || destroyed) return;
      if (anim) {
        var t = Math.min(1, (now - anim.start) / anim.dur);
        var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        group.quaternion.copy(anim.from).slerp(anim.to, e);
        if (t >= 1) {
          group.quaternion.copy(anim.to);
          anim = null;
        }
      }
      draw();
      if (anim) scheduleRender();
    }

    function draw() {
      renderer.render(scene, camera);
      drawLabels();
    }

    /* ---------- 회전·확대 ---------- */
    function screenRadiusPx() {
      var dist = camera.position.z;
      var ang = Math.asin(Math.min(0.999, R / dist));
      return (height / 2) * Math.tan(ang) / Math.tan(FOV * RAD / 2);
    }

    // 화면에서 끈 거리만큼 구체 표면이 따라 오도록 회전 (트랙볼). 북극·남극 통과 가능.
    function rotateByPixels(dx, dy) {
      if (!dx && !dy) return;
      var factor = 1 / Math.max(40, screenRadiusPx());
      tmpV2.set(dy * factor, dx * factor, 0);
      var len = tmpV2.length();
      if (len < 1e-9) return;
      tmpV2.multiplyScalar(1 / len);
      tmpQ.setFromAxisAngle(tmpV2, Math.min(len, 1.2));
      group.quaternion.premultiply(tmpQ).normalize();
      scheduleRender();
    }

    function zoomBy(f) {
      zoomFactor = clamp(zoomFactor * f, Z_MIN, Z_MAX);
      applyDistance();
      scheduleRender();
    }

    function flyTo(lat, lng, opts) {
      if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return;
      var to = quatForCenter(clamp(lat, -89.5, 89.5), lng);
      var dur = opts && opts.duration != null ? Math.max(0, Number(opts.duration) * 1000) : 750;
      if (!dur) {
        group.quaternion.copy(to);
        anim = null;
        scheduleRender();
        return;
      }
      anim = { from: group.quaternion.clone(), to: to, start: performance.now(), dur: dur };
      scheduleRender();
    }

    /* ---------- 포인터 상호작용 ---------- */
    function localXY(e) {
      var rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top, cx: e.clientX, cy: e.clientY };
    }

    function pointerList() {
      var out = [];
      for (var k in pointers) if (Object.prototype.hasOwnProperty.call(pointers, k)) out.push(pointers[k]);
      return out;
    }

    function pinchDist() {
      var list = pointerList();
      if (list.length < 2) return 0;
      var dx = list[0].x - list[1].x, dy = list[0].y - list[1].y;
      return Math.sqrt(dx * dx + dy * dy);
    }

    function raycastLatLng(x, y) {
      var ndc = new THREE.Vector2((x / width) * 2 - 1, -(y / height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      var hits = ray.intersectObject(earth, false);
      if (!hits || !hits.length) return null;
      tmpQ2.copy(group.quaternion).invert();
      tmpV.copy(hits[0].point).applyQuaternion(tmpQ2);
      tmpV.normalize();
      return vec3ToLatLng(tmpV);
    }

    function hitPoint(x, y) {
      for (var i = hitPoints.length - 1; i >= 0; i--) {   // 도시가 마커보다 위
        var h = hitPoints[i];
        var dx = x - h.x, dy = y - h.y;
        if (dx * dx + dy * dy <= h.r * h.r) return h;
      }
      return null;
    }

    function handleClick(x, y) {
      var hp = hitPoint(x, y);
      if (hp) {
        if (hp.kind === 'capital') { if (api.onSelectCapital) api.onSelectCapital(hp.ref); }
        else if (hp.kind === 'city') { if (api.onSelectCity) api.onSelectCity(hp.ref); }
        else if (hp.kind === 'site') { if (api.onSelectSite) api.onSelectSite(hp.ref); }
        else { if (api.onSelectMarker) api.onSelectMarker(hp.ref); }
        return;
      }
      var ll = raycastLatLng(x, y);
      if (!ll) return;
      if (api.onCoords) api.onCoords(ll.lat, ll.lng);
      var feat = null;
      if (sceneData && sceneData.showBorders && sceneData.slice) {
        feat = findFeatureAt(sceneData.slice, ll.lat, ll.lng);
      }
      if (feat) { if (api.onSelectFeature) api.onSelectFeature(feat.properties); }
      else if (api.onEmptyClick) api.onEmptyClick();
    }

    function hoverAt(x, y) {
      var hp = hitPoint(x, y);
      canvas.style.cursor = hp ? 'pointer' : '';
      var ll = raycastLatLng(x, y);
      if (ll && api.onCoords) api.onCoords(ll.lat, ll.lng);
    }

    function onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (e0) { /* ignore */ }
      var n = pointerList().length;
      if (n === 1) {
        dragState = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY, moved: 0 };
        pinch = null;
      } else if (n === 2) {
        dragState = null;
        pinch = { dist: pinchDist(), z: zoomFactor };
      }
      if (e.cancelable) e.preventDefault();
    }

    function onPointerMove(e) {
      if (!pointers[e.pointerId]) {
        if (e.pointerType === 'mouse') {
          var p0 = localXY(e);
          hoverAt(p0.x, p0.y);
        }
        return;
      }
      pointers[e.pointerId].x = e.clientX;
      pointers[e.pointerId].y = e.clientY;
      var n = pointerList().length;
      if (n >= 2) {
        if (!pinch) { pinch = { dist: pinchDist(), z: zoomFactor }; return; }
        var d = pinchDist();
        if (d > 0 && pinch.dist > 0) {
          zoomFactor = clamp(pinch.z * (pinch.dist / d), Z_MIN, Z_MAX);
          applyDistance();
          scheduleRender();
        }
        return;
      }
      if (dragState && dragState.id === e.pointerId) {
        var dx = e.clientX - dragState.lastX;
        var dy = e.clientY - dragState.lastY;
        dragState.lastX = e.clientX;
        dragState.lastY = e.clientY;
        dragState.moved += Math.abs(dx) + Math.abs(dy);
        if (dragState.moved > 5) {
          anim = null;
          stage.classList.add('dragging');
        }
        rotateByPixels(dx, dy);
      }
    }

    function onPointerUp(e) {
      if (!pointers[e.pointerId]) return;
      delete pointers[e.pointerId];
      var n = pointerList().length;
      if (dragState && dragState.id === e.pointerId) {
        var wasClick = dragState.moved <= 5;
        dragState = null;
        stage.classList.remove('dragging');
        pinch = null;
        if (wasClick) {
          var p = localXY(e);
          handleClick(p.x, p.y);
        }
      } else if (n < 2) {
        pinch = null;
        if (n === 1) {
          var only = pointerList()[0];
          var key = null;
          for (var k in pointers) if (Object.prototype.hasOwnProperty.call(pointers, k)) key = k;
          dragState = { id: Number(key), lastX: only.x, lastY: only.y, moved: 99 };
        }
      }
    }

    function onPointerCancel(e) {
      delete pointers[e.pointerId];
      if (dragState && dragState.id === e.pointerId) {
        dragState = null;
        stage.classList.remove('dragging');
      }
      pinch = null;
    }

    function onWheel(e) {
      if (e.cancelable) e.preventDefault();
      var dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 32;
      else if (e.deltaMode === 2) dy *= 300;
      zoomBy(Math.exp(clamp(dy, -400, 400) * 0.0012));
    }

    function onContextLost(e) {
      if (e && e.preventDefault) e.preventDefault();
      if (api.onFatal) api.onFatal('context');
    }

    function onWinResize() {
      if (active && !destroyed) resize();
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('webglcontextlost', onContextLost);
    window.addEventListener('resize', onWinResize);
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { if (active && !destroyed) resize(); });
      ro.observe(stage);
    }

    /* ---------- 공개 API ---------- */
    function refresh(sc) {
      if (destroyed) return;
      sceneData = sc || (api.getScene ? api.getScene() : null);
      if (!sceneData) return;
      if (sceneData.basemap !== currentBasemap) {
        currentBasemap = sceneData.basemap;
        applyBasemap(currentBasemap);
      }
      var sigChanged = sceneData.slice !== lastSlice || sceneData.selectedProps !== lastSel ||
        sceneData.showBorders !== lastShowBorders || sceneData.lang !== lastLang;
      if (sigChanged) {
        lastSlice = sceneData.slice;
        lastSel = sceneData.selectedProps;
        lastShowBorders = sceneData.showBorders;
        lastLang = sceneData.lang;
        drawPolygons(sceneData);
      }
      scheduleRender();
    }

    function show(opts) {
      opts = opts || {};
      active = true;
      stage.classList.remove('dragging');
      resize();
      if (opts.lat != null && opts.lng != null && !isNaN(opts.lat) && !isNaN(opts.lng)) {
        group.quaternion.copy(quatForCenter(clamp(opts.lat, -89.5, 89.5), opts.lng));
        anim = null;
      }
      refresh(opts.scene || null);
      scheduleRender();
    }

    function hide() {
      active = false;
      if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
      anim = null;
      pointers = {};
      dragState = null;
      pinch = null;
      stage.classList.remove('dragging');
    }

    function getCenter() {
      tmpQ2.copy(group.quaternion).invert();
      tmpV.set(0, 0, 1).applyQuaternion(tmpQ2);
      return vec3ToLatLng(tmpV);
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      active = false;
      if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('resize', onWinResize);
      if (ro) { try { ro.disconnect(); } catch (e6) { /* ignore */ } }
      try { renderer.dispose(); } catch (e7) { /* ignore */ }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      if (labelCanvas.parentNode) labelCanvas.parentNode.removeChild(labelCanvas);
    }

    return {
      ok: true,
      show: show,
      hide: hide,
      refresh: refresh,
      flyTo: flyTo,
      getCenter: getCenter,
      destroy: destroy,
      resize: resize,
      /* 검증용 */
      _debug: function () {
        return {
          center: getCenter(),
          dist: camera.position.z,
          zoomFactor: zoomFactor,
          quaternion: group.quaternion.toArray(),
          width: width, height: height,
          basemap: currentBasemap,
          hasTexture: !!earthMat.map,
          hits: hitPoints.length,
          hitList: hitPoints.map(function (h) { return { x: h.x, y: h.y, r: h.r, kind: h.kind }; })
        };
      }
    };
  }

  window.AtlasGlobe = { version: '1.0', create: create };
})();
