// src/utils/restaurantScene3D.js
// Pure Three.js scene builder & controller for HomeBowl 3D architecture

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export function isWebGLAvailable() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

const CAMERA_PRESETS = {
  exterior: {
    position: new THREE.Vector3(24, 17, 28),
    target: new THREE.Vector3(0, 2.5, 0),
  },
  'Tầng 1': {
    position: new THREE.Vector3(0, 14, 17),
    target: new THREE.Vector3(0, 0.8, 0),
  },
  'Tầng 2': {
    position: new THREE.Vector3(0, 14, 17),
    target: new THREE.Vector3(0, 0.8, 0),
  },
};

const TABLE_STATUS_COLORS = {
  AVAILABLE: 0x22c55e,
  OCCUPIED: 0xef4444,
  RESERVED: 0xf59e0b,
  OUT_OF_SERVICE: 0x9ca3af,
};

const ITEM_COLORS = {
  CỔNG: 0xb45309,
  CỬA_SỔ: 0x38bdf8,
  QUẦY_ORDER: 0xf97316,
  BẾP: 0x475569,
  LỐI_ĐI: 0xe5e7eb,
  BÀN_ĂN: 0x22c55e,
};

function disposeObjectTree(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) {
        if (mat.map) mat.map.dispose();
        mat.dispose();
      }
    }
  });
}

function clearGroup(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    disposeObjectTree(child);
  }
}

function createGateMesh(item) {
  const group = new THREE.Group();
  const w = Math.max(item.width || 3.4, 1.5);
  const h = Math.max(item.height || 3.2, 2);
  const d = Math.max(item.depth || 0.6, 0.3);

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.6 });
  const archMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.4,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
  });

  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, d), pillarMat);
  leftPillar.position.set(-w / 2 + 0.22, h / 2, 0);
  leftPillar.castShadow = true;

  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, d), pillarMat);
  rightPillar.position.set(w / 2 - 0.22, h / 2, 0);
  rightPillar.castShadow = true;

  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.55, d + 0.2), archMat);
  topBeam.position.set(0, h + 0.25, 0);
  topBeam.castShadow = true;

  // Invisible hit box across the doorway so clicking anywhere on the gate works
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d + 0.4),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.14, color: 0xf59e0b })
  );
  hitMesh.position.set(0, h / 2, 0);

  group.add(leftPillar, rightPillar, topBeam, hitMesh);
  return group;
}

function createTableMesh(item, tableData, isSelected) {
  const group = new THREE.Group();
  const w = Math.max(item.width || 1.6, 0.8);
  const d = Math.max(item.depth || 1.6, 0.8);
  const h = Math.max(item.height || 0.85, 0.6);

  const status = tableData?.status || item.table_status || 'AVAILABLE';
  const topColor = TABLE_STATUS_COLORS[status] || ITEM_COLORS.BÀN_ĂN;

  const topMat = new THREE.MeshStandardMaterial({
    color: topColor,
    roughness: 0.45,
    emissive: isSelected ? 0xffffff : 0x000000,
    emissiveIntensity: isSelected ? 0.22 : 0,
  });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.7 });

  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), topMat);
  tableTop.position.y = h;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.24, h - 0.07, 12),
    legMat
  );
  pedestal.position.y = (h - 0.07) / 2;
  pedestal.castShadow = true;

  group.add(tableTop, pedestal);
  return group;
}

function createGenericItemMesh(item, isSelected) {
  const w = Math.max(item.width || 2, 0.2);
  const h = Math.max(item.height || 1.2, 0.08);
  const d = Math.max(item.depth || 1.2, 0.2);

  const isWindow = item.item_type === 'CỬA_SỔ';
  const isWalkway = item.item_type === 'LỐI_ĐI';

  const mat = new THREE.MeshStandardMaterial({
    color: ITEM_COLORS[item.item_type] || 0x94a3b8,
    roughness: isWindow ? 0.15 : 0.65,
    metalness: isWindow ? 0.2 : 0.05,
    transparent: isWindow,
    opacity: isWindow ? 0.68 : 1,
    emissive: isSelected ? 0xf97316 : 0x000000,
    emissiveIntensity: isSelected ? 0.25 : 0,
  });

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, isWalkway ? 0.08 : h, d), mat);
  mesh.position.y = isWalkway ? 0.04 : h / 2;
  mesh.castShadow = !isWalkway;
  mesh.receiveShadow = true;
  return mesh;
}

function attachInteractionData(object3d, userData) {
  object3d.userData = userData;
  object3d.traverse((child) => {
    child.userData = userData;
  });
}

export function createRestaurantScene({
  container,
  onGateClick,
  onTableClick,
  onItemSelect,
  prefersReducedMotion = false,
}) {
  const width = container.clientWidth || 800;
  const height = container.clientHeight || 520;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf1f5f9);
  scene.fog = new THREE.Fog(0xf1f5f9, 45, 95);

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
  camera.position.copy(CAMERA_PRESETS.exterior.position);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 5;
  controls.maxDistance = 65;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN,
  };
  controls.target.copy(CAMERA_PRESETS.exterior.target);
  controls.update();

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.9);
  hemiLight.position.set(0, 25, 0);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
  dirLight.position.set(18, 28, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 80;
  dirLight.shadow.camera.left = -26;
  dirLight.shadow.camera.right = 26;
  dirLight.shadow.camera.top = 26;
  dirLight.shadow.camera.bottom = -26;
  scene.add(dirLight);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const state = {
    mode: 'exterior',
    floor: 'Tầng 1',
    items: [],
    tables: [],
    selectedItemId: null,
  };

  let tweenState = null;
  let animFrameId = 0;

  function startCameraTween(targetPos, targetLookAt) {
    if (prefersReducedMotion) {
      camera.position.copy(targetPos);
      controls.target.copy(targetLookAt);
      controls.update();
      tweenState = null;
      return;
    }
    tweenState = {
      startPos: camera.position.clone(),
      endPos: targetPos.clone(),
      startTarget: controls.target.clone(),
      endTarget: targetLookAt.clone(),
      startTime: performance.now(),
      duration: 680,
    };
  }

  function buildExteriorShell() {
    // Ground & garden lawn
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({ color: 0xd9f99d, roughness: 0.95 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.receiveShadow = true;
    worldGroup.add(lawn);

    // Stone entrance path
    const pathMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 })
    );
    pathMesh.position.set(0, 0.03, 14);
    pathMesh.receiveShadow = true;
    worldGroup.add(pathMesh);

    // Main 2-story restaurant building block
    const building = new THREE.Mesh(
      new THREE.BoxGeometry(18, 7.2, 13),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 })
    );
    building.position.set(0, 3.6, -1.5);
    building.castShadow = true;
    building.receiveShadow = true;
    worldGroup.add(building);

    // Roof accent
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(19, 0.6, 14),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.6 })
    );
    roof.position.set(0, 7.5, -1.5);
    roof.castShadow = true;
    worldGroup.add(roof);

    // Decorative garden trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
    const treePositions = [
      [-13, 8],
      [13, 8],
      [-14, -7],
      [14, -7],
    ];
    for (const [tx, tz] of treePositions) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 8), trunkMat);
      trunk.position.set(tx, 1.1, tz);
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), leafMat);
      crown.position.set(tx, 3.1, tz);
      crown.castShadow = true;
      worldGroup.add(trunk, crown);
    }
  }

  function buildInteriorShell() {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
    const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 15), floorMat);
    floorSlab.position.set(0, -0.1, 0);
    floorSlab.receiveShadow = true;
    worldGroup.add(floorSlab);

    const grid = new THREE.GridHelper(20, 20, 0xcbd5e1, 0xe2e8f0);
    grid.position.y = 0.01;
    worldGroup.add(grid);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(20, 3.4, 0.35), wallMat);
    backWall.position.set(0, 1.7, -7.5);
    backWall.receiveShadow = true;

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 15), wallMat);
    leftWall.position.set(-10, 1.7, 0);
    leftWall.receiveShadow = true;

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 15), wallMat);
    rightWall.position.set(10, 1.7, 0);
    rightWall.receiveShadow = true;

    worldGroup.add(backWall, leftWall, rightWall);
  }

  function renderLayoutItems() {
    clearGroup(worldGroup);

    const tablesById = new Map(state.tables.map((t) => [t.id, t]));
    const activeFloor = state.mode === 'exterior' ? 'Ngoại thất' : state.floor;

    if (state.mode === 'exterior') {
      buildExteriorShell();
    } else {
      buildInteriorShell();
    }

    const visibleItems = state.items.filter((item) => item.floor === activeFloor);
    const renderedTableIds = new Set();

    // Ensure exterior always has a clickable gate even before DB items are populated
    const hasGateInExterior = visibleItems.some((item) => item.item_type === 'CỔNG');
    if (state.mode === 'exterior' && !hasGateInExterior) {
      const defaultGate = {
        id: 'default-gate',
        item_type: 'CỔNG',
        floor: 'Ngoại thất',
        pos_x: 0,
        pos_y: 0,
        pos_z: 8,
        rot_y: 0,
        width: 3.4,
        depth: 0.6,
        height: 3.2,
        label: 'Cổng chính',
      };
      const gateObj = createGateMesh(defaultGate);
      gateObj.position.set(defaultGate.pos_x, defaultGate.pos_y, defaultGate.pos_z);
      attachInteractionData(gateObj, { kind: 'gate', layoutItem: defaultGate });
      worldGroup.add(gateObj);
    }

    for (const item of visibleItems) {
      const isSelected = state.selectedItemId && state.selectedItemId === item.id;
      let obj;
      if (item.item_type === 'CỔNG') {
        obj = createGateMesh(item);
        attachInteractionData(obj, { kind: 'gate', layoutItem: item });
      } else if (item.item_type === 'BÀN_ĂN') {
        const linkedTable = item.table_id ? tablesById.get(item.table_id) : null;
        if (item.table_id) renderedTableIds.add(item.table_id);
        obj = createTableMesh(item, linkedTable, isSelected);
        attachInteractionData(obj, {
          kind: 'table',
          layoutItem: item,
          table: linkedTable || (item.table_code
            ? {
                id: item.table_id,
                code: item.table_code,
                area: item.table_area || item.floor,
                capacity: item.table_capacity,
                status: item.table_status,
              }
            : null),
        });
      } else {
        obj = createGenericItemMesh(item, isSelected);
        attachInteractionData(obj, { kind: 'item', layoutItem: item });
      }

      obj.position.set(Number(item.pos_x) || 0, Number(item.pos_y) || 0, Number(item.pos_z) || 0);
      obj.rotation.y = THREE.MathUtils.degToRad(Number(item.rot_y) || 0);
      worldGroup.add(obj);
    }

    // Auto-place dining_tables from API for the active area if not yet placed in layout_items
    const targetArea = state.mode === 'exterior' ? 'Sân vườn' : state.floor;
    const unplacedTables = state.tables.filter(
      (t) => t.area === targetArea && !renderedTableIds.has(t.id)
    );

    unplacedTables.forEach((table, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const posX = state.mode === 'exterior' ? -8 + col * 5.2 : -5.5 + col * 3.6;
      const posZ = state.mode === 'exterior' ? 11 + row * 3.5 : -2.5 + row * 3.5;

      const syntheticItem = {
        id: `table-${table.id}`,
        item_type: 'BÀN_ĂN',
        floor: activeFloor,
        pos_x: posX,
        pos_y: 0,
        pos_z: posZ,
        rot_y: 0,
        width: 1.6,
        depth: 1.6,
        height: 0.85,
        label: table.code,
        table_id: table.id,
      };
      const tableObj = createTableMesh(syntheticItem, table, false);
      tableObj.position.set(posX, 0, posZ);
      attachInteractionData(tableObj, { kind: 'table', layoutItem: syntheticItem, table });
      worldGroup.add(tableObj);
    });
  }

  // Raycasting for click & hover cursor
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = null;

  function updatePointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function handlePointerDown(event) {
    pointerDownPos = { x: event.clientX, y: event.clientY };
  }

  function handlePointerMove(event) {
    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(worldGroup.children, true);
    const interactive = hits.find((h) => h.object?.userData?.kind);
    renderer.domElement.style.cursor = interactive ? 'pointer' : 'grab';
  }

  function handlePointerUp(event) {
    if (!pointerDownPos) return;
    const dx = event.clientX - pointerDownPos.x;
    const dy = event.clientY - pointerDownPos.y;
    pointerDownPos = null;
    if (Math.hypot(dx, dy) > 6) return; // Ignore drag/orbit gestures

    updatePointer(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(worldGroup.children, true);
    const hit = hits.find((h) => h.object?.userData?.kind);
    if (!hit) return;

    const { kind, layoutItem, table } = hit.object.userData;
    if (kind === 'gate' && state.mode === 'exterior') {
      onGateClick?.(layoutItem);
    } else if (kind === 'table') {
      onTableClick?.(table, layoutItem);
    }
    if (layoutItem) {
      onItemSelect?.(layoutItem);
    }
  }

  renderer.domElement.addEventListener('pointerdown', handlePointerDown);
  renderer.domElement.addEventListener('pointermove', handlePointerMove);
  renderer.domElement.addEventListener('pointerup', handlePointerUp);

  function handleResize() {
    if (!container) return;
    const nextW = container.clientWidth || 800;
    const nextH = container.clientHeight || 520;
    camera.aspect = nextW / nextH;
    camera.updateProjectionMatrix();
    renderer.setSize(nextW, nextH);
  }

  window.addEventListener('resize', handleResize);
  const resizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
  if (resizeObserver) {
    resizeObserver.observe(container);
  }

  function animate(now) {
    animFrameId = requestAnimationFrame(animate);

    if (tweenState) {
      const elapsed = now - tweenState.startTime;
      const tNorm = Math.min(elapsed / tweenState.duration, 1);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - tNorm, 3);
      camera.position.lerpVectors(tweenState.startPos, tweenState.endPos, eased);
      controls.target.lerpVectors(tweenState.startTarget, tweenState.endTarget, eased);
      if (tNorm >= 1) {
        tweenState = null;
      }
    }

    controls.update();
    renderer.render(scene, camera);
  }

  animFrameId = requestAnimationFrame(animate);

  return {
    updateSceneData({ items, tables, selectedItemId }) {
      if (items !== undefined) state.items = items;
      if (tables !== undefined) state.tables = tables;
      if (selectedItemId !== undefined) state.selectedItemId = selectedItemId;
      renderLayoutItems();
    },
    setMode(nextMode) {
      state.mode = nextMode;
      renderLayoutItems();
      const preset = nextMode === 'exterior' ? CAMERA_PRESETS.exterior : CAMERA_PRESETS[state.floor];
      startCameraTween(preset.position, preset.target);
    },
    setFloor(nextFloor) {
      state.floor = nextFloor;
      if (state.mode === 'interior') {
        renderLayoutItems();
        const preset = CAMERA_PRESETS[nextFloor] || CAMERA_PRESETS['Tầng 1'];
        startCameraTween(preset.position, preset.target);
      }
    },
    resetCamera() {
      const preset =
        state.mode === 'exterior'
          ? CAMERA_PRESETS.exterior
          : CAMERA_PRESETS[state.floor] || CAMERA_PRESETS['Tầng 1'];
      startCameraTween(preset.position, preset.target);
    },
    panBy(dx, dz) {
      camera.position.x += dx;
      camera.position.z += dz;
      controls.target.x += dx;
      controls.target.z += dz;
      controls.update();
    },
    zoomBy(factor) {
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
      const nextDist = offset.length();
      if (nextDist >= controls.minDistance && nextDist <= controls.maxDistance) {
        camera.position.copy(controls.target).add(offset);
        controls.update();
      }
    },
    dispose() {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      clearGroup(worldGroup);
      disposeObjectTree(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
