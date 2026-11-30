import { sound } from '../audio/sound.js';
import { gameState } from '../core/state.js';
import { resolveCollision } from '../core/spatialGrid.js';
import { spawnMilkSplash } from './particle.js';
import { buildHumanRig, animateHumanRig } from './humanRig.js';

export class FactoryWorker {
  constructor(scene, x, z, isSupervisor = false) {
    this.scene = scene;
    this.isSupervisor = isSupervisor;
    this.mesh = new THREE.Group();
    this.mesh.position.set(x, 0, z);
    this.speed = isSupervisor ? 5.5 : 4.0;
    this.state = 'idle';
    this.slipTimer = 0;
    this.targetPos = new THREE.Vector3(x, 0, z);
    this.patrolTimer = Math.random() * 2;
    this.velocity = new THREE.Vector3();
    this.hasClipboard = isSupervisor;

    this.build();
    scene.add(this.mesh);
  }

  build() {
    const role = this.isSupervisor ? 'supervisor' : 'worker';
    const rig = buildHumanRig(role, Math.random());
    this.rigParts = rig.parts;
    this.clipboardMesh = rig.parts.clipboardMesh;
    this.mesh.add(rig.group);
  }

  update(dt, playerPos) {
    if (gameState.isStaffStunned()) {
      this.mesh.rotation.y += dt * 8;
      this.mesh.rotation.z = Math.sin(Date.now() * 0.015) * 0.2;
      return;
    }

    if (this.state === 'slipped') {
      this.slipTimer -= dt;
      this.mesh.rotation.x = Math.PI / 2;
      this.mesh.position.y = 0.2;
      this.mesh.position.addScaledVector(this.velocity, dt);
      this.velocity.multiplyScalar(0.92);
      if (this.slipTimer <= 0) {
        this.state = 'idle';
        this.mesh.rotation.x = 0;
        this.mesh.position.y = 0;
      }
      return;
    }

    const distSq = this.mesh.position.distanceToSquared(playerPos);
    if (distSq < 81.0 || gameState.alarmLevel >= 3) {
      this.state = 'panic';
      const dx = this.mesh.position.x - playerPos.x;
      const dz = this.mesh.position.z - playerPos.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.001) {
        const inv = 1.0 / len;
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, dx * inv * this.speed * 1.4, dt * 6);
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, dz * inv * this.speed * 1.4, dt * 6);
      }
    } else {
      this.patrolTimer -= dt;
      if (this.patrolTimer <= 0) {
        this.patrolTimer = 2.5 + Math.random() * 2;
        this.targetPos.set(
          this.mesh.position.x + (Math.random() - 0.5) * 16,
          0,
          this.mesh.position.z + (Math.random() - 0.5) * 16
        );
      }
      const dx = this.targetPos.x - this.mesh.position.x;
      const dz = this.targetPos.z - this.mesh.position.z;
      const len = Math.hypot(dx, dz);
      if (len > 1.0) {
        const inv = 1.0 / len;
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, dx * inv * this.speed, dt * 4);
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, dz * inv * this.speed, dt * 4);
      } else {
        this.velocity.set(0, 0, 0);
      }
    }

    const nextX = this.mesh.position.x + this.velocity.x * dt;
    const nextZ = this.mesh.position.z + this.velocity.z * dt;
    resolveCollision(this.mesh.position, nextX, nextZ, 0.45);

    const moveSpeed = this.velocity.length();
    if (moveSpeed > 0.3) {
      this.mesh.rotation.y = Math.atan2(this.velocity.x, this.velocity.z);
    }
    animateHumanRig(this.rigParts, dt, moveSpeed, this.state === 'panic');
  }

  slip(forceDir) {
    this.state = 'slipped';
    this.slipTimer = 1.8;
    this.velocity.copy(forceDir);
    sound.playSquish();
    spawnMilkSplash(this.mesh.position, 6);

    if (this.isSupervisor && this.hasClipboard) {
      this.hasClipboard = false;
      if (this.clipboardMesh) {
        this.clipboardMesh.visible = false;
      }
      gameState.incrementClipboard();
      gameState.addChaos(60, "CLIPBOARD FLUTTER!");
    } else {
      gameState.addChaos(35, "WORKER TRIPPED!");
    }
  }

  destroy() {
    this.scene.remove(this.mesh);
  }
}
