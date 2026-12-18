import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { EventBus } from '../core/EventBus';
import { ParticleManager } from '../effects/ParticleManager';
import { CollisionSystem, SpatialGrid } from '../utils/CollisionSystem';
import { EnemyDefinition, getEnemyDefinition } from './EnemyTypes';

export interface EnemyInstance {
  uid: number;
  def: EnemyDefinition;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  headMesh: THREE.Mesh;
  jawMesh: THREE.Mesh;
  torsoMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  boneMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.Material;
  shadowMat: THREE.Material;
  x: number;
  z: number;
  vx: number;
  vz: number;
  knockVx: number;
  knockVz: number;
  yaw: number;
  health: number;
  maxHealth: number;
  speed: number;
  damage: number;
  attackTimer: number;
  hitFlashTimer: number;
  walkCycle: number;
  alive: boolean;
  deathTimer: number;
  dying: boolean;
  avoidDir: number;
  stuckTimer: number;
  leftArmDetached: boolean;
  rightArmDetached: boolean;
  leftLegDetached: boolean;
  rightLegDetached: boolean;
  crawling: boolean;
  hopTimer: number;
  bloodTrailTimer: number;
  injuryCooldown: number;
  ragdollLimbVelocity: THREE.Vector4;
  ragdollAge: number;
  ragdollVelocityX: number;
  ragdollVelocityZ: number;
  ragdollAngularVelocityX: number;
  ragdollAngularVelocityZ: number;
  ragdollTargetX: number;
  ragdollTargetZ: number;
  ragdollSettled: boolean;
  ragdollSampleTimer: number;
}

interface DetachedLimb {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  life: number;
}

interface RagdollSegment {
  owner: EnemyInstance;
  object: THREE.Object3D;
  previousPosition: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  inverseMass: number;
  groundRadius: number;
}

interface RagdollJoint {
  owner: EnemyInstance;
  a: RagdollSegment;
  b: RagdollSegment;
  localAnchorA: THREE.Vector3;
  localAnchorB: THREE.Vector3;
}

export class EnemyManager {
  private enemies: EnemyInstance[] = [];
  private detachedLimbs: DetachedLimb[] = [];
  private ragdollSegments: RagdollSegment[] = [];
  private ragdollJoints: RagdollJoint[] = [];
  private testFocusUid: number | null = null;
  private group = new THREE.Group();
  private grid = new SpatialGrid<EnemyInstance>(3.5);
  private neighborScratch: EnemyInstance[] = [];
  private nextUid = 1;

  // Shared base geometries for performance
  private legGeo = new THREE.BoxGeometry(0.24, 0.78, 0.28);
  private armGeo = new THREE.BoxGeometry(0.2, 0.22, 0.78);
  private torsoGeo = new THREE.BoxGeometry(0.62, 0.86, 0.4);
  private headGeo = new THREE.BoxGeometry(0.44, 0.44, 0.44);
  private eyeGeo = new THREE.BoxGeometry(0.1, 0.08, 0.06);
  private detailBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private shadowGeo = new THREE.CircleGeometry(0.5, 14);

  constructor(
    private scene: THREE.Scene,
    private collision: CollisionSystem,
    private particles: ParticleManager,
    private audio: AudioManager,
    private events: EventBus,
  ) {
    this.group.name = 'Enemies';
    this.shadowGeo.rotateX(-Math.PI / 2);
    this.scene.add(this.group);
  }

  spawnEnemy(
    typeId: string,
    x: number,
    z: number,
    healthMult = 1,
    speedMult = 1,
    damageMult = 1,
  ): EnemyInstance {
    const def = getEnemyDefinition(typeId);
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    // Apply yaw after the prone rotation so crawlers still face the player.
    bodyPivot.rotation.order = 'YXZ';
    const bodyModel = new THREE.Group();
    bodyPivot.position.y = 1.18 * def.heightScale;
    bodyModel.position.y = -1.18 * def.heightScale;
    bodyPivot.add(bodyModel);

    const skinMat = new THREE.MeshStandardMaterial({
      color: def.skinColor,
      roughness: 0.78,
      metalness: 0.04,
    });
    const torsoMat = new THREE.MeshStandardMaterial({
      color: def.clothColor,
      roughness: 0.88,
      metalness: 0.08,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: def.pantsColor,
      roughness: 0.9,
      metalness: 0.02,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: def.id === 'juggernaut_prime' ? '#68676a' : '#55585b',
      roughness: 0.48,
      metalness: 0.68,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: '#d8cdb6',
      roughness: 0.88,
      metalness: 0.01,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#ff4b54',
      emissive: '#d71935',
      emissiveIntensity: 1.35,
      roughness: 0.32,
      metalness: 0.08,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: def.accentColor,
      roughness: ['brute', 'juggernaut', 'crusher', 'shielded', 'juggernaut_prime', 'butcher'].includes(def.id) ? 0.35 : 0.5,
      metalness: ['brute', 'juggernaut', 'crusher', 'shielded', 'juggernaut_prime', 'butcher'].includes(def.id) ? 0.72 : 0.15,
      emissive: def.id === 'exploder' ? '#7d9b1b'
        : def.id === 'disruptor' ? '#9333ea'
          : def.id === 'darkling' ? '#991b1b'
            : def.id === 'toxic' ? '#65a30d'
              : def.id === 'burned' ? '#f97316' : '#000000',
      emissiveIntensity: ['exploder', 'disruptor', 'darkling', 'toxic', 'burned'].includes(def.id) ? 0.85 : 0,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: def.id === 'darkling' ? '#020202' : def.eyeColor });
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });

    const shadow = new THREE.Mesh(this.shadowGeo, shadowMat);
    shadow.position.y = 0.03;
    shadow.scale.setScalar(def.widthScale);
    root.add(shadow);

    root.add(bodyPivot);

    // Legs
    const leftLeg = new THREE.Mesh(this.legGeo, pantsMat);
    leftLeg.name = 'LeftLeg';
    leftLeg.position.set(-0.15, 0.48, 0);
    leftLeg.castShadow = true;
    const rightLeg = new THREE.Mesh(this.legGeo, torsoMat);
    rightLeg.position.set(0.15, 0.48, 0);
    rightLeg.castShadow = true;
    bodyModel.add(leftLeg, rightLeg);

    // Torso and class-specific chest pieces share a single rigid core for ragdolling.
    const torsoGroup = new THREE.Group();
    torsoGroup.name = 'TorsoCore';
    torsoGroup.position.y = 1.18;
    const torso = new THREE.Mesh(this.torsoGeo, torsoMat);
    torso.name = 'TorsoBlock';
    torso.position.y = 0;
    torso.castShadow = true;
    torso.receiveShadow = true;
    torsoGroup.add(torso);

    bodyModel.add(torsoGroup);

    // Head + glowing eyes
    const headMesh = new THREE.Mesh(this.headGeo, skinMat);
    headMesh.name = 'HeadBlock';
    headMesh.position.set(0, 2.02, 0);
    headMesh.castShadow = true;
    const eyeL = new THREE.Mesh(this.eyeGeo, eyeMat);
    eyeL.position.set(-0.12, 0.04, 0.24);
    const eyeR = new THREE.Mesh(this.eyeGeo, eyeMat);
    eyeR.position.set(0.12, 0.04, 0.24);
    headMesh.add(eyeL, eyeR);
    bodyModel.add(headMesh);

    // Outstretched zombie arms
    const leftArm = new THREE.Mesh(this.armGeo, skinMat);
    leftArm.name = 'LeftArm';
    leftArm.position.set(-0.39, 1.48, 0.28);
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(this.armGeo, skinMat);
    rightArm.name = 'RightArm';
    rightArm.position.set(0.39, 1.48, 0.28);
    rightArm.castShadow = true;
    bodyModel.add(leftArm, rightArm);

    // Shared block-detail builder: all special silhouettes stay in the same
    // low-poly visual language and accessories follow their parent ragdoll part.
    const detail = (
      parent: THREE.Object3D,
      size: [number, number, number],
      position: [number, number, number],
      material: THREE.Material = accentMat,
      rotation: [number, number, number] = [0, 0, 0],
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(this.detailBoxGeo, material);
      mesh.scale.set(size[0], size[1], size[2]);
      mesh.position.set(position[0], position[1], position[2]);
      mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    const addHair = (parent: THREE.Object3D, width: number, height: number): void => {
      detail(parent, [width, height, 0.18], [0, 0.2, -0.08], torsoMat);
      detail(parent, [0.12, height * 0.75, 0.18], [-width * 0.38, 0.1, 0.02], torsoMat);
      detail(parent, [0.12, height * 0.65, 0.18], [width * 0.38, 0.08, 0.02], torsoMat);
    };

    const addClaws = (arm: THREE.Mesh, material: THREE.Material): void => {
      for (let finger = 0; finger < 4; finger++) {
        detail(arm, [0.055, 0.075, 0.2], [-0.12 + finger * 0.08, -0.035, 0.35], material);
      }
      detail(arm, [0.08, 0.075, 0.16], [0.19, -0.015, 0.28], material, [0, 0, -0.45]);
    };

    const addFoot = (leg: THREE.Mesh, width = 0.3, length = 0.42): void => {
      detail(leg, [width, 0.2, length], [0, -0.48, 0.14], pantsMat);
      detail(leg, [width * 0.94, 0.08, length * 0.48], [0, -0.56, 0.2], accentMat);
    };

    const addRaggedHem = (parent: THREE.Object3D, y: number, width: number): void => {
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * width * 0.19;
        detail(parent, [width * 0.16, 0.22 + (i % 2) * 0.12, 0.08], [x, y - (i % 2) * 0.06, 0.21], torsoMat, [0, 0, (i % 2 ? 1 : -1) * 0.12]);
      }
    };

    // All models share a readable, modular humanoid construction. The existing
    // ragdoll anchors remain the primary six segments; child meshes follow the
    // parent segment until the per-part physics pass adds independent joints.
    const pelvis = detail(torsoGroup, [0.48, 0.34, 0.34], [0, -0.42, 0.015], pantsMat);
    pelvis.name = 'PelvisBlock';
    const neck = detail(torsoGroup, [0.2, 0.2, 0.2], [0, 0.42, 0.02], skinMat);
    neck.name = 'NeckBlock';
    detail(torsoGroup, [0.56, 0.12, 0.4], [0, 0.28, 0.015], torsoMat);
    detail(torsoGroup, [0.52, 0.1, 0.39], [0, -0.28, 0.015], torsoMat);
    // Torn shirt panels and a dark undershirt create readable layered clothing.
    detail(torsoGroup, [0.18, 0.42, 0.035], [-0.18, 0.0, 0.205], accentMat);
    detail(torsoGroup, [0.14, 0.3, 0.035], [0.19, -0.03, 0.205], accentMat);
    addRaggedHem(torsoGroup, -0.34, 0.62);

    // Head construction: separate block jaw, brow and cheek plates.
    const jaw = detail(headMesh, [0.34, 0.18, 0.3], [0, -0.2, 0.035], skinMat);
    jaw.name = 'JawBlock';
    detail(headMesh, [0.58, 0.1, 0.14], [0, 0.15, 0.22], torsoMat);
    detail(headMesh, [0.14, 0.1, 0.09], [-0.16, 0.04, 0.26], accentMat);
    detail(headMesh, [0.14, 0.1, 0.09], [0.16, 0.04, 0.26], accentMat);
    // Recessed mouth cavity, upper teeth and a lower tongue make the square
    // face readable from the isometric camera without adding a texture atlas.
    detail(headMesh, [0.23, 0.15, 0.055], [0, -0.15, 0.245], pantsMat);
    for (let tooth = 0; tooth < 4; tooth++) {
      detail(headMesh, [0.045, 0.055, 0.045], [-0.075 + tooth * 0.05, -0.095, 0.28], boneMat);
    }
    detail(headMesh, [0.12, 0.045, 0.04], [0, -0.205, 0.27], accentMat);
    detail(headMesh, [0.08, 0.08, 0.06], [0, -0.11, 0.2], eyeMat);

    // Segmented forearms, square palms, fingers, shins and oversized shoes.
    for (const arm of [leftArm, rightArm]) {
      detail(arm, [0.2, 0.2, 0.32], [0, 0, 0.29], skinMat);
      detail(arm, [0.24, 0.22, 0.22], [0, -0.015, 0.53], skinMat);
      for (let finger = 0; finger < 3; finger++) {
        detail(arm, [0.055, 0.1, 0.16], [-0.07 + finger * 0.07, -0.12, 0.68], skinMat);
      }
      detail(arm, [0.07, 0.08, 0.16], [0.16, -0.03, 0.61], skinMat, [0, 0, -0.4]);
    }
    for (const leg of [leftLeg, rightLeg]) {
      detail(leg, [0.2, 0.24, 0.22], [0, -0.13, 0], pantsMat);
      detail(leg, [0.18, 0.3, 0.2], [0, -0.34, 0], pantsMat);
      addFoot(leg);
    }

    // Shared anatomical base, with class-specific block parts attached to the
    // torso/head/limb segments so they remain attached when the common ragdoll starts.
    switch (def.id) {
      case 'spitter':
        detail(torsoGroup, [0.34, 0.42, 0.3], [0, -0.14, 0.26], accentMat);
        detail(torsoGroup, [0.14, 0.14, 0.14], [-0.25, 0.1, 0.2], accentMat);
        detail(torsoGroup, [0.14, 0.14, 0.14], [0.25, 0.1, 0.2], accentMat);
        detail(headMesh, [0.22, 0.14, 0.16], [0, -0.12, 0.26], accentMat);
        break;
      case 'screamer':
        addHair(headMesh, 0.52, 0.24);
        detail(headMesh, [0.16, 0.22, 0.08], [0, -0.16, 0.27], accentMat);
        break;
      case 'child_screamer':
        headMesh.scale.set(0.82, 0.82, 0.82);
        addHair(headMesh, 0.54, 0.28);
        detail(headMesh, [0.15, 0.18, 0.08], [0, -0.16, 0.26], accentMat);
        detail(torsoGroup, [0.2, 0.26, 0.12], [-0.34, -0.18, 0.2], accentMat);
        break;
      case 'lurker':
        leftArm.scale.set(1.08, 1.0, 1.28);
        rightArm.scale.set(1.08, 1.0, 1.28);
        leftArm.position.y -= 0.22;
        rightArm.position.y -= 0.22;
        headMesh.rotation.x = 0.2;
        torsoGroup.rotation.x = -0.12;
        break;
      case 'leaper':
        leftLeg.scale.set(1.12, 1.3, 1.18);
        rightLeg.scale.set(1.12, 1.3, 1.18);
        detail(leftLeg, [0.28, 0.14, 0.42], [0, -0.22, 0.13], accentMat);
        detail(rightLeg, [0.28, 0.14, 0.42], [0, -0.22, 0.13], accentMat);
        break;
      case 'disruptor':
        detail(torsoGroup, [0.12, 0.48, 0.12], [-0.27, 0.02, 0.2], accentMat);
        detail(torsoGroup, [0.12, 0.48, 0.12], [0.27, 0.02, 0.2], accentMat);
        detail(headMesh, [0.06, 0.34, 0.08], [-0.2, 0, 0.25], accentMat);
        detail(headMesh, [0.06, 0.34, 0.08], [0.2, 0, 0.25], accentMat);
        break;
      case 'juggernaut':
        leftArm.scale.set(1.5, 1.55, 1.2);
        rightArm.scale.set(1.5, 1.55, 1.2);
        detail(torsoGroup, [0.92, 0.5, 0.52], [0, 0.16, 0.02], accentMat);
        detail(torsoGroup, [0.42, 0.38, 0.42], [-0.48, 0.28, 0], accentMat);
        detail(torsoGroup, [0.42, 0.38, 0.42], [0.48, 0.28, 0], accentMat);
        break;
      case 'crusher':
        leftArm.scale.set(1.8, 1.75, 1.35);
        rightArm.scale.set(1.8, 1.75, 1.35);
        detail(leftArm, [0.28, 0.28, 0.36], [0, 0, 0.1], accentMat);
        detail(rightArm, [0.28, 0.28, 0.36], [0, 0, 0.1], accentMat);
        detail(torsoGroup, [0.88, 0.45, 0.44], [0, 0.08, 0.03], accentMat);
        break;
      case 'shielded':
        detail(torsoGroup, [0.82, 0.94, 0.16], [0, -0.02, 0.34], accentMat);
        detail(torsoGroup, [0.92, 0.12, 0.2], [0, 0.48, 0.34], accentMat);
        break;
      case 'mutant':
        for (const side of [-1, 1]) {
          detail(torsoGroup, [0.16, 0.52, 0.18], [side * 0.38, 0.26, -0.12], accentMat, [0, 0, side * -0.38]);
          detail(torsoGroup, [0.13, 0.34, 0.16], [side * 0.28, -0.02, -0.25], accentMat, [side * 0.35, 0, 0]);
        }
        break;
      case 'blind':
        detail(headMesh, [0.54, 0.14, 0.18], [0, 0.06, 0.25], accentMat);
        detail(headMesh, [0.18, 0.08, 0.08], [0, -0.12, 0.28], torsoMat);
        break;
      case 'climber':
        leftArm.scale.set(1.0, 1.0, 1.32);
        rightArm.scale.set(1.0, 1.0, 1.32);
        addClaws(leftArm, accentMat);
        addClaws(rightArm, accentMat);
        detail(leftLeg, [0.26, 0.16, 0.22], [0, -0.12, 0.1], accentMat);
        detail(rightLeg, [0.26, 0.16, 0.22], [0, -0.12, 0.1], accentMat);
        break;
      case 'fused':
        detail(torsoGroup, [0.42, 0.42, 0.42], [-0.42, 0.44, -0.02], skinMat);
        detail(torsoGroup, [0.12, 0.1, 0.08], [-0.52, 0.44, 0.21], eyeMat);
        detail(torsoGroup, [0.12, 0.1, 0.08], [-0.32, 0.44, 0.21], eyeMat);
        detail(torsoGroup, [0.16, 0.18, 0.5], [-0.56, 0.02, 0.25], skinMat, [0, 0, -0.1]);
        break;
      case 'broodmother':
        detail(torsoGroup, [0.64, 0.72, 0.6], [0, -0.28, 0.16], accentMat);
        addHair(headMesh, 0.56, 0.2);
        break;
      case 'darkling': {
        detail(headMesh, [0.23, 0.2, 0.07], [-0.12, 0.04, 0.285], accentMat);
        detail(headMesh, [0.23, 0.2, 0.07], [0.12, 0.04, 0.285], accentMat);
        detail(headMesh, [0.1, 0.09, 0.05], [-0.12, 0.04, 0.33], eyeMat);
        detail(headMesh, [0.1, 0.09, 0.05], [0.12, 0.04, 0.33], eyeMat);
        break;
      }
      case 'tentacle_mutant':
        for (let tentacle = 0; tentacle < 4; tentacle++) {
          const side = tentacle % 2 === 0 ? -1 : 1;
          const row = Math.floor(tentacle / 2);
          const x = side * (0.24 + row * 0.08);
          const baseY = 0.28 - row * 0.2;
          detail(torsoGroup, [0.18, 0.18, 0.22], [x, baseY, -0.24], accentMat);
          detail(torsoGroup, [0.16, 0.16, 0.72], [x + side * 0.16, baseY + 0.14, -0.58], accentMat, [0.35, 0, side * -0.24]);
          detail(torsoGroup, [0.14, 0.14, 0.42], [x + side * 0.24, baseY + 0.34, -0.96], accentMat, [0.45, 0, side * -0.35]);
        }
        break;
      case 'drowned':
        for (let side = -1; side <= 1; side += 2) {
          detail(torsoGroup, [0.12, 0.38, 0.16], [side * 0.22, 0.25, -0.22], accentMat, [0, 0, side * -0.2]);
          detail(leftArm, [0.08, 0.24, 0.18], [side * -0.06, 0.08, 0.02], accentMat);
        }
        break;
      case 'burned':
        detail(torsoGroup, [0.48, 0.12, 0.4], [0.08, 0.2, 0.2], accentMat);
        detail(leftArm, [0.12, 0.18, 0.24], [0.02, 0.02, 0.02], accentMat);
        detail(rightArm, [0.12, 0.18, 0.24], [-0.02, -0.03, 0.02], accentMat);
        break;
      case 'frostbitten':
        for (const side of [-1, 1]) {
          detail(torsoGroup, [0.12, 0.44, 0.14], [side * 0.32, 0.32, -0.05], accentMat, [0, 0, side * -0.3]);
          detail(torsoGroup, [0.12, 0.3, 0.12], [side * 0.16, 0.42, -0.2], accentMat, [0.3, 0, side * 0.24]);
        }
        break;
      case 'toxic':
        detail(torsoGroup, [0.46, 0.5, 0.42], [0.02, 0.06, 0.22], accentMat);
        detail(torsoGroup, [0.14, 0.32, 0.14], [-0.36, -0.06, -0.04], accentMat);
        detail(torsoGroup, [0.14, 0.32, 0.14], [0.36, -0.06, -0.04], accentMat);
        break;
      case 'excavated':
        for (let stone = 0; stone < 4; stone++) {
          const side = stone % 2 === 0 ? -1 : 1;
          detail(torsoGroup, [0.18, 0.16, 0.16], [side * (0.18 + Math.floor(stone / 2) * 0.18), 0.26 - Math.floor(stone / 2) * 0.18, -0.22], accentMat);
        }
        detail(leftArm, [0.32, 0.18, 0.22], [0, -0.02, 0.16], accentMat);
        break;
      case 'abomination':
        detail(torsoGroup, [0.82, 0.38, 0.34], [0, 0.34, -0.06], accentMat);
        for (const side of [-1, 1]) {
          detail(torsoGroup, [0.24, 0.18, 0.48], [side * 0.6, 0.18, -0.02], skinMat, [0, 0, side * 0.22]);
          detail(torsoGroup, [0.2, 0.16, 0.42], [side * 0.76, 0.06, 0.18], skinMat, [0.2, 0, side * 0.35]);
        }
        break;
      case 'butcher':
        rightArm.scale.set(1.5, 1.5, 1.3);
        detail(rightArm, [0.28, 0.24, 0.42], [0, -0.02, 0.16], accentMat);
        detail(rightArm, [0.72, 0.12, 0.24], [0, 0.02, 0.5], accentMat, [0, 0, -0.04]);
        detail(rightArm, [0.16, 0.72, 0.2], [0, -0.36, 0.55], accentMat, [0, 0, -0.08]);
        break;
      case 'nest_mother':
        detail(torsoGroup, [1.28, 0.66, 1.08], [0, -0.72, -0.1], accentMat);
        for (const side of [-1, 1]) {
          detail(torsoGroup, [0.34, 0.32, 0.32], [side * 0.62, -0.5, 0.3], accentMat);
          detail(torsoGroup, [0.24, 0.24, 0.24], [side * 0.62, -0.5, 0.48], eyeMat);
        }
        break;
      case 'juggernaut_prime':
        leftArm.scale.set(1.8, 1.8, 1.55);
        rightArm.scale.set(1.65, 1.7, 1.45);
        detail(torsoGroup, [1.08, 0.68, 0.58], [0, 0.12, 0.02], accentMat);
        for (const side of [-1, 1]) {
          detail(torsoGroup, [0.5, 0.42, 0.5], [side * 0.56, 0.34, 0], accentMat);
          detail(torsoGroup, [0.44, 0.48, 0.18], [side * 0.28, -0.28, 0.29], accentMat);
        }
        break;
      case 'hollow':
        leftArm.scale.set(0.9, 1.2, 1.7);
        rightArm.scale.set(0.9, 1.2, 1.7);
        leftLeg.scale.set(0.82, 1.75, 0.92);
        rightLeg.scale.set(0.82, 1.75, 0.92);
        detail(headMesh, [0.16, 0.46, 0.2], [0, -0.2, 0.24], accentMat);
        addClaws(leftArm, accentMat);
        addClaws(rightArm, accentMat);
        break;
      default:
        break;
    }

    // Reference-sheet pass: silhouette and signature construction details.
    // Each component is a simple rectangular prism so the models stay within
    // the project's voxel art direction and remain inexpensive in a horde.
    const addPlate = (
      parent: THREE.Object3D,
      size: [number, number, number],
      position: [number, number, number],
      rotation: [number, number, number] = [0, 0, 0],
    ): THREE.Mesh => detail(parent, size, position, accentMat, rotation);
    const addArmorPlate = (
      parent: THREE.Object3D,
      size: [number, number, number],
      position: [number, number, number],
      rotation: [number, number, number] = [0, 0, 0],
    ): THREE.Mesh => detail(parent, size, position, armorMat, rotation);

    const addSpike = (parent: THREE.Object3D, x: number, y: number, z: number, size = 0.16): void => {
      addPlate(parent, [size, size * 1.8, size], [x, y, z], [0, 0, x < 0 ? 0.28 : -0.28]);
    };

    const addSecondArm = (side: -1 | 1, y: number, z: number, length: number): void => {
      // Each secondary arm is a named modular assembly rather than a cluster
      // of blocks baked into the torso. This gives later animation/ragdoll
      // passes a stable component root and clear shoulder/elbow/wrist layout.
      const armRoot = new THREE.Group();
      armRoot.name = `SecondaryArm_${side < 0 ? 'L' : 'R'}_${Math.round(y * 100)}`;
      armRoot.position.set(side * 0.48, y, z);
      torsoGroup.add(armRoot);
      const upper = detail(armRoot, [0.28, length * 0.42, 0.3], [side * 0.06, -length * 0.18, 0], skinMat, [0, 0, side * -0.22]);
      upper.name = 'UpperArm';
      const elbow = detail(armRoot, [0.3, 0.26, 0.3], [side * 0.12, -length * 0.38, 0.04], accentMat);
      elbow.name = 'ElbowJoint';
      const forearm = detail(armRoot, [0.25, length * 0.4, 0.28], [side * 0.2, -length * 0.62, length * 0.04], skinMat, [0, 0, side * -0.38]);
      forearm.name = 'Forearm';
      const palm = detail(armRoot, [0.3, 0.24, 0.34], [side * 0.3, -length * 0.84, length * 0.08], skinMat);
      palm.name = 'Hand';
      for (let finger = 0; finger < 4; finger++) {
        detail(armRoot, [0.065, 0.18, 0.09], [side * (0.18 + finger * 0.08), -length * 0.98, length * 0.12], skinMat);
      }
    };

    const addTentacle = (parent: THREE.Object3D, x: number, y: number, z: number, length: number, bend: number): void => {
      const tentacleRoot = new THREE.Group();
      tentacleRoot.name = 'SegmentedTentacle';
      tentacleRoot.position.set(x, y, z);
      parent.add(tentacleRoot);
      const segments = 5;
      for (let segment = 0; segment < segments; segment++) {
        const t = (segment + 0.5) / segments;
        const width = 0.18 * (1 - t * 0.48);
        const part = detail(tentacleRoot, [width, width, length / segments * 1.18],
          [bend * t * t, Math.sin(t * Math.PI) * 0.22, -length * t],
          accentMat, [0.2 + t * 0.45, 0, bend * t * 0.5]);
        part.name = `TentacleSegment_${segment + 1}`;
      }
      detail(tentacleRoot, [0.12, 0.12, 0.18], [bend, 0.12, -length], skinMat).name = 'TentacleTip';
    };

    switch (def.id) {
      case 'walker':
        // Baseline reference: long hunched silhouette, separated block limbs,
        // pale torn shirt, dark trousers, square jaw and oversized feet.
        bodyPivot.rotation.x = -0.08;
        headMesh.scale.set(1.04, 1.02, 1.0);
        addPlate(torsoGroup, [0.12, 0.36, 0.04], [-0.25, -0.02, 0.22]);
        addPlate(torsoGroup, [0.1, 0.26, 0.04], [0.24, 0.02, 0.22]);
        break;
      case 'runner':
        bodyPivot.rotation.x = -0.24;
        leftArm.rotation.x = -0.2;
        rightArm.rotation.x = -0.2;
        leftLeg.scale.set(0.88, 1.22, 0.92);
        rightLeg.scale.set(0.88, 1.22, 0.92);
        leftLeg.rotation.x = -0.12;
        rightLeg.rotation.x = 0.12;
        addFoot(leftLeg, 0.24, 0.34);
        addFoot(rightLeg, 0.24, 0.34);
        break;
      case 'brute':
        headMesh.scale.set(0.78, 0.8, 0.82);
        torso.scale.set(1.28, 1.2, 1.16);
        leftArm.scale.set(1.9, 1.7, 1.55);
        rightArm.scale.set(1.9, 1.7, 1.55);
        leftLeg.scale.set(1.5, 1.28, 1.3);
        rightLeg.scale.set(1.5, 1.28, 1.3);
        detail(torsoGroup, [0.42, 0.38, 0.44], [-0.55, 0.22, 0.02], skinMat);
        detail(torsoGroup, [0.42, 0.38, 0.44], [0.55, 0.22, 0.02], skinMat);
        detail(torsoGroup, [0.96, 0.42, 0.12], [0, 0.12, 0.25], torsoMat);
        break;
      case 'exploder': {
        const bellyRoot = new THREE.Group();
        bellyRoot.name = 'ExploderBellyWeakPoint';
        torsoGroup.add(bellyRoot);
        addPlate(bellyRoot, [0.72, 0.72, 0.58], [0, -0.16, 0.22]);
        addPlate(bellyRoot, [0.58, 0.22, 0.62], [0, -0.34, 0.25]);
        addPlate(bellyRoot, [0.12, 0.42, 0.08], [-0.2, -0.12, 0.53], [0, 0, -0.35]);
        addPlate(bellyRoot, [0.1, 0.34, 0.08], [0.18, -0.2, 0.53], [0, 0, 0.42]);
        addPlate(bellyRoot, [0.12, 0.18, 0.08], [0.02, 0.12, 0.51]);
        detail(bellyRoot, [0.22, 0.24, 0.08], [0, -0.12, 0.58], coreMat).name = 'InfectedBellyCore';
        addRaggedHem(torsoGroup, -0.5, 0.8);
        break;
      }
      case 'spitter': {
        const throatRoot = new THREE.Group();
        throatRoot.name = 'SpitterThroatAndJawGrowth';
        throatRoot.position.set(0, 0.12, 0.16);
        torsoGroup.add(throatRoot);
        addPlate(throatRoot, [0.36, 0.42, 0.36], [0, 0.08, 0.02]);
        addPlate(throatRoot, [0.26, 0.28, 0.25], [0, -0.14, 0.14]);
        detail(throatRoot, [0.18, 0.2, 0.08], [0, -0.08, 0.28], coreMat).name = 'AcidThroatSac';
        addPlate(headMesh, [0.32, 0.13, 0.2], [0, -0.27, 0.28]);
        addPlate(headMesh, [0.18, 0.08, 0.12], [0, -0.36, 0.3]);
        for (const [x, y, s] of [[-0.38, 0.28, 0.18], [0.38, 0.22, 0.14], [-0.32, -0.08, 0.12], [0.28, -0.18, 0.13]] as Array<[number, number, number]>) {
          addPlate(torsoGroup, [s, s, s], [x, y, -0.18]);
        }
        break;
      }
      case 'screamer':
        headMesh.scale.set(0.94, 1.06, 0.94);
        addPlate(headMesh, [0.12, 0.34, 0.14], [-0.25, 0.16, -0.08]);
        addPlate(headMesh, [0.12, 0.32, 0.14], [0.25, 0.16, -0.08]);
        addPlate(headMesh, [0.2, 0.26, 0.1], [0, -0.2, 0.27], [0, 0, 0.1]);
        break;
      case 'child_screamer':
        headMesh.scale.set(1.12, 1.08, 1.08);
        leftLeg.scale.set(0.82, 0.76, 0.82);
        rightLeg.scale.set(0.82, 0.76, 0.82);
        leftArm.scale.set(0.78, 0.8, 0.78);
        rightArm.scale.set(0.78, 0.8, 0.78);
        addPlate(torsoGroup, [0.2, 0.24, 0.12], [-0.34, -0.12, 0.22]);
        break;
      case 'lurker':
        bodyPivot.rotation.x = -0.42;
        torsoGroup.rotation.x = -0.26;
        headMesh.rotation.x = 0.32;
        leftArm.scale.set(1.18, 1.12, 1.65);
        rightArm.scale.set(1.18, 1.12, 1.65);
        leftLeg.scale.set(0.92, 0.82, 1.12);
        rightLeg.scale.set(0.92, 0.82, 1.12);
        addClaws(leftArm, accentMat);
        addClaws(rightArm, accentMat);
        break;
      case 'leaper':
        bodyPivot.rotation.x = -0.2;
        leftLeg.scale.set(1.45, 1.38, 1.28);
        rightLeg.scale.set(1.45, 1.38, 1.28);
        addPlate(leftLeg, [0.28, 0.18, 0.38], [0, -0.1, 0.15]);
        addPlate(rightLeg, [0.28, 0.18, 0.38], [0, -0.1, 0.15]);
        addFoot(leftLeg, 0.34, 0.5);
        addFoot(rightLeg, 0.34, 0.5);
        break;
      case 'disruptor':
        for (let i = 0; i < 5; i++) addSpike(torsoGroup, (i - 2) * 0.13, 0.24 + (i % 2) * 0.1, -0.26, 0.12);
        addPlate(headMesh, [0.08, 0.42, 0.08], [-0.23, 0.08, 0.22]);
        addPlate(headMesh, [0.08, 0.42, 0.08], [0.23, 0.08, 0.22]);
        break;
      case 'juggernaut':
        headMesh.scale.set(0.76, 0.78, 0.76);
        leftArm.scale.set(2.1, 2.0, 1.8);
        rightArm.scale.set(2.1, 2.0, 1.8);
        leftLeg.scale.set(1.55, 1.4, 1.45);
        rightLeg.scale.set(1.55, 1.4, 1.45);
        addPlate(torsoGroup, [0.9, 0.58, 0.62], [0, 0.12, 0.18]);
        addPlate(torsoGroup, [0.5, 0.42, 0.5], [-0.52, 0.3, 0.02]);
        addPlate(torsoGroup, [0.5, 0.42, 0.5], [0.52, 0.3, 0.02]);
        addPlate(leftArm, [0.28, 0.26, 0.28], [0, 0, 0.36]);
        addPlate(rightArm, [0.28, 0.26, 0.28], [0, 0, 0.36]);
        break;
      case 'crusher':
        headMesh.scale.set(0.72, 0.76, 0.72);
        leftArm.scale.set(2.3, 2.4, 1.9);
        rightArm.scale.set(2.3, 2.4, 1.9);
        addPlate(leftArm, [0.4, 0.4, 0.48], [0, 0, 0.34]);
        addPlate(rightArm, [0.4, 0.4, 0.48], [0, 0, 0.34]);
        addPlate(torsoGroup, [1.08, 0.64, 0.6], [0, 0.08, 0.05]);
        break;
      case 'shielded': {
        const shieldRoot = new THREE.Group();
        shieldRoot.name = 'RiotShieldModule';
        shieldRoot.position.set(0, -0.02, 0.48);
        torsoGroup.add(shieldRoot);
        addPlate(shieldRoot, [0.78, 1.02, 0.18], [0, 0, 0]);
        addArmorPlate(shieldRoot, [0.9, 0.08, 0.22], [0, 0.5, 0]);
        addArmorPlate(shieldRoot, [0.9, 0.08, 0.22], [0, -0.5, 0]);
        addArmorPlate(shieldRoot, [0.08, 0.94, 0.22], [-0.4, 0, 0]);
        addArmorPlate(shieldRoot, [0.08, 0.94, 0.22], [0.4, 0, 0]);
        addArmorPlate(shieldRoot, [0.12, 0.52, 0.08], [-0.18, 0, -0.16], [0, 0, -0.1]);
        addArmorPlate(shieldRoot, [0.12, 0.52, 0.08], [0.18, 0, -0.16], [0, 0, 0.1]);
        break;
      }
      case 'mutant':
        for (let i = 0; i < 7; i++) addSpike(torsoGroup, (i - 3) * 0.12, 0.3 + (i % 2) * 0.12, -0.25, 0.16);
        addPlate(torsoGroup, [0.22, 0.4, 0.2], [-0.36, 0.0, 0.2]);
        addPlate(torsoGroup, [0.22, 0.4, 0.2], [0.36, -0.12, 0.2]);
        break;
      case 'blind':
        addPlate(headMesh, [0.58, 0.18, 0.3], [0, 0.04, 0.27]);
        addPlate(headMesh, [0.16, 0.1, 0.18], [-0.18, 0.0, 0.44]);
        addPlate(headMesh, [0.16, 0.1, 0.18], [0.18, 0.0, 0.44]);
        break;
      case 'climber':
        bodyPivot.rotation.x = 0.1;
        leftArm.scale.set(1.05, 1.05, 1.5);
        rightArm.scale.set(1.05, 1.05, 1.5);
        addClaws(leftArm, accentMat);
        addClaws(rightArm, accentMat);
        for (let i = 0; i < 3; i++) {
          detail(leftLeg, [0.06, 0.08, 0.18], [-0.1 + i * 0.1, -0.15, 0.14], accentMat);
          detail(rightLeg, [0.06, 0.08, 0.18], [-0.1 + i * 0.1, -0.15, 0.14], accentMat);
        }
        break;
      case 'fused':
        // Second head/neck and an extra arm mass make the conjoined anatomy legible.
        addPlate(torsoGroup, [0.38, 0.38, 0.38], [-0.42, 0.5, 0.0]);
        detail(torsoGroup, [0.2, 0.18, 0.2], [-0.42, 0.27, 0.02], skinMat);
        detail(torsoGroup, [0.2, 0.62, 0.22], [-0.62, -0.02, 0.02], skinMat, [0, 0, -0.4]);
        addSecondArm(-1, -0.12, 0.12, 0.68);
        break;
      case 'broodmother': {
        const spawnSac = new THREE.Group();
        spawnSac.name = 'BroodmotherSpawnSac';
        torsoGroup.add(spawnSac);
        addPlate(spawnSac, [0.78, 0.88, 0.72], [0, -0.36, 0.24]);
        addPlate(spawnSac, [0.56, 0.5, 0.5], [0, -0.38, 0.5]);
        detail(spawnSac, [0.2, 0.24, 0.08], [0, -0.38, 0.78], coreMat).name = 'SpawnSacCore';
        for (const side of [-1, 1]) {
          addPlate(spawnSac, [0.18, 0.44, 0.18], [side * 0.4, 0.1, -0.2]);
        }
        addHair(headMesh, 0.64, 0.28);
        break;
      }
      case 'darkling':
        // Red rim and glossy black eye centres are separate high-contrast layers.
        addPlate(headMesh, [0.26, 0.22, 0.08], [-0.13, 0.04, 0.29]);
        addPlate(headMesh, [0.26, 0.22, 0.08], [0.13, 0.04, 0.29]);
        addPlate(headMesh, [0.12, 0.12, 0.06], [-0.13, 0.04, 0.34],);
        addPlate(headMesh, [0.12, 0.12, 0.06], [0.13, 0.04, 0.34]);
        for (let i = 0; i < 4; i++) addSpike(torsoGroup, (i - 1.5) * 0.16, 0.28, -0.24, 0.1);
        break;
      case 'tentacle_mutant':
        for (let i = 0; i < 5; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          addTentacle(torsoGroup, side * (0.22 + Math.floor(i / 2) * 0.08), 0.3 - Math.floor(i / 2) * 0.16, -0.22, 1.15 + (i % 3) * 0.2, side * 0.42);
        }
        break;
      case 'drowned':
        addPlate(torsoGroup, [0.12, 0.42, 0.12], [-0.28, 0.22, -0.24], [0, 0, -0.32]);
        addPlate(torsoGroup, [0.12, 0.36, 0.12], [0.25, 0.02, -0.24], [0, 0, 0.28]);
        addPlate(headMesh, [0.14, 0.32, 0.12], [-0.24, 0.22, -0.12], [0, 0, -0.5]);
        addPlate(torsoGroup, [0.2, 0.08, 0.28], [0.12, -0.08, 0.24]);
        break;
      case 'burned':
        for (let i = 0; i < 6; i++) {
          addPlate(torsoGroup, [0.12 + (i % 2) * 0.06, 0.16, 0.06], [-0.25 + (i % 3) * 0.24, 0.22 - Math.floor(i / 3) * 0.28, 0.24]);
        }
        addPlate(headMesh, [0.18, 0.18, 0.1], [0.2, 0.16, 0.24]);
        break;
      case 'frostbitten':
        for (let i = 0; i < 7; i++) addSpike(torsoGroup, (i - 3) * 0.1, 0.28 + (i % 2) * 0.12, -0.24, 0.14);
        addSpike(headMesh, -0.22, 0.3, -0.1, 0.14);
        addSpike(headMesh, 0.2, 0.3, -0.1, 0.14);
        break;
      case 'toxic':
        addPlate(torsoGroup, [0.52, 0.62, 0.52], [0, -0.1, 0.2]);
        for (const side of [-1, 1]) {
          addPlate(torsoGroup, [0.14, 0.3, 0.14], [side * 0.34, 0.22, -0.22]);
        }
        addPlate(headMesh, [0.12, 0.12, 0.08], [-0.12, -0.16, 0.27]);
        addPlate(headMesh, [0.12, 0.12, 0.08], [0.12, -0.16, 0.27]);
        break;
      case 'excavated':
        addPlate(torsoGroup, [0.62, 0.14, 0.5], [0, 0.3, -0.18]);
        for (let i = 0; i < 5; i++) addSpike(torsoGroup, (i - 2) * 0.14, 0.28, -0.28, 0.12);
        addPlate(leftArm, [0.28, 0.2, 0.32], [0, -0.04, 0.38]);
        addPlate(rightArm, [0.28, 0.2, 0.32], [0, -0.04, 0.38]);
        break;
      case 'abomination':
        headMesh.scale.set(1.2, 1.16, 1.16);
        leftArm.scale.set(2.5, 2.4, 2.1);
        rightArm.scale.set(2.5, 2.4, 2.1);
        leftLeg.scale.set(2.0, 1.9, 1.8);
        rightLeg.scale.set(2.0, 1.9, 1.8);
        addSecondArm(-1, 0.26, -0.12, 1.0);
        addSecondArm(1, 0.26, -0.12, 1.0);
        addSecondArm(-1, -0.18, -0.12, 0.82);
        addSecondArm(1, -0.18, -0.12, 0.82);
        for (let i = 0; i < 8; i++) addSpike(torsoGroup, (i - 3.5) * 0.18, 0.42 + (i % 2) * 0.16, -0.3, 0.22);
        break;
      case 'butcher': {
        headMesh.scale.set(0.9, 0.9, 0.9);
        rightArm.scale.set(2.2, 2.2, 1.8);
        const cleaverRoot = new THREE.Group();
        cleaverRoot.name = 'ButcherCleaverWeapon';
        cleaverRoot.position.set(0, -0.02, 0.38);
        rightArm.add(cleaverRoot);
        addArmorPlate(cleaverRoot, [0.24, 0.3, 0.28], [0, 0, 0]);
        addArmorPlate(cleaverRoot, [0.82, 0.16, 0.5], [0, -0.04, 0.3]);
        addArmorPlate(cleaverRoot, [0.16, 0.88, 0.5], [0.32, -0.32, 0.3]);
        addArmorPlate(cleaverRoot, [0.08, 0.72, 0.14], [-0.28, -0.32, 0.3]);
        addPlate(torsoGroup, [0.9, 0.72, 0.12], [0, 0.04, 0.25]);
        break;
      }
      case 'nest_mother':
        leftLeg.scale.set(1.1, 0.65, 1.2);
        rightLeg.scale.set(1.1, 0.65, 1.2);
        addPlate(torsoGroup, [1.5, 0.9, 1.3], [0, -0.72, -0.18]);
        for (let i = 0; i < 6; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          addPlate(torsoGroup, [0.34, 0.34, 0.34], [side * (0.58 + Math.floor(i / 2) * 0.12), -0.56 + Math.floor(i / 2) * 0.24, 0.38]);
          addTentacle(torsoGroup, side * (0.62 + Math.floor(i / 2) * 0.12), -0.34 + Math.floor(i / 2) * 0.18, -0.35, 0.95, side * 0.5);
        }
        break;
      case 'juggernaut_prime': {
        const armorRoot = new THREE.Group();
        armorRoot.name = 'JuggernautPrimeArmorAssembly';
        torsoGroup.add(armorRoot);
        leftArm.scale.set(1.8, 1.8, 1.55);
        rightArm.scale.set(1.65, 1.7, 1.45);
        addArmorPlate(armorRoot, [1.4, 1.0, 0.8], [0, 0.05, 0.28]);
        addArmorPlate(armorRoot, [0.86, 0.64, 0.66], [-0.76, 0.5, 0.02]);
        addArmorPlate(armorRoot, [0.86, 0.64, 0.66], [0.76, 0.5, 0.02]);
        addArmorPlate(armorRoot, [1.05, 0.22, 0.72], [0, 0.58, -0.08]);
        addArmorPlate(armorRoot, [0.42, 0.38, 0.22], [-0.42, -0.02, 0.3]);
        addArmorPlate(armorRoot, [0.42, 0.38, 0.22], [0.42, -0.02, 0.3]);
        addArmorPlate(armorRoot, [0.32, 0.42, 0.24], [-0.76, -0.2, 0.02]);
        addArmorPlate(armorRoot, [0.32, 0.42, 0.24], [0.76, -0.2, 0.02]);
        addArmorPlate(leftArm, [0.42, 0.38, 0.22], [0, 0.02, 0.3]);
        addArmorPlate(rightArm, [0.42, 0.38, 0.22], [0, 0.02, 0.3]);
        addArmorPlate(leftLeg, [0.32, 0.38, 0.24], [0, -0.1, 0.02]);
        addArmorPlate(rightLeg, [0.32, 0.38, 0.24], [0, -0.1, 0.02]);
        addArmorPlate(leftLeg, [0.3, 0.18, 0.28], [0, -0.36, 0.02]);
        addArmorPlate(rightLeg, [0.3, 0.18, 0.28], [0, -0.36, 0.02]);
        addArmorPlate(headMesh, [0.68, 0.18, 0.18], [0, 0.22, 0.26]);
        detail(torsoGroup, [0.32, 0.32, 0.1], [0, 0.04, 0.48], coreMat).name = 'ChestWeakPoint';
        detail(armorRoot, [0.16, 0.16, 0.08], [-0.76, 0.5, 0.38], coreMat).name = 'LeftShoulderCore';
        detail(armorRoot, [0.16, 0.16, 0.08], [0.76, 0.5, 0.38], coreMat).name = 'RightShoulderCore';
        break;
      }
      case 'hollow': {
        headMesh.scale.set(0.86, 1.12, 0.86);
        leftArm.scale.set(0.72, 1.6, 2.2);
        rightArm.scale.set(0.72, 1.6, 2.2);
        leftLeg.scale.set(0.72, 1.8, 0.8);
        rightLeg.scale.set(0.72, 1.8, 0.8);
        for (let rib = 0; rib < 6; rib++) {
          const y = 0.28 - rib * 0.12;
          const spread = 0.2 + rib * 0.025;
          detail(torsoGroup, [spread, 0.09, 0.14], [-spread * 0.7, y, 0.22], boneMat, [0, 0, -0.32]);
          detail(torsoGroup, [spread, 0.09, 0.14], [spread * 0.7, y, 0.22], boneMat, [0, 0, 0.32]);
        }
        const spineRoot = new THREE.Group();
        spineRoot.name = 'SegmentedSpine';
        spineRoot.position.set(0, 0.28, -0.2);
        torsoGroup.add(spineRoot);
        for (let vertebra = 0; vertebra < 8; vertebra++) {
          detail(spineRoot, [0.16, 0.12, 0.18], [0, -vertebra * 0.12, 0], boneMat).name = `Vertebra_${vertebra + 1}`;
        }
        addPlate(headMesh, [0.18, 0.5, 0.22], [0, -0.24, 0.3]);
        for (const arm of [leftArm, rightArm]) {
          for (let finger = 0; finger < 5; finger++) {
            const spread = (finger - 2) * 0.11;
            detail(arm, [0.07, 0.08, 0.38 + (finger % 2) * 0.08], [spread, -0.08, 0.58 + Math.abs(finger - 2) * 0.025], skinMat);
          }
        }
        for (const leg of [leftLeg, rightLeg]) {
          for (let toe = 0; toe < 4; toe++) {
            detail(leg, [0.06, 0.08, 0.24], [(toe - 1.5) * 0.09, -0.42, 0.25], skinMat);
          }
        }
        break;
      }
    }


    // SECOND-PASS SILHOUETTE REBUILD
    // The first pass reused one upright mannequin too heavily. This pass gives
    // each archetype a different mass distribution, stance and block assembly.
    // These parts remain low-poly and attach to the existing ragdoll anchors.
    const silhouetteRoot = new THREE.Group();
    silhouetteRoot.name = `Silhouette_${def.id}`;
    torsoGroup.add(silhouetteRoot);

    const addChunk = (
      parent: THREE.Object3D,
      name: string,
      size: [number, number, number],
      position: [number, number, number],
      material: THREE.Material,
      rotation: [number, number, number] = [0, 0, 0],
    ): THREE.Mesh => {
      const mesh = detail(parent, size, position, material, rotation);
      mesh.name = name;
      return mesh;
    };

    const addShoulderMantle = (width: number, depth: number, material: THREE.Material): void => {
      addChunk(silhouetteRoot, 'ShoulderMantle', [width, 0.22, depth], [0, 0.37, 0], material);
      for (const side of [-1, 1]) {
        addChunk(silhouetteRoot, side < 0 ? 'LeftShoulderMass' : 'RightShoulderMass',
          [0.3, 0.32, depth * 1.12], [side * width * 0.42, 0.28, 0], material,
          [0, 0, side * -0.08]);
      }
    };

    const addBackSpines = (count: number, material: THREE.Material, height: number): void => {
      const back = new THREE.Group();
      back.name = 'DorsalSpineAssembly';
      back.position.z = -0.24;
      torsoGroup.add(back);
      for (let i = 0; i < count; i++) {
        const y = 0.38 - i * (height / Math.max(1, count - 1));
        addChunk(back, `DorsalSpike_${i + 1}`, [0.12 + (i % 2) * 0.05, 0.28, 0.18],
          [0, y, -0.06], material, [0.12, 0, (i % 2 ? 0.18 : -0.18)]);
      }
    };

    const addExtraArm = (name: string, x: number, y: number, length: number, material: THREE.Material): THREE.Group => {
      const arm = new THREE.Group();
      arm.name = name;
      arm.position.set(x, y, -0.08);
      torsoGroup.add(arm);
      addChunk(arm, 'UpperArm', [0.22, length * 0.48, 0.24], [0, -length * 0.22, 0], material,
        [0, 0, x < 0 ? -0.28 : 0.28]);
      addChunk(arm, 'Forearm', [0.2, length * 0.42, 0.22], [x < 0 ? -0.08 : 0.08, -length * 0.58, 0.02], skinMat,
        [0, 0, x < 0 ? -0.48 : 0.48]);
      addChunk(arm, 'Fist', [0.28, 0.24, 0.28], [x < 0 ? -0.17 : 0.17, -length * 0.82, 0.05], skinMat);
      return arm;
    };

    const addTentacleFan = (count: number, span: number, length: number, material: THREE.Material): void => {
      const fan = new THREE.Group();
      fan.name = 'IndependentTentacleFan';
      fan.position.set(0, -0.12, -0.26);
      torsoGroup.add(fan);
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const tentacle = new THREE.Group();
        tentacle.name = `Tentacle_${i + 1}`;
        tentacle.position.set(t * span, 0.05 - Math.abs(t) * 0.12, 0);
        tentacle.rotation.z = -t * 0.85;
        fan.add(tentacle);
        const segments = 5;
        for (let segment = 0; segment < segments; segment++) {
          const width = 0.2 * (1 - segment * 0.13);
          addChunk(tentacle, `Segment_${segment + 1}`, [width, length / segments * 0.94, width],
            [t * segment * 0.06, -length / segments * (segment + 0.5), 0],
            segment > 3 ? skinMat : material, [0, 0, -t * 0.16]);
        }
        addChunk(tentacle, 'HookTip', [0.1, 0.24, 0.12], [t * 0.32, -length, 0.02], material,
          [0, 0, t < 0 ? -0.5 : 0.5]);
      }
    };

    const addArmorSilhouette = (): void => {
      const armor = new THREE.Group();
      armor.name = 'LayeredArmorSilhouette';
      torsoGroup.add(armor);
      addChunk(armor, 'ChestOuterPlate', [1.0, 0.72, 0.24], [0, 0.12, 0.25], armorMat);
      addChunk(armor, 'AbdominalPlate', [0.76, 0.38, 0.22], [0, -0.34, 0.23], armorMat);
      for (const side of [-1, 1]) {
        addChunk(armor, 'ShoulderPauldron', [0.48, 0.42, 0.44], [side * 0.56, 0.34, 0.02], armorMat,
          [0, 0, side * 0.16]);
        addChunk(armor, 'HipArmor', [0.36, 0.34, 0.32], [side * 0.3, -0.55, 0.02], armorMat);
      }
    };

    switch (def.id) {
      case 'standard':
        // The reference base is deliberately plain: square head, separated
        // block joints, long forearms and broad shoes, not a rounded mascot.
        headMesh.scale.set(1.12, 1.12, 1.08);
        torso.scale.set(0.94, 1.08, 0.92);
        for (const arm of [leftArm, rightArm]) arm.scale.set(1.04, 1.0, 1.08);
        for (const leg of [leftLeg, rightLeg]) leg.scale.set(1.0, 1.06, 1.0);
        addChunk(silhouetteRoot, 'LeftBloodShirtPatch', [0.18, 0.22, 0.035], [-0.2, 0.18, 0.22], accentMat);
        addChunk(silhouetteRoot, 'RightBloodShirtPatch', [0.12, 0.28, 0.035], [0.17, -0.22, 0.22], accentMat);
        break;
      case 'runner':
        bodyPivot.rotation.x = -0.2;
        torsoGroup.rotation.x = -0.12;
        headMesh.rotation.x = 0.12;
        leftArm.rotation.x = -0.32; rightArm.rotation.x = -0.32;
        leftLeg.scale.set(0.86, 1.32, 0.9); rightLeg.scale.set(0.86, 1.32, 0.9);
        addChunk(silhouetteRoot, 'RunnerSpine', [0.22, 0.66, 0.22], [0, 0.12, -0.28], accentMat, [-0.3, 0, 0]);
        break;
      case 'lurker':
        bodyPivot.rotation.x = 0.22;
        torsoGroup.rotation.x = 0.3;
        headMesh.position.y -= 0.18;
        headMesh.rotation.x = 0.28;
        leftArm.position.y -= 0.32; rightArm.position.y -= 0.32;
        leftArm.scale.set(1.12, 1.1, 1.5); rightArm.scale.set(1.12, 1.1, 1.5);
        leftLeg.rotation.x = 0.22; rightLeg.rotation.x = 0.22;
        addChunk(silhouetteRoot, 'LowShoulderHump', [0.74, 0.34, 0.5], [0, 0.3, -0.18], accentMat);
        break;
      case 'climber':
        bodyPivot.rotation.x = 0.18;
        leftArm.scale.set(1.0, 1.1, 1.55); rightArm.scale.set(1.0, 1.1, 1.55);
        leftArm.position.y -= 0.18; rightArm.position.y -= 0.18;
        addClaws(leftArm, boneMat); addClaws(rightArm, boneMat);
        for (const leg of [leftLeg, rightLeg]) {
          detail(leg, [0.11, 0.1, 0.32], [0, -0.42, 0.28], boneMat);
          detail(leg, [0.1, 0.08, 0.26], [0.08, -0.44, 0.34], boneMat);
        }
        addBackSpines(4, accentMat, 0.7);
        break;
      case 'leaper':
        torsoGroup.rotation.x = -0.18;
        leftLeg.scale.set(1.28, 1.45, 1.24); rightLeg.scale.set(1.28, 1.45, 1.24);
        leftLeg.position.y -= 0.08; rightLeg.position.y -= 0.08;
        addChunk(silhouetteRoot, 'LaunchPelvis', [0.72, 0.42, 0.58], [0, -0.44, -0.04], accentMat);
        break;
      case 'brute':
        headMesh.scale.set(0.68, 0.72, 0.72);
        torso.scale.set(1.52, 1.38, 1.32);
        addShoulderMantle(1.42, 0.58, accentMat);
        for (const arm of [leftArm, rightArm]) arm.scale.set(2.0, 1.9, 1.8);
        for (const leg of [leftLeg, rightLeg]) leg.scale.set(1.45, 1.22, 1.38);
        addChunk(silhouetteRoot, 'HeavyBellyMass', [0.86, 0.58, 0.62], [0, -0.12, 0.1], skinMat);
        break;
      case 'juggernaut':
        headMesh.scale.set(0.62, 0.68, 0.7);
        torso.scale.set(1.62, 1.44, 1.45);
        addArmorSilhouette();
        for (const arm of [leftArm, rightArm]) arm.scale.set(2.1, 2.0, 1.85);
        break;
      case 'crusher':
        headMesh.scale.set(0.62, 0.62, 0.68);
        torso.scale.set(1.55, 1.32, 1.42);
        addShoulderMantle(1.55, 0.72, armorMat);
        for (const arm of [leftArm, rightArm]) {
          arm.scale.set(2.5, 2.35, 1.9);
          detail(arm, [0.42, 0.44, 0.46], [0, -0.02, 0.5], armorMat);
          detail(arm, [0.38, 0.38, 0.4], [0, -0.02, 0.78], skinMat);
        }
        break;
      case 'shielded':
        headMesh.scale.set(0.82, 0.86, 0.82);
        addArmorSilhouette();
        break;
      case 'exploder':
        torso.scale.set(1.08, 1.12, 1.1);
        addChunk(silhouetteRoot, 'LowerAbdominalBulge', [0.78, 0.66, 0.72], [0, -0.24, 0.12], accentMat);
        addChunk(silhouetteRoot, 'UpperAbdominalBulge', [0.62, 0.46, 0.62], [0, 0.02, 0.16], skinMat);
        break;
      case 'spitter':
        bodyPivot.rotation.x = 0.12;
        headMesh.position.y -= 0.12;
        headMesh.rotation.x = 0.2;
        addChunk(silhouetteRoot, 'AcidCrop', [0.52, 0.62, 0.5], [0, -0.12, 0.3], accentMat);
        break;
      case 'disruptor':
        torso.scale.set(0.84, 1.12, 0.86);
        addBackSpines(7, accentMat, 1.0);
        addChunk(silhouetteRoot, 'SignalCore', [0.3, 0.42, 0.24], [0, 0.08, 0.31], coreMat);
        break;
      case 'mutant':
        torso.scale.set(1.35, 1.12, 1.2);
        addShoulderMantle(1.25, 0.66, skinMat);
        addBackSpines(5, boneMat, 0.8);
        break;
      case 'blind':
        addChunk(silhouetteRoot, 'BlindFaceWrap', [0.56, 0.18, 0.5], [0, 0.02, 0.16], accentMat);
        addChunk(silhouetteRoot, 'HearingCrest', [0.18, 0.28, 0.18], [0, 0.3, -0.12], skinMat);
        break;
      case 'fused':
        torso.scale.set(1.65, 1.2, 1.28);
        addChunk(silhouetteRoot, 'FusedSecondTorso', [0.58, 0.76, 0.42], [0.42, 0.02, -0.24], skinMat, [0, 0, -0.28]);
        addChunk(silhouetteRoot, 'FusedSecondHead', [0.38, 0.4, 0.38], [0.42, 0.62, -0.26], skinMat, [0.1, 0, -0.3]);
        addExtraArm('FusedSecondaryArm', -0.56, 0.12, 0.72, skinMat);
        break;
      case 'broodmother':
        torso.scale.set(1.2, 1.0, 1.2);
        addChunk(silhouetteRoot, 'BroodSacMainMass', [0.92, 0.92, 0.86], [0, -0.42, -0.08], accentMat);
        addChunk(silhouetteRoot, 'BroodSacUnderside', [0.68, 0.28, 0.7], [0, -0.82, 0.02], skinMat);
        addTentacleFan(6, 1.25, 1.15, accentMat);
        break;
      case 'tentacle_mutant':
        addTentacleFan(5, 1.5, 1.65, accentMat);
        addBackSpines(4, skinMat, 0.55);
        break;
      case 'darkling':
        torso.scale.set(0.78, 1.1, 0.78);
        headMesh.scale.set(0.84, 0.9, 0.84);
        addBackSpines(6, accentMat, 0.92);
        break;
      case 'drowned':
        addChunk(silhouetteRoot, 'WaterloggedBelly', [0.68, 0.42, 0.5], [0, -0.12, 0.1], accentMat);
        for (let strand = 0; strand < 5; strand++) {
          detail(torsoGroup, [0.07, 0.48 + strand % 2 * 0.18, 0.08], [-0.3 + strand * 0.15, -0.18, -0.28], accentMat,
            [0, 0, (strand - 2) * 0.08]);
        }
        break;
      case 'burned':
        addChunk(silhouetteRoot, 'CharredChestPlate', [0.58, 0.54, 0.08], [0, 0.06, 0.24], armorMat);
        addBackSpines(3, accentMat, 0.42);
        break;
      case 'frostbitten':
        addBackSpines(6, boneMat, 0.9);
        for (const side of [-1, 1]) {
          addChunk(silhouetteRoot, 'IceShoulderShard', [0.18, 0.62, 0.18], [side * 0.42, 0.34, -0.18], accentMat,
            [0, 0, side * 0.3]);
        }
        break;
      case 'toxic':
        addChunk(silhouetteRoot, 'ToxicAbdominalGland', [0.72, 0.64, 0.68], [0, -0.18, 0.12], coreMat);
        for (const side of [-1, 1]) addChunk(silhouetteRoot, 'ToxicShoulderBlister', [0.28, 0.34, 0.3], [side * 0.48, 0.32, 0], accentMat);
        break;
      case 'excavated':
        addChunk(silhouetteRoot, 'BuriedRockCarapace', [0.86, 0.62, 0.5], [0, 0.18, -0.2], armorMat);
        for (const side of [-1, 1]) {
          detail(leftArm, [0.32, 0.26, 0.32], [side * 0.04, -0.04, 0.38], armorMat);
          detail(rightArm, [0.32, 0.26, 0.32], [side * 0.04, -0.04, 0.38], armorMat);
        }
        break;
      case 'abomination':
        headMesh.scale.set(0.82, 0.84, 0.82);
        torso.scale.set(1.65, 1.5, 1.42);
        addShoulderMantle(1.7, 0.82, skinMat);
        addExtraArm('SecondaryArm_LeftUpper', -0.62, 0.18, 1.05, skinMat);
        addExtraArm('SecondaryArm_RightUpper', 0.62, 0.18, 1.05, skinMat);
        addExtraArm('SecondaryArm_LeftLower', -0.78, -0.22, 0.92, accentMat);
        addExtraArm('SecondaryArm_RightLower', 0.78, -0.22, 0.92, accentMat);
        addBackSpines(9, boneMat, 1.25);
        break;
      case 'butcher':
        torso.scale.set(1.5, 1.42, 1.35);
        headMesh.scale.set(0.78, 0.82, 0.78);
        addChunk(silhouetteRoot, 'ApronBib', [0.82, 0.82, 0.08], [0, -0.08, 0.26], armorMat);
        addChunk(silhouetteRoot, 'CleaverBlade', [0.68, 0.88, 0.16], [0, -0.5, 0.62], armorMat, [0, 0, -0.16]);
        addChunk(silhouetteRoot, 'CleaverSpine', [0.16, 0.68, 0.2], [0, -0.48, 0.5], boneMat);
        break;
      case 'nest_mother':
        torso.scale.set(1.8, 1.25, 1.6);
        headMesh.scale.set(0.72, 0.76, 0.76);
        addChunk(silhouetteRoot, 'NestCarapace', [1.65, 0.9, 1.4], [0, -0.58, -0.16], accentMat);
        addChunk(silhouetteRoot, 'ExposedBroodCore', [0.52, 0.58, 0.42], [0, -0.48, 0.62], coreMat);
        addTentacleFan(8, 2.0, 1.6, skinMat);
        for (let pod = 0; pod < 6; pod++) {
          const angle = pod / 6 * Math.PI * 2;
          addChunk(silhouetteRoot, `EggPod_${pod + 1}`, [0.3, 0.36, 0.3],
            [Math.cos(angle) * 0.78, -0.56, Math.sin(angle) * 0.56], accentMat);
        }
        break;
      case 'juggernaut_prime':
        torso.scale.set(2.05, 1.8, 1.8);
        headMesh.scale.set(0.62, 0.66, 0.62);
        addArmorSilhouette();
        addChunk(silhouetteRoot, 'PrimeChestCore', [0.38, 0.46, 0.18], [0, 0.08, 0.4], coreMat);
        addChunk(silhouetteRoot, 'PrimeHelmet', [0.62, 0.24, 0.62], [0, 0.28, 0], armorMat);
        for (const side of [-1, 1]) {
          addChunk(silhouetteRoot, 'PrimeGauntlet', [0.52, 0.58, 0.56], [side * 0.52, -0.18, 0.08], armorMat);
          addChunk(silhouetteRoot, 'PrimeKneePlate', [0.38, 0.34, 0.2], [side * 0.25, -0.82, 0.2], armorMat);
        }
        break;
      case 'hollow':
        bodyPivot.rotation.x = 0.16;
        torso.scale.set(0.62, 1.45, 0.62);
        headMesh.scale.set(0.72, 1.12, 0.72);
        leftArm.scale.set(0.78, 1.25, 2.0); rightArm.scale.set(0.78, 1.25, 2.0);
        leftLeg.scale.set(0.72, 1.75, 0.76); rightLeg.scale.set(0.72, 1.75, 0.76);
        addChunk(silhouetteRoot, 'HollowRibcageFront', [0.52, 0.82, 0.16], [0, 0.02, 0.25], boneMat);
        for (let rib = 0; rib < 5; rib++) {
          const y = 0.3 - rib * 0.16;
          addChunk(silhouetteRoot, `LeftRib_${rib + 1}`, [0.3, 0.08, 0.12], [-0.2, y, 0.31], boneMat, [0, 0, -0.22]);
          addChunk(silhouetteRoot, `RightRib_${rib + 1}`, [0.3, 0.08, 0.12], [0.2, y, 0.31], boneMat, [0, 0, 0.22]);
        }
        addTentacleFan(4, 1.2, 1.25, accentMat);
        break;
    }

    bodyModel.scale.set(def.widthScale, def.heightScale * 1.12, def.widthScale);
    root.position.set(x, 0, z);
    this.group.add(root);

    const maxHealth = Math.round(def.maxHealth * healthMult);
    const inst: EnemyInstance = {
      uid: this.nextUid++,
      def,
      group: root,
      bodyPivot,
      torsoGroup,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      headMesh,
      jawMesh: jaw,
      torsoMat,
      pantsMat,
      armorMat,
      boneMat,
      coreMat,
      skinMat,
      accentMat,
      eyeMat,
      shadowMat,
      x,
      z,
      vx: 0,
      vz: 0,
      knockVx: 0,
      knockVz: 0,
      yaw: Math.random() * Math.PI * 2,
      health: maxHealth,
      maxHealth,
      speed: def.speed * speedMult,
      damage: Math.round(def.damage * damageMult),
      attackTimer: 0,
      hitFlashTimer: 0,
      walkCycle: Math.random() * 10,
      alive: true,
      deathTimer: 0,
      dying: false,
      avoidDir: Math.random() > 0.5 ? 1 : -1,
      stuckTimer: 0,
      leftArmDetached: false,
      rightArmDetached: false,
      leftLegDetached: false,
      rightLegDetached: false,
      crawling: false,
      hopTimer: 0,
      bloodTrailTimer: 0.06 + Math.random() * 0.12,
      injuryCooldown: 0,
      ragdollLimbVelocity: new THREE.Vector4(),
      ragdollAge: 0,
      ragdollVelocityX: 0,
      ragdollVelocityZ: 0,
      ragdollAngularVelocityX: 0,
      ragdollAngularVelocityZ: 0,
      ragdollTargetX: 0,
      ragdollTargetZ: 0,
      ragdollSettled: false,
      ragdollSampleTimer: 0.25,
    };

    this.enemies.push(inst);
    this.events.emit('enemy:spawned', { id: def.id, uid: inst.uid, x, z });
    return inst;
  }

  getActiveEnemies(): EnemyInstance[] {
    return this.enemies;
  }

  getAliveCount(): number {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive) count++;
    }
    return count;
  }

  damageEnemy(
    enemy: EnemyInstance,
    amount: number,
    isCrit: boolean,
    dirX: number,
    dirZ: number,
    knockback: number,
    onPlayerAoEDamage?: (dmg: number) => void,
    onCameraShake?: (intensity: number) => void,
  ): void {
    if (!enemy.alive) return;

    enemy.health -= amount;
    enemy.hitFlashTimer = 0.09;
    this.events.emit('enemy:damaged', {
      id: enemy.def.id,
      uid: enemy.uid,
      damage: amount,
      health: Math.max(0, enemy.health),
      maxHealth: enemy.maxHealth,
      isCrit,
      x: enemy.x,
      z: enemy.z,
      crawling: enemy.crawling,
      knockback,
    });

    const effectiveKb = (knockback * (1 - enemy.def.knockbackResistance)) / Math.max(0.6, enemy.def.mass);
    enemy.knockVx += dirX * effectiveKb;
    enemy.knockVz += dirZ * effectiveKb;

    if (Math.random() < 0.22) {
      this.particles.spawnBloodSplat(
        enemy.x + (Math.random() - 0.5) * 0.45,
        enemy.z + (Math.random() - 0.5) * 0.45,
        0.35 + Math.random() * 0.3,
      );
    }
    if (Math.random() < 0.3) {
      this.particles.spawnBloodBurst(enemy.x, 0.58, enemy.z, dirX, dirZ, 3, false);
    }

    this.tryRandomDismember(enemy, amount, dirX, dirZ, knockback, enemy.health > 0);

    if (enemy.health <= 0) {
      const headshotKill = Math.random() < (isCrit ? 0.38 : 0.14);
      this.killEnemy(enemy, headshotKill, onPlayerAoEDamage, onCameraShake);
    }
  }

  private detachLimb(
    enemy: EnemyInstance,
    mesh: THREE.Mesh,
    key: 'leftArmDetached' | 'rightArmDetached' | 'leftLegDetached' | 'rightLegDetached',
    dirX: number,
    dirZ: number,
    force: number,
  ): void {
    if (enemy[key] || !mesh.visible) return;

    mesh.updateWorldMatrix(true, false);
    const worldPosition = mesh.getWorldPosition(new THREE.Vector3());
    const worldQuaternion = mesh.getWorldQuaternion(new THREE.Quaternion());
    const worldScale = mesh.getWorldScale(new THREE.Vector3());
    const detachedMesh = new THREE.Mesh(mesh.geometry, (mesh.material as THREE.Material).clone());
    detachedMesh.position.copy(worldPosition);
    detachedMesh.quaternion.copy(worldQuaternion);
    detachedMesh.scale.copy(worldScale);
    detachedMesh.castShadow = true;
    detachedMesh.frustumCulled = false;
    detachedMesh.renderOrder = 3;
    this.group.add(detachedMesh);
    mesh.visible = false;
    enemy[key] = true;
    this.events.emit('enemy:dismembered', {
      id: enemy.def.id,
      uid: enemy.uid,
      part: key.replace('Detached', ''),
      x: enemy.x,
      z: enemy.z,
      crawling: enemy.crawling,
    });

    if (this.detachedLimbs.length >= 72) {
      const oldest = this.detachedLimbs.shift()!;
      this.group.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }

    const impulse = THREE.MathUtils.clamp(2.4 + force * 0.17, 2.8, 10);
    this.detachedLimbs.push({
      mesh: detachedMesh,
      vx: dirX * impulse + (Math.random() - 0.5) * 2.6,
      vy: 2.8 + Math.random() * 3.8,
      vz: dirZ * impulse + (Math.random() - 0.5) * 2.6,
      spinX: (Math.random() - 0.5) * 16,
      spinY: (Math.random() - 0.5) * 16,
      spinZ: (Math.random() - 0.5) * 16,
      life: 9999,
    });

    this.particles.spawnBloodBurst(enemy.x, worldPosition.y, enemy.z, dirX, dirZ, 15, false);
    this.particles.spawnBloodSplat(enemy.x, enemy.z, 0.72 + Math.random() * 0.38);
  }

  private tryRandomDismember(
    enemy: EnemyInstance,
    damage: number,
    dirX: number,
    dirZ: number,
    force: number,
    canBecomeCrawler: boolean,
  ): void {
    if (enemy.crawling || damage < 14 || enemy.injuryCooldown > 0) return;

    const damageFactor = THREE.MathUtils.clamp(damage / 120, 0, 1);
    const forceFactor = THREE.MathUtils.clamp(force / 10, 0, 1);
    const oneLegLost = enemy.leftLegDetached !== enemy.rightLegDetached;
    const isLarge = enemy.def.category === 'heavy' || enemy.def.widthScale > 1.05;

    let chance = 0.38 + damageFactor * 0.09 + forceFactor * 0.04;
    if (oneLegLost) chance += 0.18;
    if (enemy.def.id === 'brute') chance *= 0.45;
    chance = THREE.MathUtils.clamp(chance, 0.12, 0.68);

    // Keep multi-pellet weapons from removing several parts in a single frame.
    enemy.injuryCooldown = 0.16;
    if (Math.random() >= chance) return;

    const canCrawl =
      canBecomeCrawler &&
      ['basic', 'environmental'].includes(enemy.def.category) &&
      enemy.def.widthScale <= 1.05;

    const candidates: Array<{
      mesh: THREE.Mesh;
      key: 'leftArmDetached' | 'rightArmDetached' | 'leftLegDetached' | 'rightLegDetached';
      weight: number;
    }> = [];

    // Larger silhouettes and existing crawlers can only lose arms.
    // Smaller upright zombies can lose legs; after the first injury the
    // remaining leg is strongly favoured to create a one-leg hop state.
    if (!enemy.leftArmDetached) {
      candidates.push({
        mesh: enemy.leftArm,
        key: 'leftArmDetached',
        weight: enemy.crawling || isLarge ? 1.1 : 0.62,
      });
    }
    if (!enemy.rightArmDetached) {
      candidates.push({
        mesh: enemy.rightArm,
        key: 'rightArmDetached',
        weight: enemy.crawling || isLarge ? 1.1 : 0.62,
      });
    }
    if (!enemy.crawling && !isLarge && !enemy.leftLegDetached) {
      candidates.push({
        mesh: enemy.leftLeg,
        key: 'leftLegDetached',
        weight: oneLegLost ? 7.5 : 3.2,
      });
    }
    if (!enemy.crawling && !isLarge && !enemy.rightLegDetached) {
      candidates.push({
        mesh: enemy.rightLeg,
        key: 'rightLegDetached',
        weight: oneLegLost ? 7.5 : 3.2,
      });
    }
    if (candidates.length === 0) return;

    const totalWeight = candidates.reduce((total, candidate) => total + candidate.weight, 0);
    let selection = Math.random() * totalWeight;
    let selected = candidates[candidates.length - 1];
    for (const candidate of candidates) {
      selection -= candidate.weight;
      if (selection <= 0) {
        selected = candidate;
        break;
      }
    }

    const selectedIsLeg =
      selected.key === 'leftLegDetached' || selected.key === 'rightLegDetached';
    this.detachLimb(enemy, selected.mesh, selected.key, dirX, dirZ, force);

    // A first leg injury triggers a short, weak one-foot hop before the zombie
    // drops into a crawl while retaining its remaining leg.
    if (selectedIsLeg && canCrawl && !oneLegLost) {
      enemy.hopTimer = 0.82 + Math.random() * 0.2;
      enemy.vx *= 0.7;
      enemy.vz *= 0.7;
      this.particles.spawnBloodBurst(enemy.x, 0.54, enemy.z, dirX, dirZ, 8, false);
      this.particles.spawnBloodSplat(enemy.x, enemy.z, 0.72);
    }

    // A second leg injury, during the hop or later, enters the same crawl state.
    if (canCrawl && enemy.leftLegDetached && enemy.rightLegDetached) {
      this.enterCrawler(enemy, dirX, dirZ);
    }
  }

  private enterCrawler(enemy: EnemyInstance, dirX: number, dirZ: number): void {
    if (enemy.crawling) return;
    enemy.crawling = true;
    enemy.hopTimer = 0;
    enemy.vx *= 0.18;
    enemy.vz *= 0.18;
    enemy.bodyPivot.rotation.order = 'YXZ';
    enemy.bodyPivot.rotation.x = Math.PI / 2;
    enemy.bodyPivot.rotation.y = enemy.yaw;
    enemy.bodyPivot.rotation.z = 0;
    enemy.bodyPivot.position.y = 0.2;
    enemy.bloodTrailTimer = 0.02;
    this.events.emit('enemy:crawling', {
      id: enemy.def.id,
      uid: enemy.uid,
      x: enemy.x,
      z: enemy.z,
      remainingLeg: enemy.leftLegDetached !== enemy.rightLegDetached,
    });
    this.particles.spawnBloodBurst(enemy.x, 0.42, enemy.z, dirX, dirZ, 18, false);
    this.particles.spawnBloodSplat(enemy.x, enemy.z, 0.95);
  }

  private updateDetachedLimbs(dt: number): void {
    for (let i = this.detachedLimbs.length - 1; i >= 0; i--) {
      const limb = this.detachedLimbs[i];
      limb.life -= dt;
      limb.vy -= 18 * dt;
      limb.mesh.position.x += limb.vx * dt;
      limb.mesh.position.y += limb.vy * dt;
      limb.mesh.position.z += limb.vz * dt;
      limb.mesh.rotation.x += limb.spinX * dt;
      limb.mesh.rotation.y += limb.spinY * dt;
      limb.mesh.rotation.z += limb.spinZ * dt;

      if (limb.mesh.position.y < 0.06) {
        limb.mesh.position.y = 0.06;
        if (Math.abs(limb.vy) > 1.1) limb.vy = -limb.vy * 0.2;
        else limb.vy = 0;
        limb.vx *= 0.78;
        limb.vz *= 0.78;
        limb.spinX *= 0.76;
        limb.spinY *= 0.76;
        limb.spinZ *= 0.76;
      }

      // Fade detached pieces shortly before cleanup, keeping them visible in combat.
      if (limb.life < 0.75) {
        const material = limb.mesh.material as THREE.Material & { opacity?: number; transparent?: boolean };
        if ('opacity' in material) {
          material.transparent = true;
          material.opacity = Math.max(0, limb.life / 0.75);
        }
      }

      if (limb.life <= 0) {
        this.group.remove(limb.mesh);
        (limb.mesh.material as THREE.Material).dispose();
        this.detachedLimbs.splice(i, 1);
      }
    }
  }

  private startRagdoll(enemy: EnemyInstance): void {
    enemy.ragdollAge = 0;
    enemy.ragdollSettled = false;
    enemy.ragdollSampleTimer = 0.15;

    const inheritedX = THREE.MathUtils.clamp(enemy.knockVx * 0.035, -0.65, 0.65);
    const inheritedZ = THREE.MathUtils.clamp(enemy.knockVz * 0.035, -0.65, 0.65);
    const localImpulseX = Math.cos(enemy.yaw) * enemy.knockVx - Math.sin(enemy.yaw) * enemy.knockVz;
    const localImpulseZ = Math.sin(enemy.yaw) * enemy.knockVx + Math.cos(enemy.yaw) * enemy.knockVz;

    enemy.bodyPivot.updateWorldMatrix(true, true);
    const parts: Array<{
      object: THREE.Object3D;
      visible: boolean;
      inverseMass: number;
      groundRadius: number;
      angular: THREE.Vector3;
    }> = [
      {
        object: enemy.torsoGroup, visible: true, inverseMass: 0.28,
        groundRadius: 0.36 * Math.max(enemy.def.widthScale, enemy.def.heightScale),
        angular: new THREE.Vector3(
          THREE.MathUtils.clamp(-localImpulseZ * 0.28, -1.7, 1.7) + (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 0.55,
          THREE.MathUtils.clamp(localImpulseX * 0.28, -1.5, 1.5) + (Math.random() - 0.5) * 0.7,
        ),
      },
      {
        object: enemy.headMesh, visible: enemy.headMesh.visible, inverseMass: 1.15,
        groundRadius: 0.29 * enemy.def.widthScale,
        angular: new THREE.Vector3((Math.random() - 0.5) * 2.6, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 2.6),
      },
      {
        object: enemy.leftArm, visible: !enemy.leftArmDetached && enemy.leftArm.visible, inverseMass: 1.8,
        groundRadius: 0.29 * enemy.def.widthScale,
        angular: new THREE.Vector3((Math.random() - 0.5) * 3.6, (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 3.6),
      },
      {
        object: enemy.rightArm, visible: !enemy.rightArmDetached && enemy.rightArm.visible, inverseMass: 1.8,
        groundRadius: 0.29 * enemy.def.widthScale,
        angular: new THREE.Vector3((Math.random() - 0.5) * 3.6, (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 3.6),
      },
      {
        object: enemy.leftLeg, visible: !enemy.leftLegDetached && enemy.leftLeg.visible, inverseMass: 1.25,
        groundRadius: 0.29 * enemy.def.widthScale,
        angular: new THREE.Vector3((Math.random() - 0.5) * 2.8, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 2.8),
      },
      {
        object: enemy.rightLeg, visible: !enemy.rightLegDetached && enemy.rightLeg.visible, inverseMass: 1.25,
        groundRadius: 0.29 * enemy.def.widthScale,
        angular: new THREE.Vector3((Math.random() - 0.5) * 2.8, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 2.8),
      },
    ];

    const byObject = new Map<THREE.Object3D, RagdollSegment>();
    const created: RagdollSegment[] = [];
    for (const part of parts) {
      if (!part.visible) continue;
      part.object.updateWorldMatrix(true, true);
      const worldPosition = part.object.getWorldPosition(new THREE.Vector3());
      const worldQuaternion = part.object.getWorldQuaternion(new THREE.Quaternion());
      const worldScale = part.object.getWorldScale(new THREE.Vector3());

      this.group.attach(part.object);
      part.object.position.copy(worldPosition);
      part.object.quaternion.copy(worldQuaternion);
      part.object.scale.copy(worldScale);
      part.object.frustumCulled = false;
      if (part.object instanceof THREE.Mesh) part.object.castShadow = true;

      const velocity = new THREE.Vector3(
        inheritedX + (Math.random() - 0.5) * 0.12,
        part.object === enemy.torsoGroup ? 0 : (Math.random() - 0.5) * 0.08,
        inheritedZ + (Math.random() - 0.5) * 0.12,
      );
      const segment: RagdollSegment = {
        owner: enemy,
        object: part.object,
        previousPosition: worldPosition.clone().sub(velocity.clone().multiplyScalar(0.016)),
        angularVelocity: part.angular,
        inverseMass: part.inverseMass,
        groundRadius: part.groundRadius,
      };
      created.push(segment);
      byObject.set(part.object, segment);
      this.ragdollSegments.push(segment);
    }

    // Neck, shoulder and hip constraints preserve articulation while allowing
    // the body parts to swing and collide under gravity.
    const torso = byObject.get(enemy.torsoGroup);
    if (torso) {
      for (const child of [enemy.headMesh, enemy.leftArm, enemy.rightArm, enemy.leftLeg, enemy.rightLeg]) {
        const segment = byObject.get(child);
        if (!segment) continue;
        const anchorWorld = torso.object.position.clone().add(segment.object.position).multiplyScalar(0.5);
        const anchorA = anchorWorld.clone()
          .sub(torso.object.position)
          .applyQuaternion(torso.object.quaternion.clone().invert())
          .divide(torso.object.scale);
        const anchorB = anchorWorld.clone()
          .sub(segment.object.position)
          .applyQuaternion(segment.object.quaternion.clone().invert())
          .divide(segment.object.scale);
        this.ragdollJoints.push({
          owner: enemy, a: torso, b: segment,
          localAnchorA: anchorA, localAnchorB: anchorB,
        });
      }
    }

    enemy.group.visible = false;
    this.events.emit('enemy:ragdoll_started', {
      id: enemy.def.id,
      uid: enemy.uid,
      x: enemy.x,
      z: enemy.z,
      crawling: enemy.crawling,
      segmentCount: created.length,
      impulseX: enemy.knockVx,
      impulseZ: enemy.knockVz,
    });
  }

  private getJointAnchor(segment: RagdollSegment, localAnchor: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(localAnchor)
      .multiply(segment.object.scale)
      .applyQuaternion(segment.object.quaternion)
      .add(segment.object.position);
  }

  private updateRagdollSegments(dt: number): void {
    if (this.ragdollSegments.length === 0) return;
    const steps = Math.max(1, Math.min(3, Math.ceil(dt / (1 / 60))));
    const stepDt = dt / steps;
    const damping = Math.exp(-1.45 * stepDt);
    const gravity = 12.5;
    const anchorA = new THREE.Vector3();
    const anchorB = new THREE.Vector3();

    for (const enemy of this.enemies) {
      if (enemy.dying) enemy.ragdollAge += dt;
    }

    for (let step = 0; step < steps; step++) {
      for (const segment of this.ragdollSegments) {
        const position = segment.object.position;
        const vx = position.x - segment.previousPosition.x;
        const vy = position.y - segment.previousPosition.y;
        const vz = position.z - segment.previousPosition.z;
        const nextX = position.x + vx * damping;
        const nextY = position.y + vy * damping - gravity * stepDt * stepDt;
        const nextZ = position.z + vz * damping;
        segment.previousPosition.copy(position);
        position.set(nextX, nextY, nextZ);

        segment.object.rotation.x += segment.angularVelocity.x * stepDt;
        segment.object.rotation.y += segment.angularVelocity.y * stepDt;
        segment.object.rotation.z += segment.angularVelocity.z * stepDt;
        segment.angularVelocity.multiplyScalar(Math.exp(-2.35 * stepDt));
      }

      for (let iteration = 0; iteration < 8; iteration++) {
        for (const joint of this.ragdollJoints) {
          this.getJointAnchor(joint.a, joint.localAnchorA, anchorA);
          this.getJointAnchor(joint.b, joint.localAnchorB, anchorB);
          const delta = anchorB.sub(anchorA);
          const distance = delta.length();
          if (distance < 1e-5) continue;
          const totalInverseMass = joint.a.inverseMass + joint.b.inverseMass;
          if (totalInverseMass <= 0) continue;
          const correction = delta.multiplyScalar(0.86 / distance);
          const correctionA = correction.clone().multiplyScalar(joint.a.inverseMass / totalInverseMass);
          const correctionB = correction.clone().multiplyScalar(-joint.b.inverseMass / totalInverseMass);
          joint.a.object.position.add(correctionA);
          joint.a.previousPosition.add(correctionA);
          joint.b.object.position.add(correctionB);
          joint.b.previousPosition.add(correctionB);
        }
      }

      for (const segment of this.ragdollSegments) {
        const object = segment.object;
        if (object.position.y < segment.groundRadius) {
          const impactVelocityY = object.position.y - segment.previousPosition.y;
          object.position.y = segment.groundRadius;
          segment.previousPosition.y = impactVelocityY < -0.018
            ? object.position.y + Math.abs(impactVelocityY) * 0.09
            : object.position.y;
          segment.previousPosition.x = THREE.MathUtils.lerp(segment.previousPosition.x, object.position.x, 0.2);
          segment.previousPosition.z = THREE.MathUtils.lerp(segment.previousPosition.z, object.position.z, 0.2);
          segment.angularVelocity.multiplyScalar(0.78);
        }

        const resolved = this.collision.resolveCircleMovement(
          object.position.x, object.position.z, Math.min(0.18, segment.groundRadius * 0.55),
        );
        if (resolved.hitWall) {
          object.position.x = resolved.x;
          object.position.z = resolved.z;
          segment.previousPosition.x = THREE.MathUtils.lerp(segment.previousPosition.x, resolved.x, 0.72);
          segment.previousPosition.z = THREE.MathUtils.lerp(segment.previousPosition.z, resolved.z, 0.72);
        }
      }
    }

    // Group segments once per frame. Avoid scanning every ragdoll for each corpse
    // as large waves can leave hundreds of bodies on the floor.
    const segmentsByOwner = new Map<number, RagdollSegment[]>();
    for (const segment of this.ragdollSegments) {
      let owned = segmentsByOwner.get(segment.owner.uid);
      if (!owned) {
        owned = [];
        segmentsByOwner.set(segment.owner.uid, owned);
      }
      owned.push(segment);
    }

    for (const enemy of this.enemies) {
      if (!enemy.dying) continue;
      const owned = segmentsByOwner.get(enemy.uid);
      if (!owned) continue;
      const torso = owned.find((segment) => segment.object === enemy.torsoGroup);
      if (!torso) continue;

      enemy.x = torso.object.position.x;
      enemy.z = torso.object.position.z;
      let maxSegmentSpeed = 0;
      let maxAngularSpeed = 0;

      for (const segment of owned) {
        maxSegmentSpeed = Math.max(
          maxSegmentSpeed,
          segment.object.position.distanceTo(segment.previousPosition) / Math.max(dt, 1e-4),
        );
        maxAngularSpeed = Math.max(maxAngularSpeed, segment.angularVelocity.length());
      }

      enemy.ragdollSampleTimer -= dt;
      if (enemy.ragdollSampleTimer <= 0) {
        enemy.ragdollSampleTimer = 0.35;
        this.events.emit('enemy:ragdoll_sample', {
          id: enemy.def.id,
          uid: enemy.uid,
          x: enemy.x,
          z: enemy.z,
          torsoY: torso.object.position.y,
          torsoRotationX: torso.object.rotation.x,
          torsoRotationZ: torso.object.rotation.z,
          maxSegmentSpeed,
          segmentCount: owned.length,
        });
      }

      if (!enemy.ragdollSettled && enemy.ragdollAge > 0.9 &&
          maxSegmentSpeed < 0.075 && maxAngularSpeed < 0.3) {
        enemy.ragdollSettled = true;
        this.events.emit('enemy:ragdoll_settled', {
          id: enemy.def.id,
          uid: enemy.uid,
          x: enemy.x,
          z: enemy.z,
          elapsedSeconds: enemy.ragdollAge,
        });
      }
    }
  }

  public updateCorpses(dt: number): void {
    this.updateDetachedLimbs(dt);
    this.updateRagdollSegments(dt);
  }

  clearCorpses(): void {
    const deadIds = new Set(this.enemies.filter((enemy) => !enemy.alive).map((enemy) => enemy.uid));
    for (let i = this.ragdollSegments.length - 1; i >= 0; i--) {
      if (deadIds.has(this.ragdollSegments[i].owner.uid)) {
        this.group.remove(this.ragdollSegments[i].object);
        this.ragdollSegments.splice(i, 1);
      }
    }
    for (let i = this.ragdollJoints.length - 1; i >= 0; i--) {
      if (deadIds.has(this.ragdollJoints[i].owner.uid)) this.ragdollJoints.splice(i, 1);
    }
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (!this.enemies[i].alive) this.disposeEnemyAt(i);
    }
    for (const limb of this.detachedLimbs) {
      this.group.remove(limb.mesh);
      (limb.mesh.material as THREE.Material).dispose();
    }
    this.detachedLimbs.length = 0;
  }

  private killEnemy(
    enemy: EnemyInstance,
    isHeadshot: boolean,
    onPlayerAoEDamage?: (dmg: number) => void,
    onCameraShake?: (intensity: number) => void,
  ): void {
    if (!enemy.alive) return;
    enemy.alive = false;
    enemy.dying = true;
    enemy.deathTimer = 0;

    if (isHeadshot) {
      enemy.headMesh.visible = false;
      const explosiveHeadshot = Math.random() < 0.72;
      this.particles.spawnBloodBurst(
        enemy.x,
        enemy.def.heightScale * 1.5,
        enemy.z,
        0,
        0,
        explosiveHeadshot ? 30 : 17,
        true,
      );
    }

    this.startRagdoll(enemy);
    this.particles.spawnBloodBurst(
      enemy.x,
      0.82,
      enemy.z,
      enemy.ragdollVelocityX,
      enemy.ragdollVelocityZ,
      16,
      false,
    );
    this.particles.spawnBloodSplat(enemy.x, enemy.z, 0.9 + Math.random() * 0.45);

    if (enemy.def.explodesOnDeath) {
      this.triggerExplosion(
        enemy.x,
        enemy.z,
        enemy.def.explosionRadius,
        enemy.def.explosionDamage,
        enemy.uid,
        onPlayerAoEDamage,
        onCameraShake,
      );
    } else {
      this.audio.playZombieDeath();
    }

    this.events.emit('enemy:killed', {
      id: enemy.def.id,
      isHeadshot,
      currency: enemy.def.currencyReward,
      xp: enemy.def.xpReward,
      score: enemy.def.scoreReward,
    });
  }

  private triggerExplosion(
    ex: number,
    ez: number,
    radius: number,
    damage: number,
    sourceUid: number,
    onPlayerAoEDamage?: (dmg: number) => void,
    onCameraShake?: (intensity: number) => void,
  ): void {
    this.particles.spawnExplosion(ex, 0.5, ez, radius);
    this.audio.playExplosion();
    onCameraShake?.(0.75);

    // Damage nearby zombies (chain reactions!)
    for (let i = 0; i < this.enemies.length; i++) {
      const other = this.enemies[i];
      if (!other.alive || other.uid === sourceUid) continue;
      const dx = other.x - ex;
      const dz = other.z - ez;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        const falloff = 1 - dist / (radius * 1.15);
        const nx = dist > 0.01 ? dx / dist : 1;
        const nz = dist > 0.01 ? dz / dist : 0;
        this.damageEnemy(
          other,
          Math.round(damage * 1.35 * falloff),
          false,
          nx,
          nz,
          10 * falloff,
          onPlayerAoEDamage,
          onCameraShake,
        );
      }
    }

    if (onPlayerAoEDamage) {
      onPlayerAoEDamage(damage);
    }
  }

  updateMenuAmbient(dt: number): void {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      e.walkCycle += dt * 4.2;
      e.yaw += Math.sin(e.walkCycle * 0.25 + e.uid) * dt * 0.65;
      const nx = e.x + Math.sin(e.yaw) * e.speed * 0.45 * dt;
      const nz = e.z + Math.cos(e.yaw) * e.speed * 0.45 * dt;
      const res = this.collision.resolveCircleMovement(nx, nz, e.def.radius);
      if (res.hitWall) {
        e.yaw += Math.PI * 0.7;
      }
      e.x = res.x;
      e.z = res.z;
      e.group.position.set(e.x, 0, e.z);
      e.bodyPivot.rotation.y = e.yaw;
      e.leftLeg.rotation.x = Math.sin(e.walkCycle) * 0.45;
      e.rightLeg.rotation.x = -Math.sin(e.walkCycle) * 0.45;
    }
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    playerRadius: number,
    onAttackPlayer: (damage: number) => void,
    onExplosionCheckPlayer: (ex: number, ez: number, radius: number, dmg: number) => void,
    onCameraShake?: (intensity: number) => void,
  ): void {
    this.updateCorpses(dt);

    // Rebuild spatial hash grid for fast neighbor separation
    this.grid.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive && (this.testFocusUid === null || this.enemies[i].uid === this.testFocusUid)) {
        this.grid.insert(this.enemies[i]);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (e.dying) continue;

      if (!e.alive) continue;
      if (this.testFocusUid !== null && e.uid !== this.testFocusUid) continue;

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        e.skinMat.emissive.set('#ffffff');
        e.skinMat.emissiveIntensity = 0.75;
        e.torsoMat.emissive.set('#ffffff');
        e.torsoMat.emissiveIntensity = 0.55;
      } else {
        e.skinMat.emissive.set('#000000');
        e.skinMat.emissiveIntensity = 0;
        e.torsoMat.emissive.set('#000000');
        e.torsoMat.emissiveIntensity = 0;
      }

      if (e.attackTimer > 0) {
        e.attackTimer = Math.max(0, e.attackTimer - dt);
      }
      if (e.injuryCooldown > 0) {
        e.injuryCooldown = Math.max(0, e.injuryCooldown - dt);
      }

      // Direction toward player
      const toPlayerX = playerX - e.x;
      const toPlayerZ = playerZ - e.z;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);
      let dirX = distToPlayer > 0.001 ? toPlayerX / distToPlayer : 0;
      let dirZ = distToPlayer > 0.001 ? toPlayerZ / distToPlayer : 1;

      // Neighbor separation so hordes fan out around the player cleanly
      let sepX = 0;
      let sepZ = 0;
      this.grid.queryRadius(e.x, e.z, e.def.radius * 2.6, this.neighborScratch);
      for (let n = 0; n < this.neighborScratch.length; n++) {
        const other = this.neighborScratch[n];
        if (other.uid === e.uid) continue;
        const dx = e.x - other.x;
        const dz = e.z - other.z;
        const dSq = dx * dx + dz * dz;
        const minSep = e.def.radius + other.def.radius + 0.12;
        if (dSq > 1e-5 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) / minSep;
          sepX += (dx / d) * push * 2.6;
          sepZ += (dz / d) * push * 2.6;
        }
      }

      // Check obstacle directly ahead; if blocked, apply tangent steering around building/car
      const lookAhead = e.def.radius + 0.85;
      if (this.collision.pointInStaticCollider(e.x + dirX * lookAhead, e.z + dirZ * lookAhead, e.def.radius * 0.4)) {
        const perpX = -dirZ * e.avoidDir;
        const perpZ = dirX * e.avoidDir;
        dirX = dirX * 0.25 + perpX * 0.95;
        dirZ = dirZ * 0.25 + perpZ * 0.95;
      }

      // Decay knockback velocity
      e.knockVx = THREE.MathUtils.damp(e.knockVx, 0, 10, dt);
      e.knockVz = THREE.MathUtils.damp(e.knockVz, 0, 10, dt);

      const oneLegLost = e.leftLegDetached !== e.rightLegDetached;
      const legMobility = e.crawling
        ? (e.leftArmDetached && e.rightArmDetached ? 0.14 : 0.42)
        : (oneLegLost ? 0.58 : 1);
      const effectiveSpeed = e.speed * legMobility;
      const effectiveAttackRange = e.crawling ? 0.98 : e.def.attackRange;
      const moveActive = distToPlayer > effectiveAttackRange * 0.72;
      const desiredVx = (moveActive ? dirX * effectiveSpeed : 0) + sepX;
      const desiredVz = (moveActive ? dirZ * effectiveSpeed : 0) + sepZ;

      e.vx = THREE.MathUtils.damp(e.vx, desiredVx, 10, dt);
      e.vz = THREE.MathUtils.damp(e.vz, desiredVz, 10, dt);

      const nextX = e.x + (e.vx + e.knockVx) * dt;
      const nextZ = e.z + (e.vz + e.knockVz) * dt;
      const resolved = this.collision.resolveCircleMovement(nextX, nextZ, e.def.radius);

      // If still stuck against a wall corner, flip avoidance side
      if (resolved.hitWall && Math.hypot(resolved.x - e.x, resolved.z - e.z) < e.speed * dt * 0.25) {
        e.stuckTimer += dt;
        if (e.stuckTimer > 0.45) {
          e.avoidDir *= -1;
          e.stuckTimer = 0;
        }
      } else {
        e.stuckTimer = 0;
      }

      e.x = resolved.x;
      e.z = resolved.z;

      // Face player
      const targetYaw = Math.atan2(toPlayerX, toPlayerZ);
      let angleDiff = targetYaw - e.yaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      e.yaw += angleDiff * Math.min(1, dt * 10);

      e.group.position.set(e.x, 0, e.z);
      e.bodyPivot.rotation.y = e.yaw;

      // A single remaining leg gives a short, weak hop before the zombie collapses.
      if (!e.crawling && e.hopTimer > 0) {
        e.hopTimer = Math.max(0, e.hopTimer - dt);
        if (e.hopTimer <= 0) this.enterCrawler(e, dirX, dirZ);
      }

      // Walk / crawl animation
      const speedMag = Math.hypot(e.vx, e.vz);
      e.walkCycle += dt * Math.max(2.5, speedMag * 1.9) * (e.hopTimer > 0 ? 1.35 : 1);
      if (e.crawling) {
        e.bodyPivot.rotation.order = 'YXZ';
        e.bodyPivot.rotation.x = Math.PI / 2;
        e.bodyPivot.rotation.z = Math.sin(e.walkCycle * 0.8) * 0.025;
        const crawlPhase = e.walkCycle * 1.55;
        const crawlBob = moveActive ? Math.abs(Math.sin(crawlPhase * 2)) * 0.025 : 0;
        e.bodyPivot.position.y = 0.2 + 0.26 * e.def.heightScale + crawlBob;

        // The shoulders alternately reach forward, plant, and pull the chest along.
        // Arm reach is animated on local Y; with the prone body rotation this becomes
        // forward movement while the small local-Z offset keeps hands above the floor.
        const leftPhase = crawlPhase;
        const rightPhase = crawlPhase + Math.PI;
        const leftReach = moveActive ? Math.max(0, Math.sin(leftPhase)) * 0.2 : 0.04;
        const rightReach = moveActive ? Math.max(0, Math.sin(rightPhase)) * 0.2 : 0.04;
        const leftPull = moveActive ? Math.max(0, -Math.sin(leftPhase)) : 0;
        const rightPull = moveActive ? Math.max(0, -Math.sin(rightPhase)) : 0;

        if (!e.leftArmDetached) {
          e.leftArm.position.set(-0.39, 1.48 + leftReach, 0.07);
          e.leftArm.rotation.set(-Math.PI / 2 + leftPull * 0.22, 0, Math.cos(leftPhase) * 0.11);
        }
        if (!e.rightArmDetached) {
          e.rightArm.position.set(0.39, 1.48 + rightReach, 0.07);
          e.rightArm.rotation.set(-Math.PI / 2 + rightPull * 0.22, 0, -Math.cos(rightPhase) * 0.11);
        }

        // Chest and head shift with the alternating arm pulls; the remaining leg drags.
        e.torsoGroup.rotation.x = moveActive ? Math.sin(crawlPhase) * 0.045 : 0;
        e.torsoGroup.rotation.z = moveActive ? Math.sin(crawlPhase * 0.5) * 0.04 : 0;
        e.headMesh.rotation.x = moveActive ? 0.035 + Math.sin(crawlPhase + 0.7) * 0.055 : 0.025;
        e.headMesh.rotation.z = moveActive ? Math.sin(crawlPhase * 0.5) * 0.035 : 0;

        if (!e.leftLegDetached) {
          e.leftLeg.rotation.x = 0.18 + (moveActive ? Math.sin(crawlPhase + Math.PI) * 0.15 : 0);
        }
        if (!e.rightLegDetached) {
          e.rightLeg.rotation.x = -0.18 + (moveActive ? Math.sin(crawlPhase) * 0.15 : 0);
        }

        // A wider, irregular smear and separated droplets follow the damaged body.
        e.bloodTrailTimer -= dt;
        if (e.bloodTrailTimer <= 0 && speedMag > 0.18) {
          const moveX = e.vx / speedMag;
          const moveZ = e.vz / speedMag;
          const trailWeight = e.leftLegDetached && e.rightLegDetached ? 1 : 0.72;
          this.particles.spawnBloodTrail(e.x, e.z, moveX, moveZ, trailWeight);
          e.bloodTrailTimer = 0.16 + Math.random() * 0.09;
        }
      } else {
        e.bodyPivot.rotation.x = 0;
        const oneLegHopping = (e.leftLegDetached !== e.rightLegDetached) && e.hopTimer > 0;
        const hop = oneLegHopping
          ? (moveActive ? Math.max(0, Math.sin(e.walkCycle * 2.8)) * 0.12 : 0.015)
          : 0;
        e.bodyPivot.rotation.z = moveActive
          ? Math.sin(e.walkCycle * 0.5) * 0.035 + hop * 0.18
          : Math.sin(e.walkCycle * 0.25) * 0.012;
        e.bodyPivot.position.y = 1.18 * e.def.heightScale + hop;
        const legSwing = moveActive ? Math.sin(e.walkCycle) * (oneLegHopping ? 0.34 : 0.58) : 0;
        if (!e.leftLegDetached) e.leftLeg.rotation.x = legSwing;
        if (!e.rightLegDetached) e.rightLeg.rotation.x = -legSwing;
      }

      // Attack player when in reach
      if (distToPlayer <= effectiveAttackRange + playerRadius * 0.5 && e.attackTimer <= 0) {
        if (e.def.id === 'exploder') {
          // Exploder detonates on contact
          this.killEnemy(
            e,
            false,
            (dmg) => onExplosionCheckPlayer(e.x, e.z, e.def.explosionRadius, dmg),
            onCameraShake,
          );
          continue;
        }
        e.attackTimer = e.def.attackCooldown;
        const missingArms = Number(e.leftArmDetached) + Number(e.rightArmDetached);
        const armDamageFactor = missingArms === 2 ? 0.35 : missingArms === 1 ? 0.72 : 1;
        const crawlDamageFactor = e.crawling ? 0.62 : 1;
        onAttackPlayer(Math.max(1, Math.round(e.damage * armDamageFactor * crawlDamageFactor)));
      }

      // Arm lunge animation; detached arms remain absent.
      if (!e.crawling) {
        const lunge = e.attackTimer > e.def.attackCooldown * 0.65 ? -0.55 : 0;
        const armSwing = moveActive ? Math.sin(e.walkCycle) * 0.26 : Math.sin(e.walkCycle * 0.5) * 0.045;
        if (!e.leftArmDetached) e.leftArm.rotation.set(0.24 + lunge + armSwing, 0, 0.04);
        if (!e.rightArmDetached) e.rightArm.rotation.set(0.24 + lunge - armSwing, 0, -0.04);
        e.headMesh.rotation.z = Math.sin(e.walkCycle * 0.45) * 0.045;
      }
    }
  }

  private disposeEnemyAt(index: number): void {
    const e = this.enemies[index];
    this.group.remove(e.group);
    e.skinMat.dispose();
    e.torsoMat.dispose();
    e.pantsMat.dispose();
    e.armorMat.dispose();
    e.boneMat.dispose();
    e.coreMat.dispose();
    e.accentMat.dispose();
    e.eyeMat.dispose();
    e.shadowMat.dispose();
    this.enemies.splice(index, 1);
  }

  setTestFocus(uid: number | null): void {
    this.testFocusUid = uid;
  }

  clear(): void {
    this.testFocusUid = null;
    this.ragdollJoints.length = 0;
    for (const segment of this.ragdollSegments) {
      this.group.remove(segment.object);
    }
    this.ragdollSegments.length = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      this.disposeEnemyAt(i);
    }
    for (const limb of this.detachedLimbs) {
      this.group.remove(limb.mesh);
      (limb.mesh.material as THREE.Material).dispose();
    }
    this.detachedLimbs.length = 0;
  }
}
