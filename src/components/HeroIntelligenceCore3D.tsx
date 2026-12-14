import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArrowRight, Box, ChevronRight, Layers, Pause, Play, Plus, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import {
  ENVIRONMENT_PRESETS,
  buildOrbitalPortfolioNodes,
  resolveReactorTelemetryState,
  type OrbitalPortfolioNode,
  type ReactorTelemetryState,
} from '../lib/omegaVisuals';
import type { Product } from '../types/tracenest';

export function HeroIntelligenceCore3D({
  products,
  telemetryState,
  isSyncing = false,
  overdueMaintenanceCount = 0,
}: {
  products: Product[];
  telemetryState?: ReactorTelemetryState;
  isSyncing?: boolean;
  overdueMaintenanceCount?: number;
}) {
  const { isDark, reducedMotion, environment, qualityBudget } = useTheme();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [orbitPaused, setOrbitPaused] = useState(false);
  const [activeNode, setActiveNode] = useState<OrbitalPortfolioNode | null>(null);
  const [hoveredProductId, setHoveredProductId] = useState<string | null>(null);
  const [stateOverride, setStateOverride] = useState<'auto' | ReactorTelemetryState>('auto');

  const resolvedTelemetry = useMemo(
    () =>
      resolveReactorTelemetryState({
        products,
        isSyncing,
        overdueMaintenanceCount,
        preferredOverride: stateOverride !== 'auto' ? stateOverride : telemetryState,
      }),
    [products, isSyncing, overdueMaintenanceCount, stateOverride, telemetryState],
  );

  const orbitalNodes = useMemo(() => buildOrbitalPortfolioNodes(products), [products]);
  const selectedNode = useMemo(
    () =>
      orbitalNodes.find((n) => n.productId === hoveredProductId) ||
      activeNode ||
      orbitalNodes[0] ||
      null,
    [orbitalNodes, hoveredProductId, activeNode],
  );

  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const orbitPausedRef = useRef(orbitPaused);
  orbitPausedRef.current = orbitPaused;
  const telemetryRef = useRef(resolvedTelemetry);
  telemetryRef.current = resolvedTelemetry;
  const requestRenderRef = useRef<(() => void) | null>(null);
  const resetViewRef = useRef<(() => void) | null>(null);
  const zoomViewRef = useRef<((factor: number) => void) | null>(null);

  const cycleOrbitalNode = () => {
    if (orbitalNodes.length === 0) return;
    const currentIdx = selectedNode
      ? orbitalNodes.findIndex((n) => n.productId === selectedNode.productId)
      : -1;
    const next = orbitalNodes[(currentIdx + 1) % orbitalNodes.length];
    setActiveNode(next);
    setHoveredProductId(next.productId);
    requestRenderRef.current?.();
  };

  const presetAccent = (ENVIRONMENT_PRESETS[environment] || ENVIRONMENT_PRESETS.nebula_ascendant).darkAccents;

  useEffect(() => {
    requestRenderRef.current?.();
  }, [resolvedTelemetry]);

  useEffect(() => {
    if (mode !== '3d') return;
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setMode('2d');
      return;
    }

    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      isSoftwareGl = false;
    }

    const width = Math.max(container.clientWidth, 260);
    const height = Math.max(container.clientHeight, 260);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, qualityBudget.maxDpr),
    );
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    container.innerHTML = '';
    renderer.domElement.dataset.testid = 'infinity-reactor-canvas';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 2.0, 5.55);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minPolarAngle = Math.PI / 4;
    controls.maxPolarAngle = Math.PI / 1.75;
    controls.target.set(0, 0, 0);
    controls.update();

    // 3-Point Studio Lighting Rig + Hemisphere
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0b1222, 0.68);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    keyLight.position.set(4.5, 6.2, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(presetAccent.primaryHex, 1.15);
    rimLight.position.set(-5.2, 3.2, -4.2);
    scene.add(rimLight);

    // Composite 10-part Procedural Omega Intelligence Reactor
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);
    const disposables: Array<{ dispose: () => void }> = [];

    // Part 1: Volumetric FBM Plasma + Fresnel Energy Core (Custom GLSL ShaderMaterial)
    const fresnelGeo = new THREE.IcosahedronGeometry(0.62, 2);
    const fresnelMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBaseColor: { value: new THREE.Color(isDarkRef.current ? 0x091632 : 0x1e3a8a) },
        uRimColor: { value: new THREE.Color(presetAccent.primaryHex) },
        uAccentColor: { value: new THREE.Color(presetAccent.secondaryHex) },
        uPlasmaColor: { value: new THREE.Color(0xe879dc) },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vObjPos;
        void main() {
          vObjPos = position;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uBaseColor;
        uniform vec3 uRimColor;
        uniform vec3 uAccentColor;
        uniform vec3 uPlasmaColor;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vObjPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 4; i++) {
            v += amp * noise2(p);
            p = p * 2.03 + vec2(1.7, 9.2);
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 viewDir = normalize(vViewPos);
          float fresnel = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormal))), 2.25);
          vec2 uvNoise = vObjPos.xy * 3.1 + vec2(uTime * 0.28, -uTime * 0.21);
          float plasma = fbm(uvNoise + vObjPos.yz * 1.6);
          float band = smoothstep(0.32, 0.84, plasma);
          float pulse = 0.86 + 0.14 * sin(uTime * 1.8);
          float harmonic = smoothstep(0.45, 0.92, fbm(uvNoise * 1.4 - vec2(0.0, uTime * 0.18)));
          vec3 coreShade = mix(uBaseColor, mix(uAccentColor, uPlasmaColor, harmonic * 0.45) * 0.88, band * 0.68);
          vec3 rimTint = mix(uRimColor, uPlasmaColor, fresnel * 0.28);
          vec3 col = mix(coreShade, rimTint * pulse, clamp(fresnel * 1.2 + band * 0.22, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const fresnelCore = new THREE.Mesh(fresnelGeo, fresnelMat);
    coreGroup.add(fresnelCore);
    disposables.push(fresnelGeo, fresnelMat);

    // Part 2: Outer Crystal Glass Containment Shell (Physical Clearcoat)
    const shellGeo = new THREE.IcosahedronGeometry(0.84, 1);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      metalness: 0.12,
      roughness: 0.14,
      transparent: true,
      opacity: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    coreGroup.add(shellMesh);
    disposables.push(shellGeo, shellMat);

    // Part 3: Precision Geodesic Lattice Cage
    const cageGeo = new THREE.IcosahedronGeometry(1.02, 1);
    const cageEdges = new THREE.EdgesGeometry(cageGeo);
    cageGeo.dispose();
    const cageMat = new THREE.LineBasicMaterial({
      color: presetAccent.primaryHex,
      transparent: true,
      opacity: 0.52,
    });
    const cageLines = new THREE.LineSegments(cageEdges, cageMat);
    coreGroup.add(cageLines);
    disposables.push(cageEdges, cageMat);

    // Part 4: Machined Titanium Pedestal Housing (LatheGeometry)
    const pedestalPts = [
      new THREE.Vector2(0.45, -1.32),
      new THREE.Vector2(1.18, -1.32),
      new THREE.Vector2(1.08, -1.2),
      new THREE.Vector2(0.78, -1.16),
      new THREE.Vector2(0.72, -1.04),
      new THREE.Vector2(0.45, -1.04),
    ];
    const pedestalGeo = new THREE.LatheGeometry(pedestalPts, 36);
    const pedestalMat = new THREE.MeshPhysicalMaterial({
      color: 0x334155,
      metalness: 0.88,
      roughness: 0.24,
      clearcoat: 0.4,
    });
    const pedestalMesh = new THREE.Mesh(pedestalGeo, pedestalMat);
    scene.add(pedestalMesh);
    disposables.push(pedestalGeo, pedestalMat);

    // Part 5: Brushed Titanium Equatorial Gimbal Ring
    const ring1Geo = new THREE.TorusGeometry(1.42, 0.034, 16, 72);
    const ring1Mat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.18,
      anisotropy: 0.75,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI / 2.2;
    ring1.rotation.y = 0.22;
    coreGroup.add(ring1);
    disposables.push(ring1Geo, ring1Mat);

    // Part 6: Four Radial Telemetry Pylon Studs on Ring 1
    const pylonGeo = new THREE.BoxGeometry(0.11, 0.09, 0.16);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: presetAccent.primaryHex,
      emissive: presetAccent.primaryHex,
      emissiveIntensity: 0.45,
      metalness: 0.5,
      roughness: 0.25,
    });
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0);
      pylon.rotation.z = a;
      ring1.add(pylon);
    }
    disposables.push(pylonGeo, pylonMat);

    // Part 7: Secondary Tilted Telemetry Gimbal Ring
    const ring2Geo = new THREE.TorusGeometry(1.78, 0.022, 12, 72);
    const ring2Mat = new THREE.MeshStandardMaterial({
      color: presetAccent.secondaryHex,
      metalness: 0.58,
      roughness: 0.32,
      emissive: presetAccent.secondaryHex,
      emissiveIntensity: 0.3,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = Math.PI / 3.1;
    ring2.rotation.z = -0.36;
    coreGroup.add(ring2);
    disposables.push(ring2Geo, ring2Mat);

    // Part 8: Outer Orbital Track Ring
    const ring3Geo = new THREE.TorusGeometry(2.38, 0.011, 8, 84);
    const ring3Mat = new THREE.MeshBasicMaterial({
      color: presetAccent.primaryHex,
      transparent: true,
      opacity: 0.24,
    });
    const ring3 = new THREE.Mesh(ring3Geo, ring3Mat);
    ring3.rotation.x = Math.PI / 2.05;
    coreGroup.add(ring3);
    disposables.push(ring3Geo, ring3Mat);

    // Part 9: Grounded Radial Shadow Halo Ring
    const floorGeo = new THREE.RingGeometry(0.45, 2.35, 48);
    const floorMat = new THREE.MeshBasicMaterial({
      color: presetAccent.secondaryHex,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const floorDisc = new THREE.Mesh(floorGeo, floorMat);
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = -1.33;
    scene.add(floorDisc);
    disposables.push(floorGeo, floorMat);

    // Part 9B: Instanced Micro-Telemetry Prisms along Gimbal Belt
    const prismCount = 12;
    const prismGeo = new THREE.OctahedronGeometry(0.042, 0);
    const prismMat = new THREE.MeshBasicMaterial({
      color: presetAccent.primaryHex,
      transparent: true,
      opacity: 0.72,
    });
    const prisms = new THREE.InstancedMesh(prismGeo, prismMat, prismCount);
    const prismDummy = new THREE.Object3D();
    for (let i = 0; i < prismCount; i += 1) {
      const a = (i / prismCount) * Math.PI * 2;
      prismDummy.position.set(Math.cos(a) * 1.98, Math.sin(i * 1.3) * 0.34, Math.sin(a) * 1.98);
      prismDummy.rotation.set(a * 0.5, a, 0.3);
      prismDummy.updateMatrix();
      prisms.setMatrixAt(i, prismDummy.matrix);
    }
    prisms.computeBoundingSphere();
    coreGroup.add(prisms);
    disposables.push(prismGeo, prismMat);

    // Part 10: Real Vault Product Orbital Satellites + Radial Connectors
    const nodeGroup = new THREE.Group();
    scene.add(nodeGroup);
    const pickables: THREE.Mesh[] = [];
    const sphereGeo = new THREE.SphereGeometry(0.118, 16, 16);
    const collarGeo = new THREE.TorusGeometry(0.165, 0.014, 8, 24);
    disposables.push(sphereGeo, collarGeo);

    for (const item of orbitalNodes) {
      const mat = new THREE.MeshStandardMaterial({
        color: item.colorHex,
        emissive: item.colorHex,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.4,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      const px = Math.cos(item.angleRad) * item.orbitRadius;
      const pz = Math.sin(item.angleRad) * item.orbitRadius * 0.72;
      mesh.position.set(px, item.yOffset, pz);
      mesh.userData.orbitalNode = item;

      const collarMat = new THREE.MeshBasicMaterial({
        color: item.colorHex,
        transparent: true,
        opacity: 0.5,
      });
      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.rotation.x = Math.PI / 2;
      mesh.add(collar);

      nodeGroup.add(mesh);
      pickables.push(mesh);
      disposables.push(mat, collarMat);

      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(px, item.yOffset, pz),
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: item.colorHex,
        transparent: true,
        opacity: 0.24,
      });
      const tether = new THREE.Line(lineGeo, lineMat);
      nodeGroup.add(tether);
      disposables.push(lineGeo, lineMat);
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycastMs = 0;
    let isHovered = false;
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const drawOnce = (dt: number, elapsedSec: number) => {
      if (disposed) return;
      const tMeta = telemetryRef.current;
      fresnelMat.uniforms.uTime.value = elapsedSec * (tMeta.pulseHz / 1.8);
      fresnelMat.uniforms.uRimColor.value.setHex(tMeta.colorHex);
      fresnelMat.uniforms.uAccentColor.value.setHex(tMeta.secondaryHex);
      fresnelMat.uniforms.uPlasmaColor.value.setHex(tMeta.plasmaHex);
      cageMat.color.setHex(tMeta.colorHex);
      pylonMat.color.setHex(tMeta.colorHex);
      pylonMat.emissive.setHex(tMeta.colorHex);
      ring2Mat.color.setHex(tMeta.secondaryHex);
      ring2Mat.emissive.setHex(tMeta.secondaryHex);
      rimLight.color.setHex(tMeta.colorHex);
      if (!reducedMotionRef.current && !orbitPausedRef.current) {
        const speed = (isHovered ? 1.45 : 1.0) * tMeta.angularSpeed;
        fresnelCore.rotation.y += dt * speed;
        fresnelCore.rotation.x += dt * speed * 0.35;
        shellMesh.rotation.y += dt * speed * 0.85;
        cageLines.rotation.y -= dt * speed * 0.7;
        ring1.rotation.z += dt * speed * 0.45;
        ring2.rotation.y -= dt * speed * 0.6;
        prisms.rotation.y -= dt * speed * 0.5;
        nodeGroup.rotation.y += dt * (tMeta.angularSpeed * 0.72);
        coreGroup.position.y = Math.sin(elapsedSec * 1.2) * 0.055;
      }
      if (!isSoftwareGl) controls.update();
      renderer.render(scene, camera);
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!document.hidden) {
        drawOnce(dt, now * 0.001);
      }

      if (isSoftwareGl || reducedMotionRef.current) {
        return;
      }
      frameId = requestAnimationFrame(tick);
    };

    let softBusy = false;
    let softDirty = false;
    const requestSingleRender = () => {
      if (disposed) return;
      if (!(isSoftwareGl || reducedMotionRef.current)) return;
      if (softBusy) {
        softDirty = true;
        return;
      }
      softBusy = true;
      requestAnimationFrame(() => {
        softDirty = false;
        if (disposed) return;
        drawOnce(0.016, performance.now() * 0.001);
        const finishSoft = () => {
          softBusy = false;
          if (softDirty) requestSingleRender();
        };
        if (isSoftwareGl) {
          const gl2 = renderer.getContext() as WebGL2RenderingContext;
          if (typeof gl2.fenceSync === 'function') {
            const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl2.flush();
            const poll = () => {
              if (disposed) {
                if (sync) gl2.deleteSync(sync);
                return;
              }
              const state = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
              if (state === gl2.UNSIGNALED) {
                setTimeout(poll, 5);
              } else {
                if (sync) gl2.deleteSync(sync);
                finishSoft();
              }
            };
            setTimeout(poll, 5);
          } else {
            setTimeout(finishSoft, 40);
          }
        } else {
          finishSoft();
        }
      });
    };

    const onControlsChange = () => requestSingleRender();
    controls.addEventListener('change', onControlsChange);
    requestRenderRef.current = requestSingleRender;
    resetViewRef.current = () => {
      camera.position.set(0, 2.0, 5.55);
      controls.target.set(0, 0, 0);
      controls.update();
      requestSingleRender();
    };
    zoomViewRef.current = (factor: number) => {
      const offset = camera.position.clone().sub(controls.target);
      const currentDist = offset.length();
      const nextDist = Math.max(3.3, Math.min(8.4, currentDist * factor));
      offset.normalize().multiplyScalar(nextDist);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      requestSingleRender();
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastMs < 55) return;
      lastRaycastMs = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const found = hits[0].object.userData.orbitalNode as OrbitalPortfolioNode | undefined;
        if (found) {
          setHoveredProductId(found.productId);
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }
      renderer.domElement.style.cursor = 'grab';
    };

    const onPointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const found = hits[0].object.userData.orbitalNode as OrbitalPortfolioNode | undefined;
        if (found) {
          setActiveNode(found);
          setHoveredProductId(found.productId);
          requestSingleRender();
        }
      }
    };

    const onMouseEnter = () => {
      isHovered = true;
      requestSingleRender();
    };
    const onMouseLeave = () => {
      isHovered = false;
      setHoveredProductId(null);
      requestSingleRender();
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setMode('2d');
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('mouseenter', onMouseEnter);
    renderer.domElement.addEventListener('mouseleave', onMouseLeave);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let lastW = width;
    let lastH = height;
    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 260);
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      drawOnce(0, performance.now() * 0.001);
    });
    ro.observe(container);

    drawOnce(0.016, performance.now() * 0.001);
    if (!isSoftwareGl && !reducedMotionRef.current) {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      requestRenderRef.current = null;
      resetViewRef.current = null;
      zoomViewRef.current = null;
      ro.disconnect();
      controls.removeEventListener('change', onControlsChange);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('mouseenter', onMouseEnter);
      renderer.domElement.removeEventListener('mouseleave', onMouseLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [mode, orbitalNodes, presetAccent.primaryHex, presetAccent.secondaryHex, qualityBudget.maxDpr]);

  return (
    <div className="relative h-full min-h-[268px] lg:min-h-[304px] rounded-xl overflow-hidden border border-[var(--tn-border)] bg-[#060C1B]">
      {mode === '3d' ? (
        <div
          ref={mountRef}
          className="w-full h-full min-h-[268px] lg:min-h-[304px] cursor-grab active:cursor-grabbing"
          aria-label="Interactive 3D Omega Product Intelligence Reactor showing orbital Vault products"
        />
      ) : (
        <div className="w-full h-full min-h-[268px] lg:min-h-[304px] flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#0A1326] to-[#111D35]">
          <svg viewBox="0 0 180 120" className="w-48 h-32" aria-hidden="true">
            <ellipse cx="90" cy="60" rx="68" ry="26" fill="none" stroke="rgba(67,217,255,0.35)" strokeWidth="1.2" />
            <ellipse cx="90" cy="60" rx="46" ry="38" fill="none" stroke="rgba(146,112,255,0.35)" strokeWidth="1.2" transform="rotate(-18 90 60)" />
            <polygon points="90,32 112,47 104,76 76,76 68,47" fill="rgba(52,120,255,0.28)" stroke="#43D9FF" strokeWidth="1.5" />
            {orbitalNodes.slice(0, 6).map((node, idx) => {
              const a = (idx / Math.max(1, Math.min(orbitalNodes.length, 6))) * Math.PI * 2;
              const cx = 90 + Math.cos(a) * 62;
              const cy = 60 + Math.sin(a) * 24;
              return <circle key={node.productId} cx={cx} cy={cy} r="4.5" fill={node.accentCss} />;
            })}
          </svg>
          <p className="text-[11px] font-mono text-slate-300 mt-1">
            {products.length} Vault node(s) mapped · Procedural Reactor Schematic
          </p>
        </div>
      )}

      {/* Top Context Strip + Controls (no backdrop-filter over WebGL) */}
      <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
        <span
          data-testid="reactor-telemetry-badge"
          className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-100 bg-[#060C1B]/90 px-2.5 py-1 rounded border border-slate-700/80 whitespace-nowrap"
          title={resolvedTelemetry.summary}
        >
          <span
            className="font-semibold"
            style={{ color: resolvedTelemetry.accentCss }}
          >
            {resolvedTelemetry.label}
          </span>
          <span className="text-slate-400">·</span>
          <span>{orbitalNodes.length} Nodes</span>
        </span>
        <div className="flex items-center gap-1 pointer-events-auto shrink-0">
          <select
            aria-label="Reactor telemetry mode"
            value={stateOverride}
            onChange={(e) => setStateOverride(e.target.value as 'auto' | ReactorTelemetryState)}
            className="px-1.5 py-1 text-[10px] font-mono text-slate-200 bg-[#060C1B]/92 border border-slate-700/80 rounded-md focus:outline-none focus:border-cyan-400"
          >
            <option value="auto">Auto</option>
            <option value="idle">Idle</option>
            <option value="processing">Processing</option>
            <option value="ai_analysis">AI Analysis</option>
            <option value="syncing">Syncing</option>
            <option value="warning">Warning</option>
            <option value="success">Success</option>
            <option value="critical_alert">Critical</option>
          </select>
          {mode === '3d' && (
            <>
              <button
                type="button"
                onClick={() => zoomViewRef.current?.(0.84)}
                aria-label="Zoom in 3D reactor"
                title="Zoom in"
                className="inline-flex items-center justify-center p-1 text-[10px] font-mono text-slate-200 bg-slate-950/88 hover:bg-slate-900 border border-slate-700/80 rounded-md"
              >
                <ZoomIn className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => zoomViewRef.current?.(1.18)}
                aria-label="Zoom out 3D reactor"
                title="Zoom out"
                className="inline-flex items-center justify-center p-1 text-[10px] font-mono text-slate-200 bg-slate-950/88 hover:bg-slate-900 border border-slate-700/80 rounded-md"
              >
                <ZoomOut className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => resetViewRef.current?.()}
                aria-label="Reset 3D reactor camera"
                title="Reset camera view"
                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono text-slate-200 bg-slate-950/88 hover:bg-slate-900 border border-slate-700/80 rounded-md whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span className="hidden sm:inline">Reset</span>
              </button>
              <button
                type="button"
                onClick={() => setOrbitPaused((p) => !p)}
                aria-label={orbitPaused ? 'Resume orbital rotation' : 'Pause orbital rotation'}
                title={orbitPaused ? 'Resume orbit' : 'Pause orbit'}
                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono text-slate-200 bg-slate-950/88 hover:bg-slate-900 border border-slate-700/80 rounded-md whitespace-nowrap"
              >
                {orbitPaused ? <Play className="w-3 h-3" aria-hidden="true" /> : <Pause className="w-3 h-3" aria-hidden="true" />}
                <span className="hidden sm:inline">{orbitPaused ? 'Orbit' : 'Pause'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setMode((m) => (m === '3d' ? '2d' : '3d'))}
            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono text-slate-200 bg-slate-950/88 hover:bg-slate-900 border border-slate-700/80 rounded-md whitespace-nowrap"
            title={mode === '3d' ? 'Switch to 2D Schematic' : 'Launch 3D Reactor'}
          >
            {mode === '3d' ? (
              <>
                <Layers className="w-3 h-3" aria-hidden="true" />
                2D
              </>
            ) : (
              <>
                <Box className="w-3 h-3" aria-hidden="true" />
                3D
              </>
            )}
          </button>
        </div>
      </div>

      {/* Bottom Interactive Node Summary Bar (solid/rgba over WebGL, zero backdrop-filter) */}
      <div className="absolute bottom-2.5 left-3 right-3 bg-[#091021]/92 border border-slate-700/75 rounded-lg px-3 py-2 flex items-center justify-between gap-2.5">
        {selectedNode ? (
          <>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: selectedNode.accentCss }}
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-white truncate">
                  {selectedNode.name}
                </p>
              </div>
              <p className="text-[11px] font-mono text-slate-300 truncate">
                {selectedNode.brand} · Model {selectedNode.modelNumber} · {selectedNode.matchStatus.replace('_', ' ')}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {orbitalNodes.length > 1 && (
                <button
                  type="button"
                  onClick={cycleOrbitalNode}
                  aria-label="Select next orbital product node"
                  title="Cycle orbital product node"
                  className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-mono text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 rounded-md whitespace-nowrap"
                >
                  Next
                  <ChevronRight className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              <Link
                to={`/vault/${selectedNode.productId}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-cyan-200 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 rounded-md whitespace-nowrap"
              >
                Inspect
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </Link>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between w-full gap-2">
            <span className="text-[11px] text-slate-300 truncate">
              Register products in My Vault to populate orbital nodes
            </span>
            <Link
              to="/vault/new"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              Add Item
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
