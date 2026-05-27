// ============================================================
// SHARED SKELETON POSE SOLVER
// Used by both MotionEditor and StickFigure
// Computes all limb positions from joint rotations
// ============================================================

import { PROPORTIONS } from './stickFigureProportions';

export function computeSkeletonPose(rotations, rootPosition = { x: 0, y: 0, z: 0 }) {
  const r = rotations || {};
  
  // Torso position (root)
  const torsoPos = { x: rootPosition.x, y: rootPosition.y + PROPORTIONS.hipsY, z: rootPosition.z };
  
  // Head position
  const headPos = { x: torsoPos.x, y: torsoPos.y + PROPORTIONS.torsoLength, z: torsoPos.z };
  
  // Left Arm chain with accumulated rotations
  const leftShoulderPos = { x: torsoPos.x - PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
  const leftShoulderAngle = r.leftShoulder?.z || 0;
  
  const leftElbowPos = {
    x: leftShoulderPos.x - Math.sin(leftShoulderAngle) * PROPORTIONS.upperArmLength,
    y: leftShoulderPos.y - Math.cos(leftShoulderAngle) * PROPORTIONS.upperArmLength,
    z: leftShoulderPos.z,
  };
  const leftElbowAngle = leftShoulderAngle + (r.leftElbow?.z || 0);
  
  const leftWristPos = {
    x: leftElbowPos.x - Math.sin(leftElbowAngle) * PROPORTIONS.lowerArmLength,
    y: leftElbowPos.y - Math.cos(leftElbowAngle) * PROPORTIONS.lowerArmLength,
    z: leftElbowPos.z,
  };
  
  // Right Arm chain with accumulated rotations
  const rightShoulderPos = { x: torsoPos.x + PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
  const rightShoulderAngle = r.rightShoulder?.z || 0;
  
  const rightElbowPos = {
    x: rightShoulderPos.x + Math.sin(rightShoulderAngle) * PROPORTIONS.upperArmLength,
    y: rightShoulderPos.y - Math.cos(rightShoulderAngle) * PROPORTIONS.upperArmLength,
    z: rightShoulderPos.z,
  };
  const rightElbowAngle = rightShoulderAngle + (r.rightElbow?.z || 0);
  
  const rightWristPos = {
    x: rightElbowPos.x + Math.sin(rightElbowAngle) * PROPORTIONS.lowerArmLength,
    y: rightElbowPos.y - Math.cos(rightElbowAngle) * PROPORTIONS.lowerArmLength,
    z: rightElbowPos.z,
  };
  
  // Left Leg chain with accumulated rotations
  const leftHipPos = { x: torsoPos.x - PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
  const leftHipAngle = r.leftHip?.z || 0;
  
  const leftKneePos = {
    x: leftHipPos.x - Math.sin(leftHipAngle) * PROPORTIONS.upperLegLength,
    y: leftHipPos.y - Math.cos(leftHipAngle) * PROPORTIONS.upperLegLength,
    z: leftHipPos.z,
  };
  const leftKneeAngle = leftHipAngle + (r.leftKnee?.z || 0);
  
  const leftAnklePos = {
    x: leftKneePos.x - Math.sin(leftKneeAngle) * PROPORTIONS.lowerLegLength,
    y: leftKneePos.y - Math.cos(leftKneeAngle) * PROPORTIONS.lowerLegLength,
    z: leftKneePos.z,
  };
  const leftAnkleAngle = leftKneeAngle;
  
  const leftToePos = {
    x: leftAnklePos.x - Math.sin(leftAnkleAngle) * PROPORTIONS.footLength,
    y: leftAnklePos.y - Math.cos(leftAnkleAngle) * PROPORTIONS.footLength,
    z: leftAnklePos.z + 0.05,
  };
  
  // Right Leg chain with accumulated rotations
  const rightHipPos = { x: torsoPos.x + PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
  const rightHipAngle = r.rightHip?.z || 0;
  
  const rightKneePos = {
    x: rightHipPos.x + Math.sin(rightHipAngle) * PROPORTIONS.upperLegLength,
    y: rightHipPos.y - Math.cos(rightHipAngle) * PROPORTIONS.upperLegLength,
    z: rightHipPos.z,
  };
  const rightKneeAngle = rightHipAngle + (r.rightKnee?.z || 0);
  
  const rightAnklePos = {
    x: rightKneePos.x + Math.sin(rightKneeAngle) * PROPORTIONS.lowerLegLength,
    y: rightKneePos.y - Math.cos(rightKneeAngle) * PROPORTIONS.lowerLegLength,
    z: rightKneePos.z,
  };
  const rightAnkleAngle = rightKneeAngle;
  
  const rightToePos = {
    x: rightAnklePos.x + Math.sin(rightAnkleAngle) * PROPORTIONS.footLength,
    y: rightAnklePos.y - Math.cos(rightAnkleAngle) * PROPORTIONS.footLength,
    z: rightAnklePos.z + 0.05,
  };
  
  return {
    torsoPos, headPos,
    leftShoulderPos, leftElbowPos, leftWristPos,
    rightShoulderPos, rightElbowPos, rightWristPos,
    leftHipPos, leftKneePos, leftAnklePos, leftToePos,
    rightHipPos, rightKneePos, rightAnklePos, rightToePos,
    leftShoulderAngle, leftElbowAngle, rightShoulderAngle, rightElbowAngle,
    leftHipAngle, leftKneeAngle, rightHipAngle, rightKneeAngle,
    leftAnkleAngle, rightAnkleAngle,
  };
}

// import { PROPORTIONS } from './stickFigureProportions';

// export function computeSkeletonPose(rotations, rootPosition = { x: 0, y: 0, z: 0 }, rootRotation = { x: 0, y: 0, z: 0 }) {
//   const r = rotations || {};
  
//   // Helper to apply torso rotation to a point
//   const applyTorsoRotation = (point, torsoRot) => {
//     if (torsoRot.z === 0 && torsoRot.x === 0) return point;
//     // Simplified 2D rotation for now (Z-axis only)
//     const cosZ = Math.cos(torsoRot.z);
//     const sinZ = Math.sin(torsoRot.z);
//     return {
//       x: point.x * cosZ - point.y * sinZ,
//       y: point.x * sinZ + point.y * cosZ,
//       z: point.z
//     };
//   };
  
//   const torsoRot = rootRotation;
  
//   // Torso position (root)
//   const torsoPos = { x: rootPosition.x, y: rootPosition.y + PROPORTIONS.hipsY, z: rootPosition.z };
  
//   // Head position
//   const headPos = { 
//     x: torsoPos.x, 
//     y: torsoPos.y + PROPORTIONS.torsoLength, 
//     z: torsoPos.z 
//   };
  
//   // Left Arm chain with ACCUMULATED rotations
//   const leftShoulderOffset = { x: -PROPORTIONS.shoulderWidth, y: PROPORTIONS.torsoLength * 0.7, z: 0 };
//   const rotatedLeftShoulderOffset = applyTorsoRotation(leftShoulderOffset, torsoRot);
//   const leftShoulderPos = { 
//     x: torsoPos.x + rotatedLeftShoulderOffset.x, 
//     y: torsoPos.y + rotatedLeftShoulderOffset.y, 
//     z: torsoPos.z + rotatedLeftShoulderOffset.z 
//   };
//   const leftShoulderAngle = (r.leftShoulder?.z || 0) + torsoRot.z;
  
//   const leftElbowPos = {
//     x: leftShoulderPos.x - Math.sin(leftShoulderAngle) * PROPORTIONS.upperArmLength,
//     y: leftShoulderPos.y - Math.cos(leftShoulderAngle) * PROPORTIONS.upperArmLength,
//     z: leftShoulderPos.z,
//   };
//   // ACCUMULATED angle for lower arm
//   const leftElbowAngle = leftShoulderAngle + (r.leftElbow?.z || 0);
  
//   const leftWristPos = {
//     x: leftElbowPos.x - Math.sin(leftElbowAngle) * PROPORTIONS.lowerArmLength,
//     y: leftElbowPos.y - Math.cos(leftElbowAngle) * PROPORTIONS.lowerArmLength,
//     z: leftElbowPos.z,
//   };
  
//   // Right Arm chain with ACCUMULATED rotations
//   const rightShoulderOffset = { x: PROPORTIONS.shoulderWidth, y: PROPORTIONS.torsoLength * 0.7, z: 0 };
//   const rotatedRightShoulderOffset = applyTorsoRotation(rightShoulderOffset, torsoRot);
//   const rightShoulderPos = { 
//     x: torsoPos.x + rotatedRightShoulderOffset.x, 
//     y: torsoPos.y + rotatedRightShoulderOffset.y, 
//     z: torsoPos.z + rotatedRightShoulderOffset.z 
//   };
//   const rightShoulderAngle = (r.rightShoulder?.z || 0) + torsoRot.z;
  
//   const rightElbowPos = {
//     x: rightShoulderPos.x + Math.sin(rightShoulderAngle) * PROPORTIONS.upperArmLength,
//     y: rightShoulderPos.y - Math.cos(rightShoulderAngle) * PROPORTIONS.upperArmLength,
//     z: rightShoulderPos.z,
//   };
//   // ACCUMULATED angle for lower arm
//   const rightElbowAngle = rightShoulderAngle + (r.rightElbow?.z || 0);
  
//   const rightWristPos = {
//     x: rightElbowPos.x + Math.sin(rightElbowAngle) * PROPORTIONS.lowerArmLength,
//     y: rightElbowPos.y - Math.cos(rightElbowAngle) * PROPORTIONS.lowerArmLength,
//     z: rightElbowPos.z,
//   };
  
//   // Left Leg chain with ACCUMULATED rotations
//   const leftHipOffset = { x: -PROPORTIONS.hipWidth, y: 0, z: 0 };
//   const rotatedLeftHipOffset = applyTorsoRotation(leftHipOffset, torsoRot);
//   const leftHipPos = { 
//     x: torsoPos.x + rotatedLeftHipOffset.x, 
//     y: torsoPos.y + rotatedLeftHipOffset.y, 
//     z: torsoPos.z + rotatedLeftHipOffset.z 
//   };
//   const leftHipAngle = (r.leftHip?.z || 0) + torsoRot.z;
  
//   const leftKneePos = {
//     x: leftHipPos.x - Math.sin(leftHipAngle) * PROPORTIONS.upperLegLength,
//     y: leftHipPos.y - Math.cos(leftHipAngle) * PROPORTIONS.upperLegLength,
//     z: leftHipPos.z,
//   };
//   // ACCUMULATED angle for lower leg
//   const leftKneeAngle = leftHipAngle + (r.leftKnee?.z || 0);
  
//   const leftAnklePos = {
//     x: leftKneePos.x - Math.sin(leftKneeAngle) * PROPORTIONS.lowerLegLength,
//     y: leftKneePos.y - Math.cos(leftKneeAngle) * PROPORTIONS.lowerLegLength,
//     z: leftKneePos.z,
//   };
//   // ACCUMULATED angle for foot
//   const leftAnkleAngle = leftKneeAngle;
  
//   const leftToePos = {
//     x: leftAnklePos.x - Math.sin(leftAnkleAngle) * PROPORTIONS.footLength,
//     y: leftAnklePos.y - Math.cos(leftAnkleAngle) * PROPORTIONS.footLength,
//     z: leftAnklePos.z + 0.05,
//   };
  
//   // Right Leg chain with ACCUMULATED rotations
//   const rightHipOffset = { x: PROPORTIONS.hipWidth, y: 0, z: 0 };
//   const rotatedRightHipOffset = applyTorsoRotation(rightHipOffset, torsoRot);
//   const rightHipPos = { 
//     x: torsoPos.x + rotatedRightHipOffset.x, 
//     y: torsoPos.y + rotatedRightHipOffset.y, 
//     z: torsoPos.z + rotatedRightHipOffset.z 
//   };
//   const rightHipAngle = (r.rightHip?.z || 0) + torsoRot.z;
  
//   const rightKneePos = {
//     x: rightHipPos.x + Math.sin(rightHipAngle) * PROPORTIONS.upperLegLength,
//     y: rightHipPos.y - Math.cos(rightHipAngle) * PROPORTIONS.upperLegLength,
//     z: rightHipPos.z,
//   };
//   // ACCUMULATED angle for lower leg
//   const rightKneeAngle = rightHipAngle + (r.rightKnee?.z || 0);
  
//   const rightAnklePos = {
//     x: rightKneePos.x + Math.sin(rightKneeAngle) * PROPORTIONS.lowerLegLength,
//     y: rightKneePos.y - Math.cos(rightKneeAngle) * PROPORTIONS.lowerLegLength,
//     z: rightKneePos.z,
//   };
//   // ACCUMULATED angle for foot
//   const rightAnkleAngle = rightKneeAngle;
  
//   const rightToePos = {
//     x: rightAnklePos.x + Math.sin(rightAnkleAngle) * PROPORTIONS.footLength,
//     y: rightAnklePos.y - Math.cos(rightAnkleAngle) * PROPORTIONS.footLength,
//     z: rightAnklePos.z + 0.05,
//   };
  
//   // Return also accumulated angles for mesh rotations
//   return {
//     torsoPos, headPos,
//     leftShoulderPos, leftElbowPos, leftWristPos,
//     rightShoulderPos, rightElbowPos, rightWristPos,
//     leftHipPos, leftKneePos, leftAnklePos, leftToePos,
//     rightHipPos, rightKneePos, rightAnklePos, rightToePos,
//     // Accumulated angles for mesh rotations
//     leftShoulderAngle, leftElbowAngle, rightShoulderAngle, rightElbowAngle,
//     leftHipAngle, leftKneeAngle, rightHipAngle, rightKneeAngle,
//   };
// }