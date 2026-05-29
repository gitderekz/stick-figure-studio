// ============================================================
// STICK FIGURE STUDIO - COMPLETE MotionEditor.jsx
// Fixed: Undo/Redo, Record Button, Working Ghost Opacity, Zoom
// ADDED: Torso Transform Mode (Move Body / Bend Waist)
// ============================================================

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, TransformControls, PerspectiveCamera, Sphere, Cylinder } from '@react-three/drei';
import * as THREE from 'three';
import { Timeline } from '../AnimationTimeline/Timeline';
import { CHARACTER_TYPES } from '../../constants/characterTypes';
import { 
  Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
  Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
  Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
  MoveHorizontal, MoveVertical, AlertTriangle, Radio
} from 'lucide-react';

// ============================================================
// PROPORTIONS
// ============================================================
const H = 0.5;
const PROPORTIONS = {
  feetY: 0, anklesY: 0.125 * H, kneesY: 0.625 * H, hipsY: 1.25 * H,
  waistY: 1.5 * H, shouldersY: 1.25 * H + 1.25 * H * 0.7,
  neckY: 2.125 * H, headTopY: 2.5 * H,
  footLength: 0.125 * H, lowerLegLength: 0.625 * H, upperLegLength: 0.625 * H,
  lowerArmLength: 0.625 * H, upperArmLength: 0.625 * H, torsoLength: 1.25 * H,
  neckLength: 0.25 * H, shoulderWidth: 0.1 * H, hipWidth: 0.2 * H,
  armThickness: 0.05 * H, legThickness: 0.06 * H, torsoThickness: 0.06 * H,
  headRadius: 0.25 * H, jointRadius: 0.05 * H,
};

// ============================================================
// JOINT DEFINITIONS
// ============================================================
const JOINTS = [
  { name: 'torso', parent: null, color: 'rgb(255, 68, 208)', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: true, canRotate: true },
  { name: 'head', parent: 'torso', color: '#e10e0e', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false, canRotate: true },
  { name: 'leftShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -1.8, max: 0.8 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false, canRotate: true },
  { name: 'leftElbow', parent: 'leftShoulder', color: '#63ff44', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false, canRotate: true },
  { name: 'rightShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -0.8, max: 1.8 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false, canRotate: true },
  { name: 'rightElbow', parent: 'rightShoulder', color: '#63ff44', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false, canRotate: true },
  { name: 'leftHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.2, max: 1.0 } }, canTranslate: false, canRotate: true },
  { name: 'leftKnee', parent: 'leftHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true },
  { name: 'rightHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.0, max: 1.2 } }, canTranslate: false, canRotate: true },
  { name: 'rightKnee', parent: 'rightHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false, canRotate: true },
];

// ============================================================
// COMMAND CLASS FOR UNDO/REDO
// ============================================================
class TransformCommand {
  constructor(jointName, oldRotation, newRotation, oldRootPosition, newRootPosition, onUpdate, onRootUpdate) {
    this.jointName = jointName;
    this.oldRotation = { ...oldRotation };
    this.newRotation = { ...newRotation };
    this.oldRootPosition = { ...oldRootPosition };
    this.newRootPosition = { ...newRootPosition };
    this.onUpdate = onUpdate;
    this.onRootUpdate = onRootUpdate;
  }
  
  execute() {
    if (this.jointName) {
      this.onUpdate(this.jointName, this.newRotation);
    }
    if (this.onRootUpdate) {
      this.onRootUpdate(this.newRootPosition);
    }
  }
  
  undo() {
    if (this.jointName) {
      this.onUpdate(this.jointName, this.oldRotation);
    }
    if (this.onRootUpdate) {
      this.onRootUpdate(this.oldRootPosition);
    }
  }
}

class CommandHistory {
  constructor(maxSize = 50) {
    this.undoStack = [];
    this.redoStack = [];
    this.maxSize = maxSize;
  }
  
  execute(command) {
    command.execute();
    this.undoStack.push(command);
    this.redoStack = [];
    if (this.undoStack.length > this.maxSize) this.undoStack.shift();
  }
  
  undo() {
    const command = this.undoStack.pop();
    if (command) {
      command.undo();
      this.redoStack.push(command);
      return true;
    }
    return false;
  }
  
  redo() {
    const command = this.redoStack.pop();
    if (command) {
      command.execute();
      this.undoStack.push(command);
      return true;
    }
    return false;
  }
  
  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }
  
  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }
}

// ============================================================
// SKELETON COMPUTATION
// ============================================================
function computeSkeletonPose(rotations, rootPosition = { x: 0, y: 0, z: 0 }) {
  const r = rotations || {};
  const torsoPos = { x: rootPosition.x, y: rootPosition.y + PROPORTIONS.hipsY, z: rootPosition.z };
  const headPos = { x: torsoPos.x, y: torsoPos.y + PROPORTIONS.torsoLength, z: torsoPos.z };
  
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
  };
}

// ============================================================
// HELPER: Render cylinder between two points
// ============================================================
function renderBoneBetweenPoints(start, end, radius, boneColor, key) {
  if (!start || !end) return null;
  const startVec = new THREE.Vector3(start.x, start.y, start.z);
  const endVec = new THREE.Vector3(end.x, end.y, end.z);
  const direction = new THREE.Vector3().subVectors(endVec, startVec);
  const length = direction.length();
  if (length < 0.01) return null;
  const center = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.clone().normalize()
  );
  return (
    <group key={key} position={center} quaternion={quaternion}>
      <Cylinder args={[radius, radius, length, 8]}>
        <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} />
      </Cylinder>
    </group>
  );
}

// ============================================================
// CHARACTER PREVIEW
// ============================================================
function CharacterPreview({ rotations, rootPosition, color = '#ffaa44', opacity = 1 }) {
  const pose = computeSkeletonPose(rotations, rootPosition || { x: 0, y: 0, z: 0 });
  
  const renderBoneWithOpacity = (start, end, radius, boneColor, key) => {
    const element = renderBoneBetweenPoints(start, end, radius, boneColor, key);
    if (element && opacity < 1) {
      return React.cloneElement(element, {
        children: React.cloneElement(element.props.children, {
          material: new THREE.MeshStandardMaterial({ color: boneColor, roughness: 0.4, metalness: 0.1, transparent: true, opacity })
        })
      });
    }
    return element;
  };
  
  return (
    <group>
      {/* Torso */}
      {renderBoneWithOpacity(pose.torsoPos, { x: pose.torsoPos.x, y: pose.torsoPos.y + PROPORTIONS.torsoLength, z: pose.torsoPos.z }, PROPORTIONS.torsoThickness, color, 'torso')}
      
      {/* Head */}
      <group position={[pose.headPos.x, pose.headPos.y + PROPORTIONS.headRadius, pose.headPos.z]}>
        <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
          <meshStandardMaterial color={color} roughness={0.2} transparent={opacity < 1} opacity={opacity} />
        </Sphere>
        <Sphere args={[0.04, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
          <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
        </Sphere>
        <Sphere args={[0.04, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
          <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
        </Sphere>
        <Sphere args={[0.025, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
          <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
        </Sphere>
        <Sphere args={[0.025, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
          <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
        </Sphere>
      </group>
      
      {/* Left Arm */}
      {renderBoneWithOpacity(pose.leftShoulderPos, pose.leftElbowPos, PROPORTIONS.armThickness, color, 'leftUpperArm')}
      {renderBoneWithOpacity(pose.leftElbowPos, pose.leftWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'leftLowerArm')}
      
      {/* Right Arm */}
      {renderBoneWithOpacity(pose.rightShoulderPos, pose.rightElbowPos, PROPORTIONS.armThickness, color, 'rightUpperArm')}
      {renderBoneWithOpacity(pose.rightElbowPos, pose.rightWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'rightLowerArm')}
      
      {/* Left Leg */}
      {renderBoneWithOpacity(pose.leftHipPos, pose.leftKneePos, PROPORTIONS.legThickness, color, 'leftUpperLeg')}
      {renderBoneWithOpacity(pose.leftKneePos, pose.leftAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'leftLowerLeg')}
      {renderBoneWithOpacity(pose.leftAnklePos, pose.leftToePos, 0.04, '#ff8844', 'leftFoot')}
      
      {/* Right Leg */}
      {renderBoneWithOpacity(pose.rightHipPos, pose.rightKneePos, PROPORTIONS.legThickness, color, 'rightUpperLeg')}
      {renderBoneWithOpacity(pose.rightKneePos, pose.rightAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'rightLowerLeg')}
      {renderBoneWithOpacity(pose.rightAnklePos, pose.rightToePos, 0.04, '#ff8844', 'rightFoot')}
      
      {/* Joint spheres */}
      <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftShoulderPos.x, pose.leftShoulderPos.y, pose.leftShoulderPos.z]}>
        <meshStandardMaterial color="#ff8888" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
      </Sphere>
      <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightShoulderPos.x, pose.rightShoulderPos.y, pose.rightShoulderPos.z]}>
        <meshStandardMaterial color="#ff8888" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
      </Sphere>
      <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftElbowPos.x, pose.leftElbowPos.y, pose.leftElbowPos.z]}>
        <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
      </Sphere>
      <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightElbowPos.x, pose.rightElbowPos.y, pose.rightElbowPos.z]}>
        <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
      </Sphere>
      <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftHipPos.x, pose.leftHipPos.y, pose.leftHipPos.z]}>
        <meshStandardMaterial color="#ff8888" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
      </Sphere>
      <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightHipPos.x, pose.rightHipPos.y, pose.rightHipPos.z]}>
        <meshStandardMaterial color="#ff8888" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
      </Sphere>
      <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftKneePos.x, pose.leftKneePos.y, pose.leftKneePos.z]}>
        <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
      </Sphere>
      <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightKneePos.x, pose.rightKneePos.y, pose.rightKneePos.z]}>
        <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
      </Sphere>
    </group>
  );
}

// ============================================================
// CUSTOM ORBIT CONTROLS
// ============================================================
function CustomOrbitControls({ cameraLockHorizontal, cameraLockVertical }) {
  const controlsRef = useRef();
  const lockedAzimuthRef = useRef(null);
  const lockedPolarRef = useRef(null);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (cameraLockHorizontal) {
      if (lockedAzimuthRef.current === null) lockedAzimuthRef.current = controls.getAzimuthalAngle();
    } else lockedAzimuthRef.current = null;
    if (cameraLockVertical) {
      if (lockedPolarRef.current === null) lockedPolarRef.current = controls.getPolarAngle();
    } else lockedPolarRef.current = null;
    if (lockedAzimuthRef.current !== null) {
      controls.minAzimuthAngle = lockedAzimuthRef.current;
      controls.maxAzimuthAngle = lockedAzimuthRef.current;
    } else {
      controls.minAzimuthAngle = -Infinity;
      controls.maxAzimuthAngle = Infinity;
    }
    if (lockedPolarRef.current !== null) {
      controls.minPolarAngle = lockedPolarRef.current;
      controls.maxPolarAngle = lockedPolarRef.current;
    } else {
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;
    }
    controls.update();
  }, [cameraLockHorizontal, cameraLockVertical]);

  return <OrbitControls ref={controlsRef} enablePan enableZoom enableRotate zoomSpeed={1.2} panSpeed={0.8} rotateSpeed={1} />;
}

// ============================================================
// TRANSFORMABLE JOINT - UPDATED with torsoTransformMode
// ============================================================
function TransformableJoint({ joint, rotation, onRotate, onTranslate, selected, onSelect, color, transformSpace, axisLock, visible, locked, snapEnabled, snapValue, strictMode, onStrictViolation, rootPosition, allRotations, torsoTransformMode }) {
  const groupRef = useRef();
  const validateRotation = (rot) => {
    if (!strictMode || !joint.limits) return rot;
    let clamped = { ...rot };
    if (joint.limits.z) {
      if (rot.z < joint.limits.z.min) clamped.z = joint.limits.z.min;
      else if (rot.z > joint.limits.z.max) clamped.z = joint.limits.z.max;
    }
    if (joint.limits.x) {
      if (rot.x < joint.limits.x.min) clamped.x = joint.limits.x.min;
      else if (rot.x > joint.limits.x.max) clamped.x = joint.limits.x.max;
    }
    return clamped;
  };
  
  const getJointPosition = () => {
    const pose = computeSkeletonPose(allRotations || {}, rootPosition || { x: 0, y: 0, z: 0 });
    const posMap = { torso: pose.torsoPos, head: pose.headPos, leftShoulder: pose.leftShoulderPos, rightShoulder: pose.rightShoulderPos, leftElbow: pose.leftElbowPos, rightElbow: pose.rightElbowPos, leftHip: pose.leftHipPos, rightHip: pose.rightHipPos, leftKnee: pose.leftKneePos, rightKnee: pose.rightKneePos };
    const pos = posMap[joint.name];
    return pos ? [pos.x, pos.y, pos.z] : [0, 0, 0];
  };
  
  const position = getJointPosition();
  const currentRot = rotation || { x: 0, y: 0, z: 0 };
  
  useEffect(() => {
    if (groupRef.current) groupRef.current.rotation.set(currentRot.x, currentRot.y, currentRot.z);
  }, [currentRot]);
  useEffect(() => {
    if (groupRef.current && joint.name === 'torso') groupRef.current.position.set(position[0], position[1], position[2]);
  }, [position, joint.name]);
  
  if (!visible) return null;
  
  // Determine transform mode for torso
  let transformMode = 'rotate';
  if (joint.name === 'torso') {
    // Use torsoTransformMode to decide between translate (Move Body) and rotate (Bend Waist)
    transformMode = torsoTransformMode === 'translate' ? 'translate' : 'rotate';
  } else {
    transformMode = 'rotate';
  }
  
  const getAxisVisibility = () => {
    switch(axisLock) {
      case 'x': return { showX: true, showY: false, showZ: false };
      case 'y': return { showX: false, showY: true, showZ: false };
      case 'z': return { showX: false, showY: false, showZ: true };
      default: return { showX: true, showY: true, showZ: true };
    }
  };
  
  const handleTransformChange = () => {
    if (!groupRef.current) return;
    
    // Handle translation for torso when in translate mode
    if (joint.name === 'torso' && transformMode === 'translate' && onTranslate) {
      const newPos = groupRef.current.position;
      onTranslate({ x: newPos.x, y: newPos.y - PROPORTIONS.hipsY, z: newPos.z });
    }
    
    // Handle rotation for all joints (including torso when in rotate mode)
    let newRot = groupRef.current.rotation;
    let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
    onRotate(joint.name, validated);
  };
  
  return (
    <>
      <group ref={groupRef} position={position} rotation={[currentRot.x, currentRot.y, currentRot.z]}>
        <mesh onClick={() => !locked && onSelect(joint.name)}>
          <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
          <meshStandardMaterial color={locked ? '#666666' : (selected ? '#ff6666' : color)} emissive={selected ? '#ff0000' : '#000000'} emissiveIntensity={selected ? 0.3 : 0} transparent={locked} opacity={locked ? 0.5 : 1} />
        </mesh>
        {selected && !locked && <mesh><ringGeometry args={[0.22, 0.26, 32]} /><meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} /></mesh>}
      </group>
      {selected && !locked && groupRef.current && <TransformControls object={groupRef.current} mode={transformMode} space={transformSpace === 'world' ? 'world' : 'local'} size={0.6} {...getAxisVisibility()} onObjectChange={handleTransformChange} />}
    </>
  );
}

// ============================================================
// BONE PANEL
// ============================================================
function BonePanel({ selectedJoint, onSelectJoint, onToggleVisibility, onToggleLock, jointVisibility, jointLock }) {
  return (
    <div className="bg-gray-800 rounded-lg p-3">
      <h3 className="text-sm font-semibold mb-2 flex items-center"><Bone size={14} className="mr-2" />Skeleton Joints</h3>
      <div className="space-y-1 max-h-48 overflow-y-auto">
        {JOINTS.map(joint => {
          const isVisible = jointVisibility[joint.name] !== false;
          const isLocked = jointLock[joint.name] === true;
          const indent = joint.parent ? 20 : 0;
          return (
            <div key={joint.name} className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${selectedJoint === joint.name ? 'bg-blue-600' : ''}`} onClick={() => onSelectJoint(joint.name)} style={{ marginLeft: indent }}>
              <div className="flex items-center space-x-2"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: joint.color }} /><span className="text-xs">{joint.name}</span></div>
              <div className="flex space-x-1">
                <button onClick={(e) => { e.stopPropagation(); onToggleVisibility(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded" title={isVisible ? 'Hide' : 'Show'}>{isVisible ? <Eye size={12} /> : <EyeOff size={12} />}</button>
                <button onClick={(e) => { e.stopPropagation(); onToggleLock(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded" title={isLocked ? 'Unlock' : 'Lock'}>{isLocked ? <Lock size={12} /> : <Unlock size={12} />}</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// ONION SKIN (Ghost frames) - FIXED opacity working
// ============================================================
function OnionSkin({ keyframes, currentTime, isPlaying, rootPosition, opacity = 0.3 }) {
  const [ghostFrames, setGhostFrames] = useState([]);
  
  useEffect(() => {
    if (!isPlaying && keyframes.length > 0) {
      let prevKf = null, nextKf = null;
      for (let i = 0; i < keyframes.length; i++) {
        if (keyframes[i].time < currentTime) prevKf = keyframes[i];
        if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
      }
      const ghosts = [];
      if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, color: '#44ff44' });
      if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, color: '#ffaa44' });
      setGhostFrames(ghosts);
    } else setGhostFrames([]);
  }, [currentTime, keyframes, isPlaying, opacity]);
  
  if (ghostFrames.length === 0) return null;
  
  return (
    <>
      {ghostFrames.map((ghost, idx) => (
        <group key={idx}>
          <CharacterPreview 
            rotations={ghost.keyframe.joints || {}} 
            rootPosition={rootPosition} 
            color={ghost.color} 
            opacity={ghost.opacity}
          />
        </group>
      ))}
    </>
  );
}

// ============================================================
// MAIN MOTION EDITOR
// ============================================================
export function MotionEditor({ motion, onSave, onClose }) {
  const [selectedJoint, setSelectedJoint] = useState(null);
  const [keyframes, setKeyframes] = useState([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [autoKeyframe, setAutoKeyframe] = useState(true);
  const [duration, setDuration] = useState(3.0);
  const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
  const [showKeyframeList, setShowKeyframeList] = useState(false);
  const [transformMode, setTransformMode] = useState('rotate');
  const [transformSpace, setTransformSpace] = useState('world');
  const [axisLock, setAxisLock] = useState('none');
  const [jointVisibility, setJointVisibility] = useState({});
  const [jointLock, setJointLock] = useState({});
  const [showOnionSkin, setShowOnionSkin] = useState(true);
  const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
  const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
  const [cameraLockVertical, setCameraLockVertical] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [snapValue, setSnapValue] = useState(0.1);
  const [strictMode, setStrictMode] = useState(false);
  const [strictViolation, setStrictViolation] = useState(null);
  const [jointRotations, setJointRotations] = useState({});
  const [rootPosition, setRootPosition] = useState({ x: 0, y: 0, z: 0 });
  const [characterType, setCharacterType] = useState(() => {
    const saved = localStorage.getItem('preferredCharacterType');
    return saved || CHARACTER_TYPES.ADVANCED;
  });
  
  // NEW: Torso transform mode state
  const [torsoTransformMode, setTorsoTransformMode] = useState('translate');
  
  const animationRef = useRef();
  const animationStartTimeRef = useRef(0);
  const lastKeyframeTimeRef = useRef(0);
  const commandHistory = useRef(new CommandHistory());
  const violationTimeoutRef = useRef(null);
  const isApplyingPoseRef = useRef(false);
  const currentTransformRef = useRef(null);
  
  // Load initial rotations
  useEffect(() => {
    if (motion?.animation_data?.joints) {
      const loadedRotations = {};
      Object.entries(motion.animation_data.joints).forEach(([name, data]) => {
        if (data.x && data.x.length > 0) loadedRotations[name] = { x: data.x[0][1], y: data.y?.[0]?.[1] || 0, z: data.z?.[0]?.[1] || 0 };
      });
      setJointRotations(loadedRotations);
      if (motion.animation_data.duration) setDuration(motion.animation_data.duration);
      if (motion.animation_data.rootPosition) setRootPosition(motion.animation_data.rootPosition);
    }
    // Clear command history when new motion is loaded
    commandHistory.current.clear();
  }, [motion]);
  
  const handleStrictViolation = useCallback((message) => {
    setStrictViolation(message);
    if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
    violationTimeoutRef.current = setTimeout(() => setStrictViolation(null), 2000);
  }, []);
  
  // Handle rotate with undo/redo support
  const handleRotate = useCallback((jointName, rotation) => {
    const oldRotation = jointRotations[jointName] || { x: 0, y: 0, z: 0 };
    const newRotation = { x: rotation.x, y: rotation.y, z: rotation.z };
    
    // Create and execute command for undo/redo
    const command = new TransformCommand(
      jointName, oldRotation, newRotation, null, null,
      (name, rot) => {
        setJointRotations(prev => ({ ...prev, [name]: rot }));
      },
      null
    );
    commandHistory.current.execute(command);
    
    // Auto-capture keyframe during recording
    if ((autoKeyframe || isRecording) && !isPlaying && Date.now() - lastKeyframeTimeRef.current > 100) {
      lastKeyframeTimeRef.current = Date.now();
      captureKeyframe();
    }
  }, [jointRotations, autoKeyframe, isRecording, isPlaying]);
  
  // Handle translate with undo/redo support
  const handleTranslate = useCallback((position) => {
    const oldRootPosition = { ...rootPosition };
    const newRootPosition = { x: position.x, y: position.y, z: position.z };
    
    // Create and execute command for undo/redo
    const command = new TransformCommand(
      null, null, null, oldRootPosition, newRootPosition,
      null,
      (pos) => { setRootPosition(pos); }
    );
    commandHistory.current.execute(command);
    
    // Auto-capture keyframe during recording
    if ((autoKeyframe || isRecording) && !isPlaying && Date.now() - lastKeyframeTimeRef.current > 100) {
      lastKeyframeTimeRef.current = Date.now();
      captureKeyframe();
    }
  }, [rootPosition, autoKeyframe, isRecording, isPlaying]);
  
  const captureKeyframe = useCallback(() => {
    setKeyframes(prev => {
      const newKeyframe = { time: currentTime, joints: { ...jointRotations }, rootPosition: { ...rootPosition } };
      const existingIndex = prev.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
      let updated = existingIndex !== -1 ? [...prev.slice(0, existingIndex), newKeyframe, ...prev.slice(existingIndex + 1)] : [...prev, newKeyframe];
      updated.sort((a, b) => a.time - b.time);
      const btn = document.getElementById('captureBtn');
      if (btn) { btn.classList.add('bg-green-600'); setTimeout(() => btn.classList.remove('bg-green-600'), 200); }
      return updated;
    });
  }, [currentTime, jointRotations, rootPosition]);
  
  const applyKeyframePose = useCallback((time) => {
    if (isApplyingPoseRef.current || keyframes.length === 0) return;
    isApplyingPoseRef.current = true;
    
    try {
      let prevKf = null;
      let nextKf = null;
      
      for (let i = 0; i < keyframes.length; i++) {
        if (keyframes[i].time <= time) prevKf = keyframes[i];
        if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
      }
      
      if (!prevKf) prevKf = keyframes[0];
      if (!nextKf) nextKf = keyframes[keyframes.length - 1];
      
      let t = 0;
      if (prevKf.time !== nextKf.time) {
        t = (time - prevKf.time) / (nextKf.time - prevKf.time);
      }
      
      const newRotations = {};
      Object.keys(prevKf.joints || {}).forEach(jointName => {
        if (jointLock[jointName]) return;
        const prevRot = prevKf.joints[jointName];
        const nextRot = nextKf.joints[jointName];
        if (prevRot && nextRot) {
          newRotations[jointName] = {
            x: prevRot.x + (nextRot.x - prevRot.x) * t,
            y: prevRot.y + (nextRot.y - prevRot.y) * t,
            z: prevRot.z + (nextRot.z - prevRot.z) * t,
          };
        } else if (prevRot) {
          newRotations[jointName] = { ...prevRot };
        }
      });
      
      let newRootPosition = { ...rootPosition };
      if (prevKf.rootPosition && nextKf.rootPosition) {
        newRootPosition = {
          x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * t,
          y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * t,
          z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * t,
        };
      } else if (prevKf.rootPosition) {
        newRootPosition = { ...prevKf.rootPosition };
      } else if (nextKf.rootPosition) {
        newRootPosition = { ...nextKf.rootPosition };
      }
      
      setJointRotations(prev => {
        let hasChanges = false;
        Object.keys(newRotations).forEach(name => {
          const old = prev[name];
          const newRot = newRotations[name];
          if (!old || Math.abs(old.x - newRot.x) > 0.001 || 
              Math.abs(old.y - newRot.y) > 0.001 || 
              Math.abs(old.z - newRot.z) > 0.001) {
            hasChanges = true;
          }
        });
        if (!hasChanges && Object.keys(newRotations).length === Object.keys(prev).length) {
          return prev;
        }
        return { ...prev, ...newRotations };
      });
      
      setRootPosition(newRootPosition);
      
    } finally {
      setTimeout(() => { isApplyingPoseRef.current = false; }, 16);
    }
  }, [keyframes, jointLock, rootPosition]);
  
  // Preview animation
  useEffect(() => {
    let frameId = null;
    
    if (isPlaying && keyframes.length >= 2) {
      if (animationStartTimeRef.current === 0) {
        animationStartTimeRef.current = performance.now() / 1000;
      }
      
      const animate = () => {
        const now = performance.now() / 1000;
        const elapsed = now - animationStartTimeRef.current;
        let animTime = elapsed % duration;
        
        setCurrentTime(animTime);
        applyKeyframePose(animTime);
        
        if (isPlaying) {
          frameId = requestAnimationFrame(animate);
        } else {
          animationStartTimeRef.current = 0;
        }
      };
      
      frameId = requestAnimationFrame(animate);
      
      return () => {
        if (frameId) {
          cancelAnimationFrame(frameId);
        }
      };
    } else {
      animationStartTimeRef.current = 0;
    }
  }, [isPlaying, keyframes.length, duration, applyKeyframePose]);
  
  // Recording effect - automatically adds keyframes when recording is enabled
  useEffect(() => {
    if (isRecording) {
      const interval = setInterval(() => {
        captureKeyframe();
      }, 100); // Record at 10fps when recording
      
      return () => clearInterval(interval);
    }
  }, [isRecording, captureKeyframe]);
  
  // Undo/Redo handlers
  const handleUndo = () => {
    if (commandHistory.current.undo()) {
      // Force refresh of rotations and root position from history
      // The command already updates the state via callbacks
    }
  };
  
  const handleRedo = () => {
    if (commandHistory.current.redo()) {
      // Force refresh of rotations and root position from history
    }
  };
  
const convertToAnimationData = () => {
  const data = { name: motionName, duration, loop: true, joints: {} };
  JOINTS.forEach(j => { data.joints[j.name] = { x: [], y: [], z: [] }; });
  
  // Initialize rootPosition keyframe arrays
  const rootPosData = { x: [], y: [], z: [] };
  
  keyframes.forEach(kf => {
    // Add joint rotations
    Object.entries(kf.joints).forEach(([name, rot]) => {
      if (data.joints[name]) {
        data.joints[name].x.push([kf.time, rot.x]);
        data.joints[name].y.push([kf.time, rot.y]);
        data.joints[name].z.push([kf.time, rot.z]);
      }
    });
    
    // Add rootPosition keyframes - THIS WAS MISSING!
    if (kf.rootPosition) {
      rootPosData.x.push([kf.time, kf.rootPosition.x]);
      rootPosData.y.push([kf.time, kf.rootPosition.y]);
      rootPosData.z.push([kf.time, kf.rootPosition.z]);
    }
  });
  
  // Only include rootPosition if there are keyframes
  if (rootPosData.x.length > 0) {
    data.rootPosition = rootPosData;
  }
  
  return data;
};
  
  const handleSave = () => {
    if (keyframes.length === 0) { alert('Please add at least one keyframe before saving'); return; }
    const animationData = convertToAnimationData();
    if (!animationData.joints || Object.keys(animationData.joints).length === 0) { alert('No joint data to save'); return; }
    onSave({ name: motionName, duration, loop: true, animation_data: animationData });
  };
  
  const deleteKeyframe = (time) => setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
  const resetPose = () => { 
    const command = new TransformCommand(
      null, null, null, rootPosition, { x: 0, y: 0, z: 0 },
      null,
      (pos) => { setRootPosition(pos); }
    );
    commandHistory.current.execute(command);
    
    // Reset all joint rotations
    Object.keys(jointRotations).forEach(jointName => {
      const oldRot = jointRotations[jointName];
      if (oldRot && (oldRot.x !== 0 || oldRot.y !== 0 || oldRot.z !== 0)) {
        const rotCommand = new TransformCommand(
          jointName, oldRot, { x: 0, y: 0, z: 0 }, null, null,
          (name, rot) => { setJointRotations(prev => ({ ...prev, [name]: rot })); },
          null
        );
        commandHistory.current.execute(rotCommand);
      }
    });
  };
  
  const toggleJointVisibility = (jointName) => setJointVisibility(prev => ({ ...prev, [jointName]: !prev[jointName] }));
  const toggleJointLock = (jointName) => setJointLock(prev => ({ ...prev, [jointName]: !prev[jointName] }));
  
  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'g' && !e.ctrlKey) { e.preventDefault(); setTransformMode('translate'); }
      if (e.key === 'r' && !e.ctrlKey) { e.preventDefault(); setTransformMode('rotate'); }
      if (e.key === 's' && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); setTransformMode('scale'); }
      if (e.key === 'k' && !e.ctrlKey) { e.preventDefault(); captureKeyframe(); }
      if (e.key === ' ' && !e.ctrlKey) { e.preventDefault(); setIsPlaying(!isPlaying); }
      if (e.ctrlKey && e.key === 'z') { e.preventDefault(); handleUndo(); }
      if (e.ctrlKey && e.key === 'y') { e.preventDefault(); handleRedo(); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [captureKeyframe, isPlaying]);
  
  return (
    <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <div className="flex items-center space-x-4">
            <h2 className="text-xl font-bold">Joint Animation Editor</h2>
            <input type="text" value={motionName} onChange={(e) => setMotionName(e.target.value)} className="px-3 py-1 bg-gray-700 rounded-lg text-sm" placeholder="Motion name" />
          </div>
          <div className="flex space-x-2 flex-wrap gap-1">
            {/* Character Type */}
            <div className="flex bg-gray-700 rounded-lg p-1">
              <button onClick={() => { setCharacterType(CHARACTER_TYPES.CLASSIC); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-600' : ''}`} title="Classic 6-bone figure">🟢 Classic</button>
              <button onClick={() => { setCharacterType(CHARACTER_TYPES.ADVANCED); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-600' : ''}`} title="Advanced 11-segment figure">🔥 Advanced</button>
            </div>
            {/* Transform Mode */}
            <div className="flex bg-gray-700 rounded-lg p-1">
              <button onClick={() => setTransformMode('translate')} className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`} title="Move (G)"><Move size={14} /></button>
              <button onClick={() => setTransformMode('rotate')} className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`} title="Rotate (R)"><RotateCw size={14} /></button>
              <button onClick={() => setTransformMode('scale')} className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`} title="Scale (S)"><Maximize size={14} /></button>
            </div>
            
            {/* TORSO TRANSFORM MODE TOGGLE - appears when torso is selected */}
            {selectedJoint === 'torso' && (
              <div className="flex bg-gray-700 rounded-lg p-1 ml-2">
                <button
                  onClick={() => setTorsoTransformMode('translate')}
                  className={`px-2 py-1 rounded flex items-center space-x-1 text-xs ${torsoTransformMode === 'translate' ? 'bg-green-600' : ''}`}
                  title="Move Body - Changes root position"
                >
                  <Move size={12} />
                  <span>Move Body</span>
                </button>
                <button
                  onClick={() => setTorsoTransformMode('rotate')}
                  className={`px-2 py-1 rounded flex items-center space-x-1 text-xs ${torsoTransformMode === 'rotate' ? 'bg-blue-600' : ''}`}
                  title="Bend Waist - Rotates torso joint"
                >
                  <RotateCw size={12} />
                  <span>Bend Waist</span>
                </button>
              </div>
            )}
            
            {/* Space toggle */}
            <button onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')} className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs" title="Toggle World/Local Space"><Globe size={14} /><span>{transformSpace === 'world' ? 'World' : 'Local'}</span></button>
            {/* Axis Locking */}
            <div className="flex bg-gray-700 rounded-lg p-1">
              {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (<button key={lock} onClick={() => setAxisLock(lock)} className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`} title={`Lock ${lock.toUpperCase()} axis`}>{lock === 'none' ? 'None' : lock.toUpperCase()}</button>))}
            </div>
            {/* Camera Locks */}
            <div className="flex bg-gray-700 rounded-lg p-1">
              <button onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`} title="Lock Horizontal Camera Rotation"><MoveHorizontal size={12} /><LockIcon size={10} /></button>
              <button onClick={() => setCameraLockVertical(!cameraLockVertical)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`} title="Lock Vertical Camera Rotation"><MoveVertical size={12} /><LockIcon size={10} /></button>
            </div>
            {/* Strict Mode */}
            <button onClick={() => setStrictMode(!strictMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${strictMode ? 'bg-red-600' : 'bg-gray-700'}`} title="Strict Mode: Enforces realistic movement constraints"><AlertTriangle size={12} /><span>Strict</span></button>
            {/* Snapping */}
            <button onClick={() => setSnapEnabled(!snapEnabled)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'}`} title="Toggle Snapping"><Target size={14} /><span>Snap</span></button>
            {snapEnabled && (<select value={snapValue} onChange={(e) => setSnapValue(parseFloat(e.target.value))} className="px-1 py-1 bg-gray-700 rounded text-xs" title="Snap increment"><option value={0.05}>5°</option><option value={0.1}>10°</option><option value={0.25}>25°</option><option value={0.5}>45°</option></select>)}
            {/* RECORD BUTTON - RESTORED */}
            <button onClick={() => setIsRecording(!isRecording)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${isRecording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'}`} title="Record Mode: Automatically captures keyframes while you animate"><Radio size={14} /><span>Record</span></button>
            {/* Auto Keyframe */}
            <button onClick={() => setAutoKeyframe(!autoKeyframe)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${autoKeyframe ? 'bg-green-600' : 'bg-gray-700'}`} title="Auto Keyframe (automatically captures poses)"><Camera size={14} /><span>Auto Key</span></button>
            {/* Onion Skin */}
            <button onClick={() => setShowOnionSkin(!showOnionSkin)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'}`} title="Show Ghost Frames (Onion Skin)"><Sparkles size={14} /><span>Ghost</span></button>
            {/* Undo/Redo */}
            <button onClick={handleUndo} disabled={!commandHistory.current.canUndo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Undo (Ctrl+Z)"><Undo size={14} /></button>
            <button onClick={handleRedo} disabled={!commandHistory.current.canRedo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Redo (Ctrl+Y)"><Redo size={14} /></button>
            {/* Capture */}
            <button id="captureBtn" onClick={captureKeyframe} className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs" title="Add Keyframe at current time (K)"><Bone size={14} /><span>Add Key</span></button>
            {/* Reset */}
            <button onClick={resetPose} className="px-2 py-1 bg-purple-600 rounded-lg" title="Reset to default pose"><RotateCcw size={14} /></button>
            {/* Preview */}
            <button onClick={() => setIsPlaying(!isPlaying)} className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${isPlaying ? 'bg-orange-600' : 'bg-blue-600'}`} title="Play/Preview Animation (Space)">{isPlaying ? <Square size={14} /> : <Play size={14} />}<span>{isPlaying ? 'Stop' : 'Preview'}</span></button>
            {/* Save */}
            <button onClick={handleSave} className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1" title="Save Motion"><Save size={14} /><span>Save</span></button>
            {/* Close */}
            <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg" title="Close Editor">Close</button>
          </div>
        </div>
        <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
          <span>🎯 Keyframes: {keyframes.length}</span>
          <span>⏱️ Duration: {duration.toFixed(1)}s</span>
          <span>🦴 Selected Joint: {selectedJoint || 'None'}</span>
          <span>📍 Root Pos: ({rootPosition.x.toFixed(2)}, {rootPosition.y.toFixed(2)}, {rootPosition.z.toFixed(2)})</span>
          <span>🔧 Mode: {transformMode}</span>
          {selectedJoint === 'torso' && <span className="text-blue-400">🦵 Torso Mode: {torsoTransformMode === 'translate' ? 'Move Body' : 'Bend Waist'}</span>}
          {strictMode && <span className="text-red-400">⚠️ Strict Mode ACTIVE</span>}
          {cameraLockHorizontal && <span className="text-yellow-400">🔒 H-Locked</span>}
          {cameraLockVertical && <span className="text-yellow-400">🔒 V-Locked</span>}
          {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
          {isRecording && <span className="text-red-400 animate-pulse">🔴 RECORDING</span>}
          {snapEnabled && <span className="text-cyan-400">📐 Snap: {snapValue * 180 / Math.PI}°</span>}
        </div>
      </div>
      
      <div className="flex-1 flex min-h-0">
        <div className="flex-1 relative">
          <Canvas shadows>
            <PerspectiveCamera makeDefault position={[2, 1.5, 3]} />
            <CustomOrbitControls cameraLockHorizontal={cameraLockHorizontal} cameraLockVertical={cameraLockVertical} />
            <ambientLight intensity={0.6} />
            <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
            <pointLight position={[-2, 3, 4]} intensity={0.5} />
            <gridHelper args={[5, 20, '#3f51b5', '#1a1a2e']} position={[0, -PROPORTIONS.hipsY - 0.2, 0]} />
            <CharacterPreview rotations={jointRotations} rootPosition={rootPosition} color="#ffaa44" />
            {showOnionSkin && (<OnionSkin keyframes={keyframes} currentTime={currentTime} isPlaying={isPlaying} rootPosition={rootPosition} opacity={onionSkinOpacity} />)}
            {JOINTS.map(joint => (
              <TransformableJoint 
                key={joint.name} 
                joint={joint} 
                rotation={jointRotations[joint.name]} 
                onRotate={handleRotate} 
                onTranslate={joint.name === 'torso' ? handleTranslate : null} 
                selected={selectedJoint === joint.name} 
                onSelect={setSelectedJoint} 
                color={joint.color} 
                transformSpace={transformSpace} 
                axisLock={axisLock} 
                visible={jointVisibility[joint.name] !== false} 
                locked={jointLock[joint.name] === true} 
                snapEnabled={snapEnabled} 
                snapValue={snapValue} 
                strictMode={strictMode} 
                onStrictViolation={handleStrictViolation} 
                rootPosition={rootPosition} 
                allRotations={jointRotations}
                torsoTransformMode={torsoTransformMode}
              />
            ))}
          </Canvas>
          
          <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
            <p className="font-semibold">💡 Joint Animation System:</p>
            <p>• Select TORSO → Choose "Move Body" to drag character position → "Bend Waist" to rotate torso</p>
            <p>• Click other joints → Rotate using gizmo</p>
            <p>• <kbd className="px-1 bg-gray-700 rounded">G</kbd> Move | <kbd className="px-1 bg-gray-700 rounded">R</kbd> Rotate | <kbd className="px-1 bg-gray-700 rounded">S</kbd> Scale</p>
            <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
            <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
            <p className="text-green-400 mt-1">✓ ONLY joint rotations are saved - positions computed at runtime!</p>
            <p className="text-purple-400">🎬 Record Mode: Automatically adds keyframes as you animate</p>
          </div>
        </div>
        
        <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
          <BonePanel selectedJoint={selectedJoint} onSelectJoint={setSelectedJoint} onToggleVisibility={toggleJointVisibility} onToggleLock={toggleJointLock} jointVisibility={jointVisibility} jointLock={jointLock} />
          
          {showOnionSkin && (<div className="mt-4"><label className="text-xs text-gray-400 mb-1 block">Ghost Opacity: {Math.round(onionSkinOpacity * 100)}%</label><input type="range" min="0.1" max="0.6" step="0.05" value={onionSkinOpacity} onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))} className="w-full" /></div>)}
          
          <div className="mt-4"><button onClick={() => setShowKeyframeList(!showKeyframeList)} className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"><List size={14} /><span>Keyframes ({keyframes.length})</span></button></div>
          
          {showKeyframeList && (<div className="mt-2 max-h-32 overflow-y-auto space-y-1 bg-gray-900 rounded-lg p-2">{keyframes.map((kf, idx) => (<div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded"><span>{kf.time.toFixed(2)}s</span><button onClick={() => { setCurrentTime(kf.time); applyKeyframePose(kf.time); }} className="px-2 py-0.5 bg-blue-600 rounded text-xs">Go</button><button onClick={() => deleteKeyframe(kf.time)} className="px-2 py-0.5 bg-red-600 rounded text-xs">Del</button></div>))}</div>)}
          
          {strictMode && (<div className="mt-4 p-2 bg-red-900/30 border border-red-700 rounded-lg"><p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Mode Limits:</p><p className="text-xs text-gray-400">• Shoulders: ±90°</p><p className="text-xs text-gray-400">• Elbows: ±60°</p><p className="text-xs text-gray-400">• Hips: ±60°</p><p className="text-xs text-gray-400">• Knees: ±45°</p><p className="text-xs text-gray-400">• Head: ±30°</p></div>)}
        </div>
      </div>
      
      <Timeline duration={duration} currentTime={currentTime} keyframes={keyframes} onTimeChange={(time) => { setCurrentTime(time); if (!isPlaying) applyKeyframePose(time); }} onKeyframeAdd={captureKeyframe} onKeyframeDelete={deleteKeyframe} onDurationChange={setDuration} />
    </div>
  );
}