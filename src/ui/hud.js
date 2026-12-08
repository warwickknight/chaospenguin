import { gameState } from '../core/state.js';
import { ZONES, GATES } from '../core/constants.js';
import { sound } from '../audio/sound.js';

export class HUD {
  constructor(canvasId = 'minimap-canvas') {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.popupContainer = document.getElementById('popup-container');
    this.drawer = document.getElementById('objectives-drawer');

    this.initEventListeners();
    this.initGameStateSubscriptions();

    // Show saved Best Chaos Score on startup
    const bestEl = document.getElementById('best-score-display');
    if (bestEl) bestEl.textContent = gameState.bestChaosScore.toLocaleString();
  }

  initEventListeners() {
    // Sound Button
    const btnSound = document.getElementById('btn-sound');
    if (btnSound) {
      btnSound.addEventListener('click', () => {
        btnSound.blur();
        const isMuted = sound.toggleMute();
        const icon = document.getElementById('sound-icon');
        if (icon) icon.textContent = isMuted ? '🔇' : '🔊';
      });
    }

    // Toggle Objectives Drawer
    const btnObjectives = document.getElementById('btn-objectives');
    if (btnObjectives) {
      btnObjectives.addEventListener('click', () => {
        btnObjectives.blur();
        this.toggleDrawer();
      });
    }

    const btnCloseDrawer = document.getElementById('btn-close-drawer');
    if (btnCloseDrawer) {
      btnCloseDrawer.addEventListener('click', () => this.toggleDrawer(false));
    }
  }

  toggleDrawer(forceState) {
    if (!this.drawer) return;
    if (typeof forceState === 'boolean') {
      if (forceState) this.drawer.classList.add('open');
      else this.drawer.classList.remove('open');
    } else {
      this.drawer.classList.toggle('open');
    }
  }

  initGameStateSubscriptions() {
    gameState.subscribe((event, data) => {
      if (event === 'score_added') {
        const scoreEl = document.getElementById('score-display');
        if (scoreEl) scoreEl.textContent = gameState.chaosScore.toLocaleString();
        const bestEl = document.getElementById('best-score-display');
        if (bestEl) bestEl.textContent = gameState.bestChaosScore.toLocaleString();

        const badge = document.getElementById('combo-badge');
        if (badge) {
          badge.textContent = `x${data.multiplier} COMBO`;
          badge.classList.remove('hidden');
        }

        const comboTitleEl = document.getElementById('combo-title');
        if (comboTitleEl) comboTitleEl.textContent = data.title;

      } else if (event === 'combo_reset') {
        const badge = document.getElementById('combo-badge');
        if (badge) badge.classList.add('hidden');
        const comboTitleEl = document.getElementById('combo-title');
        if (comboTitleEl) comboTitleEl.textContent = '';

      } else if (event === 'alarm_changed') {
        const stars = '⭐'.repeat(Math.max(0, data.level)) + '☆'.repeat(Math.max(0, 5 - data.level));
        const starEl = document.getElementById('alarm-level-stars');
        if (starEl) starEl.textContent = stars;

      } else if (event === 'zone_change') {
        this.showZoneBanner(data);

      } else if (event === 'gate_unlocked') {
        this.updateObjectiveUI();

      } else if (event === 'mischief_completed' || event === 'clipboard_slapped') {
        this.updateObjectiveUI();
      }
    });
  }

  showZoneBanner(zone) {
    const banner = document.getElementById('zone-banner');
    const nameEl = document.getElementById('zone-name');
    const subEl = document.getElementById('zone-subtitle');
    if (!banner || !nameEl || !subEl) return;

    nameEl.textContent = zone.name.toUpperCase();
    subEl.textContent = zone.subtitle;
    banner.style.opacity = '1';
    banner.style.transform = 'translate(-50%, 0) scale(1)';

    setTimeout(() => {
      banner.style.opacity = '0';
      banner.style.transform = 'translate(-50%, -15px) scale(0.95)';
    }, 2800);
  }

  showPopupText(camera, pos, text, color = '#facc15') {
    if (!this.popupContainer || !camera) return;

    const tempV = pos.clone();
    tempV.y += 1.8;
    tempV.project(camera);

    const x = (tempV.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-(tempV.y * 0.5) + 0.5) * window.innerHeight;

    const el = document.createElement('div');
    el.className = 'floating-popup';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    this.popupContainer.appendChild(el);

    requestAnimationFrame(() => {
      el.style.transform = 'translate(-50%, -140%) scale(1.35)';
      el.style.opacity = '0';
    });

    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 850);
  }

  updateObjectiveUI() {
    // Escape Gates
    const checkG1 = document.getElementById('check-gate-1');
    const checkG2 = document.getElementById('check-gate-2');
    const checkG3 = document.getElementById('check-gate-3');
    const checkG4 = document.getElementById('check-gate-4');
    if (checkG1) checkG1.checked = gameState.gates.gate_1;
    if (checkG2) checkG2.checked = gameState.gates.gate_2;
    if (checkG3) checkG3.checked = gameState.gates.gate_3;
    if (checkG4) checkG4.checked = gameState.gates.gate_4;

    // Mischief
    const checkM1 = document.getElementById('check-m-tower');
    const checkM2 = document.getElementById('check-m-clip');
    const checkM3 = document.getElementById('check-m-box');
    const checkM4 = document.getElementById('check-m-stamp');
    const checkM5 = document.getElementById('check-m-squawk');
    const checkM6 = document.getElementById('check-m-cannon');
    const checkM7 = document.getElementById('check-m-extinguisher');

    if (checkM1) checkM1.checked = gameState.mischief.crateTower;
    if (checkM2) {
      checkM2.checked = gameState.mischief.clipboardCount >= 3;
      const countEl = document.getElementById('clipboard-count-text');
      if (countEl) countEl.textContent = `(${gameState.mischief.clipboardCount}/3)`;
    }
    if (checkM3) checkM3.checked = gameState.mischief.disguisedBox;
    if (checkM4) checkM4.checked = gameState.mischief.certifiedDairy;
    if (checkM5) checkM5.checked = gameState.mischief.broadcastSquawk;
    if (checkM6) checkM6.checked = gameState.mischief.milkCannon;
    if (checkM7) checkM7.checked = gameState.mischief.rocketExtinguisher;
  }

  updateSelfDestructUI(secondsRemaining) {
    const overlay = document.getElementById('self-destruct-overlay');
    const numEl = document.getElementById('self-destruct-number');
    if (!overlay || !numEl) return;
    overlay.classList.remove('hidden');
    numEl.textContent = Math.max(1, Math.ceil(secondsRemaining));
  }

  hideSelfDestructUI() {
    const overlay = document.getElementById('self-destruct-overlay');
    if (overlay) overlay.classList.add('hidden');
  }

  triggerExplosionFlash() {
    const flash = document.getElementById('explosion-flash');
    if (!flash) return;
    flash.style.opacity = '1';
    setTimeout(() => {
      flash.style.opacity = '0';
    }, 350);
  }

  updateVehicleHP(hp, maxHp, visible) {
    const hudEl = document.getElementById('vehicle-hud');
    const fillEl = document.getElementById('vehicle-hp-fill');
    const textEl = document.getElementById('vehicle-hp-text');
    if (!hudEl || !fillEl || !textEl) return;
    if (!visible) {
      hudEl.classList.add('hidden');
      return;
    }
    hudEl.classList.remove('hidden');
    const pct = Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));
    fillEl.style.width = `${pct}%`;
    textEl.textContent = `${pct}%`;
    if (pct <= 35) {
      fillEl.className = 'h-full bg-gradient-to-r from-red-600 to-amber-500 transition-all duration-150';
    } else if (pct <= 65) {
      fillEl.className = 'h-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-150';
    } else {
      fillEl.className = 'h-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-150';
    }
  }

  updateYardMission(text, visible) {
    const hudEl = document.getElementById('yard-mission-hud');
    const textEl = document.getElementById('yard-mission-text');
    if (!hudEl || !textEl) return;
    if (!visible) {
      hudEl.classList.add('hidden');
      return;
    }
    hudEl.classList.remove('hidden');
    textEl.textContent = text;
  }

  updateNpcSpeechBubble(camera, worldPos, text, visible) {
    const el = document.getElementById('npc-speech-bubble');
    const textEl = document.getElementById('npc-speech-text');
    if (!el || !textEl) return;
    if (!visible || !camera || !worldPos) {
      el.classList.add('hidden');
      return;
    }
    const tempV = worldPos.clone();
    tempV.y += 3.9;
    tempV.project(camera);

    const x = Math.max(135, Math.min(window.innerWidth - 135, (tempV.x * 0.5 + 0.5) * window.innerWidth));
    const y = Math.max(90, Math.min(window.innerHeight - 60, (-(tempV.y * 0.5) + 0.5) * window.innerHeight));

    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    textEl.textContent = text;
    el.classList.remove('hidden');
  }

  updateBossHP(hp, maxHp, visible) {
    const hudEl = document.getElementById('boss-hud');
    const fillEl = document.getElementById('boss-hp-fill');
    const textEl = document.getElementById('boss-hp-text');
    if (!hudEl || !fillEl || !textEl) return;
    if (!visible) {
      hudEl.classList.add('hidden');
      return;
    }
    hudEl.classList.remove('hidden');
    const pct = Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));
    fillEl.style.width = `${pct}%`;
    textEl.textContent = `${Math.max(0, hp)}/${maxHp}`;
  }

  updateValuablesCounter(collected, total, visible = true) {
    const badge = document.getElementById('valuables-badge');
    const countEl = document.getElementById('valuables-count');
    if (!badge || !countEl) return;
    if (!visible) {
      badge.classList.add('hidden');
      return;
    }
    badge.classList.remove('hidden');
    countEl.textContent = `${collected}/${total}`;
  }

  updateMobileVehicleButton(visible, isDriving = false) {
    const btn = document.getElementById('touch-vehicle');
    const icon = document.getElementById('touch-vehicle-icon');
    const label = document.getElementById('touch-vehicle-label');
    const hornBtn = document.getElementById('touch-horn');
    if (hornBtn) {
      if (visible && isDriving) hornBtn.classList.remove('hidden');
      else hornBtn.classList.add('hidden');
    }
    if (!btn || !icon || !label) return;
    if (!visible) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    icon.textContent = isDriving ? '🚪' : '🥛';
    label.textContent = isDriving ? 'EXIT' : 'DRIVE';
  }

  /**
   * Radar Minimap renderer covering Level 1 (5 zones) or Level 2 (Exterior Yard + Escape Road)
   */
  renderMinimap(player, guards = [], workers = [], level2Info = null) {
    if (!this.ctx || !player || !player.mesh) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#0a0f1d';
    ctx.fillRect(0, 0, w, h);

    const px = player.mesh.position.x;
    const pz = player.mesh.position.z;
    const radarRange = gameState.currentLevel === 2 ? 85.0 : 65.0;

    const toLocal = (wx, wz) => ({
      mx: w / 2 + ((wx - px) / radarRange) * (w / 2),
      mz: h / 2 + ((wz - pz) / radarRange) * (h / 2)
    });

    if (gameState.currentLevel === 2) {
      // Draw Level 2 Exterior Yard & Escape Highway Boundary
      const b = ZONES.LEVEL_2_YARD.bounds;
      const p1 = toLocal(b.minX, b.minZ);
      const p2 = toLocal(b.maxX, b.maxZ);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p1.mx, p1.mz, p2.mx - p1.mx, p2.mz - p1.mz);

      if (level2Info) {
        // Draw active Gate Generators in bright amber/yellow
        const gens = level2Info.generators || [];
        ctx.fillStyle = '#facc15';
        for (let i = 0; i < gens.length; i++) {
          if (gens[i].destroyed) continue;
          const pt = toLocal(gens[i].pos.x, gens[i].pos.z);
          if (pt.mx >= 0 && pt.mx <= w && pt.mz >= 0 && pt.mz <= h) {
            ctx.fillRect(pt.mx - 3.5, pt.mz - 3.5, 7, 7);
          }
        }

        // Draw Drivable Electric Milk Trucks in bright cyan
        const milkTrucks = level2Info.milkTrucks || [];
        for (let i = 0; i < milkTrucks.length; i++) {
          if (milkTrucks[i].isDestroyed) continue;
          const pt = toLocal(milkTrucks[i].mesh.position.x, milkTrucks[i].mesh.position.z);
          if (pt.mx >= 0 && pt.mx <= w && pt.mz >= 0 && pt.mz <= h) {
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(pt.mx - 3, pt.mz - 3, 6, 6);
          }
        }

        // Draw Security Attack Helicopter in flashing red!
        if (level2Info.helicopter && level2Info.helicopter.active) {
          const hPos = level2Info.helicopter.mesh.position;
          const pt = toLocal(hPos.x, hPos.z);
          if (pt.mx >= 0 && pt.mx <= w && pt.mz >= 0 && pt.mz <= h) {
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(pt.mx, pt.mz, 5.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }

        // Draw Chasing Police Cars in alternating red/blue!
        const policeCars = level2Info.policeCars || [];
        const flashBlue = Math.floor(Date.now() / 160) % 2 === 0;
        for (let i = 0; i < policeCars.length; i++) {
          if (policeCars[i].isDestroyed) continue;
          const pt = toLocal(policeCars[i].mesh.position.x, policeCars[i].mesh.position.z);
          if (pt.mx >= 0 && pt.mx <= w && pt.mz >= 0 && pt.mz <= h) {
            ctx.fillStyle = flashBlue ? '#3b82f6' : '#ef4444';
            ctx.beginPath();
            ctx.arc(pt.mx, pt.mz, 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Draw In-World Mission NPCs (bright gold circle with white rim)
        const npcs = level2Info.missionNPCs || [];
        for (let i = 0; i < npcs.length; i++) {
          if (npcs[i].state === 'completed') continue;
          const pt = toLocal(npcs[i].npcPos.x, npcs[i].npcPos.z);
          if (pt.mx >= 0 && pt.mx <= w && pt.mz >= 0 && pt.mz <= h) {
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.arc(pt.mx, pt.mz, 4.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }

        // Draw Wrench & Wash Repair Bay (bright emerald green square)
        if (level2Info.repairBay) {
          const pt = toLocal(level2Info.repairBay.pos.x, level2Info.repairBay.pos.z);
          if (pt.mx >= 0 && pt.mx <= w && pt.mz >= 0 && pt.mz <= h) {
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(pt.mx - 4, pt.mz - 4, 8, 8);
          }
        }
      }
    } else {
      // Draw Zone Boundaries on Radar (Level 1)
      Object.values(ZONES).forEach(z => {
        if (z.id === 'level_2_yard') return;
        const p1 = toLocal(z.bounds.minX, z.bounds.minZ);
        const p2 = toLocal(z.bounds.maxX, z.bounds.maxZ);
        ctx.strokeStyle = z.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(p1.mx, p1.mz, p2.mx - p1.mx, p2.mz - p1.mz);
      });

      // Draw Gates
      Object.values(GATES).forEach(g => {
        const pt = toLocal(g.pos.x, g.pos.z);
        const isUnlocked = gameState.gates[g.id];
        ctx.fillStyle = isUnlocked ? '#22c55e' : '#ef4444';
        ctx.fillRect(pt.mx - 4, pt.mz - 2, 8, 4);
      });
    }

    // Guards
    ctx.fillStyle = '#84cc16';
    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      const pt = toLocal(g.mesh.position.x, g.mesh.position.z);
      if (pt.mx >= 0 && pt.mx <= w && pt.mz >= 0 && pt.mz <= h) {
        ctx.beginPath();
        ctx.arc(pt.mx, pt.mz, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Workers
    ctx.fillStyle = '#facc15';
    for (let i = 0; i < workers.length; i++) {
      const wk = workers[i];
      const pt = toLocal(wk.mesh.position.x, wk.mesh.position.z);
      if (pt.mx >= 0 && pt.mx <= w && pt.mz >= 0 && pt.mz <= h) {
        ctx.beginPath();
        ctx.arc(pt.mx, pt.mz, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Heading indicator
    const forward = new THREE.Vector3(0, 0, 6).applyAxisAngle(new THREE.Vector3(0, 1, 0), player.mesh.rotation.y);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2 + forward.x, h / 2 + forward.z);
    ctx.stroke();
  }
}
