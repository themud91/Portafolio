// Fond reseau 3D de la section Projets : un seul canvas partage, charge a la demande
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.186.0/build/three.module.min.js';

const FOV = 50;
const CAMERA_Z = 30;
const DEPTH = 4;
const LINK_DIST = 2.8;
const CURSOR_DIST = 5;
const REPEL_DIST = 3;
const MAX_SEGMENTS = 1400;

export function initNetwork(section) {
  const canvas = document.createElement('canvas');
  canvas.className = 'network-bg';
  canvas.setAttribute('aria-hidden', 'true');
  section.prepend(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (error) {
    canvas.remove();
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.z = CAMERA_Z;

  let canvasW = 1;
  let canvasH = 1;
  let worldW = 1;
  let worldH = 1;

  // Couleurs : lues depuis les variables CSS (theme sombre ou clair)
  const bgColor = new THREE.Color();
  const accentColor = new THREE.Color();
  const targetColor = new THREE.Color();
  const currentColor = new THREE.Color();
  let hoverColor = null;

  function readTheme() {
    const style = getComputedStyle(document.documentElement);
    bgColor.setStyle(style.getPropertyValue('--bg').trim());
    accentColor.setStyle(style.getPropertyValue('--accent').trim());
  }

  function updateTarget() {
    targetColor.copy(hoverColor || accentColor);
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    if (hoverColor && isLight) {
      targetColor.multiplyScalar(0.6);
    }
  }

  readTheme();
  updateTarget();
  currentColor.copy(targetColor);

  new MutationObserver(() => {
    readTheme();
    updateTarget();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // Taille : suit celle du canvas (100vw x hauteur de la section)
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) {
      return;
    }
    canvasW = w;
    canvasH = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    worldH = 2 * CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    worldW = worldH * camera.aspect;
  }

  resize();

  // Noeuds : positions normalisees (0 a 1), vitesses en unites monde par seconde
  const count = Math.max(50, Math.min(130, Math.round((canvasW * canvasH) / 26000)));
  const nx = new Float32Array(count);
  const ny = new Float32Array(count);
  const vx = new Float32Array(count);
  const vy = new Float32Array(count);
  const positions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    nx[i] = Math.random();
    ny[i] = Math.random();
    vx[i] = (Math.random() - 0.5) * 0.6;
    vy[i] = (Math.random() - 0.5) * 0.6;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 2 * DEPTH;
  }

  // Points ronds
  const dot = document.createElement('canvas');
  dot.width = 32;
  dot.height = 32;
  const ctx = dot.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.beginPath();
  ctx.arc(16, 16, 15, 0, Math.PI * 2);
  ctx.fill();

  const pointsGeometry = new THREE.BufferGeometry();
  pointsGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pointsMaterial = new THREE.PointsMaterial({
    size: 0.15,
    map: new THREE.CanvasTexture(dot),
    transparent: true,
    depthWrite: false,
    alphaTest: 0.01
  });
  scene.add(new THREE.Points(pointsGeometry, pointsMaterial));

  // Liens : segments dont la couleur s'estompe vers le fond avec la distance
  const linePositions = new Float32Array(MAX_SEGMENTS * 6);
  const lineColors = new Float32Array(MAX_SEGMENTS * 6);
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  lineGeometry.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));
  lineGeometry.setDrawRange(0, 0);
  const lines = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ vertexColors: true }));
  lines.frustumCulled = false;
  scene.add(lines);

  let segments = 0;

  function addSegment(ax, ay, az, bx, by, bz, t) {
    if (segments >= MAX_SEGMENTS) {
      return;
    }
    const r = bgColor.r + (currentColor.r - bgColor.r) * t;
    const g = bgColor.g + (currentColor.g - bgColor.g) * t;
    const b = bgColor.b + (currentColor.b - bgColor.b) * t;
    const o = segments * 6;
    linePositions[o] = ax;
    linePositions[o + 1] = ay;
    linePositions[o + 2] = az;
    linePositions[o + 3] = bx;
    linePositions[o + 4] = by;
    linePositions[o + 5] = bz;
    lineColors[o] = r;
    lineColors[o + 1] = g;
    lineColors[o + 2] = b;
    lineColors[o + 3] = r;
    lineColors[o + 4] = g;
    lineColors[o + 5] = b;
    segments++;
  }

  // Curseur (coordonnees en pixels dans le canvas)
  const cursor = { active: false, x: 0, y: 0 };

  window.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    cursor.x = event.clientX - rect.left;
    cursor.y = event.clientY - rect.top;
    cursor.active = cursor.y >= 0 && cursor.y <= rect.height;
  });
  document.documentElement.addEventListener('mouseleave', () => {
    cursor.active = false;
  });

  // Couleur selon la carte survolee
  section.addEventListener('mouseover', (event) => {
    const card = event.target.closest('.project-card');
    if (card) {
      const value = getComputedStyle(card).getPropertyValue('--m2').trim();
      hoverColor = value ? new THREE.Color(value) : null;
    } else {
      hoverColor = null;
    }
    updateTarget();
  });
  section.addEventListener('mouseleave', () => {
    hoverColor = null;
    updateTarget();
  });

  function update(dt) {
    currentColor.lerp(targetColor, Math.min(1, dt * 6));
    pointsMaterial.color.copy(currentColor);

    const cwx = (cursor.x / canvasW - 0.5) * worldW;
    const cwy = (0.5 - cursor.y / canvasH) * worldH;

    for (let i = 0; i < count; i++) {
      nx[i] += (vx[i] * dt) / worldW;
      ny[i] += (vy[i] * dt) / worldH;
      if (nx[i] < 0 || nx[i] > 1) {
        vx[i] = -vx[i];
        nx[i] = Math.min(1, Math.max(0, nx[i]));
      }
      if (ny[i] < 0 || ny[i] > 1) {
        vy[i] = -vy[i];
        ny[i] = Math.min(1, Math.max(0, ny[i]));
      }

      let x = (nx[i] - 0.5) * worldW;
      let y = (0.5 - ny[i]) * worldH;

      // Le curseur repousse les noeuds proches
      if (cursor.active) {
        const dx = x - cwx;
        const dy = y - cwy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < REPEL_DIST && d > 0.0001) {
          const push = ((REPEL_DIST - d) / REPEL_DIST) * 6 * dt;
          x += (dx / d) * push;
          y += (dy / d) * push;
          nx[i] = x / worldW + 0.5;
          ny[i] = 0.5 - y / worldH;
        }
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
    }

    segments = 0;
    for (let i = 0; i < count; i++) {
      const ax = positions[i * 3];
      const ay = positions[i * 3 + 1];
      const az = positions[i * 3 + 2];
      for (let j = i + 1; j < count; j++) {
        const dx = positions[j * 3] - ax;
        const dy = positions[j * 3 + 1] - ay;
        const dz = positions[j * 3 + 2] - az;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < LINK_DIST * LINK_DIST) {
          addSegment(ax, ay, az, positions[j * 3], positions[j * 3 + 1], positions[j * 3 + 2], 1 - Math.sqrt(d2) / LINK_DIST);
        }
      }
      if (cursor.active) {
        const dx = ax - cwx;
        const dy = ay - cwy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < CURSOR_DIST) {
          addSegment(ax, ay, az, cwx, cwy, 0, 1 - d / CURSOR_DIST);
        }
      }
    }

    pointsGeometry.attributes.position.needsUpdate = true;
    lineGeometry.attributes.position.needsUpdate = true;
    lineGeometry.attributes.color.needsUpdate = true;
    lineGeometry.setDrawRange(0, segments * 2);
  }

  // Boucle : tourne seulement quand la section est visible
  let visible = false;
  let running = false;
  let last = 0;

  function frame(now) {
    if (!running) {
      return;
    }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  function setRunning(value) {
    if (value === running) {
      return;
    }
    running = value;
    if (running) {
      last = performance.now();
      requestAnimationFrame(frame);
    }
  }

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    setRunning(visible);
  }).observe(section);

  new ResizeObserver(resize).observe(canvas);
}
