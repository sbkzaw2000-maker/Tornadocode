
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const viewport = $('#viewport');
  const status = $('#status');

  let renderer;
  let scene;
  let camera;
  let controls;
  let player;
  let bodyPivot;
  let headPivot;
  let leftArmPivot;
  let rightArmPivot;
  let floor;
  let grid;
  let keyLight;
  let fillLight;
  let skinImage;
  let secondLayerMeshes = [];
  let secondLayerVisible = true;
  let worldImage = null;
  let worldTexture = null;
  let currentWorld = 'studio';
  let ratio = '4:5';
  let quality = '4K';
  let defaultSkinCanvas;
  let animationFrame = 0;

  const QUALITY_MAX = {
    'HD': 1280,
    'Full HD': 1920,
    '2K': 2560,
    '4K': 3840
  };

  function setStatus(message, type = '') {
    status.textContent = message || '';
    status.className = type;
  }

  function makeDefaultSkin() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const fill = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };

    // Head
    fill(8, 8, 8, 8, '#d7a477');
    fill(8, 8, 8, 3, '#54351f');
    fill(8, 8, 2, 8, '#54351f');
    fill(14, 8, 2, 8, '#54351f');
    fill(10, 12, 1, 1, '#5d8fb3');
    fill(13, 12, 1, 1, '#5d8fb3');
    fill(11, 14, 2, 1, '#8e4d43');

    // Druga warstwa głowy (czapka / włosy).
    fill(40, 8, 8, 2, '#4b2f1e');
    fill(40, 10, 2, 2, '#4b2f1e');
    fill(46, 10, 2, 2, '#4b2f1e');

    // Przykładowa druga warstwa ubrania i rękawów.
    fill(20, 36, 8, 12, '#14556b');
    fill(20, 36, 8, 2, '#247d91');
    fill(20, 45, 8, 2, '#0f344b');
    fill(44, 36, 4, 12, '#14556b');
    fill(52, 52, 4, 12, '#14556b');
    fill(4, 36, 4, 12, '#1b315e');
    fill(4, 52, 4, 12, '#1b315e');

    // Body
    fill(20, 20, 8, 12, '#197a8f');
    fill(20, 20, 8, 2, '#22506d');
    fill(20, 25, 8, 2, '#2da7a1');
    fill(32, 20, 8, 12, '#174b61');
    fill(16, 20, 4, 12, '#176477');
    fill(28, 20, 4, 12, '#123e53');
    fill(20, 16, 8, 4, '#22506d');
    fill(28, 16, 8, 4, '#174b61');

    // Right arm
    fill(44, 20, 4, 12, '#d7a477');
    fill(44, 20, 4, 3, '#197a8f');
    fill(52, 20, 4, 12, '#174b61');
    fill(40, 20, 4, 12, '#245b74');
    fill(48, 20, 4, 12, '#174b61');

    // Right leg
    fill(4, 20, 4, 12, '#273f85');
    fill(4, 20, 4, 2, '#1c6e8d');
    fill(12, 20, 4, 12, '#1e315d');
    fill(0, 20, 4, 12, '#24386f');
    fill(8, 20, 4, 12, '#1d315d');

    // Left arm and leg use the modern 64x64 skin layout.
    fill(36, 52, 4, 12, '#d7a477');
    fill(36, 52, 4, 3, '#197a8f');
    fill(44, 52, 4, 12, '#174b61');
    fill(32, 52, 4, 12, '#245b74');
    fill(40, 52, 4, 12, '#174b61');
    fill(20, 52, 4, 12, '#273f85');
    fill(20, 52, 4, 2, '#1c6e8d');
    fill(28, 52, 4, 12, '#1e315d');
    fill(16, 52, 4, 12, '#24386f');
    fill(24, 52, 4, 12, '#1d315d');

    defaultSkinCanvas = canvas;
    return canvas;
  }

  function cropMaterial(image, rect, fallbackColor = '#ffffff', options = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(4, rect[2] * 4);
    canvas.height = Math.max(4, rect[3] * 4);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    if (image && image.width >= rect[0] + rect[2] && image.height >= rect[1] + rect[3]) {
      // Canvas zachowuje kanał alfa tekstury PNG — przezroczyste piksele
      // drugiej warstwy nie zasłaniają bazowej części skina.
      ctx.drawImage(image, rect[0], rect[1], rect[2], rect[3], 0, 0, canvas.width, canvas.height);
    } else if (!options.transparent) {
      ctx.fillStyle = fallbackColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.SRGBColorSpace;

    return new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 1,
      metalness: 0,
      transparent: Boolean(options.transparent),
      alphaTest: options.transparent ? 0.01 : 0,
      depthWrite: true
    });
  }

  function partMaterials(image, faces, fallbackColor, options = {}) {
    return [
      cropMaterial(image, faces.right, fallbackColor, options),
      cropMaterial(image, faces.left, fallbackColor, options),
      cropMaterial(image, faces.top, fallbackColor, options),
      cropMaterial(image, faces.bottom, fallbackColor, options),
      cropMaterial(image, faces.front, fallbackColor, options),
      cropMaterial(image, faces.back, fallbackColor, options)
    ];
  }

  function makePart(parent, name, size, position, faces, fallbackColor = '#ffffff', options = {}) {
    const geometry = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const mesh = new THREE.Mesh(geometry, partMaterials(skinImage, faces, fallbackColor, options));

    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);

    if (options.secondLayer) {
      mesh.visible = secondLayerVisible;
      secondLayerMeshes.push(mesh);
    }

    return mesh;
  }

  function makeOverlayPart(parent, name, size, position, faces) {
    // Powiększenie o 0,08 jednostki zapobiega nakładaniu się powierzchni
    // bazowej części i zewnętrznej warstwy (z-fighting).
    const padding = 0.08;
    const overlaySize = size.map((value) => value + padding);

    return makePart(
      parent,
      `${name} — druga warstwa`,
      overlaySize,
      position,
      faces,
      '#ffffff',
      {
        transparent: true,
        secondLayer: true
      }
    );
  }

  function applySecondLayerVisibility() {
    secondLayerMeshes.forEach((mesh) => {
      mesh.visible = secondLayerVisible;
    });

    render();
  }

  function standardFaces(rects, isSlim = false) {
    return {
      right: rects.right,
      left: rects.left,
      top: rects.top,
      bottom: rects.bottom,
      front: rects.front,
      back: rects.back
    };
  }

  function buildPlayer() {
    if (player) {
      scene.remove(player);

      player.traverse((object) => {
        if (object.geometry) {
          object.geometry.dispose();
        }

        if (object.material) {
          const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];

          materials.forEach((material) => {
            if (material.map) {
              material.map.dispose();
            }

            material.dispose();
          });
        }
      });
    }

    secondLayerMeshes = [];

    player = new THREE.Group();
    player.name = 'Minecraft character';

    // GŁOWA — WARSTWA PODSTAWOWA
    const headFaces = standardFaces({
      right: [0, 8, 8, 8],
      left: [16, 8, 8, 8],
      top: [8, 0, 8, 8],
      bottom: [16, 0, 8, 8],
      front: [8, 8, 8, 8],
      back: [24, 8, 8, 8]
    });

    headPivot = new THREE.Group();
    headPivot.position.set(0, 2.4, 0);

    makePart(
      headPivot,
      'Head',
      [0.8, 0.8, 0.8],
      [0, 0.4, 0],
      headFaces,
      '#d7a477'
    );

    // GŁOWA — DRUGA WARSTWA (CZAPKA / WŁOSY)
    const headOverlayFaces = standardFaces({
      right: [32, 8, 8, 8],
      left: [48, 8, 8, 8],
      top: [40, 0, 8, 8],
      bottom: [48, 0, 8, 8],
      front: [40, 8, 8, 8],
      back: [56, 8, 8, 8]
    });

    makeOverlayPart(
      headPivot,
      'Head',
      [0.8, 0.8, 0.8],
      [0, 0.4, 0],
      headOverlayFaces
    );

    player.add(headPivot);

    // TUŁÓW
    bodyPivot = new THREE.Group();

    const bodyFaces = standardFaces({
      right: [16, 20, 4, 12],
      left: [28, 20, 4, 12],
      top: [20, 16, 8, 4],
      bottom: [28, 16, 8, 4],
      front: [20, 20, 8, 12],
      back: [32, 20, 8, 12]
    });

    makePart(
      bodyPivot,
      'Body',
      [0.8, 1.2, 0.4],
      [0, 0, 0],
      bodyFaces,
      '#197a8f'
    );

    // TUŁÓW — DRUGA WARSTWA (KURTKA)
    const bodyOverlayFaces = standardFaces({
      right: [16, 36, 4, 12],
      left: [28, 36, 4, 12],
      top: [20, 32, 8, 4],
      bottom: [28, 32, 8, 4],
      front: [20, 36, 8, 12],
      back: [32, 36, 8, 12]
    });

    makeOverlayPart(
      bodyPivot,
      'Body',
      [0.8, 1.2, 0.4],
      [0, 0, 0],
      bodyOverlayFaces
    );

    bodyPivot.position.set(0, 1.8, 0);
    player.add(bodyPivot);

    // LEWE RĘKAWY — WARSTWA PODSTAWOWA
    const armLeft = standardFaces({
      right: [32, 52, 4, 12],
      left: [40, 52, 4, 12],
      top: [36, 48, 4, 4],
      bottom: [40, 48, 4, 4],
      front: [36, 52, 4, 12],
      back: [44, 52, 4, 12]
    });

    // PRAWE RĘKAWY — WARSTWA PODSTAWOWA
    const armRight = standardFaces({
      right: [40, 20, 4, 12],
      left: [48, 20, 4, 12],
      top: [44, 16, 4, 4],
      bottom: [48, 16, 4, 4],
      front: [44, 20, 4, 12],
      back: [52, 20, 4, 12]
    });

    leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.6, 2.35, 0);

    makePart(
      leftArmPivot,
      'Left arm',
      [0.4, 1.2, 0.4],
      [0, -0.6, 0],
      armLeft,
      '#d7a477'
    );

    // LEWY RĘKAW — DRUGA WARSTWA
    const leftArmOverlayFaces = standardFaces({
      right: [48, 52, 4, 12],
      left: [56, 52, 4, 12],
      top: [52, 48, 4, 4],
      bottom: [56, 48, 4, 4],
      front: [52, 52, 4, 12],
      back: [60, 52, 4, 12]
    });

    makeOverlayPart(
      leftArmPivot,
      'Left arm',
      [0.4, 1.2, 0.4],
      [0, -0.6, 0],
      leftArmOverlayFaces
    );

    player.add(leftArmPivot);

    rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.6, 2.35, 0);

    makePart(
      rightArmPivot,
      'Right arm',
      [0.4, 1.2, 0.4],
      [0, -0.6, 0],
      armRight,
      '#d7a477'
    );

    // PRAWY RĘKAW — DRUGA WARSTWA
    const rightArmOverlayFaces = standardFaces({
      right: [40, 36, 4, 12],
      left: [48, 36, 4, 12],
      top: [44, 32, 4, 4],
      bottom: [48, 32, 4, 4],
      front: [44, 36, 4, 12],
      back: [52, 36, 4, 12]
    });

    makeOverlayPart(
      rightArmPivot,
      'Right arm',
      [0.4, 1.2, 0.4],
      [0, -0.6, 0],
      rightArmOverlayFaces
    );

    player.add(rightArmPivot);

    // NOGI — WARSTWA PODSTAWOWA
    const legLeft = standardFaces({
      right: [16, 52, 4, 12],
      left: [24, 52, 4, 12],
      top: [20, 48, 4, 4],
      bottom: [24, 48, 4, 4],
      front: [20, 52, 4, 12],
      back: [28, 52, 4, 12]
    });

    const legRight = standardFaces({
      right: [0, 20, 4, 12],
      left: [8, 20, 4, 12],
      top: [4, 16, 4, 4],
      bottom: [8, 16, 4, 4],
      front: [4, 20, 4, 12],
      back: [12, 20, 4, 12]
    });

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.2, 1.2, 0);

    makePart(
      leftLegPivot,
      'Left leg',
      [0.4, 1.2, 0.4],
      [0, -0.6, 0],
      legLeft,
      '#273f85'
    );

    // LEWA NOGAWKA — DRUGA WARSTWA
    const leftLegOverlayFaces = standardFaces({
      right: [0, 52, 4, 12],
      left: [8, 52, 4, 12],
      top: [4, 48, 4, 4],
      bottom: [8, 48, 4, 4],
      front: [4, 52, 4, 12],
      back: [12, 52, 4, 12]
    });

    makeOverlayPart(
      leftLegPivot,
      'Left leg',
      [0.4, 1.2, 0.4],
      [0, -0.6, 0],
      leftLegOverlayFaces
    );

    player.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.2, 1.2, 0);

    makePart(
      rightLegPivot,
      'Right leg',
      [0.4, 1.2, 0.4],
      [0, -0.6, 0],
      legRight,
      '#273f85'
    );

    // PRAWA NOGAWKA — DRUGA WARSTWA
    const rightLegOverlayFaces = standardFaces({
      right: [0, 36, 4, 12],
      left: [8, 36, 4, 12],
      top: [4, 32, 4, 4],
      bottom: [8, 32, 4, 4],
      front: [4, 36, 4, 12],
      back: [12, 36, 4, 12]
    });

    makeOverlayPart(
      rightLegPivot,
      'Right leg',
      [0.4, 1.2, 0.4],
      [0, -0.6, 0],
      rightLegOverlayFaces
    );

    player.add(rightLegPivot);

    scene.add(player);
    applyPose();
  }

  function makeGradientTexture(
    top = '#e8d6d1',
    horizon = '#fff4da',
    bottom = '#d7c6a9'
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);

    gradient.addColorStop(0, top);
    gradient.addColorStop(.58, horizon);
    gradient.addColorStop(1, bottom);

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 2, 512);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  function setWorld(name) {
    currentWorld = name;

    const palettes = {
      studio: ['#b8bac5', '#fff1d7', '#d5c4aa'],
      flat: ['#7fb4db', '#d7ecff', '#7da66e'],
      sunset: ['#603d5d', '#ffb37c', '#57475d'],
      night: ['#101a37', '#253d67', '#182137']
    };

    if (worldTexture) {
      worldTexture.dispose();
      worldTexture = null;
    }

    if (worldImage && name === 'custom') {
      worldTexture = new THREE.Texture(worldImage);
      worldTexture.colorSpace = THREE.SRGBColorSpace;
      worldTexture.needsUpdate = true;

      // Standardowy obraz tła pozostaje płaską teksturą, nie panoramą 360°.
      scene.background = worldTexture;
    } else {
      const colors = palettes[name] || palettes.studio;
      scene.background = makeGradientTexture(...colors);
    }

    const floorColors = {
      studio: '#d7c6ae',
      flat: '#6f9d5a',
      sunset: '#72566a',
      night: '#242e49',
      custom: '#b8aa94'
    };

    floor.material.color.set(floorColors[name] || floorColors.studio);

    if (grid) {
      grid.visible = $('#show-grid').checked && name === 'flat';
    }

    document.querySelectorAll('.world-preset').forEach((button) => {
      button.classList.toggle('selected', button.dataset.world === name);
    });

    updateLighting();
  }

  function updateLighting() {
    const hour = Number($('#day-time').value);
    const power = Number($('#light-power').value);

    const nightFactor =
      hour <= 5 || hour >= 21
        ? 0.35
        : hour >= 17
          ? 0.68
          : 1;

    keyLight.intensity = power * nightFactor * 2.3;
    fillLight.intensity = power * (0.25 + nightFactor * 0.3);

    const warmth =
      hour >= 17 && hour <= 19
        ? 0xffb16d
        : hour <= 5 || hour >= 21
          ? 0x9ab8ff
          : 0xffffff;

    keyLight.color.setHex(warmth);

    $('#day-time-value').textContent =
      `${String(hour).padStart(2, '0')}:00`;

    $('#light-power-value').textContent = power.toFixed(1);
    $('#day-time-value').dataset.value = hour;
  }

  function applyPose() {
    const body = Number($('#body-rotation').value);
    const left = Number($('#left-arm').value);
    const right = Number($('#right-arm').value);
    const head = Number($('#head-rotation').value);

    if (player) {
      player.rotation.y = THREE.MathUtils.degToRad(body);
    }

    if (leftArmPivot) {
      leftArmPivot.rotation.x = THREE.MathUtils.degToRad(left);
    }

    if (rightArmPivot) {
      rightArmPivot.rotation.x = THREE.MathUtils.degToRad(right);
    }

    if (headPivot) {
      headPivot.rotation.y = THREE.MathUtils.degToRad(head);
    }

    [
      ['body-rotation', body],
      ['left-arm', left],
      ['right-arm', right],
      ['head-rotation', head]
    ].forEach(([id, value]) => {
      const label = $(`#${id}-value`);

      if (label) {
        label.textContent = `${value}°`;
      }
    });
  }

  function setCamera() {
    const zoom = Number($('#zoom').value);
    const height = Number($('#camera-height').value);

    camera.position.set(zoom * 0.36, height, zoom);
    camera.lookAt(0, 1.55, 0);

    controls.target.set(0, 1.55, 0);
    controls.update();

    $('#zoom-value').textContent = zoom.toFixed(1);
    $('#camera-height-value').textContent = height.toFixed(1);
  }

  function resizeRenderer() {
    if (!renderer) return;

    const width = Math.max(1, viewport.clientWidth);
    const height = Math.max(1, viewport.clientHeight);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    render();
  }

  function render() {
    if (renderer && scene && camera) {
      renderer.render(scene, camera);
    }
  }

  function animate() {
    animationFrame = requestAnimationFrame(animate);
    controls.update();
    render();
  }

  function initThree() {
    scene = new THREE.Scene();
    scene.background = makeGradientTexture();

    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(2.1, 2, 5.8);

    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    viewport.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.2;
    controls.maxDistance = 12;
    controls.target.set(0, 1.55, 0);

    const ambient = new THREE.HemisphereLight(0xffffff, 0x736c60, 1.3);
    scene.add(ambient);

    keyLight = new THREE.DirectionalLight(0xffffff, 2.7);
    keyLight.position.set(-3.5, 6, 4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0004;

    scene.add(keyLight);

    fillLight = new THREE.DirectionalLight(0xffffff, 0.6);
    fillLight.position.set(4, 3, -4);
    scene.add(fillLight);

    floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({
        color: '#d7c6ae',
        roughness: 1,
        metalness: 0
      })
    );

    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;

    scene.add(floor);

    grid = new THREE.GridHelper(40, 40, '#a08f78', '#b7a58d');
    grid.position.y = 0.002;
    grid.material.transparent = true;
    grid.material.opacity = 0.28;

    scene.add(grid);

    skinImage = makeDefaultSkin();

    buildPlayer();
    setWorld('studio');
    resizeRenderer();
    animate();
  }

  function setTab(name) {
    document.querySelectorAll('[data-tab]').forEach((button) => {
      button.classList.toggle('active', button.dataset.tab === name);
    });

    document.querySelectorAll('[data-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.panel !== name;
    });
  }

  function getOutputSize() {
    const maxSide = QUALITY_MAX[quality] || 3840;
    const [a, b] = ratio.split(':').map(Number);
    const scale = maxSide / Math.max(a, b);

    return {
      width: Math.round(a * scale),
      height: Math.round(b * scale)
    };
  }

  function updateOutputInfo() {
    const size = getOutputSize();

    $('#dimensions').textContent = `${size.width} × ${size.height}`;
    $('#ratio-label').textContent = ratio;
    $('#quality-label').textContent = quality;
  }

  async function downloadPng() {
    const button = $('#download-png');
    const originalWidth = viewport.clientWidth;
    const originalHeight = viewport.clientHeight;
    const size = getOutputSize();

    button.disabled = true;
    button.textContent = 'Renderowanie…';

    setStatus('Przygotowuję obraz PNG w wysokiej rozdzielczości…');

    try {
      renderer.setPixelRatio(1);
      renderer.setSize(size.width, size.height, false);

      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();

      controls.update();
      render();

      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });

      const blob = await new Promise((resolve, reject) => {
        renderer.domElement.toBlob((result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('Nie udało się utworzyć pliku PNG.'));
          }
        }, 'image/png');
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download =
        `tornadocode-miniatura-${size.width}x${size.height}.png`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);

      setStatus('Gotowe — plik PNG został przygotowany.', 'success');
    } catch (error) {
      setStatus(
        error.message || 'Nie udało się wyeksportować obrazu.',
        'error'
      );
    } finally {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      renderer.setSize(
        originalWidth || viewport.clientWidth,
        originalHeight || viewport.clientHeight,
        false
      );

      camera.aspect =
        Math.max(1, viewport.clientWidth) /
        Math.max(1, viewport.clientHeight);

      camera.updateProjectionMatrix();
      render();

      button.disabled = false;
      button.textContent = '↓ Pobierz PNG';
    }
  }

  function resetPose() {
    $('#body-rotation').value = -12;
    $('#left-arm').value = -15;
    $('#right-arm').value = 35;
    $('#head-rotation').value = 0;

    applyPose();
  }

  function resetCamera() {
    $('#zoom').value = 5.8;
    $('#camera-height').value = 2;

    setCamera();
  }

  function loadSkin(file) {
    if (!file) return;

    if (file.type !== 'image/png') {
      setStatus('Skin musi być plikiem PNG.', 'error');
      return;
    }

    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      const imageRatio = image.width / image.height;

      if (
        ![64, 128, 256].includes(image.width) ||
        ![1, 2].includes(imageRatio)
      ) {
        URL.revokeObjectURL(url);

        setStatus(
          'Nieobsługiwany rozmiar. Użyj skina kwadratowego 64×64 lub klasycznego 64×32 (także w większej skali).',
          'error'
        );

        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;

      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      if (imageRatio === 2) {
        // Stary format 64×32 nie ma osobnych tekstur lewej ręki i nogi.
        // Kopiujemy odpowiednie fragmenty prawej strony na układ 64×64.
        ctx.drawImage(image, 0, 0, 64, 32);

        const copy = (sx, sy, sw, sh, dx, dy) => {
          ctx.drawImage(canvas, sx, sy, sw, sh, dx, dy, sw, sh);
        };

        copy(40, 20, 4, 12, 32, 52);
        copy(48, 20, 4, 12, 40, 52);
        copy(44, 16, 4, 4, 36, 48);
        copy(48, 16, 4, 4, 40, 48);
        copy(44, 20, 4, 12, 36, 52);
        copy(52, 20, 4, 12, 44, 52);

        copy(0, 20, 4, 12, 16, 52);
        copy(8, 20, 4, 12, 24, 52);
        copy(4, 16, 4, 4, 20, 48);
        copy(8, 16, 4, 4, 24, 48);
        copy(4, 20, 4, 12, 20, 52);
        copy(12, 20, 4, 12, 28, 52);
      } else {
        ctx.drawImage(image, 0, 0, 64, 64);
      }

      skinImage = canvas;

      buildPlayer();

      $('#skin-name').textContent =
        file.name.length > 18
          ? `${file.name.slice(0, 15)}…`
          : file.name;

      setStatus('Skin został wczytany.', 'success');

      URL.revokeObjectURL(url);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      setStatus('Nie udało się odczytać tego pliku PNG.', 'error');
    };

    image.src = url;
  }

  function loadWorldBackground(file) {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setStatus('Wybierz obraz PNG, JPG lub WebP.', 'error');
      return;
    }

    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      worldImage = image;
      setWorld('custom');

      setStatus('Własne tło zostało ustawione.', 'success');

      URL.revokeObjectURL(url);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      setStatus('Nie udało się wczytać obrazu tła.', 'error');
    };

    image.src = url;
  }

  function bindEvents() {
    document.querySelectorAll('[data-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        setTab(button.dataset.tab);
      });
    });

    [
      'body-rotation',
      'left-arm',
      'right-arm',
      'head-rotation'
    ].forEach((id) => {
      $(`#${id}`).addEventListener('input', applyPose);
    });

    [
      'zoom',
      'camera-height'
    ].forEach((id) => {
      $(`#${id}`).addEventListener('input', setCamera);
    });

    $('#pose-reset').addEventListener('click', resetPose);
    $('#camera-reset').addEventListener('click', resetCamera);
    $('#reset-camera').addEventListener('click', resetCamera);

    $('#skin-file').addEventListener('change', (event) => {
      loadSkin(event.target.files[0]);
    });

    // Przełącznik drugiej warstwy skina.
    $('#second-layer-toggle').addEventListener('change', (event) => {
      secondLayerVisible = event.target.checked;

      applySecondLayerVisibility();

      setStatus(
        secondLayerVisible
          ? 'Druga warstwa skina jest widoczna.'
          : 'Druga warstwa skina została ukryta.',
        'success'
      );
    });

    $('#world-file').addEventListener('change', (event) => {
      loadWorldBackground(event.target.files[0]);
    });

    $('#use-default-skin').addEventListener('click', () => {
      skinImage = makeDefaultSkin();

      buildPlayer();

      $('#skin-name').textContent = 'Domyślny skin';
      $('#skin-file').value = '';

      setStatus('Przywrócono przykładowy skin.', 'success');
    });

    document.querySelectorAll('.world-preset').forEach((button) => {
      button.addEventListener('click', () => {
        worldImage = null;
        $('#world-file').value = '';

        setWorld(button.dataset.world);
      });
    });

    document.querySelectorAll('.day-preset').forEach((button) => {
      button.addEventListener('click', () => {
        $('#day-time').value = button.dataset.hour;
        updateLighting();
      });
    });

    $('#day-time').addEventListener('input', updateLighting);
    $('#light-power').addEventListener('input', updateLighting);

    $('#fog').addEventListener('input', () => {
      const value = Number($('#fog').value);

      scene.fog =
        value > 0
          ? new THREE.FogExp2(new THREE.Color('#d7c6ae'), value)
          : null;

      $('#fog-value').textContent = value.toFixed(2);

      render();
    });

    $('#show-grid').addEventListener('change', () => {
      grid.visible =
        $('#show-grid').checked &&
        currentWorld === 'flat';

      $('#toggle-grid').classList.toggle(
        'active',
        $('#show-grid').checked
      );

      render();
    });

    $('#toggle-grid').addEventListener('click', () => {
      const input = $('#show-grid');

      input.checked = !input.checked;
      input.dispatchEvent(new Event('change'));
    });

    $('#shadows').addEventListener('change', () => {
      renderer.shadowMap.enabled = $('#shadows').checked;
      floor.visible = true;

      render();
    });

    $('#toggle-shadow').addEventListener('click', () => {
      const input = $('#shadows');

      input.checked = !input.checked;
      input.dispatchEvent(new Event('change'));

      $('#toggle-shadow').classList.toggle(
        'active',
        input.checked
      );
    });

    $('#transparent-bg').addEventListener('change', () => {
      if ($('#transparent-bg').checked) {
        scene.background = null;
        floor.visible = false;
      } else {
        floor.visible = true;
        setWorld(currentWorld);
      }

      render();
    });

    $('#ratio-choices').addEventListener('click', (event) => {
      const button = event.target.closest('[data-ratio]');

      if (!button) return;

      ratio = button.dataset.ratio;

      document.querySelectorAll('#ratio-choices .choice').forEach((item) => {
        item.classList.toggle('selected', item === button);
      });

      updateOutputInfo();
    });

    $('#quality-choices').addEventListener('click', (event) => {
      const button = event.target.closest('[data-quality]');

      if (!button) return;

      quality = button.dataset.quality;

      document.querySelectorAll('#quality-choices .choice').forEach((item) => {
        item.classList.toggle('selected', item === button);
      });

      updateOutputInfo();
    });

    $('#download-png').addEventListener('click', downloadPng);

    $('#fullscreen').addEventListener('click', async () => {
      const element = $('.preview-area');

      if (!document.fullscreenElement) {
        await element.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    });

    $('#reset-all').addEventListener('click', () => {
      resetPose();
      resetCamera();

      setWorld('studio');

      $('#day-time').value = 10;
      $('#light-power').value = 1.2;
      $('#fog').value = 0;

      $('#fog').dispatchEvent(new Event('input'));

      $('#transparent-bg').checked = false;
      floor.visible = true;

      setStatus('Przywrócono ustawienia początkowe.');
    });

    $('#help').addEventListener('click', () => {
      setStatus(
        'Wgraj skina PNG, ustaw pozę i świat, wybierz proporcje oraz jakość, a następnie kliknij Pobierz PNG.'
      );
    });
  }

  try {
    initThree();
    bindEvents();
    setCamera();
    updateLighting();
    updateOutputInfo();
    setTab('skin');

    setStatus(
      'Wczytano przykładową postać. Możesz dodać własny skin PNG.'
    );

    window.addEventListener('resize', resizeRenderer);
  } catch (error) {
    viewport.innerHTML =
      '<div style="padding:24px;color:#fff">Nie udało się uruchomić podglądu 3D. Sprawdź połączenie z internetem i odśwież stronę.</div>';

    setStatus(
      error.message || 'Błąd inicjalizacji WebGL.',
      'error'
    );

    console.error(error);
  }
})();
