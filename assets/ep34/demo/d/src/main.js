/* =========================================================
 * EP34 hourglass-V0 — 主程序：场景 / 灯光 / 交互 / 状态机
 * Three.js r147 全局构建（非模块），依赖全局 THREE、
 * HourglassKit（hourglass.js）、SandKit（sand.js）。
 *
 * URL 参数（用于调试与确定性截图）：
 *   ?view=quarter|front|side   预设机位（给定后关闭自动旋转）
 *   ?t=<秒>                    初始已流逝时间
 *   ?duration=<秒>             总时长（默认 60）
 *   ?freeze=1                  冻结模拟（仍渲染、可交互）
 *   ?noui=1                    隐藏 UI
 *   ?autoflip=1                1.2 秒后自动翻转一次（验证用）
 * ========================================================= */
(function () {
  'use strict';

  function showErr(msg) {
    var el = document.getElementById('err');
    if (el) { el.style.display = 'block'; el.textContent = msg; }
  }
  window.addEventListener('error', function (ev) {
    showErr('JS ERROR: ' + ev.message + (ev.lineno ? ' @line ' + ev.lineno : ''));
  });

  // ---------- URL 参数 ----------
  var q = new URLSearchParams(location.search);
  var params = {
    view: (q.get('view') || '').toLowerCase(),
    t0: parseFloat(q.get('t') || '0') || 0,
    duration: Math.max(5, parseFloat(q.get('duration') || '60') || 60),
    freeze: q.get('freeze') === '1',
    noui: q.get('noui') === '1',
    autoflip: q.get('autoflip') === '1'
  };

  // ---------- 渲染器 ----------
  var container = document.getElementById('app');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  } catch (e) {
    showErr('WebGL 不可用：' + e.message);
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  // ---------- 场景 / 背景 / 雾 ----------
  function makeBackdropTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(256, 195, 60, 256, 256, 445);
    grad.addColorStop(0, '#272d3f');
    grad.addColorStop(0.55, '#12151d');
    grad.addColorStop(1, '#06070b');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  var scene = new THREE.Scene();
  scene.background = makeBackdropTexture();
  scene.fog = new THREE.Fog(0x080a10, 10, 24);

  // ---------- 相机 ----------
  var camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 60);
  var VIEWS = {
    quarter: new THREE.Vector3(4.6, 3.0, 5.4),
    front:   new THREE.Vector3(0, 2.2, 7.4),
    side:    new THREE.Vector3(7.4, 2.2, 0.02)
  };
  camera.position.copy(VIEWS[params.view] || VIEWS.quarter);

  // ---------- 环境反射（PMREM + RoomEnvironment） ----------
  var pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  var envScene = new THREE.RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;

  // ---------- 灯光 ----------
  var key = new THREE.DirectionalLight(0xfff1dd, 1.5);
  key.position.set(4.5, 7.5, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -4.5;
  key.shadow.camera.right = 4.5;
  key.shadow.camera.top = 5.5;
  key.shadow.camera.bottom = -2.0;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 22;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  var fill = new THREE.DirectionalLight(0x9fb4d8, 0.35);
  fill.position.set(-6, 3.5, -2.5);
  scene.add(fill);

  var rim = new THREE.DirectionalLight(0xffffff, 1.05);
  rim.position.set(-2.5, 5.5, -6.5);
  scene.add(rim);

  scene.add(new THREE.HemisphereLight(0x39415a, 0x0c0d12, 0.25));

  // ---------- 地面 ----------
  function makeFloorTexture() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(256, 256, 30, 256, 256, 256);
    grad.addColorStop(0, '#1d212d');
    grad.addColorStop(0.6, '#12141c');
    grad.addColorStop(1, '#0a0b10');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  var floor = new THREE.Mesh(
    new THREE.CircleGeometry(15, 72),
    new THREE.MeshStandardMaterial({
      map: makeFloorTexture(), color: 0x565b63, roughness: 1.0, metalness: 0.05, envMapIntensity: 0.05
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 假接触阴影（环境遮蔽感）
  function makeBlobTexture() {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0,0,0,0.85)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }
  var blob = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 5.8),
    new THREE.MeshBasicMaterial({ map: makeBlobTexture(), transparent: true, opacity: 0.5, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.004;
  scene.add(blob);

  // ---------- 沙漏（pivot 居中，便于绕中心翻转） ----------
  var pivot = new THREE.Group();
  pivot.position.y = 1.75;
  var innerGroup = new THREE.Group();
  innerGroup.position.y = -1.75;
  pivot.add(innerGroup);
  scene.add(pivot);

  var hg = window.HourglassKit.build();
  innerGroup.add(hg.group);
  var sand = window.SandKit.create(hg.metrics);
  innerGroup.add(sand.group);

  // 调试：隐藏玻璃直接观察沙体（?noglass=1，验证用）
  if (q.get('noglass') === '1') {
    hg.group.traverse(function (o) { if (o.name === 'glass') o.visible = false; });
  }

  // ---------- 控制器 ----------
  var controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.62, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 3.2;
  controls.maxDistance = 16;
  controls.maxPolarAngle = 1.52;
  controls.enablePan = false;
  controls.autoRotate = !(q.has('view')) && !params.freeze;
  controls.autoRotateSpeed = 0.55;
  controls.addEventListener('start', function () { controls.autoRotate = false; });
  controls.update();

  // ---------- UI ----------
  if (params.noui) {
    var uiEl = document.getElementById('ui');
    if (uiEl) uiEl.style.display = 'none';
  }
  var elapsedEl = document.getElementById('elapsed');
  var totalEl = document.getElementById('total');
  var barFill = document.getElementById('barfill');
  var pctEl = document.getElementById('pct');
  var btnFlip = document.getElementById('btnFlip');
  var btnReset = document.getElementById('btnReset');
  var doneEl = document.getElementById('done');

  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  totalEl.textContent = fmt(params.duration);

  // ---------- 状态机 ----------
  var DURATION = params.duration;
  var elapsed = Math.min(Math.max(params.t0, 0), DURATION);
  var mode = 'running'; // running | flipping | resetting | done
  var flipFrom = 0, flipStart = 0, resetStart = 0;
  var sandOpacity = 1, sandOpacityTarget = 1;
  var FLIP_DUR = 1.15;
  var lastTimerStr = '', lastPct = -1;

  function enterDone() {
    mode = 'done';
    sand.setProgress(1, true);
    sand.setFlowing(false);
    doneEl.classList.add('show');
    btnFlip.classList.add('pulse');
  }

  function startFlip() {
    if (mode === 'flipping' || mode === 'resetting') return;
    mode = 'flipping';
    flipFrom = pivot.rotation.z;
    flipStart = clock.elapsedTime;
    sandOpacityTarget = 0;
    sand.setFlowing(false);
    btnFlip.disabled = true;
    doneEl.classList.remove('show');
    btnFlip.classList.remove('pulse');
  }

  function startReset() {
    if (mode === 'flipping' || mode === 'resetting') return;
    mode = 'resetting';
    resetStart = clock.elapsedTime;
    sandOpacityTarget = 0;
    sand.setFlowing(false);
  }

  btnFlip.addEventListener('click', startFlip);
  btnReset.addEventListener('click', startReset);
  window.addEventListener('keydown', function (ev) {
    if (ev.code === 'Space') { ev.preventDefault(); startFlip(); }
    else if (ev.code === 'KeyR') { startReset(); }
  });

  if (elapsed >= DURATION) enterDone();
  else sand.setProgress(elapsed / DURATION, true);

  // ---------- 主循环 ----------
  var clock = new THREE.Clock();

  function easeInOutCubic(k) {
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  }

  function animate() {
    requestAnimationFrame(animate);
    var dt = Math.min(clock.getDelta(), 0.05);
    var now = clock.elapsedTime;

    // 沙体淡入淡出（翻转/重置过渡）
    if (Math.abs(sandOpacity - sandOpacityTarget) > 0.001) {
      sandOpacity += (sandOpacityTarget - sandOpacity) * Math.min(1, dt * 7);
      if (Math.abs(sandOpacity - sandOpacityTarget) <= 0.001) sandOpacity = sandOpacityTarget;
      sand.setOpacity(sandOpacity);
    }

    if (mode === 'flipping') {
      var k = Math.min(1, (now - flipStart) / FLIP_DUR);
      pivot.rotation.z = flipFrom + Math.PI * easeInOutCubic(k);
      if (k >= 1) {
        pivot.rotation.z = 0; // 翻转 180° 后几何自对称，归零保证沙体状态一致
        elapsed = 0;
        sand.setProgress(0, true);
        sandOpacityTarget = 1;
        mode = 'running';
        sand.setFlowing(true);
        btnFlip.disabled = false;
      }
    } else if (mode === 'resetting') {
      if (now - resetStart > 0.34 && sandOpacity < 0.06) {
        elapsed = 0;
        sand.setProgress(0, true);
        sandOpacityTarget = 1;
        mode = 'running';
        sand.setFlowing(true);
      }
    } else if (mode === 'running' && !params.freeze) {
      elapsed += dt;
      if (elapsed >= DURATION) {
        elapsed = DURATION;
        enterDone();
      } else {
        sand.setProgress(elapsed / DURATION, false);
      }
    }

    if (!params.freeze && mode === 'running') sand.update(dt);

    // 计时 UI
    var eStr = fmt(elapsed);
    if (eStr !== lastTimerStr) { elapsedEl.textContent = eStr; lastTimerStr = eStr; }
    var pct = Math.round(elapsed / DURATION * 100);
    if (pct !== lastPct) {
      barFill.style.width = pct + '%';
      pctEl.textContent = pct + '%';
      lastPct = pct;
    }

    controls.update();
    renderer.render(scene, camera);

    if (probeOn && pd) {
      var sd = sand.debug();
      pd.textContent = 'THREE r' + THREE.REVISION +
        ' · calls=' + renderer.info.render.calls +
        ' tris=' + renderer.info.render.triangles +
        ' · mode=' + mode + ' t=' + elapsed.toFixed(1) +
        ' · upperV=' + sd.upperVerts + ' pileV=' + sd.pileVerts +
        ' vis=' + sd.groupVisible + ' op=' + sd.opacity.toFixed(2) +
        ' flow=' + sd.flowing;
    }
  }
  animate();

  // ---------- 自适应 ----------
  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------- 探针信息（验证用） ----------
  var probeOn = q.get('probe') === '1';
  var pd = null;
  if (probeOn) {
    pd = document.createElement('div');
    pd.style.cssText = 'position:fixed;top:40px;left:50%;transform:translateX(-50%);z-index:98;font:12px Consolas,monospace;color:#9f9;background:rgba(0,40,0,.8);padding:6px 14px;border-radius:8px;';
    document.body.appendChild(pd);
  }

  // ---------- 自动翻转（验证用） ----------
  if (params.autoflip) {
    setTimeout(startFlip, 1200);
  }

  // ---------- 调试接口 ----------
  window.__V0 = {
    flip: startFlip,
    reset: startReset,
    setElapsed: function (s) {
      elapsed = Math.min(Math.max(s, 0), DURATION);
      if (mode === 'done' && elapsed < DURATION) { mode = 'running'; doneEl.classList.remove('show'); }
      sand.setProgress(elapsed / DURATION, true);
    },
    get mode() { return mode; },
    get elapsed() { return elapsed; }
  };
})();
