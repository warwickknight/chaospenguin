import { sound } from '../audio/sound.js';
import { gameState } from '../core/state.js';
import { registerCollider, removeCollider, resolveCollision } from '../core/spatialGrid.js';
import { spawnMilkSplash, spawnSparks, spawnFire, spawnFoamJet, spawnCartoonPuff } from '../entities/particle.js';
import { createToonMaterial, addToonOutline } from '../core/toonShader.js';
import { SURFACES } from '../core/constants.js';
import { SecurityGuard } from '../entities/guard.js';
import { FactoryWorker } from '../entities/worker.js';
import { buildHumanRig } from '../entities/humanRig.js';
import { input } from '../input/input.js';

/**
 * Level 2: LactoCorp Exterior Dairy Yard
 * Features smoking blown-up factory buildings, parked dairy lorries, patrolling forklifts,
 * and drivable Electric Milk Trucks that let you throw glass milk bottles!
 */
export class Level2Yard {
  constructor(rootGroup, player, guards, workers, onPopup, hud = null, onNpcBubble = null) {
    this.scene = rootGroup;
    this.player = player;
    this.guards = guards;
    this.workers = workers;
    this.onPopup = onPopup;
    this.hud = hud;
    this.onNpcBubble = onNpcBubble;

    this.surfaceRegions = [];
    this.milkTrucks = [];
    this.forklifts = [];
    this.thrownBottles = [];
    this.crateStacks = [];
    this.generators = [];
    this.generatorsDestroyed = 0;
    this.exitGateOpen = false;
    this.exitGateCollider = null;
    this.exitGateArms = [];
    this.exitGateBeacons = [];

    this.helicopter = null;
    this.canisters = [];
    this.policeCars = [];
    this.policeSpawned = false;
    this.policeReinforceTimer = 0;
    this.boss = null;
    this.bossWheels = [];
    this.enterableBuildings = [];
    this.valuables = [];
    this.valuablesCollected = 0;
    this.missionNPCs = [];
    this.activeMission = null;
    this.carriedLootMesh = null;
    this.compassArrow = null;
    this.turboUnlocked = false;
    this.megaBottlesUnlocked = false;
    this.hydrants = [];
    this.marketStalls = [];
    this.knockdownProps = [];
    this.stuntRamps = [];
    this.coins = [];
    this.repairBay = null;
    this.clouds = [];
    this.skidMarks = [];
    this.skidTimer = 0;
    this.fountainTimer = 0;
    this.ejectState = null;

    this.activeTruck = null;
    this.interactCooldown = 0;
    this.throwCooldown = 0;
    this.throwSide = 1;
    this.smokeTimer = 0;

    this.buildYardGround();
    this.buildSkyClouds();
    this.buildPerimeterFences();
    this.buildExitGateAndHighway();
    this.buildGateGenerators();
    this.buildDairyBuildings();
    this.buildDairyLorries();
    this.buildOutdoorForklifts();
    this.buildElectricMilkTrucks();
    this.buildYardCrateStacks();
    this.buildTownChaosProps();
    this.buildStuntRamps();
    this.buildCoinTrails();
    this.buildRepairBay();
    this.buildTownVehicles();
    this.buildHiddenValuables();
    this.buildMissionNPCs();
    this.spawnYardStaff();

    if (this.hud) {
      this.hud.updateYardMission('DESTROY GATE GENERATORS (0/3)', true);
      this.hud.updateVehicleHP(100, 100, false);
      this.hud.updateValuablesCounter(0, this.valuables.length, true);
    }
  }

  /**
   * Required by PenguinPlayer for dynamic friction surface queries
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

  // =========================================================================
  // 1. OUTDOOR ASPHALT COURTYARD & GRASS PERIMETER
  // =========================================================================
  buildYardGround() {
    // Lush cartoon grass apron extending across the yard, escape highway, and multi-street town
    const grassGeo = new THREE.PlaneGeometry(580, 960);
    grassGeo.rotateX(-Math.PI / 2);
    const grassMat = new THREE.MeshLambertMaterial({ color: 0x4ade80 });
    const grassMesh = new THREE.Mesh(grassGeo, grassMat);
    grassMesh.position.set(0, -0.08, -190);
    grassMesh.receiveShadow = true;
    this.scene.add(grassMesh);

    // Asphalt courtyard with painted yellow parking bays & lane markings
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle concrete/asphalt expansion grid
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, 512, 512);
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
    ctx.stroke();

    // Dashed yellow yard road stripe
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.setLineDash([28, 20]);
    ctx.beginPath();
    ctx.moveTo(0, 256);
    ctx.lineTo(512, 256);
    ctx.stroke();
    ctx.setLineDash([]);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);

    const yardGeo = new THREE.PlaneGeometry(144, 144);
    yardGeo.rotateX(-Math.PI / 2);
    const yardMat = new THREE.MeshLambertMaterial({ map: tex });
    const yardMesh = new THREE.Mesh(yardGeo, yardMat);
    yardMesh.position.set(0, 0, 0);
    yardMesh.receiveShadow = true;
    this.scene.add(yardMesh);

    // Painted yellow loading-bay curb lines in front of the factory
    const bayMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let x = -34; x <= 34; x += 17) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 16), bayMat);
      line.rotateX(-Math.PI / 2);
      line.position.set(x, 0.02, 36);
      this.scene.add(line);
    }
  }

  /**
   * Drifting Puffy Cel-Shaded Cartoon Clouds Overhead
   */
  buildSkyClouds() {
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 14; i++) {
      const cGroup = new THREE.Group();
      const cx = (Math.random() - 0.5) * 240;
      const cz = 50 - Math.random() * 460;
      cGroup.position.set(cx, 32 + Math.random() * 8, cz);

      [[-2.4, 0, 0, 2.2], [0, 0.7, 0.3, 3.0], [2.6, -0.1, -0.2, 2.1], [0.8, 0.2, -1.4, 2.0]].forEach(([px, py, pz, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), cloudMat);
        puff.position.set(px, py, pz);
        puff.scale.set(1.2, 0.65, 1.0);
        cGroup.add(puff);
      });

      this.scene.add(cGroup);
      this.clouds.push({ mesh: cGroup, speed: 1.4 + Math.random() * 1.4 });
    }
  }

  // =========================================================================
  // 2. PERIMETER FENCES & BOUNDARY COLLIDERS (YARD + HIGHWAY + TOWN STREET)
  // =========================================================================
  buildPerimeterFences() {
    const fenceMat = createToonMaterial(0xe2e8f0);

    const walls = [
      // North Yard Fence split around the 16-unit Exit Gate at x: [-8, +8]
      { cx: -39, cz: -70, w: 62, d: 1.8, h: 2.6 },    // North-West yard fence (-70 to -8)
      { cx: 39, cz: -70, w: 62, d: 1.8, h: 2.6 },     // North-East yard fence (+8 to +70)
      { cx: 0, cz: 70, w: 142, d: 1.8, h: 2.4 },      // South yard fence
      { cx: -70, cz: -93, w: 1.8, d: 326, h: 2.4 },   // West fence (yard + highway up to z: -256)
      { cx: 70, cz: -93, w: 1.8, d: 326, h: 2.4 },    // East fence (yard + highway up to z: -256)
      // Town Outer Boundaries (z: -256 to -422, x: -112 to +112)
      { cx: -91, cz: -256, w: 42, d: 1.8, h: 2.2 },    // Town South-West border
      { cx: 91, cz: -256, w: 42, d: 1.8, h: 2.2 },     // Town South-East border
      { cx: -112, cz: -339, w: 2.0, d: 168, h: 2.6 },  // Town West end barrier
      { cx: 112, cz: -339, w: 2.0, d: 168, h: 2.6 },   // Town East end barrier
      { cx: 0, cz: -422, w: 226, d: 2.0, h: 2.6 }      // Town Far-North barrier
    ];

    walls.forEach(w => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), fenceMat);
      mesh.position.set(w.cx, w.h / 2, w.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      addToonOutline(mesh, 0.015, 0x1e293b);
      this.scene.add(mesh);

      registerCollider({
        type: 'box',
        cx: w.cx,
        cz: w.cz,
        hx: w.w / 2,
        hz: w.d / 2,
        obj: null
      });
    });

    // Decorative green cartoon hedgerow shrubs along the yard fence outside
    const hedgeMat = createToonMaterial(0x16a34a);
    for (let x = -64; x <= 64; x += 12) {
      if (Math.abs(x) < 12) continue; // Keep Exit Gate road clear!
      const bush = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), hedgeMat);
      bush.scale.set(1.4, 0.85, 1.0);
      bush.position.set(x, 1.3, -74);
      addToonOutline(bush, 0.05, 0x0f172a);
      this.scene.add(bush);
    }
  }

  // =========================================================================
  // 2B. NORTH SECURITY EXIT GATE & EXTERIOR ESCAPE HIGHWAY (z: -70 to -182)
  // =========================================================================
  buildExitGateAndHighway() {
    const postMat = createToonMaterial(0x334155);
    const armRedMat = createToonMaterial(0xef4444);
    const armWhiteMat = createToonMaterial(0xffffff);
    const lockedMat = createToonMaterial(0xef4444);

    // Gatehouse Pillars + Swinging Barrier Arms at (x: ±8, z: -70)
    [-8.5, 8.5].forEach((px, idx) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.4, 2.2), postMat);
      pillar.position.set(px, 2.2, -70);
      pillar.castShadow = true;
      addToonOutline(pillar, 0.04, 0x0f172a);
      this.scene.add(pillar);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), lockedMat);
      beacon.position.set(px, 4.75, -70);
      addToonOutline(beacon, 0.08, 0x0f172a);
      this.scene.add(beacon);
      this.exitGateBeacons.push(beacon);

      // Pivoting Security Barrier Arm
      const armPivot = new THREE.Group();
      armPivot.position.set(px, 1.65, -70);
      const dir = idx === 0 ? 1 : -1;
      const armBar = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.36, 0.36), armRedMat);
      armBar.position.set(dir * 3.8, 0, 0);
      addToonOutline(armBar, 0.05, 0x0f172a);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.38, 0.38), armWhiteMat);
      stripe.position.set(dir * 3.8, 0, 0);
      armPivot.add(armBar, stripe);
      this.scene.add(armPivot);
      this.exitGateArms.push({ pivot: armPivot, dir });
    });

    // Overhead EXIT GATE Arch Sign
    const arch = new THREE.Mesh(new THREE.BoxGeometry(19.2, 1.1, 1.8), createToonMaterial(0xfacc15));
    arch.position.set(0, 4.9, -70);
    addToonOutline(arch, 0.03, 0x0f172a);
    this.scene.add(arch);

    // Physical Gate Collider (removed once all 3 Gate Generators are destroyed!)
    this.exitGateCollider = {
      type: 'box',
      cx: 0,
      cz: -70,
      hx: 8.0,
      hz: 1.4,
      obj: null
    };
    registerCollider(this.exitGateCollider);

    // --- EXTERIOR ESCAPE HIGHWAY (North of z = -70 to z = -262) ---
    const roadGeo = new THREE.PlaneGeometry(36, 194);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.position.set(0, 0.01, -167);
    roadMesh.receiveShadow = true;
    this.scene.add(roadMesh);

    // Dashed white highway lane divider stripes
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let z = -78; z >= -254; z -= 10) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 4.8), stripeMat);
      dash.rotateX(-Math.PI / 2);
      dash.position.set(0, 0.03, z);
      this.scene.add(dash);
    }

    // Cartoon roadside trees lining the longer Escape Highway
    const trunkMat = createToonMaterial(0x78350f);
    const leafMat = createToonMaterial(0x16a34a);
    for (let z = -86; z >= -246; z -= 20) {
      [-28, 28].forEach(tx => {
        const tree = new THREE.Group();
        tree.position.set(tx, 0, z);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 3.2, 8), trunkMat);
        trunk.position.y = 1.6;
        trunk.castShadow = true;
        addToonOutline(trunk, 0.05, 0x0f172a);
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 10), leafMat);
        canopy.position.y = 4.5;
        canopy.castShadow = true;
        addToonOutline(canopy, 0.04, 0x0f172a);
        tree.add(trunk, canopy);
        this.scene.add(tree);
        registerCollider({ pos: new THREE.Vector3(tx, 0, z), radius: 0.9, obj: null });
      });
    }

    // =======================================================================
    // MULTI-STREET CARTOON TOWN GRID (z: -262 to -420, x: -112 to +112)
    // =======================================================================
    // 1. High Street (South East-West Street at z = -278)
    const highStreet = new THREE.Mesh(new THREE.PlaneGeometry(224, 30), roadMat);
    highStreet.rotateX(-Math.PI / 2);
    highStreet.position.set(0, 0.015, -278);
    highStreet.receiveShadow = true;
    this.scene.add(highStreet);

    // 2. Maple Avenue (North East-West Boulevard at z = -388)
    const mapleAve = new THREE.Mesh(new THREE.PlaneGeometry(224, 30), roadMat);
    mapleAve.rotateX(-Math.PI / 2);
    mapleAve.position.set(0, 0.015, -388);
    mapleAve.receiveShadow = true;
    this.scene.add(mapleAve);

    // 3. Three Connecting North-South Avenues (West x=-76, Central x=0, East x=+76)
    [-76, 0, 76].forEach(ax => {
      const ave = new THREE.Mesh(new THREE.PlaneGeometry(24, 114), roadMat);
      ave.rotateX(-Math.PI / 2);
      ave.position.set(ax, 0.014, -333);
      ave.receiveShadow = true;
      this.scene.add(ave);

      // Dashed center line along each Avenue
      for (let az = -298; az >= -368; az -= 12) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 5.0), stripeMat);
        dash.rotateX(-Math.PI / 2);
        dash.position.set(ax, 0.032, az);
        this.scene.add(dash);
      }
    });

    // Dashed white center lines along High Street & Maple Avenue
    [-278, -388].forEach(sz => {
      for (let x = -102; x <= 102; x += 12) {
        if (Math.abs(x) < 16 || Math.abs(x + 76) < 16 || Math.abs(x - 76) < 16) continue;
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.6), stripeMat);
        dash.rotateX(-Math.PI / 2);
        dash.position.set(x, 0.035, sz);
        this.scene.add(dash);
      }
    });

    // Zebra Crosswalk at the Highway -> High Street Junction
    for (let cx = -13; cx <= 13; cx += 4.2) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 5.2), stripeMat);
      bar.rotateX(-Math.PI / 2);
      bar.position.set(cx, 0.035, -262);
      this.scene.add(bar);
    }

    // Helper: Registers a world-space box collider from building-local offsets & rotation
    const registerLocalWall = (bx, bz, lx, lz, w, d, rotY) => {
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const wx = bx + lx * cosR + lz * sinR;
      const wz = bz - lx * sinR + lz * cosR;
      const isRot90 = Math.abs(sinR) > 0.7;
      registerCollider({
        type: 'box',
        cx: wx,
        cz: wz,
        hx: (isRot90 ? d : w) / 2,
        hz: (isRot90 ? w : d) / 2,
        obj: null
      });
    };

    // Helper: Builds an ENTERABLE cel-shaded Cartoon Town House or Corner Shop with furnished interior & cutaway roof!
    const createTownBuilding = (x, z, wallColor, roofColor, isShop = false, rotY = 0) => {
      const bGroup = new THREE.Group();
      bGroup.position.set(x, 0, z);
      bGroup.rotation.y = rotY;

      const w = isShop ? 15 : 12;
      const h = isShop ? 7.6 : 6.2;
      const d = 10;
      const t = 0.65; // Wall thickness
      const doorW = 3.4;
      const doorH = 3.4;
      const wallMat = createToonMaterial(wallColor);

      // Interior Floor (warm wood for houses, cream tile for shops)
      const floorMat = new THREE.MeshLambertMaterial({ color: isShop ? 0xfef3c7 : 0xd97706 });
      const intFloor = new THREE.Mesh(new THREE.BoxGeometry(w - t, 0.14, d - t), floorMat);
      intFloor.position.y = 0.07;
      intFloor.receiveShadow = true;
      bGroup.add(intFloor);

      // 3 Solid Outer Walls (Back, Left, Right)
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wallMat);
      backWall.position.set(0, h / 2, -d / 2 + t / 2);
      backWall.castShadow = true;
      addToonOutline(backWall, 0.025, 0x1e293b);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(t, h, d - t * 2), wallMat);
      leftWall.position.set(-w / 2 + t / 2, h / 2, 0);
      leftWall.castShadow = true;
      addToonOutline(leftWall, 0.025, 0x1e293b);

      const rightWall = new THREE.Mesh(new THREE.BoxGeometry(t, h, d - t * 2), wallMat);
      rightWall.position.set(w / 2 - t / 2, h / 2, 0);
      rightWall.castShadow = true;
      addToonOutline(rightWall, 0.025, 0x1e293b);

      // Front Wall split around an OPEN walkable doorway (doorW = 3.4)!
      const sideW = (w - doorW) / 2;
      const frontL = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, t), wallMat);
      frontL.position.set(-(doorW / 2 + sideW / 2), h / 2, d / 2 - t / 2);
      frontL.castShadow = true;
      addToonOutline(frontL, 0.025, 0x1e293b);

      const frontR = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, t), wallMat);
      frontR.position.set(doorW / 2 + sideW / 2, h / 2, d / 2 - t / 2);
      frontR.castShadow = true;
      addToonOutline(frontR, 0.025, 0x1e293b);

      const lintelH = h - doorH;
      const frontLintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, lintelH, t), wallMat);
      frontLintel.position.set(0, doorH + lintelH / 2, d / 2 - t / 2);
      addToonOutline(frontLintel, 0.025, 0x1e293b);

      // Open door frame trim & welcome mat!
      const frameMat = createToonMaterial(0x78350f);
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.24, doorH, t + 0.14), frameMat);
      jambL.position.set(-doorW / 2, doorH / 2, d / 2 - t / 2);
      const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.24, doorH, t + 0.14), frameMat);
      jambR.position.set(doorW / 2, doorH / 2, d / 2 - t / 2);
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.4), createToonMaterial(roofColor));
      matMesh.position.set(0, 0.04, d / 2 + 0.5);

      bGroup.add(backWall, leftWall, rightWall, frontL, frontR, frontLintel, jambL, jambR, matMesh);

      // Warm Glowing Front Windows (on the left & right front wall sections)
      const winMat = createToonMaterial(0xfef08a);
      [-(doorW / 2 + sideW / 2), (doorW / 2 + sideW / 2)].forEach(wx => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.0, sideW - 0.8), 1.6, 0.18), winMat);
        win.position.set(wx, 2.5, d / 2 + 0.02);
        addToonOutline(win, 0.05, 0x1e293b);
        bGroup.add(win);
      });

      // Furnished Interior Props!
      if (isShop) {
        // Shop counter + stocked display shelf along back wall
        const counter = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.25, 1.4), createToonMaterial(0x78350f));
        counter.position.set(0, 0.68, -2.0);
        addToonOutline(counter, 0.04, 0x1e293b);
        const register = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.7), createToonMaterial(0x334155));
        register.position.set(1.2, 1.62, -2.0);
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.2, 1.0), createToonMaterial(0xb45309));
        shelf.position.set(0, 1.65, -d / 2 + 1.2);
        addToonOutline(shelf, 0.04, 0x1e293b);
        bGroup.add(counter, register, shelf);
      } else {
        // Cozy house rug + sofa + coffee table!
        const rug = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, 4.2), createToonMaterial(roofColor));
        rug.position.set(0, 0.16, -0.6);
        const sofa = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.1, 1.5), createToonMaterial(0x3b82f6));
        sofa.position.set(-1.5, 0.65, -d / 2 + 1.6);
        addToonOutline(sofa, 0.04, 0x1e293b);
        const table = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 1.4), createToonMaterial(0x92400e));
        table.position.set(2.4, 0.45, -1.5);
        addToonOutline(table, 0.04, 0x1e293b);
        bGroup.add(rug, sofa, table);
      }

      // Cutaway Roof Group (hides automatically whenever the penguin walks inside!)
      const roofGroup = new THREE.Group();
      if (isShop) {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 1.0, d + 0.8), createToonMaterial(roofColor));
        parapet.position.y = h + 0.4;
        addToonOutline(parapet, 0.025, 0x1e293b);
        const awning = new THREE.Mesh(new THREE.BoxGeometry(w - 1.5, 0.7, 2.2), createToonMaterial(roofColor));
        awning.position.set(0, 4.0, d / 2 + 1.0);
        awning.rotation.x = 0.25;
        addToonOutline(awning, 0.04, 0x1e293b);
        roofGroup.add(parapet, awning);
      } else {
        const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.76, 4.2, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeo, createToonMaterial(roofColor));
        roof.position.y = h + 2.05;
        roof.castShadow = true;
        addToonOutline(roof, 0.025, 0x1e293b);
        const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 1.4), createToonMaterial(0x9a3412));
        chimney.position.set(w * 0.26, h + 2.4, -1.5);
        addToonOutline(chimney, 0.04, 0x1e293b);
        roofGroup.add(roof, chimney);
      }
      bGroup.add(roofGroup);
      this.scene.add(bGroup);

      // Register wall colliders around the 4 walls leaving the front doorway OPEN!
      registerLocalWall(x, z, 0, -d / 2 + t / 2, w, t, rotY);
      registerLocalWall(x, z, -w / 2 + t / 2, 0, t, d, rotY);
      registerLocalWall(x, z, w / 2 - t / 2, 0, t, d, rotY);
      registerLocalWall(x, z, -(doorW / 2 + sideW / 2), d / 2 - t / 2, sideW, t, rotY);
      registerLocalWall(x, z, (doorW / 2 + sideW / 2), d / 2 - t / 2, sideW, t, rotY);

      // Track interior bounding box for automatic roof cutaway!
      const isRot90 = Math.abs(Math.sin(rotY)) > 0.7;
      const hx = (isRot90 ? d : w) / 2;
      const hz = (isRot90 ? w : d) / 2;
      this.enterableBuildings.push({
        minX: x - hx,
        maxX: x + hx,
        minZ: z - hz,
        maxZ: z + hz,
        roofGroup: roofGroup
      });
    };

    // --- South Side of High Street (flanking Highway entrance) ---
    createTownBuilding(-86, -248, 0xfecdd3, 0xe11d48, false, Math.PI);
    createTownBuilding(-52, -248, 0xcffafe, 0x0891b2, true, Math.PI);
    createTownBuilding(52, -248, 0xfef08a, 0xb45309, true, Math.PI);
    createTownBuilding(86, -248, 0xddd6fe, 0x7c3aed, false, Math.PI);

    // --- West City Block (x: -60 to -16, z: -298 to -368): Houses + Central Town Park Fountain! ---
    createTownBuilding(-48, -308, 0xfef3c7, 0xef4444, false, 0);
    createTownBuilding(-26, -308, 0xdbeafe, 0x0284c7, true, 0);     // Dairy Café
    createTownBuilding(-48, -358, 0xfce7f3, 0xdb2777, false, Math.PI);
    createTownBuilding(-26, -358, 0xd1fae5, 0x059669, false, Math.PI);

    // Central Town Park Fountain in the middle of the West Block (-37, -333)
    const fountain = new THREE.Group();
    fountain.position.set(-37, 0, -333);
    const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 1.1, 16), createToonMaterial(0xe2e8f0));
    fBasin.position.y = 0.55;
    addToonOutline(fBasin, 0.04, 0x1e293b);
    const fWater = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.3, 16), createToonMaterial(0x38bdf8));
    fWater.position.y = 1.05;
    const fSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.1, 3.2, 12), createToonMaterial(0xcbd5e1));
    fSpire.position.y = 2.0;
    addToonOutline(fSpire, 0.05, 0x1e293b);
    fountain.add(fBasin, fWater, fSpire);
    this.scene.add(fountain);
    registerCollider({ pos: new THREE.Vector3(-37, 0, -333), radius: 4.6, obj: null });

    // --- East City Block (x: +16 to +60, z: -298 to -368): Downtown Shops & Townhouses ---
    createTownBuilding(26, -308, 0xfde68a, 0xd97706, true, 0);      // Town Bakery
    createTownBuilding(48, -308, 0xe0e7ff, 0x4f46e5, true, 0);      // Corner Grocer
    createTownBuilding(26, -333, 0xffedd5, 0xea580c, false, -Math.PI / 2);
    createTownBuilding(48, -333, 0xfef9c3, 0xca8a04, false, Math.PI / 2);
    createTownBuilding(26, -358, 0xdbeafe, 0x2563eb, true, Math.PI);
    createTownBuilding(48, -358, 0xfecdd3, 0xe11d48, false, Math.PI);

    // --- North Side of Maple Avenue (z = -410, facing South onto Maple Ave) ---
    createTownBuilding(-92, -410, 0xfef3c7, 0xef4444, false, 0);
    createTownBuilding(-54, -410, 0xcffafe, 0x0891b2, true, 0);
    createTownBuilding(-26, -410, 0xfce7f3, 0xdb2777, false, 0);
    createTownBuilding(26, -410, 0xd1fae5, 0x059669, false, 0);
    createTownBuilding(54, -410, 0xfde68a, 0xd97706, true, 0);
    createTownBuilding(92, -410, 0xddd6fe, 0x7c3aed, false, 0);

    // --- Outer West & East Flanks along the Avenues (leaving x: -98, z: -333 open for the Wrench & Wash Car Wash bay!) ---
    createTownBuilding(-98, -308, 0xffedd5, 0xea580c, false, Math.PI / 2);
    createTownBuilding(-98, -358, 0xd1fae5, 0x059669, false, Math.PI / 2);
    createTownBuilding(98, -318, 0xe0e7ff, 0x4f46e5, false, -Math.PI / 2);
    createTownBuilding(98, -348, 0xfef08a, 0xb45309, true, -Math.PI / 2);

    // Cartoon Streetlamps along High Street & Maple Avenue (destructible / knock-down!)
    const poleMat = createToonMaterial(0x1e293b);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    [-294.5, -404.5].forEach(lz => {
      for (let sx = -96; sx <= 96; sx += 32) {
        if (Math.abs(sx) < 16 || Math.abs(sx + 76) < 16 || Math.abs(sx - 76) < 16) continue;
        const lamp = new THREE.Group();
        lamp.position.set(sx, 0, lz);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 8), poleMat);
        pole.position.y = 2.6;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 8), bulbMat);
        bulb.position.y = 5.3;
        addToonOutline(bulb, 0.06, 0x0f172a);
        lamp.add(pole, bulb);
        this.scene.add(lamp);

        const propData = {
          mesh: lamp,
          pos: new THREE.Vector3(sx, 0, lz),
          vel: new THREE.Vector3(),
          rotVel: new THREE.Vector3(),
          knocked: false,
          label: 'STREETLAMP SNAPPED!',
          collider: null
        };
        propData.collider = {
          pos: propData.pos,
          radius: 0.7,
          obj: { takeDamage: (a, dir) => this.knockDownProp(propData, dir) }
        };
        registerCollider(propData.collider);
        this.knockdownProps.push(propData);
      }
    });
  }

  // =========================================================================
  // 2C. YARD MISSION: 3 SECURITY GATE POWER GENERATORS
  // =========================================================================
  buildGateGenerators() {
    const genLocations = [
      { x: -42, z: 12 },
      { x: 42, z: -10 },
      { x: -12, z: -48 }
    ];

    genLocations.forEach((loc, idx) => {
      const group = new THREE.Group();
      group.position.set(loc.x, 0, loc.z);

      const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 2.6), createToonMaterial(0x334155));
      base.position.y = 0.2;
      addToonOutline(base, 0.04, 0x0f172a);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 2.0), createToonMaterial(0xfacc15));
      housing.position.y = 1.4;
      housing.castShadow = true;
      addToonOutline(housing, 0.04, 0x1e293b);

      // Glowing blue/cyan power coils on top
      const coil1 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.1, 10), createToonMaterial(0x38bdf8));
      coil1.position.set(-0.6, 2.9, 0);
      addToonOutline(coil1, 0.05, 0x0f172a);
      const coil2 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.1, 10), createToonMaterial(0x38bdf8));
      coil2.position.set(0.6, 2.9, 0);
      addToonOutline(coil2, 0.05, 0x0f172a);

      // Flashing red target beacon above generator
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      beacon.position.set(0, 3.85, 0);
      addToonOutline(beacon, 0.07, 0x0f172a);

      group.add(base, housing, coil1, coil2, beacon);
      this.scene.add(group);

      const genData = {
        id: idx,
        group: group,
        housing: housing,
        beacon: beacon,
        pos: new THREE.Vector3(loc.x, 0, loc.z),
        destroyed: false,
        collider: null
      };

      genData.collider = {
        pos: genData.pos,
        radius: 2.1,
        obj: {
          takeDamage: () => this.destroyGenerator(genData)
        }
      };
      registerCollider(genData.collider);
      this.generators.push(genData);
    });
  }

  destroyGenerator(gen) {
    if (gen.destroyed) return;
    gen.destroyed = true;
    this.generatorsDestroyed++;

    if (gen.collider) removeCollider(gen.collider);
    gen.housing.material = createToonMaterial(0x1e293b);
    gen.housing.rotation.z = 0.22;
    gen.beacon.visible = false;

    sound.playExplosion();
    sound.playZap();
    spawnFire(gen.pos.clone().setY(1.8), 28);
    spawnSparks(gen.pos.clone().setY(2.2), 25);

    if (this.generatorsDestroyed >= this.generators.length) {
      this.openExitGate();
    } else {
      gameState.addChaos(250, `GATE GENERATOR SMASHED! (${this.generatorsDestroyed}/3)`);
      if (this.hud) {
        this.hud.updateYardMission(`DESTROY GATE GENERATORS (${this.generatorsDestroyed}/3)`, true);
      }
      if (this.onPopup) {
        this.onPopup(gen.pos, `GENERATOR ${this.generatorsDestroyed}/3 DESTROYED!`, '#facc15');
      }
    }
  }

  openExitGate() {
    if (this.exitGateOpen) return;
    this.exitGateOpen = true;

    if (this.exitGateCollider) {
      removeCollider(this.exitGateCollider);
      this.exitGateCollider = null;
    }

    // Turn beacons green & swing security barrier arms open vertically!
    const greenMat = createToonMaterial(0x22c55e);
    this.exitGateBeacons.forEach(b => { b.material = greenMat; });

    let progress = 0;
    const raiseArms = () => {
      progress += 0.04;
      const t = Math.min(1, progress);
      this.exitGateArms.forEach(arm => {
        arm.pivot.rotation.z = arm.dir * THREE.MathUtils.lerp(0, Math.PI / 2.1, t);
      });
      if (t < 1) requestAnimationFrame(raiseArms);
    };
    raiseArms();

    sound.playGateOpen();
    sound.playDing();
    gameState.addChaos(500, "NORTH EXIT GATE OPEN!! ESCAPE TO THE HIGHWAY!!");
    if (this.hud) {
      this.hud.updateYardMission('EXIT GATE OPEN! DRIVE NORTH TO ESCAPE!', true);
    }
    if (this.onPopup && this.player && this.player.mesh) {
      this.onPopup(this.player.mesh.position, "EXIT GATE OPEN!! HEAD NORTH!!", '#22c55e');
    }
  }

  // =========================================================================
  // 3. DAIRY FACTORY BUILDINGS (SMOKING MAIN PLANT + WAREHOUSES)
  // =========================================================================
  buildDairyBuildings() {
    // --- A. Smoking Blown-Up LactoCorp Main Factory (South side: z = 57) ---
    const mainFactory = new THREE.Group();
    mainFactory.position.set(0, 0, 57);

    const wallMat = createToonMaterial(0xf97316);
    const roofMat = createToonMaterial(0xc2410c);
    const doorMat = createToonMaterial(0x94a3b8);
    const steelMat = createToonMaterial(0xe2e8f0);

    const body = new THREE.Mesh(new THREE.BoxGeometry(82, 11, 16), wallMat);
    body.position.y = 5.5;
    body.castShadow = true;
    body.receiveShadow = true;
    addToonOutline(body, 0.015, 0x1e293b);
    mainFactory.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(84, 1.2, 17.5), roofMat);
    roof.position.y = 11.4;
    addToonOutline(roof, 0.015, 0x1e293b);
    mainFactory.add(roof);

    // 4 Roller Loading Dock Doors facing North into the yard
    for (let x = -28; x <= 28; x += 18.6) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 0.6), doorMat);
      bay.position.set(x, 2.6, -8.1);
      addToonOutline(bay, 0.04, 0x1e293b);
      mainFactory.add(bay);

      // Striped loading dock awning
      const awning = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.5, 2.2), createToonMaterial(0xfacc15));
      awning.position.set(x, 5.6, -9.0);
      addToonOutline(awning, 0.04, 0x1e293b);
      mainFactory.add(awning);
    }

    // Giant Cartoon Milk Bottle Water Tower on Factory Roof!
    const towerGroup = new THREE.Group();
    towerGroup.position.set(0, 12.0, 0);
    const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 7.5, 16), createToonMaterial(0xffffff));
    bottleBody.position.y = 3.75;
    addToonOutline(bottleBody, 0.03, 0x1e293b);
    const bottleBand = new THREE.Mesh(new THREE.CylinderGeometry(3.28, 3.28, 2.2, 16), createToonMaterial(0x38bdf8));
    bottleBand.position.y = 4.0;
    const bottleNeck = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.2, 2.6, 16), createToonMaterial(0xffffff));
    bottleNeck.position.y = 8.8;
    addToonOutline(bottleNeck, 0.03, 0x1e293b);
    const bottleCap = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1.0, 16), createToonMaterial(0xef4444));
    bottleCap.position.y = 10.5;
    addToonOutline(bottleCap, 0.05, 0x1e293b);
    towerGroup.add(bottleBody, bottleBand, bottleNeck, bottleCap);
    mainFactory.add(towerGroup);

    // 2 Tall Stainless Outdoor Silo Towers flanking the factory
    [-34, 34].forEach(sx => {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 14, 16), steelMat);
      silo.position.set(sx, 7.0, -4);
      silo.castShadow = true;
      addToonOutline(silo, 0.025, 0x1e293b);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(3.6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        steelMat
      );
      dome.position.set(sx, 14.0, -4);
      addToonOutline(dome, 0.03, 0x1e293b);
      mainFactory.add(silo, dome);
    });

    // Blown-out charred crater rim on roof (from the Level 1 self-destruct!)
    const crater = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 5.2, 0.8, 12),
      createToonMaterial(0x1e293b)
    );
    crater.position.set(-14, 12.1, -1);
    mainFactory.add(crater);

    this.scene.add(mainFactory);
    registerCollider({ type: 'box', cx: 0, cz: 57, hx: 41.5, hz: 8.5, obj: null });

    // --- B. ENTERABLE West Cold Storage Dairy Warehouse (x: -57, z: -8, open bay door facing East into yard!) ---
    const buildEnterableWarehouse = (wx, wz, w, h, d, wallHex, roofHex, doorOnEast = true, isColdStorage = false) => {
      const grp = new THREE.Group();
      grp.position.set(wx, 0, wz);
      const t = 0.85;
      const doorW = 8.0;
      const doorH = 5.0;
      const wMat = createToonMaterial(wallHex);

      // Interior Floor (Slick Sub-Zero Ice inside Cold Storage, pastel concrete inside Bottling Annex!)
      const intFloor = new THREE.Mesh(
        new THREE.BoxGeometry(w - t, 0.14, d - t),
        new THREE.MeshLambertMaterial({ color: isColdStorage ? 0xcffafe : 0xfef9c3 })
      );
      intFloor.position.y = 0.07;
      intFloor.receiveShadow = true;
      grp.add(intFloor);

      if (isColdStorage) {
        this.surfaceRegions.push({
          type: SURFACES.ICE,
          minX: wx - w / 2 + t,
          maxX: wx + w / 2 - t,
          minZ: wz - d / 2 + t,
          maxZ: wz + d / 2 - t
        });
      }

      // North & South End Walls
      const northW = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wMat);
      northW.position.set(0, h / 2, -d / 2 + t / 2);
      addToonOutline(northW, 0.02, 0x1e293b);
      const southW = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wMat);
      southW.position.set(0, h / 2, d / 2 - t / 2);
      addToonOutline(southW, 0.02, 0x1e293b);
      grp.add(northW, southW);

      // Solid Back Wall (opposite the yard-facing door)
      const backX = doorOnEast ? (-w / 2 + t / 2) : (w / 2 - t / 2);
      const frontX = doorOnEast ? (w / 2 - t / 2) : (-w / 2 + t / 2);
      const backW = new THREE.Mesh(new THREE.BoxGeometry(t, h, d - t * 2), wMat);
      backW.position.set(backX, h / 2, 0);
      backW.castShadow = true;
      addToonOutline(backW, 0.02, 0x1e293b);
      grp.add(backW);

      // Yard-Facing Wall split around a wide 8-unit OPEN loading bay doorway!
      const sideD = (d - doorW) / 2;
      const frontN = new THREE.Mesh(new THREE.BoxGeometry(t, h, sideD), wMat);
      frontN.position.set(frontX, h / 2, -(doorW / 2 + sideD / 2));
      frontN.castShadow = true;
      addToonOutline(frontN, 0.02, 0x1e293b);
      const frontS = new THREE.Mesh(new THREE.BoxGeometry(t, h, sideD), wMat);
      frontS.position.set(frontX, h / 2, (doorW / 2 + sideD / 2));
      frontS.castShadow = true;
      addToonOutline(frontS, 0.02, 0x1e293b);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(t, h - doorH, doorW), wMat);
      lintel.position.set(frontX, doorH + (h - doorH) / 2, 0);
      addToonOutline(lintel, 0.02, 0x1e293b);

      // Yellow hazard loading doorway header strip
      const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(t + 0.3, 0.5, doorW + 0.6), createToonMaterial(0xfacc15));
      doorTrim.position.set(frontX, doorH + 0.2, 0);
      addToonOutline(doorTrim, 0.04, 0x1e293b);
      grp.add(frontN, frontS, lintel, doorTrim);

      // Furnished Dairy Warehouse Interior (Stainless Silo Tanks + Stacked Crates)
      const vatX = doorOnEast ? -2.8 : 2.8;
      [-11, 11].forEach(vz => {
        const vat = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 4.2, 14), steelMat);
        vat.position.set(vatX, 2.1, vz);
        addToonOutline(vat, 0.04, 0x1e293b);
        grp.add(vat);
      });
      const crateMat = createToonMaterial(0x0284c7);
      [-14, -12, 12, 14].forEach(cz => {
        const cr = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), crateMat);
        cr.position.set(-vatX * 0.5, 0.65, cz);
        addToonOutline(cr, 0.05, 0x1e293b);
        grp.add(cr);
      });

      // Cutaway Roof Group (hides automatically when player enters the warehouse!)
      const roofGroup = new THREE.Group();
      const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 1.0, d + 1.2), createToonMaterial(roofHex));
      roofMesh.position.y = h + 0.4;
      addToonOutline(roofMesh, 0.02, 0x1e293b);
      roofGroup.add(roofMesh);
      if (isColdStorage) {
        [-12, 0, 12].forEach(vz => {
          const vent = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 3.2), steelMat);
          vent.position.set(0, h + 1.6, vz);
          addToonOutline(vent, 0.04, 0x1e293b);
          roofGroup.add(vent);
        });
      }
      grp.add(roofGroup);
      this.scene.add(grp);

      // Register wall colliders leaving the 8-unit yard doorway completely OPEN!
      registerCollider({ type: 'box', cx: wx, cz: wz - d / 2 + t / 2, hx: w / 2, hz: t / 2, obj: null });
      registerCollider({ type: 'box', cx: wx, cz: wz + d / 2 - t / 2, hx: w / 2, hz: t / 2, obj: null });
      registerCollider({ type: 'box', cx: wx + backX, cz: wz, hx: t / 2, hz: d / 2, obj: null });
      registerCollider({ type: 'box', cx: wx + frontX, cz: wz - (doorW / 2 + sideD / 2), hx: t / 2, hz: sideD / 2, obj: null });
      registerCollider({ type: 'box', cx: wx + frontX, cz: wz + (doorW / 2 + sideD / 2), hx: t / 2, hz: sideD / 2, obj: null });

      this.enterableBuildings.push({
        minX: wx - w / 2,
        maxX: wx + w / 2,
        minZ: wz - d / 2,
        maxZ: wz + d / 2,
        roofGroup: roofGroup
      });
    };

    buildEnterableWarehouse(-57, -8, 16, 8.2, 44, 0x38bdf8, 0x0284c7, true, true);   // West Cold Storage Warehouse
    buildEnterableWarehouse(57, -12, 16, 7.8, 40, 0xfde047, 0xd97706, false, false); // East Milk Bottling Annex
  }

  // =========================================================================
  // 4. PARKED DAIRY LORRIES (SEMI-TRUCKS & TANKER LORRIES)
  // =========================================================================
  buildDairyLorries() {
    const createLorry = (x, z, rotY, isTanker = true) => {
      const lorry = new THREE.Group();
      lorry.position.set(x, 0, z);
      lorry.rotation.y = rotY;

      const cabMat = createToonMaterial(isTanker ? 0x0284c7 : 0xef4444);
      const trailerMat = createToonMaterial(isTanker ? 0xe2e8f0 : 0xffffff);
      const accentMat = createToonMaterial(0x38bdf8);
      const wheelMat = createToonMaterial(0x1e293b);

      // Tractor Cab (front at +Z)
      const cab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 3.6), cabMat);
      cab.position.set(0, 2.2, 5.4);
      cab.castShadow = true;
      addToonOutline(cab, 0.035, 0x1e293b);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.2, 0.2), createToonMaterial(0xbae6fd));
      windshield.position.set(0, 2.8, 7.22);
      addToonOutline(windshield, 0.04, 0x1e293b);

      // Trailer (tanker cylinder or refrigerated box)
      if (isTanker) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 9.8, 16), trailerMat);
        tank.rotateX(Math.PI / 2);
        tank.position.set(0, 2.8, -1.6);
        tank.castShadow = true;
        addToonOutline(tank, 0.03, 0x1e293b);
        lorry.add(tank);
      } else {
        const box = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.9, 10.2), trailerMat);
        box.position.set(0, 2.85, -1.6);
        box.castShadow = true;
        addToonOutline(box, 0.03, 0x1e293b);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.85, 10.25), accentMat);
        stripe.position.set(0, 2.85, -1.6);
        lorry.add(box, stripe);
      }

      // Chassis beam
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.6, 13.6), createToonMaterial(0x334155));
      chassis.position.set(0, 0.85, 0.2);
      addToonOutline(chassis, 0.03, 0x0f172a);

      // 6 Chunky Wheels
      const wheelGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.5, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      [-1.65, 1.65].forEach(wx => {
        [5.4, -3.5, -5.2].forEach(wz => {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.position.set(wx, 0.68, wz);
          addToonOutline(w, 0.06, 0x0f172a);
          lorry.add(w);
        });
      });

      lorry.add(cab, windshield, chassis);
      this.scene.add(lorry);

      // Register axis-aligned bounding box collider matching orientation
      const isRotated90 = Math.abs(Math.sin(rotY)) > 0.7;
      registerCollider({
        type: 'box',
        cx: x,
        cz: z,
        hx: isRotated90 ? 7.2 : 2.1,
        hz: isRotated90 ? 2.1 : 7.2,
        obj: null
      });
    };

    // 3 Staged Dairy Lorries around the loading bays & north staging lane
    createLorry(-26, 34, Math.PI, true);        // West bay stainless tanker facing north
    createLorry(28, 34, Math.PI, false);        // East bay refrigerated milk lorry facing north
    createLorry(-26, -50, Math.PI / 2, false);  // North staging refrigerated lorry facing east
  }

  // =========================================================================
  // 5. OUTDOOR PATROLLING FORKLIFTS (WITH DRIVERS & CRATE PALLETS)
  // =========================================================================
  buildOutdoorForklifts() {
    const createForklift = (waypoints) => {
      const flGroup = new THREE.Group();
      flGroup.position.set(waypoints[0].x, 0, waypoints[0].z);

      const yellowMat = createToonMaterial(0xfacc15);
      const darkMat = createToonMaterial(0x1e293b);
      const steelMat = createToonMaterial(0x94a3b8);

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.15, 2.9), yellowMat);
      body.position.y = 0.78;
      body.castShadow = true;
      addToonOutline(body, 0.04, 0x1e293b);

      // Wheels
      const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 10);
      wheelGeo.rotateZ(Math.PI / 2);
      [[-1.0, 0.9], [1.0, 0.9], [-1.0, -0.9], [1.0, -0.9]].forEach(([wx, wz]) => {
        const wheel = new THREE.Mesh(wheelGeo, darkMat);
        wheel.position.set(wx, 0.42, wz);
        addToonOutline(wheel, 0.06, 0x0f172a);
        flGroup.add(wheel);
      });

      // Roll cage roof
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 1.7), darkMat);
      roof.position.set(0, 2.75, -0.15);
      addToonOutline(roof, 0.04, 0x0f172a);
      flGroup.add(roof);

      // Seated Factory Driver (articulated human rig)
      const driverRig = buildHumanRig('driver', Math.random());
      const driverGroup = driverRig.group;
      driverGroup.position.set(0, 0.72, -0.2);
      driverRig.parts.leftLeg.rotation.x = -Math.PI / 2.2;
      driverRig.parts.rightLeg.rotation.x = -Math.PI / 2.2;
      driverRig.parts.leftArm.rotation.x = -Math.PI / 2.8;
      driverRig.parts.rightArm.rotation.x = -Math.PI / 2.8;
      flGroup.add(driverGroup);

      // Lift Mast, Forks & Milk Crates
      const mast = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 0.16), steelMat);
      mast.position.set(0, 1.85, 1.6);
      addToonOutline(mast, 0.04, 0x1e293b);
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 1.4), createToonMaterial(0xb45309));
      pallet.position.set(0, 0.38, 2.4);
      addToonOutline(pallet, 0.04, 0x1e293b);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 1.1), createToonMaterial(0x0284c7));
      crate.position.set(0, 0.82, 2.4);
      addToonOutline(crate, 0.05, 0x1e293b);

      flGroup.add(body, mast, pallet, crate);
      this.scene.add(flGroup);

      const fData = {
        mesh: flGroup,
        driver: driverGroup,
        speed: 5.2,
        waypoints: waypoints,
        targetIdx: 1,
        isSpunOut: false,
        spinTimer: 0,
        spinOut: () => {
          if (fData.isSpunOut) return;
          fData.isSpunOut = true;
          fData.spinTimer = 4.0;
          sound.playPanic();
          sound.playMetalClang();
          spawnSparks(flGroup.position, 16);
          gameState.addChaos(150, "YARD FORKLIFT SPUN OUT!");
        }
      };

      fData.collider = { pos: flGroup.position, radius: 1.8, obj: { takeDamage: () => fData.spinOut() } };
      registerCollider(fData.collider);
      this.forklifts.push(fData);
    };

    // Forklift 1: Central-west yard loop
    createForklift([
      { x: -34, z: 14 },
      { x: -6, z: 14 },
      { x: -6, z: -26 },
      { x: -34, z: -26 }
    ]);

    // Forklift 2: East dispatch yard loop
    createForklift([
      { x: 14, z: 10 },
      { x: 38, z: 10 },
      { x: 38, z: -38 },
      { x: 14, z: -38 }
    ]);
  }

  // =========================================================================
  // 6. DRIVABLE ELECTRIC MILK TRUCKS (MILK FLOATS!)
  // =========================================================================
  buildElectricMilkTrucks() {
    const createMilkTruck = (x, z, rotY = 0) => {
      const truckGroup = new THREE.Group();
      truckGroup.position.set(x, 0, z);
      truckGroup.rotation.y = rotY;

      const whiteMat = createToonMaterial(0xffffff);
      const skyBlueMat = createToonMaterial(0x38bdf8);
      const darkBlueMat = createToonMaterial(0x0284c7);
      const glassMat = createToonMaterial(0xbae6fd);
      const wheelMat = createToonMaterial(0x1e293b);
      const hubMat = createToonMaterial(0xe2e8f0);
      const crateMat = createToonMaterial(0x0284c7);
      const bottleMat = createToonMaterial(0xf8fafc);

      // Lower chassis skirt (electric battery pack)
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.7, 5.4), darkBlueMat);
      chassis.position.set(0, 0.72, 0);
      chassis.castShadow = true;
      addToonOutline(chassis, 0.035, 0x1e293b);
      truckGroup.add(chassis);

      // Cute Open-Door Front Cab (front at +Z)
      const cabLower = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.1, 1.8), whiteMat);
      cabLower.position.set(0, 1.55, 1.7);
      cabLower.castShadow = true;
      addToonOutline(cabLower, 0.035, 0x1e293b);

      const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 2.0), skyBlueMat);
      cabRoof.position.set(0, 3.1, 1.6);
      addToonOutline(cabRoof, 0.04, 0x1e293b);

      // Windshield + 2 front A-pillars
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.14), glassMat);
      windshield.position.set(0, 2.55, 2.55);
      addToonOutline(windshield, 0.04, 0x1e293b);

      // Cute round yellow headlights
      [-0.85, 0.85].forEach(hx => {
        const light = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.15, 10), createToonMaterial(0xfef08a));
        light.rotateX(Math.PI / 2);
        light.position.set(hx, 1.45, 2.62);
        addToonOutline(light, 0.06, 0x1e293b);
        truckGroup.add(light);
      });

      // Rooftop Amber Beacon (flashes when driven!)
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), createToonMaterial(0xf97316));
      beacon.position.set(0, 3.38, 1.6);
      addToonOutline(beacon, 0.07, 0x1e293b);
      truckGroup.add(beacon);

      // Open-Sided Rear Milk Crate Flatbed (at -Z)
      const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.2, 3.3), createToonMaterial(0xe2e8f0));
      bedFloor.position.set(0, 1.15, -0.95);
      addToonOutline(bedFloor, 0.03, 0x1e293b);

      // Canopy roof over milk crates supported by slender corner poles
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.18, 3.4), whiteMat);
      canopy.position.set(0, 3.1, -1.0);
      addToonOutline(canopy, 0.035, 0x1e293b);

      const poleGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.9, 8);
      [[-1.12, -2.5], [1.12, -2.5], [-1.12, 0.55], [1.12, 0.55]].forEach(([px, pz]) => {
        const pole = new THREE.Mesh(poleGeo, createToonMaterial(0x475569));
        pole.position.set(px, 2.1, pz);
        truckGroup.add(pole);
      });

      // Stacked Milk Crates filled with Glass Milk Bottles on the flatbed!
      const crateGeo = new THREE.BoxGeometry(0.95, 0.6, 0.95);
      const miniBottleGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.52, 8);
      [-0.55, 0.55].forEach(cx => {
        [-0.2, -1.25, -2.2].forEach(cz => {
          const crate = new THREE.Mesh(crateGeo, crateMat);
          crate.position.set(cx, 1.55, cz);
          addToonOutline(crate, 0.05, 0x1e293b);
          truckGroup.add(crate);

          // 4 white milk bottle tops peeking out of each crate
          [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].forEach(([bx, bz]) => {
            const b = new THREE.Mesh(miniBottleGeo, bottleMat);
            b.position.set(cx + bx, 1.88, cz + bz);
            truckGroup.add(b);
          });
        });
      });

      // 4 Chunky Rotating Wheels
      const wheels = [];
      const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.4, 8);
      hubGeo.rotateZ(Math.PI / 2);
      [[-1.3, 1.65], [1.3, 1.65], [-1.3, -1.65], [1.3, -1.65]].forEach(([wx, wz]) => {
        const wGroup = new THREE.Group();
        wGroup.position.set(wx, 0.52, wz);
        const tire = new THREE.Mesh(wheelGeo, wheelMat);
        addToonOutline(tire, 0.06, 0x0f172a);
        const hub = new THREE.Mesh(hubGeo, hubMat);
        wGroup.add(tire, hub);
        truckGroup.add(wGroup);
        wheels.push(wGroup);
      });

      truckGroup.add(cabLower, cabRoof, windshield, bedFloor, canopy);
      this.scene.add(truckGroup);

      const truckData = {
        mesh: truckGroup,
        cabMesh: cabLower,
        wheels: wheels,
        beacon: beacon,
        speed: 0,
        maxSpeed: 23.0,
        reverseSpeed: -11.0,
        turnRate: 2.5,
        hp: 100,
        maxHp: 100,
        isDestroyed: false,
        damageCooldown: 0,
        smokeTimer: 0,
        airY: 0,
        airVelY: 0,
        isAirborne: false,
        rampCooldown: 0,
        isDriven: false,
        collider: null
      };

      // Slapping a parked milk truck also hops the penguin straight into the driver's seat!
      truckData.collider = {
        pos: truckGroup.position,
        radius: 2.3,
        obj: {
          takeDamage: () => this.enterMilkTruck(truckData)
        }
      };
      registerCollider(truckData.collider);
      this.milkTrucks.push(truckData);
    };

    // 3 Electric Milk Trucks parked around the exterior yard
    createMilkTruck(9, 12, -Math.PI / 4);    // Right beside the player's landing zone!
    createMilkTruck(-18, -8, Math.PI / 2);   // West yard aisle
    createMilkTruck(24, -26, Math.PI);       // East dispatch bay
    // Bonus Escape Milk Floats parked neatly along the road shoulders & Town curbs!
    createMilkTruck(13, -104, Math.PI);        // Highway east shoulder
    createMilkTruck(-13, -178, 0);             // Highway west shoulder
    createMilkTruck(-26, -290, -Math.PI / 2);  // High Street north curb (outside Dairy Café)
    createMilkTruck(84, -335, Math.PI);        // East Avenue east curb
    createMilkTruck(-38, -400, -Math.PI / 2);  // Maple Avenue north curb
  }

  enterMilkTruck(truck) {
    if (this.activeTruck || this.interactCooldown > 0 || truck.isDestroyed) return;
    this.activeTruck = truck;
    truck.isDriven = true;
    truck.speed = 0;
    this.interactCooldown = 0.45;

    // Remove parked truck collider so it doesn't self-collide while driving
    if (truck.collider) {
      removeCollider(truck.collider);
    }

    // Seat the penguin right in the driver's seat!
    this.player.drivingVehicle = truck;
    this.player.isCaged = false;
    sound.playDing();
    sound.playSquawk();
    const vName = truck.vehicleName || 'ELECTRIC MILK TRUCK';
    gameState.addChaos(100, `HIJACKED ${vName}!!`);

    if (this.hud) {
      this.hud.updateVehicleHP(truck.hp, truck.maxHp, true);
    }
    if (this.onPopup) {
      this.onPopup(truck.mesh.position, `${vName}! WASD DRIVE • SPACE SHOOT • H HORN`, '#38bdf8');
    }
  }

  exitMilkTruck() {
    if (!this.activeTruck || this.interactCooldown > 0) return;
    const truck = this.activeTruck;
    truck.isDriven = false;
    truck.speed = 0;
    this.activeTruck = null;
    this.player.drivingVehicle = null;
    this.interactCooldown = 0.45;

    if (this.hud) {
      this.hud.updateVehicleHP(0, 100, false);
    }

    // Place penguin cleanly to the left side of the cab
    const sideOffset = new THREE.Vector3(-2.6, 0, 1.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), truck.mesh.rotation.y);
    this.player.mesh.position.set(
      truck.mesh.position.x + sideOffset.x,
      0,
      truck.mesh.position.z + sideOffset.z
    );
    this.player.mesh.rotation.set(0, truck.mesh.rotation.y, 0);

    // Re-register parked collider
    truck.collider.pos = truck.mesh.position;
    registerCollider(truck.collider);

    sound.playSlide();
    if (this.onPopup) {
      this.onPopup(this.player.mesh.position, "HOPPED OUT!", '#facc15');
    }
  }

  damageMilkTruck(truck, amount, label = 'CRASH!') {
    if (!truck || truck.isDestroyed || truck.damageCooldown > 0) return;
    const finalAmt = label === 'CRASH!' && truck.crashMult ? amount * truck.crashMult : amount;
    truck.hp = Math.max(0, truck.hp - finalAmt);
    truck.damageCooldown = 0.45;

    sound.playMetalClang();
    spawnSparks(truck.mesh.position.clone().setY(1.6), 14);

    if (this.hud && truck === this.activeTruck) {
      this.hud.updateVehicleHP(truck.hp, truck.maxHp, true);
    }

    if (truck.hp <= 0) {
      this.explodeMilkTruck(truck);
    } else if (truck.hp <= 35) {
      if (this.onPopup) this.onPopup(truck.mesh.position, `${label} ON FIRE! BAIL OUT!`, '#ef4444');
    } else if (this.onPopup) {
      this.onPopup(truck.mesh.position, `${label} -${Math.round(amount)} HP`, '#facc15');
    }
  }

  explodeMilkTruck(truck) {
    if (truck.isDestroyed) return;
    truck.isDestroyed = true;
    truck.hp = 0;
    truck.speed = 0;

    sound.playExplosion();
    sound.playGlassShatter();
    sound.playRumble();

    const pos = truck.mesh.position.clone();
    spawnFire(pos.clone().setY(1.8), 35);
    spawnMilkSplash(pos.clone().setY(1.5), 35);
    spawnSparks(pos.clone().setY(2.0), 30);

    // Char and tilt the wrecked milk float
    const charredMat = createToonMaterial(0x1e293b);
    truck.mesh.traverse(child => {
      if (child.isMesh && child.material && child.material.side !== THREE.BackSide) {
        child.material = charredMat;
      }
    });
    truck.mesh.rotation.z = 0.24;
    truck.mesh.position.y = -0.15;

    // Re-register wrecked hulk as static obstacle collider
    truck.collider.pos = truck.mesh.position;
    truck.collider.obj = null;
    registerCollider(truck.collider);

    // If the player was driving it, EJECT the penguin dramatically into the air!
    if (this.activeTruck === truck) {
      truck.isDriven = false;
      this.activeTruck = null;
      this.player.drivingVehicle = null;
      this.player.breakoutTimer = 2.0; // Brief invulnerability on landing

      if (this.hud) {
        this.hud.updateVehicleHP(0, 100, false);
      }

      const ejectDir = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
      this.ejectState = {
        timer: 0.78,
        duration: 0.78,
        start: pos.clone().setY(2.0),
        end: pos.clone().addScaledVector(ejectDir, 8.5).setY(0)
      };

      sound.playSquawk();
      gameState.addChaos(250, "MILK FLOAT EXPLODED!! PENGUIN EJECTED!!");
      if (this.onPopup) {
        this.onPopup(pos, "KABOOM!! EJECTED!!", '#ef4444');
      }
    }
  }

  throwMilkBottleFromTruck(truck) {
    this.throwCooldown = 0.24;
    this.throwSide = -this.throwSide; // Alternate left & right lob!

    const bottleGroup = new THREE.Group();
    const glassBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.26, 0.8, 10),
      createToonMaterial(0xffffff)
    );
    addToonOutline(glassBody, 0.06, 0x1e293b);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.14, 10),
      createToonMaterial(0x38bdf8)
    );
    cap.position.y = 0.44;
    bottleGroup.add(glassBody, cap);

    const rotY = truck.mesh.rotation.y;
    const forward = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
    const right = new THREE.Vector3(Math.cos(rotY), 0, -Math.sin(rotY));

    // Spawn from the open flatbed crates
    const startPos = truck.mesh.position.clone()
      .addScaledVector(forward, -0.4)
      .addScaledVector(right, this.throwSide * 1.1);
    startPos.y = 2.3;
    bottleGroup.position.copy(startPos);
    this.scene.add(bottleGroup);

    // Priority 1: Attack Helicopter -> Priority 2: Dairy Baron Boss -> Priority 3: Nearest Police Car!
    const targetingHeli = !!(this.helicopter && this.helicopter.active && !this.helicopter.isCrashing && !this.helicopter.isDestroyed);
    const targetingBoss = !!(
      !targetingHeli &&
      this.boss &&
      this.boss.active &&
      !this.boss.isDestroyed &&
      this.boss.mesh.position.distanceToSquared(truck.mesh.position) < 95 * 95
    );

    let nearestPolice = null;
    if (!targetingHeli && !targetingBoss && this.policeCars.length > 0) {
      let bestDistSq = 75 * 75;
      for (let i = 0; i < this.policeCars.length; i++) {
        const car = this.policeCars[i];
        if (car.isDestroyed) continue;
        const dSq = car.mesh.position.distanceToSquared(truck.mesh.position);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          nearestPolice = car;
        }
      }
    }

    if (targetingHeli) {
      this.thrownBottles.push({
        mesh: bottleGroup,
        vel: new THREE.Vector3(0, 18, 0),
        targetHeli: true,
        targetBoss: false,
        targetPolice: null,
        speed: 38.0,
        spinX: 16,
        spinZ: 10
      });
    } else if (targetingBoss) {
      this.thrownBottles.push({
        mesh: bottleGroup,
        vel: new THREE.Vector3(0, 8, 0),
        targetHeli: false,
        targetBoss: true,
        targetPolice: null,
        speed: 44.0,
        spinX: 18,
        spinZ: 12
      });
    } else if (nearestPolice) {
      this.thrownBottles.push({
        mesh: bottleGroup,
        vel: new THREE.Vector3(0, 6, 0),
        targetHeli: false,
        targetBoss: false,
        targetPolice: nearestPolice,
        speed: 42.0,
        spinX: 18,
        spinZ: 12
      });
    } else {
      // Standard yard/ground lob: forward + sideways arc inheriting truck momentum!
      const launchVel = new THREE.Vector3()
        .addScaledVector(forward, Math.max(12, truck.speed + 12))
        .addScaledVector(right, this.throwSide * (7.5 + Math.random() * 3.0));
      launchVel.y = 7.5 + Math.random() * 2.5;

      this.thrownBottles.push({
        mesh: bottleGroup,
        vel: launchVel,
        targetHeli: false,
        targetPolice: null,
        spinX: (Math.random() - 0.5) * 14 + 8,
        spinZ: (Math.random() - 0.5) * 12
      });
    }

    sound.playSlap();
  }

  shatterMilkBottle(pos) {
    sound.playGlassShatter();
    spawnMilkSplash(pos, 16);

    // Leave a comic white milk splat on the asphalt!
    const splat = new THREE.Group();
    splat.position.set(pos.x, 0.04, pos.z);
    const fillMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });

    const r = 1.7 + Math.random() * 0.6;
    const rim = new THREE.Mesh(new THREE.CircleGeometry(r + 0.12, 12), rimMat);
    rim.rotateX(-Math.PI / 2);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 12), fillMat);
    fill.rotateX(-Math.PI / 2);
    fill.position.y = 0.01;
    splat.add(rim, fill);
    this.scene.add(splat);

    this.surfaceRegions.push({
      type: SURFACES.SKIM_MILK,
      minX: pos.x - r,
      maxX: pos.x + r,
      minZ: pos.z - r,
      maxZ: pos.z + r
    });

    // Knock down any nearby Guards (20s!) or Workers, spin out Forklifts, topple Crates!
    this.guards.forEach(g => {
      if (g.mesh.position.distanceToSquared(pos) < 12.0 && g.state !== 'slipped') {
        const push = g.mesh.position.clone().sub(pos).setY(0).normalize().multiplyScalar(14);
        g.slip(push);
        gameState.addChaos(150, "GUARD MILK-BOTTLED!!");
        if (this.onPopup) this.onPopup(g.mesh.position, "BOTTLE BONK!!", '#38bdf8');
      }
    });

    this.workers.forEach(w => {
      if (w.mesh.position.distanceToSquared(pos) < 12.0 && w.state !== 'slipped') {
        const push = w.mesh.position.clone().sub(pos).setY(0).normalize().multiplyScalar(12);
        w.slip(push);
        gameState.addChaos(80, "MILK DELIVERY SPECIAL!");
      }
    });

    this.forklifts.forEach(f => {
      if (f.mesh.position.distanceToSquared(pos) < 14.0 && !f.isSpunOut) {
        f.spinOut();
      }
    });

    this.crateStacks.forEach(stack => {
      if (!stack.toppled && stack.origin.distanceToSquared(pos) < 14.0) {
        this.toppleCrateStack(stack);
      }
    });

    // Shattering milk bottles can also short-circuit & destroy Gate Generators!
    this.generators.forEach(gen => {
      if (!gen.destroyed && gen.pos.distanceToSquared(pos) < 16.0) {
        this.destroyGenerator(gen);
      }
    });

    // Milk bottles spin out & damage chasing Police Cars!
    this.policeCars.forEach(car => {
      if (!car.isDestroyed && car.mesh.position.distanceToSquared(pos) < 18.0) {
        this.hitPoliceCar(car, pos);
      }
    });

    // Milk bottles can also burst Fire Hydrants, smash Market Stalls & knock down Benches/Lamps!
    this.hydrants.forEach(h => {
      if (!h.burst && h.pos.distanceToSquared(pos) < 14.0) this.triggerHydrant(h);
    });
    this.marketStalls.forEach(s => {
      if (!s.smashed && s.pos.distanceToSquared(pos) < 18.0) this.smashMarketStall(s);
    });
    this.knockdownProps.forEach(p => {
      if (!p.knocked && p.pos.distanceToSquared(pos) < 14.0) {
        this.knockDownProp(p, p.pos.clone().sub(pos).setY(0).normalize());
      }
    });

    gameState.addChaos(35, "MILK BOTTLE SMASH!");
  }

  // =========================================================================
  // 7. TOPPLABLE YARD CRATE PYRAMIDS
  // =========================================================================
  buildYardCrateStacks() {
    const crateMat = createToonMaterial(0x0284c7);
    const crateGeo = new THREE.BoxGeometry(1.3, 0.95, 1.3);

    const stackLocations = [
      { x: -12, z: 24 },
      { x: 18, z: -6 },
      { x: -4, z: -36 }
    ];

    stackLocations.forEach(loc => {
      const stack = {
        origin: new THREE.Vector3(loc.x, 0, loc.z),
        crates: [],
        toppled: false
      };

      const layout = [
        { ox: -0.7, y: 0.48, oz: 0 },
        { ox: 0.7, y: 0.48, oz: 0 },
        { ox: 0, y: 1.43, oz: 0 },
        { ox: -0.7, y: 0.48, oz: 1.35 },
        { ox: 0.7, y: 0.48, oz: 1.35 },
        { ox: 0, y: 1.43, oz: 1.35 }
      ];

      layout.forEach(item => {
        const mesh = new THREE.Mesh(crateGeo, crateMat);
        mesh.position.set(loc.x + item.ox, item.y, loc.z + item.oz);
        mesh.castShadow = true;
        addToonOutline(mesh, 0.045, 0x1e293b);
        this.scene.add(mesh);

        const cObj = {
          mesh: mesh,
          vel: new THREE.Vector3(),
          collider: null
        };
        cObj.collider = {
          pos: mesh.position,
          radius: 0.9,
          obj: { takeDamage: () => this.toppleCrateStack(stack) }
        };
        registerCollider(cObj.collider);
        stack.crates.push(cObj);
      });

      this.crateStacks.push(stack);
    });
  }

  toppleCrateStack(stack) {
    if (stack.toppled) return;
    stack.toppled = true;
    sound.playGlassShatter();
    sound.playMetalClang();

    stack.crates.forEach(c => {
      if (c.collider) removeCollider(c.collider);
      c.vel.set(
        (Math.random() - 0.5) * 20,
        7 + Math.random() * 7,
        (Math.random() - 0.5) * 20
      );
      spawnMilkSplash(c.mesh.position, 4);
    });

    gameState.addChaos(180, "YARD CRATES SMASHED!!");
  }

  // =========================================================================
  // 7A. DESTRUCTIBLE TOWN CHAOS PROPS (FIRE HYDRANTS, MARKET STALLS, BENCHES)
  // =========================================================================
  buildTownChaosProps() {
    // 1. 6 Red Fire Hydrants at Town Street Corners
    const redMat = createToonMaterial(0xef4444);
    const silverMat = createToonMaterial(0xe2e8f0);
    const hydrantSpots = [
      { x: -16, z: -264 }, { x: 16, z: -264 },
      { x: -62, z: -294 }, { x: 62, z: -294 },
      { x: -16, z: -372 }, { x: 16, z: -372 }
    ];

    hydrantSpots.forEach(sp => {
      const grp = new THREE.Group();
      grp.position.set(sp.x, 0, sp.z);

      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.15, 10), redMat);
      barrel.position.y = 0.58;
      barrel.castShadow = true;
      addToonOutline(barrel, 0.06, 0x0f172a);

      const nozzles = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.9, 8), silverMat);
      nozzles.rotateZ(Math.PI / 2);
      nozzles.position.y = 0.78;
      addToonOutline(nozzles, 0.06, 0x0f172a);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
      cap.position.y = 1.15;
      addToonOutline(cap, 0.06, 0x0f172a);

      // Tall translucent water geyser column (hidden until burst!)
      const geyser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.72, 7.5, 12),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
      );
      geyser.position.y = 4.2;
      geyser.visible = false;

      grp.add(barrel, nozzles, cap, geyser);
      this.scene.add(grp);

      const hData = {
        group: grp,
        cap: cap,
        geyser: geyser,
        pos: new THREE.Vector3(sp.x, 0, sp.z),
        burst: false,
        geyserTimer: 0,
        sprayTimer: 0,
        collider: null
      };
      hData.collider = {
        pos: hData.pos,
        radius: 0.95,
        obj: { takeDamage: () => this.triggerHydrant(hData) }
      };
      registerCollider(hData.collider);
      this.hydrants.push(hData);
    });

    // 2. 4 Destructible Cheese & Fruit Market Stalls
    const woodMat = createToonMaterial(0xb45309);
    const awningColors = [0xef4444, 0x22c55e, 0xf97316, 0x0284c7];
    const stallSpots = [
      { x: -40, z: -294, rotY: 0 },
      { x: 38, z: -294, rotY: 0 },
      { x: -37, z: -346, rotY: Math.PI },
      { x: 38, z: -372, rotY: Math.PI }
    ];

    stallSpots.forEach((sp, idx) => {
      const sData = {
        pos: new THREE.Vector3(sp.x, 0, sp.z),
        pieces: [],
        smashed: false,
        collider: null
      };

      const addPiece = (mesh, ox, oy, oz) => {
        const cosR = Math.cos(sp.rotY);
        const sinR = Math.sin(sp.rotY);
        mesh.position.set(sp.x + ox * cosR + oz * sinR, oy, sp.z - ox * sinR + oz * cosR);
        mesh.rotation.y = sp.rotY;
        mesh.castShadow = true;
        addToonOutline(mesh, 0.045, 0x1e293b);
        this.scene.add(mesh);
        sData.pieces.push({ mesh, vel: new THREE.Vector3(), minY: oy * 0.5 });
      };

      // Counter, canopy, and colorful cheese/fruit crates
      addPiece(new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.2, 1.8), woodMat), 0, 0.6, 0);
      addPiece(new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.4, 2.4), createToonMaterial(awningColors[idx % awningColors.length])), 0, 3.2, 0);
      addPiece(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 1.1), createToonMaterial(0xfacc15)), -1.3, 1.52, 0);
      addPiece(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 1.1), createToonMaterial(0xef4444)), 0, 1.52, 0);
      addPiece(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 1.1), createToonMaterial(0x22c55e)), 1.3, 1.52, 0);

      sData.collider = {
        pos: sData.pos,
        radius: 2.3,
        obj: { takeDamage: () => this.smashMarketStall(sData) }
      };
      registerCollider(sData.collider);
      this.marketStalls.push(sData);
    });

    // 3. 4 Knock-Down Wooden Park Benches around the Town Park Fountain
    const benchSpots = [
      { x: -45, z: -333, rotY: Math.PI / 2 },
      { x: -29, z: -333, rotY: -Math.PI / 2 },
      { x: -37, z: -325, rotY: 0 },
      { x: -37, z: -341, rotY: Math.PI }
    ];

    benchSpots.forEach(sp => {
      const bGroup = new THREE.Group();
      bGroup.position.set(sp.x, 0, sp.z);
      bGroup.rotation.y = sp.rotY;

      const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.9), woodMat);
      seat.position.y = 0.65;
      addToonOutline(seat, 0.04, 0x1e293b);
      const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.75, 0.18), woodMat);
      back.position.set(0, 1.15, -0.4);
      addToonOutline(back, 0.04, 0x1e293b);
      [-1.3, 1.3].forEach(lx => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.85), createToonMaterial(0x1e293b));
        leg.position.set(lx, 0.32, 0);
        bGroup.add(leg);
      });
      bGroup.add(seat, back);
      this.scene.add(bGroup);

      const propData = {
        mesh: bGroup,
        pos: new THREE.Vector3(sp.x, 0, sp.z),
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        knocked: false,
        label: 'PARK BENCH SMASHED!',
        collider: null
      };
      propData.collider = {
        pos: propData.pos,
        radius: 1.4,
        obj: { takeDamage: (a, dir) => this.knockDownProp(propData, dir) }
      };
      registerCollider(propData.collider);
      this.knockdownProps.push(propData);
    });
  }

  triggerHydrant(h) {
    if (h.burst) return;
    h.burst = true;
    h.geyserTimer = 10.0;
    h.cap.visible = false;
    h.geyser.visible = true;
    if (h.collider) removeCollider(h.collider);

    sound.playSteamHiss();
    sound.playMetalClang();
    spawnMilkSplash(h.pos.clone().setY(1.2), 20);
    spawnSparks(h.pos.clone().setY(1.2), 12);
    gameState.triggerShake(0.25);
    gameState.addChaos(150, "💦 FIRE HYDRANT GEYSER!!");
    if (this.onPopup) this.onPopup(h.pos.clone().setY(2.2), "💦 GEYSER!!", '#38bdf8');
  }

  smashMarketStall(s) {
    if (s.smashed) return;
    s.smashed = true;
    if (s.collider) removeCollider(s.collider);

    sound.playGlassShatter();
    sound.playMetalClang();
    gameState.triggerShake(0.32);

    s.pieces.forEach(p => {
      p.vel.set((Math.random() - 0.5) * 22, 8 + Math.random() * 8, (Math.random() - 0.5) * 22);
      spawnMilkSplash(p.mesh.position, 4);
    });

    gameState.addChaos(220, "🍎 MARKET STALL SMASHED!!");
    if (this.onPopup) this.onPopup(s.pos.clone().setY(2.2), "🍎 STALL SMASHED!! +220", '#facc15');
  }

  knockDownProp(p, dir) {
    if (p.knocked) return;
    p.knocked = true;
    if (p.collider) removeCollider(p.collider);

    const push = dir ? dir.clone().setY(0) : new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5);
    if (push.lengthSq() < 0.01) push.set(1, 0, 0);
    push.normalize();
    p.vel.set(push.x * 16, 7.5, push.z * 16);
    p.rotVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 9);

    sound.playMetalClang();
    spawnSparks(p.pos.clone().setY(1.0), 12);
    gameState.triggerShake(0.18);
    gameState.addChaos(100, p.label);
  }

  // =========================================================================
  // 7A2. MILK FLOAT STUNT RAMPS (YARD, HIGHWAY & TOWN STREETS!)
  // =========================================================================
  buildStuntRamps() {
    const rampSpecs = [
      { x: 0, z: 14, rotY: Math.PI },          // Lorry Yard jump ramp
      { x: 0, z: -145, rotY: Math.PI },        // Escape Highway boost ramp
      { x: -38, z: -278, rotY: Math.PI / 2 },  // High Street stunt ramp
      { x: 38, z: -388, rotY: -Math.PI / 2 }   // Maple Avenue stunt ramp
    ];

    const yellowMat = createToonMaterial(0xfacc15);
    const orangeMat = createToonMaterial(0xf97316);
    const darkMat = createToonMaterial(0x1e293b);

    rampSpecs.forEach(sp => {
      const rGroup = new THREE.Group();
      rGroup.position.set(sp.x, 0, sp.z);
      rGroup.rotation.y = sp.rotY;

      // Angled wooden/steel stunt ramp deck
      const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 7.2), yellowMat);
      deck.position.set(0, 1.05, 0);
      deck.rotation.x = -0.32;
      deck.castShadow = true;
      deck.receiveShadow = true;
      addToonOutline(deck, 0.03, 0x1e293b);

      // Orange boost chevron stripes on the ramp deck
      [-1.5, 0.8].forEach(cz => {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.38, 1.0), orangeMat);
        stripe.position.set(0, 1.05 + cz * 0.31, cz);
        stripe.rotation.x = -0.32;
        rGroup.add(stripe);
      });

      // Rear support struts
      [-2.3, 2.3].forEach(sx => {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.1, 0.45), darkMat);
        strut.position.set(sx, 1.05, 3.1);
        addToonOutline(strut, 0.05, 0x0f172a);
        rGroup.add(strut);
      });

      rGroup.add(deck);
      this.scene.add(rGroup);

      this.stuntRamps.push({
        pos: new THREE.Vector3(sp.x, 0, sp.z),
        radius: 3.6
      });
    });
  }

  // =========================================================================
  // 7A3. ARCADE GOLDEN MILK COIN TRAILS (STREET LINES & AIRBORNE STUNT ARCS!)
  // =========================================================================
  buildCoinTrails() {
    const coinGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.18, 12);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = createToonMaterial(0xfacc15);

    const coords = [
      // Yard Stunt Ramp Airborne Arc (x: 0, z: 8..-12)
      [0, 2.2, 8], [0, 4.2, 3], [0, 5.2, -2], [0, 4.0, -7], [0, 2.0, -12],
      // Escape Highway Stunt Ramp Airborne Arc (x: 0, z: -151..-171)
      [0, 2.4, -151], [0, 4.5, -156], [0, 5.4, -161], [0, 4.2, -166], [0, 2.2, -171],
      // High Street Drift Line & Ramp Arc
      [-56, 1.2, -278], [-48, 1.2, -278], [-32, 3.0, -278], [-25, 4.8, -278], [-18, 3.2, -278], [-10, 1.2, -278],
      // Town Park Fountain Ring (-37, -333)
      [-37, 1.2, -322], [-27, 1.2, -328], [-27, 1.2, -338], [-37, 1.2, -344], [-47, 1.2, -338], [-47, 1.2, -328],
      // Maple Avenue Boss-Run Line & Stunt Arc
      [54, 1.2, -388], [46, 1.2, -388], [32, 3.0, -388], [25, 4.8, -388], [18, 3.2, -388], [10, 1.2, -388],
      [-10, 1.2, -388], [-26, 1.2, -388], [-42, 1.2, -388], [-58, 1.2, -388]
    ];

    coords.forEach(([x, y, z], idx) => {
      const coin = new THREE.Mesh(coinGeo, coinMat);
      coin.position.set(x, y, z);
      addToonOutline(coin, 0.06, 0x92400e);
      this.scene.add(coin);
      this.coins.push({
        mesh: coin,
        baseY: y,
        pos: new THREE.Vector3(x, y, z),
        collected: false,
        phase: idx * 0.45
      });
    });
  }

  // =========================================================================
  // 7A4. DRIVE-THRU "WRENCH & WASH" CAR WASH BAY (Off to the West side of West Ave: -98, -333)
  // =========================================================================
  buildRepairBay() {
    const rx = -98;
    const rz = -333;
    const grp = new THREE.Group();
    grp.position.set(rx, 0, rz);
    grp.rotation.y = Math.PI / 2; // Open bay facing East directly onto West Avenue!

    // Paved asphalt forecourt connecting West Avenue (x: -88) cleanly into the Car Wash bay!
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 22),
      new THREE.MeshLambertMaterial({ color: 0x475569 })
    );
    apron.rotateX(-Math.PI / 2);
    apron.position.set(-96, 0.02, rz);
    this.scene.add(apron);

    // Glowing green service pad inside the side bay
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(9.0, 0.12, 11.0),
      createToonMaterial(0x22c55e)
    );
    pad.position.y = 0.06;
    addToonOutline(pad, 0.02, 0x0f172a);
    grp.add(pad);

    // Overhead Repair & Wash Gantry Arch
    const postMat = createToonMaterial(0x0284c7);
    const headerMat = createToonMaterial(0xfacc15);
    [-4.3, 4.3].forEach(px => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.2, 1.2), postMat);
      post.position.set(px, 2.6, 0);
      addToonOutline(post, 0.04, 0x1e293b);
      grp.add(post);
    });
    const header = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.1, 1.5), headerMat);
    header.position.set(0, 5.2, 0);
    addToonOutline(header, 0.03, 0x1e293b);
    grp.add(header);

    // Twin Spinning Cyan Car-Wash Brushes flanking the drive-thru!
    const brushes = [];
    const brushMat = createToonMaterial(0x38bdf8);
    [-3.1, 3.1].forEach(bx => {
      const brush = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 3.4, 10), brushMat);
      brush.position.set(bx, 1.8, 0);
      addToonOutline(brush, 0.05, 0x1e293b);
      grp.add(brush);
      brushes.push(brush);
    });

    this.scene.add(grp);
    this.repairBay = {
      pos: new THREE.Vector3(rx, 0, rz),
      brushes: brushes,
      cooldown: 0
    };
  }

  // =========================================================================
  // 7A5. NEW DRIVABLE TOWN VEHICLES (ICE-CREAM VAN, SPORTS CAR, MONSTER TRACTOR & TRAFFIC!)
  // =========================================================================
  buildTownVehicles() {
    const wheelMat = createToonMaterial(0x1e293b);
    const hubMat = createToonMaterial(0xfacc15);
    const glassMat = createToonMaterial(0xbae6fd);

    const registerVehicle = (grp, wheels, opts) => {
      this.scene.add(grp);
      const vData = {
        mesh: grp,
        wheels: wheels,
        beacon: opts.beacon || null,
        vehicleName: opts.name,
        speed: 0,
        maxSpeed: opts.maxSpeed,
        reverseSpeed: -11.0,
        turnRate: opts.turnRate || 2.5,
        hp: opts.hp,
        maxHp: opts.hp,
        crashMult: opts.crashMult || 1.0,
        seatY: opts.seatY !== undefined ? opts.seatY : 1.45,
        seatZ: opts.seatZ !== undefined ? opts.seatZ : 0.6,
        isDestroyed: false,
        damageCooldown: 0,
        smokeTimer: 0,
        airY: 0,
        airVelY: 0,
        isAirborne: false,
        rampCooldown: 0,
        isDriven: false,
        trafficWaypoints: opts.waypoints || null,
        trafficIdx: opts.startIdx || 0,
        collider: null
      };
      vData.collider = {
        pos: grp.position,
        radius: 2.3,
        obj: { takeDamage: () => this.enterMilkTruck(vData) }
      };
      registerCollider(vData.collider);
      this.milkTrucks.push(vData);
      return vData;
    };

    const addWheels = (grp, r, offsets) => {
      const wheels = [];
      const wGeo = new THREE.CylinderGeometry(r, r, 0.38, 12);
      wGeo.rotateZ(Math.PI / 2);
      const hGeo = new THREE.CylinderGeometry(r * 0.48, r * 0.48, 0.42, 8);
      hGeo.rotateZ(Math.PI / 2);
      offsets.forEach(([wx, wy, wz]) => {
        const wg = new THREE.Group();
        wg.position.set(wx, wy, wz);
        const tire = new THREE.Mesh(wGeo, wheelMat);
        addToonOutline(tire, 0.06, 0x0f172a);
        const hub = new THREE.Mesh(hGeo, hubMat);
        wg.add(tire, hub);
        grp.add(wg);
        wheels.push(wg);
      });
      return wheels;
    };

    // --- 1. MUSICAL ICE-CREAM VAN (Parked neatly on Central Ave west curb beside Town Park: -9.5, -333) ---
    const icGrp = new THREE.Group();
    icGrp.position.set(-9.5, 0, -333);
    const icBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 5.4), createToonMaterial(0xfef3c7));
    icBody.position.y = 1.45;
    icBody.castShadow = true;
    addToonOutline(icBody, 0.035, 0x1e293b);
    const icStripe = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.75, 5.45), createToonMaterial(0xf472b6));
    icStripe.position.y = 0.95;
    const icWin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 0.16), glassMat);
    icWin.position.set(0, 1.9, 2.72);
    // Giant Rooftop Swirling Soft-Serve Ice-Cream Cone!
    const waffleCone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.35, 10), createToonMaterial(0xd97706));
    waffleCone.rotateX(Math.PI);
    waffleCone.position.set(0, 3.15, 0);
    addToonOutline(waffleCone, 0.05, 0x1e293b);
    const scoop1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), createToonMaterial(0xf9a8d4));
    scoop1.position.set(0, 3.95, 0);
    addToonOutline(scoop1, 0.05, 0x1e293b);
    const scoop2 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), createToonMaterial(0xffffff));
    scoop2.position.set(0, 4.45, 0);
    addToonOutline(scoop2, 0.06, 0x1e293b);
    icGrp.add(icBody, icStripe, icWin, waffleCone, scoop1, scoop2);
    const icWheels = addWheels(icGrp, 0.5, [[-1.35, 0.5, 1.65], [1.35, 0.5, 1.65], [-1.35, 0.5, -1.65], [1.35, 0.5, -1.65]]);
    registerVehicle(icGrp, icWheels, { name: 'ICE-CREAM VAN', maxSpeed: 21.5, hp: 135, turnRate: 2.35, seatY: 1.5, seatZ: 1.4 });

    // --- 2. CHEESE-EXPRESS SPORTS CONVERTIBLE (Parked neatly on High Street south curb: 28, -267) ---
    const spGrp = new THREE.Group();
    spGrp.position.set(28, 0, -267);
    spGrp.rotation.y = Math.PI / 2;
    const spBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.78, 4.8), createToonMaterial(0xef4444));
    spBody.position.y = 0.75;
    spBody.castShadow = true;
    addToonOutline(spBody, 0.035, 0x1e293b);
    const spStripe = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.82, 4.85), createToonMaterial(0xfacc15));
    spStripe.position.y = 0.76;
    const spWind = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.62, 0.14), glassMat);
    spWind.position.set(0, 1.35, 0.85);
    spWind.rotation.x = -0.45;
    addToonOutline(spWind, 0.04, 0x1e293b);
    const spSpoiler = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.65), createToonMaterial(0x1e293b));
    spSpoiler.position.set(0, 1.42, -2.15);
    addToonOutline(spSpoiler, 0.05, 0x0f172a);
    spGrp.add(spBody, spStripe, spWind, spSpoiler);
    const spWheels = addWheels(spGrp, 0.44, [[-1.2, 0.44, 1.45], [1.2, 0.44, 1.45], [-1.2, 0.44, -1.45], [1.2, 0.44, -1.45]]);
    registerVehicle(spGrp, spWheels, { name: 'CHEESE SPORTS CAR', maxSpeed: 33.5, hp: 75, turnRate: 3.1, seatY: 0.95, seatZ: -0.2 });

    // --- 3. ARMORED DAIRY MONSTER TRACTOR (Parked neatly on Maple Avenue south curb: -54, -377) ---
    const trGrp = new THREE.Group();
    trGrp.position.set(-54, 0, -377);
    trGrp.rotation.y = Math.PI / 2;
    const trHood = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 3.0), createToonMaterial(0x16a34a));
    trHood.position.set(0, 1.55, 1.0);
    trHood.castShadow = true;
    addToonOutline(trHood, 0.04, 0x0f172a);
    const trCab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.85, 1.9), createToonMaterial(0xfacc15));
    trCab.position.set(0, 2.2, -1.1);
    trCab.castShadow = true;
    addToonOutline(trCab, 0.04, 0x0f172a);
    const trPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.0, 8), createToonMaterial(0x94a3b8));
    trPipe.position.set(1.15, 2.6, 1.6);
    addToonOutline(trPipe, 0.05, 0x0f172a);
    const trBullbar = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.75, 0.4), createToonMaterial(0x334155));
    trBullbar.position.set(0, 1.1, 2.65);
    addToonOutline(trBullbar, 0.05, 0x0f172a);
    trGrp.add(trHood, trCab, trPipe, trBullbar);
    // Oversized Monster Rear Tires + Sturdy Front Tires!
    const trFrontW = addWheels(trGrp, 0.62, [[-1.35, 0.62, 1.7], [1.35, 0.62, 1.7]]);
    const trRearW = addWheels(trGrp, 1.05, [[-1.5, 1.05, -1.2], [1.5, 1.05, -1.2]]);
    registerVehicle(trGrp, [...trFrontW, ...trRearW], { name: 'DAIRY MONSTER TRACTOR', maxSpeed: 20.0, hp: 185, crashMult: 0.45, turnRate: 2.2, seatY: 1.85, seatZ: -0.9 });

    // --- 4. TWO CRUISING CIVILIAN TOWN SEDANS (Driving cleanly in the RIGHT-HAND LANES around Town!) ---
    const townLoop = [
      { x: -83, z: -270 }, // South-West corner -> drives East in High Street south (right) lane
      { x: 83, z: -270 },  // South-East corner -> drives North in East Ave east (right) lane
      { x: 83, z: -396 },  // North-East corner -> drives West in Maple Ave north (right) lane
      { x: -83, z: -396 }  // North-West corner -> drives South in West Ave west (right) lane
    ];
    [
      { color: 0x38bdf8, startIdx: 1, name: 'TOWN SEDAN' },
      { color: 0xa855f7, startIdx: 3, name: 'TOWN CRUISER' }
    ].forEach(cfg => {
      const startPt = townLoop[cfg.startIdx];
      const cGrp = new THREE.Group();
      cGrp.position.set(startPt.x, 0, startPt.z);
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.82, 4.6), createToonMaterial(cfg.color));
      body.position.y = 0.75;
      body.castShadow = true;
      addToonOutline(body, 0.035, 0x1e293b);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.78, 2.2), createToonMaterial(0xffffff));
      roof.position.set(0, 1.5, -0.15);
      addToonOutline(roof, 0.04, 0x1e293b);
      cGrp.add(body, roof);
      const cWheels = addWheels(cGrp, 0.44, [[-1.15, 0.44, 1.4], [1.15, 0.44, 1.4], [-1.15, 0.44, -1.4], [1.15, 0.44, -1.4]]);
      registerVehicle(cGrp, cWheels, {
        name: cfg.name,
        maxSpeed: 24.5,
        hp: 100,
        turnRate: 2.6,
        seatY: 1.25,
        seatZ: 0.2,
        waypoints: townLoop,
        startIdx: (cfg.startIdx + 1) % townLoop.length
      });
    });
  }

  // =========================================================================
  // 7B. HIDDEN VALUABLES INSIDE ENTERABLE WAREHOUSES, HOUSES & SHOPS
  // =========================================================================
  buildHiddenValuables() {
    const items = [
      { x: -57, z: -16, name: 'GOLDEN CHEESE WEDGE', kind: 'cheese', color: 0xfacc15 },
      { x: 57, z: -4, name: 'DIAMOND MILK BOTTLE', kind: 'bottle', color: 0x38bdf8 },
      { x: -26, z: -308, name: 'DAIRY CAFÉ PIGGY BANK', kind: 'gem', color: 0xf472b6 },
      { x: 26, z: -308, name: 'BARON’S SECRET SAFE', kind: 'safe', color: 0xfbbf24 },
      { x: 48, z: -308, name: 'GOLDEN DAIRY CROWN', kind: 'crown', color: 0xfacc15 },
      { x: -54, z: -410, name: 'DIAMOND MILK BOTTLE', kind: 'bottle', color: 0x38bdf8 },
      { x: -98, z: -358, name: 'GOLDEN CHEESE WEDGE', kind: 'cheese', color: 0xfacc15 },
      { x: 98, z: -348, name: 'PLATINUM MILK CHALICE', kind: 'gem', color: 0xa855f7 }
    ];

    items.forEach((item, idx) => {
      const grp = new THREE.Group();
      grp.position.set(item.x, 0, item.z);

      // Glowing golden floor ring so it sparkles clearly when the roof cuts away!
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.15, 18),
        new THREE.MeshBasicMaterial({ color: item.color, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      ring.rotateX(-Math.PI / 2);
      ring.position.y = 0.18;
      grp.add(ring);

      // Sculpted rotating valuable mesh
      let mesh;
      if (item.kind === 'cheese') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.45, 12, 1, false, 0, Math.PI * 1.65), createToonMaterial(item.color));
      } else if (item.kind === 'bottle') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.05, 10), createToonMaterial(item.color));
      } else if (item.kind === 'safe') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), createToonMaterial(item.color));
      } else if (item.kind === 'crown') {
        mesh = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.18, 8, 14), createToonMaterial(item.color));
        mesh.rotateX(Math.PI / 2);
      } else {
        mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), createToonMaterial(item.color));
      }
      mesh.position.y = 1.25;
      addToonOutline(mesh, 0.06, 0x1e293b);
      grp.add(mesh);

      this.scene.add(grp);
      this.valuables.push({
        group: grp,
        mesh: mesh,
        ring: ring,
        pos: new THREE.Vector3(item.x, 0, item.z),
        name: item.name,
        collected: false,
        phase: idx * 0.9
      });
    });
  }

  // =========================================================================
  // 7C. IN-WORLD NPC MISSION GIVERS, CARRIED LOOT & 3D GOLDEN COMPASS ARROW
  // =========================================================================
  buildMissionNPCs() {
    // 3D Golden Directional Compass Arrow orbiting the penguin's feet whenever a mission is active!
    const arrowGroup = new THREE.Group();
    const arrowCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.05, 4),
      createToonMaterial(0xfacc15)
    );
    arrowCone.rotateX(Math.PI / 2);
    arrowCone.position.set(0, 0.35, 2.2);
    addToonOutline(arrowCone, 0.06, 0x1e293b);
    arrowGroup.add(arrowCone);
    arrowGroup.visible = false;
    this.scene.add(arrowGroup);
    this.compassArrow = arrowGroup;

    const quests = [
      {
        id: 'turbo_float',
        npcName: 'CHEF CRUMB',
        npcPos: new THREE.Vector3(-14, 0, 28),
        itemPos: new THREE.Vector3(57, 0, -18),
        itemName: 'SECRET RECIPE BRIEFCASE',
        itemColor: 0xfacc15,
        prompt: 'CHEF CRUMB: "Bring the Secret Briefcase from East Annex!"',
        rewardText: '⚡ UNLOCKED: TURBO MILK FLOATS!!',
        rewardType: 'turbo'
      },
      {
        id: 'golden_crown',
        npcName: 'SHADY SAL',
        npcPos: new THREE.Vector3(-37, 0, -324),
        itemPos: new THREE.Vector3(-98, 0, -308),
        itemName: 'GOLDEN CHEESE IDOL',
        itemColor: 0xfbbf24,
        prompt: 'SHADY SAL: "Swipe the Golden Cheese Idol from West Ave House!"',
        rewardText: '👑 UNLOCKED: GOLDEN PENGUIN CROWN!!',
        rewardType: 'crown'
      },
      {
        id: 'mega_bottles',
        npcName: 'BAKER LOU',
        npcPos: new THREE.Vector3(16, 0, -296),
        itemPos: new THREE.Vector3(54, 0, -410),
        itemName: 'SUPER-CREAM CANISTER',
        itemColor: 0x38bdf8,
        prompt: 'BAKER LOU: "Fetch the Super-Cream Canister from Maple Ave Shop!"',
        rewardText: '💥 UNLOCKED: MEGA CREAM BOMBS!!',
        rewardType: 'mega_bottles'
      }
    ];

    quests.forEach((q, idx) => {
      // Friendly NPC standing at their post with a glowing drop-off zone & bouncing "!" marker
      const npcGroup = new THREE.Group();
      npcGroup.position.copy(q.npcPos);

      const rig = buildHumanRig(idx === 0 ? 'supervisor' : 'civilian', 0.2 + idx * 0.31);
      npcGroup.add(rig.group);

      // Glowing golden drop-off ring around the NPC
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.8, 2.25, 22),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      ring.rotateX(-Math.PI / 2);
      ring.position.y = 0.06;
      npcGroup.add(ring);

      // Bouncing Golden "!" Exclamation Marker above their head!
      const markerGroup = new THREE.Group();
      markerGroup.position.set(0, 3.15, 0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.72, 0.26), createToonMaterial(0xfacc15));
      bar.position.y = 0.3;
      addToonOutline(bar, 0.08, 0x1e293b);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), createToonMaterial(0xfacc15));
      dot.position.y = -0.22;
      addToonOutline(dot, 0.08, 0x1e293b);
      markerGroup.add(bar, dot);
      npcGroup.add(markerGroup);

      this.scene.add(npcGroup);

      // Quest Item Mesh (visible & glowing once the player accepts the mission!)
      const itemGroup = new THREE.Group();
      itemGroup.position.copy(q.itemPos);
      const itemRing = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.45, 18),
        new THREE.MeshBasicMaterial({ color: q.itemColor, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      itemRing.rotateX(-Math.PI / 2);
      itemRing.position.y = 0.18;
      const itemMesh = new THREE.Mesh(
        q.rewardType === 'mega_bottles'
          ? new THREE.CylinderGeometry(0.38, 0.42, 1.15, 12)
          : new THREE.BoxGeometry(1.1, 0.85, 0.65),
        createToonMaterial(q.itemColor)
      );
      itemMesh.position.y = 1.3;
      addToonOutline(itemMesh, 0.06, 0x1e293b);
      itemGroup.add(itemRing, itemMesh);
      itemGroup.visible = false;
      this.scene.add(itemGroup);

      this.missionNPCs.push({
        ...q,
        npcGroup,
        rigParts: rig.parts,
        ring,
        markerGroup,
        itemGroup,
        itemMesh,
        state: 'available' // 'available' | 'seeking' | 'carrying' | 'completed'
      });
    });
  }

  attachCarriedLoot(color) {
    if (this.carriedLootMesh && this.player && this.player.mesh) {
      this.player.mesh.remove(this.carriedLootMesh);
    }
    const loot = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.65, 0.65),
      createToonMaterial(color)
    );
    loot.position.set(0, 2.05, 0);
    addToonOutline(loot, 0.06, 0x1e293b);
    if (this.player && this.player.mesh) {
      this.player.mesh.add(loot);
    }
    this.carriedLootMesh = loot;
  }

  clearCarriedLoot() {
    if (this.carriedLootMesh && this.player && this.player.mesh) {
      this.player.mesh.remove(this.carriedLootMesh);
      this.carriedLootMesh = null;
    }
  }

  grantMissionReward(m) {
    if (m.rewardType === 'turbo') {
      this.turboUnlocked = true;
      this.milkTrucks.forEach(t => { t.maxSpeed = 31.0; });
    } else if (m.rewardType === 'crown') {
      // Equip a permanent shiny Golden Crown on the penguin's head!
      if (this.player && this.player.body) {
        const crown = new THREE.Group();
        crown.position.set(0, 0.96, 0);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.28, 10), createToonMaterial(0xfacc15));
        addToonOutline(band, 0.06, 0x1e293b);
        crown.add(band);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), createToonMaterial(0xfacc15));
          spike.position.set(Math.cos(a) * 0.32, 0.24, Math.sin(a) * 0.32);
          crown.add(spike);
        }
        this.player.body.add(crown);
      }
    } else if (m.rewardType === 'mega_bottles') {
      this.megaBottlesUnlocked = true;
    }
  }

  // =========================================================================
  // 8. OUTDOOR YARD STAFF (GUARDS & WORKERS)
  // =========================================================================
  spawnYardStaff() {
    this.guards.push(new SecurityGuard(this.scene, -18, 22));
    this.guards.push(new SecurityGuard(this.scene, 24, 18));
    this.guards.push(new SecurityGuard(this.scene, -22, -26));
    this.guards.push(new SecurityGuard(this.scene, 20, -44));

    this.workers.push(new FactoryWorker(this.scene, -6, 30, true));
    this.workers.push(new FactoryWorker(this.scene, 14, 24, false));
    this.workers.push(new FactoryWorker(this.scene, -32, 0, true));
    this.workers.push(new FactoryWorker(this.scene, 32, -14, false));
    this.workers.push(new FactoryWorker(this.scene, 0, -48, true));

    // Cheerful Town Pedestrians strolling the Town Streets & Park Plaza!
    [
      [-37, -322], [-58, -284], [36, -284],
      [-20, -382], [44, -382], [70, -330]
    ].forEach(([tx, tz]) => {
      const ped = new FactoryWorker(this.scene, tx, tz, false);
      // Swap their rig visually to casual civilian town clothes!
      ped.mesh.clear();
      const civRig = buildHumanRig('civilian', Math.random());
      ped.rigParts = civRig.parts;
      ped.mesh.add(civRig.group);
      this.workers.push(ped);
    });
  }

  // =========================================================================
  // 8B. SECURITY ATTACK HELICOPTER (SPAWNS ONCE PLAYER EXITS THE NORTH GATE!)
  // =========================================================================
  spawnAttackHelicopter() {
    if (this.helicopter && this.helicopter.active) return;

    const heliGroup = new THREE.Group();
    heliGroup.position.set(0, 14.0, -45); // Swoops in from over the factory yard!

    const navyMat = createToonMaterial(0x1e293b);
    const limeMat = createToonMaterial(0x84cc16);
    const glassMat = createToonMaterial(0x38bdf8);
    const steelMat = createToonMaterial(0xe2e8f0);
    const darkMat = createToonMaterial(0x0f172a);

    // Main Fuselage Body
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 6.2), navyMat);
    fuselage.castShadow = true;
    addToonOutline(fuselage, 0.035, 0x0f172a);
    heliGroup.add(fuselage);

    // High-Vis Security Stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.55, 6.3), limeMat);
    stripe.position.y = -0.25;
    heliGroup.add(stripe);

    // Tinted Armored Cockpit Nose
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1.35, 12, 10), glassMat);
    cockpit.scale.set(0.95, 0.8, 1.3);
    cockpit.position.set(0, -0.1, 3.0);
    addToonOutline(cockpit, 0.04, 0x0f172a);
    heliGroup.add(cockpit);

    // Tail Boom & Vertical Stabilizer Fin
    const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 5.4), navyMat);
    tailBoom.position.set(0, 0.35, -5.4);
    addToonOutline(tailBoom, 0.04, 0x0f172a);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.0, 1.2), limeMat);
    tailFin.position.set(0, 1.2, -7.8);
    addToonOutline(tailFin, 0.05, 0x0f172a);
    heliGroup.add(tailBoom, tailFin);

    // Twin Side-Mounted Pressurized Milk Canister Rocket Pods!
    [-1.85, 1.85].forEach(px => {
      const stubWing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.25, 1.4), navyMat);
      stubWing.position.set(px * 0.75, -0.2, 0.4);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 2.1, 10), steelMat);
      pod.rotateX(Math.PI / 2);
      pod.position.set(px, -0.35, 0.7);
      addToonOutline(pod, 0.05, 0x0f172a);
      heliGroup.add(stubWing, pod);
    });

    // Landing Skids
    [-1.1, 1.1].forEach(sx => {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.8, 8), darkMat);
      skid.rotateX(Math.PI / 2);
      skid.position.set(sx, -1.75, 0.4);
      heliGroup.add(skid);
    });

    // Fast-Spinning 4-Blade Main Rotor
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0, 1.65, 0.2);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.65, 8), darkMat);
    mast.position.y = -0.3;
    mainRotor.add(mast);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.08, 0.45), darkMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 11.5), darkMat);
    mainRotor.add(blade1, blade2);
    heliGroup.add(mainRotor);

    // Spinning Tail Rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.32, 1.2, -7.8);
    const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.25), darkMat);
    tailRotor.add(tBlade);
    heliGroup.add(tailRotor);

    this.scene.add(heliGroup);

    // Dark Ground Shadow Disc directly under the Helicopter for easy tracking
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.8, 18),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.35 })
    );
    shadowDisc.rotateX(-Math.PI / 2);
    shadowDisc.position.set(0, 0.05, -45);
    this.scene.add(shadowDisc);

    this.helicopter = {
      active: true,
      isCrashing: false,
      isDestroyed: false,
      hits: 0,
      maxHits: 5,
      smokeTimer: 0,
      crashVel: new THREE.Vector3(),
      mesh: heliGroup,
      mainRotor: mainRotor,
      tailRotor: tailRotor,
      shadow: shadowDisc,
      orbitAngle: 0,
      fireTimer: 1.5,
      podSide: 1
    };

    sound.playWhistle();
    sound.playRumble();
    gameState.addChaos(300, "🚨 SECURITY ATTACK HELICOPTER INBOUND!!");
    if (this.hud) {
      this.hud.updateYardMission('🚁 THROW MILK BOTTLES AT THE HELICOPTER! (0/5)', true);
    }
    if (this.onPopup && this.player && this.player.mesh) {
      this.onPopup(this.player.mesh.position, "🚨 HELICOPTER! PRESS SPACE TO FIRE MILK BOTTLES UP!", '#ef4444');
    }
  }

  hitHelicopter(hitPos) {
    const heli = this.helicopter;
    if (!heli || !heli.active || heli.isCrashing || heli.isDestroyed) return;

    heli.hits++;
    sound.playGlassShatter();
    sound.playMetalClang();
    spawnMilkSplash(hitPos, 18);
    spawnSparks(hitPos, 20);

    if (heli.hits >= heli.maxHits) {
      // 5th Hit: KNOCK THE HELICOPTER OUT OF THE AIR!!
      heli.isCrashing = true;
      heli.crashVel.set((Math.random() - 0.5) * 12, -2.0, (Math.random() - 0.5) * 12);
      sound.playExplosion();
      sound.playRumble();
      spawnFire(heli.mesh.position, 35);
      gameState.addChaos(1000, "🚁 ATTACK HELICOPTER SHOT DOWN WITH MILK!!");
      if (this.hud) {
        this.hud.updateYardMission('🏆 CHOPPER DOWN!! CRUISE INTO TOWN STREET!', true);
      }
      if (this.onPopup) {
        this.onPopup(heli.mesh.position, "🚁 CHOPPER GOING DOWN!!", '#22c55e');
      }
    } else {
      gameState.addChaos(150, `HELICOPTER MILKED! (${heli.hits}/${heli.maxHits})`);
      if (this.hud) {
        this.hud.updateYardMission(`🚁 THROW MILK BOTTLES AT THE HELICOPTER! (${heli.hits}/${heli.maxHits})`, true);
      }
      if (this.onPopup) {
        this.onPopup(heli.mesh.position, `CHOPPER HIT! (${heli.hits}/${heli.maxHits})`, '#38bdf8');
      }
    }
  }

  fireMilkCanister() {
    const heli = this.helicopter;
    if (!heli || !this.player || !this.player.mesh) return;

    heli.podSide = -heli.podSide;
    const targetPos = this.player.mesh.position.clone();
    // Lead the target slightly if driving fast!
    if (this.activeTruck) {
      const rotY = this.activeTruck.mesh.rotation.y;
      targetPos.x += Math.sin(rotY) * this.activeTruck.speed * 0.45;
      targetPos.z += Math.cos(rotY) * this.activeTruck.speed * 0.45;
    }
    // Slight scatter so dodging feels fair and thrilling
    targetPos.x += (Math.random() - 0.5) * 4.0;
    targetPos.z += (Math.random() - 0.5) * 4.0;
    targetPos.y = 0.06;

    // Glowing Red/White Ground Target Reticle
    const reticle = new THREE.Group();
    reticle.position.copy(targetPos);
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.2, 20),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    outerRing.rotateX(-Math.PI / 2);
    const innerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.8, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.75 })
    );
    innerDot.rotateX(-Math.PI / 2);
    innerDot.position.y = 0.01;
    reticle.add(outerRing, innerDot);
    this.scene.add(reticle);

    // Pressurized Silver & Blue Milk Canister Projectile
    const canisterGroup = new THREE.Group();
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.5, 12),
      createToonMaterial(0xe2e8f0)
    );
    addToonOutline(tank, 0.05, 0x0f172a);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.45, 12),
      createToonMaterial(0xef4444)
    );
    const nozzle = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.45, 12),
      createToonMaterial(0x38bdf8)
    );
    nozzle.position.y = 0.95;
    canisterGroup.add(tank, band, nozzle);

    const startPos = heli.mesh.position.clone().add(new THREE.Vector3(heli.podSide * 1.8, -0.5, 0));
    canisterGroup.position.copy(startPos);
    this.scene.add(canisterGroup);

    sound.playSteamHiss();

    this.canisters.push({
      mesh: canisterGroup,
      reticle: reticle,
      start: startPos,
      target: targetPos,
      progress: 0,
      flightDuration: 1.05
    });
  }

  detonateMilkCanister(c) {
    const pos = c.target.clone();
    sound.playExplosion();
    sound.playGlassShatter();
    spawnFire(pos.clone().setY(1.2), 30);
    spawnMilkSplash(pos.clone().setY(1.0), 32);
    spawnSparks(pos.clone().setY(1.4), 22);

    // Huge comic milk splat left by the pressurized canister explosion!
    const splat = new THREE.Group();
    splat.position.set(pos.x, 0.04, pos.z);
    const r = 3.2;
    const rim = new THREE.Mesh(new THREE.CircleGeometry(r + 0.16, 16), new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    rim.rotateX(-Math.PI / 2);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    fill.rotateX(-Math.PI / 2);
    fill.position.y = 0.01;
    splat.add(rim, fill);
    this.scene.add(splat);

    this.surfaceRegions.push({
      type: SURFACES.SKIM_MILK,
      minX: pos.x - r,
      maxX: pos.x + r,
      minZ: pos.z - r,
      maxZ: pos.z + r
    });

    // Check hit on Player's Milk Float or On-Foot Penguin!
    if (this.activeTruck) {
      const dist = this.activeTruck.mesh.position.distanceTo(pos);
      if (dist < 6.0) {
        this.damageMilkTruck(this.activeTruck, 35, 'CANISTER HIT!');
        // Rock the truck slightly from blast wave
        this.activeTruck.speed *= 0.65;
      }
    } else if (this.player && this.player.mesh && !this.ejectState) {
      const dist = this.player.mesh.position.distanceTo(pos);
      if (dist < 4.8 && this.player.breakoutTimer <= 0) {
        const push = this.player.mesh.position.clone().sub(pos).setY(0);
        if (push.lengthSq() < 0.01) push.set(1, 0, 0);
        push.normalize().multiplyScalar(22.0);
        this.player.velocity.copy(push);
        this.player.isSliding = true;
        sound.playSquawk();
        if (this.onPopup) this.onPopup(this.player.mesh.position, "BLASTED BY MILK CANISTER!!", '#ef4444');
      }
    }

    // Canister explosions also knock down any nearby guards/workers!
    this.guards.forEach(g => {
      if (g.mesh.position.distanceTo(pos) < 5.5 && g.state !== 'slipped') {
        const push = g.mesh.position.clone().sub(pos).setY(0).normalize().multiplyScalar(16);
        g.slip(push);
      }
    });
    this.workers.forEach(w => {
      if (w.mesh.position.distanceTo(pos) < 5.5 && w.state !== 'slipped') {
        const push = w.mesh.position.clone().sub(pos).setY(0).normalize().multiplyScalar(14);
        w.slip(push);
      }
    });
  }

  updateHelicopter(dt) {
    const heli = this.helicopter;
    if (!heli || !this.player || !this.player.mesh) return;

    // Wrecked helicopter emits lingering smoke on the ground
    if (heli.isDestroyed) {
      heli.smokeTimer += dt;
      if (heli.smokeTimer >= 0.35) {
        heli.smokeTimer = 0;
        spawnCartoonPuff(heli.mesh.position.clone().setY(1.8), 2);
      }
      return;
    }

    // Crashing Spiral Out of the Sky!
    if (heli.isCrashing) {
      heli.mainRotor.rotation.y += dt * 10.0;
      heli.mesh.rotation.y += dt * 9.5;
      heli.mesh.rotation.x += dt * 2.2;
      heli.mesh.rotation.z += dt * 3.0;
      heli.crashVel.y -= 14.0 * dt;
      heli.mesh.position.addScaledVector(heli.crashVel, dt);
      heli.shadow.position.set(heli.mesh.position.x, 0.05, heli.mesh.position.z);

      heli.smokeTimer += dt;
      if (heli.smokeTimer >= 0.08) {
        heli.smokeTimer = 0;
        spawnFire(heli.mesh.position, 5);
        spawnCartoonPuff(heli.mesh.position, 1);
      }

      if (heli.mesh.position.y <= 1.2) {
        // Crash Impact Explosion!
        heli.mesh.position.y = 1.0;
        heli.isCrashing = false;
        heli.isDestroyed = true;
        heli.active = false;
        heli.shadow.visible = false;

        sound.playExplosion();
        sound.playRumble();
        spawnFire(heli.mesh.position, 45);
        spawnMilkSplash(heli.mesh.position, 40);
        spawnSparks(heli.mesh.position, 35);

        const charredMat = createToonMaterial(0x1e293b);
        heli.mesh.traverse(child => {
          if (child.isMesh && child.material && child.material.side !== THREE.BackSide) {
            child.material = charredMat;
          }
        });
      }
      return;
    }

    if (!heli.active) return;

    // Spin main & tail rotors fast
    heli.mainRotor.rotation.y += dt * 26.0;
    heli.tailRotor.rotation.x += dt * 32.0;

    // Trail smoke if damaged (3+ hits)
    if (heli.hits >= 3) {
      heli.smokeTimer += dt;
      if (heli.smokeTimer >= 0.14) {
        heli.smokeTimer = 0;
        spawnCartoonPuff(heli.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)), 1);
        if (heli.hits >= 4) spawnFire(heli.mesh.position, 2);
      }
    }

    // Orbit & pursue the player smoothly
    heli.orbitAngle += dt * 0.65;
    const pPos = this.player.mesh.position;
    const desiredX = pPos.x + Math.cos(heli.orbitAngle) * 14.0;
    const desiredZ = pPos.z + Math.sin(heli.orbitAngle) * 14.0 + 4.0;
    const desiredY = 12.5 + Math.sin(Date.now() * 0.003) * 0.7;

    const prevX = heli.mesh.position.x;

    heli.mesh.position.x = THREE.MathUtils.lerp(heli.mesh.position.x, desiredX, dt * 1.9);
    heli.mesh.position.z = THREE.MathUtils.lerp(heli.mesh.position.z, desiredZ, dt * 1.9);
    heli.mesh.position.y = THREE.MathUtils.lerp(heli.mesh.position.y, desiredY, dt * 2.5);

    // Face toward the player and bank slightly into motion
    const dx = pPos.x - heli.mesh.position.x;
    const dz = pPos.z - heli.mesh.position.z;
    const targetYaw = Math.atan2(dx, dz);
    heli.mesh.rotation.y = targetYaw;
    heli.mesh.rotation.x = 0.16; // Aggressive forward gunship pitch
    heli.mesh.rotation.z = Math.max(-0.25, Math.min(0.25, (prevX - heli.mesh.position.x) * 0.8));

    // Keep ground shadow directly beneath the helicopter
    heli.shadow.position.set(heli.mesh.position.x, 0.05, heli.mesh.position.z);

    // Fire exploding Pressurized Milk Canisters every ~2.2 seconds!
    heli.fireTimer -= dt;
    if (heli.fireTimer <= 0) {
      heli.fireTimer = 2.15;
      this.fireMilkCanister();
    }
  }

  // =========================================================================
  // 8C. TOWN POLICE CAR CHASE SYSTEM (SPAWNS ONCE YOU ENTER TOWN STREETS!)
  // =========================================================================
  spawnPoliceWave() {
    this.policeSpawned = true;
    const spawns = [
      { x: -76, z: -278, rotY: Math.PI / 2 },
      { x: 76, z: -278, rotY: -Math.PI / 2 },
      { x: 0, z: -388, rotY: 0 }
    ];

    spawns.forEach(sp => {
      this.createPoliceCar(sp.x, sp.z, sp.rotY);
    });

    sound.playWhistle();
    sound.playWhistle();
    gameState.addChaos(250, "🚓 POLICE CARS ON YOUR TAIL!!");
    if (this.hud) {
      this.hud.updateYardMission('🚓 OUTRUN & MILK-BOMB THE POLICE CARS!', true);
    }
    if (this.onPopup && this.player && this.player.mesh) {
      this.onPopup(this.player.mesh.position, "🚓 POLICE CHASE!! THROW MILK BOTTLES AT THEM!", '#3b82f6');
    }
  }

  createPoliceCar(x, z, rotY = 0) {
    const carGroup = new THREE.Group();
    carGroup.position.set(x, 0, z);
    carGroup.rotation.y = rotY;

    const navyMat = createToonMaterial(0x0f172a);
    const whiteMat = createToonMaterial(0xffffff);
    const glassMat = createToonMaterial(0x38bdf8);
    const wheelMat = createToonMaterial(0x1e293b);
    const blueLightMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    // Lower cruiser body
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.82, 4.9), navyMat);
    lowerBody.position.set(0, 0.78, 0);
    lowerBody.castShadow = true;
    addToonOutline(lowerBody, 0.035, 0x0f172a);

    // Classic white police side doors
    const doors = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.76, 2.3), whiteMat);
    doors.position.set(0, 0.8, -0.1);
    addToonOutline(doors, 0.03, 0x0f172a);

    // Upper greenhouse cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.82, 2.3), whiteMat);
    cabin.position.set(0, 1.56, -0.2);
    cabin.castShadow = true;
    addToonOutline(cabin, 0.04, 0x0f172a);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 2.36), glassMat);
    windshield.position.set(0, 1.56, -0.2);

    // Front steel push bullbar
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.25), createToonMaterial(0x475569));
    bullbar.position.set(0, 0.65, 2.55);
    addToonOutline(bullbar, 0.05, 0x0f172a);

    // Flashing Red & Blue Rooftop Lightbar!
    const lightBase = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.35), wheelMat);
    lightBase.position.set(0, 2.02, -0.1);
    const redLight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.32), redLightMat);
    redLight.position.set(-0.34, 2.16, -0.1);
    const blueLight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.32), blueLightMat);
    blueLight.position.set(0.34, 2.16, -0.1);

    // 4 Rotating Wheels
    const wheels = [];
    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.32, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    [[-1.18, 1.45], [1.18, 1.45], [-1.18, -1.45], [1.18, -1.45]].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.45, wz);
      addToonOutline(w, 0.06, 0x0f172a);
      carGroup.add(w);
      wheels.push(w);
    });

    carGroup.add(lowerBody, doors, cabin, windshield, bullbar, lightBase, redLight, blueLight);
    this.scene.add(carGroup);

    const carData = {
      mesh: carGroup,
      wheels: wheels,
      redLight: redLight,
      blueLight: blueLight,
      speed: 0,
      maxSpeed: 16.5 + Math.random() * 2.2,
      hp: 3,
      spinTimer: 0,
      ramCooldown: 0,
      sirenTimer: 2.0 + Math.random() * 2.5,
      smokeTimer: 0,
      isDestroyed: false
    };

    this.policeCars.push(carData);
    return carData;
  }

  hitPoliceCar(car, impactPos) {
    if (car.isDestroyed) return;
    car.hp -= this.megaBottlesUnlocked ? 2 : 1;
    const hitsLanded = Math.min(3, 3 - car.hp);
    car.spinTimer = 4.0;
    car.speed = 0;

    sound.playGlassShatter();
    sound.playMetalClang();
    spawnMilkSplash(impactPos || car.mesh.position, 20);
    spawnSparks(car.mesh.position.clone().setY(1.4), 20);

    if (car.hp <= 0) {
      // 3rd Hit: BLOW UP THE POLICE CAR IN A MASSIVE EXPLOSION!!
      car.isDestroyed = true;
      car.redLight.visible = false;
      car.blueLight.visible = false;
      sound.playExplosion();
      sound.playRumble();
      gameState.triggerShake(0.65);
      spawnFire(car.mesh.position.clone().setY(1.6), 42);
      spawnMilkSplash(car.mesh.position.clone().setY(1.4), 35);
      spawnSparks(car.mesh.position.clone().setY(1.8), 32);

      const charredMat = createToonMaterial(0x1e293b);
      car.mesh.traverse(child => {
        if (child.isMesh && child.material && child.material.side !== THREE.BackSide) {
          child.material = charredMat;
        }
      });
      // Dramatic cartoon blast pop & flip onto its side!
      car.mesh.position.y = 0.6;
      car.mesh.rotation.z = 0.55;
      car.mesh.rotation.x = 0.18;
      gameState.addChaos(500, "🚓💥 POLICE CAR BLOWN UP!!");
      if (this.onPopup) this.onPopup(car.mesh.position, "🚓💥 POLICE CAR BLOWN UP!!", '#22c55e');
    } else {
      gameState.addChaos(200, `🚓 POLICE CAR HIT! (${hitsLanded}/3)`);
      if (this.onPopup) this.onPopup(car.mesh.position, `POLICE HIT! (${hitsLanded}/3)`, '#38bdf8');
    }
  }

  updatePoliceCars(dt) {
    if (!this.policeSpawned || !this.player || !this.player.mesh) return;

    const pPos = this.player.mesh.position;
    const flash = Math.floor(Date.now() / 140) % 2 === 0;
    let activeCount = 0;

    for (let i = 0; i < this.policeCars.length; i++) {
      const car = this.policeCars[i];

      if (car.isDestroyed) {
        car.smokeTimer += dt;
        if (car.smokeTimer >= 0.4) {
          car.smokeTimer = 0;
          spawnCartoonPuff(car.mesh.position.clone().setY(1.6), 1);
        }
        continue;
      }

      activeCount++;
      if (car.ramCooldown > 0) car.ramCooldown -= dt;

      // Alternate flashing red/blue rooftop siren lights!
      car.redLight.scale.setScalar(flash ? 1.25 : 0.75);
      car.blueLight.scale.setScalar(flash ? 0.75 : 1.25);

      if (car.spinTimer > 0) {
        car.spinTimer -= dt;
        car.mesh.rotation.y += dt * 10.5;
        continue;
      }

      // Steer & chase toward player
      const dx = pPos.x - car.mesh.position.x;
      const dz = pPos.z - car.mesh.position.z;
      const dist = Math.hypot(dx, dz);

      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - car.mesh.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      car.mesh.rotation.y += diff * Math.min(1.0, dt * 3.4);

      car.speed = THREE.MathUtils.lerp(car.speed, car.maxSpeed, dt * 3.0);

      const rotY = car.mesh.rotation.y;
      const nextX = car.mesh.position.x + Math.sin(rotY) * car.speed * dt;
      const nextZ = car.mesh.position.z + Math.cos(rotY) * car.speed * dt;
      const col = resolveCollision(car.mesh.position, nextX, nextZ, 1.85);
      if (col.hit) {
        // Steer around buildings cleanly when clipped
        car.mesh.rotation.y += (diff >= 0 ? 1 : -1) * dt * 5.0;
        car.speed *= 0.6;
      }

      car.wheels.forEach(w => { w.rotation.x += car.speed * dt * 1.6; });

      // Periodic siren whistle when closing in
      car.sirenTimer -= dt;
      if (car.sirenTimer <= 0 && dist < 42) {
        car.sirenTimer = 4.5 + Math.random() * 2.5;
        sound.playWhistle();
      }

      // Ram collision with Player's Milk Float or On-Foot Penguin
      if (car.ramCooldown <= 0) {
        if (this.activeTruck) {
          const tDist = car.mesh.position.distanceTo(this.activeTruck.mesh.position);
          if (tDist < 3.9) {
            car.ramCooldown = 1.2;
            car.speed = -6.0;
            this.damageMilkTruck(this.activeTruck, 18, 'POLICE RAM!');
          }
        } else if (!this.ejectState && dist < 3.0 && this.player.breakoutTimer <= 0) {
          car.ramCooldown = 1.4;
          const push = pPos.clone().sub(car.mesh.position).setY(0).normalize().multiplyScalar(18.0);
          this.player.velocity.copy(push);
          this.player.isSliding = true;
          sound.playMetalClang();
          sound.playSquawk();
          if (this.onPopup) this.onPopup(pPos, "🚓 POLICE BUMP!!", '#3b82f6');
        }
      }
    }

    // Spawn a fresh wave of reinforcement police cars if you wrecked them all!
    if (activeCount === 0) {
      this.policeReinforceTimer += dt;
      if (this.policeReinforceTimer >= 5.5) {
        this.policeReinforceTimer = 0;
        this.spawnPoliceWave();
      }
    }
  }

  // =========================================================================
  // 8D. DAIRY BARON BOSS SHOWDOWN (ARMORED CHEESE-CANNON MEGA-TANK!)
  // =========================================================================
  spawnDairyBaronBoss() {
    if (this.boss) return;

    const tankGroup = new THREE.Group();
    tankGroup.position.set(0, 0, -388);

    const armorMat = createToonMaterial(0x1e293b);
    const goldMat = createToonMaterial(0xfacc15);
    const cheeseMat = createToonMaterial(0xfbbf24);
    const treadMat = createToonMaterial(0x0f172a);
    const redMat = createToonMaterial(0xef4444);

    // Armored Hull + Twin Tank Treads
    const hull = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.2, 8.6), armorMat);
    hull.position.y = 1.6;
    hull.castShadow = true;
    addToonOutline(hull, 0.03, 0x0f172a);
    tankGroup.add(hull);

    [-3.7, 3.7].forEach(tx => {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 9.2), treadMat);
      tread.position.set(tx, 0.75, 0);
      addToonOutline(tread, 0.04, 0x0f172a);
      tankGroup.add(tread);
    });

    // Golden Cow-Horn Front Battering Bumper
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.85, 0.8), goldMat);
    bumper.position.set(0, 1.1, 4.5);
    addToonOutline(bumper, 0.04, 0x1e293b);
    tankGroup.add(bumper);

    // Rotating Giant Golden Cheese Turret + Cannon Barrel + Dairy Baron Top Hat!
    const turret = new THREE.Group();
    turret.position.set(0, 2.8, 0);

    const dome = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 1.8, 16), cheeseMat);
    dome.position.y = 0.9;
    dome.castShadow = true;
    addToonOutline(dome, 0.04, 0x1e293b);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 5.4, 12), armorMat);
    barrel.rotateX(Math.PI / 2);
    barrel.position.set(0, 1.0, 3.6);
    addToonOutline(barrel, 0.04, 0x0f172a);

    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.6, 12), redMat);
    muzzle.rotateX(Math.PI / 2);
    muzzle.position.set(0, 1.0, 6.2);
    addToonOutline(muzzle, 0.05, 0x0f172a);

    // Dairy Baron's Giant Golden Top Hat peeking out of the turret hatch!
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.14, 14), goldMat);
    hatBrim.position.y = 1.95;
    const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.65, 1.15, 14), armorMat);
    hatTop.position.y = 2.55;
    addToonOutline(hatTop, 0.05, 0x0f172a);
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.25, 14), redMat);
    hatBand.position.y = 2.18;

    turret.add(dome, barrel, muzzle, hatBrim, hatTop, hatBand);
    tankGroup.add(turret);
    this.scene.add(tankGroup);

    this.boss = {
      active: true,
      isDestroyed: false,
      hp: 10,
      maxHp: 10,
      mesh: tankGroup,
      turret: turret,
      fireTimer: 1.8,
      patrolDir: 1,
      smokeTimer: 0
    };

    sound.playRumble();
    sound.playWhistle();
    gameState.triggerShake(0.6);
    gameState.addChaos(400, "🧀 BOSS SHOWDOWN: DAIRY BARON MEGA-TANK!!");
    if (this.hud) {
      this.hud.updateBossHP(10, 10, true);
      this.hud.updateYardMission('🧀 BOMBARD THE DAIRY BARON MEGA-TANK WITH MILK BOTTLES!', true);
    }
    if (this.onPopup && this.player && this.player.mesh) {
      this.onPopup(this.player.mesh.position, "🧀 DAIRY BARON BOSS ARRIVED ON MAPLE AVE!!", '#facc15');
    }
  }

  hitDairyBaronBoss(hitPos) {
    const b = this.boss;
    if (!b || !b.active || b.isDestroyed) return;

    const dmg = this.megaBottlesUnlocked ? 2 : 1;
    b.hp = Math.max(0, b.hp - dmg);
    sound.playGlassShatter();
    sound.playMetalClang();
    spawnMilkSplash(hitPos, 24);
    spawnSparks(hitPos, 25);
    gameState.triggerShake(0.28);

    if (this.hud) this.hud.updateBossHP(b.hp, b.maxHp, true);

    if (b.hp <= 0) {
      b.isDestroyed = true;
      b.active = false;
      sound.playExplosion();
      sound.playRumble();
      sound.playGateOpen();
      gameState.triggerShake(1.1);
      spawnFire(b.mesh.position.clone().setY(2.5), 60);
      spawnMilkSplash(b.mesh.position.clone().setY(2.2), 55);
      spawnSparks(b.mesh.position.clone().setY(3.0), 45);

      const charredMat = createToonMaterial(0x1e293b);
      b.mesh.traverse(child => {
        if (child.isMesh && child.material && child.material.side !== THREE.BackSide) {
          child.material = charredMat;
        }
      });
      b.mesh.rotation.z = 0.32;
      b.turret.rotation.x = -0.35;

      gameState.addChaos(2500, "🏆 DAIRY BARON DEFEATED!! LACTOCORP TOWN IS YOURS!!");
      if (this.hud) {
        this.hud.updateBossHP(0, b.maxHp, false);
        this.hud.updateYardMission('🏆 VICTORY! DAIRY BARON DEFEATED! FREE ROAM CHAOS!', true);
      }
      if (this.onPopup) {
        this.onPopup(b.mesh.position.clone().setY(4.0), "🏆 DAIRY BARON DEFEATED!! +2500!", '#22c55e');
      }
    } else {
      gameState.addChaos(180, `🧀 MEGA-TANK HIT! (${b.hp}/${b.maxHp} HP)`);
      if (this.onPopup) this.onPopup(b.mesh.position.clone().setY(3.8), `BOSS HIT! (${b.hp}/${b.maxHp})`, '#facc15');
    }
  }

  updateDairyBaronBoss(dt) {
    const b = this.boss;
    if (!b || !this.player || !this.player.mesh) return;

    if (b.isDestroyed) {
      b.smokeTimer += dt;
      if (b.smokeTimer >= 0.3) {
        b.smokeTimer = 0;
        spawnCartoonPuff(b.mesh.position.clone().setY(2.8), 2);
      }
      return;
    }

    // Patrol back and forth along Maple Avenue (x: -72 to +72, z = -388)
    b.mesh.position.x += b.patrolDir * 8.5 * dt;
    if (b.mesh.position.x > 68) b.patrolDir = -1;
    if (b.mesh.position.x < -68) b.patrolDir = 1;

    // Swivel turret directly at the player
    const pPos = this.player.mesh.position;
    const dx = pPos.x - b.mesh.position.x;
    const dz = pPos.z - b.mesh.position.z;
    b.turret.rotation.y = Math.atan2(dx, dz);

    // Smoke when below half HP
    if (b.hp <= 5) {
      b.smokeTimer += dt;
      if (b.smokeTimer >= 0.16) {
        b.smokeTimer = 0;
        spawnCartoonPuff(b.mesh.position.clone().setY(3.5), 1);
        if (b.hp <= 3) spawnFire(b.mesh.position.clone().setY(3.2), 2);
      }
    }

    // Fire Giant Rolling Cheese Wheels every ~2.3 seconds!
    b.fireTimer -= dt;
    if (b.fireTimer <= 0 && Math.hypot(dx, dz) < 90) {
      b.fireTimer = 2.3;
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.5, 0.9, 14),
        createToonMaterial(0xfbbf24)
      );
      wheel.rotateZ(Math.PI / 2);
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      wheel.position.copy(b.mesh.position).addScaledVector(dir, 5.5).setY(1.5);
      wheel.rotation.y = Math.atan2(dir.x, dir.z);
      addToonOutline(wheel, 0.05, 0x1e293b);
      this.scene.add(wheel);

      sound.playExplosion();
      spawnSparks(wheel.position, 14);
      this.bossWheels.push({ mesh: wheel, vel: dir.multiplyScalar(25.0), life: 4.5 });
    }

    // Update Rolling Cheese Wheel Projectiles
    for (let i = this.bossWheels.length - 1; i >= 0; i--) {
      const w = this.bossWheels[i];
      w.life -= dt;
      w.mesh.position.addScaledVector(w.vel, dt);
      w.mesh.rotation.x += dt * 10.0;

      let hit = w.life <= 0;
      if (!hit && this.activeTruck && !this.activeTruck.isAirborne) {
        if (this.activeTruck.mesh.position.distanceTo(w.mesh.position) < 3.6) {
          hit = true;
          this.damageMilkTruck(this.activeTruck, 28, 'CHEESE CANNON!');
        }
      } else if (!hit && !this.activeTruck && !this.ejectState && this.player.mesh.position.distanceTo(w.mesh.position) < 2.8) {
        hit = true;
        this.player.velocity.copy(w.vel.clone().setY(0));
        this.player.isSliding = true;
        sound.playSquawk();
        if (this.onPopup) this.onPopup(this.player.mesh.position, "CHEESE WHEEL SMASH!!", '#facc15');
      }

      if (hit) {
        sound.playExplosion();
        spawnMilkSplash(w.mesh.position, 18);
        spawnFire(w.mesh.position, 14);
        this.scene.remove(w.mesh);
        this.bossWheels.splice(i, 1);
      }
    }
  }

  // =========================================================================
  // 9. FRAME UPDATE LOOP (DRIVING, THROWING BOTTLES, FORKLIFTS, HELICOPTER)
  // =========================================================================
  update(dt) {
    if (this.interactCooldown > 0) this.interactCooldown -= dt;
    if (this.throwCooldown > 0) this.throwCooldown -= dt;

    // 1. Continuous cartoon smoke billowing from the blown-up factory roof!
    this.smokeTimer += dt;
    if (this.smokeTimer >= 0.35) {
      this.smokeTimer = 0;
      spawnCartoonPuff(new THREE.Vector3(-14 + (Math.random() - 0.5) * 5, 13.0, 56 + (Math.random() - 0.5) * 3), 2);
    }

    // 1A. Drift overhead cartoon clouds + splash Town Park Fountain water droplets!
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].mesh.position.x += this.clouds[i].speed * dt;
      if (this.clouds[i].mesh.position.x > 140) this.clouds[i].mesh.position.x = -140;
    }
    this.fountainTimer += dt;
    if (this.fountainTimer >= 0.25) {
      this.fountainTimer = 0;
      if (this.player && this.player.mesh && this.player.mesh.position.z < -250) {
        spawnFoamJet(new THREE.Vector3(-37, 3.6, -333), new THREE.Vector3(0, 1, 0), 2);
      }
    }

    // 1B. Pulse active Gate Generator beacons
    this.generators.forEach(gen => {
      if (!gen.destroyed && gen.beacon) {
        const s = 1.0 + Math.sin(Date.now() * 0.01) * 0.25;
        gen.beacon.scale.setScalar(s);
      }
    });

    // 1C. Milk Float & Town Vehicle damage cooldowns + smoke/fire + cruising civilian traffic loop!
    this.milkTrucks.forEach(t => {
      if (t.damageCooldown > 0) t.damageCooldown -= dt;
      if (t.isDestroyed || t.hp <= 65) {
        t.smokeTimer += dt;
        const interval = t.isDestroyed ? 0.35 : (t.hp <= 35 ? 0.14 : 0.28);
        if (t.smokeTimer >= interval) {
          t.smokeTimer = 0;
          const hoodPos = t.mesh.position.clone().setY(2.2);
          spawnCartoonPuff(hoodPos, 1);
          if (!t.isDestroyed && t.hp <= 35) {
            spawnFire(hoodPos, 3);
          }
        }
      }

      // Autonomous Town Traffic Loop for civilian sedans when not driven or destroyed!
      if (t.trafficWaypoints && !t.isDriven && !t.isDestroyed) {
        const wp = t.trafficWaypoints[t.trafficIdx];
        const dx = wp.x - t.mesh.position.x;
        const dz = wp.z - t.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.2) {
          t.trafficIdx = (t.trafficIdx + 1) % t.trafficWaypoints.length;
        } else {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - t.mesh.rotation.y;
          while (diff < -Math.PI) diff += Math.PI * 2;
          while (diff > Math.PI) diff -= Math.PI * 2;
          t.mesh.rotation.y += diff * Math.min(1.0, dt * 4.5);
          const fwdX = Math.sin(t.mesh.rotation.y);
          const fwdZ = Math.cos(t.mesh.rotation.y);
          t.mesh.position.x += fwdX * 11.0 * dt;
          t.mesh.position.z += fwdZ * 11.0 * dt;
          t.wheels.forEach(w => { w.rotation.x += 11.0 * dt * 1.4; });
          if (t.collider) t.collider.pos = t.mesh.position;
        }
      }
    });

    // 1D. Ejection Airborne Arc if penguin was just thrown out of an exploding Milk Float!
    if (this.ejectState && this.player && this.player.mesh) {
      this.ejectState.timer -= dt;
      const t = Math.min(1, 1.0 - this.ejectState.timer / this.ejectState.duration);
      this.player.mesh.position.x = THREE.MathUtils.lerp(this.ejectState.start.x, this.ejectState.end.x, t);
      this.player.mesh.position.z = THREE.MathUtils.lerp(this.ejectState.start.z, this.ejectState.end.z, t);
      this.player.mesh.position.y = Math.sin(t * Math.PI) * 6.5;
      this.player.mesh.rotation.x = t * Math.PI * 4;
      if (this.ejectState.timer <= 0) {
        this.player.mesh.position.y = 0;
        this.player.mesh.rotation.x = 0;
        this.ejectState = null;
        spawnMilkSplash(this.player.mesh.position, 14);
      }
    }

    // 1E. Trigger Security Attack Helicopter the moment the player passes outside the North Exit Gate!
    if (this.exitGateOpen && !this.helicopter && this.player && this.player.mesh && this.player.mesh.position.z < -72) {
      this.spawnAttackHelicopter();
    }

    // 1E2. Trigger Town Police Car Chase once the player reaches the Town Streets (z < -265)!
    if (!this.policeSpawned && this.player && this.player.mesh && this.player.mesh.position.z < -265) {
      this.spawnPoliceWave();
    }

    // 1E3. Trigger Dairy Baron Boss Showdown when the player cruises onto Maple Avenue (z < -360)!
    if (!this.boss && this.player && this.player.mesh && this.player.mesh.position.z < -360) {
      this.spawnDairyBaronBoss();
    }

    // 1F. Update Attack Helicopter, Pressurized Milk Canisters, Police Cars & Dairy Baron Boss
    if (this.helicopter) {
      this.updateHelicopter(dt);
    }
    this.updatePoliceCars(dt);
    if (this.boss) {
      this.updateDairyBaronBoss(dt);
    }
    for (let i = this.canisters.length - 1; i >= 0; i--) {
      const c = this.canisters[i];
      c.progress += dt / c.flightDuration;
      const t = Math.min(1, c.progress);

      c.mesh.position.lerpVectors(c.start, c.target, t);
      c.mesh.position.y += Math.sin(t * Math.PI) * 4.5;
      c.mesh.rotation.x += dt * 10.0;
      c.mesh.rotation.z += dt * 6.0;

      // Pulse the target reticle on the ground
      const pulse = 0.85 + Math.sin(Date.now() * 0.025) * 0.25;
      c.reticle.scale.setScalar(pulse);
      spawnFoamJet(c.mesh.position, new THREE.Vector3(0, 1, 0), 1);

      if (t >= 1) {
        this.detonateMilkCanister(c);
        this.scene.remove(c.mesh);
        this.scene.remove(c.reticle);
        this.canisters.splice(i, 1);
      }
    }

    // 1G. Automatic Roof Cutaway + Hidden Valuables Pickup Check!
    if (this.player && this.player.mesh) {
      const px = this.player.mesh.position.x;
      const pz = this.player.mesh.position.z;
      for (let i = 0; i < this.enterableBuildings.length; i++) {
        const b = this.enterableBuildings[i];
        const inside = px >= b.minX - 0.5 && px <= b.maxX + 0.5 && pz >= b.minZ - 0.5 && pz <= b.maxZ + 0.5;
        b.roofGroup.visible = !inside;
      }

      // Spin & bob hidden valuables and collect on proximity!
      const now = Date.now() * 0.0035;
      for (let i = 0; i < this.valuables.length; i++) {
        const v = this.valuables[i];
        if (v.collected) continue;
        v.mesh.rotation.y += dt * 2.4;
        v.mesh.position.y = 1.25 + Math.sin(now + v.phase) * 0.22;
        v.ring.scale.setScalar(0.92 + Math.sin(now * 1.4 + v.phase) * 0.12);

        if (Math.hypot(px - v.pos.x, pz - v.pos.z) < 2.2) {
          v.collected = true;
          v.group.visible = false;
          this.valuablesCollected++;
          sound.playDing();
          spawnSparks(v.pos.clone().setY(1.2), 20);
          gameState.triggerShake(0.2);
          gameState.addChaos(300, `💎 ${v.name}! (${this.valuablesCollected}/${this.valuables.length})`);
          if (this.hud) this.hud.updateValuablesCounter(this.valuablesCollected, this.valuables.length, true);
          if (this.onPopup) this.onPopup(v.pos, `💎 ${v.name} +300!`, '#facc15');
        }
      }
    }

    // 1H. Update In-World NPC Mission Givers, Carried Loot, Persistent Speech Bubble & 3D Golden Compass Arrow
    if (this.player && this.player.mesh && this.missionNPCs.length > 0) {
      const pPos = this.player.mesh.position;
      const now = Date.now() * 0.005;
      let bubbleTarget = null;

      for (let i = 0; i < this.missionNPCs.length; i++) {
        const m = this.missionNPCs[i];
        const distToNpc = Math.hypot(pPos.x - m.npcPos.x, pPos.z - m.npcPos.z);

        if (m.state === 'completed') {
          if (distToNpc < 5.0) {
            bubbleTarget = { pos: m.npcPos, text: `💬 ${m.npcName}: "Thanks pal! ${m.rewardText}"` };
          }
          continue;
        }

        // Animate bouncing "!" marker & gentle idle wave
        m.markerGroup.position.y = 3.15 + Math.sin(now + i) * 0.22;
        m.markerGroup.rotation.y += dt * 2.2;
        m.ring.scale.setScalar(0.95 + Math.sin(now * 1.2 + i) * 0.08);

        if (m.itemGroup.visible) {
          m.itemMesh.rotation.y += dt * 2.6;
          m.itemMesh.position.y = 1.3 + Math.sin(now + i) * 0.2;
        }

        // Accept Mission automatically when walking/driving up to an available NPC!
        if (m.state === 'available' && !this.activeMission && distToNpc < 4.8) {
          m.state = 'seeking';
          m.itemGroup.visible = true;
          this.activeMission = m;
          sound.playDing();
          sound.playSquawk();
          if (this.hud) this.hud.updateYardMission(`📦 FETCH: ${m.itemName}`, true);
        }

        // Keep mission wording persistently floating above the NPC while you stand inside their circle!
        if (distToNpc < 5.2) {
          if (m.state === 'seeking') {
            bubbleTarget = { pos: m.npcPos, text: `💬 ${m.prompt}` };
          } else if (m.state === 'available' && this.activeMission) {
            bubbleTarget = { pos: m.npcPos, text: `💬 ${m.npcName}: "Finish your current errand first, then come back!"` };
          }
        }

        // Pick up Quest Item!
        if (m.state === 'seeking') {
          const distToItem = Math.hypot(pPos.x - m.itemPos.x, pPos.z - m.itemPos.z);
          if (distToItem < 2.6) {
            m.state = 'carrying';
            m.itemGroup.visible = false;
            this.attachCarriedLoot(m.itemColor);
            sound.playDing();
            spawnSparks(m.itemPos.clone().setY(1.2), 24);
            gameState.triggerShake(0.22);
            if (this.onPopup) this.onPopup(pPos, `GOT ${m.itemName}! RETURN TO ${m.npcName}!`, '#38bdf8');
            if (this.hud) this.hud.updateYardMission(`🏃 RETURN ${m.itemName} TO ${m.npcName}!`, true);
          }
        }

        // Deliver Carried Loot back to NPC for Reward Unlock!
        if (m.state === 'carrying' && distToNpc < 4.5) {
          m.state = 'completed';
          m.markerGroup.visible = false;
          m.ring.visible = false;
          this.activeMission = null;
          this.clearCarriedLoot();
          this.grantMissionReward(m);

          sound.playGateOpen();
          sound.playDing();
          spawnSparks(m.npcPos.clone().setY(1.8), 35);
          spawnMilkSplash(m.npcPos.clone().setY(1.5), 25);
          gameState.triggerShake(0.45);
          gameState.addChaos(750, m.rewardText);
          if (this.onPopup) this.onPopup(m.npcPos.clone().setY(2.4), m.rewardText, '#22c55e');
          if (this.hud) this.hud.updateYardMission('✨ MISSION COMPLETE! EXPLORE OR FIND MORE NPCs!', true);
        }
      }

      // Show or hide the persistent floating comic speech bubble above the NPC
      if (this.onNpcBubble) {
        if (bubbleTarget) {
          this.onNpcBubble(bubbleTarget.pos, bubbleTarget.text, true);
        } else {
          this.onNpcBubble(null, '', false);
        }
      }

      // Spin carried loot playfully on penguin's head
      if (this.carriedLootMesh) {
        this.carriedLootMesh.rotation.y += dt * 2.5;
      }

      // Update 3D Golden Directional Compass Arrow around the penguin's feet!
      if (this.compassArrow) {
        if (this.activeMission) {
          const target = this.activeMission.state === 'seeking'
            ? this.activeMission.itemPos
            : this.activeMission.npcPos;
          this.compassArrow.visible = true;
          this.compassArrow.position.set(pPos.x, 0.15, pPos.z);
          this.compassArrow.rotation.y = Math.atan2(target.x - pPos.x, target.z - pPos.z);
        } else {
          this.compassArrow.visible = false;
        }
      }
    }

    // 1I. Spin & Collect Arcade Golden Milk Coins + Drive-Thru Wrench & Wash Repair Bay!
    if (this.player && this.player.mesh) {
      const pPos = this.player.mesh.position;
      const tNow = Date.now() * 0.005;
      for (let i = 0; i < this.coins.length; i++) {
        const c = this.coins[i];
        if (c.collected) continue;
        c.mesh.rotation.y += dt * 3.5;
        c.mesh.position.y = c.baseY + Math.sin(tNow + c.phase) * 0.18;
        if (pPos.distanceTo(c.mesh.position) < 2.9) {
          c.collected = true;
          c.mesh.visible = false;
          sound.playDing();
          spawnSparks(c.mesh.position, 8);
          gameState.addChaos(50, "🪙 MILK COIN!");
        }
      }

      if (this.repairBay) {
        if (this.repairBay.cooldown > 0) this.repairBay.cooldown -= dt;
        this.repairBay.brushes.forEach(b => { b.rotation.y += dt * 7.5; });
        if (
          this.activeTruck &&
          !this.activeTruck.isDestroyed &&
          this.activeTruck.hp < this.activeTruck.maxHp &&
          this.repairBay.cooldown <= 0 &&
          Math.hypot(this.activeTruck.mesh.position.x - this.repairBay.pos.x, this.activeTruck.mesh.position.z - this.repairBay.pos.z) < 5.5
        ) {
          this.activeTruck.hp = this.activeTruck.maxHp;
          this.repairBay.cooldown = 3.0;
          sound.playDing();
          sound.playGateOpen();
          spawnFoamJet(this.activeTruck.mesh.position.clone().setY(2.2), new THREE.Vector3(0, 1, 0), 14);
          spawnSparks(this.activeTruck.mesh.position.clone().setY(2.0), 18);
          if (this.hud) this.hud.updateVehicleHP(this.activeTruck.hp, this.activeTruck.maxHp, true);
          if (this.onPopup) this.onPopup(this.activeTruck.mesh.position.clone().setY(3.5), "🔧 WRENCH & WASH! 100% HP!", '#22c55e');
        }
      }
    }

    // 2. Enter / Exit Electric Milk Truck via E key (or SHIFT while driving) + Mobile Touch Button
    if (this.activeTruck) {
      if (this.hud) this.hud.updateMobileVehicleButton(true, true);
      if ((input.interact || input.slide) && this.interactCooldown <= 0) {
        this.exitMilkTruck();
      } else {
        this.updateDrivenTruck(dt, this.activeTruck);
      }
    } else if (!this.ejectState && this.player && this.player.mesh) {
      // Check proximity to any intact parked Electric Milk Truck
      const pPos = this.player.mesh.position;
      let nearTruck = null;
      for (let i = 0; i < this.milkTrucks.length; i++) {
        const t = this.milkTrucks[i];
        if (!t.isDestroyed && pPos.distanceToSquared(t.mesh.position) < 22.0) {
          nearTruck = t;
          break;
        }
      }
      if (this.hud) this.hud.updateMobileVehicleButton(!!nearTruck, false);
      if (nearTruck && input.interact && this.interactCooldown <= 0) {
        this.enterMilkTruck(nearTruck);
      }
    }

    // 3. Update Thrown Milk Bottles (Anti-Air Homing at Helicopter OR Ballistic Ground Arc)
    for (let i = this.thrownBottles.length - 1; i >= 0; i--) {
      const b = this.thrownBottles[i];

      if (b.targetHeli && this.helicopter && this.helicopter.active && !this.helicopter.isCrashing && !this.helicopter.isDestroyed) {
        // Fire UP directly toward the Security Attack Helicopter!
        const toHeli = this.helicopter.mesh.position.clone().sub(b.mesh.position);
        const dist = toHeli.length();
        const step = (b.speed || 38.0) * dt;
        b.mesh.rotation.x += b.spinX * dt;
        b.mesh.rotation.z += b.spinZ * dt;
        spawnFoamJet(b.mesh.position, new THREE.Vector3(0, -1, 0), 1);

        if (dist <= step + 2.4) {
          this.hitHelicopter(this.helicopter.mesh.position.clone());
          this.scene.remove(b.mesh);
          this.thrownBottles.splice(i, 1);
          continue;
        } else {
          toHeli.normalize().multiplyScalar(step);
          b.mesh.position.add(toHeli);
          continue;
        }
      }

      if (b.targetBoss && this.boss && this.boss.active && !this.boss.isDestroyed) {
        const targetPos = this.boss.mesh.position.clone().setY(3.0);
        const toBoss = targetPos.sub(b.mesh.position);
        const dist = toBoss.length();
        const step = (b.speed || 44.0) * dt;
        b.mesh.rotation.x += b.spinX * dt;
        b.mesh.rotation.z += b.spinZ * dt;
        spawnFoamJet(b.mesh.position, new THREE.Vector3(0, 1, 0), 1);

        if (dist <= step + 3.2) {
          this.hitDairyBaronBoss(this.boss.mesh.position.clone().setY(3.0));
          this.scene.remove(b.mesh);
          this.thrownBottles.splice(i, 1);
          continue;
        } else {
          toBoss.normalize().multiplyScalar(step);
          b.mesh.position.add(toBoss);
          continue;
        }
      }

      if (b.targetPolice && !b.targetPolice.isDestroyed) {
        // Homing milk bottle flying straight into the chasing Police Car!
        const targetPos = b.targetPolice.mesh.position.clone().setY(1.2);
        const toCar = targetPos.sub(b.mesh.position);
        const dist = toCar.length();
        const step = (b.speed || 42.0) * dt;
        b.mesh.rotation.x += b.spinX * dt;
        b.mesh.rotation.z += b.spinZ * dt;
        spawnFoamJet(b.mesh.position, new THREE.Vector3(0, 1, 0), 1);

        if (dist <= step + 2.2) {
          this.hitPoliceCar(b.targetPolice, b.targetPolice.mesh.position.clone());
          this.scene.remove(b.mesh);
          this.thrownBottles.splice(i, 1);
          continue;
        } else {
          toCar.normalize().multiplyScalar(step);
          b.mesh.position.add(toCar);
          continue;
        }
      }

      b.vel.y -= 24.0 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.spinX * dt;
      b.mesh.rotation.z += b.spinZ * dt;

      // Check direct mid-air hit on guards/workers/police cars
      let hitTarget = b.mesh.position.y <= 0.35;
      if (!hitTarget) {
        for (let p = 0; p < this.policeCars.length; p++) {
          if (!this.policeCars[p].isDestroyed && this.policeCars[p].mesh.position.distanceToSquared(b.mesh.position) < 9.0) {
            hitTarget = true;
            break;
          }
        }
      }
      if (!hitTarget) {
        for (let g = 0; g < this.guards.length; g++) {
          if (this.guards[g].mesh.position.distanceToSquared(b.mesh.position) < 3.0) {
            hitTarget = true;
            break;
          }
        }
      }
      if (!hitTarget) {
        for (let w = 0; w < this.workers.length; w++) {
          if (this.workers[w].mesh.position.distanceToSquared(b.mesh.position) < 3.0) {
            hitTarget = true;
            break;
          }
        }
      }

      if (hitTarget) {
        this.shatterMilkBottle(b.mesh.position.clone().setY(0.2));
        this.scene.remove(b.mesh);
        this.thrownBottles.splice(i, 1);
      }
    }

    // 4. Update Outdoor Forklifts
    this.forklifts.forEach(f => {
      if (f.isSpunOut) {
        f.spinTimer -= dt;
        f.mesh.rotation.y += dt * 11.0;
        if (f.driver) f.driver.rotation.z = Math.sin(Date.now() * 0.02) * 0.4;
        if (f.spinTimer <= 0) {
          f.isSpunOut = false;
          if (f.driver) f.driver.rotation.z = 0;
        }
      } else {
        const target = f.waypoints[f.targetIdx];
        const dx = target.x - f.mesh.position.x;
        const dz = target.z - f.mesh.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 1.4) {
          f.targetIdx = (f.targetIdx + 1) % f.waypoints.length;
        } else {
          const targetAngle = Math.atan2(dx, dz);
          let diff = targetAngle - f.mesh.rotation.y;
          while (diff < -Math.PI) diff += Math.PI * 2;
          while (diff > Math.PI) diff -= Math.PI * 2;
          f.mesh.rotation.y += diff * Math.min(1.0, dt * 5.0);

          const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), f.mesh.rotation.y);
          f.mesh.position.addScaledVector(forward, f.speed * dt);
        }
        f.collider.pos = f.mesh.position;
      }
    });

    // 5. Update Toppled Yard Crates
    this.crateStacks.forEach(stack => {
      if (!stack.toppled) return;
      stack.crates.forEach(c => {
        if (c.mesh.position.y > 0.48 || c.vel.lengthSq() > 0.1) {
          c.vel.y -= 26.0 * dt;
          c.mesh.position.addScaledVector(c.vel, dt);
          c.mesh.rotation.x += dt * 4.5;
          c.mesh.rotation.z += dt * 3.2;
          if (c.mesh.position.y < 0.48) {
            c.mesh.position.y = 0.48;
            c.vel.y *= -0.35;
            c.vel.x *= 0.78;
            c.vel.z *= 0.78;
          }
        }
      });
    });

    // 5B. Update Active Fire Hydrant Geysers, Smashed Market Stalls & Knocked-Down Lamps/Benches
    this.hydrants.forEach(h => {
      if (!h.burst) return;
      if (h.geyserTimer > 0) {
        h.geyserTimer -= dt;
        h.geyser.scale.x = 0.85 + Math.sin(Date.now() * 0.025) * 0.22;
        h.geyser.scale.z = 0.85 + Math.cos(Date.now() * 0.025) * 0.22;
        h.sprayTimer += dt;
        if (h.sprayTimer >= 0.14) {
          h.sprayTimer = 0;
          spawnFoamJet(h.pos.clone().setY(7.4), new THREE.Vector3(0, 1, 0), 2);
        }
        // Geyser spins out any Police Car or knocks down pedestrians passing over it!
        this.policeCars.forEach(car => {
          if (!car.isDestroyed && car.spinTimer <= 0 && car.mesh.position.distanceToSquared(h.pos) < 10.0) {
            car.spinTimer = 3.0;
            sound.playPanic();
            gameState.addChaos(120, "💦 POLICE CAR GEYSER SPINOUT!");
          }
        });
      } else {
        h.geyser.visible = false;
      }
    });

    this.marketStalls.forEach(s => {
      if (!s.smashed) return;
      s.pieces.forEach(p => {
        if (p.mesh.position.y > p.minY || p.vel.lengthSq() > 0.1) {
          p.vel.y -= 26.0 * dt;
          p.mesh.position.addScaledVector(p.vel, dt);
          p.mesh.rotation.x += dt * 4.5;
          p.mesh.rotation.z += dt * 3.5;
          if (p.mesh.position.y < p.minY) {
            p.mesh.position.y = p.minY;
            p.vel.y *= -0.35;
            p.vel.x *= 0.78;
            p.vel.z *= 0.78;
          }
        }
      });
    });

    this.knockdownProps.forEach(p => {
      if (!p.knocked) return;
      if (p.mesh.position.y > 0.35 || p.vel.lengthSq() > 0.1) {
        p.vel.y -= 24.0 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
        if (p.mesh.position.y < 0.35) {
          p.mesh.position.y = 0.35;
          p.vel.y *= -0.3;
          p.vel.x *= 0.75;
          p.vel.z *= 0.75;
          p.rotVel.multiplyScalar(0.75);
        }
      }
    });
  }

  updateDrivenTruck(dt, truck) {
    // Throttle & steering from keyboard or virtual joystick
    let throttle = 0;
    let steer = 0;
    if (input.up) throttle += 1;
    if (input.down) throttle -= 1;
    if (input.left) steer += 1;
    if (input.right) steer -= 1;

    if (input.isJoystickActive && (input.joystickVector.x !== 0 || input.joystickVector.y !== 0)) {
      throttle = -input.joystickVector.y;
      steer = -input.joystickVector.x;
    }

    // Acceleration & natural coasting friction
    if (throttle > 0.05) {
      truck.speed = Math.min(truck.maxSpeed, truck.speed + throttle * 26.0 * dt);
    } else if (throttle < -0.05) {
      truck.speed = Math.max(truck.reverseSpeed, truck.speed + throttle * 24.0 * dt);
    } else {
      truck.speed *= Math.pow(0.18, dt);
      if (Math.abs(truck.speed) < 0.15) truck.speed = 0;
    }

    // Steering (responsive even at low speeds so yard navigation feels snappy)
    if (Math.abs(steer) > 0.05 && Math.abs(truck.speed) > 0.25) {
      const dirSign = truck.speed >= 0 ? 1 : -1;
      truck.mesh.rotation.y += steer * truck.turnRate * dirSign * dt;
    }

    // Move truck & resolve collisions against buildings, fences & lorries (skip small ground obstacles while airborne!)
    const rotY = truck.mesh.rotation.y;
    const vx = Math.sin(rotY) * truck.speed;
    const vz = Math.cos(rotY) * truck.speed;
    const nextX = truck.mesh.position.x + vx * dt;
    const nextZ = truck.mesh.position.z + vz * dt;

    if (truck.rampCooldown > 0) truck.rampCooldown -= dt;

    // Check Stunt Ramp Launch!
    if (!truck.isAirborne && truck.rampCooldown <= 0 && Math.abs(truck.speed) > 9.0) {
      for (let i = 0; i < this.stuntRamps.length; i++) {
        const ramp = this.stuntRamps[i];
        if (Math.hypot(truck.mesh.position.x - ramp.pos.x, truck.mesh.position.z - ramp.pos.z) < ramp.radius) {
          truck.isAirborne = true;
          truck.rampCooldown = 1.6;
          truck.airVelY = 14.5 + Math.min(5.0, Math.abs(truck.speed) * 0.22);
          truck.speed = Math.sign(truck.speed) * Math.max(Math.abs(truck.speed), 22.0);
          sound.playSlide();
          sound.playSquawk();
          spawnSparks(truck.mesh.position, 16);
          if (this.onPopup) this.onPopup(truck.mesh.position.clone().setY(3.5), "🚀 STUNT JUMP!!", '#facc15');
          break;
        }
      }
    }

    if (truck.isAirborne) {
      truck.mesh.position.x = Math.max(-108, Math.min(108, nextX));
      truck.mesh.position.z = Math.max(-418, Math.min(66, nextZ));
      truck.airVelY -= 28.0 * dt;
      truck.airY += truck.airVelY * dt;
      truck.mesh.position.y = Math.max(0, truck.airY);
      truck.mesh.rotation.x = THREE.MathUtils.clamp(-truck.airVelY * 0.025, -0.38, 0.32);

      if (truck.airY <= 0) {
        truck.airY = 0;
        truck.airVelY = 0;
        truck.isAirborne = false;
        truck.mesh.position.y = 0;
        truck.mesh.rotation.x = 0;
        sound.playDing();
        sound.playMetalClang();
        spawnMilkSplash(truck.mesh.position, 24);
        spawnSparks(truck.mesh.position, 18);
        gameState.triggerShake(0.38);
        gameState.addChaos(400, "🚀 STUNT JUMP LANDED!! +400");
        if (this.onPopup) this.onPopup(truck.mesh.position.clone().setY(2.5), "STUNT LANDING!! +400", '#22c55e');
      }
    } else {
      const col = resolveCollision(truck.mesh.position, nextX, nextZ, 2.0);
      if (col.hit && Math.abs(truck.speed) > 6.5) {
        const impactDmg = Math.min(26, Math.round(Math.abs(truck.speed) * 1.15));
        truck.speed *= -0.35;
        this.damageMilkTruck(truck, impactDmg, 'CRASH!');
        if (truck.isDestroyed) return;
      }
    }

    // Spin the 4 truck wheels, pulse roof beacon, and leave drifting skid marks & electric sparks on sharp turns!
    truck.wheels.forEach(w => {
      w.rotation.x += truck.speed * dt * 1.4;
    });
    if (Math.abs(steer) > 0.3 && Math.abs(truck.speed) > 10.0) {
      this.skidTimer += dt;
      if (this.skidTimer >= 0.06) {
        this.skidTimer = 0;
        const rightVec = new THREE.Vector3(Math.cos(rotY), 0, -Math.sin(rotY));
        const backVec = new THREE.Vector3(-Math.sin(rotY), 0, -Math.cos(rotY));
        [-1.15, 1.15].forEach(side => {
          const mark = new THREE.Mesh(
            new THREE.PlaneGeometry(0.32, 0.95),
            new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.42 })
          );
          mark.rotateX(-Math.PI / 2);
          mark.rotation.z = -rotY;
          const mPos = truck.mesh.position.clone().addScaledVector(backVec, 1.65).addScaledVector(rightVec, side);
          mark.position.set(mPos.x, 0.03, mPos.z);
          this.scene.add(mark);
          this.skidMarks.push(mark);
          if (this.skidMarks.length > 90) {
            const old = this.skidMarks.shift();
            this.scene.remove(old);
          }
        });
        spawnSparks(truck.mesh.position.clone().addScaledVector(backVec, 1.7).setY(0.3), 3);
      }
    }
    if (truck.beacon) {
      const pulse = 1.0 + Math.sin(Date.now() * 0.015) * 0.25;
      truck.beacon.scale.setScalar(pulse);
    }

    // Keep penguin visibly seated in the driver's seat (adapts to Milk Float, Sports Car, Ice-Cream Van & Tractor!)
    const seatY = truck.seatY !== undefined ? truck.seatY : 1.45;
    const seatZ = truck.seatZ !== undefined ? truck.seatZ : 1.55;
    const seatOffset = new THREE.Vector3(0, seatY + truck.airY, seatZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    this.player.mesh.position.set(
      truck.mesh.position.x + seatOffset.x,
      seatOffset.y,
      truck.mesh.position.z + seatOffset.z
    );
    this.player.mesh.rotation.y = rotY;

    // Throw milk bottles with SPACE / Click!
    if (input.attack && this.throwCooldown <= 0) {
      this.throwMilkBottleFromTruck(truck);
    }

    // Comical Milk Float Horn (H key): makes nearby pedestrians jump & scatter!
    if (input.horn && (!truck.hornCooldown || truck.hornCooldown <= 0)) {
      truck.hornCooldown = 0.65;
      sound.playHorn();
      if (this.onPopup) this.onPopup(truck.mesh.position.clone().setY(3.4), "📯 HONK HONK!!", '#38bdf8');
      this.workers.forEach(w => {
        if (w.mesh.position.distanceToSquared(truck.mesh.position) < 225.0 && w.state !== 'slipped') {
          const flee = w.mesh.position.clone().sub(truck.mesh.position).setY(0).normalize().multiplyScalar(9.0);
          w.velocity.copy(flee);
          w.state = 'panic';
        }
      });
    }
    if (truck.hornCooldown > 0) truck.hornCooldown -= dt;

    // Ramming NPCs, Forklifts & Crate Stacks while driving!
    if (Math.abs(truck.speed) > 4.0) {
      const tPos = truck.mesh.position;
      const pushVec = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY)).multiplyScalar(Math.abs(truck.speed) * 1.25);

      this.guards.forEach(g => {
        if (g.mesh.position.distanceToSquared(tPos) < 9.5 && g.state !== 'slipped') {
          g.slip(pushVec);
          sound.playMetalClang();
          gameState.addChaos(180, "GUARD RAMMED BY MILK FLOAT!!");
          if (this.onPopup) this.onPopup(g.mesh.position, "MILK FLOAT RAM!!", '#facc15');
        }
      });

      this.workers.forEach(w => {
        if (w.mesh.position.distanceToSquared(tPos) < 9.0 && w.state !== 'slipped') {
          w.slip(pushVec);
          gameState.addChaos(90, "YARD WORKER BOWLED OVER!");
        }
      });

      this.forklifts.forEach(f => {
        if (f.mesh.position.distanceToSquared(tPos) < 12.5 && !f.isSpunOut) {
          f.spinOut();
        }
      });

      this.crateStacks.forEach(stack => {
        if (!stack.toppled && stack.origin.distanceToSquared(tPos) < 12.0) {
          this.toppleCrateStack(stack);
        }
      });

      // Ramming Gate Generators destroys them on impact!
      this.generators.forEach(gen => {
        if (!gen.destroyed && gen.pos.distanceToSquared(tPos) < 14.0) {
          this.destroyGenerator(gen);
        }
      });

      // Ramming Town Fire Hydrants, Market Stalls, Streetlamps & Park Benches!
      const ramDir = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
      this.hydrants.forEach(h => {
        if (!h.burst && h.pos.distanceToSquared(tPos) < 10.5) this.triggerHydrant(h);
      });
      this.marketStalls.forEach(s => {
        if (!s.smashed && s.pos.distanceToSquared(tPos) < 15.0) this.smashMarketStall(s);
      });
      this.knockdownProps.forEach(p => {
        if (!p.knocked && p.pos.distanceToSquared(tPos) < 10.5) this.knockDownProp(p, ramDir);
      });
    }
  }
}

