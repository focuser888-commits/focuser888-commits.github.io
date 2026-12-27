/* =========================================================
 * EP34 hourglass-V0 — 沙粒系统（上柱沙体 / 下落沙流 / 底部沙堆）
 * Three.js r147 全局构建（非模块），依赖全局 THREE。
 * 几何按当前进度程序化重建（LatheGeometry），粒子用 THREE.Points。
 * ========================================================= */
(function () {
  'use strict';

  var FULL_FILL_Y  = 3.10;   // t=0 时上柱沙面高度
  var EMPTY_FILL_Y = 1.82;   // t=1 时上柱残余沙面高度
  var APEX_MIN     = 0.31;   // t=0 沙堆顶点高度
  var APEX_MAX     = 1.60;   // t=1 沙堆顶点高度（接近颈部）
  var APEX_POW     = 0.78;   // 堆积增长曲线指数
  var REPOSE_K     = 1.35;   // 休止角系数 cot(约36.5°)
  var STREAM_TOP_Y = 1.69;   // 沙流起点（颈口下方）
  var SAND_MARGIN  = 0.014;  // 沙体与玻璃内壁的安全间距
  var PARTICLES    = 240;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  // 沙粒噪点纹理（颜色 + 凹凸）
  function makeSandTexture() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#c39257';
    g.fillRect(0, 0, 128, 128);
    for (var i = 0; i < 5200; i++) {
      var d = (Math.random() - 0.5) * 20;
      g.fillStyle = 'rgba(' + ((195 + d) | 0) + ',' + ((146 + d * 0.9) | 0) + ',' + ((87 + d * 0.8) | 0) + ',0.5)';
      g.fillRect(Math.random() * 128, Math.random() * 128, 1.0, 1.0);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeBumpTexture() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 128, 128);
    for (var i = 0; i < 6000; i++) {
      var v = (128 + (Math.random() - 0.5) * 60) | 0;
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      g.fillRect(Math.random() * 128, Math.random() * 128, 1.0, 1.0);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(11, 11);
    return tex;
  }

  function create(metrics) {
    var group = new THREE.Group();
    group.name = 'sand-system';

    var sandTex = makeSandTexture();
    var bumpTex = makeBumpTexture();

    var sandMat = new THREE.MeshStandardMaterial({
      color: 0xe8dcc8,
      map: sandTex,
      bumpMap: bumpTex,
      bumpScale: 0.22,
      roughness: 0.95,
      metalness: 0.0,
      opacity: 1.0
    });
    var streamMat = new THREE.MeshStandardMaterial({
      color: 0xb98a52,
      map: sandTex,
      bumpMap: bumpTex,
      bumpScale: 0.12,
      roughness: 1.0,
      metalness: 0.0,
      opacity: 0.96,
      side: THREE.DoubleSide
    });
    var pointsMat = new THREE.PointsMaterial({
      color: 0xc99a5e,
      size: 0.024,
      sizeAttenuation: true,
      opacity: 0.95,
      depthWrite: true
    });

    // --- 上柱沙体 ---
    var upperMesh = new THREE.Mesh(new THREE.BufferGeometry(), sandMat);
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = false;
    group.add(upperMesh);

    // --- 底部沙堆 ---
    var pileMesh = new THREE.Mesh(new THREE.BufferGeometry(), sandMat);
    pileMesh.castShadow = true;
    pileMesh.receiveShadow = true;
    group.add(pileMesh);

    // --- 沙流（细锥柱，原点置于顶端） ---
    var streamGeo = new THREE.CylinderGeometry(0.017, 0.009, 1, 12, 1, true);
    streamGeo.translate(0, -0.5, 0);
    var streamMesh = new THREE.Mesh(streamGeo, streamMat);
    streamMesh.position.y = STREAM_TOP_Y;
    streamMesh.castShadow = false;
    group.add(streamMesh);

    // --- 下落粒子 ---
    var pGeo = new THREE.BufferGeometry();
    var pPos = new Float32Array(PARTICLES * 3);
    var pY = new Float32Array(PARTICLES);
    var pSpd = new Float32Array(PARTICLES);
    var pJX = new Float32Array(PARTICLES);
    var pJZ = new Float32Array(PARTICLES);
    for (var i = 0; i < PARTICLES; i++) {
      pY[i] = APEX_MIN + Math.random() * (STREAM_TOP_Y - APEX_MIN);
      pSpd[i] = 1.9 + Math.random() * 1.5;
      pJX[i] = (Math.random() - 0.5) * 0.036;
      pJZ[i] = (Math.random() - 0.5) * 0.036;
      pPos[i * 3] = pJX[i];
      pPos[i * 3 + 1] = pY[i];
      pPos[i * 3 + 2] = pJZ[i];
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    var points = new THREE.Points(pGeo, pointsMat);
    points.frustumCulled = false;
    group.add(points);

    // --- 状态 ---
    var lastFill = -1, lastApex = -1, curApex = APEX_MIN;
    var flowing = true;

    function V2(x, y) { return new THREE.Vector2(x, y); }

    // 上柱沙体剖面：自颈部沿内壁上行至沙面，顶部带漏斗状凹陷
    function rebuildUpper(yFill) {
      var pts = [];
      var neckTop = metrics.NECK_Y + 0.012;
      pts.push(V2(0.012, neckTop));
      var y;
      var rimR = 0;
      if (yFill > neckTop + 0.10) {
        // 凹陷深度受剩余沙柱高度约束，避免漏斗面切入壁面沙体
        var d = Math.min(0.095, (yFill - neckTop - 0.02) * 0.5);
        for (y = neckTop + 0.02; y < yFill - d - 0.005; y += 0.05) {
          pts.push(V2(Math.max(0.012, metrics.innerRadiusAt(y) - SAND_MARGIN), y));
        }
        rimR = Math.max(0.02, metrics.innerRadiusAt(yFill) - SAND_MARGIN);
        pts.push(V2(rimR, yFill));
        // 顶部漏斗凹陷（流沙涡旋）
        pts.push(V2(rimR * 0.55, yFill - d * 0.55));
        pts.push(V2(rimR * 0.18, yFill - d * 0.85));
        pts.push(V2(0.012, yFill - d));
      } else {
        // 接近排空：仅余颈部一小层
        pts.push(V2(Math.max(0.012, metrics.innerRadiusAt(Math.min(yFill, metrics.NECK_Y + 0.06)) - SAND_MARGIN), yFill));
        pts.push(V2(0.012, yFill - 0.02));
      }
      var geo = new THREE.LatheGeometry(pts, 48);
      upperMesh.geometry.dispose();
      upperMesh.geometry = geo;
    }

    // 沙堆剖面：自底部沿内壁上行，与休止角锥面取交集，收敛于顶点
    function rebuildPile(yApex) {
      var pts = [];
      var yBase = 0.25;
      if (yApex - yBase < 0.035) {
        pts.push(V2(0.012, yBase));
        pts.push(V2(0.012, yApex));
      } else {
        pts.push(V2(0.012, yBase));
        for (var y = yBase + 0.03; y < yApex - 0.01; y += 0.04) {
          var rGlass = Math.max(0.012, metrics.innerRadiusAt(y) - SAND_MARGIN);
          var rCone = (yApex - y) * REPOSE_K;
          var r = Math.min(rGlass, rCone);
          if (r > 0.016) pts.push(V2(r, y));
        }
        pts.push(V2(0.012, yApex));
      }
      var geo = new THREE.LatheGeometry(pts, 56);
      pileMesh.geometry.dispose();
      pileMesh.geometry = geo;
    }

    function apexAt(t) {
      return APEX_MIN + (APEX_MAX - APEX_MIN) * Math.pow(clamp(t, 0, 1), APEX_POW);
    }

    function setProgress(t, force) {
      t = clamp(t, 0, 1);
      var yFill = FULL_FILL_Y - (FULL_FILL_Y - EMPTY_FILL_Y) * t;
      var yApex = apexAt(t);
      if (force || Math.abs(yFill - lastFill) > 0.004) { rebuildUpper(yFill); lastFill = yFill; }
      if (force || Math.abs(yApex - lastApex) > 0.004) { rebuildPile(yApex); lastApex = yApex; }
      curApex = yApex;
      var len = Math.max(0.001, STREAM_TOP_Y - (yApex + 0.02));
      streamMesh.scale.y = len;
      streamMesh.visible = flowing && len > 0.03;
    }

    function setFlowing(f) {
      flowing = !!f;
      points.visible = flowing;
      streamMesh.visible = flowing;
      if (flowing) setProgress(lastFill >= 0 ? (FULL_FILL_Y - lastFill) / (FULL_FILL_Y - EMPTY_FILL_Y) : 0, false);
    }

    function setOpacity(o) {
      o = clamp(o, 0, 1);
      sandMat.opacity = o;
      streamMat.opacity = 0.96 * o;
      pointsMat.opacity = 0.95 * o;
      group.visible = o > 0.015;
      // r147 透射通道不包含透明队列对象：沙体常态保持不透明才能透过玻璃可见；
      // 仅在翻转/重置的淡入淡出过渡期间临时切换为透明。
      var needT = o < 0.999;
      if (sandMat.transparent !== needT) { sandMat.transparent = needT; sandMat.needsUpdate = true; }
      if (streamMat.transparent !== needT) { streamMat.transparent = needT; streamMat.needsUpdate = true; }
      if (pointsMat.transparent !== needT) {
        pointsMat.transparent = needT;
        pointsMat.depthWrite = !needT;
        pointsMat.needsUpdate = true;
      }
    }

    function update(dt) {
      if (!flowing) return;
      var arr = pGeo.attributes.position.array;
      for (var i = 0; i < PARTICLES; i++) {
        pY[i] -= pSpd[i] * dt;
        if (pY[i] < curApex + 0.03) {
          pY[i] = STREAM_TOP_Y - Math.random() * 0.04;
          pJX[i] = (Math.random() - 0.5) * 0.036;
          pJZ[i] = (Math.random() - 0.5) * 0.036;
          pSpd[i] = 1.9 + Math.random() * 1.5;
        }
        arr[i * 3] = pJX[i];
        arr[i * 3 + 1] = pY[i];
        arr[i * 3 + 2] = pJZ[i];
      }
      pGeo.attributes.position.needsUpdate = true;
    }

    setProgress(0, true);
    return {
      group: group,
      setProgress: setProgress,
      setFlowing: setFlowing,
      setOpacity: setOpacity,
      update: update,
      debug: function () {
        return {
          upperVerts: upperMesh.geometry.attributes.position ? upperMesh.geometry.attributes.position.count : 0,
          pileVerts: pileMesh.geometry.attributes.position ? pileMesh.geometry.attributes.position.count : 0,
          groupVisible: group.visible,
          opacity: sandMat.opacity,
          flowing: flowing
        };
      }
    };
  }

  window.SandKit = { create: create };
})();
