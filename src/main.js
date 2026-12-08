import { MapBuilder } from './map/mapBuilder.js';
import { PenguinPlayer } from './entities/player.js';
import { SecurityGuard } from './entities/guard.js';
import { FactoryWorker } from './entities/worker.js';
import { initParticles, updateParticles, spawnFire, spawnSparks, spawnMilkSplash } from './entities/particle.js';
import { HUD } from './ui/hud.js';
import { setupInput } from './input/input.js';
import { gameState } from './core/state.js';
import { ZONES } from './core/constants.js';
import { clearSpatialGrid } from './core/spatialGrid.js';
import { sound } from './audio/sound.js';
import { GatePuzzlesManager } from './interactables/gatePuzzles.js';
import { MischiefManager } from './interactables/mischiefSystem.js';
import { ConveyorManager } from './interactables/conveyorSystem.js';
import { Level2Yard } from './levels/level2Yard.js';

let scene, camera, renderer, clock;
let levelRoot;
let mapBuilder, player, hud, puzzles, mischief, conveyors, level2Yard;
let guards = [];
let workers = [];
let screenShakeIntensity = 0;
let lastCountdownSec = 6;
let launchTimer = 0;
let gameStarted = false;

function init() {
  const canvas = document.getElementById('game-canvas');

  // Scene with bright cel-shaded sky blue cartoon backdrop
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7dd3fc); // Vibrant cartoon sky blue
  scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0022);
  clock = new THREE.Clock();

  // Camera (Lower FOV for true isometric comic-book look like the reference art)
  const aspect = window.innerWidth / window.innerHeight;
  const isPortrait = window.innerHeight > window.innerWidth;
  camera = new THREE.PerspectiveCamera(isPortrait ? 42 : 34, aspect, 0.1, 1000);
  camera.position.set(18, 22, 98);
  camera.lookAt(0, 0, 80);

  // High Performance WebGL Renderer
  renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Balanced Cel Lighting: calibrated so total irradiance stays within [0.45, 0.98]
  // preventing MeshToonMaterial from clipping to pure white!
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.52);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xfffbeb, 0.48);
  dirLight.position.set(35, 65, 45);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 10;
  dirLight.shadow.camera.far = 220;
  const d = 75;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  // Subtle fill light from opposite angle for soft comic shadow contrast
  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.18);
  rimLight.position.set(-40, 25, -40);
  scene.add(rimLight);

  // Initialize Particle System (stays in root scene across level transitions)
  initParticles(scene);

  // Level 1 container group (allows clean full teardown when factory blows up!)
  levelRoot = new THREE.Group();
  scene.add(levelRoot);

  // Build Macro Map Architecture (Zones 1 to 5, Walls, Surfaces, Gates)
  mapBuilder = new MapBuilder(levelRoot);
  mapBuilder.buildAll();

  // Instantiate Interactive Gate Puzzles (Tanker, Steam Breaker, Centrifuge, Cheese Vault, Self-Destruct)
  puzzles = new GatePuzzlesManager(levelRoot, mapBuilder);

  // Instantiate Bottle & Carton Conveyor System
  conveyors = new ConveyorManager(levelRoot, mapBuilder);

  // Instantiate HUD
  hud = new HUD('minimap-canvas');

  // Instantiate Player in Zone 1 (Receiving Bay)
  player = new PenguinPlayer(mapBuilder, (pos, text, color) => {
    hud.showPopupText(camera, pos, text, color);
  });
  player.mesh.position.set(0, 0, 80);
  scene.add(player.mesh);

  // Initial NPCs distributed across zones
  // Zone 1
  workers.push(new FactoryWorker(levelRoot, -5, 65, false));
  guards.push(new SecurityGuard(levelRoot, 14, 65));

  // Zone 2
  workers.push(new FactoryWorker(levelRoot, -6, 25, true)); // Supervisor with clipboard
  workers.push(new FactoryWorker(levelRoot, 10, 15, true)); // Supervisor with clipboard
  guards.push(new SecurityGuard(levelRoot, -12, 10));

  // Zone 3
  workers.push(new FactoryWorker(levelRoot, -36, -38, false));

  // Zone 4
  workers.push(new FactoryWorker(levelRoot, 28, -38, false));
  guards.push(new SecurityGuard(levelRoot, 35, -55));

  // Zone 5
  workers.push(new FactoryWorker(levelRoot, 0, -118, true)); // Penthouse Manager

  // Link World Entities to Player for direct slap knockdown and cage mechanics
  player.scene = levelRoot;
  player.guards = guards;
  player.workers = workers;

  // Instantiate Phase 4 Slapstick Mischief Manager
  mischief = new MischiefManager(levelRoot, player, mapBuilder);

  // Setup Input Handlers
  setupInput(canvas, () => hud.toggleDrawer());

  // Quick Level Switcher Button (L1 <-> L2)
  const btnLevelSwitch = document.getElementById('btn-level-switch');
  const lvlLabel = document.getElementById('level-switch-label');
  if (btnLevelSwitch) {
    btnLevelSwitch.addEventListener('click', () => {
      btnLevelSwitch.blur();
      sound.resume();
      if (gameState.currentLevel === 1) {
        detonateAndLaunchToLevel2();
        if (lvlLabel) lvlLabel.textContent = 'L1';
      } else {
        window.location.reload();
      }
    });
  }

  // Window Resize
  window.addEventListener('resize', onWindowResize);

  // Place penguin inside the LactoCorp Penguin-Milking Experiment Cage for the opening origin sequence!
  player.captureInCage(levelRoot, true);

  // Wire up Opening Title Screen buttons & saved best score
  const titleScreen = document.getElementById('title-screen');
  const titleBest = document.getElementById('title-best-score');
  const introBanner = document.getElementById('intro-breakout-banner');
  if (titleBest) titleBest.textContent = gameState.bestChaosScore.toLocaleString();

  const btnStart = document.getElementById('btn-start-game');
  if (btnStart) {
    btnStart.addEventListener('click', () => {
      btnStart.blur();
      sound.resume();
      sound.playSquawk();
      gameStarted = true;
      if (titleScreen) {
        titleScreen.style.opacity = '0';
        setTimeout(() => titleScreen.classList.add('hidden'), 450);
      }
      if (introBanner) introBanner.classList.remove('hidden');
      gameState.setZone(ZONES.ZONE_1);
    });
  }

  const btnStartL2 = document.getElementById('btn-start-level2');
  if (btnStartL2) {
    btnStartL2.addEventListener('click', () => {
      btnStartL2.blur();
      sound.resume();
      gameStarted = true;
      if (titleScreen) {
        titleScreen.style.opacity = '0';
        setTimeout(() => titleScreen.classList.add('hidden'), 450);
      }
      if (introBanner) introBanner.classList.add('hidden');
      detonateAndLaunchToLevel2();
    });
  }

  // Subscribe to micro screen-shake bursts for juicy impact feedback
  gameState.subscribe((event, data) => {
    if (event === 'screen_shake') {
      screenShakeIntensity = Math.max(screenShakeIntensity, data);
    }
  });
}

/**
 * Detonates Level 1 Factory and fires the penguin out into Level 2: Exterior Dairy Yard!
 */
function detonateAndLaunchToLevel2() {
  hud.hideSelfDestructUI();
  hud.triggerExplosionFlash();
  sound.playExplosion();
  sound.playRumble();
  sound.playSquawk();

  screenShakeIntensity = 1.4;

  // Tear down Level 1 completely
  if (levelRoot) {
    scene.remove(levelRoot);
  }
  clearSpatialGrid();

  guards = [];
  workers = [];
  mapBuilder = null;
  puzzles = null;
  conveyors = null;
  mischief = null;

  // Build Level 2: Sunny Exterior Factory Courtyard
  levelRoot = new THREE.Group();
  scene.add(levelRoot);

  scene.background = new THREE.Color(0x60a5fa);
  scene.fog = new THREE.FogExp2(0x60a5fa, 0.0016);

  level2Yard = new Level2Yard(
    levelRoot,
    player,
    guards,
    workers,
    (pos, text, color) => hud.showPopupText(camera, pos, text, color),
    hud,
    (pos, text, visible) => hud.updateNpcSpeechBubble(camera, pos, text, visible)
  );

  // Re-bind player to Level 2
  player.mapBuilder = level2Yard;
  player.scene = levelRoot;
  player.guards = guards;
  player.workers = workers;
  player.isCaged = false;
  player.drivingVehicle = null;
  player.velocity.set(0, 0, 0);

  // Fire the penguin dramatically out of the blown-up South factory building into the courtyard!
  player.mesh.position.set(0, 14, 42);
  player.mesh.rotation.set(0, Math.PI, 0);
  camera.position.set(22, 30, 56);
  launchTimer = 1.1;

  spawnFire(new THREE.Vector3(0, 12, 52), 40);
  spawnMilkSplash(new THREE.Vector3(0, 12, 48), 35);

  const lvlLabel = document.getElementById('level-switch-label');
  if (lvlLabel) lvlLabel.textContent = 'L1';

  gameState.enterLevel2();
  gameState.addChaos(1000, "FACTORY BLOWN UP!! WELCOME TO LEVEL 2!");
}

function onWindowResize() {
  if (!camera || !renderer) return;
  const isPortrait = window.innerHeight > window.innerWidth;
  camera.fov = isPortrait ? 42 : 34;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function checkZonePresence(pos) {
  if (gameState.currentLevel !== 1) return;
  // Check which zone player is currently inside
  for (const zone of Object.values(ZONES)) {
    if (zone.id === 'level_2_yard') continue;
    const b = zone.bounds;
    if (pos.x >= b.minX && pos.x <= b.maxX && pos.z >= b.minZ && pos.z <= b.maxZ) {
      gameState.setZone(zone);
      break;
    }
  }
}

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);

  // While on the Opening Title Screen, gently orbit camera around the Penguin-Milking Experiment Lab!
  if (!gameStarted) {
    const t = Date.now() * 0.00045;
    camera.position.set(Math.sin(t) * 18, 17, 80 + Math.cos(t) * 18);
    camera.lookAt(0, 1.2, 80);
    updateParticles(dt);
    renderer.render(scene, camera);
    return;
  }

  gameState.update(dt);

  // Self-Destruct 5-Second Countdown Sequence
  if (gameState.selfDestructActive) {
    gameState.selfDestructTimer -= dt;
    const secCeil = Math.ceil(gameState.selfDestructTimer);
    hud.updateSelfDestructUI(gameState.selfDestructTimer);

    // Ramp up rumble & screen shake as timer approaches 0
    screenShakeIntensity = Math.max(screenShakeIntensity, 0.25 + (5.0 - gameState.selfDestructTimer) * 0.16);

    if (secCeil < lastCountdownSec && secCeil > 0) {
      lastCountdownSec = secCeil;
      sound.playWhistle();
      sound.playExplosion();
      // Periodic blast bursts erupting around the penthouse
      const rx = (Math.random() - 0.5) * 26;
      const rz = -125 + (Math.random() - 0.5) * 16;
      spawnFire(new THREE.Vector3(rx, 2.0, rz), 22);
      spawnSparks(new THREE.Vector3(rx, 2.5, rz), 18);
    }

    if (gameState.selfDestructTimer <= 0) {
      detonateAndLaunchToLevel2();
    }
  }

  // Airborne launch arc when blasted out of Level 1 into Level 2
  if (launchTimer > 0 && player && player.mesh) {
    launchTimer -= dt;
    const t = Math.max(0, 1.0 - launchTimer / 1.1);
    player.mesh.position.z = THREE.MathUtils.lerp(42, 16, t);
    player.mesh.position.y = Math.sin(t * Math.PI) * 14.0 + (1 - t) * 4.0;
    player.mesh.rotation.x = t * Math.PI * 4;

    if (launchTimer <= 0) {
      player.mesh.position.y = 0;
      player.mesh.rotation.x = 0;
      sound.playExplosion();
      spawnMilkSplash(player.mesh.position, 28);
      hud.showPopupText(camera, player.mesh.position, "LEVEL 2: HOP IN AN ELECTRIC MILK TRUCK! (E / SLAP)", '#38bdf8');
    }
  } else if (player && player.mesh) {
    player.update(dt);
    checkZonePresence(player.mesh.position);
  }

  // Camera follow (pulls back slightly while driving an Electric Milk Truck for better yard view!)
  if (player && player.mesh) {
    const isPortrait = window.innerHeight > window.innerWidth;
    const drivingBoost = player.drivingVehicle ? 6 : 0;
    const camOffset = (isPortrait ? 24 : 21) + drivingBoost;
    const targetCamX = player.mesh.position.x + camOffset;
    const targetCamY = (isPortrait ? 28 : 24) + drivingBoost * 0.9;
    const targetCamZ = player.mesh.position.z + camOffset;

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, dt * 6);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, dt * 6);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, dt * 6);

    if (screenShakeIntensity > 0.01) {
      camera.position.x += (Math.random() - 0.5) * screenShakeIntensity;
      camera.position.y += (Math.random() - 0.5) * screenShakeIntensity;
      screenShakeIntensity = Math.max(0, screenShakeIntensity - dt * 1.4);
    }

    camera.lookAt(player.mesh.position.x, 0.8, player.mesh.position.z);
  }

  // Update Level 1 or Level 2 Interactive Systems
  if (gameState.currentLevel === 1) {
    if (puzzles) puzzles.update(dt, player);
    if (mischief) mischief.update(dt, player);
    if (conveyors) conveyors.update(dt, player);
    sound.setChaseMode(gameState.alarmLevel >= 3 || gameState.selfDestructActive);
  } else if (level2Yard) {
    level2Yard.update(dt);
    const highChase = !!(
      (level2Yard.helicopter && level2Yard.helicopter.active) ||
      level2Yard.policeSpawned ||
      (level2Yard.boss && level2Yard.boss.active)
    );
    sound.setChaseMode(highChase);
  }

  // Update NPCs
  const playerPos = player ? player.mesh.position : new THREE.Vector3();
  for (let i = 0; i < guards.length; i++) guards[i].update(dt, player);
  for (let i = 0; i < workers.length; i++) workers[i].update(dt, playerPos);

  // Update Particles
  updateParticles(dt);

  // Render Minimap
  if (hud) {
    hud.renderMinimap(player, guards, workers, level2Yard);
  }

  // Render Scene
  renderer.render(scene, camera);
}

window.onload = () => {
  init();
  animate();
};
