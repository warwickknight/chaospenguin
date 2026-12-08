import { FACILITY_LAYOUT } from './zoneData.js';
import { registerCollider, removeCollider } from '../core/spatialGrid.js';
import { gameState } from '../core/state.js';
import { sound } from '../audio/sound.js';
import { createToonMaterial, addToonOutline } from '../core/toonShader.js';

export class MapBuilder {
  constructor(scene) {
    this.scene = scene;
    this.gateMeshes = new Map();
    this.gateColliders = new Map();
    this.surfaceMeshes = [];
    this.surfaceRegions = [];
    this.interactiveProps = [];

    // Shared Geometries & Materials
    this.initSharedAssets();
  }

  initSharedAssets() {
    this.geos = {
      box: new THREE.BoxGeometry(1, 1, 1),
      sphere: new THREE.SphereGeometry(1, 12, 12),
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 16),
      plane: new THREE.PlaneGeometry(1, 1)
    };
    this.geos.plane.rotateX(-Math.PI / 2);

    this.mats = {
      wall: createToonMaterial(0xf97316), // Warm orange factory wall like the reference image
      wallTrim: createToonMaterial(0xc2410c), // Deep rust orange comic trim
      glass: new THREE.MeshLambertMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45 }),
      doorLocked: createToonMaterial(0xef4444),
      doorUnlocked: createToonMaterial(0x22c55e),
      steel: createToonMaterial(0xe2e8f0),
      gold: createToonMaterial(0xfacc15),
      pipe: createToonMaterial(0x94a3b8),
      hazard: createToonMaterial(0xfde047),
      whey: new THREE.MeshLambertMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9 })
    };
  }

  buildAll() {
    this.buildZoneFloors();
    this.buildSurfaces();
    this.buildWalls();
    this.buildGates();
    this.buildWheyChasm();
    this.buildZoneProps();

    // Subscribe to state gate unlock events
    gameState.subscribe((event, data) => {
      if (event === 'gate_unlocked') {
        this.openGateVisual(data);
      }
    });
  }

  /**
   * Distinct themed floors for each zone
   */
  buildZoneFloors() {
    FACILITY_LAYOUT.zones.forEach(zone => {
      const b = zone.bounds;
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;

      // Create subtle comic-book floor tile texture (clean pastel floor with soft isometric grid joints)
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      const hex = '#' + zone.floorColor.toString(16).padStart(6, '0');
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, 256, 256);

      // Soft subtle tile joints so the floor reads as a dairy factory floor instead of empty white space
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, 256, 256);
      ctx.beginPath();
      ctx.moveTo(128, 0);
      ctx.lineTo(128, 256);
      ctx.moveTo(0, 128);
      ctx.lineTo(256, 128);
      ctx.stroke();

      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(Math.max(1, Math.floor(w / 10)), Math.max(1, Math.floor(d / 10)));

      // Use MeshLambertMaterial with our canvas texture so the floor color is 100% true to the reference art
      // without MeshToonMaterial gradient blowing it out to white
      const floorMat = new THREE.MeshLambertMaterial({
        map: texture
      });
      const floorGeo = new THREE.PlaneGeometry(w, d);
      floorGeo.rotateX(-Math.PI / 2);

      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.position.set(cx, 0, cz);
      floorMesh.receiveShadow = true;
      this.scene.add(floorMesh);
    });
  }

  /**
   * Organic comic-book splat puddle (like the reference illustration!)
   */
  createOrganicPuddleGroup(width, depth, colorHex, isMilk = false) {
    const group = new THREE.Group();
    const fillMat = new THREE.MeshBasicMaterial({
      color: colorHex
    });
    const outlineMat = new THREE.MeshBasicMaterial({
      color: 0x1e293b
    });
    const shadowMat = new THREE.MeshBasicMaterial({
      color: isMilk ? 0xcbd5e1 : 0x64748b,
      transparent: true,
      opacity: 0.55
    });

    // Organic overlapping lobes to form a cartoon splat puddle
    const rx = width * 0.42;
    const rz = depth * 0.42;
    const lobes = [
      { ox: 0, oz: 0, sx: rx, sz: rz },
      { ox: -rx * 0.55, oz: rz * 0.25, sx: rx * 0.65, sz: rz * 0.58 },
      { ox: rx * 0.58, oz: -rz * 0.22, sx: rx * 0.62, sz: rz * 0.55 },
      { ox: rx * 0.25, oz: rz * 0.55, sx: rx * 0.52, sz: rz * 0.48 },
      { ox: -rx * 0.35, oz: -rz * 0.52, sx: rx * 0.55, sz: rz * 0.46 },
      // Satellite droplets around the main puddle (matching the reference art!)
      { ox: -rx * 1.05, oz: rz * 0.05, sx: 0.45, sz: 0.38 },
      { ox: -rx * 0.95, oz: rz * 0.32, sx: 0.32, sz: 0.28 },
      { ox: rx * 1.02, oz: rz * 0.25, sx: 0.48, sz: 0.36 },
      { ox: rx * 0.55, oz: -rz * 0.85, sx: 0.30, sz: 0.26 }
    ];

    const discGeo = new THREE.CircleGeometry(1, 24);
    discGeo.rotateX(-Math.PI / 2);

    lobes.forEach(l => {
      // Bottom comic drop-shadow rim
      const shadowMesh = new THREE.Mesh(discGeo, shadowMat);
      shadowMesh.position.set(l.ox + 0.14, 0.015, l.oz + 0.16);
      shadowMesh.scale.set(l.sx + 0.22, 1, l.sz + 0.22);
      group.add(shadowMesh);

      // Crisp dark comic ink outline layer
      const outMesh = new THREE.Mesh(discGeo, outlineMat);
      outMesh.position.set(l.ox, 0.022, l.oz);
      outMesh.scale.set(l.sx + 0.14, 1, l.sz + 0.14);
      group.add(outMesh);

      // Inner liquid fill layer
      const inMesh = new THREE.Mesh(discGeo, fillMat);
      inMesh.position.set(l.ox, 0.032, l.oz);
      inMesh.scale.set(l.sx, 1, l.sz);
      group.add(inMesh);
    });

    return group;
  }

  /**
   * Surface liquid & friction patches
   */
  buildSurfaces() {
    FACILITY_LAYOUT.surfaces.forEach(s => {
      const isMilk = s.type && s.type.id === 'skim_milk';
      const puddleGroup = this.createOrganicPuddleGroup(s.width, s.depth, s.color, isMilk);
      puddleGroup.position.set(s.x, 0, s.z);
      this.scene.add(puddleGroup);

      // Store bounds for player friction check
      this.surfaceRegions.push({
        type: s.type,
        minX: s.x - s.width / 2,
        maxX: s.x + s.width / 2,
        minZ: s.z - s.depth / 2,
        maxZ: s.z + s.depth / 2
      });
    });
  }

  /**
   * Facility Structural Walls
   */
  buildWalls() {
    FACILITY_LAYOUT.walls.forEach(w => {
      // Shorter half-height factory partitions so isometric camera can see characters & setpieces clearly
      const wallH = Math.min(w.h, 2.2);
      const wallGeo = new THREE.BoxGeometry(w.w, wallH, w.d);
      const wallMesh = new THREE.Mesh(wallGeo, this.mats.wall);
      wallMesh.position.set(w.cx, wallH / 2, w.cz);
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      addToonOutline(wallMesh, 0.02, 0x1e293b);
      this.scene.add(wallMesh);

      // Decorative top trim with crisp comic outline
      const trimGeo = new THREE.BoxGeometry(w.w + 0.12, 0.28, w.d + 0.12);
      const trimMesh = new THREE.Mesh(trimGeo, this.mats.wallTrim);
      trimMesh.position.set(w.cx, wallH + 0.14, w.cz);
      addToonOutline(trimMesh, 0.025, 0x1e293b);
      this.scene.add(trimMesh);

      // Register into Spatial Grid for O(1) collision queries
      registerCollider({
        type: 'box',
        cx: w.cx,
        cz: w.cz,
        hx: w.w / 2,
        hz: w.d / 2,
        obj: null
      });
    });
  }

  /**
   * 4 Progressive Escape Gates
   */
  buildGates() {
    FACILITY_LAYOUT.gates.forEach(g => {
      const gateGroup = new THREE.Group();
      gateGroup.position.set(g.pos.x, g.pos.y, g.pos.z);

      if (g.id === 'gate_1') {
        // Sub-Zero Blast Door (Zone 1 -> Zone 2)
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(g.width + 1.2, g.height + 0.6, 2.0), this.mats.wall);
        doorFrame.position.y = g.height / 2;
        addToonOutline(doorFrame, 0.04);

        const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(g.width - 0.2, g.height, 0.8), this.mats.steel);
        doorLeaf.position.y = g.height / 2;
        addToonOutline(doorLeaf, 0.04);

        // Keypad and Red Warning Beacon
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), this.mats.doorLocked);
        beacon.position.set(0, g.height + 0.5, 0.6);
        addToonOutline(beacon, 0.08);
        doorLeaf.add(beacon);

        // Warning Stripes
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(g.width - 0.4, 0.4, 0.85), this.mats.hazard);
        stripe.position.set(0, 0, 0);
        doorLeaf.add(stripe);

        gateGroup.add(doorLeaf);
        this.gateMeshes.set(g.id, { leaf: doorLeaf, beacon: beacon, group: gateGroup, origY: g.height / 2 });

      } else if (g.id === 'gate_2') {
        // Biometric Turnstiles (Zone 2 -> Zone 3/4): Two side scanner pillars + open floor threshold + retractable laser barrier
        const pillarW = 1.1;
        const pillarH = 2.8;
        const pillarOffsetX = g.width / 2 - pillarW / 2;

        const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(pillarW, pillarH, 1.6), this.mats.steel);
        leftPillar.position.set(-pillarOffsetX, pillarH / 2, 0);
        leftPillar.castShadow = true;
        addToonOutline(leftPillar, 0.04, 0x1e293b);

        const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(pillarW, pillarH, 1.6), this.mats.steel);
        rightPillar.position.set(pillarOffsetX, pillarH / 2, 0);
        rightPillar.castShadow = true;
        addToonOutline(rightPillar, 0.04, 0x1e293b);

        // Flat floor threshold strip (never blocks view or movement)
        const threshold = new THREE.Mesh(new THREE.BoxGeometry(g.width, 0.08, 1.4), createToonMaterial(0x475569));
        threshold.position.set(0, 0.04, 0);
        addToonOutline(threshold, 0.02, 0x1e293b);

        // Laser Barrier Group (spans between the two pillars until unlocked, then disappears completely)
        const laserGroup = new THREE.Group();
        const spanW = g.width - pillarW * 2;
        const laserMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.5 });
        const laserWall = new THREE.Mesh(new THREE.BoxGeometry(spanW, 2.2, 0.16), laserMat);
        laserWall.position.y = 1.25;
        laserGroup.add(laserWall);

        const beamMat = new THREE.MeshBasicMaterial({ color: 0xfca5a5, transparent: true, opacity: 0.9 });
        [0.6, 1.25, 1.9].forEach(by => {
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, spanW, 8), beamMat);
          beam.rotateZ(Math.PI / 2);
          beam.position.y = by;
          laserGroup.add(beam);
        });

        const beaconLeft = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), this.mats.doorLocked);
        beaconLeft.position.set(-pillarOffsetX, pillarH + 0.32, 0);
        addToonOutline(beaconLeft, 0.08, 0x1e293b);

        const beaconRight = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), this.mats.doorLocked);
        beaconRight.position.set(pillarOffsetX, pillarH + 0.32, 0);
        addToonOutline(beaconRight, 0.08, 0x1e293b);

        gateGroup.add(leftPillar, rightPillar, threshold, laserGroup, beaconLeft, beaconRight);
        this.gateMeshes.set(g.id, {
          leaf: laserGroup,
          laserMats: [laserMat, beamMat],
          beacon: beaconLeft,
          extraBeacons: [beaconRight],
          group: gateGroup,
          isLaserGate: true
        });

      } else if (g.id === 'gate_3') {
        // Retractable Whey Bridge across the whey chasm (spans between x: -6 and x: 6)
        const bridgeGeo = new THREE.BoxGeometry(g.width, 0.5, 6.0);
        const bridgeMat = createToonMaterial(0x38bdf8);
        const bridgeMesh = new THREE.Mesh(bridgeGeo, bridgeMat);
        bridgeMesh.position.set(0, 0.25, 0);
        addToonOutline(bridgeMesh, 0.04);

        // Initially raised / retracted (hinged at x: -6 on Zone 3's edge, tilted up)
        bridgeMesh.rotation.z = Math.PI / 2.3;
        bridgeMesh.position.x = -g.width / 2;

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), this.mats.doorLocked);
        beacon.position.set(-g.width / 2, 2.5, 0);
        addToonOutline(beacon, 0.08);

        gateGroup.add(bridgeMesh, beacon);
        this.gateMeshes.set(g.id, { leaf: bridgeMesh, beacon: beacon, group: gateGroup, isBridge: true });

      } else if (g.id === 'gate_4') {
        // 3-Wheel Pressure Vault (Bank-style circular vault door with spoked wheel handle)
        const vaultFrame = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.65, 10, 24), this.mats.steel);
        vaultFrame.position.y = 4.2;
        addToonOutline(vaultFrame, 0.04, 0x1e293b);

        const vaultDoor = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 1.0, 24), this.mats.gold);
        vaultDoor.rotateX(Math.PI / 2);
        vaultDoor.position.set(0, 4.2, 0);
        addToonOutline(vaultDoor, 0.04, 0x1e293b);

        // Classic Bank Vault Spoked Wheel Handle on the front
        const handleWheel = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.2, 8, 16), this.mats.steel);
        handleWheel.rotateX(Math.PI / 2);
        handleWheel.position.set(0, 0.65, 0);
        addToonOutline(handleWheel, 0.05, 0x1e293b);
        vaultDoor.add(handleWheel);

        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), this.mats.doorLocked);
        beacon.position.set(0, 8.8, 0.8);
        addToonOutline(beacon, 0.08, 0x1e293b);

        gateGroup.add(vaultFrame, vaultDoor, beacon);
        this.gateMeshes.set(g.id, { leaf: vaultDoor, beacon: beacon, group: gateGroup, isVault: true });
      }

      this.scene.add(gateGroup);

      // Register physical blocking collider in spatial grid
      const collider = {
        type: 'box',
        cx: g.pos.x,
        cz: g.pos.z,
        hx: g.width / 2,
        hz: (g.id === 'gate_3') ? 3.0 : 1.2,
        obj: null,
        gateId: g.id
      };
      this.gateColliders.set(g.id, collider);
      registerCollider(collider);
    });
  }

  /**
   * Boiling Whey Chasm between Zone 3 and Zone 4
   */
  buildWheyChasm() {
    const chasmGeo = new THREE.BoxGeometry(12, 1.5, 20);
    const chasmMesh = new THREE.Mesh(chasmGeo, this.mats.whey);
    chasmMesh.position.set(0, 0.05, -46);
    addToonOutline(chasmMesh, 0.02, 0x1e293b);
    this.scene.add(chasmMesh);

    // Hazard Rim Curbs along the chasm edges (neatly framed outside the z: [-49, -43] bridge threshold)
    const curbGeo = new THREE.BoxGeometry(0.8, 0.7, 4.6);
    [-6.0, 6.0].forEach(x => {
      [-53.2, -38.8].forEach(z => {
        const curb = new THREE.Mesh(curbGeo, this.mats.hazard);
        curb.position.set(x, 0.35, z);
        addToonOutline(curb, 0.04, 0x1e293b);
        this.scene.add(curb);
        registerCollider({ type: 'box', cx: x, cz: z, hx: 0.5, hz: 2.3, obj: null });
      });
    });

    // Chasm north & south water colliders so you can only cross on the bridge at Z = -46
    registerCollider({ type: 'box', cx: 0, cz: -52.5, hx: 5.5, hz: 3.5, obj: null });
    registerCollider({ type: 'box', cx: 0, cz: -39.5, hx: 5.5, hz: 3.5, obj: null });

    // Hazard Steam Pillars cleanly framing the 4 corners of the bridge opening (clear of bridge deck & lever!)
    [-50.2, -41.8].forEach(z => {
      [-6.8, 6.8].forEach(x => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 3.5, 10), this.mats.steel);
        pillar.position.set(x, 1.75, z);
        addToonOutline(pillar, 0.04, 0x1e293b);
        this.scene.add(pillar);
        registerCollider({ pos: pillar.position, radius: 0.7, obj: null });
      });
    });
  }

  /**
   * Helper: Builds a classic stainless steel dairy silo vat (like the reference illustration)
   */
  createStainlessVat(x, z, radius = 2.0, height = 3.6) {
    const vatGroup = new THREE.Group();
    vatGroup.position.set(x, 0, z);

    const steelMat = createToonMaterial(0xcbd5e1);
    const darkSteelMat = createToonMaterial(0x64748b);
    const legMat = createToonMaterial(0x334155);

    // Cylindrical body
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 20), steelMat);
    body.position.y = 1.0 + height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    addToonOutline(body, 0.04, 0x1e293b);
    vatGroup.add(body);

    // Rounded top dome
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      steelMat
    );
    dome.scale.set(1, 0.42, 1);
    dome.position.y = 1.0 + height;
    addToonOutline(dome, 0.04, 0x1e293b);
    vatGroup.add(dome);

    // Top hatch / pipe connector
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.45, 12), darkSteelMat);
    cap.position.y = 1.0 + height + radius * 0.42;
    addToonOutline(cap, 0.06, 0x1e293b);
    vatGroup.add(cap);

    // Front circular porthole flange (just like the reference art!)
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 14), darkSteelMat);
    flange.rotateX(Math.PI / 2);
    flange.position.set(0, 1.8, radius + 0.05);
    addToonOutline(flange, 0.07, 0x1e293b);
    vatGroup.add(flange);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.34, 12), createToonMaterial(0x94a3b8));
    glass.rotateX(Math.PI / 2);
    glass.position.set(0, 1.8, radius + 0.06);
    vatGroup.add(glass);

    // 4 sturdy cylindrical legs with footplates
    const legGeo = new THREE.CylinderGeometry(0.18, 0.18, 1.2, 10);
    const footGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.12, 10);
    [0.7, 2.3, 3.9, 5.4].forEach(angle => {
      const lx = Math.cos(angle) * (radius * 0.72);
      const lz = Math.sin(angle) * (radius * 0.72);
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, 0.6, lz);
      addToonOutline(leg, 0.06, 0x1e293b);
      const foot = new THREE.Mesh(footGeo, darkSteelMat);
      foot.position.set(lx, 0.06, lz);
      addToonOutline(foot, 0.06, 0x1e293b);
      vatGroup.add(leg, foot);
    });

    this.scene.add(vatGroup);
    registerCollider({ pos: new THREE.Vector3(x, 0, z), radius: radius + 0.2, obj: null });
    return vatGroup;
  }

  /**
   * Helper: Builds a Pac-Man style giant cartoon Swiss cheese wheel with missing wedge & holes (like reference art!)
   */
  createDecorativeCheeseWheel(x, z, radius = 2.2, height = 1.25, rotY = 0) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const rindMat = createToonMaterial(0xfbbf24); // Warm golden yellow cheese rind
    const innerMat = createToonMaterial(0xd97706); // Deeper amber interior cut face
    const holeMat = createToonMaterial(0xb45309); // Darker cheese holes

    // 300-degree cylinder leaving a 60-degree cut wedge
    const wedgeAngle = Math.PI * 1.68;
    const wheelGeo = new THREE.CylinderGeometry(radius, radius, height, 24, 1, false, 0, wedgeAngle);
    const wheel = new THREE.Mesh(wheelGeo, rindMat);
    wheel.position.y = height / 2;
    wheel.castShadow = true;
    wheel.receiveShadow = true;
    addToonOutline(wheel, 0.045, 0x1e293b);
    group.add(wheel);

    // Cut interior faces so the missing wedge shows the Swiss cheese holes inside
    const faceGeo = new THREE.PlaneGeometry(radius, height);
    const face1 = new THREE.Mesh(faceGeo, innerMat);
    face1.position.set(0, height / 2, radius / 2);
    face1.rotation.y = Math.PI / 2;
    group.add(face1);

    const face2 = new THREE.Mesh(faceGeo, innerMat);
    const endAngle = wedgeAngle;
    face2.position.set(Math.sin(endAngle) * (radius / 2), height / 2, Math.cos(endAngle) * (radius / 2));
    face2.rotation.y = endAngle - Math.PI / 2;
    group.add(face2);

    // Decorative Swiss cheese holes on top & cut faces
    const dotGeo = new THREE.SphereGeometry(0.18, 8, 8);
    dotGeo.scale(1, 0.35, 1);
    [
      { dx: -radius * 0.45, dz: -radius * 0.35, s: 1.1 },
      { dx: -radius * 0.2, dz: radius * 0.45, s: 0.8 },
      { dx: radius * 0.35, dz: -radius * 0.4, s: 0.9 }
    ].forEach(h => {
      const dot = new THREE.Mesh(dotGeo, holeMat);
      dot.position.set(h.dx, height + 0.01, h.dz);
      dot.scale.setScalar(h.s);
      group.add(dot);
    });

    this.scene.add(group);
    registerCollider({ pos: new THREE.Vector3(x, 0, z), radius: radius, obj: null });
    return group;
  }

  /**
   * Characteristic Set-Pieces for each Zone
   */
  buildZoneProps() {
    // ZONE 1: Row of 3 Stainless Steel Dairy Silo Vats along the upper-left wall (matching reference illustration!)
    const vatPositionsZ1 = [
      { x: -10.5, z: 73 },
      { x: -10.5, z: 65 },
      { x: -10.5, z: 57 }
    ];
    vatPositionsZ1.forEach(vp => {
      this.createStainlessVat(vp.x, vp.z, 2.0, 3.4);
    });

    // Overhead connecting manifold pipe linking the 3 Zone 1 vats
    const manifold = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 17.0, 10),
      createToonMaterial(0x94a3b8)
    );
    manifold.rotateX(Math.PI / 2);
    manifold.position.set(-10.5, 5.2, 65);
    addToonOutline(manifold, 0.05, 0x1e293b);
    this.scene.add(manifold);

    // ZONE 1: "PROJECT: PENGUIN MILK" Turbo-Dairy Experiment Console right beside the starting cage (-3.8, 0, 80)
    const labGroup = new THREE.Group();
    labGroup.position.set(-3.8, 0, 80);

    const labBase = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.3, 1.6), createToonMaterial(0x334155));
    labBase.position.y = 0.65;
    labBase.castShadow = true;
    addToonOutline(labBase, 0.04, 0x0f172a);

    // Bubbling glowing cyan Turbo-Dairy Serum glass tank
    const serumTank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.7, 12),
      createToonMaterial(0x22d3ee)
    );
    serumTank.position.set(0, 2.1, 0);
    addToonOutline(serumTank, 0.05, 0x0f172a);

    const serumCap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.25, 12), createToonMaterial(0xfacc15));
    serumCap.position.set(0, 3.0, 0);
    addToonOutline(serumCap, 0.05, 0x1e293b);

    // Overhead milking-hose pipe arching from the Serum Tank toward the starting cage!
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8), createToonMaterial(0xffffff));
    hose.rotateZ(Math.PI / 2.2);
    hose.position.set(1.5, 2.75, 0);
    addToonOutline(hose, 0.06, 0x1e293b);

    labGroup.add(labBase, serumTank, serumCap, hose);
    this.scene.add(labGroup);
    registerCollider({ type: 'box', cx: -3.8, cz: 80, hx: 1.1, hz: 0.9, obj: null });

    // ZONE 1: Giant Cartoon Swiss Cheese Wheels in the foreground/sides (matching reference illustration!)
    // Placed in bottom-right foreground with ample clearance around the diagonal conveyor belt!
    this.createDecorativeCheeseWheel(13.0, 88.0, 2.2, 1.3, -0.4);
    this.createDecorativeCheeseWheel(17.5, 83.0, 2.0, 1.25, 0.6);
    this.createDecorativeCheeseWheel(16.5, 93.0, 1.8, 1.1, 1.2);

    // ZONE 2: Steam Boilers (Classic stainless cartoon vats with tripod legs & overhead bridge pipe)
    [-18, 18].forEach(x => {
      this.createStainlessVat(x, 12, 2.5, 4.4);
      this.createStainlessVat(x, -2, 2.2, 3.8);
    });
    const boilerPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 36.0, 10),
      createToonMaterial(0x94a3b8)
    );
    boilerPipe.rotateZ(Math.PI / 2);
    boilerPipe.position.set(0, 5.8, 12);
    addToonOutline(boilerPipe, 0.04, 0x1e293b);
    this.scene.add(boilerPipe);

    // ZONE 3: Bio-Dairy Culture Vats & Swiss Cheese Accents
    [
      { x: -44, z: -32, r: 2.6, h: 3.8 },
      { x: -44, z: -56, r: 2.6, h: 3.8 },
      { x: -20, z: -30, r: 2.2, h: 3.4 }
    ].forEach(v => {
      this.createStainlessVat(v.x, v.z, v.r, v.h);
    });
    this.createDecorativeCheeseWheel(-46, -68, 2.1, 1.2, 0.5);

    // ZONE 4: Overhead Conveyor Sorting Arches (placed over the 3 sorting belts at x = 20, 32, 44)
    [20, 32, 44].forEach(x => {
      const archGroup = new THREE.Group();
      archGroup.position.set(x, 0, -48);

      const postGeo = new THREE.BoxGeometry(0.5, 3.2, 1.4);
      const postL = new THREE.Mesh(postGeo, this.mats.steel);
      postL.position.set(-1.7, 1.6, 0);
      addToonOutline(postL, 0.04, 0x1e293b);

      const postR = new THREE.Mesh(postGeo, this.mats.steel);
      postR.position.set(1.7, 1.6, 0);
      addToonOutline(postR, 0.04, 0x1e293b);

      const header = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.7, 1.6), this.mats.wallTrim);
      header.position.set(0, 3.2, 0);
      addToonOutline(header, 0.04, 0x1e293b);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), createToonMaterial(0x38bdf8));
      beacon.position.set(0, 3.7, 0);
      addToonOutline(beacon, 0.06, 0x1e293b);

      archGroup.add(postL, postR, header, beacon);
      this.scene.add(archGroup);
    });

    // ZONE 5: Multi-Tier Cedar Cheese Aging Racks stocked with Golden Swiss Cheese Wheels!
    // Length 20 centered at z = -96 (z: -106 to -86), leaving clear space before the Executive Suite wall at z = -112
    [-22, 22].forEach(x => {
      const rackGroup = new THREE.Group();
      rackGroup.position.set(x, 0, -96);

      const woodMat = createToonMaterial(0x92400e);
      const darkWoodMat = createToonMaterial(0x78350f);

      // 6 Support Posts
      const postGeo = new THREE.BoxGeometry(0.45, 5.2, 0.45);
      [-1.3, 1.3].forEach(px => {
        [-9.5, 0, 9.5].forEach(pz => {
          const post = new THREE.Mesh(postGeo, darkWoodMat);
          post.position.set(px, 2.6, pz);
          post.castShadow = true;
          addToonOutline(post, 0.04, 0x1e293b);
          rackGroup.add(post);
        });
      });

      // 3 Horizontal Shelf Planks + Cheese Wheels on shelves
      [1.2, 2.8, 4.4].forEach((py, tierIdx) => {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 20), woodMat);
        plank.position.set(0, py, 0);
        plank.castShadow = true;
        addToonOutline(plank, 0.03, 0x1e293b);
        rackGroup.add(plank);

        // Decorative aged cheese wheels resting on the shelves
        for (let wz = -7.5; wz <= 7.5; wz += 5) {
          const wheel = new THREE.Mesh(
            new THREE.CylinderGeometry(1.05, 1.05, 0.75, 14),
            createToonMaterial(tierIdx % 2 === 0 ? 0xfbbf24 : 0xf59e0b)
          );
          wheel.position.set(0, py + 0.5, wz);
          addToonOutline(wheel, 0.04, 0x1e293b);
          rackGroup.add(wheel);
        }
      });

      this.scene.add(rackGroup);
      registerCollider({ type: 'box', cx: x, cz: -96, hx: 1.6, hz: 10.2, obj: null });
    });

    // Decorative giant cheese wheels in Zone 5 Vault corners
    this.createDecorativeCheeseWheel(-14, -90, 2.1, 1.25, 0.4);
    this.createDecorativeCheeseWheel(14, -90, 2.1, 1.25, -0.5);

    // =========================================================================
    // ZONE 5: DAIRY BARON'S EXECUTIVE SUITE PENTHOUSE (z: -112 to -136)
    // =========================================================================
    const mahoganyMat = createToonMaterial(0x78350f);
    const darkWoodMat = createToonMaterial(0x451a03);
    const goldMat = createToonMaterial(0xfacc15);
    const leatherMat = createToonMaterial(0x1e293b);
    const crimsonMat = createToonMaterial(0xbe123c);
    const marbleMat = createToonMaterial(0xf1f5f9);
    const plantPotMat = createToonMaterial(0xb45309);
    const leafMat = createToonMaterial(0x16a34a);

    // 1. Gold-Trimmed Royal Red Carpet leading into the Penthouse
    const carpetTrim = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.04, 21.0), goldMat);
    carpetTrim.position.set(0, 0.02, -122.5);
    addToonOutline(carpetTrim, 0.015, 0x1e293b);
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.06, 20.0), crimsonMat);
    carpet.position.set(0, 0.04, -122.5);
    this.scene.add(carpetTrim, carpet);

    // 2. Ornate Marble & Gold Entrance Columns framing the doorway (x = ±7.2, z = -112)
    [-7.2, 7.2].forEach(cx => {
      const colGroup = new THREE.Group();
      colGroup.position.set(cx, 0, -112);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 1.7), goldMat);
      plinth.position.y = 0.25;
      addToonOutline(plinth, 0.04, 0x1e293b);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 3.2, 12), marbleMat);
      shaft.position.y = 2.1;
      shaft.castShadow = true;
      addToonOutline(shaft, 0.04, 0x1e293b);
      const capital = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 1.7), goldMat);
      capital.position.y = 3.85;
      addToonOutline(capital, 0.04, 0x1e293b);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), goldMat);
      finial.position.y = 4.45;
      addToonOutline(finial, 0.06, 0x1e293b);

      colGroup.add(plinth, shaft, capital, finial);
      this.scene.add(colGroup);
    });

    // 3. Lavish Sculpted Mahogany Executive Desk with Banker's Lamp, Folders & Gold Nameplate
    const deskGroup = new THREE.Group();
    deskGroup.position.set(0, 0, -125);

    // Base pedestals + recessed front panel
    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.15, 2.6), darkWoodMat);
    deskBase.position.y = 0.58;
    deskBase.castShadow = true;
    addToonOutline(deskBase, 0.035, 0x0f172a);
    // Polished overhanging desktop
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.24, 3.2), mahoganyMat);
    deskTop.position.y = 1.28;
    deskTop.castShadow = true;
    addToonOutline(deskTop, 0.035, 0x1e293b);
    // Gold front trim & "CEO" nameplate facing South
    const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.1), goldMat);
    deskTrim.position.set(0, 1.05, 1.32);
    const nameplate = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.36, 0.22), goldMat);
    nameplate.position.set(0, 1.56, 1.15);
    addToonOutline(nameplate, 0.06, 0x1e293b);

    // Classic Green-Shaded Brass Banker's Lamp on the Left side of desk
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 10), goldMat);
    lampBase.position.set(-2.5, 1.47, 0.3);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 8), goldMat);
    lampStem.position.set(-2.5, 1.82, 0.3);
    const lampShade = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.32, 0.45), createToonMaterial(0x10b981));
    lampShade.position.set(-2.5, 2.15, 0.3);
    addToonOutline(lampShade, 0.06, 0x0f172a);

    // Top-Secret Dairy Dossiers & Golden Milk Goblet on the Right side of desk
    const folder1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.4), createToonMaterial(0xfef08a));
    folder1.position.set(2.3, 1.45, 0.3);
    folder1.rotation.y = 0.25;
    addToonOutline(folder1, 0.05, 0x1e293b);
    const folder2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 1.3), createToonMaterial(0xffffff));
    folder2.position.set(2.4, 1.55, 0.25);
    folder2.rotation.y = -0.15;
    addToonOutline(folder2, 0.05, 0x1e293b);
    const goblet = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.55, 10), goldMat);
    goblet.position.set(1.5, 1.68, -0.4);
    addToonOutline(goblet, 0.06, 0x1e293b);

    deskGroup.add(deskBase, deskTop, deskTrim, nameplate, lampBase, lampStem, lampShade, folder1, folder2, goblet);
    this.scene.add(deskGroup);
    registerCollider({ type: 'box', cx: 0, cz: -125, hx: 3.7, hz: 1.65, obj: null });

    // 4. Sculpted Executive Leather Swivel Throne (angled casually beside desk, clear of Self-Destruct Console!)
    const chairGroup = new THREE.Group();
    chairGroup.position.set(3.4, 0, -127.8);
    chairGroup.rotation.y = -0.55;

    const chromeMat = createToonMaterial(0xcbd5e1);
    const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.16, 5), chromeMat);
    chairBase.position.y = 0.12;
    addToonOutline(chairBase, 0.05, 0x1e293b);
    const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.65, 8), chromeMat);
    chairStem.position.y = 0.5;
    const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.34, 1.45), leatherMat);
    seatCushion.position.set(0, 0.92, 0);
    seatCushion.castShadow = true;
    addToonOutline(seatCushion, 0.045, 0x0f172a);
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.85, 0.36), leatherMat);
    backRest.position.set(0, 1.92, -0.58);
    backRest.rotation.x = -0.12;
    backRest.castShadow = true;
    addToonOutline(backRest, 0.045, 0x0f172a);
    const headPillow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.32), crimsonMat);
    headPillow.position.set(0, 2.6, -0.45);
    addToonOutline(headPillow, 0.05, 0x0f172a);
    [-0.82, 0.82].forEach(ax => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 1.3), leatherMat);
      arm.position.set(ax, 1.25, -0.05);
      addToonOutline(arm, 0.05, 0x0f172a);
      chairGroup.add(arm);
    });
    chairGroup.add(chairBase, chairStem, seatCushion, backRest, headPillow);
    this.scene.add(chairGroup);

    // 5. East Lounge Area: Plush Leather Sofa, Coffee Table & Swiss Cheese Platter (x = +14, z = -119)
    const loungeGroup = new THREE.Group();
    loungeGroup.position.set(14, 0, -119);
    loungeGroup.rotation.y = -Math.PI / 2;

    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.7, 2.0), crimsonMat);
    sofaBase.position.y = 0.45;
    sofaBase.castShadow = true;
    addToonOutline(sofaBase, 0.04, 0x1e293b);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.45, 0.55), crimsonMat);
    sofaBack.position.set(0, 1.15, -0.75);
    sofaBack.castShadow = true;
    addToonOutline(sofaBack, 0.04, 0x1e293b);
    [-2.4, 2.4].forEach(ax => {
      const sArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.05, 2.0), crimsonMat);
      sArm.position.set(ax, 0.72, 0);
      addToonOutline(sArm, 0.04, 0x1e293b);
      loungeGroup.add(sArm);
    });

    // Coffee table in front of sofa with a mini cheese platter
    const cTable = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 1.5), mahoganyMat);
    cTable.position.set(0, 0.35, 2.4);
    addToonOutline(cTable, 0.04, 0x1e293b);
    const miniCheese = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.32, 12), goldMat);
    miniCheese.position.set(0, 0.84, 2.4);
    addToonOutline(miniCheese, 0.06, 0x1e293b);

    loungeGroup.add(sofaBase, sofaBack, cTable, miniCheese);
    this.scene.add(loungeGroup);
    registerCollider({ type: 'box', cx: 14, cz: -119, hx: 1.4, hz: 2.7, obj: null });

    // 6. West Back Corner: Tall Mahogany Bookshelf stocked with Colorful Books (x = -15, z = -133.5)
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(-15, 0, -133.5);
    const shelfFrame = new THREE.Mesh(new THREE.BoxGeometry(6.0, 4.8, 1.4), darkWoodMat);
    shelfFrame.position.y = 2.4;
    shelfFrame.castShadow = true;
    addToonOutline(shelfFrame, 0.03, 0x0f172a);
    shelfGroup.add(shelfFrame);

    const bookColors = [0xef4444, 0x38bdf8, 0xfacc15, 0x22c55e, 0xa855f7, 0xf97316];
    [1.1, 2.3, 3.5].forEach((by, row) => {
      for (let bx = -2.2; bx <= 2.2; bx += 0.65) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.8, 0.9),
          createToonMaterial(bookColors[(row * 5 + Math.round(bx + 3)) % bookColors.length])
        );
        book.position.set(bx, by, 0.35);
        addToonOutline(book, 0.05, 0x1e293b);
        shelfGroup.add(book);
      }
    });
    this.scene.add(shelfGroup);
    registerCollider({ type: 'box', cx: -15, cz: -133.5, hx: 3.1, hz: 0.9, obj: null });

    // 7. East Back Corner: Golden Dairy Trophy Display Pedestal (x = +15, z = -132.5)
    const trophyGroup = new THREE.Group();
    trophyGroup.position.set(15, 0, -132.5);
    const tPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 2.4), marbleMat);
    tPlinth.position.y = 1.0;
    tPlinth.castShadow = true;
    addToonOutline(tPlinth, 0.04, 0x1e293b);
    const tCap = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.25, 2.7), goldMat);
    tCap.position.y = 2.1;
    addToonOutline(tCap, 0.04, 0x1e293b);
    const tCup = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.45, 1.4, 14), goldMat);
    tCup.position.y = 2.95;
    addToonOutline(tCup, 0.05, 0x1e293b);
    trophyGroup.add(tPlinth, tCap, tCup);
    this.scene.add(trophyGroup);
    registerCollider({ pos: new THREE.Vector3(15, 0, -132.5), radius: 1.6, obj: null });

    // 8. Potted Cartoon Office Plants flanking the Penthouse Entrance
    [[-9.5, -114.5], [9.5, -114.5], [-19.5, -132.5], [19.5, -132.5]].forEach(([px, pz]) => {
      const plant = new THREE.Group();
      plant.position.set(px, 0, pz);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 1.1, 10), plantPotMat);
      pot.position.y = 0.55;
      addToonOutline(pot, 0.05, 0x1e293b);
      const bush1 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), leafMat);
      bush1.position.y = 1.65;
      addToonOutline(bush1, 0.05, 0x0f172a);
      const bush2 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8), createToonMaterial(0x22c55e));
      bush2.position.set(0.25, 2.25, 0.15);
      addToonOutline(bush2, 0.05, 0x0f172a);
      plant.add(pot, bush1, bush2);
      this.scene.add(plant);
      registerCollider({ pos: new THREE.Vector3(px, 0, pz), radius: 0.85, obj: null });
    });

    // 9. Gilded Wall Portraits flanking the Self-Destruct Console on the North Wall (z = -134.8)
    [-7.5, 7.5].forEach(fx => {
      const frameGroup = new THREE.Group();
      frameGroup.position.set(fx, 3.0, -134.8);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 0.22), goldMat);
      addToonOutline(frame, 0.04, 0x1e293b);
      const canvasBg = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.0, 0.26), createToonMaterial(0x1e3a8a));
      const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.3, 12), goldMat);
      emblem.rotateX(Math.PI / 2);
      frameGroup.add(frame, canvasBg, emblem);
      this.scene.add(frameGroup);
    });
  }

  openGateVisual(gateId) {
    const gateData = this.gateMeshes.get(gateId);
    const collider = this.gateColliders.get(gateId);

    if (collider) {
      removeCollider(collider);
      this.gateColliders.delete(gateId);
    }

    if (!gateData) return;
    sound.playGateOpen();
    gateData.beacon.material = this.mats.doorUnlocked;
    if (gateData.extraBeacons) {
      gateData.extraBeacons.forEach(b => { b.material = this.mats.doorUnlocked; });
    }

    if (gateData.isBridge) {
      // Lower drawbridge to span the whey chasm
      let progress = 0;
      const lowerBridge = () => {
        progress += 0.04;
        gateData.leaf.rotation.z = THREE.MathUtils.lerp(Math.PI / 2.3, 0, progress);
        gateData.leaf.position.x = THREE.MathUtils.lerp(-6.0, 0, progress);
        if (progress < 1) requestAnimationFrame(lowerBridge);
      };
      lowerBridge();
    } else if (gateData.isVault) {
      // Roll open circular vault door
      let progress = 0;
      const openVault = () => {
        progress += 0.03;
        gateData.leaf.position.x = THREE.MathUtils.lerp(0, -6.5, progress);
        if (progress < 1) requestAnimationFrame(openVault);
      };
      openVault();
    } else if (gateData.isLaserGate) {
      // Power down and dissolve the laser barrier completely, leaving a clean open passage
      let progress = 0;
      const disableLasers = () => {
        progress += 0.08;
        const t = Math.min(1, progress);
        gateData.leaf.scale.y = Math.max(0.01, 1 - t);
        if (gateData.laserMats) {
          gateData.laserMats.forEach(m => { m.opacity = THREE.MathUtils.lerp(0.6, 0, t); });
        }
        if (t < 1) {
          requestAnimationFrame(disableLasers);
        } else {
          gateData.leaf.visible = false;
        }
      };
      disableLasers();
    } else {
      // Lift blast door leaf up and hide once clear
      let progress = 0;
      const liftLeaf = () => {
        progress += 0.05;
        const t = Math.min(1, progress);
        gateData.leaf.position.y = THREE.MathUtils.lerp(gateData.origY, gateData.origY + 5.5, t);
        if (t < 1) {
          requestAnimationFrame(liftLeaf);
        } else {
          gateData.leaf.visible = false;
        }
      };
      liftLeaf();
    }
  }

  /**
   * Returns surface type for player's current (x, z)
   */
  getSurfaceAt(x, z) {
    for (let i = 0; i < this.surfaceRegions.length; i++) {
      const reg = this.surfaceRegions[i];
      if (x >= reg.minX && x <= reg.maxX && z >= reg.minZ && z <= reg.maxZ) {
        return reg.type;
      }
    }
    return null;
  }
}
