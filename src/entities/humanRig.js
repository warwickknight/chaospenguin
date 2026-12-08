import { createToonMaterial, addToonOutline } from '../core/toonShader.js';

const SKIN_TONES = [0xf5c6a5, 0xfad7bd, 0xdba37c, 0xb87d56, 0x8d5524];
const HAIR_COLORS = [0x3b2314, 0x1e293b, 0x92400e, 0xd97706, 0x64748b];

/**
 * Builds an articulated, cel-shaded stylized human character rig
 * with legs, shoes, hips/belt, tailored torso, shoulders, sleeves, hands,
 * neck, ears, nose, eyes, eyebrows, hair, and role-specific uniform & gear.
 */
export function buildHumanRig(role = 'worker', seed = Math.random()) {
  const root = new THREE.Group();
  const skinColor = SKIN_TONES[Math.floor(seed * SKIN_TONES.length) % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[Math.floor((seed * 7.3) % HAIR_COLORS.length)];

  const skinMat = createToonMaterial(skinColor);
  const hairMat = createToonMaterial(hairColor);
  const outline = 0x0f172a;

  // Role uniform palette
  let pantsColor = 0x334155;
  let shirtColor = 0x38bdf8;
  let shoeColor = 0x1e293b;
  if (role === 'guard') {
    pantsColor = 0x0f172a;
    shirtColor = 0x1e293b;
    shoeColor = 0x09090b;
  } else if (role === 'supervisor') {
    pantsColor = 0x1e293b;
    shirtColor = 0x2563eb;
    shoeColor = 0x451a03;
  } else if (role === 'driver') {
    pantsColor = 0x1e3a8a;
    shirtColor = 0xf59e0b;
    shoeColor = 0x1e293b;
  } else if (role === 'civilian') {
    const civShirts = [0xec4899, 0x14b8a6, 0x8b5cf6, 0xf97316, 0x22c55e, 0x3b82f6];
    pantsColor = 0x334155;
    shirtColor = civShirts[Math.floor(seed * 11.7) % civShirts.length];
    shoeColor = 0x451a03;
  } else {
    // Factory worker
    pantsColor = 0x334155;
    shirtColor = 0xfacc15;
    shoeColor = 0x1e293b;
  }

  const pantsMat = createToonMaterial(pantsColor);
  const shirtMat = createToonMaterial(shirtColor);
  const shoeMat = createToonMaterial(shoeColor);
  const whiteMat = createToonMaterial(0xffffff);

  // Crisp grounded contact shadow disc beneath every human NPC
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 14),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.24, depthWrite: false })
  );
  shadowDisc.rotateX(-Math.PI / 2);
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  // Body container (allows vertical walk-bounce without shifting root ground Y)
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // =========================================================================
  // 1. ARTICULATED LEGS & SHOES (pivot at hip height y = 0.72)
  // =========================================================================
  const makeLeg = (sideX) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideX, 0.72, 0);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.62, 10), pantsMat);
    leg.position.y = -0.31;
    leg.castShadow = true;
    addToonOutline(leg, 0.055, outline);
    hipPivot.add(leg);

    // Chunky cartoon shoe/boot
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.38), shoeMat);
    shoe.position.set(0, -0.64, 0.07);
    shoe.castShadow = true;
    addToonOutline(shoe, 0.06, outline);
    hipPivot.add(shoe);

    return hipPivot;
  };

  const leftLeg = makeLeg(-0.17);
  const rightLeg = makeLeg(0.17);
  bodyGroup.add(leftLeg, rightLeg);

  // =========================================================================
  // 2. PELVIS, BELT & TORSO
  // =========================================================================
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.36), pantsMat);
  pelvis.position.y = 0.78;
  addToonOutline(pelvis, 0.045, outline);
  bodyGroup.add(pelvis);

  // Belt with brass buckle
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.4), createToonMaterial(0x1e293b));
  belt.position.y = 0.89;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.08), createToonMaterial(0xfacc15));
  buckle.position.set(0, 0.89, 0.2);
  bodyGroup.add(belt, buckle);

  // Upper Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.4), shirtMat);
  torso.position.y = 1.28;
  torso.castShadow = true;
  addToonOutline(torso, 0.04, outline);
  bodyGroup.add(torso);

  // Shirt Collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 10), whiteMat);
  collar.position.y = 1.65;
  bodyGroup.add(collar);

  // Role-specific torso attire
  if (role === 'guard') {
    // High-vis Lime Security Vest with reflective silver stripes
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.62, 0.44), createToonMaterial(0x84cc16));
    vest.position.y = 1.26;
    addToonOutline(vest, 0.04, outline);
    bodyGroup.add(vest);

    const stripeMat = createToonMaterial(0xe2e8f0);
    [1.12, 1.38].forEach(sy => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.07, 0.46), stripeMat);
      stripe.position.y = sy;
      bodyGroup.add(stripe);
    });
  } else if (role === 'worker') {
    // Clean White Dairy Apron
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.84, 0.12), whiteMat);
    apron.position.set(0, 1.12, 0.2);
    addToonOutline(apron, 0.045, outline);
    bodyGroup.add(apron);
  } else if (role === 'supervisor') {
    // Red Necktie + Name Tag
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.06), createToonMaterial(0xef4444));
    tie.position.set(0, 1.32, 0.22);
    addToonOutline(tie, 0.06, outline);
    const nametag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.05), whiteMat);
    nametag.position.set(-0.18, 1.44, 0.22);
    bodyGroup.add(tie, nametag);
  }

  // =========================================================================
  // 3. ARTICULATED ARMS, SLEEVES & HANDS (pivot at shoulder y = 1.56)
  // =========================================================================
  const makeArm = (sideX) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(sideX, 1.56, 0);

    // Shoulder cap
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), shirtMat);
    addToonOutline(shoulder, 0.05, outline);
    shoulderPivot.add(shoulder);

    // Upper sleeve
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.34, 8), shirtMat);
    upperArm.position.y = -0.18;
    upperArm.castShadow = true;
    addToonOutline(upperArm, 0.055, outline);
    shoulderPivot.add(upperArm);

    // Forearm (skin or sleeve)
    const forearmMat = role === 'guard' ? shirtMat : skinMat;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.28, 8), forearmMat);
    forearm.position.y = -0.45;
    addToonOutline(forearm, 0.055, outline);
    shoulderPivot.add(forearm);

    // Hand
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), skinMat);
    hand.position.y = -0.62;
    addToonOutline(hand, 0.06, outline);
    shoulderPivot.add(hand);

    return shoulderPivot;
  };

  const leftArm = makeArm(-0.46);
  const rightArm = makeArm(0.46);
  bodyGroup.add(leftArm, rightArm);

  // Role-specific handheld gear
  let clipboardMesh = null;
  if (role === 'guard') {
    const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.65, 8), createToonMaterial(0x09090b));
    baton.position.set(0, -0.62, 0.28);
    baton.rotation.x = Math.PI / 2.2;
    addToonOutline(baton, 0.06, outline);
    rightArm.add(baton);
  } else if (role === 'supervisor') {
    const clipboard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.06), createToonMaterial(0xb45309));
    clipboard.position.set(0, -0.58, 0.25);
    clipboard.rotation.x = -Math.PI / 3;
    addToonOutline(clipboard, 0.06, outline);
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.07), whiteMat);
    clipboard.add(paper);
    rightArm.add(clipboard);
    clipboardMesh = clipboard;
  }

  // =========================================================================
  // 4. NECK & EXPRESSIVE HUMAN HEAD (Ears, Nose, Eyes, Brows, Hair & Hat)
  // =========================================================================
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 10), skinMat);
  neck.position.y = 1.72;
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.02, 0);
  bodyGroup.add(headGroup);

  // Slightly oval stylized human head
  const skullGeo = new THREE.SphereGeometry(0.32, 16, 14);
  skullGeo.scale(0.95, 1.08, 0.96);
  const skull = new THREE.Mesh(skullGeo, skinMat);
  skull.castShadow = true;
  addToonOutline(skull, 0.05, outline);
  headGroup.add(skull);

  // Ears (left & right)
  const earGeo = new THREE.SphereGeometry(0.085, 8, 8);
  earGeo.scale(0.55, 1.0, 0.8);
  [-0.3, 0.3].forEach(ex => {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(ex, 0.0, -0.02);
    addToonOutline(ear, 0.07, outline);
    headGroup.add(ear);
  });

  // Cute Cartoon Nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skinMat);
  nose.position.set(0, -0.02, 0.31);
  addToonOutline(nose, 0.06, outline);
  headGroup.add(nose);

  // Eyes (White sclera + dark pupil) & Eyebrows
  const scleraGeo = new THREE.SphereGeometry(0.065, 8, 8);
  const pupilGeo = new THREE.SphereGeometry(0.036, 8, 8);
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const browGeo = new THREE.BoxGeometry(0.12, 0.03, 0.04);

  [-0.11, 0.11].forEach(ex => {
    const sclera = new THREE.Mesh(scleraGeo, whiteMat);
    sclera.position.set(ex, 0.06, 0.27);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(ex, 0.06, 0.315);
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(ex, 0.15, 0.28);
    if (role === 'guard') brow.rotation.z = ex < 0 ? -0.22 : 0.22; // Stern guard brows
    headGroup.add(sclera, pupil, brow);
  });

  // Back & side hair cap
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.33, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairBack.position.set(0, 0.05, -0.03);
  hairBack.rotation.x = -0.35;
  addToonOutline(hairBack, 0.045, outline);
  headGroup.add(hairBack);

  // Role-specific facial details & headwear
  if (role === 'guard') {
    // Aviator Sunglasses
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.14), createToonMaterial(0x09090b));
    shades.position.set(0, 0.06, 0.28);
    addToonOutline(shades, 0.06, outline);
    headGroup.add(shades);

    // Classic Security Mustache
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.08), hairMat);
    stache.position.set(0, -0.1, 0.29);
    addToonOutline(stache, 0.06, outline);
    headGroup.add(stache);

    // Peaked Security Cap + Visor + Gold Emblem
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.33, 0.2, 14), createToonMaterial(0x1e293b));
    cap.position.y = 0.28;
    addToonOutline(cap, 0.05, outline);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.3), createToonMaterial(0x09090b));
    visor.position.set(0, 0.2, 0.24);
    const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), createToonMaterial(0xfacc15));
    emblem.position.set(0, 0.3, 0.35);
    headGroup.add(cap, visor, emblem);
  } else if (role === 'supervisor') {
    // Glasses rims + Crisp White Supervisor Hardhat
    const hat = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      whiteMat
    );
    hat.position.y = 0.14;
    addToonOutline(hat, 0.05, outline);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.04, 14), whiteMat);
    brim.position.set(0, 0.14, 0.04);
    addToonOutline(brim, 0.04, outline);
    headGroup.add(hat, brim);
  } else if (role === 'civilian') {
    // Casual town hair tuft (no factory hardhat!)
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), hairMat);
    tuft.position.set(0, 0.3, 0.08);
    tuft.scale.set(1.2, 0.7, 1.0);
    headGroup.add(tuft);
  } else {
    // Factory Worker / Driver Safety Hardhat
    const hatColor = role === 'driver' ? 0xf97316 : 0x38bdf8;
    const hat = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      createToonMaterial(hatColor)
    );
    hat.position.y = 0.14;
    addToonOutline(hat, 0.05, outline);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.04, 14), createToonMaterial(hatColor));
    brim.position.set(0, 0.14, 0.04);
    addToonOutline(brim, 0.04, outline);
    headGroup.add(hat, brim);
  }

  return {
    group: root,
    parts: {
      bodyGroup,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      head: headGroup,
      clipboardMesh,
      walkPhase: seed * Math.PI * 2
    }
  };
}

/**
 * Animates human walking, running, and panicked arm-flailing smoothly
 */
export function animateHumanRig(parts, dt, speed, isPanicking = false) {
  if (!parts) return;

  if (speed > 0.35) {
    parts.walkPhase += dt * (speed * 2.1);
    const swing = Math.sin(parts.walkPhase) * Math.min(0.85, speed * 0.12);

    parts.leftLeg.rotation.x = swing;
    parts.rightLeg.rotation.x = -swing;

    if (isPanicking) {
      // Throw arms up and wave wildly while fleeing!
      parts.leftArm.rotation.x = -Math.PI * 0.85 + Math.sin(parts.walkPhase * 1.4) * 0.35;
      parts.rightArm.rotation.x = -Math.PI * 0.85 - Math.sin(parts.walkPhase * 1.4) * 0.35;
      parts.leftArm.rotation.z = -0.35;
      parts.rightArm.rotation.z = 0.35;
    } else {
      parts.leftArm.rotation.x = -swing * 0.85;
      parts.rightArm.rotation.x = swing * 0.85;
      parts.leftArm.rotation.z = 0;
      parts.rightArm.rotation.z = 0;
    }

    // Lively cartoon step bounce
    parts.bodyGroup.position.y = Math.abs(Math.sin(parts.walkPhase)) * 0.08;
    parts.head.rotation.z = Math.sin(parts.walkPhase) * 0.05;
  } else {
    // Relaxed idle pose
    parts.leftLeg.rotation.x = THREE.MathUtils.lerp(parts.leftLeg.rotation.x, 0, dt * 10);
    parts.rightLeg.rotation.x = THREE.MathUtils.lerp(parts.rightLeg.rotation.x, 0, dt * 10);
    parts.leftArm.rotation.x = THREE.MathUtils.lerp(parts.leftArm.rotation.x, 0, dt * 10);
    parts.rightArm.rotation.x = THREE.MathUtils.lerp(parts.rightArm.rotation.x, 0, dt * 10);
    parts.leftArm.rotation.z = THREE.MathUtils.lerp(parts.leftArm.rotation.z, 0, dt * 10);
    parts.rightArm.rotation.z = THREE.MathUtils.lerp(parts.rightArm.rotation.z, 0, dt * 10);
    parts.bodyGroup.position.y = THREE.MathUtils.lerp(parts.bodyGroup.position.y, 0, dt * 10);
    parts.head.rotation.z = Math.sin(Date.now() * 0.003) * 0.03;
  }
}

