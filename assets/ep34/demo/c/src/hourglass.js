/* =========================================================
 * EP34 hourglass-V0 — 沙漏本体构建（玻璃 / 木质底座 / 金属立柱）
 * Three.js r147 全局构建（非模块），依赖全局 THREE。
 * 所有几何程序化生成，无外部资产。
 * ========================================================= */
(function () {
  'use strict';

  // ---------- 关键尺寸（与沙粒系统共享） ----------
  var GLASS_BOTTOM_Y = 0.20;  // 玻璃底端（埋入底座）
  var GLASS_TOP_Y    = 3.30;  // 玻璃顶端（埋入底座）
  var NECK_Y         = 1.75;  // 腰部（瓶颈）中心
  var WALL           = 0.04;  // 玻璃壁厚
  var NECK_OUTER_R   = 0.09;  // 瓶颈外半径
  var PIVOT_Y        = 1.75;  // 翻转轴心高度（沙漏几何中心）

  // 外轮廓控制点 (r, y)，自底向上，关于腰部上下对称
  var CTRL = [
    [0.62, 0.20], [0.92, 0.46], [1.02, 0.80], [0.76, 1.22],
    [0.26, 1.55], [NECK_OUTER_R, NECK_Y],
    [0.26, 1.95], [0.76, 2.28], [1.02, 2.70], [0.92, 3.04], [0.62, 3.30]
  ];

  // ---------- 轮廓采样与法向偏移 ----------
  function buildOuterSamples(n) {
    var v3 = CTRL.map(function (p) { return new THREE.Vector3(p[0], p[1], 0); });
    var curve = new THREE.CatmullRomCurve3(v3, false, 'catmullrom', 0.5);
    return curve.getPoints(n - 1); // 返回 n 个点（含端点）
  }

  // 沿外轮廓法向（指向外侧）内缩 WALL 得到内壁采样
  function buildInnerSamples(outer) {
    var inner = [];
    for (var i = 0; i < outer.length; i++) {
      var prev = outer[Math.max(0, i - 1)];
      var next = outer[Math.min(outer.length - 1, i + 1)];
      var tx = next.x - prev.x;
      var ty = next.y - prev.y;
      var len = Math.sqrt(tx * tx + ty * ty) || 1;
      // 外法向 = (ty, -tx)（自底向上遍历，指向远离轴心一侧）
      var nx = ty / len;
      var ny = -tx / len;
      var r = Math.max(0.02, outer[i].x - WALL * nx);
      inner.push(new THREE.Vector2(r, outer[i].y - WALL * ny));
    }
    // 保证 y 单调递增（供 innerRadiusAt 插值）
    inner.sort(function (a, b) { return a.y - b.y; });
    return inner;
  }

  // 由内外壁组成封闭剖面（外壁底->顶，顶缘环，内壁顶->底，底缘环闭合）
  function buildGlassProfile(outer, inner) {
    var pts = [];
    var i;
    for (i = 0; i < outer.length; i++) pts.push(new THREE.Vector2(outer[i].x, outer[i].y));
    for (i = inner.length - 1; i >= 0; i--) pts.push(new THREE.Vector2(inner[i].x, inner[i].y));
    pts.push(new THREE.Vector2(outer[0].x, outer[0].y)); // 闭合底缘
    return pts;
  }

  // ---------- 程序化纹理 ----------
  function makeWoodTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    var g = c.getContext('2d');
    g.fillStyle = '#4a3423';
    g.fillRect(0, 0, 512, 256);
    // 木纹：波状横向条纹
    for (var i = 0; i < 110; i++) {
      var y0 = Math.random() * 256;
      var dark = Math.random() < 0.55;
      g.strokeStyle = dark
        ? 'rgba(38, 25, 14, ' + (0.05 + Math.random() * 0.13) + ')'
        : 'rgba(122, 90, 58, ' + (0.04 + Math.random() * 0.09) + ')';
      g.lineWidth = 0.6 + Math.random() * 2.4;
      g.beginPath();
      var amp = 1.5 + Math.random() * 4;
      var ph = Math.random() * Math.PI * 2;
      for (var x = 0; x <= 512; x += 16) {
        var y = y0 + Math.sin(x * 0.02 + ph) * amp + Math.sin(x * 0.11 + ph * 2) * amp * 0.3;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // 细噪点
    for (var j = 0; j < 2600; j++) {
      var v = Math.random() < 0.5 ? 0 : 90;
      g.fillStyle = 'rgba(' + v + ',' + (v * 0.7 | 0) + ',40,' + (Math.random() * 0.05) + ')';
      g.fillRect(Math.random() * 512, Math.random() * 256, 1.4, 1.4);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  // ---------- 构建 ----------
  function build() {
    var group = new THREE.Group();
    group.name = 'hourglass';

    var outer = buildOuterSamples(64);
    var inner = buildInnerSamples(outer);
    var profile = buildGlassProfile(outer, inner);

    // --- 玻璃（封闭双壁旋成体，透射材质） ---
    var glassGeo = new THREE.LatheGeometry(profile, 96);
    var glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness:0,
      roughness: 0.045,
      transmission: 1.0,
      thickness: 0.30,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.5,
      specularIntensity: 1.0,
      attenuationColor: new THREE.Color(0xe8f0f4),
      attenuationDistance: 2.8,
      side: THREE.FrontSide
    });
    var glass = new THREE.Mesh(glassGeo, glassMat);
    glass.name = 'glass';
    glass.castShadow = false;          // 玻璃不投实体阴影
    glass.receiveShadow = false;
    group.add(glass);

    // --- 材质：木 / 金 ---
    var woodTex = makeWoodTexture();
    var woodMat = new THREE.MeshPhysicalMaterial({
      color: 0x8a6a4d,
      map: woodTex,
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.7
    });
    var goldMat = new THREE.MeshStandardMaterial({
      color: 0xbe9247,
      metalness: 1.0,
      roughness: 0.36,
      envMapIntensity: 1.0
    });

    function addMesh(geo, mat, y, cast, recv) {
      var m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.castShadow = !!cast;
      m.receiveShadow = !!recv;
      group.add(m);
      return m;
    }

    // --- 底座（底/顶镜像结构） ---
    // 底：主盘 [0, 0.22]，金饰环 y=0.22，托盘 [0.22, 0.29]，玻璃入口饰环 y≈0.30
    addMesh(new THREE.CylinderGeometry(1.42, 1.52, 0.22, 96), woodMat, 0.11, true, true);
    var trimB = addMesh(new THREE.TorusGeometry(1.43, 0.022, 16, 96), goldMat, 0.22, true, false);
    trimB.rotation.x = Math.PI / 2;
    addMesh(new THREE.CylinderGeometry(1.36, 1.40, 0.07, 96), woodMat, 0.255, true, true);
    var collarB = addMesh(new THREE.TorusGeometry(0.74, 0.018, 12, 72), goldMat, 0.30, true, false);
    collarB.rotation.x = Math.PI / 2;

    // 顶：镜像 y -> 3.50 - y
    addMesh(new THREE.CylinderGeometry(1.52, 1.42, 0.22, 96), woodMat, 3.39, true, true);
    var trimT = addMesh(new THREE.TorusGeometry(1.43, 0.022, 16, 96), goldMat, 3.28, true, false);
    trimT.rotation.x = Math.PI / 2;
    addMesh(new THREE.CylinderGeometry(1.40, 1.36, 0.07, 96), woodMat, 3.245, true, true);
    var collarT = addMesh(new THREE.TorusGeometry(0.74, 0.018, 12, 72), goldMat, 3.20, true, false);
    collarT.rotation.x = Math.PI / 2;

    // --- 三根金属立柱（避开正前方） ---
    var pillarGeo = new THREE.CylinderGeometry(0.042, 0.042, 2.92, 20);
    [30, 150, 270].forEach(function (deg) {
      var a = deg * Math.PI / 180;
      var p = new THREE.Mesh(pillarGeo, goldMat);
      p.position.set(Math.cos(a) * 1.30, PIVOT_Y, Math.sin(a) * 1.30);
      p.castShadow = true;
      p.receiveShadow = true;
      group.add(p);
    });

    // --- 内壁半径查询（供沙粒系统） ---
    function innerRadiusAt(y) {
      var lo = 0, hi = inner.length - 1;
      if (y <= inner[0].y) return inner[0].x;
      if (y >= inner[hi].y) return inner[hi].x;
      while (hi - lo > 1) {
        var mid = (lo + hi) >> 1;
        if (inner[mid].y <= y) lo = mid; else hi = mid;
      }
      var a = inner[lo], b = inner[hi];
      var t = (y - a.y) / ((b.y - a.y) || 1);
      return a.x + (b.x - a.x) * t;
    }

    var metrics = {
      NECK_Y: NECK_Y,
      GLASS_BOTTOM_Y: GLASS_BOTTOM_Y,
      GLASS_TOP_Y: GLASS_TOP_Y,
      PIVOT_Y: PIVOT_Y,
      NECK_INNER_R: innerRadiusAt(NECK_Y),
      innerBottomY: inner[0].y,
      innerTopY: inner[inner.length - 1].y,
      innerRadiusAt: innerRadiusAt
    };

    return { group: group, metrics: metrics };
  }

  window.HourglassKit = { build: build };
})();
