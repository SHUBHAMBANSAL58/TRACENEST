import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Activity,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Box,
  Camera,
  Filter,
  Focus,
  GitBranch,
  List,
  Maximize2,
  Minimize2,
  Network,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import {
  computeGalaxyCameraBookmarkTarget,
  filterProductGalaxyGraph,
  GALAXY_CAMERA_BOOKMARKS,
  GALAXY_FOCUS_PRESETS,
  resolveTrayEntityFromGalaxyNode,
  traceGalaxyNeighborhoodPath,
  type GalaxyCameraBookmarkId,
  type GalaxyFocusPresetId,
} from '../lib/apexReality';
import { useInvestigationTray } from '../lib/investigationTray';
import {
  GALAXY_POSITION_SPRING,
  GALAXY_SCALE_SPRING,
  computeHaloPulseVisuals,
  computeNodePulseScale,
  hashPhaseOffset,
  stepSpring1D,
  stepSpringVec3,
  type Spring1DState,
  type SpringVec3State,
} from '../lib/graphPhysics';
import {
  buildKnowledgeGalaxyLayout,
  type GalaxyLayoutMode,
  type GalaxyPositionedNode,
} from '../lib/omegaVisuals';
import type { KnowledgeGraphEdge, KnowledgeGraphNode } from '../lib/lifecycle';
import type { Product } from '../types/tracenest';

const TYPE_FILTERS: Array<{ id: KnowledgeGraphNode['type'] | 'all'; label: string }> = [
  { id: 'all', label: 'All Entities' },
  { id: 'product', label: 'Products' },
  { id: 'passport', label: 'Passports' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'regulation', label: 'Regulations' },
  { id: 'component', label: 'Components' },
  { id: 'supplier', label: 'Suppliers' },
  { id: 'material', label: 'Materials' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'lifecycle', label: 'Lifecycle' },
  { id: 'brand', label: 'Brands' },
  { id: 'manufacturer', label: 'Manufacturers' },
  { id: 'notice', label: 'Notices' },
  { id: 'authority', label: 'Authorities' },
];

const LAYOUT_MODES: Array<{ id: GalaxyLayoutMode; label: string }> = [
  { id: 'orbital', label: 'Orbital' },
  { id: 'radial', label: 'Radial' },
  { id: 'hierarchical', label: 'Hierarchical' },
  { id: 'cluster', label: 'Cluster' },
  { id: 'force', label: 'Force' },
  { id: 'layered', label: 'Layered' },
];

function createEntityGeometry(type: KnowledgeGraphNode['type'], radius: number): THREE.BufferGeometry {
  switch (type) {
    case 'product':
      return new THREE.IcosahedronGeometry(radius * 1.08, 1);
    case 'notice':
      return new THREE.OctahedronGeometry(radius * 1.2, 0);
    case 'supplier':
    case 'brand':
    case 'manufacturer':
      return new THREE.CylinderGeometry(radius * 0.88, radius * 0.88, radius * 1.4, 6);
    case 'component':
    case 'material':
      return new THREE.BoxGeometry(radius * 1.42, radius * 1.12, radius * 1.42);
    case 'evidence':
    case 'passport':
      return new THREE.OctahedronGeometry(radius * 1.04, 1);
    default:
      return new THREE.DodecahedronGeometry(radius, 0);
  }
}

export function KnowledgeGalaxy3D({
  graph,
  products = [],
  selectedNodeId,
  onSelectNode,
  highlightedPathNodeIds = [],
  highlightedPathEdgeIds = [],
}: {
  graph: { nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] };
  products?: Product[];
  selectedNodeId: string | null;
  onSelectNode: (id: string) => void;
  highlightedPathNodeIds?: string[];
  highlightedPathEdgeIds?: string[];
}) {
  const { qualityBudget, reducedMotion } = useTheme();
  const { isPinned, pinItem, unpinItem } = useInvestigationTray();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [typeFilter, setTypeFilter] = useState<KnowledgeGraphNode['type'] | 'all'>('all');
  const [focusPreset, setFocusPreset] = useState<GalaxyFocusPresetId>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [riskOnly, setRiskOnly] = useState<boolean>(false);
  const [fallback2D, setFallback2D] = useState<boolean>(false);
  const [accessibleListMode, setAccessibleListMode] = useState<boolean>(false);
  const [layoutMode, setLayoutMode] = useState<GalaxyLayoutMode>('orbital');
  const [searchTerm, setSearchTerm] = useState('');
  const [hoveredNode, setHoveredNode] = useState<GalaxyPositionedNode | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [isolateCluster, setIsolateCluster] = useState(false);
  const [traceLocalPath, setTraceLocalPath] = useState(false);
  const [activeBookmark, setActiveBookmark] = useState<GalaxyCameraBookmarkId>('reset');
  const [pulseEnabled, setPulseEnabled] = useState(true);

  const categoryOptions = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort(),
    [products],
  );

  const supplierOptions = useMemo(() => {
    const vals = new Set<string>();
    for (const p of products) {
      if (p.brand) vals.add(p.brand);
      if (p.manufacturer) vals.add(p.manufacturer);
    }
    return Array.from(vals).sort();
  }, [products]);

  const filteredGraph = useMemo(() => {
    const base = filterProductGalaxyGraph(graph, {
      products,
      categoryFilter,
      supplierFilter,
      riskOnly,
    });
    if (focusPreset === 'all') return base;
    const presetSpec = GALAXY_FOCUS_PRESETS.find((p) => p.id === focusPreset);
    if (!presetSpec || presetSpec.nodeTypes.length === 0) return base;
    const allowedTypes = new Set(presetSpec.nodeTypes);
    const nodes = base.nodes.filter((n) => allowedTypes.has(n.type));
    const nodeIdSet = new Set(nodes.map((n) => n.id));
    const edges = base.edges.filter((e) => nodeIdSet.has(e.source) && nodeIdSet.has(e.target));
    return { nodes, edges };
  }, [graph, products, categoryFilter, supplierFilter, riskOnly, focusPreset]);

  const layout = useMemo(
    () => buildKnowledgeGalaxyLayout(filteredGraph, typeFilter, searchTerm, layoutMode),
    [filteredGraph, typeFilter, searchTerm, layoutMode],
  );

  const riskNodeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const n of layout.nodes) {
      if (n.type === 'notice') ids.add(n.id);
    }
    for (const e of layout.edges) {
      if (e.relation === 'CONFIRMED_MATCH' || e.relation === 'POTENTIAL_MATCH') {
        ids.add(e.source);
        ids.add(e.target);
      }
    }
    return ids;
  }, [layout.nodes, layout.edges]);

  const localTracedPath = useMemo(() => {
    if (!traceLocalPath || !selectedNodeId) return { nodeIds: [] as string[], edgeIds: [] as string[] };
    return traceGalaxyNeighborhoodPath(layout.edges, selectedNodeId, 2);
  }, [traceLocalPath, selectedNodeId, layout.edges]);

  const effectivePathNodes = useMemo(() => {
    const merged = new Set<string>(highlightedPathNodeIds);
    for (const id of localTracedPath.nodeIds) merged.add(id);
    return merged;
  }, [highlightedPathNodeIds, localTracedPath.nodeIds]);

  const effectivePathEdges = useMemo(() => {
    const merged = new Set<string>(highlightedPathEdgeIds);
    for (const id of localTracedPath.edgeIds) merged.add(id);
    return merged;
  }, [highlightedPathEdgeIds, localTracedPath.edgeIds]);

  const selectedNodeIdRef = useRef(selectedNodeId);
  selectedNodeIdRef.current = selectedNodeId;
  const hoveredNodeIdRef = useRef<string | null>(hoveredNode?.id ?? null);
  hoveredNodeIdRef.current = hoveredNode?.id ?? null;
  const isolateClusterRef = useRef(isolateCluster);
  isolateClusterRef.current = isolateCluster;
  const pathNodesRef = useRef<Set<string>>(effectivePathNodes);
  pathNodesRef.current = effectivePathNodes;
  const pathEdgesRef = useRef<Set<string>>(effectivePathEdges);
  pathEdgesRef.current = effectivePathEdges;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const pulseEnabledRef = useRef(pulseEnabled);
  pulseEnabledRef.current = pulseEnabled;
  const focusTriggerRef = useRef<(() => void) | null>(null);
  const bookmarkTriggerRef = useRef<((bookmarkId: GalaxyCameraBookmarkId) => void) | null>(null);
  const resetViewRef = useRef<(() => void) | null>(null);
  const snapshotTriggerRef = useRef<(() => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    focusTriggerRef.current?.();
  }, [selectedNodeId]);

  useEffect(() => {
    requestRenderRef.current?.();
  }, [isolateCluster, effectivePathNodes, effectivePathEdges, pulseEnabled, hoveredNode?.id]);

  useEffect(() => {
    if (fallback2D) return;
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglFailed(true);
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

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 400);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, qualityBudget.maxDpr),
    );
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b18);
    scene.fog = new THREE.FogExp2(0x060b18, 0.038);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    camera.position.set(0, layoutMode === 'hierarchical' ? 3.2 : 4.8, layoutMode === 'hierarchical' ? 10.6 : 9.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.8;
    controls.maxDistance = 18;
    controls.target.set(0, 0, 0);
    controls.update();

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x090f1e, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(6, 9, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x43d9ff, 0.9);
    rimLight.position.set(-7, 4, -6);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [];

    // Mode-specific Spatial Guide Geometry
    if (layoutMode === 'orbital') {
      [1.35, 2.85, 4.25, 5.15].forEach((radius, idx) => {
        const rGeo = new THREE.TorusGeometry(radius, 0.01, 8, 96);
        const rMat = new THREE.MeshBasicMaterial({
          color: idx % 2 === 0 ? 0x43d9ff : 0x9270ff,
          transparent: true,
          opacity: 0.18,
        });
        const ring = new THREE.Mesh(rGeo, rMat);
        ring.rotation.x = Math.PI / 2;
        scene.add(ring);
        disposables.push(rGeo, rMat);
      });
    } else if (layoutMode === 'hierarchical') {
      [-4.4, -1.8, 0.4, 2.5, 4.5].forEach((xCol) => {
        const planeGeo = new THREE.PlaneGeometry(0.03, 9.5);
        const planeMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
        });
        const marker = new THREE.Mesh(planeGeo, planeMat);
        marker.rotation.x = Math.PI / 2;
        marker.position.set(xCol, -1.2, 0);
        scene.add(marker);
        disposables.push(planeGeo, planeMat);
      });
    } else if (layoutMode === 'cluster') {
      const clusterCenters: Array<[number, number, number]> = [
        [0, -1.2, 0],
        [-3.4, -1.2, -1.8],
        [3.4, -1.2, -1.8],
        [-3.1, -1.2, 2.4],
        [3.1, -1.2, 2.4],
      ];
      clusterCenters.forEach(([cx, cy, cz], idx) => {
        const ringGeo = new THREE.TorusGeometry(1.35, 0.012, 8, 48);
        const ringMat = new THREE.MeshBasicMaterial({
          color: idx === 0 ? 0x43d9ff : 0x60a5fa,
          transparent: true,
          opacity: 0.2,
        });
        const island = new THREE.Mesh(ringGeo, ringMat);
        island.rotation.x = Math.PI / 2;
        island.position.set(cx, cy, cz);
        scene.add(island);
        disposables.push(ringGeo, ringMat);
      });
    } else if (layoutMode === 'force') {
      const axisPts = [
        [new THREE.Vector3(-5.2, 0, 0), new THREE.Vector3(5.2, 0, 0), 0x38bdf8],
        [new THREE.Vector3(0, -2.8, 0), new THREE.Vector3(0, 2.8, 0), 0x9270ff],
        [new THREE.Vector3(0, 0, -5.2), new THREE.Vector3(0, 0, 5.2), 0x32d6a0],
      ] as const;
      axisPts.forEach(([a, b, col]) => {
        const g = new THREE.BufferGeometry().setFromPoints([a, b]);
        const m = new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.2 });
        scene.add(new THREE.Line(g, m));
        disposables.push(g, m);
      });
      const boundGeo = new THREE.TorusGeometry(5.1, 0.01, 8, 96);
      const boundMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14 });
      const boundRing = new THREE.Mesh(boundGeo, boundMat);
      boundRing.rotation.x = Math.PI / 2;
      scene.add(boundRing);
      disposables.push(boundGeo, boundMat);
    } else if (layoutMode === 'layered') {
      [2.4, 1.2, 0.0, -1.2, -2.4].forEach((yPlane, idx) => {
        const ringGeo = new THREE.TorusGeometry(4.4, 0.014, 8, 84);
        const ringMat = new THREE.MeshBasicMaterial({
          color: idx === 0 ? 0x35dfff : idx === 3 ? 0xffbd57 : 0x9575ff,
          transparent: true,
          opacity: 0.22,
        });
        const strataRing = new THREE.Mesh(ringGeo, ringMat);
        strataRing.rotation.x = Math.PI / 2;
        strataRing.position.y = yPlane;
        scene.add(strataRing);
        disposables.push(ringGeo, ringMat);
      });
    } else {
      [1.5, 3.35, 4.95].forEach((radius) => {
        const sGeo = new THREE.SphereGeometry(radius, 20, 14);
        const sWire = new THREE.EdgesGeometry(sGeo);
        sGeo.dispose();
        const sMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.09,
        });
        scene.add(new THREE.LineSegments(sWire, sMat));
        disposables.push(sWire, sMat);
      });
    }

    // Instanced ambient starfield
    const starCount = qualityBudget.resolvedQuality === 'low_power' ? 24 : 56;
    const starGeo = new THREE.OctahedronGeometry(0.032, 0);
    const starMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.35,
    });
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < starCount; i += 1) {
      const angle = i * 2.39996;
      const dist = 6.2 + (i % 7) * 0.9;
      dummy.position.set(
        Math.cos(angle) * dist,
        ((i % 5) - 2) * 1.15,
        Math.sin(angle) * dist,
      );
      const s = 0.6 + (i % 4) * 0.25;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      stars.setMatrixAt(i, dummy.matrix);
    }
    stars.computeBoundingSphere();
    scene.add(stars);
    disposables.push(starGeo, starMat);

    // Build node meshes + lookup map with per-node spring physics state
    const nodePosMap = new Map<string, GalaxyPositionedNode>();
    const nodeMeshes = new Map<
      string,
      {
        mesh: THREE.Mesh;
        halo: THREE.Mesh;
        haloMat: THREE.MeshBasicMaterial;
        mat: THREE.MeshPhysicalMaterial;
        node: GalaxyPositionedNode;
        posSpring: SpringVec3State;
        scaleSpring: Spring1DState;
        haloScaleSpring: Spring1DState;
        phaseOffset: number;
        isRiskNode: boolean;
      }
    >();
    const pickables: THREE.Mesh[] = [];
    const instantSettle = isSoftwareGl || reducedMotionRef.current;

    for (let idx = 0; idx < layout.nodes.length; idx += 1) {
      const node = layout.nodes[idx];
      nodePosMap.set(node.id, node);
      const geo = createEntityGeometry(node.type, node.radius);
      const mat = new THREE.MeshPhysicalMaterial({
        color: node.colorHex,
        metalness: node.type === 'supplier' || node.type === 'brand' ? 0.55 : 0.36,
        roughness: 0.24,
        clearcoat: 0.72,
        emissive: node.colorHex,
        emissiveIntensity: node.type === 'notice' ? 0.32 : 0.22,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const spawnOffset = instantSettle ? 0 : ((idx % 5) - 2) * 0.16;
      const startX = node.x * (instantSettle ? 1 : 0.88);
      const startY = node.y + spawnOffset;
      const startZ = node.z * (instantSettle ? 1 : 0.88);
      mesh.position.set(startX, startY, startZ);
      if (node.type === 'evidence') {
        mesh.scale.set(0.84, 1.32, 0.84);
      }
      mesh.userData.galaxyNode = node;
      scene.add(mesh);
      pickables.push(mesh);

      const haloGeo = new THREE.TorusGeometry(node.radius * 1.48, 0.014, 8, 32);
      const haloMat = new THREE.MeshBasicMaterial({
        color: node.colorHex,
        transparent: true,
        opacity: 0.38,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI / 2.2;
      mesh.add(halo);

      const phaseOffset = hashPhaseOffset(node.id);
      const isRiskNode = riskNodeIds.has(node.id);

      nodeMeshes.set(node.id, {
        mesh,
        halo,
        haloMat,
        mat,
        node,
        posSpring: {
          x: startX,
          y: startY,
          z: startZ,
          vx: 0,
          vy: instantSettle ? 0 : 0.65,
          vz: 0,
        },
        scaleSpring: {
          value: instantSettle ? 1 : 0.76,
          velocity: instantSettle ? 0 : 0.4,
        },
        haloScaleSpring: {
          value: instantSettle ? 1 : 0.85,
          velocity: 0,
        },
        phaseOffset,
        isRiskNode,
      });
      disposables.push(geo, mat, haloGeo, haloMat);
    }

    const edgeLines: Array<{
      line: THREE.Line;
      mat: THREE.LineBasicMaterial;
      edge: KnowledgeGraphEdge;
      posAttr: THREE.BufferAttribute;
    }> = [];

    for (const edge of layout.edges) {
      const srcEntry = nodeMeshes.get(edge.source);
      const dstEntry = nodeMeshes.get(edge.target);
      if (!srcEntry || !dstEntry) continue;
      const positions = new Float32Array([
        srcEntry.posSpring.x,
        srcEntry.posSpring.y,
        srcEntry.posSpring.z,
        dstEntry.posSpring.x,
        dstEntry.posSpring.y,
        dstEntry.posSpring.z,
      ]);
      const eGeo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(positions, 3);
      eGeo.setAttribute('position', posAttr);
      const baseColor =
        edge.relation === 'CONFIRMED_MATCH'
          ? 0xef4444
          : edge.relation === 'POTENTIAL_MATCH'
            ? 0xf59e0b
            : 0x3b82f6;
      const eMat = new THREE.LineBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.34,
      });
      const line = new THREE.Line(eGeo, eMat);
      scene.add(line);
      edgeLines.push({ line, mat: eMat, edge, posAttr });
      disposables.push(eGeo, eMat);
    }

    // Instanced Signal Packets along edges (active on hardware WebGL when motion is enabled)
    const packetEdges = layout.edges
      .map((edge) => ({
        src: nodePosMap.get(edge.source),
        dst: nodePosMap.get(edge.target),
      }))
      .filter((pair): pair is { src: GalaxyPositionedNode; dst: GalaxyPositionedNode } => Boolean(pair.src && pair.dst))
      .slice(0, 18);

    let packetMesh: THREE.InstancedMesh | null = null;
    const packetDummy = new THREE.Object3D();
    if (!isSoftwareGl && !reducedMotionRef.current && qualityBudget.resolvedQuality !== 'low_power' && packetEdges.length > 0) {
      const pGeo = new THREE.SphereGeometry(0.055, 8, 8);
      const pMat = new THREE.MeshBasicMaterial({
        color: 0x35dfff,
        transparent: true,
        opacity: 0.85,
      });
      packetMesh = new THREE.InstancedMesh(pGeo, pMat, packetEdges.length);
      scene.add(packetMesh);
      disposables.push(pGeo, pMat);
    }

    let desiredTarget: THREE.Vector3 | null = null;
    let desiredCamPos: THREE.Vector3 | null = null;
    let frameBusy = false;
    let frameDirty = false;
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    const stepNodesAndEdges = (dtSec: number, nowMs: number): boolean => {
      const activeId = selectedNodeIdRef.current;
      const hoveredId = hoveredNodeIdRef.current;
      const isolate = isolateClusterRef.current && Boolean(activeId);
      const pathNodes = pathNodesRef.current;
      const pathEdges = pathEdgesRef.current;
      const hasPath = pathNodes.size > 0;
      const animatePulse = !isSoftwareGl && !reducedMotionRef.current && pulseEnabledRef.current;
      const disableSprings = isSoftwareGl || reducedMotionRef.current;
      const timeSec = nowMs * 0.001;

      const connectedSet = new Set<string>();
      if (activeId) {
        connectedSet.add(activeId);
        for (const item of edgeLines) {
          if (item.edge.source === activeId) connectedSet.add(item.edge.target);
          if (item.edge.target === activeId) connectedSet.add(item.edge.source);
        }
      }

      let springsMoving = false;
      for (const [id, entry] of nodeMeshes.entries()) {
        const isSel = id === activeId;
        const isHov = id === hoveredId;
        const inPath = pathNodes.has(id);
        const isNeighbor = activeId ? connectedSet.has(id) : true;
        entry.mesh.visible = !isolate || isNeighbor || inPath;

        // Subtle vertical spring lift on hover or selection
        const targetY = entry.node.y + (isSel ? 0.16 : isHov ? 0.11 : 0);
        const nextPos = stepSpringVec3(
          entry.posSpring,
          { x: entry.node.x, y: targetY, z: entry.node.z },
          dtSec,
          GALAXY_POSITION_SPRING,
          disableSprings,
        );
        entry.posSpring = nextPos;
        entry.mesh.position.set(nextPos.x, nextPos.y, nextPos.z);
        if (!nextPos.settled) springsMoving = true;

        const baseScale = isSel ? 1.32 : isHov ? 1.24 : inPath ? 1.22 : isNeighbor ? 1.0 : 0.84;
        const nextScale = stepSpring1D(
          entry.scaleSpring,
          baseScale,
          dtSec,
          GALAXY_SCALE_SPRING,
          disableSprings,
        );
        entry.scaleSpring = nextScale;
        if (!nextScale.settled) springsMoving = true;

        const pulsedScale = computeNodePulseScale({
          baseScale: nextScale.value,
          isSelected: isSel,
          isHovered: isHov,
          isPathNode: inPath,
          isRiskNode: entry.isRiskNode,
          timeSec,
          phaseOffset: entry.phaseOffset,
          reducedMotion: !animatePulse,
        });

        if (entry.node.type === 'evidence') {
          entry.mesh.scale.set(pulsedScale * 0.84, pulsedScale * 1.32, pulsedScale * 0.84);
        } else {
          entry.mesh.scale.setScalar(pulsedScale);
        }

        const haloVisuals = computeHaloPulseVisuals({
          isSelected: isSel,
          isHovered: isHov,
          isPathNode: inPath,
          isRiskNode: entry.isRiskNode,
          isNeighbor,
          timeSec,
          phaseOffset: entry.phaseOffset,
          reducedMotion: !animatePulse,
        });
        const nextHaloScale = stepSpring1D(
          entry.haloScaleSpring,
          haloVisuals.haloScale,
          dtSec,
          GALAXY_SCALE_SPRING,
          disableSprings,
        );
        entry.haloScaleSpring = nextHaloScale;
        if (!nextHaloScale.settled) springsMoving = true;

        entry.halo.scale.setScalar(nextHaloScale.value);
        entry.haloMat.opacity = haloVisuals.haloOpacity;
        entry.mat.emissiveIntensity = haloVisuals.emissiveIntensity;
      }

      for (const item of edgeLines) {
        const srcEntry = nodeMeshes.get(item.edge.source);
        const dstEntry = nodeMeshes.get(item.edge.target);
        if (srcEntry && dstEntry) {
          const arr = item.posAttr.array as Float32Array;
          arr[0] = srcEntry.posSpring.x;
          arr[1] = srcEntry.posSpring.y;
          arr[2] = srcEntry.posSpring.z;
          arr[3] = dstEntry.posSpring.x;
          arr[4] = dstEntry.posSpring.y;
          arr[5] = dstEntry.posSpring.z;
          item.posAttr.needsUpdate = true;
        }

        const inPathEdge = pathEdges.has(item.edge.id);
        const isLinked =
          activeId && (item.edge.source === activeId || item.edge.target === activeId);
        item.line.visible = !isolate || Boolean(isLinked) || inPathEdge;
        if (inPathEdge) {
          item.mat.color.setHex(0x35dfff);
          item.mat.opacity = 1.0;
        } else {
          const baseColor =
            item.edge.relation === 'CONFIRMED_MATCH'
              ? 0xef4444
              : item.edge.relation === 'POTENTIAL_MATCH'
                ? 0xf59e0b
                : 0x3b82f6;
          item.mat.color.setHex(baseColor);
          item.mat.opacity = isLinked ? 0.92 : hasPath ? 0.14 : activeId ? 0.12 : 0.36;
        }
      }

      return springsMoving || animatePulse;
    };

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

        const animatingNodes = stepNodesAndEdges(dt, now);

        let animatingPackets = false;
        if (packetMesh && !reducedMotionRef.current && !isSoftwareGl) {
          const tSec = now * 0.00045;
          for (let i = 0; i < packetEdges.length; i += 1) {
            const pair = packetEdges[i];
            const phase = (tSec + i * 0.17) % 1;
            packetDummy.position.set(
              pair.src.x + (pair.dst.x - pair.src.x) * phase,
              pair.src.y + (pair.dst.y - pair.src.y) * phase,
              pair.src.z + (pair.dst.z - pair.src.z) * phase,
            );
            packetDummy.updateMatrix();
            packetMesh.setMatrixAt(i, packetDummy.matrix);
          }
          packetMesh.instanceMatrix.needsUpdate = true;
          animatingPackets = !document.hidden;
        }

        let animatingCamera = false;
        if (desiredTarget && desiredCamPos) {
          if (isSoftwareGl) {
            controls.target.copy(desiredTarget);
            camera.position.copy(desiredCamPos);
            desiredTarget = null;
            desiredCamPos = null;
          } else {
            const lambda = 7;
            controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, lambda, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, lambda, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, lambda, dt);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, lambda, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, lambda, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, lambda, dt);
            if (controls.target.distanceTo(desiredTarget) < 0.03 && camera.position.distanceTo(desiredCamPos) < 0.04) {
              desiredTarget = null;
              desiredCamPos = null;
            } else {
              animatingCamera = true;
            }
          }
        }

        if (!isSoftwareGl) controls.update();
        renderer.render(scene, camera);

        const done = () => {
          frameBusy = false;
          const keepSpinning =
            !isSoftwareGl &&
            !document.hidden &&
            (animatingNodes || animatingCamera || animatingPackets);
          if (frameDirty || keepSpinning) requestRender();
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
                done();
              }
            };
            setTimeout(poll, 5);
          } else {
            setTimeout(done, 40);
          }
        } else {
          done();
        }
      });
    };

    requestRenderRef.current = requestRender;

    focusTriggerRef.current = () => {
      const targetNode = selectedNodeIdRef.current
        ? nodePosMap.get(selectedNodeIdRef.current)
        : null;
      if (targetNode) {
        desiredTarget = new THREE.Vector3(targetNode.x, targetNode.y, targetNode.z);
        desiredCamPos = new THREE.Vector3(
          targetNode.x + 2.8,
          targetNode.y + 1.8,
          targetNode.z + 3.4,
        );
      }
      requestRender();
    };

    bookmarkTriggerRef.current = (bookmarkId: GalaxyCameraBookmarkId) => {
      const { target, position } = computeGalaxyCameraBookmarkTarget(
        layout.nodes,
        bookmarkId,
        layoutMode,
      );
      desiredTarget = new THREE.Vector3(target[0], target[1], target[2]);
      desiredCamPos = new THREE.Vector3(position[0], position[1], position[2]);
      requestRender();
    };

    resetViewRef.current = () => {
      desiredTarget = new THREE.Vector3(0, 0, 0);
      desiredCamPos = new THREE.Vector3(
        0,
        layoutMode === 'hierarchical' ? 3.2 : 4.8,
        layoutMode === 'hierarchical' ? 10.6 : 9.2,
      );
      requestRender();
    };

    snapshotTriggerRef.current = () => {
      if (disposed) return;
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `tracenest-galaxy-${layoutMode}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };

    const onControlStart = () => {
      desiredTarget = null;
      desiredCamPos = null;
    };
    const onControlChange = () => requestRender();
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastHoverMs = 0;

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverMs < 55) return;
      lastHoverMs = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const gNode = hits[0].object.userData.galaxyNode as GalaxyPositionedNode | undefined;
        setHoveredNode(gNode || null);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredNode(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const gNode = hits[0].object.userData.galaxyNode as GalaxyPositionedNode | undefined;
        if (gNode) {
          onSelectNode(gNode.id);
          requestRender();
        }
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 400);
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
      focusTriggerRef.current = null;
      bookmarkTriggerRef.current = null;
      resetViewRef.current = null;
      snapshotTriggerRef.current = null;
      requestRenderRef.current = null;
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      envTex.dispose();
      pmrem.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [fallback2D, layout, layoutMode, onSelectNode, qualityBudget.maxDpr, qualityBudget.resolvedQuality, riskNodeIds]);

  const show2D = webglFailed || fallback2D;
  const nodePosById = useMemo(
    () => new Map(layout.nodes.map((n) => [n.id, n])),
    [layout.nodes],
  );

  return (
    <div className="space-y-3">
      {/* One-Click Exploration Focus Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--tn-border)]">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Galaxy focus presets">
          <span className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)] mr-1">
            Focus:
          </span>
          {GALAXY_FOCUS_PRESETS.map((preset) => {
            const active = focusPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => {
                  setFocusPreset(preset.id);
                  setTypeFilter('all');
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'tn-panel-elevated text-[var(--tn-text-secondary)] border-[var(--tn-border)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1" role="group" aria-label="Camera bookmarks">
            <span className="text-[11px] font-mono uppercase text-[var(--tn-text-muted)] mr-0.5">
              Camera:
            </span>
            {GALAXY_CAMERA_BOOKMARKS.map((bm) => (
              <button
                key={bm.id}
                type="button"
                onClick={() => {
                  setActiveBookmark(bm.id);
                  bookmarkTriggerRef.current?.(bm.id);
                }}
                className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap shrink-0 border ${
                  activeBookmark === bm.id
                    ? 'bg-cyan-500/18 text-cyan-700 dark:text-cyan-300 border-cyan-500/45'
                    : 'tn-panel-elevated text-[var(--tn-text-muted)] border-[var(--tn-border)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                {bm.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-mono text-[var(--tn-text-muted)] tabular-nums">
            Showing {layout.nodes.length} nodes · {layout.edges.length} edges
          </span>
        </div>
      </div>

      {/* Galaxy Filter, Layout Mode & Search Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter 3D galaxy nodes">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                typeFilter === f.id
                  ? 'bg-sky-600 dark:bg-cyan-500 text-white dark:text-slate-950'
                  : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {categoryOptions.length > 0 && (
            <select
              aria-label="Filter galaxy by product category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="tn-input px-2.5 py-1.5 text-xs rounded-lg"
            >
              <option value="all">All Categories</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}

          {supplierOptions.length > 0 && (
            <select
              aria-label="Filter galaxy by brand or supplier"
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="tn-input px-2.5 py-1.5 text-xs rounded-lg max-w-[160px]"
            >
              <option value="all">All Suppliers</option>
              {supplierOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setRiskOnly((v) => !v)}
            aria-pressed={riskOnly}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              riskOnly
                ? 'bg-red-600 text-white'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            Risk Only
          </button>

          <button
            type="button"
            onClick={() => setFallback2D((v) => !v)}
            aria-pressed={show2D}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0"
          >
            {show2D ? (
              <>
                <Box className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                3D View
              </>
            ) : (
              <>
                <Network className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
                2D Fallback
              </>
            )}
          </button>

          <div className="inline-flex items-center p-0.5 rounded-lg tn-panel-elevated">
            {LAYOUT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setLayoutMode(m.id)}
                className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap ${
                  layoutMode === m.id
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--tn-text-muted)] hover:text-[var(--tn-text-primary)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="relative flex items-center gap-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--tn-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && layout.nodes.length > 0) {
                    e.preventDefault();
                    onSelectNode(layout.nodes[0].id);
                    focusTriggerRef.current?.();
                  }
                }}
                placeholder="Search & focus..."
                aria-label="Search 3D knowledge galaxy nodes"
                className="tn-input pl-8 pr-3 py-1.5 text-xs rounded-lg w-36 sm:w-44"
              />
            </div>
            {searchTerm.trim() && layout.nodes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSelectNode(layout.nodes[0].id);
                  focusTriggerRef.current?.();
                }}
                title={`Zoom camera to ${layout.nodes[0].label}`}
                className="px-2 py-1.5 text-[11px] font-medium bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/35 rounded-lg whitespace-nowrap shrink-0"
              >
                Focus Match
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setTraceLocalPath((v) => !v)}
            disabled={!selectedNodeId}
            aria-pressed={traceLocalPath}
            title={selectedNodeId ? 'Trace 2-hop relationship paths from selected node' : 'Select a node first to trace paths'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 ${
              traceLocalPath && selectedNodeId
                ? 'bg-blue-600 text-white'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
            Trace Path
          </button>
          <button
            type="button"
            onClick={() => setIsolateCluster((v) => !v)}
            disabled={!selectedNodeId}
            aria-pressed={isolateCluster}
            title={selectedNodeId ? 'Show only the selected node and its direct connections' : 'Select a node first to isolate its cluster'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 ${
              isolateCluster && selectedNodeId
                ? 'bg-cyan-500 text-slate-950'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            Isolate
          </button>
          <button
            type="button"
            onClick={() => {
              setFallback2D(true);
              setAccessibleListMode((v) => !v);
            }}
            aria-pressed={show2D && accessibleListMode}
            title="Switch to accessible structured node & link list"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              show2D && accessibleListMode
                ? 'bg-sky-600 text-white'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            <List className="w-3.5 h-3.5" aria-hidden="true" />
            List View
          </button>
          <button
            type="button"
            onClick={() => setPulseEnabled((v) => !v)}
            aria-pressed={pulseEnabled && !reducedMotion}
            disabled={reducedMotion}
            title={reducedMotion ? 'Paused by Reduced Motion setting' : 'Toggle node pulse & spring energy'}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors disabled:opacity-45 ${
              pulseEnabled && !reducedMotion
                ? 'bg-sky-500/20 text-sky-700 dark:text-cyan-300 border border-sky-500/30'
                : 'tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            Pulse
          </button>
          <button
            type="button"
            onClick={() => focusTriggerRef.current?.()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0"
          >
            <Focus className="w-3.5 h-3.5" aria-hidden="true" />
            Focus
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveBookmark('reset');
              resetViewRef.current?.();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => snapshotTriggerRef.current?.()}
            aria-label="Save PNG snapshot of 3D Galaxy"
            title="Export PNG Snapshot"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Exit expanded 3D height' : 'Expand 3D Galaxy viewport'}
            title={expanded ? 'Compact view' : 'Expand viewport'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg whitespace-nowrap shrink-0"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* 3D Galaxy Viewport (with clean interactive 2D SVG Fallback) */}
      <div
        data-testid="product-galaxy-viewport"
        data-spring-physics={reducedMotion ? 'reduced-motion' : 'active'}
        data-node-pulse={pulseEnabled && !reducedMotion ? 'active' : 'paused'}
        className={`relative rounded-xl overflow-hidden border border-[var(--tn-border)] bg-[#060b18] transition-[height] duration-200 ${
          expanded ? 'h-[600px]' : 'h-[430px]'
        }`}
      >
        {show2D ? (
          accessibleListMode ? (
            <div className="w-full h-full overflow-y-auto bg-[#060b18] p-4 pt-20 pb-16 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {layout.nodes.map((node) => {
                  const isSel = node.id === selectedNodeId;
                  const degree = layout.edges.filter(
                    (e) => e.source === node.id || e.target === node.id,
                  ).length;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => onSelectNode(node.id)}
                      className={`text-left p-3 rounded-lg border transition-colors ${
                        isSel
                          ? 'bg-cyan-500/15 border-cyan-400/60 text-white'
                          : 'bg-slate-900/85 border-slate-700/80 text-slate-200 hover:border-cyan-400/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                        <span style={{ color: node.accentCss }}>{node.type}</span>
                        <span className="text-slate-400 tabular-nums">{degree} link(s)</span>
                      </div>
                      <p className="text-xs font-semibold truncate mt-1">{node.label}</p>
                      {node.sublabel && (
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{node.sublabel}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <svg
              viewBox="-6.4 -5.4 12.8 10.8"
              className="w-full h-full bg-[#060b18]"
              role="img"
              aria-label="2D Interactive Product Galaxy fallback view"
            >
              {layout.edges.map((edge) => {
                const s = nodePosById.get(edge.source);
                const t = nodePosById.get(edge.target);
                if (!s || !t) return null;
                const inPath = effectivePathEdges.has(edge.id);
                const stroke = inPath
                  ? '#35dfff'
                  : edge.relation === 'CONFIRMED_MATCH'
                    ? '#ef4444'
                    : edge.relation === 'POTENTIAL_MATCH'
                      ? '#f59e0b'
                      : '#3b82f6';
                return (
                  <line
                    key={edge.id}
                    x1={s.x}
                    y1={s.z}
                    x2={t.x}
                    y2={t.z}
                    stroke={stroke}
                    strokeWidth={inPath ? 0.085 : edge.relation === 'CONFIRMED_MATCH' ? 0.065 : 0.035}
                    strokeOpacity={inPath ? 0.95 : 0.58}
                  />
                );
              })}
              {layout.nodes.map((node) => {
                const selected = node.id === selectedNodeId;
                const isRisk = riskNodeIds.has(node.id);
                const r = selected ? node.radius * 1.45 : node.radius * 1.05;
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.z})`}
                    onClick={() => onSelectNode(node.id)}
                    className="cursor-pointer transition-transform duration-300"
                  >
                    {(selected || isRisk || effectivePathNodes.has(node.id)) && pulseEnabled && !reducedMotion && (
                      <circle
                        r={r * 1.65}
                        fill="none"
                        stroke={node.accentCss}
                        strokeWidth={0.03}
                        strokeOpacity={0.55}
                      >
                        <animate
                          attributeName="r"
                          values={`${r * 1.25};${r * 1.95};${r * 1.25}`}
                          dur={isRisk ? '2.1s' : '2.8s'}
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="stroke-opacity"
                          values="0.65;0.16;0.65"
                          dur={isRisk ? '2.1s' : '2.8s'}
                          repeatCount="indefinite"
                        />
                      </circle>
                    )}
                    <circle
                      r={r}
                      fill={node.accentCss}
                      stroke={selected ? '#ffffff' : '#0f172a'}
                      strokeWidth={0.04}
                    />
                    {(selected || isRisk || node.type === 'product' || node.type === 'notice' || layout.nodes.length <= 24) && (
                      <text
                        y={node.radius + 0.28}
                        textAnchor="middle"
                        className="fill-slate-200 text-[0.2px] font-mono pointer-events-none"
                      >
                        {node.label.slice(0, 16)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          )
        ) : (
          <div
            ref={mountRef}
            className="w-full h-full cursor-grab active:cursor-grabbing"
            aria-label="Interactive 3D Product Knowledge Galaxy"
          />
        )}

        {/* Hover / Selection HUD (Zero backdrop-filter over WebGL) */}
        {(() => {
          const hudNode =
            hoveredNode ||
            layout.nodes.find((n) => n.id === selectedNodeId) ||
            null;
          const recordHref =
            hudNode?.type === 'product'
              ? `/vault/${hudNode.id.replace('prod:', '')}`
              : hudNode?.type === 'notice'
                ? `/radar/${hudNode.id.replace('notice:', '')}`
                : hudNode?.type === 'regulation'
                  ? '/regulatory'
                  : hudNode?.type === 'passport'
                    ? hudNode.id.startsWith('pass:qr:')
                      ? `/vault/${hudNode.id.replace('pass:qr:', '')}`
                      : '/cyber'
                    : hudNode?.type === 'evidence'
                      ? '/supply-chain?tab=evidence'
                      : null;
          const trayEntity = hudNode ? resolveTrayEntityFromGalaxyNode(hudNode) : null;
          const pinned = trayEntity ? isPinned(trayEntity.id) : false;
          return (
            <div className="absolute top-3 left-3 bg-[#091021]/92 border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-slate-100 pointer-events-auto max-w-xs space-y-1.5">
              {hudNode ? (
                <>
                  <div>
                    <p className="font-mono text-[10px] uppercase text-cyan-300">
                      {hudNode.type}
                    </p>
                    <p className="font-semibold text-white truncate">{hudNode.label}</p>
                    {hudNode.sublabel && (
                      <p className="text-[11px] text-slate-300 truncate">{hudNode.sublabel}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {recordHref && (
                      <Link
                        to={recordHref}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-cyan-200 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 rounded transition-colors whitespace-nowrap"
                      >
                        Inspect
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    )}
                    {trayEntity && (
                      <button
                        type="button"
                        onClick={() => (pinned ? unpinItem(trayEntity.id) : pinItem(trayEntity))}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                          pinned
                            ? 'border-cyan-400/60 bg-cyan-500/25 text-cyan-100'
                            : 'border-slate-600 bg-slate-800/80 text-slate-200 hover:border-cyan-400/50'
                        }`}
                      >
                        {pinned ? (
                          <BookmarkCheck className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Bookmark className="w-3 h-3" aria-hidden="true" />
                        )}
                        {pinned ? 'Pinned' : 'Pin'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="font-mono text-[11px] text-slate-300">
                  {layout.nodes.length} spatial nodes · {layout.edges.length} links · {layoutMode} mode
                </p>
              )}
            </div>
          );
        })()}

        {/* Bottom Legend */}
        <div className="absolute bottom-3 left-3 right-3 bg-[#091021]/92 border border-slate-700/80 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] font-mono text-slate-300">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#43D9FF]" />
              Product
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
              Passport
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
              Evidence
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#818CF8]" />
              Regulation
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" />
              Component
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E879F9]" />
              Supplier
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2DD4BF]" />
              Material
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FB923C]" />
              Maintenance
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#60A5FA]" />
              Lifecycle
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
              Notice
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#32D6A0]" />
              Authority
            </span>
          </div>
          <span className="text-slate-400">Scroll to zoom · Right-drag to pan</span>
        </div>
      </div>
    </div>
  );
}
