/**
 * three-scene.js — Legendary 3D WebGL Background
 *
 * - PMREMGenerator procedural studio environment map + ACESFilmicToneMapping
 * - EffectComposer + RenderPass + UnrealBloomPass (desktop HDR bloom with fallback)
 * - Custom GLSL ShaderMaterial Fresnel/wave-displaced neural core + click shockwave
 * - Section-aware color morphing across scroll depth
 * - Atmospheric back-side Fresnel glow halo
 * - MeshPhysicalMaterial refractive glass shell + wireframe geodesic overlay
 * - Titanium/bronze gyroscopic rings + 3 clickable orbiting project satellites (Raycaster)
 * - InstancedMesh constellation nodes + additive particle dust
 * - Interactive Orbit 3D Mode (drag, zoom, hover tooltip, click-to-open case study)
 */
(function () {
  'use strict';

  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  if (prefersReducedMotion) return;

  const canvas = document.getElementById('webgl-bg');
  if (!canvas) return;

  let gl;
  try {
    gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
  } catch (_) {
    /* ignore */
  }
  if (!gl) {
    canvas.style.display = 'none';
    return;
  }

  const THREE = window.THREE;
  if (!THREE) return;

  const IS_MOBILE = window.innerWidth < 768;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const CONSTELLATION_COUNT = IS_MOBILE ? 120 : 340;

  /* ── Renderer ────────────────────────────────────────────── */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !IS_MOBILE,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(DPR);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }

  /* ── Scene & Camera ──────────────────────────────────────── */
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x06070a, 0.055);

  const camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.set(0, 0.3, 5.5);

  /* ── Post-Processing (EffectComposer + UnrealBloomPass) ──── */
  let composer = null;
  let bloomPass = null;
  if (
    !IS_MOBILE &&
    typeof THREE.EffectComposer === 'function' &&
    typeof THREE.RenderPass === 'function' &&
    typeof THREE.UnrealBloomPass === 'function'
  ) {
    composer = new THREE.EffectComposer(renderer);
    composer.setPixelRatio(DPR);
    composer.setSize(window.innerWidth, window.innerHeight);
    composer.addPass(new THREE.RenderPass(scene, camera));
    bloomPass = new THREE.UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.38,
      0.55,
      0.72
    );
    composer.addPass(bloomPass);
  }

  /* ── Environment Map (procedural studio) ─────────────────── */
  const pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const envGeo = new THREE.SphereGeometry(10, 32, 16);
  const envMat = new THREE.MeshBasicMaterial({
    side: THREE.BackSide,
    color: 0x0b0e14,
  });
  envScene.add(new THREE.Mesh(envGeo, envMat));

  const envPanels = [
    { pos: [5, 3, -5], size: [4, 4], color: 0x38bdf8 },
    { pos: [-5, 2, 3], size: [3, 3], color: 0x2dd4bf },
    { pos: [0, -4, 5], size: [5, 2], color: 0xfbbf24 },
  ];
  const createdEnvMeshes = envPanels.map((p) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(p.size[0], p.size[1]),
      new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide })
    );
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    return mesh;
  });

  const envRT = pmremGen.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;

  envGeo.dispose();
  envMat.dispose();
  createdEnvMeshes.forEach((m) => {
    m.geometry.dispose();
    m.material.dispose();
  });

  /* ── Lighting ────────────────────────────────────────────── */
  scene.add(new THREE.AmbientLight(0x1e293b, 0.4));

  const keyLight = new THREE.DirectionalLight(0xe0f2fe, 0.8);
  keyLight.position.set(4, 5, 4);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x38bdf8, 1.4, 16);
  rimLight.position.set(-3, 2, -3);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0x2dd4bf, 0.75, 14);
  fillLight.position.set(3, -2, 2);
  scene.add(fillLight);

  /* ── Main Rig (Group) ────────────────────────────────────── */
  const rig = new THREE.Group();
  rig.position.set(IS_MOBILE ? 2 : 3.05, -0.55, 0);
  rig.scale.setScalar(IS_MOBILE ? 0.35 : 0.45);
  scene.add(rig);

  /* ── 1. Neural Core — Custom GLSL ShaderMaterial ─────────── */
  const coreGeo = new THREE.IcosahedronGeometry(0.9, IS_MOBILE ? 16 : 24);
  const coreMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uColor1: { value: new THREE.Color(0x0ea5e9) },
      uColor2: { value: new THREE.Color(0x38bdf8) },
      uColor3: { value: new THREE.Color(0x2dd4bf) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying float vDisplacement;

      vec3 mod289(vec3 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
      vec4 mod289(vec4 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
      vec4 permute(vec4 x) { return mod289((x * 34.0 + 1.0) * x); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

      float snoise(vec3 v) {
        const vec2 C = vec2(1.0/6.0, 1.0/3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod289(i);
        vec4 p = permute(permute(permute(
          i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 0.142857142857;
        vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x = x_ * ns.x + ns.yyyy;
        vec4 y = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);
        vec4 s0 = floor(b0)*2.0 + 1.0;
        vec4 s1 = floor(b1)*2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
        p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m*m, vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
      }

      void main() {
        vNormal = normalize(normalMatrix * normal);
        float noise = snoise(position * 2.0 + uTime * 0.12) * 0.025;
        noise += snoise(position * 4.0 - uTime * 0.2) * 0.01;
        float pulseWave = sin(position.y * 8.0 - uTime * 4.0) * 0.035 * uPulse;
        vec3 displaced = position + normal * (noise + pulseWave + uPulse * 0.025);
        vDisplacement = noise + pulseWave;
        vPosition = (modelViewMatrix * vec4(displaced, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      uniform vec3 uColor1;
      uniform vec3 uColor2;
      uniform vec3 uColor3;
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying float vDisplacement;

      void main() {
        vec3 viewDir = normalize(-vPosition);
        float fresnel = pow(1.0 - max(dot(viewDir, vNormal), 0.0), 3.0);

        float t = sin(vNormal.y * 2.0 + uTime * 0.4) * 0.5 + 0.5;
        vec3 color = mix(uColor1, uColor2, t);
        color = mix(color, uColor3, fresnel * 0.72);

        float glow = smoothstep(0.02, 0.12, abs(vDisplacement));
        color += uColor2 * glow * (0.45 + uPulse * 0.75);
        color += vec3(0.6, 0.85, 1.0) * fresnel * (0.5 + uPulse * 0.4);

        float alpha = 0.82 + fresnel * 0.18;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  rig.add(core);

  /* ── 1b. Atmospheric Glow Halo ───────────────────────────── */
  const haloGeo = new THREE.SphereGeometry(1.42, 32, 32);
  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x38bdf8) },
      uPulse: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uPulse;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float intensity = pow(0.62 - dot(vNormal, normalize(vViewPos)), 3.2);
        intensity = clamp(intensity, 0.0, 1.0) * (0.35 + uPulse * 0.45);
        gl_FragColor = vec4(uColor, intensity);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  rig.add(halo);

  /* ── 2. Glass Shell — MeshPhysicalMaterial ────────────────── */
  const shellGeo = new THREE.SphereGeometry(1.12, 64, 48);
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xe7f2ff,
    metalness: 0.0,
    roughness: 0.12,
  transmission: 0.76,
  clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    ior: 1.48,
    envMapIntensity: 1.2,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });
  const shell = new THREE.Mesh(shellGeo, shellMat);
  rig.add(shell);

  /* ── 3. Wireframe Geodesic Overlay ───────────────────────── */
  const wireGeo = new THREE.IcosahedronGeometry(1.2, 1);
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.14,
  });
  const wireframe = new THREE.Mesh(wireGeo, wireMat);
  rig.add(wireframe);

  /* ── 4. Gyroscopic Rings ─────────────────────────────────── */
  function createRing(radius, tube, color, emissiveColor) {
    const geo = new THREE.TorusGeometry(radius, tube, 16, 100);
    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.88,
      roughness: 0.14,
      emissive: emissiveColor,
      emissiveIntensity: 0.35,
      envMapIntensity: 2.0,
    });
    return new THREE.Mesh(geo, mat);
  }

  const ring1 = createRing(1.7, 0.012, 0x94a3b8, 0x38bdf8);
  ring1.rotation.x = Math.PI * 0.5;
  rig.add(ring1);

  const ring2 = createRing(2.0, 0.008, 0x64748b, 0x2dd4bf);
  ring2.rotation.x = Math.PI * 0.35;
  ring2.rotation.z = Math.PI * 0.25;
  rig.add(ring2);

  const ring3 = createRing(2.3, 0.006, 0x78716c, 0xfbbf24);
  ring3.rotation.x = Math.PI * 0.65;
  ring3.rotation.z = -Math.PI * 0.15;
  rig.add(ring3);

  /* ── 4b. Orbiting Clickable Satellite Project Nodes ──────── */
  const satelliteConfigs = [
    {
      radius: 1.7,
      speed: 0.55,
      phase: 0,
      color: 0x7dd3fc,
      tiltX: Math.PI * 0.5,
      tiltZ: 0,
      caseStudy: 'brandguard',
      label: '01 · BrandGuard (Click to Inspect)',
    },
    {
      radius: 2.0,
      speed: -0.42,
      phase: 2.1,
      color: 0x2dd4bf,
      tiltX: Math.PI * 0.35,
      tiltZ: Math.PI * 0.25,
      caseStudy: 'timetable',
      label: '02 · College Timetable (Click to Inspect)',
    },
    {
      radius: 2.3,
      speed: 0.32,
      phase: 4.2,
      color: 0xfbbf24,
      tiltX: Math.PI * 0.65,
      tiltZ: -Math.PI * 0.15,
      caseStudy: 'snai',
      label: '03 · SnAI Token Lab (Click to Inspect)',
    },
  ];

  const clickableSatellites = [];
  const satellites = satelliteConfigs.map((cfg) => {
    const group = new THREE.Group();
    group.rotation.x = cfg.tiltX;
    group.rotation.z = cfg.tiltZ;

    const satMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 0.95,
        metalness: 0.6,
        roughness: 0.2,
      })
    );
    satMesh.userData = { caseStudy: cfg.caseStudy, label: cfg.label };
    group.add(satMesh);
    rig.add(group);
    clickableSatellites.push(satMesh);
    return { ...cfg, mesh: satMesh };
  });
  const orbitDetails = [wireframe, ring1, ring2, ring3, ...satellites.map((satellite) => satellite.mesh)];
  orbitDetails.forEach((detail) => {
    detail.visible = false;
  });

  /* ── 5. Constellation Nodes — InstancedMesh ──────────────── */
  const nodeGeo = new THREE.SphereGeometry(0.015, 6, 6);
  const nodeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.65,
  });
  const nodes = new THREE.InstancedMesh(nodeGeo, nodeMat, CONSTELLATION_COUNT);
  const dummy = new THREE.Object3D();
  const nodePositions = [];

  for (let i = 0; i < CONSTELLATION_COUNT; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = 3 + Math.random() * 7;
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.sin(phi) * Math.sin(theta);
    const z = r * Math.cos(phi);
    dummy.position.set(x, y, z);
    const s = 0.5 + Math.random() * 1.5;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    nodes.setMatrixAt(i, dummy.matrix);
    nodePositions.push({ x, y, z, speed: 0.1 + Math.random() * 0.3 });
  }
  scene.add(nodes);
  nodes.visible = false;

  /* ── 6. Floating Particle Dust ───────────────────────────── */
  const dustCount = IS_MOBILE ? 140 : 360;
  const dustGeo = new THREE.BufferGeometry();
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 20;
    dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 20;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 20;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));

  const dustMat = new THREE.PointsMaterial({
    color: 0x7dd3fc,
    size: 0.014,
    transparent: true,
    opacity: 0.2,
    sizeAttenuation: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  /* ── Section-Aware Palette Stops ─────────────────────────── */
  const paletteStops = [
    { c1: new THREE.Color(0x0ea5e9), c2: new THREE.Color(0x38bdf8), c3: new THREE.Color(0x2dd4bf) },
    { c1: new THREE.Color(0x0284c7), c2: new THREE.Color(0x2dd4bf), c3: new THREE.Color(0x67e8f9) },
    { c1: new THREE.Color(0x0ea5e9), c2: new THREE.Color(0x2dd4bf), c3: new THREE.Color(0xfbbf24) },
    { c1: new THREE.Color(0x38bdf8), c2: new THREE.Color(0xfbbf24), c3: new THREE.Color(0x2dd4bf) },
  ];
  const lerpColor = new THREE.Color();
  let selectedAccent = null;

  /* ── Raycaster & Interaction State ───────────────────────── */
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const orbitTooltip = document.getElementById('orbit-tooltip');

  let mouseX = 0;
  let mouseY = 0;
  let targetMouseX = 0;
  let targetMouseY = 0;
  let scrollY = 0;
  let pulseStrength = 0;
  let hoveredSatellite = null;

  let orbitMode = false;
  let isDragging = false;
  let didDrag = false;
  let prevPointer = { x: 0, y: 0 };
  let orbitRot = { x: 0, y: 0 };
  let targetOrbitRot = { x: 0, y: 0 };
  let orbitZoom = 5.5;
  let targetOrbitZoom = 5.5;

  document.addEventListener('mousemove', (e) => {
    targetMouseX = (e.clientX / window.innerWidth) * 2 - 1;
    targetMouseY = -(e.clientY / window.innerHeight) * 2 + 1;
    pointerNDC.set(targetMouseX, targetMouseY);

    if (orbitMode && orbitTooltip && hoveredSatellite) {
      orbitTooltip.style.left = e.clientX + 14 + 'px';
      orbitTooltip.style.top = e.clientY + 14 + 'px';
    }

    if (orbitMode && isDragging) {
      const dx = e.clientX - prevPointer.x;
      const dy = e.clientY - prevPointer.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) didDrag = true;
      targetOrbitRot.y += dx * 0.008;
      targetOrbitRot.x += dy * 0.008;
      prevPointer = { x: e.clientX, y: e.clientY };
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!orbitMode) return;
    isDragging = true;
    didDrag = false;
    prevPointer = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener('pointerup', () => {
    if (orbitMode && isDragging && !didDrag) {
      if (hoveredSatellite && window.PortfolioUI && window.PortfolioUI.openModal) {
        window.PortfolioUI.openModal(hoveredSatellite.userData.caseStudy);
      } else {
        pulseStrength = 1.0;
      }
    }
    isDragging = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!orbitMode) return;
      e.preventDefault();
      targetOrbitZoom = Math.max(2.8, Math.min(9.0, targetOrbitZoom + e.deltaY * 0.004));
    },
    { passive: false }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 0) {
        targetMouseX = (e.touches[0].clientX / window.innerWidth) * 2 - 1;
        targetMouseY = -(e.touches[0].clientY / window.innerHeight) * 2 + 1;
      }
    },
    { passive: true }
  );

  window.addEventListener(
    'scroll',
    () => {
      scrollY = window.scrollY;
    },
    { passive: true }
  );

  /* ── Public 3D Control API ───────────────────────────────── */
  window.Portfolio3D = {
    triggerPulse() {
      pulseStrength = 1.0;
    },
    setAccentColor(hex) {
      selectedAccent = new THREE.Color(hex);
      const hsl = {};
      selectedAccent.getHSL(hsl);
      const mid = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 0.86), Math.min(0.78, hsl.l + 0.2));
      const highlight = new THREE.Color().setHSL((hsl.h + 0.12) % 1, Math.min(0.9, hsl.s * 0.72), 0.72);
      coreMat.uniforms.uColor1.value.copy(selectedAccent).multiplyScalar(0.58);
      coreMat.uniforms.uColor2.value.copy(mid);
      coreMat.uniforms.uColor3.value.copy(highlight);
      haloMat.uniforms.uColor.value.copy(mid);
      rimLight.color.copy(mid);
      wireMat.color.copy(selectedAccent);
      document.documentElement.style.setProperty('--accent', hex);
    },
    resetAccentColor() {
      selectedAccent = null;
      document.documentElement.style.removeProperty('--accent');
    },
    setOrbitMode(enabled) {
      orbitMode = Boolean(enabled);
      document.body.classList.toggle('orbit-mode', orbitMode);
      const compact = window.innerWidth < 768;
      rig.position.set(orbitMode ? 0 : compact ? 2 : 3.05, orbitMode ? 0 : -0.55, 0);
      rig.scale.setScalar(orbitMode ? 1 : compact ? 0.35 : 0.45);
      orbitDetails.forEach((detail) => {
        detail.visible = orbitMode;
      });
      nodes.visible = orbitMode;
      if (!orbitMode && orbitTooltip) {
        orbitTooltip.classList.remove('visible');
        canvas.style.cursor = '';
      }
    },
    resetView() {
      targetOrbitRot = { x: 0, y: 0 };
      targetOrbitZoom = 5.5;
      pulseStrength = 0.6;
    },
  };

  /* ── Resize Handler ──────────────────────────────────────── */
  function onResize() {
    const compact = window.innerWidth < 768;
    if (!orbitMode) {
      rig.position.set(compact ? 2 : 3.05, -0.55, 0);
      rig.scale.setScalar(compact ? 0.35 : 0.45);
    }
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) composer.setSize(window.innerWidth, window.innerHeight);
    if (bloomPass) bloomPass.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  /* ── Visibility Pause ────────────────────────────────────── */
  let isVisible = true;
  document.addEventListener('visibilitychange', () => {
    isVisible = !document.hidden;
  });

  /* ── Animation Loop ──────────────────────────────────────── */
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    if (!isVisible) return;

    const elapsed = clock.getElapsedTime();

    mouseX += (targetMouseX - mouseX) * 0.04;
    mouseY += (targetMouseY - mouseY) * 0.04;

    pulseStrength *= 0.94;
    if (pulseStrength < 0.002) pulseStrength = 0;

    const scrollDenom =
      document.documentElement.scrollHeight - window.innerHeight || 1;
    const scrollNorm = Math.min(1, Math.max(0, scrollY / scrollDenom));

    // Section-aware shader color morphing
    const stopPos = scrollNorm * (paletteStops.length - 1);
    const idx = Math.min(paletteStops.length - 2, Math.floor(stopPos));
    const frac = stopPos - idx;
    const a = paletteStops[idx];
    const b = paletteStops[idx + 1];
    coreMat.uniforms.uColor1.value.copy(lerpColor.copy(a.c1).lerp(b.c1, frac));
    coreMat.uniforms.uColor2.value.copy(lerpColor.copy(a.c2).lerp(b.c2, frac));
    coreMat.uniforms.uColor3.value.copy(lerpColor.copy(a.c3).lerp(b.c3, frac));
    rimLight.color.copy(coreMat.uniforms.uColor2.value);
    if (selectedAccent) {
      const hue = {};
      selectedAccent.getHSL(hue);
      coreMat.uniforms.uColor1.value.copy(selectedAccent).multiplyScalar(0.58);
      coreMat.uniforms.uColor2.value.setHSL(hue.h, Math.min(1, hue.s * 0.86), Math.min(0.78, hue.l + 0.2));
      coreMat.uniforms.uColor3.value.setHSL((hue.h + 0.12) % 1, Math.min(0.9, hue.s * 0.72), 0.72);
      rimLight.color.copy(coreMat.uniforms.uColor2.value);
      haloMat.uniforms.uColor.value.copy(coreMat.uniforms.uColor2.value);
    }

    if (orbitMode) {
      orbitRot.x += (targetOrbitRot.x - orbitRot.x) * 0.08;
      orbitRot.y += (targetOrbitRot.y - orbitRot.y) * 0.08;
      orbitZoom += (targetOrbitZoom - orbitZoom) * 0.08;
      camera.position.set(0, 0.15, orbitZoom);
      camera.lookAt(0, 0, 0);
      rig.rotation.y = orbitRot.y;
      rig.rotation.x = orbitRot.x;

      // Raycast satellites in Orbit Mode
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(clickableSatellites);
      hoveredSatellite = hits.length > 0 ? hits[0].object : null;
      canvas.style.cursor = hoveredSatellite ? 'pointer' : isDragging ? 'grabbing' : 'grab';
      if (orbitTooltip) {
        if (hoveredSatellite) {
          orbitTooltip.textContent = hoveredSatellite.userData.label;
          orbitTooltip.classList.add('visible');
        } else {
          orbitTooltip.classList.remove('visible');
        }
      }
    } else {
      hoveredSatellite = null;
      camera.position.y = 0.3 - scrollNorm * 1.9;
      camera.position.x = mouseX * 0.5;
      camera.position.z = 5.5 - scrollNorm * 1.4;
      camera.lookAt(0, -scrollNorm * 0.45, 0);
      rig.rotation.y = mouseX * 0.16 + scrollNorm * 0.6;
      rig.rotation.x = mouseY * 0.11;
    }

    coreMat.uniforms.uTime.value = elapsed;
    coreMat.uniforms.uPulse.value = pulseStrength;
    haloMat.uniforms.uPulse.value = pulseStrength;
    core.rotation.y = elapsed * 0.15 + mouseX * 0.25;
    core.rotation.x = Math.sin(elapsed * 0.1) * 0.15 + mouseY * 0.18;

    shell.rotation.y = -elapsed * 0.08;
    shell.rotation.z = Math.sin(elapsed * 0.12) * 0.1;
    wireframe.rotation.y = elapsed * 0.05;
    wireframe.rotation.x = elapsed * 0.03;

    ring1.rotation.z = elapsed * 0.25;
    ring2.rotation.y = elapsed * 0.2;
    ring2.rotation.x = Math.PI * 0.35 + Math.sin(elapsed * 0.15) * 0.1;
    ring3.rotation.y = -elapsed * 0.18;
    ring3.rotation.z = -Math.PI * 0.15 + Math.cos(elapsed * 0.1) * 0.08;

    satellites.forEach((sat) => {
      const aAngle = elapsed * sat.speed + sat.phase;
      sat.mesh.position.set(
        Math.cos(aAngle) * sat.radius,
        Math.sin(aAngle) * sat.radius,
        0
      );
      const targetScale = hoveredSatellite === sat.mesh ? 1.7 : 1.0;
      sat.mesh.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        0.15
      );
      sat.mesh.rotation.y = elapsed * 1.5;
      sat.mesh.rotation.x = elapsed * 1.1;
    });

    for (let i = 0; i < CONSTELLATION_COUNT; i++) {
      const np = nodePositions[i];
      dummy.position.set(
        np.x + Math.sin(elapsed * np.speed + i) * 0.05,
        np.y + Math.cos(elapsed * np.speed * 0.7 + i * 0.5) * 0.05,
        np.z + Math.sin(elapsed * np.speed * 0.5 + i * 0.3) * 0.05
      );
      const pulse = 0.5 + Math.sin(elapsed * 2 + i * 0.1) * 0.5;
      const s = 0.5 + pulse;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      nodes.setMatrixAt(i, dummy.matrix);
    }
    nodes.instanceMatrix.needsUpdate = true;

    dust.rotation.y = elapsed * 0.01;
    dust.rotation.x = elapsed * 0.005;

    rimLight.position.x = Math.sin(elapsed * 0.3) * 4;
    rimLight.position.z = Math.cos(elapsed * 0.3) * 4;

    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  animate();
})();
