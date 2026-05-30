// ============================================================
// SHARED SKELETON SYSTEM - Single source of truth
// Used by both MotionEditor and StickFigure components
// ============================================================

import * as THREE from 'three';

// ============================================================
// PROPORTIONS - Single source of truth
// ============================================================
export const H = 0.5;
export const TOTAL_HEIGHT = 5.0;

export const PROPORTIONS = {
  // Head
  headRadius: 0.5 * H,
  headHeight: 1.0 * H,
  
  // Neck
  neckLength: 0.25 * H,
  neckRadius: 0.08 * H,
  
  // Torso segments
  pelvisToWaist: 0.25 * H,
  waistToChest: 0.75 * H,
  totalTorsoLength: 1.25 * H,
  
  // Chest dimensions
  chestWidth: 0.25 * H,
  chestDepth: 0.15 * H,
  
  // Pelvis dimensions
  pelvisWidth: 0.28 * H,
  pelvisHeight: 0.15 * H,
  
  // Arms
  upperArmLength: 0.65 * H,
  lowerArmLength: 0.60 * H,
  armThickness: 0.07 * H,
  
  // Legs
  upperLegLength: 1.25 * H,
  lowerLegLength: 1.25 * H,
  legThickness: 0.08 * H,
  footLength: 0.25 * H,
  
  // Joints
  jointRadius: 0.05 * H,
  
  // Body part colors
  pelvisColor: '#ff8866',
  waistColor: '#ffaa77',
  chestColor: '#ffcc88',
  neckColor: '#ffdd99',
  headColor: '#ffeeaa',
};

// Calculate bind pose root Y (pelvis position when feet are on ground)
export const BIND_POSE_ROOT_Y = PROPORTIONS.upperLegLength + PROPORTIONS.lowerLegLength; // = 1.25

// ============================================================
// JOINT DEFINITIONS - Full FK hierarchy for MotionEditor
// ============================================================
export const FULL_JOINTS = [
  { name: 'pelvis', parent: null, color: '#ff8866', limits: { z: { min: -0.2, max: 0.2 } }, canTranslate: true, canRotate: true, offset: { x: 0, y: 0, z: 0 } },
  { name: 'waist', parent: 'pelvis', color: '#ffaa77', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.pelvisToWaist, z: 0 } },
  { name: 'chest', parent: 'waist', color: '#ffcc88', limits: { z: { min: -0.4, max: 0.4 }, x: { min: -0.25, max: 0.25 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.waistToChest, z: 0 } },
  { name: 'neck', parent: 'chest', color: '#ffdd99', limits: { z: { min: -0.3, max: 0.3 }, x: { min: -0.2, max: 0.2 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.waistToChest * 0.5, z: 0 } },
  { name: 'head', parent: 'neck', color: '#ffeeaa', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.35, max: 0.35 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.neckLength, z: 0 } },
  
  { name: 'leftShoulder', parent: 'chest', color: '#aaff88', limits: { z: { min: -1.2, max: 0.5 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: -PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
  { name: 'leftElbow', parent: 'leftShoulder', color: '#88ffaa', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
  { name: 'leftWrist', parent: 'leftElbow', color: '#66ffcc', limits: { z: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
  
  { name: 'rightShoulder', parent: 'chest', color: '#aaff88', limits: { z: { min: -0.5, max: 1.2 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
  { name: 'rightElbow', parent: 'rightShoulder', color: '#88ffaa', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
  { name: 'rightWrist', parent: 'rightElbow', color: '#66ffcc', limits: { z: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
  
  { name: 'leftHip', parent: 'pelvis', color: '#8866ff', limits: { z: { min: -1.2, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: -PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
  { name: 'leftKnee', parent: 'leftHip', color: '#aa88ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
  { name: 'leftAnkle', parent: 'leftKnee', color: '#ccaaFF', limits: { z: { min: -0.5, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
  { name: 'leftFoot', parent: 'leftAnkle', color: '#eeddFF', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
  
  { name: 'rightHip', parent: 'pelvis', color: '#8866ff', limits: { z: { min: -0.8, max: 1.2 } }, canTranslate: false, canRotate: true, offset: { x: PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
  { name: 'rightKnee', parent: 'rightHip', color: '#aa88ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
  { name: 'rightAnkle', parent: 'rightKnee', color: '#ccaaFF', limits: { z: { min: -0.5, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
  { name: 'rightFoot', parent: 'rightAnkle', color: '#eeddFF', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
];
export const JOINTS = FULL_JOINTS;  // For backward compatibility with MotionEditor


// ============================================================
// SIMPLIFIED JOINTS FOR STUDIO COMPATIBILITY
// Maps full FK joints to the simpler StickFigure.jsx joints
// ============================================================
export const SIMPLE_JOINTS = [
  'torso', 'head', 'leftShoulder', 'leftElbow', 'rightShoulder', 'rightElbow',
  'leftHip', 'leftKnee', 'rightHip', 'rightKnee'
];

// Conversion mapping from full FK to simple joints
export function convertToSimpleRotations(fullRotations) {
  const simple = {};
  
  // Map chest + waist + pelvis rotation to simple torso rotation
  const pelvisRot = fullRotations.pelvis || { x: 0, y: 0, z: 0 };
  const waistRot = fullRotations.waist || { x: 0, y: 0, z: 0 };
  const chestRot = fullRotations.chest || { x: 0, y: 0, z: 0 };
  
  // Combined torso rotation (sum of all spine segments)
  simple.torso = {
    x: pelvisRot.x + waistRot.x + chestRot.x,
    y: pelvisRot.y + waistRot.y + chestRot.y,
    z: pelvisRot.z + waistRot.z + chestRot.z
  };
  
  // Head rotation (neck + head)
  const neckRot = fullRotations.neck || { x: 0, y: 0, z: 0 };
  const headRot = fullRotations.head || { x: 0, y: 0, z: 0 };
  simple.head = {
    x: neckRot.x + headRot.x,
    y: neckRot.y + headRot.y,
    z: neckRot.z + headRot.z
  };
  
  // Direct mapping for limbs (they use same names)
  simple.leftShoulder = fullRotations.leftShoulder || { x: 0, y: 0, z: 0 };
  simple.leftElbow = fullRotations.leftElbow || { x: 0, y: 0, z: 0 };
  simple.rightShoulder = fullRotations.rightShoulder || { x: 0, y: 0, z: 0 };
  simple.rightElbow = fullRotations.rightElbow || { x: 0, y: 0, z: 0 };
  simple.leftHip = fullRotations.leftHip || { x: 0, y: 0, z: 0 };
  simple.leftKnee = fullRotations.leftKnee || { x: 0, y: 0, z: 0 };
  simple.rightHip = fullRotations.rightHip || { x: 0, y: 0, z: 0 };
  simple.rightKnee = fullRotations.rightKnee || { x: 0, y: 0, z: 0 };
  
  return simple;
}

// Convert simple rotations (from loaded motion) to full FK rotations
export function convertToFullRotations(simpleRotations) {
  const full = {};
  
  // Spread simple rotations to matching full joints
  SIMPLE_JOINTS.forEach(jointName => {
    if (simpleRotations[jointName]) {
      full[jointName] = { ...simpleRotations[jointName] };
    }
  });
  
  // Initialize missing full joints with defaults
  FULL_JOINTS.forEach(joint => {
    if (!full[joint.name]) {
      full[joint.name] = { x: 0, y: 0, z: 0 };
    }
  });
  
  // If we have simple torso but no spine segments, distribute to pelvis/waist/chest
  if (simpleRotations.torso && !simpleRotations.pelvis && !simpleRotations.waist && !simpleRotations.chest) {
    const torsoRot = simpleRotations.torso;
    // Distribute evenly or just put on chest for simplicity
    full.chest = { x: torsoRot.x * 0.5, y: torsoRot.y * 0.5, z: torsoRot.z * 0.5 };
    full.waist = { x: torsoRot.x * 0.3, y: torsoRot.y * 0.3, z: torsoRot.z * 0.3 };
    full.pelvis = { x: torsoRot.x * 0.2, y: torsoRot.y * 0.2, z: torsoRot.z * 0.2 };
  }
  
  // If we have simple head but no neck
  if (simpleRotations.head && !full.neck) {
    full.neck = { x: simpleRotations.head.x * 0.3, y: simpleRotations.head.y * 0.3, z: simpleRotations.head.z * 0.3 };
    full.head = { x: simpleRotations.head.x * 0.7, y: simpleRotations.head.y * 0.7, z: simpleRotations.head.z * 0.7 };
  }
  
  return full;
}

// ============================================================
// DEFAULT BIND POSE
// ============================================================
export const DEFAULT_BIND_POSE = {
  rootPosition: { x: 0, y: BIND_POSE_ROOT_Y, z: 0 },
  rotations: {}
};

FULL_JOINTS.forEach(j => {
  DEFAULT_BIND_POSE.rotations[j.name] = { x: 0, y: 0, z: 0 };
});

// ============================================================
// TRANSFORM NODE FOR FK COMPUTATION
// ============================================================
class TransformNode {
  constructor(name, parent, offset, rotation) {
    this.name = name;
    this.parent = parent;
    this.offset = { ...offset };
    this.rotation = rotation ? { ...rotation } : { x: 0, y: 0, z: 0 };
    this.worldPosition = { x: 0, y: 0, z: 0 };
    this.worldRotation = { x: 0, y: 0, z: 0 };
  }
}

function rotatePointQuaternion(point, rotation) {
  const euler = new THREE.Euler(rotation.x, rotation.y, rotation.z, 'XYZ');
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const vec = new THREE.Vector3(point.x, point.y, point.z);
  vec.applyQuaternion(quat);
  return { x: vec.x, y: vec.y, z: vec.z };
}

// ============================================================
// MAIN FK COMPUTATION - Single source of truth
// ============================================================
export function computeHierarchicalPose(rotations, rootPosition) {
  const nodes = new Map();
  
  // Create all nodes
  FULL_JOINTS.forEach(joint => {
    const rot = rotations?.[joint.name] || { x: 0, y: 0, z: 0 };
    const offset = joint.offset || { x: 0, y: 0, z: 0 };
    nodes.set(joint.name, new TransformNode(joint.name, joint.parent, offset, rot));
  });
  
  // Set root position for pelvis
  const pelvisNode = nodes.get('pelvis');
  if (pelvisNode) {
    pelvisNode.worldPosition = { 
      x: rootPosition?.x || 0, 
      y: rootPosition?.y ?? BIND_POSE_ROOT_Y, 
      z: rootPosition?.z || 0 
    };
    const euler = new THREE.Euler(pelvisNode.rotation.x, pelvisNode.rotation.y, pelvisNode.rotation.z, 'XYZ');
    const quat = new THREE.Quaternion().setFromEuler(euler);
    const eulerWorld = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
    pelvisNode.worldRotation = { x: eulerWorld.x, y: eulerWorld.y, z: eulerWorld.z };
  }
  
  // Propagate transforms
  const computeNode = (node) => {
    if (!node) return;
    
    if (node.parent) {
      const parentNode = nodes.get(node.parent);
      if (parentNode) {
        const rotatedOffset = rotatePointQuaternion(node.offset, parentNode.worldRotation);
        
        node.worldPosition = {
          x: parentNode.worldPosition.x + rotatedOffset.x,
          y: parentNode.worldPosition.y + rotatedOffset.y,
          z: parentNode.worldPosition.z + rotatedOffset.z
        };
        
        const localEuler = new THREE.Euler(node.rotation.x, node.rotation.y, node.rotation.z, 'XYZ');
        const parentEuler = new THREE.Euler(parentNode.worldRotation.x, parentNode.worldRotation.y, parentNode.worldRotation.z, 'XYZ');
        const localQuat = new THREE.Quaternion().setFromEuler(localEuler);
        const parentQuat = new THREE.Quaternion().setFromEuler(parentEuler);
        const worldQuat = parentQuat.clone().multiply(localQuat);
        const eulerWorld = new THREE.Euler().setFromQuaternion(worldQuat, 'XYZ');
        
        node.worldRotation = { x: eulerWorld.x, y: eulerWorld.y, z: eulerWorld.z };
      }
    }
  };
  
  FULL_JOINTS.forEach(joint => {
    computeNode(nodes.get(joint.name));
  });
  
  // Foot grounding clamp
  const leftFoot = nodes.get('leftFoot');
  const rightFoot = nodes.get('rightFoot');
  let lowestFootY = 0;
  if (leftFoot) lowestFootY = Math.min(lowestFootY, leftFoot.worldPosition.y);
  if (rightFoot) lowestFootY = Math.min(lowestFootY, rightFoot.worldPosition.y);
  
  if (lowestFootY < 0) {
    const offset = -lowestFootY;
    nodes.forEach(node => {
      node.worldPosition.y += offset;
    });
  }
  
  // Build result
  const result = {};
  nodes.forEach((node, name) => {
    result[name] = {
      position: node.worldPosition,
      rotation: node.worldRotation,
      localRotation: node.rotation
    };
  });
  
  return result;
}

// ============================================================
// HELPER: Sample keyframes at a given time
// ============================================================
export function sampleKeyframes(keyframes, time, duration, loop) {
  if (!keyframes || keyframes.length === 0) return 0;
  if (keyframes.length === 1) return keyframes[0][1];
  
  let animTime = time;
  if (loop && duration > 0) animTime = time % duration;
  else if (animTime > duration) animTime = duration;
  
  let prevFrame = keyframes[0];
  let nextFrame = keyframes[keyframes.length - 1];
  
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
      prevFrame = keyframes[i];
      nextFrame = keyframes[i + 1];
      break;
    }
  }
  
  if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
  const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
  return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
}

// ============================================================
// LOAD ANIMATION INTO STATE - WITH CONVERSION
// ============================================================
export function loadAnimationToState(animData, time, setRotations, setRootPosition) {
  if (!animData) return;
  
  const duration = animData.duration || 2.0;
  const loop = animData.loop !== false;
  
  // Check if this is a full FK animation or simple animation
  const isFullFK = animData.joints && Object.keys(animData.joints).some(key => 
    FULL_JOINTS.some(j => j.name === key)
  );
  
  let loadedRotations = {};
  
  if (isFullFK) {
    // Load full FK rotations directly
    FULL_JOINTS.forEach(joint => {
      const jointData = animData.joints[joint.name];
      if (jointData) {
        loadedRotations[joint.name] = {
          x: sampleKeyframes(jointData.x, time, duration, loop),
          y: sampleKeyframes(jointData.y, time, duration, loop),
          z: sampleKeyframes(jointData.z, time, duration, loop),
        };
      } else {
        loadedRotations[joint.name] = { x: 0, y: 0, z: 0 };
      }
    });
  } else {
    // Load simple rotations and convert to full FK
    const simpleRotations = {};
    SIMPLE_JOINTS.forEach(joint => {
      const jointData = animData.joints?.[joint];
      if (jointData) {
        simpleRotations[joint] = {
          x: sampleKeyframes(jointData.x, time, duration, loop),
          y: sampleKeyframes(jointData.y, time, duration, loop),
          z: sampleKeyframes(jointData.z, time, duration, loop),
        };
      } else {
        simpleRotations[joint] = { x: 0, y: 0, z: 0 };
      }
    });
    loadedRotations = convertToFullRotations(simpleRotations);
  }
  
  setRotations(loadedRotations);
  
  // Load root position
  let rootX = 0, rootY = BIND_POSE_ROOT_Y, rootZ = 0;
  
  if (animData.rootPosition) {
    if (animData.rootPosition.x && Array.isArray(animData.rootPosition.x) && animData.rootPosition.x.length > 0) {
      rootX = sampleKeyframes(animData.rootPosition.x, time, duration, loop);
      rootY = sampleKeyframes(animData.rootPosition.y, time, duration, loop);
      rootZ = sampleKeyframes(animData.rootPosition.z, time, duration, loop);
    } else {
      rootX = animData.rootPosition.x || 0;
      rootY = animData.rootPosition.y ?? BIND_POSE_ROOT_Y;
      rootZ = animData.rootPosition.z || 0;
    }
  }
  
  setRootPosition({ x: rootX, y: rootY, z: rootZ });
}








// // ============================================================
// // SHARED SKELETON SYSTEM - Single source of truth
// // Used by both MotionEditor and StickFigure components
// // ============================================================

// import * as THREE from 'three';

// // ============================================================
// // PROPORTIONS - Single source of truth
// // ============================================================
// export const H = 0.5;
// export const TOTAL_HEIGHT = 5.0;

// export const PROPORTIONS = {
//   // Head
//   headRadius: 0.5 * H,
//   headHeight: 1.0 * H,
  
//   // Neck
//   neckLength: 0.25 * H,
//   neckRadius: 0.08 * H,
  
//   // Torso segments
//   pelvisToWaist: 0.25 * H,
//   waistToChest: 0.75 * H,
//   totalTorsoLength: 1.25 * H,
  
//   // Chest dimensions
//   chestWidth: 0.25 * H,
//   chestDepth: 0.15 * H,
  
//   // Pelvis dimensions
//   pelvisWidth: 0.28 * H,
//   pelvisHeight: 0.15 * H,
  
//   // Arms
//   upperArmLength: 0.65 * H,
//   lowerArmLength: 0.60 * H,
//   armThickness: 0.07 * H,
  
//   // Legs
//   upperLegLength: 1.25 * H,
//   lowerLegLength: 1.25 * H,
//   legThickness: 0.08 * H,
//   footLength: 0.25 * H,
  
//   // Joints
//   jointRadius: 0.05 * H,
  
//   // Body part colors
//   pelvisColor: '#ff8866',
//   waistColor: '#ffaa77',
//   chestColor: '#ffcc88',
//   neckColor: '#ffdd99',
//   headColor: '#ffeeaa',
// };

// // Calculate bind pose root Y (pelvis position when feet are on ground)
// // Feet at Y=0, ankles at footLength=0.125*H, knees at upperLegLength=1.25*H, hips/pelvis at lowerLegLength=1.25*H
// // Total from pelvis to ground = upperLegLength + lowerLegLength - (some offset)
// // Actually: When standing straight, the pelvis is at the top of the legs
// // The feet are at Y=0, ankles at footLength, knees at ankle + lowerLegLength, pelvis at knee + upperLegLength
// // So pelvis Y = lowerLegLength + upperLegLength = 1.25*H + 1.25*H = 2.5*H = 1.25 (since H=0.5)
// // Let me simplify: Let's set pelvis Y so that feet touch ground
// export const BIND_POSE_ROOT_Y = PROPORTIONS.upperLegLength + PROPORTIONS.lowerLegLength; // 1.25 * 0.5 + 1.25 * 0.5 = 0.625 + 0.625 = 1.25

// // ============================================================
// // JOINT DEFINITIONS - Hierarchical structure
// // ============================================================
// export const JOINTS = [
//   { name: 'pelvis', parent: null, color: '#ff8866', limits: { z: { min: -0.2, max: 0.2 } }, canTranslate: true, canRotate: true, offset: { x: 0, y: 0, z: 0 } },
//   { name: 'waist', parent: 'pelvis', color: '#ffaa77', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.pelvisToWaist, z: 0 } },
//   { name: 'chest', parent: 'waist', color: '#ffcc88', limits: { z: { min: -0.4, max: 0.4 }, x: { min: -0.25, max: 0.25 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.waistToChest, z: 0 } },
//   { name: 'neck', parent: 'chest', color: '#ffdd99', limits: { z: { min: -0.3, max: 0.3 }, x: { min: -0.2, max: 0.2 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.waistToChest * 0.5, z: 0 } },
//   { name: 'head', parent: 'neck', color: '#ffeeaa', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.35, max: 0.35 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.neckLength, z: 0 } },
  
//   { name: 'leftShoulder', parent: 'chest', color: '#aaff88', limits: { z: { min: -1.2, max: 0.5 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: -PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
//   { name: 'leftElbow', parent: 'leftShoulder', color: '#88ffaa', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
//   { name: 'leftWrist', parent: 'leftElbow', color: '#66ffcc', limits: { z: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
  
//   { name: 'rightShoulder', parent: 'chest', color: '#aaff88', limits: { z: { min: -0.5, max: 1.2 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
//   { name: 'rightElbow', parent: 'rightShoulder', color: '#88ffaa', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
//   { name: 'rightWrist', parent: 'rightElbow', color: '#66ffcc', limits: { z: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
  
//   { name: 'leftHip', parent: 'pelvis', color: '#8866ff', limits: { z: { min: -1.2, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: -PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
//   { name: 'leftKnee', parent: 'leftHip', color: '#aa88ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
//   { name: 'leftAnkle', parent: 'leftKnee', color: '#ccaaFF', limits: { z: { min: -0.5, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
//   { name: 'leftFoot', parent: 'leftAnkle', color: '#eeddFF', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
  
//   { name: 'rightHip', parent: 'pelvis', color: '#8866ff', limits: { z: { min: -0.8, max: 1.2 } }, canTranslate: false, canRotate: true, offset: { x: PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
//   { name: 'rightKnee', parent: 'rightHip', color: '#aa88ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
//   { name: 'rightAnkle', parent: 'rightKnee', color: '#ccaaFF', limits: { z: { min: -0.5, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
//   { name: 'rightFoot', parent: 'rightAnkle', color: '#eeddFF', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
// ];

// // ============================================================
// // DEFAULT BIND POSE - Feet on ground (Y=0)
// // Calculate correctly: Pelvis Y should be such that after adding leg offsets, feet end at Y=0
// // leftFoot position = pelvis.y + leftHip.offset.y + leftKnee.offset.y + leftAnkle.offset.y + leftFoot.offset.y
// // = BIND_POSE_ROOT_Y + 0 + (-upperLegLength) + (-lowerLegLength) + 0
// // = BIND_POSE_ROOT_Y - (upperLegLength + lowerLegLength)
// // For feet at Y=0: BIND_POSE_ROOT_Y - (upperLegLength + lowerLegLength) = 0
// // Therefore: BIND_POSE_ROOT_Y = upperLegLength + lowerLegLength = 1.25*H + 1.25*H = 2.5*H = 1.25
// // This matches our BIND_POSE_ROOT_Y above
// // ============================================================
// export const DEFAULT_BIND_POSE = {
//   rootPosition: { x: 0, y: BIND_POSE_ROOT_Y, z: 0 },
//   rotations: {}
// };

// JOINTS.forEach(j => {
//   DEFAULT_BIND_POSE.rotations[j.name] = { x: 0, y: 0, z: 0 };
// });

// // ============================================================
// // TRANSFORM NODE FOR FK COMPUTATION
// // ============================================================
// class TransformNode {
//   constructor(name, parent, offset, rotation) {
//     this.name = name;
//     this.parent = parent;
//     this.offset = { ...offset };
//     this.rotation = rotation ? { ...rotation } : { x: 0, y: 0, z: 0 };
//     this.worldPosition = { x: 0, y: 0, z: 0 };
//     this.worldRotation = { x: 0, y: 0, z: 0 };
//   }
// }

// function rotatePointQuaternion(point, rotation) {
//   const euler = new THREE.Euler(rotation.x, rotation.y, rotation.z, 'XYZ');
//   const quat = new THREE.Quaternion().setFromEuler(euler);
//   const vec = new THREE.Vector3(point.x, point.y, point.z);
//   vec.applyQuaternion(quat);
//   return { x: vec.x, y: vec.y, z: vec.z };
// }

// // ============================================================
// // MAIN FK COMPUTATION - Single source of truth
// // ============================================================
// export function computeHierarchicalPose(rotations, rootPosition) {
//   const nodes = new Map();
  
//   // Create all nodes
//   JOINTS.forEach(joint => {
//     const rot = rotations?.[joint.name] || { x: 0, y: 0, z: 0 };
//     const offset = joint.offset || { x: 0, y: 0, z: 0 };
//     nodes.set(joint.name, new TransformNode(joint.name, joint.parent, offset, rot));
//   });
  
//   // Set root position for pelvis
//   const pelvisNode = nodes.get('pelvis');
//   if (pelvisNode) {
//     pelvisNode.worldPosition = { 
//       x: rootPosition?.x || 0, 
//       y: rootPosition?.y ?? BIND_POSE_ROOT_Y, 
//       z: rootPosition?.z || 0 
//     };
//     const euler = new THREE.Euler(pelvisNode.rotation.x, pelvisNode.rotation.y, pelvisNode.rotation.z, 'XYZ');
//     const quat = new THREE.Quaternion().setFromEuler(euler);
//     const eulerWorld = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
//     pelvisNode.worldRotation = { x: eulerWorld.x, y: eulerWorld.y, z: eulerWorld.z };
//   }
  
//   // Propagate transforms
//   const computeNode = (node) => {
//     if (!node) return;
    
//     if (node.parent) {
//       const parentNode = nodes.get(node.parent);
//       if (parentNode) {
//         const rotatedOffset = rotatePointQuaternion(node.offset, parentNode.worldRotation);
        
//         node.worldPosition = {
//           x: parentNode.worldPosition.x + rotatedOffset.x,
//           y: parentNode.worldPosition.y + rotatedOffset.y,
//           z: parentNode.worldPosition.z + rotatedOffset.z
//         };
        
//         const localEuler = new THREE.Euler(node.rotation.x, node.rotation.y, node.rotation.z, 'XYZ');
//         const parentEuler = new THREE.Euler(parentNode.worldRotation.x, parentNode.worldRotation.y, parentNode.worldRotation.z, 'XYZ');
//         const localQuat = new THREE.Quaternion().setFromEuler(localEuler);
//         const parentQuat = new THREE.Quaternion().setFromEuler(parentEuler);
//         const worldQuat = parentQuat.clone().multiply(localQuat);
//         const eulerWorld = new THREE.Euler().setFromQuaternion(worldQuat, 'XYZ');
        
//         node.worldRotation = { x: eulerWorld.x, y: eulerWorld.y, z: eulerWorld.z };
//       }
//     }
//   };
  
//   JOINTS.forEach(joint => {
//     computeNode(nodes.get(joint.name));
//   });
  
//   // Foot grounding clamp - ensure feet don't go below ground
//   const leftFoot = nodes.get('leftFoot');
//   const rightFoot = nodes.get('rightFoot');
//   let lowestFootY = 0;
//   if (leftFoot) lowestFootY = Math.min(lowestFootY, leftFoot.worldPosition.y);
//   if (rightFoot) lowestFootY = Math.min(lowestFootY, rightFoot.worldPosition.y);
  
//   if (lowestFootY < 0) {
//     const offset = -lowestFootY;
//     // Adjust entire skeleton up
//     nodes.forEach(node => {
//       node.worldPosition.y += offset;
//     });
//   }
  
//   // Build result
//   const result = {};
//   nodes.forEach((node, name) => {
//     result[name] = {
//       position: node.worldPosition,
//       rotation: node.worldRotation,
//       localRotation: node.rotation
//     };
//   });
  
//   return result;
// }

// // ============================================================
// // HELPER: Sample keyframes at a given time
// // ============================================================
// export function sampleKeyframes(keyframes, time, duration, loop) {
//   if (!keyframes || keyframes.length === 0) return 0;
//   if (keyframes.length === 1) return keyframes[0][1];
  
//   let animTime = time;
//   if (loop && duration > 0) animTime = time % duration;
//   else if (animTime > duration) animTime = duration;
  
//   let prevFrame = keyframes[0];
//   let nextFrame = keyframes[keyframes.length - 1];
  
//   for (let i = 0; i < keyframes.length - 1; i++) {
//     if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
//       prevFrame = keyframes[i];
//       nextFrame = keyframes[i + 1];
//       break;
//     }
//   }
  
//   if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
//   const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
//   return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// }

// // ============================================================
// // LOAD ANIMATION INTO ROTATIONS
// // ============================================================
// export function loadAnimationToState(animData, time, setRotations, setRootPosition) {
//   if (!animData) return;
  
//   const duration = animData.duration || 2.0;
//   const loop = animData.loop !== false;
  
//   // Load joint rotations
//   const newRotations = {};
//   JOINTS.forEach(joint => {
//     const jointData = animData.joints?.[joint.name];
//     if (jointData) {
//       newRotations[joint.name] = {
//         x: sampleKeyframes(jointData.x, time, duration, loop),
//         y: sampleKeyframes(jointData.y, time, duration, loop),
//         z: sampleKeyframes(jointData.z, time, duration, loop),
//       };
//     } else {
//       newRotations[joint.name] = { x: 0, y: 0, z: 0 };
//     }
//   });
  
//   setRotations(newRotations);
  
//   // Load root position (could be animated or static)
//   let rootX = 0, rootY = BIND_POSE_ROOT_Y, rootZ = 0;
  
//   if (animData.rootPosition) {
//     if (animData.rootPosition.x && Array.isArray(animData.rootPosition.x) && animData.rootPosition.x.length > 0) {
//       rootX = sampleKeyframes(animData.rootPosition.x, time, duration, loop);
//       rootY = sampleKeyframes(animData.rootPosition.y, time, duration, loop);
//       rootZ = sampleKeyframes(animData.rootPosition.z, time, duration, loop);
//     } else {
//       rootX = animData.rootPosition.x || 0;
//       rootY = animData.rootPosition.y ?? BIND_POSE_ROOT_Y;
//       rootZ = animData.rootPosition.z || 0;
//     }
//   }
  
//   setRootPosition({ x: rootX, y: rootY, z: rootZ });
// }








// // // ============================================================
// // // SHARED SKELETON SYSTEM - Single source of truth
// // // Used by both MotionEditor and StickFigure components
// // // ============================================================

// // import * as THREE from 'three';

// // // ============================================================
// // // PROPORTIONS - Single source of truth
// // // ============================================================
// // export const H = 0.5;
// // export const TOTAL_HEIGHT = 5.0;

// // export const PROPORTIONS = {
// //   // Head
// //   headRadius: 0.5 * H,
// //   headHeight: 1.0 * H,
  
// //   // Neck
// //   neckLength: 0.25 * H,
// //   neckRadius: 0.08 * H,
  
// //   // Torso segments
// //   pelvisToWaist: 0.25 * H,
// //   waistToChest: 0.75 * H,
// //   totalTorsoLength: 1.25 * H,
  
// //   // Chest dimensions
// //   chestWidth: 0.25 * H,
// //   chestDepth: 0.15 * H,
  
// //   // Pelvis dimensions
// //   pelvisWidth: 0.28 * H,
// //   pelvisHeight: 0.15 * H,
  
// //   // Arms
// //   upperArmLength: 0.65 * H,
// //   lowerArmLength: 0.60 * H,
// //   armThickness: 0.07 * H,
  
// //   // Legs
// //   upperLegLength: 1.25 * H,
// //   lowerLegLength: 1.25 * H,
// //   legThickness: 0.08 * H,
// //   footLength: 0.25 * H,
  
// //   // Joints
// //   jointRadius: 0.05 * H,
  
// //   // Body part colors
// //   pelvisColor: '#ff8866',
// //   waistColor: '#ffaa77',
// //   chestColor: '#ffcc88',
// //   neckColor: '#ffdd99',
// //   headColor: '#ffeeaa',
  
// //   // Feet position on ground (Y = 0)
// //   groundY: 0,
// //   anklesY: 0.125 * H,
// //   kneesY: 0.625 * H,
// //   hipsY: 1.25 * H,
// //   waistY: 1.5 * H,
// //   shouldersY: 1.875 * H,
// //   neckY: 2.125 * H,
// //   headTopY: 2.5 * H,
// // };

// // // Calculate bind pose root Y (pelvis position when feet are on ground)
// // // Feet at Y=0, ankles at 0.0625, knees at 0.3125, hips/pelvis at 0.625
// // export const BIND_POSE_ROOT_Y = PROPORTIONS.hipsY; // 1.25 * 0.5 = 0.625

// // // ============================================================
// // // JOINT DEFINITIONS - Hierarchical structure
// // // ============================================================
// // export const JOINTS = [
// //   { name: 'pelvis', parent: null, color: '#ff8866', limits: { z: { min: -0.2, max: 0.2 } }, canTranslate: true, canRotate: true, offset: { x: 0, y: 0, z: 0 } },
// //   { name: 'waist', parent: 'pelvis', color: '#ffaa77', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.pelvisToWaist, z: 0 } },
// //   { name: 'chest', parent: 'waist', color: '#ffcc88', limits: { z: { min: -0.4, max: 0.4 }, x: { min: -0.25, max: 0.25 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.waistToChest, z: 0 } },
// //   { name: 'neck', parent: 'chest', color: '#ffdd99', limits: { z: { min: -0.3, max: 0.3 }, x: { min: -0.2, max: 0.2 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.waistToChest * 0.5, z: 0 } },
// //   { name: 'head', parent: 'neck', color: '#ffeeaa', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.35, max: 0.35 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.neckLength, z: 0 } },
  
// //   { name: 'leftShoulder', parent: 'chest', color: '#aaff88', limits: { z: { min: -1.2, max: 0.5 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: -PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
// //   { name: 'leftElbow', parent: 'leftShoulder', color: '#88ffaa', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
// //   { name: 'leftWrist', parent: 'leftElbow', color: '#66ffcc', limits: { z: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
  
// //   { name: 'rightShoulder', parent: 'chest', color: '#aaff88', limits: { z: { min: -0.5, max: 1.2 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
// //   { name: 'rightElbow', parent: 'rightShoulder', color: '#88ffaa', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
// //   { name: 'rightWrist', parent: 'rightElbow', color: '#66ffcc', limits: { z: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
  
// //   { name: 'leftHip', parent: 'pelvis', color: '#8866ff', limits: { z: { min: -1.2, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: -PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
// //   { name: 'leftKnee', parent: 'leftHip', color: '#aa88ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
// //   { name: 'leftAnkle', parent: 'leftKnee', color: '#ccaaFF', limits: { z: { min: -0.5, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
// //   { name: 'leftFoot', parent: 'leftAnkle', color: '#eeddFF', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
  
// //   { name: 'rightHip', parent: 'pelvis', color: '#8866ff', limits: { z: { min: -0.8, max: 1.2 } }, canTranslate: false, canRotate: true, offset: { x: PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
// //   { name: 'rightKnee', parent: 'rightHip', color: '#aa88ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
// //   { name: 'rightAnkle', parent: 'rightKnee', color: '#ccaaFF', limits: { z: { min: -0.5, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
// //   { name: 'rightFoot', parent: 'rightAnkle', color: '#eeddFF', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
// // ];

// // // ============================================================
// // // DEFAULT BIND POSE - Feet on ground (Y=0)
// // // ============================================================
// // export const DEFAULT_BIND_POSE = {
// //   rootPosition: { x: 0, y: BIND_POSE_ROOT_Y, z: 0 },
// //   rotations: {}
// // };

// // JOINTS.forEach(j => {
// //   DEFAULT_BIND_POSE.rotations[j.name] = { x: 0, y: 0, z: 0 };
// // });

// // // ============================================================
// // // TRANSFORM NODE FOR FK COMPUTATION
// // // ============================================================
// // class TransformNode {
// //   constructor(name, parent, offset, rotation) {
// //     this.name = name;
// //     this.parent = parent;
// //     this.offset = { ...offset };
// //     this.rotation = rotation ? { ...rotation } : { x: 0, y: 0, z: 0 };
// //     this.worldPosition = { x: 0, y: 0, z: 0 };
// //     this.worldRotation = { x: 0, y: 0, z: 0 };
// //   }
// // }

// // function rotatePointQuaternion(point, rotation) {
// //   const euler = new THREE.Euler(rotation.x, rotation.y, rotation.z, 'XYZ');
// //   const quat = new THREE.Quaternion().setFromEuler(euler);
// //   const vec = new THREE.Vector3(point.x, point.y, point.z);
// //   vec.applyQuaternion(quat);
// //   return { x: vec.x, y: vec.y, z: vec.z };
// // }

// // // ============================================================
// // // MAIN FK COMPUTATION - Single source of truth
// // // ============================================================
// // export function computeHierarchicalPose(rotations, rootPosition) {
// //   const nodes = new Map();
  
// //   // Create all nodes
// //   JOINTS.forEach(joint => {
// //     const rot = rotations?.[joint.name] || { x: 0, y: 0, z: 0 };
// //     const offset = joint.offset || { x: 0, y: 0, z: 0 };
// //     nodes.set(joint.name, new TransformNode(joint.name, joint.parent, offset, rot));
// //   });
  
// //   // Set root position for pelvis
// //   const pelvisNode = nodes.get('pelvis');
// //   if (pelvisNode) {
// //     pelvisNode.worldPosition = { 
// //       x: rootPosition?.x || 0, 
// //       y: rootPosition?.y ?? BIND_POSE_ROOT_Y, 
// //       z: rootPosition?.z || 0 
// //     };
// //     const euler = new THREE.Euler(pelvisNode.rotation.x, pelvisNode.rotation.y, pelvisNode.rotation.z, 'XYZ');
// //     const quat = new THREE.Quaternion().setFromEuler(euler);
// //     const eulerWorld = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
// //     pelvisNode.worldRotation = { x: eulerWorld.x, y: eulerWorld.y, z: eulerWorld.z };
// //   }
  
// //   // Propagate transforms
// //   const computeNode = (node) => {
// //     if (!node) return;
    
// //     if (node.parent) {
// //       const parentNode = nodes.get(node.parent);
// //       if (parentNode) {
// //         const rotatedOffset = rotatePointQuaternion(node.offset, parentNode.worldRotation);
        
// //         node.worldPosition = {
// //           x: parentNode.worldPosition.x + rotatedOffset.x,
// //           y: parentNode.worldPosition.y + rotatedOffset.y,
// //           z: parentNode.worldPosition.z + rotatedOffset.z
// //         };
        
// //         const localEuler = new THREE.Euler(node.rotation.x, node.rotation.y, node.rotation.z, 'XYZ');
// //         const parentEuler = new THREE.Euler(parentNode.worldRotation.x, parentNode.worldRotation.y, parentNode.worldRotation.z, 'XYZ');
// //         const localQuat = new THREE.Quaternion().setFromEuler(localEuler);
// //         const parentQuat = new THREE.Quaternion().setFromEuler(parentEuler);
// //         const worldQuat = parentQuat.clone().multiply(localQuat);
// //         const eulerWorld = new THREE.Euler().setFromQuaternion(worldQuat, 'XYZ');
        
// //         node.worldRotation = { x: eulerWorld.x, y: eulerWorld.y, z: eulerWorld.z };
// //       }
// //     }
// //   };
  
// //   JOINTS.forEach(joint => {
// //     computeNode(nodes.get(joint.name));
// //   });
  
// //   // Build result
// //   const result = {};
// //   nodes.forEach((node, name) => {
// //     result[name] = {
// //       position: node.worldPosition,
// //       rotation: node.worldRotation,
// //       localRotation: node.rotation
// //     };
// //   });
  
// //   return result;
// // }

// // // ============================================================
// // // HELPER: Sample keyframes at a given time
// // // ============================================================
// // export function sampleKeyframes(keyframes, time, duration, loop) {
// //   if (!keyframes || keyframes.length === 0) return 0;
// //   if (keyframes.length === 1) return keyframes[0][1];
  
// //   let animTime = time;
// //   if (loop && duration > 0) animTime = time % duration;
// //   else if (animTime > duration) animTime = duration;
  
// //   let prevFrame = keyframes[0];
// //   let nextFrame = keyframes[keyframes.length - 1];
  
// //   for (let i = 0; i < keyframes.length - 1; i++) {
// //     if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// //       prevFrame = keyframes[i];
// //       nextFrame = keyframes[i + 1];
// //       break;
// //     }
// //   }
  
// //   if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
// //   const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// //   return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// // }

// // // ============================================================
// // // LOAD ANIMATION INTO ROTATIONS
// // // ============================================================
// // export function loadAnimationToState(animData, time, setRotations, setRootPosition) {
// //   if (!animData) return;
  
// //   const duration = animData.duration || 2.0;
// //   const loop = animData.loop !== false;
  
// //   // Load joint rotations
// //   const newRotations = {};
// //   JOINTS.forEach(joint => {
// //     const jointData = animData.joints?.[joint.name];
// //     if (jointData) {
// //       newRotations[joint.name] = {
// //         x: sampleKeyframes(jointData.x, time, duration, loop),
// //         y: sampleKeyframes(jointData.y, time, duration, loop),
// //         z: sampleKeyframes(jointData.z, time, duration, loop),
// //       };
// //     } else {
// //       newRotations[joint.name] = { x: 0, y: 0, z: 0 };
// //     }
// //   });
  
// //   setRotations(newRotations);
  
// //   // Load root position (could be animated or static)
// //   let rootX = 0, rootY = BIND_POSE_ROOT_Y, rootZ = 0;
  
// //   if (animData.rootPosition) {
// //     if (animData.rootPosition.x && Array.isArray(animData.rootPosition.x) && animData.rootPosition.x.length > 0) {
// //       rootX = sampleKeyframes(animData.rootPosition.x, time, duration, loop);
// //       rootY = sampleKeyframes(animData.rootPosition.y, time, duration, loop);
// //       rootZ = sampleKeyframes(animData.rootPosition.z, time, duration, loop);
// //     } else {
// //       rootX = animData.rootPosition.x || 0;
// //       rootY = animData.rootPosition.y ?? BIND_POSE_ROOT_Y;
// //       rootZ = animData.rootPosition.z || 0;
// //     }
// //   }
  
// //   setRootPosition({ x: rootX, y: rootY, z: rootZ });
// // }








// // // // ============================================================
// // // // SHARED SKELETON SYSTEM - Single source of truth
// // // // Used by both MotionEditor and StickFigure components
// // // // ============================================================

// // // import * as THREE from 'three';

// // // // ============================================================
// // // // PROPORTIONS - Single source of truth - Enhanced for realistic human proportions
// // // // ============================================================
// // // export const H = 0.5;
// // // export const TOTAL_HEIGHT = 5.0;

// // // export const PROPORTIONS = {
// // //   // Head
// // //   headRadius: 0.5 * H,
// // //   headHeight: 1.0 * H,
  
// // //   // Neck
// // //   neckLength: 0.25 * H,
// // //   neckRadius: 0.08 * H,
  
// // //   // Torso segments
// // //   pelvisToWaist: 0.25 * H,
// // //   waistToChest: 0.75 * H,
// // //   totalTorsoLength: 1.25 * H,
  
// // //   // Chest dimensions
// // //   chestWidth: 0.25 * H,
// // //   chestDepth: 0.15 * H,
  
// // //   // Pelvis dimensions
// // //   pelvisWidth: 0.28 * H,
// // //   pelvisHeight: 0.15 * H,
  
// // //   // Arms
// // //   upperArmLength: 0.65 * H,
// // //   lowerArmLength: 0.60 * H,
// // //   armThickness: 0.07 * H,
  
// // //   // Legs
// // //   upperLegLength: 1.25 * H,
// // //   lowerLegLength: 1.25 * H,
// // //   legThickness: 0.08 * H,
// // //   footLength: 0.25 * H,
  
// // //   // Joints
// // //   jointRadius: 0.05 * H,
  
// // //   // Bind pose root Y (feet on ground)
// // //   bindPoseRootY: 1.25 * H + 1.25 * H, // hipsY + legs length
// // // };

// // // // ============================================================
// // // // JOINT DEFINITIONS - Enhanced hierarchical structure
// // // // ============================================================
// // // export const JOINTS = [
// // //   { name: 'pelvis', parent: null, color: '#ff8866', limits: { z: { min: -0.2, max: 0.2 } }, canTranslate: true, canRotate: true, offset: { x: 0, y: 0, z: 0 } },
// // //   { name: 'waist', parent: 'pelvis', color: '#ffaa77', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.pelvisToWaist, z: 0 } },
// // //   { name: 'chest', parent: 'waist', color: '#ffcc88', limits: { z: { min: -0.4, max: 0.4 }, x: { min: -0.25, max: 0.25 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.waistToChest, z: 0 } },
// // //   { name: 'neck', parent: 'chest', color: '#ffdd99', limits: { z: { min: -0.3, max: 0.3 }, x: { min: -0.2, max: 0.2 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.waistToChest * 0.5, z: 0 } },
// // //   { name: 'head', parent: 'neck', color: '#ffeeaa', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.35, max: 0.35 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: PROPORTIONS.neckLength, z: 0 } },
  
// // //   { name: 'leftShoulder', parent: 'chest', color: '#aaff88', limits: { z: { min: -1.2, max: 0.5 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: -PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
// // //   { name: 'leftElbow', parent: 'leftShoulder', color: '#88ffaa', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
// // //   { name: 'leftWrist', parent: 'leftElbow', color: '#66ffcc', limits: { z: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
  
// // //   { name: 'rightShoulder', parent: 'chest', color: '#aaff88', limits: { z: { min: -0.5, max: 1.2 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
// // //   { name: 'rightElbow', parent: 'rightShoulder', color: '#88ffaa', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
// // //   { name: 'rightWrist', parent: 'rightElbow', color: '#66ffcc', limits: { z: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
  
// // //   { name: 'leftHip', parent: 'pelvis', color: '#8866ff', limits: { z: { min: -1.2, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: -PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
// // //   { name: 'leftKnee', parent: 'leftHip', color: '#aa88ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
// // //   { name: 'leftAnkle', parent: 'leftKnee', color: '#ccaaFF', limits: { z: { min: -0.5, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
// // //   { name: 'leftFoot', parent: 'leftAnkle', color: '#eeddFF', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
  
// // //   { name: 'rightHip', parent: 'pelvis', color: '#8866ff', limits: { z: { min: -0.8, max: 1.2 } }, canTranslate: false, canRotate: true, offset: { x: PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
// // //   { name: 'rightKnee', parent: 'rightHip', color: '#aa88ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
// // //   { name: 'rightAnkle', parent: 'rightKnee', color: '#ccaaFF', limits: { z: { min: -0.5, max: 0.5 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
// // //   { name: 'rightFoot', parent: 'rightAnkle', color: '#eeddFF', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true, offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
// // // ];

// // // // ============================================================
// // // // DEFAULT BIND POSE - Rest pose reference
// // // // ============================================================
// // // export const BIND_POSE_ROOT_Y = PROPORTIONS.upperLegLength + PROPORTIONS.lowerLegLength;
// // // export const DEFAULT_BIND_POSE = {
// // //   rootPosition: { x: 0, y: PROPORTIONS.bindPoseRootY, z: 0 },
// // //   rotations: {}
// // // };

// // // JOINTS.forEach(j => {
// // //   DEFAULT_BIND_POSE.rotations[j.name] = { x: 0, y: 0, z: 0 };
// // // });

// // // // ============================================================
// // // // TRANSFORM NODE FOR FK COMPUTATION
// // // // ============================================================
// // // class TransformNode {
// // //   constructor(name, parent, offset, rotation) {
// // //     this.name = name;
// // //     this.parent = parent;
// // //     this.offset = { ...offset };
// // //     this.rotation = rotation ? { ...rotation } : { x: 0, y: 0, z: 0 };
// // //     this.worldPosition = { x: 0, y: 0, z: 0 };
// // //     this.worldRotation = { x: 0, y: 0, z: 0 };
// // //   }
// // // }

// // // function rotatePointQuaternion(point, rotation) {
// // //   const euler = new THREE.Euler(rotation.x, rotation.y, rotation.z, 'XYZ');
// // //   const quat = new THREE.Quaternion().setFromEuler(euler);
// // //   const vec = new THREE.Vector3(point.x, point.y, point.z);
// // //   vec.applyQuaternion(quat);
// // //   return { x: vec.x, y: vec.y, z: vec.z };
// // // }

// // // // ============================================================
// // // // MAIN FK COMPUTATION - Single source of truth
// // // // ============================================================
// // // export function computeHierarchicalPose(rotations, rootPosition) {
// // //   const nodes = new Map();
  
// // //   // Create all nodes
// // //   JOINTS.forEach(joint => {
// // //     const rot = rotations?.[joint.name] || { x: 0, y: 0, z: 0 };
// // //     const offset = joint.offset || { x: 0, y: 0, z: 0 };
// // //     nodes.set(joint.name, new TransformNode(joint.name, joint.parent, offset, rot));
// // //   });
  
// // //   // Set root position for pelvis
// // //   const pelvisNode = nodes.get('pelvis');
// // //   if (pelvisNode) {
// // //     pelvisNode.worldPosition = { x: rootPosition?.x || 0, y: rootPosition?.y || PROPORTIONS.bindPoseRootY, z: rootPosition?.z || 0 };
// // //     const euler = new THREE.Euler(pelvisNode.rotation.x, pelvisNode.rotation.y, pelvisNode.rotation.z, 'XYZ');
// // //     const quat = new THREE.Quaternion().setFromEuler(euler);
// // //     const eulerWorld = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
// // //     pelvisNode.worldRotation = { x: eulerWorld.x, y: eulerWorld.y, z: eulerWorld.z };
// // //   }
  
// // //   // Propagate transforms
// // //   const computeNode = (node) => {
// // //     if (!node) return;
    
// // //     if (node.parent) {
// // //       const parentNode = nodes.get(node.parent);
// // //       if (parentNode) {
// // //         const rotatedOffset = rotatePointQuaternion(node.offset, parentNode.worldRotation);
        
// // //         node.worldPosition = {
// // //           x: parentNode.worldPosition.x + rotatedOffset.x,
// // //           y: parentNode.worldPosition.y + rotatedOffset.y,
// // //           z: parentNode.worldPosition.z + rotatedOffset.z
// // //         };
        
// // //         const localEuler = new THREE.Euler(node.rotation.x, node.rotation.y, node.rotation.z, 'XYZ');
// // //         const parentEuler = new THREE.Euler(parentNode.worldRotation.x, parentNode.worldRotation.y, parentNode.worldRotation.z, 'XYZ');
// // //         const localQuat = new THREE.Quaternion().setFromEuler(localEuler);
// // //         const parentQuat = new THREE.Quaternion().setFromEuler(parentEuler);
// // //         const worldQuat = parentQuat.clone().multiply(localQuat);
// // //         const eulerWorld = new THREE.Euler().setFromQuaternion(worldQuat, 'XYZ');
        
// // //         node.worldRotation = { x: eulerWorld.x, y: eulerWorld.y, z: eulerWorld.z };
// // //       }
// // //     }
// // //   };
  
// // //   JOINTS.forEach(joint => {
// // //     computeNode(nodes.get(joint.name));
// // //   });
  
// // //   // Build result
// // //   const result = {};
// // //   nodes.forEach((node, name) => {
// // //     result[name] = {
// // //       position: node.worldPosition,
// // //       rotation: node.worldRotation,
// // //       localRotation: node.rotation
// // //     };
// // //   });
  
// // //   return result;
// // // }

// // // // ============================================================
// // // // HELPER: Sample keyframes at a given time
// // // // ============================================================
// // // export function sampleKeyframes(keyframes, time, duration, loop) {
// // //   if (!keyframes || keyframes.length === 0) return 0;
// // //   if (keyframes.length === 1) return keyframes[0][1];
  
// // //   let animTime = time;
// // //   if (loop && duration > 0) animTime = time % duration;
// // //   else if (animTime > duration) animTime = duration;
  
// // //   let prevFrame = keyframes[0];
// // //   let nextFrame = keyframes[keyframes.length - 1];
  
// // //   for (let i = 0; i < keyframes.length - 1; i++) {
// // //     if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// // //       prevFrame = keyframes[i];
// // //       nextFrame = keyframes[i + 1];
// // //       break;
// // //     }
// // //   }
  
// // //   if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
// // //   const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// // //   return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// // // }

// // // // ============================================================
// // // // LOAD ANIMATION INTO ROTATIONS
// // // // ============================================================
// // // export function loadAnimationToState(animData, time, setRotations, setRootPosition) {
// // //   if (!animData) return;
  
// // //   const duration = animData.duration || 2.0;
// // //   const loop = animData.loop !== false;
  
// // //   // Load joint rotations
// // //   const newRotations = {};
// // //   JOINTS.forEach(joint => {
// // //     const jointData = animData.joints?.[joint.name];
// // //     if (jointData) {
// // //       newRotations[joint.name] = {
// // //         x: sampleKeyframes(jointData.x, time, duration, loop),
// // //         y: sampleKeyframes(jointData.y, time, duration, loop),
// // //         z: sampleKeyframes(jointData.z, time, duration, loop),
// // //       };
// // //     } else {
// // //       newRotations[joint.name] = { x: 0, y: 0, z: 0 };
// // //     }
// // //   });
  
// // //   setRotations(newRotations);
  
// // //   // Load root position (could be animated or static)
// // //   let rootX = 0, rootY = PROPORTIONS.bindPoseRootY, rootZ = 0;
  
// // //   if (animData.rootPosition) {
// // //     if (animData.rootPosition.x && Array.isArray(animData.rootPosition.x) && animData.rootPosition.x.length > 0) {
// // //       rootX = sampleKeyframes(animData.rootPosition.x, time, duration, loop);
// // //       rootY = sampleKeyframes(animData.rootPosition.y, time, duration, loop);
// // //       rootZ = sampleKeyframes(animData.rootPosition.z, time, duration, loop);
// // //     } else {
// // //       rootX = animData.rootPosition.x || 0;
// // //       rootY = animData.rootPosition.y !== undefined ? animData.rootPosition.y : PROPORTIONS.bindPoseRootY;
// // //       rootZ = animData.rootPosition.z || 0;
// // //     }
// // //   }
  
// // //   setRootPosition({ x: rootX, y: rootY, z: rootZ });
// // // }