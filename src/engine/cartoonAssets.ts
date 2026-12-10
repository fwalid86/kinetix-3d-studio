import * as THREE from 'three';
import { StudioMaterialConfig } from '../types/studio';
import { HumanRigRefs } from './characterAnimation';

function groundGroupAtOrigin(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    group.children.forEach((child) => {
      child.position.x -= center.x;
      child.position.z -= center.z;
      child.position.y -= box.min.y;
    });
  }
}

function markShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh && !child.userData.isHelperMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function makeToonBaseMat(
  color: string,
  roughness = 0.72,
  opts?: { preserveColor?: boolean; emissive?: string; emissiveIntensity?: number; transparent?: boolean; opacity?: number }
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.02,
    clearcoat: 0,
    emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    transparent: Boolean(opts?.transparent),
    opacity: opts?.opacity ?? 1,
  });
  if (opts?.preserveColor !== false) {
    mat.userData.preserveBaseColor = true;
  }
  return mat;
}

/**
 * Stylized 3D Cartoon Hero Character with Anime/Illustration Proportions:
 * - Articulated with HumanRigRefs so all studio character actions (walk, run, wave, celebrate, talk) work.
 * - Exaggerated head-to-body ratio, oversized expressive anime eyes with specular catchlights,
 *   spiky cel-shaded hair tuft, cozy hoodie, backpack, denim shorts & chunky sneakers.
 */
function buildCartoonKidHero(): { object: THREE.Object3D; defaultMat: Partial<StudioMaterialConfig> } {
  const group = new THREE.Group();
  group.name = 'CartoonKidHero';

  const skinMat = makeToonBaseMat('#ffd8be', 0.65);
  const blushMat = makeToonBaseMat('#fb7185', 0.75);
  const lipMat = makeToonBaseMat('#e11d48', 0.55);
  const hairMat = makeToonBaseMat('#1e293b', 0.55);
  const eyeWhiteMat = makeToonBaseMat('#ffffff', 0.35);
  const irisMat = makeToonBaseMat('#2563eb', 0.3);
  const pupilMat = makeToonBaseMat('#0f172a', 0.25);
  const sparkleMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  sparkleMat.userData.preserveBaseColor = true;
  sparkleMat.userData.skipCelShading = true;

  // Primary outfit color (not marked preserveBaseColor so user color picker can tint hoodie)
  const hoodieMat = makeToonBaseMat('#f97316', 0.7, { preserveColor: false });
  const hoodTrimMat = makeToonBaseMat('#fef3c7', 0.75);
  const shortsMat = makeToonBaseMat('#1d4ed8', 0.78);
  const backpackMat = makeToonBaseMat('#0ea5e9', 0.68);
  const shoeMat = makeToonBaseMat('#facc15', 0.55);
  const soleMat = makeToonBaseMat('#ffffff', 0.7);

  // Pelvis / bodyRoot (chibi-stylized hip height ~0.68m)
  const bodyRoot = new THREE.Group();
  bodyRoot.position.set(0, 0.68, 0);
  group.add(bodyRoot);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.165, 0.15, 22), shortsMat);
  pelvis.scale.set(1.12, 1, 0.85);
  pelvis.position.set(0, 0.0, 0);
  bodyRoot.add(pelvis);

  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.04, 0);
  bodyRoot.add(upperBody);

  // Cozy flared hoodie torso
  const torsoProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.18, 0.02),
    new THREE.Vector2(0.185, 0.18),
    new THREE.Vector2(0.165, 0.36),
    new THREE.Vector2(0.125, 0.45),
    new THREE.Vector2(0.01, 0.45),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 26);
  torsoGeo.scale(1.08, 1, 0.86);
  const torso = new THREE.Mesh(torsoGeo, hoodieMat);
  upperBody.add(torso);

  // Hoodie front pocket + collar
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.06), hoodTrimMat);
  pocket.position.set(0, 0.11, 0.15);
  upperBody.add(pocket);

  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.038, 12, 24), hoodTrimMat);
  collarRing.rotation.x = Math.PI / 2 + 0.12;
  collarRing.position.set(0, 0.44, -0.01);
  upperBody.add(collarRing);

  // Cute chunky cartoon backpack
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.15), backpackMat);
  backpack.position.set(0, 0.25, -0.18);
  upperBody.add(backpack);
  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.09, 0.165), shoeMat);
  packFlap.position.set(0, 0.38, -0.18);
  upperBody.add(packFlap);

  // Short cartoon neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.11, 16), skinMat);
  neck.position.set(0, 0.47, 0);
  upperBody.add(neck);

  // Oversized Expressive Cartoon Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0.01);
  upperBody.add(headGroup);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.255, 32, 24), skinMat);
  skull.scale.set(1.04, 0.98, 1.0);
  skull.position.set(0, 0.22, 0);
  headGroup.add(skull);

  // Cute button cartoon nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 14), blushMat);
  nose.scale.set(1.0, 0.82, 1.15);
  nose.position.set(0, 0.19, 0.255);
  headGroup.add(nose);

  // Smiling cartoon mouth (accessible as human_mouth for lip sync!)
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.055, 6, 12), lipMat);
  mouth.name = 'human_mouth';
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, 0.125, 0.232);
  headGroup.add(mouth);

  // Rosy anime cheeks
  [-0.125, 0.125].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), blushMat);
    cheek.scale.set(1.3, 0.72, 0.35);
    cheek.position.set(cx, 0.165, 0.218);
    cheek.rotation.y = cx > 0 ? 0.38 : -0.38;
    cheek.userData.skipInkOutline = true;
    headGroup.add(cheek);
  });

  // Oversized Anime Eyes with crisp catchlights (skipInkOutline on inner eye layers)
  [-0.088, 0.088].forEach((ex) => {
    const yaw = ex > 0 ? 0.2 : -0.2;
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.048, 20, 16), eyeWhiteMat);
    sclera.scale.set(0.88, 1.12, 0.38);
    sclera.position.set(ex, 0.23, 0.228);
    sclera.rotation.y = yaw;
    sclera.userData.skipInkOutline = true;
    headGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.034, 18, 14), irisMat);
    iris.scale.set(0.85, 1.05, 0.36);
    iris.position.set(ex * 1.01, 0.228, 0.242);
    iris.rotation.y = yaw;
    iris.userData.skipInkOutline = true;
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 12), pupilMat);
    pupil.scale.set(0.85, 1.05, 0.35);
    pupil.position.set(ex * 1.01, 0.226, 0.251);
    pupil.rotation.y = yaw;
    pupil.userData.skipInkOutline = true;
    headGroup.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), sparkleMat);
    catchlight.scale.set(1, 1, 0.4);
    catchlight.position.set(ex + 0.014, 0.246, 0.256);
    catchlight.userData.skipInkOutline = true;
    headGroup.add(catchlight);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.06, 4, 8), hairMat);
    brow.rotation.z = Math.PI / 2 + (ex > 0 ? -0.14 : 0.14);
    brow.position.set(ex, 0.305, 0.225);
    brow.userData.skipInkOutline = true;
    headGroup.add(brow);
  });

  // Ears
  [-0.25, 0.25].forEach((earX) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), skinMat);
    ear.scale.set(0.45, 0.95, 0.65);
    ear.position.set(earX, 0.21, -0.01);
    headGroup.add(ear);
  });

  // Stylized Chunky Anime Hair Helmet + Spiky Front Locks + Cowlick Ahoge
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.275, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.scale.set(1.06, 1.04, 1.04);
  hairCap.rotation.x = -0.38;
  hairCap.position.set(0, 0.235, -0.02);
  headGroup.add(hairCap);

  const spikeAngles = [-0.62, -0.32, 0.0, 0.32, 0.62];
  spikeAngles.forEach((ang, idx) => {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 12), hairMat);
    spike.position.set(Math.sin(ang) * 0.17, 0.37 - Math.abs(idx - 2) * 0.018, 0.18);
    spike.rotation.x = Math.PI * 0.72;
    spike.rotation.z = -ang * 0.55;
    headGroup.add(spike);
  });

  const ahogeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.48, 0.02),
    new THREE.Vector3(0.04, 0.59, 0.01),
    new THREE.Vector3(0.11, 0.57, 0.03),
  ]);
  const ahoge = new THREE.Mesh(new THREE.TubeGeometry(ahogeCurve, 12, 0.018, 8, false), hairMat);
  headGroup.add(ahoge);

  // Arms
  const buildArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.21, 0.38, 0);
    armGroup.rotation.z = side * 0.14;
    upperBody.add(armGroup);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), hoodieMat);
    armGroup.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.19, 16), hoodieMat);
    upperArm.position.set(0, -0.1, 0);
    armGroup.add(upperArm);

    const forearmGroup = new THREE.Group();
    forearmGroup.position.set(0, -0.2, 0);
    forearmGroup.rotation.x = -0.18;
    armGroup.add(forearmGroup);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.054, 0.05, 16), hoodTrimMat);
    cuff.position.set(0, -0.02, 0);
    forearmGroup.add(cuff);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.16, 16), skinMat);
    forearm.position.set(0, -0.09, 0);
    forearmGroup.add(forearm);

    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.18, 0);
    forearmGroup.add(handGroup);

    const mittenHand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 16, 14), skinMat);
    mittenHand.scale.set(0.85, 1.15, 0.95);
    mittenHand.position.set(0, -0.035, 0.01);
    handGroup.add(mittenHand);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.03, 4, 8), skinMat);
    thumb.position.set(-side * 0.036, -0.02, 0.035);
    thumb.rotation.z = side * 0.45;
    handGroup.add(thumb);

    const handSocket = new THREE.Group();
    handSocket.name = side < 0 ? 'socket_handL' : 'socket_handR';
    handSocket.position.set(0, -0.045, 0.035);
    handGroup.add(handSocket);

    return { armGroup, forearmGroup, handGroup, handSocket };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs + Chunky Cartoon Sneakers
  const buildLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.095, -0.04, 0);
    bodyRoot.add(hipPivot);

    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.078, 0.19, 16), shortsMat);
    shortLeg.position.set(0, -0.09, 0);
    hipPivot.add(shortLeg);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.14, 16), skinMat);
    shin.position.set(0, -0.24, 0);
    hipPivot.add(shin);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.31, 0);
    hipPivot.add(kneePivot);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.14, 16), hoodTrimMat);
    sock.position.set(0, -0.07, 0);
    kneePivot.add(sock);

    const footPivot = new THREE.Group();
    footPivot.position.set(0, -0.15, 0);
    kneePivot.add(footPivot);

    const shoeUpper = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 14), shoeMat);
    shoeUpper.scale.set(0.88, 0.72, 1.48);
    shoeUpper.position.set(0, -0.035, 0.045);
    footPivot.add(shoeUpper);

    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.045, 0.255), soleMat);
    shoeSole.position.set(0, -0.082, 0.048);
    footPivot.add(shoeSole);

    return { hipPivot, kneePivot, footPivot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const headSocket = new THREE.Group();
  headSocket.name = 'socket_head';
  headSocket.position.set(0, 0.5, 0);
  headGroup.add(headSocket);

  const backSocket = new THREE.Group();
  backSocket.name = 'socket_back';
  backSocket.position.set(0, 0.26, -0.24);
  upperBody.add(backSocket);

  const chestSocket = new THREE.Group();
  chestSocket.name = 'socket_chest';
  chestSocket.position.set(0, 0.25, 0.19);
  upperBody.add(chestSocket);

  groundGroupAtOrigin(group);
  markShadows(group);

  const rigRefs: HumanRigRefs = {
    bodyRoot,
    upperBody,
    head: headGroup,
    armL: leftArm.armGroup,
    forearmL: leftArm.forearmGroup,
    handL: leftArm.handGroup,
    armR: rightArm.armGroup,
    forearmR: rightArm.forearmGroup,
    handR: rightArm.handGroup,
    legL: leftLeg.hipPivot,
    kneeL: leftLeg.kneePivot,
    footL: leftLeg.footPivot,
    legR: rightLeg.hipPivot,
    kneeR: rightLeg.kneePivot,
    footR: rightLeg.footPivot,
    baseBodyY: bodyRoot.position.y,
    strideScale: 0.72,
    sockets: {
      handR: rightArm.handSocket,
      handL: leftArm.handSocket,
      head: headSocket,
      back: backSocket,
      chest: chestSocket,
    },
  };
  group.userData.humanRig = rigRefs;

  return {
    object: group,
    defaultMat: {
      color: '#f97316',
      roughness: 0.7,
      metalness: 0.02,
      celShading: true,
      celBands: 3,
      celRim: 0.55,
      outlineWidth: 0.022,
      outlineColor: '#141824',
    },
  };
}

/**
 * Full 3D Stylized Cartoon Island & Village Diorama:
 * - Sculpted multi-elevation grassy island with flat central square (y = 0)
 * - Stylized cozy cottage with curved roof, chimney smoke puffs, round window & doorway
 * - Rounded chunky cartoon trees & pine puffs arranged in 3D foreground/midground/background
 * - Turquoise cartoon pond, wooden pier bridge, stepping stones, flowers & signpost
 * - Chunky 3D clouds floating around the sky for strong 3D parallax when orbiting
 */
function buildCartoonVillageIsland(): { object: THREE.Object3D; defaultMat: Partial<StudioMaterialConfig> } {
  const group = new THREE.Group();
  group.name = 'CartoonVillageIsland';

  const grassMat = makeToonBaseMat('#52c45a', 0.85, { preserveColor: false });
  const hillMat = makeToonBaseMat('#3fa34d', 0.85);
  const cliffMat = makeToonBaseMat('#a17449', 0.88);
  const stoneMat = makeToonBaseMat('#cbd5e1', 0.82);
  const waterMat = makeToonBaseMat('#38bdf8', 0.25, { transparent: true, opacity: 0.86 });
  const woodMat = makeToonBaseMat('#b46b35', 0.8);
  const creamWallMat = makeToonBaseMat('#fef3c7', 0.78);
  const roofMat = makeToonBaseMat('#ef4444', 0.68);
  const doorMat = makeToonBaseMat('#78350f', 0.75);
  const leafDarkMat = makeToonBaseMat('#22c55e', 0.78);
  const leafBrightMat = makeToonBaseMat('#84cc16', 0.78);
  const cloudMat = makeToonBaseMat('#ffffff', 0.85);
  const windowGlowMat = makeToonBaseMat('#fde047', 0.4, {
    emissive: '#fbbf24',
    emissiveIntensity: 0.45,
  });

  // 1. Sculpted 3D Island Mound (flat plaza center at y=0 for r < 7.5, gentle hills around rim)
  const islandGeo = new THREE.CylinderGeometry(16.5, 11.5, 3.2, 48, 6);
  const posAttr = islandGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const r = Math.hypot(vx, vz);
    const angle = Math.atan2(vz, vx);
    // Keep top surface near y = 0 in center, rolling hills along outer back rim
    if (vy > 1.2) {
      const hillMask = Math.max(0, Math.min(1, (r - 7.4) / 7.5));
      const backBias = Math.max(0, Math.min(1, (-vz + 5.5) / 14));
      const hillWave = 0.55 + 0.45 * Math.sin(angle * 3.0 + 0.6);
      const lift = hillMask * hillMask * (0.4 + 2.35 * backBias * hillWave);
      posAttr.setY(i, 1.6 + lift);
    } else if (vy < -1.0) {
      // Taper bottom underside organically like a floating/coastal storybook island
      const pinch = 0.72 + 0.2 * Math.sin(angle * 5.0);
      posAttr.setX(i, vx * pinch);
      posAttr.setZ(i, vz * pinch);
    }
  }
  islandGeo.computeVertexNormals();
  const islandMesh = new THREE.Mesh(islandGeo, grassMat);
  islandMesh.position.set(0, -1.6, 0);
  group.add(islandMesh);

  // Earthy cliff rim belt under grass lip
  const cliffRim = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 10.4, 2.2, 36), cliffMat);
  cliffRim.position.set(0, -1.85, 0);
  group.add(cliffRim);

  // 2. Curved Stepping-Stone Cobble Path across the 3D plaza (placed slightly above y=0)
  const stoneCoords: Array<[number, number, number]> = [
    [0, 0.8, 0.55],
    [-0.9, 2.1, 0.48],
    [-1.7, 3.4, 0.52],
    [-2.0, 4.9, 0.55],
    [1.2, 0.2, 0.5],
    [2.5, -0.5, 0.54],
    [3.8, -1.3, 0.48],
  ];
  stoneCoords.forEach(([sx, sz, sr], idx) => {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.12, 0.08, 12), stoneMat);
    stone.position.set(sx, 0.03, sz);
    stone.rotation.y = idx * 0.7;
    stone.scale.set(1.2, 1, 0.85);
    stone.userData.skipInkOutline = true;
    group.add(stone);
  });

  // 3. Cozy Cartoon Cottage at (-4.3, 0, -3.6) facing forward-right
  const cottage = new THREE.Group();
  cottage.position.set(-4.3, 0, -3.6);
  cottage.rotation.y = 0.42;
  group.add(cottage);

  const foundation = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 3.1), stoneMat);
  foundation.position.set(0, 0.175, 0);
  cottage.add(foundation);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.25, 2.8), creamWallMat);
  walls.position.set(0, 1.45, 0);
  cottage.add(walls);

  // Pitched Cartoon Roof (Beveled Extrude profile)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.15, 0);
  roofShape.lineTo(0, 1.65);
  roofShape.lineTo(2.15, 0);
  roofShape.lineTo(1.78, -0.18);
  roofShape.lineTo(0, 1.28);
  roofShape.lineTo(-1.78, -0.18);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 3.4,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -1.7);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(0, 2.48, 0);
  cottage.add(roof);

  // Cottage Chimney + Stylized Smoke Puffs
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.35, 0.56), stoneMat);
  chimney.position.set(1.05, 3.4, -0.7);
  cottage.add(chimney);
  [
    [1.05, 4.45, -0.7, 0.24],
    [1.22, 4.92, -0.76, 0.32],
    [1.42, 5.45, -0.82, 0.38],
  ].forEach(([px, py, pz, pr]) => {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 12), cloudMat);
    puff.position.set(px, py, pz);
    cottage.add(puff);
  });

  // Front Door + Awning + Glowing Circular Windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.45, 0.14), doorMat);
  door.position.set(0, 1.05, 1.42);
  cottage.add(door);

  const doorKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), windowGlowMat);
  doorKnob.position.set(0.28, 1.02, 1.51);
  doorKnob.userData.skipInkOutline = true;
  cottage.add(doorKnob);

  [-0.95, 0.95].forEach((wx) => {
    const winFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 16), doorMat);
    winFrame.rotation.x = Math.PI / 2;
    winFrame.position.set(wx, 1.65, 1.42);
    cottage.add(winFrame);

    const winPane = new THREE.Mesh(new THREE.CircleGeometry(0.29, 16), windowGlowMat);
    winPane.position.set(wx, 1.65, 1.49);
    winPane.userData.skipInkOutline = true;
    cottage.add(winPane);
  });

  // 4. Stylized Cartoon Pond & Small Arch Bridge at right-front (5.2, 0, 2.2)
  const pondRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.24, 10, 28), stoneMat);
  pondRing.rotation.x = Math.PI / 2;
  pondRing.scale.set(1.25, 0.9, 0.55);
  pondRing.position.set(5.2, 0.04, 2.2);
  group.add(pondRing);

  const pondWater = new THREE.Mesh(new THREE.CircleGeometry(2.28, 28), waterMat);
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.scale.set(1.24, 0.89, 1);
  pondWater.position.set(5.2, 0.05, 2.2);
  pondWater.userData.skipInkOutline = true;
  group.add(pondWater);

  // 5. Puffy Cartoon Trees placed across 3D depth rings (foreground, midground, background)
  const addCartoonTree = (tx: number, tz: number, scale: number, bright = false) => {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.75, 12), woodMat);
    trunk.position.set(0, 0.86, 0);
    tree.add(trunk);

    const canopyMat = bright ? leafBrightMat : leafDarkMat;
    const puffs: Array<[number, number, number, number]> = [
      [0, 2.35, 0, 1.08],
      [-0.72, 1.98, 0.28, 0.72],
      [0.75, 2.02, -0.22, 0.74],
      [0.12, 2.0, 0.72, 0.68],
      [-0.18, 2.95, -0.1, 0.68],
    ];
    puffs.forEach(([px, py, pz, pr]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 16, 14), canopyMat);
      puff.position.set(px, py, pz);
      tree.add(puff);
    });
    group.add(tree);
  };

  addCartoonTree(5.4, -4.6, 1.22, false);
  addCartoonTree(8.2, -2.1, 1.05, true);
  addCartoonTree(-8.4, -1.6, 1.15, true);
  addCartoonTree(-7.2, 4.6, 0.92, false);
  addCartoonTree(0.8, -7.8, 1.35, true);
  addCartoonTree(-3.4, -8.5, 1.18, false);
  addCartoonTree(8.8, 4.8, 0.88, false);

  // Foreground Wooden Fence & Signpost for crisp 3D parallax framing
  for (let i = 0; i < 4; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.88, 10), woodMat);
    post.position.set(-5.8 + i * 1.05, 0.44, 5.8 - i * 0.22);
    group.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.11, 0.09), woodMat);
  rail.position.set(-4.22, 0.64, 5.47);
  rail.rotation.y = 0.21;
  group.add(rail);

  // Cartoon Signpost near plaza
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.55, 10), woodMat);
  signPost.position.set(2.4, 0.77, 1.7);
  group.add(signPost);
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.44, 0.1), creamWallMat);
  signBoard.position.set(2.45, 1.36, 1.7);
  signBoard.rotation.y = -0.35;
  group.add(signBoard);

  // Colorful Stylized Flower Bushes
  const flowerColors = ['#f43f5e', '#facc15', '#c084fc', '#fb923c'];
  const flowerSpots: Array<[number, number]> = [
    [-2.1, -1.6],
    [-1.4, -2.1],
    [1.9, -2.5],
    [3.1, 3.8],
    [-3.6, 3.1],
    [6.9, 0.4],
  ];
  flowerSpots.forEach(([fx, fz], idx) => {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), hillMat);
    bush.scale.set(1.2, 0.72, 1.1);
    bush.position.set(fx, 0.2, fz);
    group.add(bush);
    const blossomMat = makeToonBaseMat(flowerColors[idx % flowerColors.length], 0.6);
    const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), blossomMat);
    blossom.position.set(fx + 0.08, 0.44, fz + 0.06);
    group.add(blossom);
  });

  // 6. Puffy 3D Cartoon Clouds orbiting at varying heights & depths for strong 3D parallax
  const cloudConfigs: Array<[number, number, number, number]> = [
    [-7.5, 6.4, -9.2, 1.2],
    [6.5, 7.2, -10.5, 1.35],
    [11.2, 5.6, -2.5, 0.95],
    [-11.5, 5.8, 2.2, 1.05],
    [0.5, 8.5, -13.5, 1.5],
  ];
  cloudConfigs.forEach(([cx, cy, cz, cs]) => {
    const cGrp = new THREE.Group();
    cGrp.position.set(cx, cy, cz);
    cGrp.scale.setScalar(cs);
    [
      [0, 0, 0, 0.92],
      [-0.78, -0.14, 0.1, 0.65],
      [0.82, -0.12, -0.08, 0.68],
      [0.12, 0.35, 0.12, 0.62],
    ].forEach(([px, py, pz, pr]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 14, 12), cloudMat);
      puff.position.set(px, py, pz);
      cGrp.add(puff);
    });
    group.add(cGrp);
  });

  markShadows(group, true, true);

  return {
    object: group,
    defaultMat: {
      color: '#52c45a',
      roughness: 0.82,
      metalness: 0.02,
      celShading: true,
      celBands: 3,
      celRim: 0.4,
      outlineWidth: 0.024,
      outlineColor: '#141824',
    },
  };
}

/**
 * Cute Floating Cartoon Companion Bot (3D cel-shaded mascot drone with glowing visor eyes).
 */
function buildCartoonCompanionBot(): { object: THREE.Object3D; defaultMat: Partial<StudioMaterialConfig> } {
  const group = new THREE.Group();
  group.name = 'CartoonCompanionBot';

  const bodyMat = makeToonBaseMat('#f8fafc', 0.45, { preserveColor: false });
  const accentMat = makeToonBaseMat('#0ea5e9', 0.5);
  const visorMat = makeToonBaseMat('#0f172a', 0.2);
  const eyeGlowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  eyeGlowMat.userData.preserveBaseColor = true;
  eyeGlowMat.userData.skipCelShading = true;
  const goldMat = makeToonBaseMat('#facc15', 0.45);

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), bodyMat);
  shell.scale.set(1.08, 0.96, 1.0);
  shell.position.set(0, 0.55, 0);
  group.add(shell);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 10, 28), accentMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 0.52, 0);
  group.add(belt);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.25, Math.PI * 0.45), visorMat);
  visor.position.set(0, 0.57, 0.14);
  visor.userData.skipInkOutline = true;
  group.add(visor);

  [-0.11, 0.11].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), eyeGlowMat);
    eye.scale.set(0.85, 1.25, 0.4);
    eye.position.set(ex, 0.58, 0.43);
    eye.userData.skipInkOutline = true;
    group.add(eye);
  });

  // Ear antennas
  [-0.45, 0.45].forEach((ax) => {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.18, 14), accentMat);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(ax, 0.58, 0);
    group.add(ear);

    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.26, 10), visorMat);
    ant.position.set(ax * 1.08, 0.76, 0);
    group.add(ant);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), goldMat);
    tip.position.set(ax * 1.08, 0.9, 0);
    group.add(tip);
  });

  groundGroupAtOrigin(group);
  markShadows(group);

  return {
    object: group,
    defaultMat: {
      color: '#f8fafc',
      roughness: 0.5,
      metalness: 0.04,
      celShading: true,
      celBands: 3,
      celRim: 0.65,
      outlineWidth: 0.02,
      outlineColor: '#141824',
    },
  };
}

export function tryBuildCartoonAsset(
  key: string,
  baseMatConfig: StudioMaterialConfig
): { object: THREE.Object3D; defaultMat: StudioMaterialConfig } | null {
  if (key === 'cartoon_kid_hero') {
    const built = buildCartoonKidHero();
    return { object: built.object, defaultMat: { ...baseMatConfig, ...built.defaultMat } };
  }
  if (key === 'cartoon_village_island') {
    const built = buildCartoonVillageIsland();
    return { object: built.object, defaultMat: { ...baseMatConfig, ...built.defaultMat } };
  }
  if (key === 'cartoon_companion_bot') {
    const built = buildCartoonCompanionBot();
    return { object: built.object, defaultMat: { ...baseMatConfig, ...built.defaultMat } };
  }
  return null;
}
