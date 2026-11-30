/**
 * three-scene.js — Premium Architectural 3D Background
 *
 * - Sculptural GLSL liquid-silk / topographic contour wave surface with cursor ripple & click shockwave
 * - Translucent MeshPhysicalMaterial architectural glass monoliths (clickable in Orbit Mode)
 * - PMREMGenerator studio environment reflections + ACESFilmicToneMapping
 * - EffectComposer + UnrealBloomPass (desktop subtle bloom with fallback)
 * - Soft depth-bokeh micro-particles
 * - Pointer parallax, scroll camera glide, Orbit 3D Mode, visibility pause & reduced-motion guard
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
  renderer.toneMappingExposure = 1.05;
  if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
    renderer.outputEncoding = THREE.sRGBEncoding;
  }

  /* ── Scene & Camera ──────────────────────────────────────── */
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07060a, 0.075);

  const camera = new THREE.PerspectiveCamera(
    48,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  camera.position.set(0, 1.35, 6.2);
  camera.lookAt(0, -0.2, 0);

  /* ── Post-Processing (Subtle HDR Bloom on Desktop) ───────── */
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
      0.32,
      0.7,
      0.72
    );
    composer.addPass(bloomPass);
  }

  /* ── Procedural Studio Environment Map ───────────────────── */
  const pmremGen = new THREE.PMREMGenerator(renderer);
  pmremGen.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const envGeo = new THREE.SphereGeometry(10, 32, 16);
  const envMat = new THREE.MeshBasicMaterial({
    side: THREE.BackSide,
    color: 0x0e0c13,
  });
  envScene.add(new THREE.Mesh(envGeo, envMat));

  const envPanels = [
    { pos: [6, 5, -4], size: [6, 3], color: 0xd4af37 },
    { pos: [-6, 3, 2], size: [4, 4], color: 0xf3d98b },
    { pos: [0, -5, 5], size: [6, 2], color: 0x8b6f28 },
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

  /* ── Studio Lighting ─────────────────────────────────────── */
  scene.add(new THREE.AmbientLight(0x262033, 0.45));

  const keyLight = new THREE.DirectionalLight(0xfaf6ee, 0.9);
  keyLight.position.set(5, 7, 4);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0xd4af37, 1.45, 18);
  rimLight.position.set(-4, 2.5, -2);
  scene.add(rimLight);

  const goldFillLight = new THREE.PointLight(0xf3d98b, 0.9, 16);
  goldFillLight.position.set(4, 1.8, 2.5);
  scene.add(goldFillLight);

  /* ── Main Rig ────────────────────────────────────────────── */
  const rig = new THREE.Group();
  scene.add(rig);

  /* ── 1. Architectural Topographic Wave Surface ───────────── */
  const segX = IS_MOBILE ? 56 : 110;
  const segY = IS_MOBILE ? 42 : 84;
  const waveGeo = new THREE.PlaneGeometry(24, 16, segX, segY);
  waveGeo.rotateX(-Math.PI * 0.46);

  const waveMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uDeepColor: { value: new THREE.Color(0x07060a) },
      uMidColor: { value: new THREE.Color(0x141020) },
      uAccentColor: { value: new THREE.Color(0xd4af37) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      uniform vec2 uMouse;
      varying float vElev;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vUv = uv;
        vec3 pos = position;

        float t = uTime * 0.28;
        float n1 = noise(pos.xz * 0.28 + vec2(t, t * 0.6));
        float n2 = noise(pos.xz * 0.58 - vec2(t * 0.7, t * 0.4));
        float ridge = sin(pos.x * 0.45 + n1 * 3.0 + t) * cos(pos.z * 0.4 + n2 * 2.5);

        // Subtle cursor gravity & click shockwave
        float distMouse = length(pos.xz - uMouse * vec2(5.0, 3.5));
        float mouseDip = exp(-distMouse * 0.38) * 0.35;
        float shockwave = sin(distMouse * 3.0 - uTime * 10.0) * exp(-distMouse * 0.25) * uPulse * 0.45;

        float elev = (n1 * 0.85 + n2 * 0.4 + ridge * 0.45) - 0.85 - mouseDip + shockwave;
        pos.y += elev;

        vElev = elev;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeepColor;
      uniform vec3 uMidColor;
      uniform vec3 uAccentColor;
      uniform float uPulse;
      varying float vElev;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        // Satin surface gradient
        float h = clamp((vElev + 1.2) * 0.55, 0.0, 1.0);
        vec3 col = mix(uDeepColor, uMidColor, smoothstep(0.15, 0.85, h));

        // Crisp architectural topographic contour lines
        float contourPhase = abs(fract(vElev * 4.5) - 0.5);
        float contourLine = 1.0 - smoothstep(0.0, 0.045, contourPhase);
        float crestGlow = smoothstep(0.45, 0.95, h);

        col += uAccentColor * contourLine * (0.16 + crestGlow * 0.24 + uPulse * 0.25);
        col += uAccentColor * pow(crestGlow, 3.0) * 0.14;

        // Soft vignette fade at edges so surface melts into obsidian void
        float edgeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float edgeY = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        float alpha = edgeX * edgeY * 0.92;

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
  });

  const waveMesh = new THREE.Mesh(waveGeo, waveMat);
  waveMesh.position.set(0, -1.15, -1.5);
  rig.add(waveMesh);

  /* ── 2. Architectural Translucent Glass Monoliths ────────── */
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfaf6ee,
    metalness: 0.08,
    roughness: 0.06,
    transmission: 0.88,
    thickness: 0.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.48,
    envMapIntensity: 1.7,
    transparent: true,
    opacity: 0.44,
  });

  const monolithConfigs = [
    {
      pos: [-2.4, 0.65, -0.8],
      size: [0.55, 1.5, 0.14],
      rot: [0.18, 0.42, -0.12],
      speed: 0.35,
      caseStudy: 'brandguard',
      label: '01 · BrandGuard (Click to Inspect)',
    },
    {
      pos: [2.5, 0.45, -1.2],
      size: [0.6, 1.65, 0.14],
      rot: [-0.14, -0.38, 0.1],
      speed: 0.28,
      caseStudy: 'timetable',
      label: '02 · College Timetable (Click to Inspect)',
    },
    {
      pos: [0.15, 1.35, -2.4],
      size: [0.7, 1.2, 0.14],
      rot: [0.22, 0.15, 0.08],
      speed: 0.32,
      caseStudy: 'snai',
      label: '03 · SnAI Token Lab (Click to Inspect)',
    },
  ];

  const clickableMonoliths = [];
  const monoliths = monolithConfigs.map((cfg) => {
    const geo = new THREE.BoxGeometry(cfg.size[0], cfg.size[1], cfg.size[2]);
    const mat = glassMat.clone();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
    mesh.userData = {
      caseStudy: cfg.caseStudy,
      label: cfg.label,
      baseY: cfg.pos[1],
      baseRot: cfg.rot,
      speed: cfg.speed,
    };

    // Crisp hairline gold edge frame around each glass monolith
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({
        color: 0xd4af37,
        transparent: true,
        opacity: 0.42,
      })
    );
    mesh.add(edges);

    rig.add(mesh);
    clickableMonoliths.push(mesh);
    return mesh;
  });

  /* ── 3. Sparse Depth-Bokeh Micro-Particles ───────────────── */
  const dustCount = IS_MOBILE ? 90 : 220;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 16;
    dustPos[i * 3 + 1] = Math.random() * 6 - 1.5;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 12 - 1;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));

  const dustMat = new THREE.PointsMaterial({
    color: 0xf3d98b,
    size: 0.024,
    transparent: true,
    opacity: 0.28,
    sizeAttenuation: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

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
  let hoveredMonolith = null;

  let orbitMode = false;
  let isDragging = false;
  let didDrag = false;
  let prevPointer = { x: 0, y: 0 };
  let orbitRot = { x: 0, y: 0 };
  let targetOrbitRot = { x: 0, y: 0 };
  let orbitZoom = 6.2;
  let targetOrbitZoom = 6.2;

  document.addEventListener('mousemove', (e) => {
    targetMouseX = (e.clientX / window.innerWidth) * 2 - 1;
    targetMouseY = -(e.clientY / window.innerHeight) * 2 + 1;
    pointerNDC.set(targetMouseX, targetMouseY);

    if (orbitMode && orbitTooltip && hoveredMonolith) {
      orbitTooltip.style.left = e.clientX + 14 + 'px';
      orbitTooltip.style.top = e.clientY + 14 + 'px';
    }

    if (orbitMode && isDragging) {
      const dx = e.clientX - prevPointer.x;
      const dy = e.clientY - prevPointer.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) didDrag = true;
      targetOrbitRot.y += dx * 0.006;
      targetOrbitRot.x = Math.max(-0.45, Math.min(0.45, targetOrbitRot.x + dy * 0.005));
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
      if (hoveredMonolith && window.PortfolioUI && window.PortfolioUI.openModal) {
        window.PortfolioUI.openModal(hoveredMonolith.userData.caseStudy);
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
      targetOrbitZoom = Math.max(3.5, Math.min(9.5, targetOrbitZoom + e.deltaY * 0.004));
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
    setOrbitMode(enabled) {
      orbitMode = Boolean(enabled);
      document.body.classList.toggle('orbit-mode', orbitMode);
      if (!orbitMode && orbitTooltip) {
        orbitTooltip.classList.remove('visible');
        canvas.style.cursor = '';
      }
    },
    resetView() {
      targetOrbitRot = { x: 0, y: 0 };
      targetOrbitZoom = 6.2;
      pulseStrength = 0.7;
    },
  };

  /* ── Resize Handler ──────────────────────────────────────── */
  function onResize() {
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

    waveMat.uniforms.uTime.value = elapsed;
    waveMat.uniforms.uPulse.value = pulseStrength;
    waveMat.uniforms.uMouse.value.set(mouseX, mouseY);

    if (orbitMode) {
      orbitRot.x += (targetOrbitRot.x - orbitRot.x) * 0.08;
      orbitRot.y += (targetOrbitRot.y - orbitRot.y) * 0.08;
      orbitZoom += (targetOrbitZoom - orbitZoom) * 0.08;
      camera.position.set(0, 1.15, orbitZoom);
      camera.lookAt(0, -0.1, 0);
      rig.rotation.y = orbitRot.y;
      rig.rotation.x = orbitRot.x;

      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(clickableMonoliths);
      hoveredMonolith = hits.length > 0 ? hits[0].object : null;
      canvas.style.cursor = hoveredMonolith ? 'pointer' : isDragging ? 'grabbing' : 'grab';
      if (orbitTooltip) {
        if (hoveredMonolith) {
          orbitTooltip.textContent = hoveredMonolith.userData.label;
          orbitTooltip.classList.add('visible');
        } else {
          orbitTooltip.classList.remove('visible');
        }
      }
    } else {
      hoveredMonolith = null;
      camera.position.x = mouseX * 0.45;
      camera.position.y = 1.35 - scrollNorm * 0.65 + mouseY * 0.18;
      camera.position.z = 6.2 - scrollNorm * 1.1;
      camera.lookAt(0, -0.25 - scrollNorm * 0.35, 0);
      rig.rotation.y = mouseX * 0.08 + scrollNorm * 0.25;
      rig.rotation.x = mouseY * 0.05;
    }

    monoliths.forEach((m, i) => {
      const { baseY, baseRot, speed } = m.userData;
      m.position.y = baseY + Math.sin(elapsed * speed + i * 1.7) * 0.14;
      m.rotation.y = baseRot[1] + Math.sin(elapsed * 0.22 + i) * 0.15;
      const targetScale = hoveredMonolith === m ? 1.12 : 1.0;
      m.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        0.12
      );
    });

    dust.rotation.y = elapsed * 0.008;
    rimLight.position.x = Math.sin(elapsed * 0.25) * 4.5;
    goldFillLight.position.x = Math.cos(elapsed * 0.2) * 4.2;

    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  animate();
})();
