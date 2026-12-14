import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Bookmark, BookmarkCheck, Box, Camera, Eye, FlaskConical, Layers, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useInvestigationTray } from '../lib/investigationTray';
import {
  createBrushedMetalMaps,
  createCarbonPolymerMaps,
  createCircuitPcbMaps,
  type ProceduralPbrMapSet,
} from '../lib/proceduralTextures';
import type { BomNode, Product } from '../types/tracenest';

type TwinMaterialPreset = 'telemetry' | 'titanium' | 'polymer' | 'xray';

export type TwinInspectionMode =
  | 'assembly'
  | 'exploded'
  | 'material'
  | 'engineering'
  | 'lifecycle'
  | 'inspection'
  | 'maintenance';

const TWIN_INSPECTION_MODES: Array<{
  id: TwinInspectionMode;
  label: string;
  description: string;
}> = [
  { id: 'assembly', label: 'Assembly', description: 'Assembled mechanical topology at 0x separation' },
  { id: 'exploded', label: 'Exploded', description: 'Spatial BOM breakdown along assembly axes with guide leaders' },
  { id: 'material', label: 'Material', description: 'PBR surface finish inspection & composition provenance' },
  { id: 'engineering', label: 'Engineering', description: 'CAD X-Ray wireframe envelope & dimensional edges' },
  { id: 'lifecycle', label: 'Lifecycle', description: 'Health overlay: green active, amber NRND/risk, red EOL' },
  { id: 'inspection', label: 'Inspection', description: 'Focused close-up camera lock on active subassembly' },
  { id: 'maintenance', label: 'Maintenance', description: 'Highlights serviceable subsystems & field-replaceable parts' },
];

interface SpatialPartDescriptor {
  id: string;
  label: string;
  partNumber: string;
  nodeType: string;
  lifecycleState: string;
  quantity: number;
  supplierName: string;
  basePos: [number, number, number];
  explodeDir: [number, number, number];
  dims: [number, number, number];
  colorHex: number;
  accentHex: string;
}

function buildSpatialParts(
  product: Product | undefined,
  bomNodes: BomNode[],
): { parts: SpatialPartDescriptor[]; isBomConnected: boolean } {
  const scoped = product ? bomNodes.filter((b) => b.productId === product.id) : bomNodes;
  if (scoped.length === 0) {
    return {
      isBomConnected: false,
      parts: [
        {
          id: 'chassis-root',
          label: product?.name || 'Primary Product Enclosure',
          partNumber: product?.modelNumber || 'ROOT-ASSY',
          nodeType: 'assembly',
          lifecycleState: 'active',
          quantity: 1,
          supplierName: product?.brand || 'Manufacturer',
          basePos: [0, -0.08, 0],
          explodeDir: [0, 0.45, 0],
          dims: [2.2, 1.15, 1.5],
          colorHex: 0x334155,
          accentHex: '#32D6A0',
        },
        {
          id: 'core-pcb',
          label: 'Control & Sensor Logic Subassembly',
          partNumber: 'PCB-MAIN-01',
          nodeType: 'subassembly',
          lifecycleState: 'active',
          quantity: 1,
          supplierName: 'Internal Subassembly',
          basePos: [0, 0.25, 0],
          explodeDir: [0, 1.25, 0.25],
          dims: [1.5, 0.22, 1.05],
          colorHex: 0x3478ff,
          accentHex: '#43D9FF',
        },
        {
          id: 'thermal-shield',
          label: 'Thermal & Isolation Module',
          partNumber: 'THM-ISO-02',
          nodeType: 'component',
          lifecycleState: 'active',
          quantity: 1,
          supplierName: 'Enclosure Module',
          basePos: [0.65, 0.48, 0.35],
          explodeDir: [0.85, 1.05, 0.6],
          dims: [0.62, 0.36, 0.55],
          colorHex: 0x059669,
          accentHex: '#32D6A0',
        },
      ],
    };
  }

  const mapped = scoped.slice(0, 12).map((node, idx) => {
    const colorHex =
      node.lifecycleState === 'eol'
        ? 0xdc2626
        : node.lifecycleState === 'single_source_risk' || node.lifecycleState === 'nrnd'
          ? 0xd97706
          : node.nodeType === 'firmware'
            ? 0x3478ff
            : node.nodeType === 'assembly'
              ? 0x334155
              : 0x059669;

    const accentHex =
      node.lifecycleState === 'eol'
        ? '#F87171'
        : node.lifecycleState === 'single_source_risk' || node.lifecycleState === 'nrnd'
          ? '#FBBF24'
          : node.nodeType === 'firmware'
            ? '#43D9FF'
            : '#32D6A0';

    if (idx === 0) {
      return {
        id: node.id,
        label: node.name,
        partNumber: node.partNumber,
        nodeType: node.nodeType,
        lifecycleState: node.lifecycleState,
        quantity: node.quantity,
        supplierName: node.supplierName || 'Unspecified',
        basePos: [0, -0.2, 0] as [number, number, number],
        explodeDir: [0, -0.75, 0] as [number, number, number],
        dims: [2.4, 0.6, 1.7] as [number, number, number],
        colorHex,
        accentHex,
      };
    }

    const angle = ((idx - 1) / Math.max(1, Math.min(scoped.length - 1, 11))) * Math.PI * 2;
    const radius = 0.88;
    const yLayer = 0.35 + ((idx - 1) % 3) * 0.42;
    const bx = Number((Math.cos(angle) * radius).toFixed(2));
    const bz = Number((Math.sin(angle) * radius * 0.72).toFixed(2));

    const dims: [number, number, number] =
      node.nodeType === 'firmware'
        ? [0.65, 0.16, 0.65]
        : node.nodeType === 'subassembly'
          ? [0.95, 0.28, 0.78]
          : [0.68, 0.38, 0.56];

    return {
      id: node.id,
      label: node.name,
      partNumber: node.partNumber,
      nodeType: node.nodeType,
      lifecycleState: node.lifecycleState,
      quantity: node.quantity,
      supplierName: node.supplierName || 'Unspecified',
      basePos: [bx, yLayer, bz] as [number, number, number],
      explodeDir: [bx * 1.35, 0.6 + ((idx - 1) % 3) * 0.65, bz * 1.35] as [number, number, number],
      dims,
      colorHex,
      accentHex,
    };
  });

  return { parts: mapped, isBomConnected: true };
}

function buildCompositePartGroup(
  part: SpatialPartDescriptor,
  disposables: Array<{ dispose: () => void }>,
  pickables: THREE.Mesh[],
  pbrTextures: {
    metal: ProceduralPbrMapSet;
    pcb: ProceduralPbrMapSet;
    polymer: ProceduralPbrMapSet;
  },
): { group: THREE.Group; primaryMat: THREE.MeshPhysicalMaterial; wireEdges: THREE.LineSegments } {
  const group = new THREE.Group();
  const [w, h, d] = part.dims;

  const isAssembly = part.nodeType === 'assembly';
  const isSubassembly = part.nodeType === 'subassembly';
  const isFirmware = part.nodeType === 'firmware';
  const texSet = isAssembly
    ? pbrTextures.metal
    : isSubassembly || isFirmware
      ? pbrTextures.pcb
      : pbrTextures.polymer;

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: part.colorHex,
    map: texSet.albedoMap || null,
    roughnessMap: texSet.roughnessMap,
    bumpMap: texSet.bumpMap,
    bumpScale: isAssembly ? 0.015 : 0.022,
    roughness: isAssembly ? 0.32 : 0.44,
    metalness: isAssembly ? 0.68 : 0.28,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
  });
  disposables.push(primaryMat);

  let primaryGeo: THREE.BufferGeometry;
  if (part.nodeType === 'component') {
    primaryGeo = new THREE.CylinderGeometry(w * 0.42, w * 0.46, h, 24);
  } else {
    primaryGeo = new THREE.BoxGeometry(w, h, d);
  }
  const primaryMesh = new THREE.Mesh(primaryGeo, primaryMat);
  primaryMesh.userData.partId = part.id;
  group.add(primaryMesh);
  pickables.push(primaryMesh);
  disposables.push(primaryGeo);

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.2,
  });
  disposables.push(trimMat);

  if (part.nodeType === 'assembly') {
    const rimGeo = new THREE.BoxGeometry(w * 1.03, h * 0.22, d * 1.03);
    const rimMesh = new THREE.Mesh(rimGeo, trimMat);
    rimMesh.position.y = -h * 0.35;
    rimMesh.userData.partId = part.id;
    group.add(rimMesh);
    pickables.push(rimMesh);

    const ventGeo = new THREE.CylinderGeometry(0.18, 0.18, h * 0.14, 18);
    const ventMat = new THREE.MeshStandardMaterial({
      color: 0x43d9ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const ventMesh = new THREE.Mesh(ventGeo, ventMat);
    ventMesh.position.set(w * 0.34, h * 0.5, 0);
    ventMesh.userData.partId = part.id;
    group.add(ventMesh);
    pickables.push(ventMesh);
    disposables.push(rimGeo, ventGeo, ventMat);
  } else if (part.nodeType === 'subassembly') {
    const chipGeo = new THREE.BoxGeometry(w * 0.38, h * 0.55, d * 0.38);
    const chipMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.12 });
    const chip = new THREE.Mesh(chipGeo, chipMat);
    chip.position.set(0, h * 0.58, 0);
    chip.userData.partId = part.id;
    group.add(chip);
    pickables.push(chip);

    const railGeo = new THREE.BoxGeometry(w * 0.85, h * 0.35, 0.09);
    const rail = new THREE.Mesh(railGeo, trimMat);
    rail.position.set(0, h * 0.42, d * 0.36);
    rail.userData.partId = part.id;
    group.add(rail);
    pickables.push(rail);
    disposables.push(chipGeo, chipMat, railGeo);
  } else if (part.nodeType === 'firmware') {
    const dieGeo = new THREE.CylinderGeometry(w * 0.34, w * 0.34, h * 0.6, 6);
    const die = new THREE.Mesh(dieGeo, trimMat);
    die.position.y = h * 0.65;
    die.userData.partId = part.id;
    group.add(die);
    pickables.push(die);
    disposables.push(dieGeo);
  } else {
    const flangeGeo = new THREE.TorusGeometry(w * 0.46, 0.035, 10, 28);
    const flange = new THREE.Mesh(flangeGeo, trimMat);
    flange.rotation.x = Math.PI / 2;
    flange.position.y = h * 0.18;
    flange.userData.partId = part.id;
    group.add(flange);
    pickables.push(flange);
    disposables.push(flangeGeo);
  }

  const edges = new THREE.EdgesGeometry(primaryGeo);
  const wireMat = new THREE.LineBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.28,
  });
  const wireEdges = new THREE.LineSegments(edges, wireMat);
  primaryMesh.add(wireEdges);
  disposables.push(edges, wireMat);

  return { group, primaryMat, wireEdges };
}

export function SpatialDigitalTwinCanvas({
  product,
  bomNodes,
  modelUrl,
}: {
  product: Product | undefined;
  bomNodes: BomNode[];
  modelUrl?: string;
}) {
  const { qualityBudget } = useTheme();
  const { isPinned, pinItem, unpinItem } = useInvestigationTray();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [explodeFactor, setExplodeFactor] = useState(0.55);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [materialPreset, setMaterialPreset] = useState<TwinMaterialPreset>('telemetry');
  const [inspectionMode, setInspectionMode] = useState<TwinInspectionMode>('exploded');
  const [webglStatus, setWebglStatus] = useState<'ready' | 'software' | 'fallback'>('ready');
  const [hudExpanded, setHudExpanded] = useState(true);
  const [expandedHeight, setExpandedHeight] = useState(false);
  const [materialDrawerOpen, setMaterialDrawerOpen] = useState(false);
  const [gltfLoaded, setGltfLoaded] = useState(false);

  const { parts, isBomConnected } = useMemo(
    () => buildSpatialParts(product, bomNodes),
    [product, bomNodes],
  );
  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedPartId) || parts[0] || null,
    [parts, selectedPartId],
  );

  const explodeRef = useRef(explodeFactor);
  explodeRef.current = explodeFactor;
  const selectedIdRef = useRef(selectedPart?.id || null);
  selectedIdRef.current = selectedPart?.id || null;
  const presetRef = useRef(materialPreset);
  presetRef.current = materialPreset;
  const modeRef = useRef(inspectionMode);
  modeRef.current = inspectionMode;
  const requestRenderRef = useRef<(() => void) | null>(null);
  const cameraPresetRef = useRef<((preset: 'iso' | 'top' | 'side' | 'front') => void) | null>(null);
  const focusPartRef = useRef<((partId: string) => void) | null>(null);
  const snapshotRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (parts.length > 0 && (!selectedPartId || !parts.some((p) => p.id === selectedPartId))) {
      setSelectedPartId(parts[0].id);
    }
  }, [parts, selectedPartId]);

  useEffect(() => {
    requestRenderRef.current?.();
  }, [explodeFactor, selectedPart?.id, materialPreset, inspectionMode]);

  const handleSelectInspectionMode = (nextMode: TwinInspectionMode) => {
    setInspectionMode(nextMode);
    if (nextMode === 'assembly') {
      setExplodeFactor(0);
    } else if (nextMode === 'exploded' && explodeFactor < 0.25) {
      setExplodeFactor(0.75);
    } else if (nextMode === 'material') {
      setMaterialDrawerOpen(true);
    } else if (nextMode === 'inspection' && selectedPart) {
      focusPartRef.current?.(selectedPart.id);
    }
  };

  useEffect(() => {
    if (viewMode !== '3d') return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglStatus('fallback');
      setViewMode('2d');
      return;
    }

    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(unmasked);
    } catch {
      isSoftwareGl = false;
    }
    setWebglStatus(isSoftwareGl ? 'software' : 'ready');

    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, qualityBudget.maxDpr),
    );
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b18);
    scene.fog = new THREE.FogExp2(0x060b18, 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(4.3, 3.1, 4.9);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.2;
    controls.maxDistance = 12;
    controls.target.set(0, 0.35, 0);
    controls.update();

    const disposables: Array<{ dispose: () => void }> = [];

    const grid = new THREE.GridHelper(11, 22, 0x334155, 0x17243a);
    grid.position.y = -0.92;
    scene.add(grid);

    const shadowGeo = new THREE.RingGeometry(0.25, 2.2, 48);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -0.9;
    scene.add(shadowDisc);
    disposables.push(shadowGeo, shadowMat);

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0b1222, 0.68));
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.5);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x43d9ff, 0.95);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    const meshMap = new Map<
      string,
      {
        group: THREE.Group;
        part: SpatialPartDescriptor;
        primaryMat: THREE.MeshPhysicalMaterial;
        wireEdges: THREE.LineSegments;
        currentExplode: number;
      }
    >();
    const pickables: THREE.Mesh[] = [];

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const pbrTextures = {
      metal: createBrushedMetalMaps(maxAnisotropy),
      pcb: createCircuitPcbMaps(maxAnisotropy),
      polymer: createCarbonPolymerMaps(maxAnisotropy),
    };
    disposables.push(pbrTextures.metal, pbrTextures.pcb, pbrTextures.polymer);

    const proceduralAssemblyGroup = new THREE.Group();
    scene.add(proceduralAssemblyGroup);

    for (const part of parts) {
      const built = buildCompositePartGroup(part, disposables, pickables, pbrTextures);
      built.group.position.set(part.basePos[0], part.basePos[1], part.basePos[2]);
      proceduralAssemblyGroup.add(built.group);
      meshMap.set(part.id, {
        group: built.group,
        part,
        primaryMat: built.primaryMat,
        wireEdges: built.wireEdges,
        currentExplode: explodeRef.current,
      });
    }

    // Dynamic 3D Explosion Wire-Leader Guide Lines (base anchor -> exploded centroid)
    const leaderPositions = new Float32Array(parts.length * 6);
    const leaderGeo = new THREE.BufferGeometry();
    leaderGeo.setAttribute('position', new THREE.BufferAttribute(leaderPositions, 3));
    const leaderMat = new THREE.LineBasicMaterial({
      color: 0x35dfff,
      transparent: true,
      opacity: 0.42,
    });
    const leaderLines = new THREE.LineSegments(leaderGeo, leaderMat);
    proceduralAssemblyGroup.add(leaderLines);
    disposables.push(leaderGeo, leaderMat);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let desiredCamPos: THREE.Vector3 | null = null;
    let frameBusy = false;
    let frameDirty = false;
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    let gltfGroup: THREE.Object3D | null = null;
    if (modelUrl) {
      import('three/examples/jsm/loaders/GLTFLoader.js')
        .then(({ GLTFLoader }) => {
          if (disposed) return;
          const loader = new GLTFLoader();
          loader.load(
            modelUrl,
            (gltf) => {
              if (disposed) return;
              const root = gltf.scene;
              const box = new THREE.Box3().setFromObject(root);
              const size = box.getSize(new THREE.Vector3());
              const maxDim = Math.max(size.x, size.y, size.z, 0.001);
              const scale = 2.4 / maxDim;
              root.scale.setScalar(scale);
              box.setFromObject(root);
              const center = box.getCenter(new THREE.Vector3());
              root.position.sub(center);
              root.position.y += 0.25;
              root.traverse((obj) => {
                const mesh = obj as THREE.Mesh;
                if (mesh.isMesh) {
                  if (mesh.geometry) disposables.push(mesh.geometry);
                  if (Array.isArray(mesh.material)) {
                    mesh.material.forEach((m) => disposables.push(m));
                  } else if (mesh.material) {
                    disposables.push(mesh.material);
                  }
                }
              });
              gltfGroup = root;
              proceduralAssemblyGroup.visible = false;
              scene.add(gltfGroup);
              setGltfLoaded(true);
              requestRender();
            },
            undefined,
            () => {
              if (!disposed) {
                proceduralAssemblyGroup.visible = true;
                setGltfLoaded(false);
              }
            },
          );
        })
        .catch(() => {
          if (!disposed) setGltfLoaded(false);
        });
    } else {
      setGltfLoaded(false);
    }

    const requestRender = () => {
      if (disposed) return;
      if (frameBusy) {
        frameDirty = true;
        return;
      }
      frameBusy = true;
      frameId = requestAnimationFrame((now) => {
        frameDirty = false;
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
        lastTime = now;

        const targetExplode = explodeRef.current;
        const activeId = selectedIdRef.current;
        const finishMode = presetRef.current;
        const activeInspectionMode = modeRef.current;
        const isXray = finishMode === 'xray' || activeInspectionMode === 'engineering';
        const isTitanium = finishMode === 'titanium' && activeInspectionMode !== 'lifecycle' && activeInspectionMode !== 'maintenance';
        const isPolymer = finishMode === 'polymer' && activeInspectionMode !== 'lifecycle' && activeInspectionMode !== 'maintenance';
        let stillSettling = false;

        for (const [id, entry] of meshMap.entries()) {
          if (isSoftwareGl) {
            entry.currentExplode = targetExplode;
          } else {
            entry.currentExplode = THREE.MathUtils.damp(
              entry.currentExplode,
              targetExplode,
              10,
              dt,
            );
            if (Math.abs(entry.currentExplode - targetExplode) > 0.004) {
              stillSettling = true;
            }
          }

          const f = entry.currentExplode;
          entry.group.position.set(
            entry.part.basePos[0] + entry.part.explodeDir[0] * f,
            entry.part.basePos[1] + entry.part.explodeDir[1] * f,
            entry.part.basePos[2] + entry.part.explodeDir[2] * f,
          );

          const partIdx = parts.indexOf(entry.part);
          if (partIdx >= 0) {
            const offset = partIdx * 6;
            leaderPositions[offset] = entry.part.basePos[0];
            leaderPositions[offset + 1] = entry.part.basePos[1];
            leaderPositions[offset + 2] = entry.part.basePos[2];
            leaderPositions[offset + 3] = entry.group.position.x;
            leaderPositions[offset + 4] = entry.group.position.y;
            leaderPositions[offset + 5] = entry.group.position.z;
          }

          entry.primaryMat.wireframe = isXray;
          entry.primaryMat.transparent = isXray || activeInspectionMode === 'maintenance';

          if (activeInspectionMode === 'lifecycle') {
            const isEol = entry.part.lifecycleState === 'eol';
            const isRisk =
              entry.part.lifecycleState === 'nrnd' ||
              entry.part.lifecycleState === 'single_source_risk';
            entry.primaryMat.color.setHex(isEol ? 0xef4444 : isRisk ? 0xf59e0b : 0x10b981);
            entry.primaryMat.metalness = 0.25;
            entry.primaryMat.roughness = 0.35;
            entry.primaryMat.clearcoat = 0.55;
            entry.primaryMat.opacity = 1;
          } else if (activeInspectionMode === 'maintenance') {
            const isServiceable =
              entry.part.nodeType === 'subassembly' ||
              entry.part.nodeType === 'component' ||
              entry.part.lifecycleState !== 'active';
            entry.primaryMat.color.setHex(
              entry.part.lifecycleState === 'eol' || entry.part.lifecycleState === 'nrnd'
                ? 0xf59e0b
                : isServiceable
                  ? 0x0ea5e9
                  : 0x334155,
            );
            entry.primaryMat.opacity = isServiceable ? 0.96 : 0.42;
            entry.primaryMat.metalness = isServiceable ? 0.42 : 0.65;
            entry.primaryMat.roughness = 0.34;
          } else if (isTitanium) {
            entry.primaryMat.color.setHex(0x94a3b8);
            entry.primaryMat.metalness = 0.92;
            entry.primaryMat.roughness = 0.2;
            entry.primaryMat.clearcoat = 0.35;
            entry.primaryMat.opacity = isXray ? 0.45 : 1;
          } else if (isPolymer) {
            entry.primaryMat.color.setHex(0x1e293b);
            entry.primaryMat.metalness = 0.08;
            entry.primaryMat.roughness = 0.84;
            entry.primaryMat.clearcoat = 0.05;
            entry.primaryMat.opacity = isXray ? 0.45 : 1;
          } else {
            entry.primaryMat.color.setHex(entry.part.colorHex);
            entry.primaryMat.metalness = entry.part.nodeType === 'assembly' ? 0.68 : 0.28;
            entry.primaryMat.roughness = entry.part.nodeType === 'assembly' ? 0.32 : 0.44;
            entry.primaryMat.clearcoat = 0.45;
            entry.primaryMat.opacity = isXray ? 0.45 : 1;
          }

          if (id === activeId) {
            entry.primaryMat.emissive.setHex(
              activeInspectionMode === 'inspection' ? 0x0ea5e9 : 0x0284c7,
            );
            entry.primaryMat.emissiveIntensity = activeInspectionMode === 'inspection' ? 0.78 : 0.55;
            (entry.wireEdges.material as THREE.LineBasicMaterial).color.setHex(0x43d9ff);
            (entry.wireEdges.material as THREE.LineBasicMaterial).opacity = 0.95;
          } else if (activeInspectionMode === 'lifecycle') {
            const isEol = entry.part.lifecycleState === 'eol';
            const isRisk =
              entry.part.lifecycleState === 'nrnd' ||
              entry.part.lifecycleState === 'single_source_risk';
            entry.primaryMat.emissive.setHex(isEol ? 0x991b1b : isRisk ? 0x92400e : 0x065f46);
            entry.primaryMat.emissiveIntensity = 0.28;
            (entry.wireEdges.material as THREE.LineBasicMaterial).color.setHex(
              isEol ? 0xfca5a5 : isRisk ? 0xfcd34d : 0x6ee7b7,
            );
            (entry.wireEdges.material as THREE.LineBasicMaterial).opacity = 0.7;
          } else if (activeInspectionMode === 'maintenance' && entry.part.nodeType !== 'assembly') {
            entry.primaryMat.emissive.setHex(0x0369a1);
            entry.primaryMat.emissiveIntensity = 0.22;
            (entry.wireEdges.material as THREE.LineBasicMaterial).color.setHex(0x38bdf8);
            (entry.wireEdges.material as THREE.LineBasicMaterial).opacity = 0.65;
          } else {
            entry.primaryMat.emissive.setHex(0x000000);
            entry.primaryMat.emissiveIntensity = 0;
            (entry.wireEdges.material as THREE.LineBasicMaterial).color.setHex(0xe2e8f0);
            (entry.wireEdges.material as THREE.LineBasicMaterial).opacity =
              activeInspectionMode === 'engineering' ? 0.68 : 0.25;
          }
        }

        leaderLines.visible = targetExplode > 0.04;
        leaderGeo.attributes.position.needsUpdate = true;

        if (desiredCamPos) {
          if (isSoftwareGl) {
            camera.position.copy(desiredCamPos);
            desiredCamPos = null;
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 8, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 8, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 8, dt);
            if (camera.position.distanceTo(desiredCamPos) < 0.04) {
              desiredCamPos = null;
            } else {
              stillSettling = true;
            }
          }
        }

        if (!isSoftwareGl) controls.update();
        renderer.render(scene, camera);

        const done = () => {
          frameBusy = false;
          if (frameDirty || stillSettling) requestRender();
        };

        if (isSoftwareGl) {
          setTimeout(done, 40);
        } else {
          done();
        }
      });
    };
    requestRenderRef.current = requestRender;

    cameraPresetRef.current = (preset) => {
      if (preset === 'top') desiredCamPos = new THREE.Vector3(0.05, 6.8, 0.05);
      else if (preset === 'side') desiredCamPos = new THREE.Vector3(6.4, 0.8, 0.1);
      else if (preset === 'front') desiredCamPos = new THREE.Vector3(0.1, 0.95, 6.2);
      else desiredCamPos = new THREE.Vector3(4.3, 3.1, 4.9);
      controls.target.set(0, 0.35, 0);
      requestRender();
    };

    focusPartRef.current = (partId: string) => {
      const targetEntry = meshMap.get(partId);
      if (!targetEntry) return;
      const p = targetEntry.group.position;
      controls.target.set(p.x, p.y, p.z);
      desiredCamPos = new THREE.Vector3(p.x + 2.1, p.y + 1.45, p.z + 2.35);
      requestRender();
    };

    snapshotRef.current = () => {
      if (disposed) return;
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `tracenest-twin-${product?.modelNumber || 'assembly'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };

    const onControlStart = () => {
      desiredCamPos = null;
    };
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const onPointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.partId as string | undefined;
        if (hitId) {
          setSelectedPartId(hitId);
          requestRender();
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglStatus('fallback');
      setViewMode('2d');
    };
    const onContextRestored = () => {
      setWebglStatus(isSoftwareGl ? 'software' : 'ready');
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      requestRenderRef.current = null;
      cameraPresetRef.current = null;
      focusPartRef.current = null;
      snapshotRef.current = null;
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [modelUrl, parts, product?.modelNumber, qualityBudget.maxDpr, viewMode]);

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="tn-panel rounded-xl p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-mono uppercase font-semibold text-[var(--tn-text-primary)]">
              {product ? `${product.brand} · ${product.name}` : 'Portfolio Assembly Topology'}
            </span>
            <span className="text-[var(--tn-text-muted)]">·</span>
            <span className="font-mono text-[var(--tn-text-secondary)] tabular-nums">
              {parts.length} {isBomConnected ? 'BOM-Connected Nodes' : 'Illustrative Enclosure Parts'}
            </span>
            <span className="text-[var(--tn-text-muted)]">·</span>
            <span className="font-mono text-[var(--tn-text-muted)]">
              {viewMode === '2d' ? '2D Matrix' : webglStatus === 'software' ? 'WebGL (Coalesced)' : 'WebGL Studio'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          {viewMode === '3d' && (
            <>
              <div className="inline-flex items-center p-0.5 rounded-lg tn-panel-elevated">
                {(
                  [
                    ['telemetry', 'Telemetry'],
                    ['titanium', 'Titanium'],
                    ['polymer', 'Polymer'],
                    ['xray', 'X-Ray'],
                  ] as Array<[TwinMaterialPreset, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMaterialPreset(id)}
                    className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap ${
                      materialPreset === id
                        ? 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMaterialDrawerOpen((v) => !v)}
                aria-expanded={materialDrawerOpen}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                  materialDrawerOpen
                    ? 'bg-sky-600 text-white'
                    : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                Material Science
              </button>
              <button
                type="button"
                onClick={() => snapshotRef.current?.()}
                aria-label="Export PNG screenshot of 3D Studio"
                title="Export PNG Screenshot"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setExpandedHeight((v) => !v)}
                aria-label={expandedHeight ? 'Restore studio height' : 'Expand studio height'}
                title={expandedHeight ? 'Restore height' : 'Expand height'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap"
              >
                {expandedHeight ? <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setExplodeFactor(0)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Assemble (0x)
          </button>
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === '3d' ? '2d' : '3d'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-600 rounded-lg whitespace-nowrap shrink-0"
          >
            {viewMode === '3d' ? (
              <>
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                2D Fallback
              </>
            ) : (
              <>
                <Box className="w-3.5 h-3.5" aria-hidden="true" />
                Launch 3D Studio
              </>
            )}
          </button>
        </div>
        </div>

        {/* 7-Mode Spatial Inspection Switcher */}
        <div className="pt-2 border-t border-[var(--tn-border)] flex flex-wrap items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label="7-Mode Spatial Digital Twin Inspection Modes"
            className="flex flex-wrap items-center gap-1"
          >
            {TWIN_INSPECTION_MODES.map((m) => {
              const active = inspectionMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleSelectInspectionMode(m.id)}
                  title={m.description}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-mono text-[var(--tn-text-muted)]" data-testid="twin-mode-description">
            {TWIN_INSPECTION_MODES.find((m) => m.id === inspectionMode)?.description}
          </span>
        </div>
      </div>

      {/* Viewport */}
      {viewMode === '3d' ? (
        <div
          className={`relative rounded-xl overflow-hidden border border-[var(--tn-border)] bg-[#060b18] transition-[height] duration-200 ${
            expandedHeight ? 'h-[600px]' : 'h-[460px]'
          }`}
        >
          <div
            ref={containerRef}
            className="w-full h-full cursor-grab active:cursor-grabbing"
            aria-label="Interactive 3D Product Inspection Studio and BOM Assembly Viewport"
          />

          {/* Top-left minimal readout (zero backdrop-filter over WebGL) */}
          {selectedPart && (
            <div className="absolute top-3 left-3 z-10 max-w-xs bg-[#091021]/92 border border-slate-700/80 rounded-lg p-3 text-slate-100 pointer-events-auto">
              <p className="font-mono text-[11px] text-cyan-300 uppercase">
                {selectedPart.partNumber} · {selectedPart.nodeType}
              </p>
              <p className="text-xs font-semibold text-white mt-0.5">{selectedPart.label}</p>
              <p className="text-[11px] text-slate-300 mt-1 font-mono tabular-nums">
                State: {selectedPart.lifecycleState} · Qty {selectedPart.quantity}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                {selectedPart.supplierName} · {isBomConnected ? 'BOM-Connected' : 'Illustrative enclosure'}
              </p>
                {inspectionMode === 'maintenance' && (
                <p className="text-[11px] text-sky-300 mt-1.5 pt-1.5 border-t border-slate-700/70 font-mono">
                  Serviceability:{' '}
                  {selectedPart.lifecycleState === 'eol'
                    ? 'Replace ASAP (EOL component)'
                    : selectedPart.lifecycleState === 'nrnd'
                      ? 'Schedule spare allocation (NRND)'
                      : selectedPart.nodeType === 'assembly'
                        ? 'Structural chassis'
                        : 'Serviceable subsystem'}
                </p>
              )}
              <div className="mt-2 pt-2 border-t border-slate-700/70 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const partKey = `twin:${selectedPart.id}`;
                    if (isPinned(partKey)) {
                      unpinItem(partKey);
                    } else {
                      pinItem({
                        id: partKey,
                        kind: 'component',
                        label: `${selectedPart.partNumber} · ${selectedPart.label}`,
                        sublabel: `${selectedPart.nodeType} · ${selectedPart.lifecycleState}`,
                        to: product ? `/vault/${product.id}` : '/engineering?tab=bom',
                      });
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                    isPinned(`twin:${selectedPart.id}`)
                      ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-600 bg-slate-800/80 text-slate-200 hover:border-cyan-400/50'
                  }`}
                >
                  {isPinned(`twin:${selectedPart.id}`) ? (
                    <BookmarkCheck className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Bookmark className="w-3 h-3" aria-hidden="true" />
                  )}
                  {isPinned(`twin:${selectedPart.id}`) ? 'Pinned Part' : 'Pin BOM Part'}
                </button>
                <span className="font-mono text-[10px] text-slate-400">
                  {gltfLoaded ? 'GLTF' : 'Procedural 3D'}
                </span>
              </div>
            </div>
          )}

          {/* Collapsible Bottom Control Dock (Zero viewport occlusion & zero backdrop-filter) */}
          <div className="absolute bottom-3 left-3 right-3 z-10 bg-[#091021]/92 border border-slate-700/80 rounded-lg px-3.5 py-2.5 text-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                <label htmlFor="twin-explode-range" className="text-[11px] font-mono text-slate-300 whitespace-nowrap">
                  Exploded View ({explodeFactor.toFixed(2)}x)
                </label>
                <input
                  id="twin-explode-range"
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={explodeFactor}
                  onChange={(e) => setExplodeFactor(Number(e.target.value))}
                  className="flex-1 accent-cyan-400"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="inline-flex items-center p-0.5 rounded bg-slate-900 border border-slate-700">
                  {(['iso', 'front', 'top', 'side'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => cameraPresetRef.current?.(preset)}
                      className="px-2 py-0.5 text-[10px] font-mono uppercase text-slate-300 hover:text-white hover:bg-slate-800 rounded whitespace-nowrap"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHudExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded border border-slate-600 whitespace-nowrap shrink-0"
                >
                  <Eye className="w-3 h-3" aria-hidden="true" />
                  {hudExpanded ? 'Hide BOM Strip' : 'Show BOM Strip'}
                </button>
              </div>
            </div>

            {hudExpanded && (
              <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
                {parts.map((part) => {
                  const active = selectedPart?.id === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => setSelectedPartId(part.id)}
                      className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-cyan-500 text-slate-950 font-semibold border-cyan-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      {part.partNumber}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="tn-panel rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                2D Vector Topology &amp; Accessible Component Matrix
              </h3>
              <p className="text-xs text-[var(--tn-text-muted)]">
                High-contrast accessible representation of the exact BOM spatial parts shown in the 3D studio.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-[var(--tn-border)] rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--tn-surface-elevated)] border-b border-[var(--tn-border)] text-[var(--tn-text-muted)] font-mono">
                <tr>
                  <th className="py-2.5 px-3">Part Number</th>
                  <th className="py-2.5 px-3">Component</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">State</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3">Supplier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tn-border)]">
                {parts.map((part) => (
                  <tr
                    key={part.id}
                    onClick={() => setSelectedPartId(part.id)}
                    className={`cursor-pointer ${
                      selectedPart?.id === part.id
                        ? 'bg-sky-500/10'
                        : 'hover:bg-[var(--tn-surface-elevated)]'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-[var(--tn-text-primary)]">{part.partNumber}</td>
                    <td className="py-2.5 px-3 text-[var(--tn-text-secondary)]">{part.label}</td>
                    <td className="py-2.5 px-3 uppercase font-mono text-[var(--tn-text-muted)]">{part.nodeType}</td>
                    <td className="py-2.5 px-3 font-mono" style={{ color: part.accentHex }}>
                      {part.lifecycleState}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--tn-text-primary)]">{part.quantity}</td>
                    <td className="py-2.5 px-3 text-[var(--tn-text-muted)]">{part.supplierName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Collapsible Material Science & BOM Provenance Inspector */}
      {materialDrawerOpen && selectedPart && (
        <div className="tn-panel rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                Material Science &amp; Component Provenance
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">
              Finish: {materialPreset} · {gltfLoaded ? 'Verified GLTF Asset' : isBomConnected ? 'Procedural 3D BOM Proxy' : 'Procedural Enclosure Proxy'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="tn-panel-elevated rounded-lg p-3">
              <p className="text-[11px] text-[var(--tn-text-muted)]">Selected Subassembly</p>
              <p className="font-semibold text-[var(--tn-text-primary)] mt-0.5">{selectedPart.label}</p>
              <p className="font-mono text-[11px] text-[var(--tn-text-secondary)] mt-0.5">{selectedPart.partNumber}</p>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3">
              <p className="text-[11px] text-[var(--tn-text-muted)]">Supplier &amp; Lifecycle</p>
              <p className="font-semibold text-[var(--tn-text-primary)] mt-0.5">{selectedPart.supplierName}</p>
              <p className="font-mono text-[11px] text-[var(--tn-text-secondary)] mt-0.5">
                {selectedPart.lifecycleState} · Qty {selectedPart.quantity}
              </p>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3">
              <p className="text-[11px] text-[var(--tn-text-muted)]">Product Origin</p>
              <p className="font-semibold text-[var(--tn-text-primary)] mt-0.5">
                {product?.manufacturer || product?.brand || 'Not recorded'}
              </p>
              <p className="font-mono text-[11px] text-[var(--tn-text-secondary)] mt-0.5">
                {product?.category || 'Hardware System'}
              </p>
            </div>
            <div className="tn-panel-elevated rounded-lg p-3">
              <p className="text-[11px] text-[var(--tn-text-muted)]">Recorded Composition</p>
              <p className="text-[var(--tn-text-secondary)] mt-0.5">
                Material composition not recorded in BOM
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
