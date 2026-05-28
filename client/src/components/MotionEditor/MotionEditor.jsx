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








// // ============================================================
// // STICK FIGURE STUDIO - COMPLETE MotionEditor.jsx
// // Fixed: Undo/Redo, Record Button, Working Ghost Opacity, Zoom
// // ============================================================

// import React, { useState, useRef, useEffect, useCallback } from 'react';
// import { Canvas } from '@react-three/fiber';
// import { OrbitControls, TransformControls, PerspectiveCamera, Sphere, Cylinder } from '@react-three/drei';
// import * as THREE from 'three';
// import { Timeline } from '../AnimationTimeline/Timeline';
// import { CHARACTER_TYPES } from '../../constants/characterTypes';
// import { 
//   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
//   Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
//   Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
//   MoveHorizontal, MoveVertical, AlertTriangle, Radio
// } from 'lucide-react';

// // ============================================================
// // PROPORTIONS
// // ============================================================
// const H = 0.5;
// const PROPORTIONS = {
//   feetY: 0, anklesY: 0.125 * H, kneesY: 0.625 * H, hipsY: 1.25 * H,
//   waistY: 1.5 * H, shouldersY: 1.25 * H + 1.25 * H * 0.7,
//   neckY: 2.125 * H, headTopY: 2.5 * H,
//   footLength: 0.125 * H, lowerLegLength: 0.625 * H, upperLegLength: 0.625 * H,
//   lowerArmLength: 0.625 * H, upperArmLength: 0.625 * H, torsoLength: 1.25 * H,
//   neckLength: 0.25 * H, shoulderWidth: 0.1 * H, hipWidth: 0.2 * H,
//   armThickness: 0.05 * H, legThickness: 0.06 * H, torsoThickness: 0.06 * H,
//   headRadius: 0.25 * H, jointRadius: 0.05 * H,
// };

// // ============================================================
// // JOINT DEFINITIONS
// // ============================================================
// const JOINTS = [
//   { name: 'torso', parent: null, color: 'rgb(255, 68, 208)', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: true },
//   { name: 'head', parent: 'torso', color: '#e10e0e', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false },
//   { name: 'leftShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -1.8, max: 0.8 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false },
//   { name: 'leftElbow', parent: 'leftShoulder', color: '#63ff44', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false },
//   { name: 'rightShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -0.8, max: 1.8 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false },
//   { name: 'rightElbow', parent: 'rightShoulder', color: '#63ff44', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false },
//   { name: 'leftHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.2, max: 1.0 } }, canTranslate: false },
//   { name: 'leftKnee', parent: 'leftHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false },
//   { name: 'rightHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.0, max: 1.2 } }, canTranslate: false },
//   { name: 'rightKnee', parent: 'rightHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false },
// ];

// // ============================================================
// // COMMAND CLASS FOR UNDO/REDO
// // ============================================================
// class TransformCommand {
//   constructor(jointName, oldRotation, newRotation, oldRootPosition, newRootPosition, onUpdate, onRootUpdate) {
//     this.jointName = jointName;
//     this.oldRotation = { ...oldRotation };
//     this.newRotation = { ...newRotation };
//     this.oldRootPosition = { ...oldRootPosition };
//     this.newRootPosition = { ...newRootPosition };
//     this.onUpdate = onUpdate;
//     this.onRootUpdate = onRootUpdate;
//   }
  
//   execute() {
//     if (this.jointName) {
//       this.onUpdate(this.jointName, this.newRotation);
//     }
//     if (this.onRootUpdate) {
//       this.onRootUpdate(this.newRootPosition);
//     }
//   }
  
//   undo() {
//     if (this.jointName) {
//       this.onUpdate(this.jointName, this.oldRotation);
//     }
//     if (this.onRootUpdate) {
//       this.onRootUpdate(this.oldRootPosition);
//     }
//   }
// }

// class CommandHistory {
//   constructor(maxSize = 50) {
//     this.undoStack = [];
//     this.redoStack = [];
//     this.maxSize = maxSize;
//   }
  
//   execute(command) {
//     command.execute();
//     this.undoStack.push(command);
//     this.redoStack = [];
//     if (this.undoStack.length > this.maxSize) this.undoStack.shift();
//   }
  
//   undo() {
//     const command = this.undoStack.pop();
//     if (command) {
//       command.undo();
//       this.redoStack.push(command);
//       return true;
//     }
//     return false;
//   }
  
//   redo() {
//     const command = this.redoStack.pop();
//     if (command) {
//       command.execute();
//       this.undoStack.push(command);
//       return true;
//     }
//     return false;
//   }
  
//   canUndo() { return this.undoStack.length > 0; }
//   canRedo() { return this.redoStack.length > 0; }
  
//   clear() {
//     this.undoStack = [];
//     this.redoStack = [];
//   }
// }

// // ============================================================
// // SKELETON COMPUTATION
// // ============================================================
// function computeSkeletonPose(rotations, rootPosition = { x: 0, y: 0, z: 0 }) {
//   const r = rotations || {};
//   const torsoPos = { x: rootPosition.x, y: rootPosition.y + PROPORTIONS.hipsY, z: rootPosition.z };
//   const headPos = { x: torsoPos.x, y: torsoPos.y + PROPORTIONS.torsoLength, z: torsoPos.z };
  
//   const leftShoulderPos = { x: torsoPos.x - PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
//   const leftShoulderAngle = r.leftShoulder?.z || 0;
//   const leftElbowPos = {
//     x: leftShoulderPos.x - Math.sin(leftShoulderAngle) * PROPORTIONS.upperArmLength,
//     y: leftShoulderPos.y - Math.cos(leftShoulderAngle) * PROPORTIONS.upperArmLength,
//     z: leftShoulderPos.z,
//   };
//   const leftElbowAngle = leftShoulderAngle + (r.leftElbow?.z || 0);
//   const leftWristPos = {
//     x: leftElbowPos.x - Math.sin(leftElbowAngle) * PROPORTIONS.lowerArmLength,
//     y: leftElbowPos.y - Math.cos(leftElbowAngle) * PROPORTIONS.lowerArmLength,
//     z: leftElbowPos.z,
//   };
  
//   const rightShoulderPos = { x: torsoPos.x + PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
//   const rightShoulderAngle = r.rightShoulder?.z || 0;
//   const rightElbowPos = {
//     x: rightShoulderPos.x + Math.sin(rightShoulderAngle) * PROPORTIONS.upperArmLength,
//     y: rightShoulderPos.y - Math.cos(rightShoulderAngle) * PROPORTIONS.upperArmLength,
//     z: rightShoulderPos.z,
//   };
//   const rightElbowAngle = rightShoulderAngle + (r.rightElbow?.z || 0);
//   const rightWristPos = {
//     x: rightElbowPos.x + Math.sin(rightElbowAngle) * PROPORTIONS.lowerArmLength,
//     y: rightElbowPos.y - Math.cos(rightElbowAngle) * PROPORTIONS.lowerArmLength,
//     z: rightElbowPos.z,
//   };
  
//   const leftHipPos = { x: torsoPos.x - PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
//   const leftHipAngle = r.leftHip?.z || 0;
//   const leftKneePos = {
//     x: leftHipPos.x - Math.sin(leftHipAngle) * PROPORTIONS.upperLegLength,
//     y: leftHipPos.y - Math.cos(leftHipAngle) * PROPORTIONS.upperLegLength,
//     z: leftHipPos.z,
//   };
//   const leftKneeAngle = leftHipAngle + (r.leftKnee?.z || 0);
//   const leftAnklePos = {
//     x: leftKneePos.x - Math.sin(leftKneeAngle) * PROPORTIONS.lowerLegLength,
//     y: leftKneePos.y - Math.cos(leftKneeAngle) * PROPORTIONS.lowerLegLength,
//     z: leftKneePos.z,
//   };
//   const leftAnkleAngle = leftKneeAngle;
//   const leftToePos = {
//     x: leftAnklePos.x - Math.sin(leftAnkleAngle) * PROPORTIONS.footLength,
//     y: leftAnklePos.y - Math.cos(leftAnkleAngle) * PROPORTIONS.footLength,
//     z: leftAnklePos.z + 0.05,
//   };
  
//   const rightHipPos = { x: torsoPos.x + PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
//   const rightHipAngle = r.rightHip?.z || 0;
//   const rightKneePos = {
//     x: rightHipPos.x + Math.sin(rightHipAngle) * PROPORTIONS.upperLegLength,
//     y: rightHipPos.y - Math.cos(rightHipAngle) * PROPORTIONS.upperLegLength,
//     z: rightHipPos.z,
//   };
//   const rightKneeAngle = rightHipAngle + (r.rightKnee?.z || 0);
//   const rightAnklePos = {
//     x: rightKneePos.x + Math.sin(rightKneeAngle) * PROPORTIONS.lowerLegLength,
//     y: rightKneePos.y - Math.cos(rightKneeAngle) * PROPORTIONS.lowerLegLength,
//     z: rightKneePos.z,
//   };
//   const rightAnkleAngle = rightKneeAngle;
//   const rightToePos = {
//     x: rightAnklePos.x + Math.sin(rightAnkleAngle) * PROPORTIONS.footLength,
//     y: rightAnklePos.y - Math.cos(rightAnkleAngle) * PROPORTIONS.footLength,
//     z: rightAnklePos.z + 0.05,
//   };
  
//   return {
//     torsoPos, headPos,
//     leftShoulderPos, leftElbowPos, leftWristPos,
//     rightShoulderPos, rightElbowPos, rightWristPos,
//     leftHipPos, leftKneePos, leftAnklePos, leftToePos,
//     rightHipPos, rightKneePos, rightAnklePos, rightToePos,
//     leftShoulderAngle, leftElbowAngle, rightShoulderAngle, rightElbowAngle,
//     leftHipAngle, leftKneeAngle, rightHipAngle, rightKneeAngle,
//   };
// }

// // ============================================================
// // HELPER: Render cylinder between two points
// // ============================================================
// function renderBoneBetweenPoints(start, end, radius, boneColor, key) {
//   if (!start || !end) return null;
//   const startVec = new THREE.Vector3(start.x, start.y, start.z);
//   const endVec = new THREE.Vector3(end.x, end.y, end.z);
//   const direction = new THREE.Vector3().subVectors(endVec, startVec);
//   const length = direction.length();
//   if (length < 0.01) return null;
//   const center = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
//   const quaternion = new THREE.Quaternion().setFromUnitVectors(
//     new THREE.Vector3(0, 1, 0),
//     direction.clone().normalize()
//   );
//   return (
//     <group key={key} position={center} quaternion={quaternion}>
//       <Cylinder args={[radius, radius, length, 8]}>
//         <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} />
//       </Cylinder>
//     </group>
//   );
// }

// // ============================================================
// // CHARACTER PREVIEW
// // ============================================================
// function CharacterPreview({ rotations, rootPosition, color = '#ffaa44', opacity = 1 }) {
//   const pose = computeSkeletonPose(rotations, rootPosition || { x: 0, y: 0, z: 0 });
  
//   const renderBoneWithOpacity = (start, end, radius, boneColor, key) => {
//     const element = renderBoneBetweenPoints(start, end, radius, boneColor, key);
//     if (element && opacity < 1) {
//       return React.cloneElement(element, {
//         children: React.cloneElement(element.props.children, {
//           material: new THREE.MeshStandardMaterial({ color: boneColor, roughness: 0.4, metalness: 0.1, transparent: true, opacity })
//         })
//       });
//     }
//     return element;
//   };
  
//   return (
//     <group>
//       {/* Torso */}
//       {renderBoneWithOpacity(pose.torsoPos, { x: pose.torsoPos.x, y: pose.torsoPos.y + PROPORTIONS.torsoLength, z: pose.torsoPos.z }, PROPORTIONS.torsoThickness, color, 'torso')}
      
//       {/* Head */}
//       <group position={[pose.headPos.x, pose.headPos.y + PROPORTIONS.headRadius, pose.headPos.z]}>
//         <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
//           <meshStandardMaterial color={color} roughness={0.2} transparent={opacity < 1} opacity={opacity} />
//         </Sphere>
//         <Sphere args={[0.04, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
//           <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
//         </Sphere>
//         <Sphere args={[0.04, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
//           <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
//         </Sphere>
//         <Sphere args={[0.025, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
//           <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
//         </Sphere>
//         <Sphere args={[0.025, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
//           <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
//         </Sphere>
//       </group>
      
//       {/* Left Arm */}
//       {renderBoneWithOpacity(pose.leftShoulderPos, pose.leftElbowPos, PROPORTIONS.armThickness, color, 'leftUpperArm')}
//       {renderBoneWithOpacity(pose.leftElbowPos, pose.leftWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'leftLowerArm')}
      
//       {/* Right Arm */}
//       {renderBoneWithOpacity(pose.rightShoulderPos, pose.rightElbowPos, PROPORTIONS.armThickness, color, 'rightUpperArm')}
//       {renderBoneWithOpacity(pose.rightElbowPos, pose.rightWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'rightLowerArm')}
      
//       {/* Left Leg */}
//       {renderBoneWithOpacity(pose.leftHipPos, pose.leftKneePos, PROPORTIONS.legThickness, color, 'leftUpperLeg')}
//       {renderBoneWithOpacity(pose.leftKneePos, pose.leftAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'leftLowerLeg')}
//       {renderBoneWithOpacity(pose.leftAnklePos, pose.leftToePos, 0.04, '#ff8844', 'leftFoot')}
      
//       {/* Right Leg */}
//       {renderBoneWithOpacity(pose.rightHipPos, pose.rightKneePos, PROPORTIONS.legThickness, color, 'rightUpperLeg')}
//       {renderBoneWithOpacity(pose.rightKneePos, pose.rightAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'rightLowerLeg')}
//       {renderBoneWithOpacity(pose.rightAnklePos, pose.rightToePos, 0.04, '#ff8844', 'rightFoot')}
      
//       {/* Joint spheres */}
//       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftShoulderPos.x, pose.leftShoulderPos.y, pose.leftShoulderPos.z]}>
//         <meshStandardMaterial color="#ff8888" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//       </Sphere>
//       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightShoulderPos.x, pose.rightShoulderPos.y, pose.rightShoulderPos.z]}>
//         <meshStandardMaterial color="#ff8888" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//       </Sphere>
//       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftElbowPos.x, pose.leftElbowPos.y, pose.leftElbowPos.z]}>
//         <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//       </Sphere>
//       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightElbowPos.x, pose.rightElbowPos.y, pose.rightElbowPos.z]}>
//         <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//       </Sphere>
//       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftHipPos.x, pose.leftHipPos.y, pose.leftHipPos.z]}>
//         <meshStandardMaterial color="#ff8888" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//       </Sphere>
//       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightHipPos.x, pose.rightHipPos.y, pose.rightHipPos.z]}>
//         <meshStandardMaterial color="#ff8888" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//       </Sphere>
//       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftKneePos.x, pose.leftKneePos.y, pose.leftKneePos.z]}>
//         <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//       </Sphere>
//       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightKneePos.x, pose.rightKneePos.y, pose.rightKneePos.z]}>
//         <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//       </Sphere>
//     </group>
//   );
// }

// // ============================================================
// // CUSTOM ORBIT CONTROLS
// // ============================================================
// function CustomOrbitControls({ cameraLockHorizontal, cameraLockVertical }) {
//   const controlsRef = useRef();
//   const lockedAzimuthRef = useRef(null);
//   const lockedPolarRef = useRef(null);

//   useEffect(() => {
//     const controls = controlsRef.current;
//     if (!controls) return;
//     if (cameraLockHorizontal) {
//       if (lockedAzimuthRef.current === null) lockedAzimuthRef.current = controls.getAzimuthalAngle();
//     } else lockedAzimuthRef.current = null;
//     if (cameraLockVertical) {
//       if (lockedPolarRef.current === null) lockedPolarRef.current = controls.getPolarAngle();
//     } else lockedPolarRef.current = null;
//     if (lockedAzimuthRef.current !== null) {
//       controls.minAzimuthAngle = lockedAzimuthRef.current;
//       controls.maxAzimuthAngle = lockedAzimuthRef.current;
//     } else {
//       controls.minAzimuthAngle = -Infinity;
//       controls.maxAzimuthAngle = Infinity;
//     }
//     if (lockedPolarRef.current !== null) {
//       controls.minPolarAngle = lockedPolarRef.current;
//       controls.maxPolarAngle = lockedPolarRef.current;
//     } else {
//       controls.minPolarAngle = 0;
//       controls.maxPolarAngle = Math.PI;
//     }
//     controls.update();
//   }, [cameraLockHorizontal, cameraLockVertical]);

//   return <OrbitControls ref={controlsRef} enablePan enableZoom enableRotate zoomSpeed={1.2} panSpeed={0.8} rotateSpeed={1} />;
// }

// // ============================================================
// // TRANSFORMABLE JOINT
// // ============================================================
// function TransformableJoint({ joint, rotation, onRotate, onTranslate, selected, onSelect, color, transformSpace, axisLock, visible, locked, snapEnabled, snapValue, strictMode, onStrictViolation, rootPosition, allRotations }) {
//   const groupRef = useRef();
//   const validateRotation = (rot) => {
//     if (!strictMode || !joint.limits) return rot;
//     let clamped = { ...rot };
//     if (joint.limits.z) {
//       if (rot.z < joint.limits.z.min) clamped.z = joint.limits.z.min;
//       else if (rot.z > joint.limits.z.max) clamped.z = joint.limits.z.max;
//     }
//     if (joint.limits.x) {
//       if (rot.x < joint.limits.x.min) clamped.x = joint.limits.x.min;
//       else if (rot.x > joint.limits.x.max) clamped.x = joint.limits.x.max;
//     }
//     return clamped;
//   };
  
//   const getJointPosition = () => {
//     const pose = computeSkeletonPose(allRotations || {}, rootPosition || { x: 0, y: 0, z: 0 });
//     const posMap = { torso: pose.torsoPos, head: pose.headPos, leftShoulder: pose.leftShoulderPos, rightShoulder: pose.rightShoulderPos, leftElbow: pose.leftElbowPos, rightElbow: pose.rightElbowPos, leftHip: pose.leftHipPos, rightHip: pose.rightHipPos, leftKnee: pose.leftKneePos, rightKnee: pose.rightKneePos };
//     const pos = posMap[joint.name];
//     return pos ? [pos.x, pos.y, pos.z] : [0, 0, 0];
//   };
  
//   const position = getJointPosition();
//   const currentRot = rotation || { x: 0, y: 0, z: 0 };
  
//   useEffect(() => {
//     if (groupRef.current) groupRef.current.rotation.set(currentRot.x, currentRot.y, currentRot.z);
//   }, [currentRot]);
//   useEffect(() => {
//     if (groupRef.current && joint.name === 'torso') groupRef.current.position.set(position[0], position[1], position[2]);
//   }, [position, joint.name]);
  
//   if (!visible) return null;
//   const transformMode = (joint.name === 'torso' && joint.canTranslate) ? 'translate' : 'rotate';
//   const getAxisVisibility = () => {
//     switch(axisLock) {
//       case 'x': return { showX: true, showY: false, showZ: false };
//       case 'y': return { showX: false, showY: true, showZ: false };
//       case 'z': return { showX: false, showY: false, showZ: true };
//       default: return { showX: true, showY: true, showZ: true };
//     }
//   };
  
//   const handleTransformChange = () => {
//     if (!groupRef.current) return;
//     if (joint.name === 'torso' && onTranslate) {
//       const newPos = groupRef.current.position;
//       onTranslate({ x: newPos.x, y: newPos.y - PROPORTIONS.hipsY, z: newPos.z });
//     }
//     let newRot = groupRef.current.rotation;
//     let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
//     onRotate(joint.name, validated);
//   };
  
//   return (
//     <>
//       <group ref={groupRef} position={position} rotation={[currentRot.x, currentRot.y, currentRot.z]}>
//         <mesh onClick={() => !locked && onSelect(joint.name)}>
//           <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
//           <meshStandardMaterial color={locked ? '#666666' : (selected ? '#ff6666' : color)} emissive={selected ? '#ff0000' : '#000000'} emissiveIntensity={selected ? 0.3 : 0} transparent={locked} opacity={locked ? 0.5 : 1} />
//         </mesh>
//         {selected && !locked && <mesh><ringGeometry args={[0.22, 0.26, 32]} /><meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} /></mesh>}
//       </group>
//       {selected && !locked && groupRef.current && <TransformControls object={groupRef.current} mode={transformMode} space={transformSpace === 'world' ? 'world' : 'local'} size={0.6} {...getAxisVisibility()} onObjectChange={handleTransformChange} />}
//     </>
//   );
// }

// // ============================================================
// // BONE PANEL
// // ============================================================
// function BonePanel({ selectedJoint, onSelectJoint, onToggleVisibility, onToggleLock, jointVisibility, jointLock }) {
//   return (
//     <div className="bg-gray-800 rounded-lg p-3">
//       <h3 className="text-sm font-semibold mb-2 flex items-center"><Bone size={14} className="mr-2" />Skeleton Joints</h3>
//       <div className="space-y-1 max-h-48 overflow-y-auto">
//         {JOINTS.map(joint => {
//           const isVisible = jointVisibility[joint.name] !== false;
//           const isLocked = jointLock[joint.name] === true;
//           const indent = joint.parent ? 20 : 0;
//           return (
//             <div key={joint.name} className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${selectedJoint === joint.name ? 'bg-blue-600' : ''}`} onClick={() => onSelectJoint(joint.name)} style={{ marginLeft: indent }}>
//               <div className="flex items-center space-x-2"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: joint.color }} /><span className="text-xs">{joint.name}</span></div>
//               <div className="flex space-x-1">
//                 <button onClick={(e) => { e.stopPropagation(); onToggleVisibility(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded" title={isVisible ? 'Hide' : 'Show'}>{isVisible ? <Eye size={12} /> : <EyeOff size={12} />}</button>
//                 <button onClick={(e) => { e.stopPropagation(); onToggleLock(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded" title={isLocked ? 'Unlock' : 'Lock'}>{isLocked ? <Lock size={12} /> : <Unlock size={12} />}</button>
//               </div>
//             </div>
//           );
//         })}
//       </div>
//     </div>
//   );
// }

// // ============================================================
// // ONION SKIN (Ghost frames) - FIXED opacity working
// // ============================================================
// function OnionSkin({ keyframes, currentTime, isPlaying, rootPosition, opacity = 0.3 }) {
//   const [ghostFrames, setGhostFrames] = useState([]);
  
//   useEffect(() => {
//     if (!isPlaying && keyframes.length > 0) {
//       let prevKf = null, nextKf = null;
//       for (let i = 0; i < keyframes.length; i++) {
//         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
//         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
//       }
//       const ghosts = [];
//       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, color: '#44ff44' });
//       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, color: '#ffaa44' });
//       setGhostFrames(ghosts);
//     } else setGhostFrames([]);
//   }, [currentTime, keyframes, isPlaying, opacity]);
  
//   if (ghostFrames.length === 0) return null;
  
//   return (
//     <>
//       {ghostFrames.map((ghost, idx) => (
//         <group key={idx}>
//           <CharacterPreview 
//             rotations={ghost.keyframe.joints || {}} 
//             rootPosition={rootPosition} 
//             color={ghost.color} 
//             opacity={ghost.opacity}
//           />
//         </group>
//       ))}
//     </>
//   );
// }

// // ============================================================
// // MAIN MOTION EDITOR
// // ============================================================
// export function MotionEditor({ motion, onSave, onClose }) {
//   const [selectedJoint, setSelectedJoint] = useState(null);
//   const [keyframes, setKeyframes] = useState([]);
//   const [currentTime, setCurrentTime] = useState(0);
//   const [isPlaying, setIsPlaying] = useState(false);
//   const [isRecording, setIsRecording] = useState(false);
//   const [autoKeyframe, setAutoKeyframe] = useState(true);
//   const [duration, setDuration] = useState(3.0);
//   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
//   const [showKeyframeList, setShowKeyframeList] = useState(false);
//   const [transformMode, setTransformMode] = useState('rotate');
//   const [transformSpace, setTransformSpace] = useState('world');
//   const [axisLock, setAxisLock] = useState('none');
//   const [jointVisibility, setJointVisibility] = useState({});
//   const [jointLock, setJointLock] = useState({});
//   const [showOnionSkin, setShowOnionSkin] = useState(true);
//   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
//   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
//   const [cameraLockVertical, setCameraLockVertical] = useState(false);
//   const [snapEnabled, setSnapEnabled] = useState(false);
//   const [snapValue, setSnapValue] = useState(0.1);
//   const [strictMode, setStrictMode] = useState(false);
//   const [strictViolation, setStrictViolation] = useState(null);
//   const [jointRotations, setJointRotations] = useState({});
//   const [rootPosition, setRootPosition] = useState({ x: 0, y: 0, z: 0 });
//   const [characterType, setCharacterType] = useState(() => {
//     const saved = localStorage.getItem('preferredCharacterType');
//     return saved || CHARACTER_TYPES.ADVANCED;
//   });
  
//   const animationRef = useRef();
//   const animationStartTimeRef = useRef(0);
//   const lastKeyframeTimeRef = useRef(0);
//   const commandHistory = useRef(new CommandHistory());
//   const violationTimeoutRef = useRef(null);
//   const isApplyingPoseRef = useRef(false);
//   const currentTransformRef = useRef(null);
  
//   // Load initial rotations
//   useEffect(() => {
//     if (motion?.animation_data?.joints) {
//       const loadedRotations = {};
//       Object.entries(motion.animation_data.joints).forEach(([name, data]) => {
//         if (data.x && data.x.length > 0) loadedRotations[name] = { x: data.x[0][1], y: data.y?.[0]?.[1] || 0, z: data.z?.[0]?.[1] || 0 };
//       });
//       setJointRotations(loadedRotations);
//       if (motion.animation_data.duration) setDuration(motion.animation_data.duration);
//       if (motion.animation_data.rootPosition) setRootPosition(motion.animation_data.rootPosition);
//     }
//     // Clear command history when new motion is loaded
//     commandHistory.current.clear();
//   }, [motion]);
  
//   const handleStrictViolation = useCallback((message) => {
//     setStrictViolation(message);
//     if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
//     violationTimeoutRef.current = setTimeout(() => setStrictViolation(null), 2000);
//   }, []);
  
//   // Handle rotate with undo/redo support
//   const handleRotate = useCallback((jointName, rotation) => {
//     const oldRotation = jointRotations[jointName] || { x: 0, y: 0, z: 0 };
//     const newRotation = { x: rotation.x, y: rotation.y, z: rotation.z };
    
//     // Create and execute command for undo/redo
//     const command = new TransformCommand(
//       jointName, oldRotation, newRotation, null, null,
//       (name, rot) => {
//         setJointRotations(prev => ({ ...prev, [name]: rot }));
//       },
//       null
//     );
//     commandHistory.current.execute(command);
    
//     // Auto-capture keyframe during recording
//     if ((autoKeyframe || isRecording) && !isPlaying && Date.now() - lastKeyframeTimeRef.current > 100) {
//       lastKeyframeTimeRef.current = Date.now();
//       captureKeyframe();
//     }
//   }, [jointRotations, autoKeyframe, isRecording, isPlaying]);
  
//   // Handle translate with undo/redo support
//   const handleTranslate = useCallback((position) => {
//     const oldRootPosition = { ...rootPosition };
//     const newRootPosition = { x: position.x, y: position.y, z: position.z };
    
//     // Create and execute command for undo/redo
//     const command = new TransformCommand(
//       null, null, null, oldRootPosition, newRootPosition,
//       null,
//       (pos) => { setRootPosition(pos); }
//     );
//     commandHistory.current.execute(command);
    
//     // Auto-capture keyframe during recording
//     if ((autoKeyframe || isRecording) && !isPlaying && Date.now() - lastKeyframeTimeRef.current > 100) {
//       lastKeyframeTimeRef.current = Date.now();
//       captureKeyframe();
//     }
//   }, [rootPosition, autoKeyframe, isRecording, isPlaying]);
  
//   const captureKeyframe = useCallback(() => {
//     setKeyframes(prev => {
//       const newKeyframe = { time: currentTime, joints: { ...jointRotations }, rootPosition: { ...rootPosition } };
//       const existingIndex = prev.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
//       let updated = existingIndex !== -1 ? [...prev.slice(0, existingIndex), newKeyframe, ...prev.slice(existingIndex + 1)] : [...prev, newKeyframe];
//       updated.sort((a, b) => a.time - b.time);
//       const btn = document.getElementById('captureBtn');
//       if (btn) { btn.classList.add('bg-green-600'); setTimeout(() => btn.classList.remove('bg-green-600'), 200); }
//       return updated;
//     });
//   }, [currentTime, jointRotations, rootPosition]);
  
//   const applyKeyframePose = useCallback((time) => {
//     if (isApplyingPoseRef.current || keyframes.length === 0) return;
//     isApplyingPoseRef.current = true;
    
//     try {
//       let prevKf = null;
//       let nextKf = null;
      
//       for (let i = 0; i < keyframes.length; i++) {
//         if (keyframes[i].time <= time) prevKf = keyframes[i];
//         if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
//       }
      
//       if (!prevKf) prevKf = keyframes[0];
//       if (!nextKf) nextKf = keyframes[keyframes.length - 1];
      
//       let t = 0;
//       if (prevKf.time !== nextKf.time) {
//         t = (time - prevKf.time) / (nextKf.time - prevKf.time);
//       }
      
//       const newRotations = {};
//       Object.keys(prevKf.joints || {}).forEach(jointName => {
//         if (jointLock[jointName]) return;
//         const prevRot = prevKf.joints[jointName];
//         const nextRot = nextKf.joints[jointName];
//         if (prevRot && nextRot) {
//           newRotations[jointName] = {
//             x: prevRot.x + (nextRot.x - prevRot.x) * t,
//             y: prevRot.y + (nextRot.y - prevRot.y) * t,
//             z: prevRot.z + (nextRot.z - prevRot.z) * t,
//           };
//         } else if (prevRot) {
//           newRotations[jointName] = { ...prevRot };
//         }
//       });
      
//       let newRootPosition = { ...rootPosition };
//       if (prevKf.rootPosition && nextKf.rootPosition) {
//         newRootPosition = {
//           x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * t,
//           y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * t,
//           z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * t,
//         };
//       } else if (prevKf.rootPosition) {
//         newRootPosition = { ...prevKf.rootPosition };
//       } else if (nextKf.rootPosition) {
//         newRootPosition = { ...nextKf.rootPosition };
//       }
      
//       setJointRotations(prev => {
//         let hasChanges = false;
//         Object.keys(newRotations).forEach(name => {
//           const old = prev[name];
//           const newRot = newRotations[name];
//           if (!old || Math.abs(old.x - newRot.x) > 0.001 || 
//               Math.abs(old.y - newRot.y) > 0.001 || 
//               Math.abs(old.z - newRot.z) > 0.001) {
//             hasChanges = true;
//           }
//         });
//         if (!hasChanges && Object.keys(newRotations).length === Object.keys(prev).length) {
//           return prev;
//         }
//         return { ...prev, ...newRotations };
//       });
      
//       setRootPosition(newRootPosition);
      
//     } finally {
//       setTimeout(() => { isApplyingPoseRef.current = false; }, 16);
//     }
//   }, [keyframes, jointLock, rootPosition]);
  
//   // Preview animation
//   useEffect(() => {
//     let frameId = null;
    
//     if (isPlaying && keyframes.length >= 2) {
//       if (animationStartTimeRef.current === 0) {
//         animationStartTimeRef.current = performance.now() / 1000;
//       }
      
//       const animate = () => {
//         const now = performance.now() / 1000;
//         const elapsed = now - animationStartTimeRef.current;
//         let animTime = elapsed % duration;
        
//         setCurrentTime(animTime);
//         applyKeyframePose(animTime);
        
//         if (isPlaying) {
//           frameId = requestAnimationFrame(animate);
//         } else {
//           animationStartTimeRef.current = 0;
//         }
//       };
      
//       frameId = requestAnimationFrame(animate);
      
//       return () => {
//         if (frameId) {
//           cancelAnimationFrame(frameId);
//         }
//       };
//     } else {
//       animationStartTimeRef.current = 0;
//     }
//   }, [isPlaying, keyframes.length, duration, applyKeyframePose]);
  
//   // Recording effect - automatically adds keyframes when recording is enabled
//   useEffect(() => {
//     if (isRecording) {
//       const interval = setInterval(() => {
//         captureKeyframe();
//       }, 100); // Record at 10fps when recording
      
//       return () => clearInterval(interval);
//     }
//   }, [isRecording, captureKeyframe]);
  
//   // Undo/Redo handlers
//   const handleUndo = () => {
//     if (commandHistory.current.undo()) {
//       // Force refresh of rotations and root position from history
//       // The command already updates the state via callbacks
//     }
//   };
  
//   const handleRedo = () => {
//     if (commandHistory.current.redo()) {
//       // Force refresh of rotations and root position from history
//     }
//   };
  
//   const convertToAnimationData = () => {
//     const data = { name: motionName, duration, loop: true, joints: {} };
//     JOINTS.forEach(j => { data.joints[j.name] = { x: [], y: [], z: [] }; });
//     keyframes.forEach(kf => {
//       Object.entries(kf.joints).forEach(([name, rot]) => {
//         if (data.joints[name]) {
//           data.joints[name].x.push([kf.time, rot.x]);
//           data.joints[name].y.push([kf.time, rot.y]);
//           data.joints[name].z.push([kf.time, rot.z]);
//         }
//       });
//     });
//     if (keyframes.some(kf => kf.rootPosition)) data.rootPosition = keyframes[keyframes.length - 1]?.rootPosition || rootPosition;
//     return data;
//   };
  
//   const handleSave = () => {
//     if (keyframes.length === 0) { alert('Please add at least one keyframe before saving'); return; }
//     const animationData = convertToAnimationData();
//     if (!animationData.joints || Object.keys(animationData.joints).length === 0) { alert('No joint data to save'); return; }
//     onSave({ name: motionName, duration, loop: true, animation_data: animationData });
//   };
  
//   const deleteKeyframe = (time) => setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
//   const resetPose = () => { 
//     const command = new TransformCommand(
//       null, null, null, rootPosition, { x: 0, y: 0, z: 0 },
//       null,
//       (pos) => { setRootPosition(pos); }
//     );
//     commandHistory.current.execute(command);
    
//     // Reset all joint rotations
//     Object.keys(jointRotations).forEach(jointName => {
//       const oldRot = jointRotations[jointName];
//       if (oldRot && (oldRot.x !== 0 || oldRot.y !== 0 || oldRot.z !== 0)) {
//         const rotCommand = new TransformCommand(
//           jointName, oldRot, { x: 0, y: 0, z: 0 }, null, null,
//           (name, rot) => { setJointRotations(prev => ({ ...prev, [name]: rot })); },
//           null
//         );
//         commandHistory.current.execute(rotCommand);
//       }
//     });
//   };
  
//   const toggleJointVisibility = (jointName) => setJointVisibility(prev => ({ ...prev, [jointName]: !prev[jointName] }));
//   const toggleJointLock = (jointName) => setJointLock(prev => ({ ...prev, [jointName]: !prev[jointName] }));
  
//   // Keyboard shortcuts
//   useEffect(() => {
//     const handleKeyDown = (e) => {
//       if (e.key === 'g' && !e.ctrlKey) { e.preventDefault(); setTransformMode('translate'); }
//       if (e.key === 'r' && !e.ctrlKey) { e.preventDefault(); setTransformMode('rotate'); }
//       if (e.key === 's' && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); setTransformMode('scale'); }
//       if (e.key === 'k' && !e.ctrlKey) { e.preventDefault(); captureKeyframe(); }
//       if (e.key === ' ' && !e.ctrlKey) { e.preventDefault(); setIsPlaying(!isPlaying); }
//       if (e.ctrlKey && e.key === 'z') { e.preventDefault(); handleUndo(); }
//       if (e.ctrlKey && e.key === 'y') { e.preventDefault(); handleRedo(); }
//     };
//     window.addEventListener('keydown', handleKeyDown);
//     return () => window.removeEventListener('keydown', handleKeyDown);
//   }, [captureKeyframe, isPlaying]);
  
//   return (
//     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
//       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
//         <div className="flex justify-between items-center flex-wrap gap-2">
//           <div className="flex items-center space-x-4">
//             <h2 className="text-xl font-bold">Joint Animation Editor</h2>
//             <input type="text" value={motionName} onChange={(e) => setMotionName(e.target.value)} className="px-3 py-1 bg-gray-700 rounded-lg text-sm" placeholder="Motion name" />
//           </div>
//           <div className="flex space-x-2 flex-wrap gap-1">
//             {/* Character Type */}
//             <div className="flex bg-gray-700 rounded-lg p-1">
//               <button onClick={() => { setCharacterType(CHARACTER_TYPES.CLASSIC); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-600' : ''}`} title="Classic 6-bone figure">🟢 Classic</button>
//               <button onClick={() => { setCharacterType(CHARACTER_TYPES.ADVANCED); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-600' : ''}`} title="Advanced 11-segment figure">🔥 Advanced</button>
//             </div>
//             {/* Transform Mode */}
//             <div className="flex bg-gray-700 rounded-lg p-1">
//               <button onClick={() => setTransformMode('translate')} className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`} title="Move (G)"><Move size={14} /></button>
//               <button onClick={() => setTransformMode('rotate')} className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`} title="Rotate (R)"><RotateCw size={14} /></button>
//               <button onClick={() => setTransformMode('scale')} className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`} title="Scale (S)"><Maximize size={14} /></button>
//             </div>
//             {/* Space toggle */}
//             <button onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')} className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs" title="Toggle World/Local Space"><Globe size={14} /><span>{transformSpace === 'world' ? 'World' : 'Local'}</span></button>
//             {/* Axis Locking */}
//             <div className="flex bg-gray-700 rounded-lg p-1">
//               {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (<button key={lock} onClick={() => setAxisLock(lock)} className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`} title={`Lock ${lock.toUpperCase()} axis`}>{lock === 'none' ? 'None' : lock.toUpperCase()}</button>))}
//             </div>
//             {/* Camera Locks */}
//             <div className="flex bg-gray-700 rounded-lg p-1">
//               <button onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`} title="Lock Horizontal Camera Rotation"><MoveHorizontal size={12} /><LockIcon size={10} /></button>
//               <button onClick={() => setCameraLockVertical(!cameraLockVertical)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`} title="Lock Vertical Camera Rotation"><MoveVertical size={12} /><LockIcon size={10} /></button>
//             </div>
//             {/* Strict Mode */}
//             <button onClick={() => setStrictMode(!strictMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${strictMode ? 'bg-red-600' : 'bg-gray-700'}`} title="Strict Mode: Enforces realistic movement constraints"><AlertTriangle size={12} /><span>Strict</span></button>
//             {/* Snapping */}
//             <button onClick={() => setSnapEnabled(!snapEnabled)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'}`} title="Toggle Snapping"><Target size={14} /><span>Snap</span></button>
//             {snapEnabled && (<select value={snapValue} onChange={(e) => setSnapValue(parseFloat(e.target.value))} className="px-1 py-1 bg-gray-700 rounded text-xs" title="Snap increment"><option value={0.05}>5°</option><option value={0.1}>10°</option><option value={0.25}>25°</option><option value={0.5}>45°</option></select>)}
//             {/* RECORD BUTTON - RESTORED */}
//             <button onClick={() => setIsRecording(!isRecording)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${isRecording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'}`} title="Record Mode: Automatically captures keyframes while you animate"><Radio size={14} /><span>Record</span></button>
//             {/* Auto Keyframe */}
//             <button onClick={() => setAutoKeyframe(!autoKeyframe)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${autoKeyframe ? 'bg-green-600' : 'bg-gray-700'}`} title="Auto Keyframe (automatically captures poses)"><Camera size={14} /><span>Auto Key</span></button>
//             {/* Onion Skin */}
//             <button onClick={() => setShowOnionSkin(!showOnionSkin)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'}`} title="Show Ghost Frames (Onion Skin)"><Sparkles size={14} /><span>Ghost</span></button>
//             {/* Undo/Redo */}
//             <button onClick={handleUndo} disabled={!commandHistory.current.canUndo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Undo (Ctrl+Z)"><Undo size={14} /></button>
//             <button onClick={handleRedo} disabled={!commandHistory.current.canRedo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Redo (Ctrl+Y)"><Redo size={14} /></button>
//             {/* Capture */}
//             <button id="captureBtn" onClick={captureKeyframe} className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs" title="Add Keyframe at current time (K)"><Bone size={14} /><span>Add Key</span></button>
//             {/* Reset */}
//             <button onClick={resetPose} className="px-2 py-1 bg-purple-600 rounded-lg" title="Reset to default pose"><RotateCcw size={14} /></button>
//             {/* Preview */}
//             <button onClick={() => setIsPlaying(!isPlaying)} className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${isPlaying ? 'bg-orange-600' : 'bg-blue-600'}`} title="Play/Preview Animation (Space)">{isPlaying ? <Square size={14} /> : <Play size={14} />}<span>{isPlaying ? 'Stop' : 'Preview'}</span></button>
//             {/* Save */}
//             <button onClick={handleSave} className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1" title="Save Motion"><Save size={14} /><span>Save</span></button>
//             {/* Close */}
//             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg" title="Close Editor">Close</button>
//           </div>
//         </div>
//         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
//           <span>🎯 Keyframes: {keyframes.length}</span>
//           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
//           <span>🦴 Selected Joint: {selectedJoint || 'None'}</span>
//           <span>📍 Root Pos: ({rootPosition.x.toFixed(2)}, {rootPosition.y.toFixed(2)}, {rootPosition.z.toFixed(2)})</span>
//           <span>🔧 Mode: {transformMode}</span>
//           {strictMode && <span className="text-red-400">⚠️ Strict Mode ACTIVE</span>}
//           {cameraLockHorizontal && <span className="text-yellow-400">🔒 H-Locked</span>}
//           {cameraLockVertical && <span className="text-yellow-400">🔒 V-Locked</span>}
//           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
//           {isRecording && <span className="text-red-400 animate-pulse">🔴 RECORDING</span>}
//           {snapEnabled && <span className="text-cyan-400">📐 Snap: {snapValue * 180 / Math.PI}°</span>}
//         </div>
//       </div>
      
//       <div className="flex-1 flex min-h-0">
//         <div className="flex-1 relative">
//           <Canvas shadows>
//             <PerspectiveCamera makeDefault position={[2, 1.5, 3]} />
//             <CustomOrbitControls cameraLockHorizontal={cameraLockHorizontal} cameraLockVertical={cameraLockVertical} />
//             <ambientLight intensity={0.6} />
//             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
//             <pointLight position={[-2, 3, 4]} intensity={0.5} />
//             <gridHelper args={[5, 20, '#3f51b5', '#1a1a2e']} position={[0, -PROPORTIONS.hipsY - 0.2, 0]} />
//             <CharacterPreview rotations={jointRotations} rootPosition={rootPosition} color="#ffaa44" />
//             {showOnionSkin && (<OnionSkin keyframes={keyframes} currentTime={currentTime} isPlaying={isPlaying} rootPosition={rootPosition} opacity={onionSkinOpacity} />)}
//             {JOINTS.map(joint => (<TransformableJoint key={joint.name} joint={joint} rotation={jointRotations[joint.name]} onRotate={handleRotate} onTranslate={joint.name === 'torso' ? handleTranslate : null} selected={selectedJoint === joint.name} onSelect={setSelectedJoint} color={joint.color} transformSpace={transformSpace} axisLock={axisLock} visible={jointVisibility[joint.name] !== false} locked={jointLock[joint.name] === true} snapEnabled={snapEnabled} snapValue={snapValue} strictMode={strictMode} onStrictViolation={handleStrictViolation} rootPosition={rootPosition} allRotations={jointRotations} />))}
//           </Canvas>
          
//           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
//             <p className="font-semibold">💡 Joint Animation System:</p>
//             <p>• Click TORSO → Drag to move entire body</p>
//             <p>• Click other joints → Rotate using gizmo</p>
//             <p>• <kbd className="px-1 bg-gray-700 rounded">G</kbd> Move | <kbd className="px-1 bg-gray-700 rounded">R</kbd> Rotate | <kbd className="px-1 bg-gray-700 rounded">S</kbd> Scale</p>
//             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
//             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
//             <p className="text-green-400 mt-1">✓ ONLY joint rotations are saved - positions computed at runtime!</p>
//             <p className="text-purple-400">🎬 Record Mode: Automatically adds keyframes as you animate</p>
//           </div>
//         </div>
        
//         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
//           <BonePanel selectedJoint={selectedJoint} onSelectJoint={setSelectedJoint} onToggleVisibility={toggleJointVisibility} onToggleLock={toggleJointLock} jointVisibility={jointVisibility} jointLock={jointLock} />
          
//           {showOnionSkin && (<div className="mt-4"><label className="text-xs text-gray-400 mb-1 block">Ghost Opacity: {Math.round(onionSkinOpacity * 100)}%</label><input type="range" min="0.1" max="0.6" step="0.05" value={onionSkinOpacity} onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))} className="w-full" /></div>)}
          
//           <div className="mt-4"><button onClick={() => setShowKeyframeList(!showKeyframeList)} className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"><List size={14} /><span>Keyframes ({keyframes.length})</span></button></div>
          
//           {showKeyframeList && (<div className="mt-2 max-h-32 overflow-y-auto space-y-1 bg-gray-900 rounded-lg p-2">{keyframes.map((kf, idx) => (<div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded"><span>{kf.time.toFixed(2)}s</span><button onClick={() => { setCurrentTime(kf.time); applyKeyframePose(kf.time); }} className="px-2 py-0.5 bg-blue-600 rounded text-xs">Go</button><button onClick={() => deleteKeyframe(kf.time)} className="px-2 py-0.5 bg-red-600 rounded text-xs">Del</button></div>))}</div>)}
          
//           {strictMode && (<div className="mt-4 p-2 bg-red-900/30 border border-red-700 rounded-lg"><p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Mode Limits:</p><p className="text-xs text-gray-400">• Shoulders: ±90°</p><p className="text-xs text-gray-400">• Elbows: ±60°</p><p className="text-xs text-gray-400">• Hips: ±60°</p><p className="text-xs text-gray-400">• Knees: ±45°</p><p className="text-xs text-gray-400">• Head: ±30°</p></div>)}
//         </div>
//       </div>
      
//       <Timeline duration={duration} currentTime={currentTime} keyframes={keyframes} onTimeChange={(time) => { setCurrentTime(time); if (!isPlaying) applyKeyframePose(time); }} onKeyframeAdd={captureKeyframe} onKeyframeDelete={deleteKeyframe} onDurationChange={setDuration} />
//     </div>
//   );
// }








// // // ============================================================
// // // STICK FIGURE STUDIO - COMPLETE MotionEditor.jsx
// // // Fixed preview animation - no more stuck at 0
// // // ============================================================

// // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // import { Canvas } from '@react-three/fiber';
// // import { OrbitControls, TransformControls, PerspectiveCamera, Sphere, Cylinder } from '@react-three/drei';
// // import * as THREE from 'three';
// // import { Timeline } from '../AnimationTimeline/Timeline';
// // import { CHARACTER_TYPES } from '../../constants/characterTypes';
// // import { 
// //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// //   Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
// //   Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
// //   MoveHorizontal, MoveVertical, AlertTriangle, HelpCircle
// // } from 'lucide-react';

// // // ============================================================
// // // PROPORTIONS
// // // ============================================================
// // const H = 0.5;
// // const PROPORTIONS = {
// //   feetY: 0, anklesY: 0.125 * H, kneesY: 0.625 * H, hipsY: 1.25 * H,
// //   waistY: 1.5 * H, shouldersY: 1.25 * H + 1.25 * H * 0.7,
// //   neckY: 2.125 * H, headTopY: 2.5 * H,
// //   footLength: 0.125 * H, lowerLegLength: 0.625 * H, upperLegLength: 0.625 * H,
// //   lowerArmLength: 0.625 * H, upperArmLength: 0.625 * H, torsoLength: 1.25 * H,
// //   neckLength: 0.25 * H, shoulderWidth: 0.1 * H, hipWidth: 0.2 * H,
// //   armThickness: 0.05 * H, legThickness: 0.06 * H, torsoThickness: 0.06 * H,
// //   headRadius: 0.25 * H, jointRadius: 0.05 * H,
// // };

// // // ============================================================
// // // JOINT DEFINITIONS
// // // ============================================================
// // const JOINTS = [
// //   { name: 'torso', parent: null, color: 'rgb(255, 68, 208)', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: true },
// //   { name: 'head', parent: 'torso', color: '#e10e0e', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false },
// //   { name: 'leftShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -1.8, max: 0.8 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false },
// //   { name: 'leftElbow', parent: 'leftShoulder', color: '#63ff44', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false },
// //   { name: 'rightShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -0.8, max: 1.8 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false },
// //   { name: 'rightElbow', parent: 'rightShoulder', color: '#63ff44', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false },
// //   { name: 'leftHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.2, max: 1.0 } }, canTranslate: false },
// //   { name: 'leftKnee', parent: 'leftHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false },
// //   { name: 'rightHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.0, max: 1.2 } }, canTranslate: false },
// //   { name: 'rightKnee', parent: 'rightHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false },
// // ];

// // // ============================================================
// // // COMMAND HISTORY
// // // ============================================================
// // class CommandHistory {
// //   constructor(maxSize = 50) {
// //     this.undoStack = [];
// //     this.redoStack = [];
// //     this.maxSize = maxSize;
// //   }
// //   execute(command) {
// //     command.execute();
// //     this.undoStack.push(command);
// //     this.redoStack = [];
// //     if (this.undoStack.length > this.maxSize) this.undoStack.shift();
// //   }
// //   undo() {
// //     const command = this.undoStack.pop();
// //     if (command) { command.undo(); this.redoStack.push(command); }
// //   }
// //   redo() {
// //     const command = this.redoStack.pop();
// //     if (command) { command.execute(); this.undoStack.push(command); }
// //   }
// //   canUndo() { return this.undoStack.length > 0; }
// //   canRedo() { return this.redoStack.length > 0; }
// // }

// // // ============================================================
// // // SKELETON COMPUTATION
// // // ============================================================
// // function computeSkeletonPose(rotations, rootPosition = { x: 0, y: 0, z: 0 }) {
// //   const r = rotations || {};
// //   const torsoPos = { x: rootPosition.x, y: rootPosition.y + PROPORTIONS.hipsY, z: rootPosition.z };
// //   const headPos = { x: torsoPos.x, y: torsoPos.y + PROPORTIONS.torsoLength, z: torsoPos.z };
  
// //   const leftShoulderPos = { x: torsoPos.x - PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// //   const leftShoulderAngle = r.leftShoulder?.z || 0;
// //   const leftElbowPos = {
// //     x: leftShoulderPos.x - Math.sin(leftShoulderAngle) * PROPORTIONS.upperArmLength,
// //     y: leftShoulderPos.y - Math.cos(leftShoulderAngle) * PROPORTIONS.upperArmLength,
// //     z: leftShoulderPos.z,
// //   };
// //   const leftElbowAngle = leftShoulderAngle + (r.leftElbow?.z || 0);
// //   const leftWristPos = {
// //     x: leftElbowPos.x - Math.sin(leftElbowAngle) * PROPORTIONS.lowerArmLength,
// //     y: leftElbowPos.y - Math.cos(leftElbowAngle) * PROPORTIONS.lowerArmLength,
// //     z: leftElbowPos.z,
// //   };
  
// //   const rightShoulderPos = { x: torsoPos.x + PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// //   const rightShoulderAngle = r.rightShoulder?.z || 0;
// //   const rightElbowPos = {
// //     x: rightShoulderPos.x + Math.sin(rightShoulderAngle) * PROPORTIONS.upperArmLength,
// //     y: rightShoulderPos.y - Math.cos(rightShoulderAngle) * PROPORTIONS.upperArmLength,
// //     z: rightShoulderPos.z,
// //   };
// //   const rightElbowAngle = rightShoulderAngle + (r.rightElbow?.z || 0);
// //   const rightWristPos = {
// //     x: rightElbowPos.x + Math.sin(rightElbowAngle) * PROPORTIONS.lowerArmLength,
// //     y: rightElbowPos.y - Math.cos(rightElbowAngle) * PROPORTIONS.lowerArmLength,
// //     z: rightElbowPos.z,
// //   };
  
// //   const leftHipPos = { x: torsoPos.x - PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// //   const leftHipAngle = r.leftHip?.z || 0;
// //   const leftKneePos = {
// //     x: leftHipPos.x - Math.sin(leftHipAngle) * PROPORTIONS.upperLegLength,
// //     y: leftHipPos.y - Math.cos(leftHipAngle) * PROPORTIONS.upperLegLength,
// //     z: leftHipPos.z,
// //   };
// //   const leftKneeAngle = leftHipAngle + (r.leftKnee?.z || 0);
// //   const leftAnklePos = {
// //     x: leftKneePos.x - Math.sin(leftKneeAngle) * PROPORTIONS.lowerLegLength,
// //     y: leftKneePos.y - Math.cos(leftKneeAngle) * PROPORTIONS.lowerLegLength,
// //     z: leftKneePos.z,
// //   };
// //   const leftAnkleAngle = leftKneeAngle;
// //   const leftToePos = {
// //     x: leftAnklePos.x - Math.sin(leftAnkleAngle) * PROPORTIONS.footLength,
// //     y: leftAnklePos.y - Math.cos(leftAnkleAngle) * PROPORTIONS.footLength,
// //     z: leftAnklePos.z + 0.05,
// //   };
  
// //   const rightHipPos = { x: torsoPos.x + PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// //   const rightHipAngle = r.rightHip?.z || 0;
// //   const rightKneePos = {
// //     x: rightHipPos.x + Math.sin(rightHipAngle) * PROPORTIONS.upperLegLength,
// //     y: rightHipPos.y - Math.cos(rightHipAngle) * PROPORTIONS.upperLegLength,
// //     z: rightHipPos.z,
// //   };
// //   const rightKneeAngle = rightHipAngle + (r.rightKnee?.z || 0);
// //   const rightAnklePos = {
// //     x: rightKneePos.x + Math.sin(rightKneeAngle) * PROPORTIONS.lowerLegLength,
// //     y: rightKneePos.y - Math.cos(rightKneeAngle) * PROPORTIONS.lowerLegLength,
// //     z: rightKneePos.z,
// //   };
// //   const rightAnkleAngle = rightKneeAngle;
// //   const rightToePos = {
// //     x: rightAnklePos.x + Math.sin(rightAnkleAngle) * PROPORTIONS.footLength,
// //     y: rightAnklePos.y - Math.cos(rightAnkleAngle) * PROPORTIONS.footLength,
// //     z: rightAnklePos.z + 0.05,
// //   };
  
// //   return {
// //     torsoPos, headPos,
// //     leftShoulderPos, leftElbowPos, leftWristPos,
// //     rightShoulderPos, rightElbowPos, rightWristPos,
// //     leftHipPos, leftKneePos, leftAnklePos, leftToePos,
// //     rightHipPos, rightKneePos, rightAnklePos, rightToePos,
// //     leftShoulderAngle, leftElbowAngle, rightShoulderAngle, rightElbowAngle,
// //     leftHipAngle, leftKneeAngle, rightHipAngle, rightKneeAngle,
// //   };
// // }

// // // ============================================================
// // // HELPER: Render cylinder between two points
// // // ============================================================
// // function renderBoneBetweenPoints(start, end, radius, boneColor, key) {
// //   if (!start || !end) return null;
// //   const startVec = new THREE.Vector3(start.x, start.y, start.z);
// //   const endVec = new THREE.Vector3(end.x, end.y, end.z);
// //   const direction = new THREE.Vector3().subVectors(endVec, startVec);
// //   const length = direction.length();
// //   if (length < 0.01) return null;
// //   const center = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
// //   const quaternion = new THREE.Quaternion().setFromUnitVectors(
// //     new THREE.Vector3(0, 1, 0),
// //     direction.clone().normalize()
// //   );
// //   return (
// //     <group key={key} position={center} quaternion={quaternion}>
// //       <Cylinder args={[radius, radius, length, 8]}>
// //         <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} />
// //       </Cylinder>
// //     </group>
// //   );
// // }

// // // ============================================================
// // // CHARACTER PREVIEW
// // // ============================================================
// // function CharacterPreview({ rotations, rootPosition, color = '#ffaa44' }) {
// //   const pose = computeSkeletonPose(rotations, rootPosition || { x: 0, y: 0, z: 0 });
  
// //   return (
// //     <group>
// //       {/* Torso */}
// //       {renderBoneBetweenPoints(pose.torsoPos, { x: pose.torsoPos.x, y: pose.torsoPos.y + PROPORTIONS.torsoLength, z: pose.torsoPos.z }, PROPORTIONS.torsoThickness, color, 'torso')}
      
// //       {/* Head */}
// //       <group position={[pose.headPos.x, pose.headPos.y + PROPORTIONS.headRadius, pose.headPos.z]}>
// //         <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
// //           <meshStandardMaterial color={color} roughness={0.2} />
// //         </Sphere>
// //         <Sphere args={[0.04, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// //           <meshStandardMaterial color="white" />
// //         </Sphere>
// //         <Sphere args={[0.04, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// //           <meshStandardMaterial color="white" />
// //         </Sphere>
// //         <Sphere args={[0.025, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// //           <meshStandardMaterial color="black" />
// //         </Sphere>
// //         <Sphere args={[0.025, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// //           <meshStandardMaterial color="black" />
// //         </Sphere>
// //       </group>
      
// //       {/* Left Arm */}
// //       {renderBoneBetweenPoints(pose.leftShoulderPos, pose.leftElbowPos, PROPORTIONS.armThickness, color, 'leftUpperArm')}
// //       {renderBoneBetweenPoints(pose.leftElbowPos, pose.leftWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'leftLowerArm')}
      
// //       {/* Right Arm */}
// //       {renderBoneBetweenPoints(pose.rightShoulderPos, pose.rightElbowPos, PROPORTIONS.armThickness, color, 'rightUpperArm')}
// //       {renderBoneBetweenPoints(pose.rightElbowPos, pose.rightWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'rightLowerArm')}
      
// //       {/* Left Leg */}
// //       {renderBoneBetweenPoints(pose.leftHipPos, pose.leftKneePos, PROPORTIONS.legThickness, color, 'leftUpperLeg')}
// //       {renderBoneBetweenPoints(pose.leftKneePos, pose.leftAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'leftLowerLeg')}
// //       {renderBoneBetweenPoints(pose.leftAnklePos, pose.leftToePos, 0.04, '#ff8844', 'leftFoot')}
      
// //       {/* Right Leg */}
// //       {renderBoneBetweenPoints(pose.rightHipPos, pose.rightKneePos, PROPORTIONS.legThickness, color, 'rightUpperLeg')}
// //       {renderBoneBetweenPoints(pose.rightKneePos, pose.rightAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'rightLowerLeg')}
// //       {renderBoneBetweenPoints(pose.rightAnklePos, pose.rightToePos, 0.04, '#ff8844', 'rightFoot')}
      
// //       {/* Joint spheres */}
// //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftShoulderPos.x, pose.leftShoulderPos.y, pose.leftShoulderPos.z]}><meshStandardMaterial color="#ff8888" roughness={0.3} /></Sphere>
// //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightShoulderPos.x, pose.rightShoulderPos.y, pose.rightShoulderPos.z]}><meshStandardMaterial color="#ff8888" roughness={0.3} /></Sphere>
// //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftElbowPos.x, pose.leftElbowPos.y, pose.leftElbowPos.z]}><meshStandardMaterial color="#ffaa66" roughness={0.3} /></Sphere>
// //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightElbowPos.x, pose.rightElbowPos.y, pose.rightElbowPos.z]}><meshStandardMaterial color="#ffaa66" roughness={0.3} /></Sphere>
// //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftHipPos.x, pose.leftHipPos.y, pose.leftHipPos.z]}><meshStandardMaterial color="#ff8888" roughness={0.3} /></Sphere>
// //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightHipPos.x, pose.rightHipPos.y, pose.rightHipPos.z]}><meshStandardMaterial color="#ff8888" roughness={0.3} /></Sphere>
// //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftKneePos.x, pose.leftKneePos.y, pose.leftKneePos.z]}><meshStandardMaterial color="#ffaa66" roughness={0.3} /></Sphere>
// //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightKneePos.x, pose.rightKneePos.y, pose.rightKneePos.z]}><meshStandardMaterial color="#ffaa66" roughness={0.3} /></Sphere>
// //     </group>
// //   );
// // }

// // // ============================================================
// // // CUSTOM ORBIT CONTROLS
// // // ============================================================
// // function CustomOrbitControls({ cameraLockHorizontal, cameraLockVertical }) {
// //   const controlsRef = useRef();
// //   const lockedAzimuthRef = useRef(null);
// //   const lockedPolarRef = useRef(null);

// //   useEffect(() => {
// //     const controls = controlsRef.current;
// //     if (!controls) return;
// //     if (cameraLockHorizontal) {
// //       if (lockedAzimuthRef.current === null) lockedAzimuthRef.current = controls.getAzimuthalAngle();
// //     } else lockedAzimuthRef.current = null;
// //     if (cameraLockVertical) {
// //       if (lockedPolarRef.current === null) lockedPolarRef.current = controls.getPolarAngle();
// //     } else lockedPolarRef.current = null;
// //     if (lockedAzimuthRef.current !== null) {
// //       controls.minAzimuthAngle = lockedAzimuthRef.current;
// //       controls.maxAzimuthAngle = lockedAzimuthRef.current;
// //     } else {
// //       controls.minAzimuthAngle = -Infinity;
// //       controls.maxAzimuthAngle = Infinity;
// //     }
// //     if (lockedPolarRef.current !== null) {
// //       controls.minPolarAngle = lockedPolarRef.current;
// //       controls.maxPolarAngle = lockedPolarRef.current;
// //     } else {
// //       controls.minPolarAngle = 0;
// //       controls.maxPolarAngle = Math.PI;
// //     }
// //     controls.update();
// //   }, [cameraLockHorizontal, cameraLockVertical]);

// //   return <OrbitControls ref={controlsRef} enablePan enableZoom enableRotate zoomSpeed={1.2} panSpeed={0.8} rotateSpeed={1} />;
// // }

// // // ============================================================
// // // TRANSFORMABLE JOINT
// // // ============================================================
// // function TransformableJoint({ joint, rotation, onRotate, onTranslate, selected, onSelect, color, transformSpace, axisLock, visible, locked, snapEnabled, snapValue, strictMode, onStrictViolation, rootPosition, allRotations }) {
// //   const groupRef = useRef();
// //   const validateRotation = (rot) => {
// //     if (!strictMode || !joint.limits) return rot;
// //     let clamped = { ...rot };
// //     if (joint.limits.z) {
// //       if (rot.z < joint.limits.z.min) clamped.z = joint.limits.z.min;
// //       else if (rot.z > joint.limits.z.max) clamped.z = joint.limits.z.max;
// //     }
// //     if (joint.limits.x) {
// //       if (rot.x < joint.limits.x.min) clamped.x = joint.limits.x.min;
// //       else if (rot.x > joint.limits.x.max) clamped.x = joint.limits.x.max;
// //     }
// //     return clamped;
// //   };
  
// //   const getJointPosition = () => {
// //     const pose = computeSkeletonPose(allRotations || {}, rootPosition || { x: 0, y: 0, z: 0 });
// //     const posMap = { torso: pose.torsoPos, head: pose.headPos, leftShoulder: pose.leftShoulderPos, rightShoulder: pose.rightShoulderPos, leftElbow: pose.leftElbowPos, rightElbow: pose.rightElbowPos, leftHip: pose.leftHipPos, rightHip: pose.rightHipPos, leftKnee: pose.leftKneePos, rightKnee: pose.rightKneePos };
// //     const pos = posMap[joint.name];
// //     return pos ? [pos.x, pos.y, pos.z] : [0, 0, 0];
// //   };
  
// //   const position = getJointPosition();
// //   const currentRot = rotation || { x: 0, y: 0, z: 0 };
  
// //   useEffect(() => {
// //     if (groupRef.current) groupRef.current.rotation.set(currentRot.x, currentRot.y, currentRot.z);
// //   }, [currentRot]);
// //   useEffect(() => {
// //     if (groupRef.current && joint.name === 'torso') groupRef.current.position.set(position[0], position[1], position[2]);
// //   }, [position, joint.name]);
  
// //   if (!visible) return null;
// //   const transformMode = (joint.name === 'torso' && joint.canTranslate) ? 'translate' : 'rotate';
// //   const getAxisVisibility = () => {
// //     switch(axisLock) {
// //       case 'x': return { showX: true, showY: false, showZ: false };
// //       case 'y': return { showX: false, showY: true, showZ: false };
// //       case 'z': return { showX: false, showY: false, showZ: true };
// //       default: return { showX: true, showY: true, showZ: true };
// //     }
// //   };
  
// //   const handleTransformChange = () => {
// //     if (!groupRef.current) return;
// //     if (joint.name === 'torso' && onTranslate) {
// //       const newPos = groupRef.current.position;
// //       onTranslate({ x: newPos.x, y: newPos.y - PROPORTIONS.hipsY, z: newPos.z });
// //     }
// //     let newRot = groupRef.current.rotation;
// //     let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
// //     onRotate(joint.name, validated);
// //   };
  
// //   return (
// //     <>
// //       <group ref={groupRef} position={position} rotation={[currentRot.x, currentRot.y, currentRot.z]}>
// //         <mesh onClick={() => !locked && onSelect(joint.name)}>
// //           <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
// //           <meshStandardMaterial color={locked ? '#666666' : (selected ? '#ff6666' : color)} emissive={selected ? '#ff0000' : '#000000'} emissiveIntensity={selected ? 0.3 : 0} transparent={locked} opacity={locked ? 0.5 : 1} />
// //         </mesh>
// //         {selected && !locked && <mesh><ringGeometry args={[0.22, 0.26, 32]} /><meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} /></mesh>}
// //       </group>
// //       {selected && !locked && groupRef.current && <TransformControls object={groupRef.current} mode={transformMode} space={transformSpace === 'world' ? 'world' : 'local'} size={0.6} {...getAxisVisibility()} onObjectChange={handleTransformChange} />}
// //     </>
// //   );
// // }

// // // ============================================================
// // // BONE PANEL
// // // ============================================================
// // function BonePanel({ selectedJoint, onSelectJoint, onToggleVisibility, onToggleLock, jointVisibility, jointLock }) {
// //   return (
// //     <div className="bg-gray-800 rounded-lg p-3">
// //       <h3 className="text-sm font-semibold mb-2 flex items-center"><Bone size={14} className="mr-2" />Skeleton Joints</h3>
// //       <div className="space-y-1 max-h-48 overflow-y-auto">
// //         {JOINTS.map(joint => {
// //           const isVisible = jointVisibility[joint.name] !== false;
// //           const isLocked = jointLock[joint.name] === true;
// //           const indent = joint.parent ? 20 : 0;
// //           return (
// //             <div key={joint.name} className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${selectedJoint === joint.name ? 'bg-blue-600' : ''}`} onClick={() => onSelectJoint(joint.name)} style={{ marginLeft: indent }}>
// //               <div className="flex items-center space-x-2"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: joint.color }} /><span className="text-xs">{joint.name}</span></div>
// //               <div className="flex space-x-1">
// //                 <button onClick={(e) => { e.stopPropagation(); onToggleVisibility(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded" title={isVisible ? 'Hide' : 'Show'}>{isVisible ? <Eye size={12} /> : <EyeOff size={12} />}</button>
// //                 <button onClick={(e) => { e.stopPropagation(); onToggleLock(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded" title={isLocked ? 'Unlock' : 'Lock'}>{isLocked ? <Lock size={12} /> : <Unlock size={12} />}</button>
// //               </div>
// //             </div>
// //           );
// //         })}
// //       </div>
// //     </div>
// //   );
// // }

// // // ============================================================
// // // ONION SKIN
// // // ============================================================
// // function OnionSkin({ keyframes, currentTime, isPlaying, rootPosition, opacity = 0.3 }) {
// //   const [ghostFrames, setGhostFrames] = useState([]);
// //   useEffect(() => {
// //     if (!isPlaying && keyframes.length > 0) {
// //       let prevKf = null, nextKf = null;
// //       for (let i = 0; i < keyframes.length; i++) {
// //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// //       }
// //       const ghosts = [];
// //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, color: '#44ff44' });
// //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, color: '#ffaa44' });
// //       setGhostFrames(ghosts);
// //     } else setGhostFrames([]);
// //   }, [currentTime, keyframes, isPlaying, opacity]);
// //   if (ghostFrames.length === 0) return null;
// //   return (<>{ghostFrames.map((ghost, idx) => (<group key={idx} opacity={ghost.opacity}><CharacterPreview rotations={ghost.keyframe.joints || {}} rootPosition={rootPosition} color={ghost.color} /></group>))}</>);
// // }

// // // ============================================================
// // // MAIN MOTION EDITOR
// // // ============================================================
// // export function MotionEditor({ motion, onSave, onClose }) {
// //   const [selectedJoint, setSelectedJoint] = useState(null);
// //   const [keyframes, setKeyframes] = useState([]);
// //   const [currentTime, setCurrentTime] = useState(0);
// //   const [isPlaying, setIsPlaying] = useState(false);
// //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// //   const [duration, setDuration] = useState(3.0);
// //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// //   const [transformMode, setTransformMode] = useState('rotate');
// //   const [transformSpace, setTransformSpace] = useState('world');
// //   const [axisLock, setAxisLock] = useState('none');
// //   const [jointVisibility, setJointVisibility] = useState({});
// //   const [jointLock, setJointLock] = useState({});
// //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// //   const [snapEnabled, setSnapEnabled] = useState(false);
// //   const [snapValue, setSnapValue] = useState(0.1);
// //   const [strictMode, setStrictMode] = useState(false);
// //   const [strictViolation, setStrictViolation] = useState(null);
// //   const [jointRotations, setJointRotations] = useState({});
// //   const [rootPosition, setRootPosition] = useState({ x: 0, y: 0, z: 0 });
// //   const [characterType, setCharacterType] = useState(() => {
// //     const saved = localStorage.getItem('preferredCharacterType');
// //     return saved || CHARACTER_TYPES.ADVANCED;
// //   });
  
// //   const animationRef = useRef();
// //   const animationStartTimeRef = useRef(0);
// //   const lastKeyframeTimeRef = useRef(0);
// //   const commandHistory = useRef(new CommandHistory());
// //   const violationTimeoutRef = useRef(null);
// //   const isApplyingPoseRef = useRef(false);
  
// //   // Load initial rotations
// //   useEffect(() => {
// //     if (motion?.animation_data?.joints) {
// //       const loadedRotations = {};
// //       Object.entries(motion.animation_data.joints).forEach(([name, data]) => {
// //         if (data.x && data.x.length > 0) loadedRotations[name] = { x: data.x[0][1], y: data.y?.[0]?.[1] || 0, z: data.z?.[0]?.[1] || 0 };
// //       });
// //       setJointRotations(loadedRotations);
// //       if (motion.animation_data.duration) setDuration(motion.animation_data.duration);
// //       if (motion.animation_data.rootPosition) setRootPosition(motion.animation_data.rootPosition);
// //     }
// //   }, [motion]);
  
// //   const handleStrictViolation = useCallback((message) => {
// //     setStrictViolation(message);
// //     if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
// //     violationTimeoutRef.current = setTimeout(() => setStrictViolation(null), 2000);
// //   }, []);
  
// //   const handleRotate = useCallback((jointName, rotation) => {
// //     setJointRotations(prev => ({ ...prev, [jointName]: { x: rotation.x, y: rotation.y, z: rotation.z } }));
// //     if (autoKeyframe && !isPlaying && Date.now() - lastKeyframeTimeRef.current > 100) {
// //       lastKeyframeTimeRef.current = Date.now();
// //       captureKeyframe();
// //     }
// //   }, [autoKeyframe, isPlaying]);
  
// //   const handleTranslate = useCallback((position) => {
// //     setRootPosition(position);
// //     if (autoKeyframe && !isPlaying && Date.now() - lastKeyframeTimeRef.current > 100) {
// //       lastKeyframeTimeRef.current = Date.now();
// //       captureKeyframe();
// //     }
// //   }, [autoKeyframe, isPlaying]);
  
// //   const captureKeyframe = useCallback(() => {
// //     setKeyframes(prev => {
// //       const newKeyframe = { time: currentTime, joints: { ...jointRotations }, rootPosition: { ...rootPosition } };
// //       const existingIndex = prev.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// //       let updated = existingIndex !== -1 ? [...prev.slice(0, existingIndex), newKeyframe, ...prev.slice(existingIndex + 1)] : [...prev, newKeyframe];
// //       updated.sort((a, b) => a.time - b.time);
// //       const btn = document.getElementById('captureBtn');
// //       if (btn) { btn.classList.add('bg-green-600'); setTimeout(() => btn.classList.remove('bg-green-600'), 200); }
// //       return updated;
// //     });
// //   }, [currentTime, jointRotations, rootPosition]);
  
// //   const applyKeyframePose = useCallback((time) => {
// //     if (isApplyingPoseRef.current || keyframes.length === 0) return;
// //     isApplyingPoseRef.current = true;
    
// //     try {
// //       let prevKf = null;
// //       let nextKf = null;
      
// //       for (let i = 0; i < keyframes.length; i++) {
// //         if (keyframes[i].time <= time) prevKf = keyframes[i];
// //         if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// //       }
      
// //       if (!prevKf) prevKf = keyframes[0];
// //       if (!nextKf) nextKf = keyframes[keyframes.length - 1];
      
// //       let t = 0;
// //       if (prevKf.time !== nextKf.time) {
// //         t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// //       }
      
// //       const newRotations = {};
// //       Object.keys(prevKf.joints || {}).forEach(jointName => {
// //         if (jointLock[jointName]) return;
// //         const prevRot = prevKf.joints[jointName];
// //         const nextRot = nextKf.joints[jointName];
// //         if (prevRot && nextRot) {
// //           newRotations[jointName] = {
// //             x: prevRot.x + (nextRot.x - prevRot.x) * t,
// //             y: prevRot.y + (nextRot.y - prevRot.y) * t,
// //             z: prevRot.z + (nextRot.z - prevRot.z) * t,
// //           };
// //         } else if (prevRot) {
// //           newRotations[jointName] = { ...prevRot };
// //         }
// //       });
      
// //       let newRootPosition = { ...rootPosition };
// //       if (prevKf.rootPosition && nextKf.rootPosition) {
// //         newRootPosition = {
// //           x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * t,
// //           y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * t,
// //           z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * t,
// //         };
// //       } else if (prevKf.rootPosition) {
// //         newRootPosition = { ...prevKf.rootPosition };
// //       } else if (nextKf.rootPosition) {
// //         newRootPosition = { ...nextKf.rootPosition };
// //       }
      
// //       setJointRotations(prev => {
// //         let hasChanges = false;
// //         Object.keys(newRotations).forEach(name => {
// //           const old = prev[name];
// //           const newRot = newRotations[name];
// //           if (!old || Math.abs(old.x - newRot.x) > 0.001 || 
// //               Math.abs(old.y - newRot.y) > 0.001 || 
// //               Math.abs(old.z - newRot.z) > 0.001) {
// //             hasChanges = true;
// //           }
// //         });
// //         if (!hasChanges && Object.keys(newRotations).length === Object.keys(prev).length) {
// //           return prev;
// //         }
// //         return { ...prev, ...newRotations };
// //       });
      
// //       setRootPosition(newRootPosition);
      
// //     } finally {
// //       setTimeout(() => { isApplyingPoseRef.current = false; }, 16);
// //     }
// //   }, [keyframes, jointLock, rootPosition]);
  
// //   // FIXED: Preview animation - properly handles playback
// //   useEffect(() => {
// //     let frameId = null;
    
// //     if (isPlaying && keyframes.length >= 2) {
// //       // Reset start time when playing begins
// //       if (animationStartTimeRef.current === 0) {
// //         animationStartTimeRef.current = performance.now() / 1000;
// //       }
      
// //       const animate = () => {
// //         const now = performance.now() / 1000;
// //         const elapsed = now - animationStartTimeRef.current;
// //         let animTime = elapsed % duration;
        
// //         setCurrentTime(animTime);
// //         applyKeyframePose(animTime);
        
// //         if (isPlaying) {
// //           frameId = requestAnimationFrame(animate);
// //         } else {
// //           // Reset start time when stopped
// //           animationStartTimeRef.current = 0;
// //         }
// //       };
      
// //       frameId = requestAnimationFrame(animate);
      
// //       return () => {
// //         if (frameId) {
// //           cancelAnimationFrame(frameId);
// //         }
// //       };
// //     } else {
// //       // Reset start time when not playing
// //       animationStartTimeRef.current = 0;
// //     }
// //   }, [isPlaying, keyframes.length, duration, applyKeyframePose]); // Remove keyframes from dependencies to prevent restart
  
// //   const convertToAnimationData = () => {
// //     const data = { name: motionName, duration, loop: true, joints: {} };
// //     JOINTS.forEach(j => { data.joints[j.name] = { x: [], y: [], z: [] }; });
// //     keyframes.forEach(kf => {
// //       Object.entries(kf.joints).forEach(([name, rot]) => {
// //         if (data.joints[name]) {
// //           data.joints[name].x.push([kf.time, rot.x]);
// //           data.joints[name].y.push([kf.time, rot.y]);
// //           data.joints[name].z.push([kf.time, rot.z]);
// //         }
// //       });
// //     });
// //     if (keyframes.some(kf => kf.rootPosition)) data.rootPosition = keyframes[keyframes.length - 1]?.rootPosition || rootPosition;
// //     return data;
// //   };
  
// //   const handleSave = () => {
// //     if (keyframes.length === 0) { alert('Please add at least one keyframe before saving'); return; }
// //     const animationData = convertToAnimationData();
// //     if (!animationData.joints || Object.keys(animationData.joints).length === 0) { alert('No joint data to save'); return; }
// //     onSave({ name: motionName, duration, loop: true, animation_data: animationData });
// //   };
  
// //   const deleteKeyframe = (time) => setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// //   const resetPose = () => { setJointRotations({}); setRootPosition({ x: 0, y: 0, z: 0 }); };
// //   const handleUndo = () => commandHistory.current.undo();
// //   const handleRedo = () => commandHistory.current.redo();
// //   const toggleJointVisibility = (jointName) => setJointVisibility(prev => ({ ...prev, [jointName]: !prev[jointName] }));
// //   const toggleJointLock = (jointName) => setJointLock(prev => ({ ...prev, [jointName]: !prev[jointName] }));
  
// //   // Keyboard shortcuts
// //   useEffect(() => {
// //     const handleKeyDown = (e) => {
// //       if (e.key === 'g' && !e.ctrlKey) { e.preventDefault(); setTransformMode('translate'); }
// //       if (e.key === 'r' && !e.ctrlKey) { e.preventDefault(); setTransformMode('rotate'); }
// //       if (e.key === 's' && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); setTransformMode('scale'); }
// //       if (e.key === 'k' && !e.ctrlKey) { e.preventDefault(); captureKeyframe(); }
// //       if (e.key === ' ' && !e.ctrlKey) { e.preventDefault(); setIsPlaying(!isPlaying); }
// //       if (e.ctrlKey && e.key === 'z') { e.preventDefault(); handleUndo(); }
// //       if (e.ctrlKey && e.key === 'y') { e.preventDefault(); handleRedo(); }
// //     };
// //     window.addEventListener('keydown', handleKeyDown);
// //     return () => window.removeEventListener('keydown', handleKeyDown);
// //   }, [captureKeyframe, isPlaying]);
  
// //   return (
// //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// //         <div className="flex justify-between items-center flex-wrap gap-2">
// //           <div className="flex items-center space-x-4">
// //             <h2 className="text-xl font-bold">Joint Animation Editor</h2>
// //             <input type="text" value={motionName} onChange={(e) => setMotionName(e.target.value)} className="px-3 py-1 bg-gray-700 rounded-lg text-sm" placeholder="Motion name" />
// //           </div>
// //           <div className="flex space-x-2 flex-wrap gap-1">
// //             {/* Character Type */}
// //             <div className="flex bg-gray-700 rounded-lg p-1">
// //               <button onClick={() => { setCharacterType(CHARACTER_TYPES.CLASSIC); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-600' : ''}`} title="Classic 6-bone figure">🟢 Classic</button>
// //               <button onClick={() => { setCharacterType(CHARACTER_TYPES.ADVANCED); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-600' : ''}`} title="Advanced 11-segment figure">🔥 Advanced</button>
// //             </div>
// //             {/* Transform Mode */}
// //             <div className="flex bg-gray-700 rounded-lg p-1">
// //               <button onClick={() => setTransformMode('translate')} className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`} title="Move (G)"><Move size={14} /></button>
// //               <button onClick={() => setTransformMode('rotate')} className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`} title="Rotate (R)"><RotateCw size={14} /></button>
// //               <button onClick={() => setTransformMode('scale')} className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`} title="Scale (S)"><Maximize size={14} /></button>
// //             </div>
// //             {/* Space toggle */}
// //             <button onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')} className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs" title="Toggle World/Local Space"><Globe size={14} /><span>{transformSpace === 'world' ? 'World' : 'Local'}</span></button>
// //             {/* Axis Locking */}
// //             <div className="flex bg-gray-700 rounded-lg p-1">
// //               {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (<button key={lock} onClick={() => setAxisLock(lock)} className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`} title={`Lock ${lock.toUpperCase()} axis`}>{lock === 'none' ? 'None' : lock.toUpperCase()}</button>))}
// //             </div>
// //             {/* Camera Locks */}
// //             <div className="flex bg-gray-700 rounded-lg p-1">
// //               <button onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`} title="Lock Horizontal Camera Rotation"><MoveHorizontal size={12} /><LockIcon size={10} /></button>
// //               <button onClick={() => setCameraLockVertical(!cameraLockVertical)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`} title="Lock Vertical Camera Rotation"><MoveVertical size={12} /><LockIcon size={10} /></button>
// //             </div>
// //             {/* Strict Mode */}
// //             <button onClick={() => setStrictMode(!strictMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${strictMode ? 'bg-red-600' : 'bg-gray-700'}`} title="Strict Mode: Enforces realistic movement constraints"><AlertTriangle size={12} /><span>Strict</span></button>
// //             {/* Snapping */}
// //             <button onClick={() => setSnapEnabled(!snapEnabled)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'}`} title="Toggle Snapping"><Target size={14} /><span>Snap</span></button>
// //             {snapEnabled && (<select value={snapValue} onChange={(e) => setSnapValue(parseFloat(e.target.value))} className="px-1 py-1 bg-gray-700 rounded text-xs" title="Snap increment"><option value={0.05}>5°</option><option value={0.1}>10°</option><option value={0.25}>25°</option><option value={0.5}>45°</option></select>)}
// //             {/* Auto Keyframe */}
// //             <button onClick={() => setAutoKeyframe(!autoKeyframe)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${autoKeyframe ? 'bg-green-600' : 'bg-gray-700'}`} title="Auto Keyframe (automatically captures poses)"><Camera size={14} /><span>Auto Key</span></button>
// //             {/* Onion Skin */}
// //             <button onClick={() => setShowOnionSkin(!showOnionSkin)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'}`} title="Show Ghost Frames (Onion Skin)"><Sparkles size={14} /><span>Ghost</span></button>
// //             {/* Undo/Redo */}
// //             <button onClick={handleUndo} disabled={!commandHistory.current.canUndo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Undo (Ctrl+Z)"><Undo size={14} /></button>
// //             <button onClick={handleRedo} disabled={!commandHistory.current.canRedo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Redo (Ctrl+Y)"><Redo size={14} /></button>
// //             {/* Capture */}
// //             <button id="captureBtn" onClick={captureKeyframe} className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs" title="Add Keyframe at current time (K)"><Bone size={14} /><span>Add Key</span></button>
// //             {/* Reset */}
// //             <button onClick={resetPose} className="px-2 py-1 bg-purple-600 rounded-lg" title="Reset to default pose"><RotateCcw size={14} /></button>
// //             {/* Preview */}
// //             <button onClick={() => setIsPlaying(!isPlaying)} className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${isPlaying ? 'bg-orange-600' : 'bg-blue-600'}`} title="Play/Preview Animation (Space)">{isPlaying ? <Square size={14} /> : <Play size={14} />}<span>{isPlaying ? 'Stop' : 'Preview'}</span></button>
// //             {/* Save */}
// //             <button onClick={handleSave} className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1" title="Save Motion"><Save size={14} /><span>Save</span></button>
// //             {/* Close */}
// //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg" title="Close Editor">Close</button>
// //           </div>
// //         </div>
// //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// //           <span>🎯 Keyframes: {keyframes.length}</span>
// //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// //           <span>🦴 Selected Joint: {selectedJoint || 'None'}</span>
// //           <span>📍 Root Pos: ({rootPosition.x.toFixed(2)}, {rootPosition.y.toFixed(2)}, {rootPosition.z.toFixed(2)})</span>
// //           <span>🔧 Mode: {transformMode}</span>
// //           {strictMode && <span className="text-red-400">⚠️ Strict Mode ACTIVE</span>}
// //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 H-Locked</span>}
// //           {cameraLockVertical && <span className="text-yellow-400">🔒 V-Locked</span>}
// //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// //           {snapEnabled && <span className="text-cyan-400">📐 Snap: {snapValue * 180 / Math.PI}°</span>}
// //         </div>
// //       </div>
      
// //       <div className="flex-1 flex min-h-0">
// //         <div className="flex-1 relative">
// //           <Canvas shadows>
// //             <PerspectiveCamera makeDefault position={[2, 1.5, 3]} />
// //             <CustomOrbitControls cameraLockHorizontal={cameraLockHorizontal} cameraLockVertical={cameraLockVertical} />
// //             <ambientLight intensity={0.6} />
// //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
// //             <gridHelper args={[5, 20, '#3f51b5', '#1a1a2e']} position={[0, -PROPORTIONS.hipsY - 0.2, 0]} />
// //             <CharacterPreview rotations={jointRotations} rootPosition={rootPosition} color="#ffaa44" />
// //             {showOnionSkin && (<OnionSkin keyframes={keyframes} currentTime={currentTime} isPlaying={isPlaying} rootPosition={rootPosition} opacity={onionSkinOpacity} />)}
// //             {JOINTS.map(joint => (<TransformableJoint key={joint.name} joint={joint} rotation={jointRotations[joint.name]} onRotate={handleRotate} onTranslate={joint.name === 'torso' ? handleTranslate : null} selected={selectedJoint === joint.name} onSelect={setSelectedJoint} color={joint.color} transformSpace={transformSpace} axisLock={axisLock} visible={jointVisibility[joint.name] !== false} locked={jointLock[joint.name] === true} snapEnabled={snapEnabled} snapValue={snapValue} strictMode={strictMode} onStrictViolation={handleStrictViolation} rootPosition={rootPosition} allRotations={jointRotations} />))}
// //           </Canvas>
          
// //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// //             <p className="font-semibold">💡 Joint Animation System:</p>
// //             <p>• Click TORSO → Drag to move entire body</p>
// //             <p>• Click other joints → Rotate using gizmo</p>
// //             <p>• <kbd className="px-1 bg-gray-700 rounded">G</kbd> Move | <kbd className="px-1 bg-gray-700 rounded">R</kbd> Rotate | <kbd className="px-1 bg-gray-700 rounded">S</kbd> Scale</p>
// //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// //             <p className="text-green-400 mt-1">✓ ONLY joint rotations are saved - positions computed at runtime!</p>
// //           </div>
// //         </div>
        
// //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// //           <BonePanel selectedJoint={selectedJoint} onSelectJoint={setSelectedJoint} onToggleVisibility={toggleJointVisibility} onToggleLock={toggleJointLock} jointVisibility={jointVisibility} jointLock={jointLock} />
          
// //           {showOnionSkin && (<div className="mt-4"><label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label><input type="range" min="0.1" max="0.6" step="0.05" value={onionSkinOpacity} onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))} className="w-full" /></div>)}
          
// //           <div className="mt-4"><button onClick={() => setShowKeyframeList(!showKeyframeList)} className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"><List size={14} /><span>Keyframes ({keyframes.length})</span></button></div>
          
// //           {showKeyframeList && (<div className="mt-2 max-h-32 overflow-y-auto space-y-1 bg-gray-900 rounded-lg p-2">{keyframes.map((kf, idx) => (<div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded"><span>{kf.time.toFixed(2)}s</span><button onClick={() => { setCurrentTime(kf.time); applyKeyframePose(kf.time); }} className="px-2 py-0.5 bg-blue-600 rounded text-xs">Go</button><button onClick={() => deleteKeyframe(kf.time)} className="px-2 py-0.5 bg-red-600 rounded text-xs">Del</button></div>))}</div>)}
          
// //           {strictMode && (<div className="mt-4 p-2 bg-red-900/30 border border-red-700 rounded-lg"><p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Mode Limits:</p><p className="text-xs text-gray-400">• Shoulders: ±90°</p><p className="text-xs text-gray-400">• Elbows: ±60°</p><p className="text-xs text-gray-400">• Hips: ±60°</p><p className="text-xs text-gray-400">• Knees: ±45°</p><p className="text-xs text-gray-400">• Head: ±30°</p></div>)}
// //         </div>
// //       </div>
      
// //       <Timeline duration={duration} currentTime={currentTime} keyframes={keyframes} onTimeChange={(time) => { setCurrentTime(time); if (!isPlaying) applyKeyframePose(time); }} onKeyframeAdd={captureKeyframe} onKeyframeDelete={deleteKeyframe} onDurationChange={setDuration} />
// //     </div>
// //   );
// // }








// // // // ============================================================
// // // // STICK FIGURE STUDIO - COMPLETE MotionEditor.jsx
// // // // Joint-based animation editor with all features restored
// // // // ============================================================

// // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // import { Canvas } from '@react-three/fiber';
// // // import { OrbitControls, TransformControls, PerspectiveCamera, Sphere, Cylinder } from '@react-three/drei';
// // // import * as THREE from 'three';
// // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // import { CHARACTER_TYPES } from '../../constants/characterTypes';
// // // import { 
// // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // //   Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
// // //   Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
// // //   MoveHorizontal, MoveVertical, AlertTriangle, HelpCircle
// // // } from 'lucide-react';

// // // // ============================================================
// // // // PROPORTIONS
// // // // ============================================================
// // // const H = 0.5;
// // // const PROPORTIONS = {
// // //   feetY: 0, anklesY: 0.125 * H, kneesY: 0.625 * H, hipsY: 1.25 * H,
// // //   waistY: 1.5 * H, shouldersY: 1.25 * H + 1.25 * H * 0.7,
// // //   neckY: 2.125 * H, headTopY: 2.5 * H,
// // //   footLength: 0.125 * H, lowerLegLength: 0.625 * H, upperLegLength: 0.625 * H,
// // //   lowerArmLength: 0.625 * H, upperArmLength: 0.625 * H, torsoLength: 1.25 * H,
// // //   neckLength: 0.25 * H, shoulderWidth: 0.1 * H, hipWidth: 0.2 * H,
// // //   armThickness: 0.05 * H, legThickness: 0.06 * H, torsoThickness: 0.06 * H,
// // //   headRadius: 0.25 * H, jointRadius: 0.05 * H,
// // // };

// // // // ============================================================
// // // // JOINT DEFINITIONS
// // // // ============================================================
// // // const JOINTS = [
// // //   { name: 'torso', parent: null, color: 'rgb(255, 68, 208)', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: true },
// // //   { name: 'head', parent: 'torso', color: '#e10e0e', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false },
// // //   { name: 'leftShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -1.8, max: 0.8 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false },
// // //   { name: 'leftElbow', parent: 'leftShoulder', color: '#63ff44', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false },
// // //   { name: 'rightShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -0.8, max: 1.8 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false },
// // //   { name: 'rightElbow', parent: 'rightShoulder', color: '#63ff44', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false },
// // //   { name: 'leftHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.2, max: 1.0 } }, canTranslate: false },
// // //   { name: 'leftKnee', parent: 'leftHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false },
// // //   { name: 'rightHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.0, max: 1.2 } }, canTranslate: false },
// // //   { name: 'rightKnee', parent: 'rightHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false },
// // // ];

// // // // ============================================================
// // // // COMMAND HISTORY
// // // // ============================================================
// // // class CommandHistory {
// // //   constructor(maxSize = 50) {
// // //     this.undoStack = [];
// // //     this.redoStack = [];
// // //     this.maxSize = maxSize;
// // //   }
// // //   execute(command) {
// // //     command.execute();
// // //     this.undoStack.push(command);
// // //     this.redoStack = [];
// // //     if (this.undoStack.length > this.maxSize) this.undoStack.shift();
// // //   }
// // //   undo() {
// // //     const command = this.undoStack.pop();
// // //     if (command) { command.undo(); this.redoStack.push(command); }
// // //   }
// // //   redo() {
// // //     const command = this.redoStack.pop();
// // //     if (command) { command.execute(); this.undoStack.push(command); }
// // //   }
// // //   canUndo() { return this.undoStack.length > 0; }
// // //   canRedo() { return this.redoStack.length > 0; }
// // // }

// // // // ============================================================
// // // // SKELETON COMPUTATION
// // // // ============================================================
// // // function computeSkeletonPose(rotations, rootPosition = { x: 0, y: 0, z: 0 }) {
// // //   const r = rotations || {};
// // //   const torsoPos = { x: rootPosition.x, y: rootPosition.y + PROPORTIONS.hipsY, z: rootPosition.z };
// // //   const headPos = { x: torsoPos.x, y: torsoPos.y + PROPORTIONS.torsoLength, z: torsoPos.z };
  
// // //   const leftShoulderPos = { x: torsoPos.x - PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// // //   const leftShoulderAngle = r.leftShoulder?.z || 0;
// // //   const leftElbowPos = {
// // //     x: leftShoulderPos.x - Math.sin(leftShoulderAngle) * PROPORTIONS.upperArmLength,
// // //     y: leftShoulderPos.y - Math.cos(leftShoulderAngle) * PROPORTIONS.upperArmLength,
// // //     z: leftShoulderPos.z,
// // //   };
// // //   const leftElbowAngle = leftShoulderAngle + (r.leftElbow?.z || 0);
// // //   const leftWristPos = {
// // //     x: leftElbowPos.x - Math.sin(leftElbowAngle) * PROPORTIONS.lowerArmLength,
// // //     y: leftElbowPos.y - Math.cos(leftElbowAngle) * PROPORTIONS.lowerArmLength,
// // //     z: leftElbowPos.z,
// // //   };
  
// // //   const rightShoulderPos = { x: torsoPos.x + PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// // //   const rightShoulderAngle = r.rightShoulder?.z || 0;
// // //   const rightElbowPos = {
// // //     x: rightShoulderPos.x + Math.sin(rightShoulderAngle) * PROPORTIONS.upperArmLength,
// // //     y: rightShoulderPos.y - Math.cos(rightShoulderAngle) * PROPORTIONS.upperArmLength,
// // //     z: rightShoulderPos.z,
// // //   };
// // //   const rightElbowAngle = rightShoulderAngle + (r.rightElbow?.z || 0);
// // //   const rightWristPos = {
// // //     x: rightElbowPos.x + Math.sin(rightElbowAngle) * PROPORTIONS.lowerArmLength,
// // //     y: rightElbowPos.y - Math.cos(rightElbowAngle) * PROPORTIONS.lowerArmLength,
// // //     z: rightElbowPos.z,
// // //   };
  
// // //   const leftHipPos = { x: torsoPos.x - PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// // //   const leftHipAngle = r.leftHip?.z || 0;
// // //   const leftKneePos = {
// // //     x: leftHipPos.x - Math.sin(leftHipAngle) * PROPORTIONS.upperLegLength,
// // //     y: leftHipPos.y - Math.cos(leftHipAngle) * PROPORTIONS.upperLegLength,
// // //     z: leftHipPos.z,
// // //   };
// // //   const leftKneeAngle = leftHipAngle + (r.leftKnee?.z || 0);
// // //   const leftAnklePos = {
// // //     x: leftKneePos.x - Math.sin(leftKneeAngle) * PROPORTIONS.lowerLegLength,
// // //     y: leftKneePos.y - Math.cos(leftKneeAngle) * PROPORTIONS.lowerLegLength,
// // //     z: leftKneePos.z,
// // //   };
// // //   const leftAnkleAngle = leftKneeAngle;
// // //   const leftToePos = {
// // //     x: leftAnklePos.x - Math.sin(leftAnkleAngle) * PROPORTIONS.footLength,
// // //     y: leftAnklePos.y - Math.cos(leftAnkleAngle) * PROPORTIONS.footLength,
// // //     z: leftAnklePos.z + 0.05,
// // //   };
  
// // //   const rightHipPos = { x: torsoPos.x + PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// // //   const rightHipAngle = r.rightHip?.z || 0;
// // //   const rightKneePos = {
// // //     x: rightHipPos.x + Math.sin(rightHipAngle) * PROPORTIONS.upperLegLength,
// // //     y: rightHipPos.y - Math.cos(rightHipAngle) * PROPORTIONS.upperLegLength,
// // //     z: rightHipPos.z,
// // //   };
// // //   const rightKneeAngle = rightHipAngle + (r.rightKnee?.z || 0);
// // //   const rightAnklePos = {
// // //     x: rightKneePos.x + Math.sin(rightKneeAngle) * PROPORTIONS.lowerLegLength,
// // //     y: rightKneePos.y - Math.cos(rightKneeAngle) * PROPORTIONS.lowerLegLength,
// // //     z: rightKneePos.z,
// // //   };
// // //   const rightAnkleAngle = rightKneeAngle;
// // //   const rightToePos = {
// // //     x: rightAnklePos.x + Math.sin(rightAnkleAngle) * PROPORTIONS.footLength,
// // //     y: rightAnklePos.y - Math.cos(rightAnkleAngle) * PROPORTIONS.footLength,
// // //     z: rightAnklePos.z + 0.05,
// // //   };
  
// // //   return {
// // //     torsoPos, headPos,
// // //     leftShoulderPos, leftElbowPos, leftWristPos,
// // //     rightShoulderPos, rightElbowPos, rightWristPos,
// // //     leftHipPos, leftKneePos, leftAnklePos, leftToePos,
// // //     rightHipPos, rightKneePos, rightAnklePos, rightToePos,
// // //     leftShoulderAngle, leftElbowAngle, rightShoulderAngle, rightElbowAngle,
// // //     leftHipAngle, leftKneeAngle, rightHipAngle, rightKneeAngle,
// // //   };
// // // }

// // // // ============================================================
// // // // HELPER: Render cylinder between two points
// // // // ============================================================
// // // function renderBoneBetweenPoints(start, end, radius, boneColor, key) {
// // //   if (!start || !end) return null;
// // //   const startVec = new THREE.Vector3(start.x, start.y, start.z);
// // //   const endVec = new THREE.Vector3(end.x, end.y, end.z);
// // //   const direction = new THREE.Vector3().subVectors(endVec, startVec);
// // //   const length = direction.length();
// // //   if (length < 0.01) return null;
// // //   const center = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
// // //   const quaternion = new THREE.Quaternion().setFromUnitVectors(
// // //     new THREE.Vector3(0, 1, 0),
// // //     direction.clone().normalize()
// // //   );
// // //   return (
// // //     <group key={key} position={center} quaternion={quaternion}>
// // //       <Cylinder args={[radius, radius, length, 8]}>
// // //         <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} />
// // //       </Cylinder>
// // //     </group>
// // //   );
// // // }

// // // // ============================================================
// // // // CHARACTER PREVIEW
// // // // ============================================================
// // // function CharacterPreview({ rotations, rootPosition, color = '#ffaa44' }) {
// // //   const pose = computeSkeletonPose(rotations, rootPosition || { x: 0, y: 0, z: 0 });
  
// // //   return (
// // //     <group>
// // //       {/* Torso */}
// // //       {renderBoneBetweenPoints(pose.torsoPos, { x: pose.torsoPos.x, y: pose.torsoPos.y + PROPORTIONS.torsoLength, z: pose.torsoPos.z }, PROPORTIONS.torsoThickness, color, 'torso')}
      
// // //       {/* Head */}
// // //       <group position={[pose.headPos.x, pose.headPos.y + PROPORTIONS.headRadius, pose.headPos.z]}>
// // //         <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
// // //           <meshStandardMaterial color={color} roughness={0.2} />
// // //         </Sphere>
// // //         <Sphere args={[0.04, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// // //           <meshStandardMaterial color="white" />
// // //         </Sphere>
// // //         <Sphere args={[0.04, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// // //           <meshStandardMaterial color="white" />
// // //         </Sphere>
// // //         <Sphere args={[0.025, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// // //           <meshStandardMaterial color="black" />
// // //         </Sphere>
// // //         <Sphere args={[0.025, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// // //           <meshStandardMaterial color="black" />
// // //         </Sphere>
// // //       </group>
      
// // //       {/* Left Arm */}
// // //       {renderBoneBetweenPoints(pose.leftShoulderPos, pose.leftElbowPos, PROPORTIONS.armThickness, color, 'leftUpperArm')}
// // //       {renderBoneBetweenPoints(pose.leftElbowPos, pose.leftWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'leftLowerArm')}
      
// // //       {/* Right Arm */}
// // //       {renderBoneBetweenPoints(pose.rightShoulderPos, pose.rightElbowPos, PROPORTIONS.armThickness, color, 'rightUpperArm')}
// // //       {renderBoneBetweenPoints(pose.rightElbowPos, pose.rightWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'rightLowerArm')}
      
// // //       {/* Left Leg */}
// // //       {renderBoneBetweenPoints(pose.leftHipPos, pose.leftKneePos, PROPORTIONS.legThickness, color, 'leftUpperLeg')}
// // //       {renderBoneBetweenPoints(pose.leftKneePos, pose.leftAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'leftLowerLeg')}
// // //       {renderBoneBetweenPoints(pose.leftAnklePos, pose.leftToePos, 0.04, '#ff8844', 'leftFoot')}
      
// // //       {/* Right Leg */}
// // //       {renderBoneBetweenPoints(pose.rightHipPos, pose.rightKneePos, PROPORTIONS.legThickness, color, 'rightUpperLeg')}
// // //       {renderBoneBetweenPoints(pose.rightKneePos, pose.rightAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'rightLowerLeg')}
// // //       {renderBoneBetweenPoints(pose.rightAnklePos, pose.rightToePos, 0.04, '#ff8844', 'rightFoot')}
      
// // //       {/* Joint spheres */}
// // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftShoulderPos.x, pose.leftShoulderPos.y, pose.leftShoulderPos.z]}><meshStandardMaterial color="#ff8888" roughness={0.3} /></Sphere>
// // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightShoulderPos.x, pose.rightShoulderPos.y, pose.rightShoulderPos.z]}><meshStandardMaterial color="#ff8888" roughness={0.3} /></Sphere>
// // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftElbowPos.x, pose.leftElbowPos.y, pose.leftElbowPos.z]}><meshStandardMaterial color="#ffaa66" roughness={0.3} /></Sphere>
// // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightElbowPos.x, pose.rightElbowPos.y, pose.rightElbowPos.z]}><meshStandardMaterial color="#ffaa66" roughness={0.3} /></Sphere>
// // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftHipPos.x, pose.leftHipPos.y, pose.leftHipPos.z]}><meshStandardMaterial color="#ff8888" roughness={0.3} /></Sphere>
// // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightHipPos.x, pose.rightHipPos.y, pose.rightHipPos.z]}><meshStandardMaterial color="#ff8888" roughness={0.3} /></Sphere>
// // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.leftKneePos.x, pose.leftKneePos.y, pose.leftKneePos.z]}><meshStandardMaterial color="#ffaa66" roughness={0.3} /></Sphere>
// // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pose.rightKneePos.x, pose.rightKneePos.y, pose.rightKneePos.z]}><meshStandardMaterial color="#ffaa66" roughness={0.3} /></Sphere>
// // //     </group>
// // //   );
// // // }

// // // // ============================================================
// // // // CUSTOM ORBIT CONTROLS
// // // // ============================================================
// // // function CustomOrbitControls({ cameraLockHorizontal, cameraLockVertical }) {
// // //   const controlsRef = useRef();
// // //   const lockedAzimuthRef = useRef(null);
// // //   const lockedPolarRef = useRef(null);

// // //   useEffect(() => {
// // //     const controls = controlsRef.current;
// // //     if (!controls) return;
// // //     if (cameraLockHorizontal) {
// // //       if (lockedAzimuthRef.current === null) lockedAzimuthRef.current = controls.getAzimuthalAngle();
// // //     } else lockedAzimuthRef.current = null;
// // //     if (cameraLockVertical) {
// // //       if (lockedPolarRef.current === null) lockedPolarRef.current = controls.getPolarAngle();
// // //     } else lockedPolarRef.current = null;
// // //     if (lockedAzimuthRef.current !== null) {
// // //       controls.minAzimuthAngle = lockedAzimuthRef.current;
// // //       controls.maxAzimuthAngle = lockedAzimuthRef.current;
// // //     } else {
// // //       controls.minAzimuthAngle = -Infinity;
// // //       controls.maxAzimuthAngle = Infinity;
// // //     }
// // //     if (lockedPolarRef.current !== null) {
// // //       controls.minPolarAngle = lockedPolarRef.current;
// // //       controls.maxPolarAngle = lockedPolarRef.current;
// // //     } else {
// // //       controls.minPolarAngle = 0;
// // //       controls.maxPolarAngle = Math.PI;
// // //     }
// // //     controls.update();
// // //   }, [cameraLockHorizontal, cameraLockVertical]);

// // //   return <OrbitControls ref={controlsRef} enablePan enableZoom enableRotate zoomSpeed={1.2} panSpeed={0.8} rotateSpeed={1} />;
// // // }

// // // // ============================================================
// // // // TRANSFORMABLE JOINT
// // // // ============================================================
// // // function TransformableJoint({ joint, rotation, onRotate, onTranslate, selected, onSelect, color, transformSpace, axisLock, visible, locked, snapEnabled, snapValue, strictMode, onStrictViolation, rootPosition, allRotations }) {
// // //   const groupRef = useRef();
// // //   const validateRotation = (rot) => {
// // //     if (!strictMode || !joint.limits) return rot;
// // //     let clamped = { ...rot };
// // //     if (joint.limits.z) {
// // //       if (rot.z < joint.limits.z.min) clamped.z = joint.limits.z.min;
// // //       else if (rot.z > joint.limits.z.max) clamped.z = joint.limits.z.max;
// // //     }
// // //     if (joint.limits.x) {
// // //       if (rot.x < joint.limits.x.min) clamped.x = joint.limits.x.min;
// // //       else if (rot.x > joint.limits.x.max) clamped.x = joint.limits.x.max;
// // //     }
// // //     return clamped;
// // //   };
  
// // //   const getJointPosition = () => {
// // //     const pose = computeSkeletonPose(allRotations || {}, rootPosition || { x: 0, y: 0, z: 0 });
// // //     const posMap = { torso: pose.torsoPos, head: pose.headPos, leftShoulder: pose.leftShoulderPos, rightShoulder: pose.rightShoulderPos, leftElbow: pose.leftElbowPos, rightElbow: pose.rightElbowPos, leftHip: pose.leftHipPos, rightHip: pose.rightHipPos, leftKnee: pose.leftKneePos, rightKnee: pose.rightKneePos };
// // //     const pos = posMap[joint.name];
// // //     return pos ? [pos.x, pos.y, pos.z] : [0, 0, 0];
// // //   };
  
// // //   const position = getJointPosition();
// // //   const currentRot = rotation || { x: 0, y: 0, z: 0 };
  
// // //   useEffect(() => {
// // //     if (groupRef.current) groupRef.current.rotation.set(currentRot.x, currentRot.y, currentRot.z);
// // //   }, [currentRot]);
// // //   useEffect(() => {
// // //     if (groupRef.current && joint.name === 'torso') groupRef.current.position.set(position[0], position[1], position[2]);
// // //   }, [position, joint.name]);
  
// // //   if (!visible) return null;
// // //   const transformMode = (joint.name === 'torso' && joint.canTranslate) ? 'translate' : 'rotate';
// // //   const getAxisVisibility = () => {
// // //     switch(axisLock) {
// // //       case 'x': return { showX: true, showY: false, showZ: false };
// // //       case 'y': return { showX: false, showY: true, showZ: false };
// // //       case 'z': return { showX: false, showY: false, showZ: true };
// // //       default: return { showX: true, showY: true, showZ: true };
// // //     }
// // //   };
  
// // //   const handleTransformChange = () => {
// // //     if (!groupRef.current) return;
// // //     if (joint.name === 'torso' && onTranslate) {
// // //       const newPos = groupRef.current.position;
// // //       onTranslate({ x: newPos.x, y: newPos.y - PROPORTIONS.hipsY, z: newPos.z });
// // //     }
// // //     let newRot = groupRef.current.rotation;
// // //     let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
// // //     onRotate(joint.name, validated);
// // //   };
  
// // //   return (
// // //     <>
// // //       <group ref={groupRef} position={position} rotation={[currentRot.x, currentRot.y, currentRot.z]}>
// // //         <mesh onClick={() => !locked && onSelect(joint.name)}>
// // //           <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
// // //           <meshStandardMaterial color={locked ? '#666666' : (selected ? '#ff6666' : color)} emissive={selected ? '#ff0000' : '#000000'} emissiveIntensity={selected ? 0.3 : 0} transparent={locked} opacity={locked ? 0.5 : 1} />
// // //         </mesh>
// // //         {selected && !locked && <mesh><ringGeometry args={[0.22, 0.26, 32]} /><meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} /></mesh>}
// // //       </group>
// // //       {selected && !locked && groupRef.current && <TransformControls object={groupRef.current} mode={transformMode} space={transformSpace === 'world' ? 'world' : 'local'} size={0.6} {...getAxisVisibility()} onObjectChange={handleTransformChange} />}
// // //     </>
// // //   );
// // // }

// // // // ============================================================
// // // // BONE PANEL
// // // // ============================================================
// // // function BonePanel({ selectedJoint, onSelectJoint, onToggleVisibility, onToggleLock, jointVisibility, jointLock }) {
// // //   return (
// // //     <div className="bg-gray-800 rounded-lg p-3">
// // //       <h3 className="text-sm font-semibold mb-2 flex items-center"><Bone size={14} className="mr-2" />Skeleton Joints</h3>
// // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // //         {JOINTS.map(joint => {
// // //           const isVisible = jointVisibility[joint.name] !== false;
// // //           const isLocked = jointLock[joint.name] === true;
// // //           const indent = joint.parent ? 20 : 0;
// // //           return (
// // //             <div key={joint.name} className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${selectedJoint === joint.name ? 'bg-blue-600' : ''}`} onClick={() => onSelectJoint(joint.name)} style={{ marginLeft: indent }}>
// // //               <div className="flex items-center space-x-2"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: joint.color }} /><span className="text-xs">{joint.name}</span></div>
// // //               <div className="flex space-x-1">
// // //                 <button onClick={(e) => { e.stopPropagation(); onToggleVisibility(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded" title={isVisible ? 'Hide' : 'Show'}>{isVisible ? <Eye size={12} /> : <EyeOff size={12} />}</button>
// // //                 <button onClick={(e) => { e.stopPropagation(); onToggleLock(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded" title={isLocked ? 'Unlock' : 'Lock'}>{isLocked ? <Lock size={12} /> : <Unlock size={12} />}</button>
// // //               </div>
// // //             </div>
// // //           );
// // //         })}
// // //       </div>
// // //     </div>
// // //   );
// // // }

// // // // ============================================================
// // // // ONION SKIN
// // // // ============================================================
// // // function OnionSkin({ keyframes, currentTime, isPlaying, rootPosition, opacity = 0.3 }) {
// // //   const [ghostFrames, setGhostFrames] = useState([]);
// // //   useEffect(() => {
// // //     if (!isPlaying && keyframes.length > 0) {
// // //       let prevKf = null, nextKf = null;
// // //       for (let i = 0; i < keyframes.length; i++) {
// // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // //       }
// // //       const ghosts = [];
// // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, color: '#44ff44' });
// // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, color: '#ffaa44' });
// // //       setGhostFrames(ghosts);
// // //     } else setGhostFrames([]);
// // //   }, [currentTime, keyframes, isPlaying, opacity]);
// // //   if (ghostFrames.length === 0) return null;
// // //   return (<>{ghostFrames.map((ghost, idx) => (<group key={idx} opacity={ghost.opacity}><CharacterPreview rotations={ghost.keyframe.joints || {}} rootPosition={rootPosition} color={ghost.color} /></group>))}</>);
// // // }

// // // // ============================================================
// // // // MAIN MOTION EDITOR
// // // // ============================================================
// // // export function MotionEditor({ motion, onSave, onClose }) {
// // //   const [selectedJoint, setSelectedJoint] = useState(null);
// // //   const [keyframes, setKeyframes] = useState([]);
// // //   const [currentTime, setCurrentTime] = useState(0);
// // //   const [isPlaying, setIsPlaying] = useState(false);
// // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // //   const [duration, setDuration] = useState(3.0);
// // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // //   const [transformMode, setTransformMode] = useState('rotate');
// // //   const [transformSpace, setTransformSpace] = useState('world');
// // //   const [axisLock, setAxisLock] = useState('none');
// // //   const [jointVisibility, setJointVisibility] = useState({});
// // //   const [jointLock, setJointLock] = useState({});
// // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// // //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// // //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// // //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// // //   const [snapEnabled, setSnapEnabled] = useState(false);
// // //   const [snapValue, setSnapValue] = useState(0.1);
// // //   const [strictMode, setStrictMode] = useState(false);
// // //   const [strictViolation, setStrictViolation] = useState(null);
// // //   const [jointRotations, setJointRotations] = useState({});
// // //   const [rootPosition, setRootPosition] = useState({ x: 0, y: 0, z: 0 });
// // //   const [characterType, setCharacterType] = useState(() => {
// // //     const saved = localStorage.getItem('preferredCharacterType');
// // //     return saved || CHARACTER_TYPES.ADVANCED;
// // //   });
  
// // //   const animationRef = useRef();
// // //   const lastKeyframeTimeRef = useRef(0);
// // //   const commandHistory = useRef(new CommandHistory());
// // //   const violationTimeoutRef = useRef(null);
// // //   const isApplyingPoseRef = useRef(false);
  
// // //   // Load initial rotations
// // //   useEffect(() => {
// // //     if (motion?.animation_data?.joints) {
// // //       const loadedRotations = {};
// // //       Object.entries(motion.animation_data.joints).forEach(([name, data]) => {
// // //         if (data.x && data.x.length > 0) loadedRotations[name] = { x: data.x[0][1], y: data.y?.[0]?.[1] || 0, z: data.z?.[0]?.[1] || 0 };
// // //       });
// // //       setJointRotations(loadedRotations);
// // //       if (motion.animation_data.duration) setDuration(motion.animation_data.duration);
// // //       if (motion.animation_data.rootPosition) setRootPosition(motion.animation_data.rootPosition);
// // //     }
// // //   }, [motion]);
  
// // //   const handleStrictViolation = useCallback((message) => {
// // //     setStrictViolation(message);
// // //     if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
// // //     violationTimeoutRef.current = setTimeout(() => setStrictViolation(null), 2000);
// // //   }, []);
  
// // //   const handleRotate = useCallback((jointName, rotation) => {
// // //     setJointRotations(prev => ({ ...prev, [jointName]: { x: rotation.x, y: rotation.y, z: rotation.z } }));
// // //     if (autoKeyframe && !isPlaying && Date.now() - lastKeyframeTimeRef.current > 100) {
// // //       lastKeyframeTimeRef.current = Date.now();
// // //       captureKeyframe();
// // //     }
// // //   }, [autoKeyframe, isPlaying]);
  
// // //   const handleTranslate = useCallback((position) => {
// // //     setRootPosition(position);
// // //     if (autoKeyframe && !isPlaying && Date.now() - lastKeyframeTimeRef.current > 100) {
// // //       lastKeyframeTimeRef.current = Date.now();
// // //       captureKeyframe();
// // //     }
// // //   }, [autoKeyframe, isPlaying]);
  
// // //   const captureKeyframe = useCallback(() => {
// // //     setKeyframes(prev => {
// // //       const newKeyframe = { time: currentTime, joints: { ...jointRotations }, rootPosition: { ...rootPosition } };
// // //       const existingIndex = prev.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // //       let updated = existingIndex !== -1 ? [...prev.slice(0, existingIndex), newKeyframe, ...prev.slice(existingIndex + 1)] : [...prev, newKeyframe];
// // //       updated.sort((a, b) => a.time - b.time);
// // //       const btn = document.getElementById('captureBtn');
// // //       if (btn) { btn.classList.add('bg-green-600'); setTimeout(() => btn.classList.remove('bg-green-600'), 200); }
// // //       return updated;
// // //     });
// // //   }, [currentTime, jointRotations, rootPosition]);
  
// // //   const sampleKeyframes = (keyframesData, time, dur, loop) => {
// // //     if (!keyframesData || keyframesData.length === 0) return 0;
// // //     if (keyframesData.length === 1) return keyframesData[0][1];
// // //     let animTime = loop && dur > 0 ? time % dur : Math.min(time, dur);
// // //     let prev = keyframesData[0], next = keyframesData[keyframesData.length - 1];
// // //     for (let i = 0; i < keyframesData.length - 1; i++) {
// // //       if (animTime >= keyframesData[i][0] && animTime <= keyframesData[i + 1][0]) {
// // //         prev = keyframesData[i];
// // //         next = keyframesData[i + 1];
// // //         break;
// // //       }
// // //     }
// // //     if (prev[0] === next[0]) return prev[1];
// // //     const t = (animTime - prev[0]) / (next[0] - prev[0]);
// // //     return prev[1] + t * (next[1] - prev[1]);
// // //   };
  
// // //   const applyKeyframePose1 = useCallback((time) => {
// // //     if (isApplyingPoseRef.current || keyframes.length === 0) return;
// // //     isApplyingPoseRef.current = true;
// // //     try {
// // //       let prevKf = null, nextKf = null;
// // //       for (let i = 0; i < keyframes.length; i++) {
// // //         if (keyframes[i].time <= time) prevKf = keyframes[i];
// // //         if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // //       }
// // //       if (!prevKf) prevKf = keyframes[0];
// // //       if (!nextKf) nextKf = keyframes[keyframes.length - 1];
// // //       const t = prevKf.time !== nextKf.time ? (time - prevKf.time) / (nextKf.time - prevKf.time) : 0;
// // //       const newRotations = {};
// // //       Object.keys(prevKf.joints).forEach(jointName => {
// // //         if (jointLock[jointName]) return;
// // //         const prevRot = prevKf.joints[jointName];
// // //         const nextRot = nextKf.joints[jointName];
// // //         if (prevRot && nextRot) newRotations[jointName] = { x: prevRot.x + (nextRot.x - prevRot.x) * t, y: prevRot.y + (nextRot.y - prevRot.y) * t, z: prevRot.z + (nextRot.z - prevRot.z) * t };
// // //         else if (prevRot) newRotations[jointName] = { ...prevRot };
// // //       });
// // //       let newRootPos = { ...rootPosition };
// // //       if (prevKf.rootPosition && nextKf.rootPosition) newRootPos = { x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * t, y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * t, z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * t };
// // //       setJointRotations(prev => ({ ...prev, ...newRotations }));
// // //       setRootPosition(newRootPos);
// // //     } finally { setTimeout(() => { isApplyingPoseRef.current = false; }, 16); }
// // //   }, [keyframes, jointLock, rootPosition]);
// // //   // Replace the applyKeyframePose function in MotionEditor.jsx with this:

// // //   const applyKeyframePose = useCallback((time) => {
// // //     if (isApplyingPoseRef.current || keyframes.length === 0) return;
// // //     isApplyingPoseRef.current = true;
    
// // //     try {
// // //       // Find surrounding keyframes
// // //       let prevKf = null;
// // //       let nextKf = null;
      
// // //       for (let i = 0; i < keyframes.length; i++) {
// // //         if (keyframes[i].time <= time) prevKf = keyframes[i];
// // //         if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // //       }
      
// // //       if (!prevKf) prevKf = keyframes[0];
// // //       if (!nextKf) nextKf = keyframes[keyframes.length - 1];
      
// // //       // Calculate interpolation factor
// // //       let t = 0;
// // //       if (prevKf.time !== nextKf.time) {
// // //         t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// // //       }
      
// // //       // Interpolate joint rotations
// // //       const newRotations = {};
// // //       Object.keys(prevKf.joints || {}).forEach(jointName => {
// // //         if (jointLock[jointName]) return;
// // //         const prevRot = prevKf.joints[jointName];
// // //         const nextRot = nextKf.joints[jointName];
// // //         if (prevRot && nextRot) {
// // //           newRotations[jointName] = {
// // //             x: prevRot.x + (nextRot.x - prevRot.x) * t,
// // //             y: prevRot.y + (nextRot.y - prevRot.y) * t,
// // //             z: prevRot.z + (nextRot.z - prevRot.z) * t,
// // //           };
// // //         } else if (prevRot) {
// // //           newRotations[jointName] = { ...prevRot };
// // //         }
// // //       });
      
// // //       // Interpolate root position (CRITICAL for camera/orbit movement)
// // //       let newRootPosition = { ...rootPosition };
// // //       if (prevKf.rootPosition && nextKf.rootPosition) {
// // //         newRootPosition = {
// // //           x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * t,
// // //           y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * t,
// // //           z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * t,
// // //         };
// // //       } else if (prevKf.rootPosition) {
// // //         newRootPosition = { ...prevKf.rootPosition };
// // //       } else if (nextKf.rootPosition) {
// // //         newRootPosition = { ...nextKf.rootPosition };
// // //       }
      
// // //       // Update state
// // //       setJointRotations(prev => {
// // //         let hasChanges = false;
// // //         Object.keys(newRotations).forEach(name => {
// // //           const old = prev[name];
// // //           const newRot = newRotations[name];
// // //           if (!old || Math.abs(old.x - newRot.x) > 0.001 || 
// // //               Math.abs(old.y - newRot.y) > 0.001 || 
// // //               Math.abs(old.z - newRot.z) > 0.001) {
// // //             hasChanges = true;
// // //           }
// // //         });
// // //         if (!hasChanges && Object.keys(newRotations).length === Object.keys(prev).length) {
// // //           return prev;
// // //         }
// // //         return { ...prev, ...newRotations };
// // //       });
      
// // //       setRootPosition(newRootPosition);
      
// // //     } finally {
// // //       setTimeout(() => { isApplyingPoseRef.current = false; }, 16);
// // //     }
// // //   }, [keyframes, jointLock, rootPosition]);
  
// // //   // Preview animation
// // //   // useEffect(() => {
// // //   //   let frameId = null;
// // //   //   if (isPlaying && keyframes.length >= 2) {
// // //   //     const startTime = performance.now() / 1000;
// // //   //     const animate = () => {
// // //   //       const now = performance.now() / 1000;
// // //   //       const animTime = (now - startTime) % duration;
// // //   //       setCurrentTime(animTime);
// // //   //       applyKeyframePose(animTime);
// // //   //       if (isPlaying) frameId = requestAnimationFrame(animate);
// // //   //     };
// // //   //     frameId = requestAnimationFrame(animate);
// // //   //     return () => { if (frameId) cancelAnimationFrame(frameId); };
// // //   //   }
// // //   // }, [isPlaying, keyframes.length, duration, applyKeyframePose]);
// // //   // Preview animation - FIXED to properly animate
// // //   useEffect(() => {
// // //     let frameId = null;
// // //     let startTime = 0;
// // //     let lastFrameTime = 0;
    
// // //     if (isPlaying && keyframes.length >= 2) {
// // //       startTime = performance.now() / 1000;
// // //       lastFrameTime = startTime;
      
// // //       const animate = () => {
// // //         const now = performance.now() / 1000;
// // //         const elapsed = now - startTime;
// // //         let animTime = elapsed % duration;
        
// // //         setCurrentTime(animTime);
// // //         applyKeyframePose(animTime);
        
// // //         if (isPlaying) {
// // //           frameId = requestAnimationFrame(animate);
// // //         }
// // //       };
      
// // //       frameId = requestAnimationFrame(animate);
      
// // //       return () => {
// // //         if (frameId) {
// // //           cancelAnimationFrame(frameId);
// // //         }
// // //       };
// // //     }
// // //   }, [isPlaying, keyframes.length, duration, applyKeyframePose]);

// // //   const convertToAnimationData = () => {
// // //     const data = { name: motionName, duration, loop: false, joints: {} };
// // //     JOINTS.forEach(j => { data.joints[j.name] = { x: [], y: [], z: [] }; });
// // //     keyframes.forEach(kf => {
// // //       Object.entries(kf.joints).forEach(([name, rot]) => {
// // //         if (data.joints[name]) {
// // //           data.joints[name].x.push([kf.time, rot.x]);
// // //           data.joints[name].y.push([kf.time, rot.y]);
// // //           data.joints[name].z.push([kf.time, rot.z]);
// // //         }
// // //       });
// // //     });
// // //     if (keyframes.some(kf => kf.rootPosition)) data.rootPosition = keyframes[keyframes.length - 1]?.rootPosition || rootPosition;
// // //     return data;
// // //   };
  
// // //   const handleSave = () => {
// // //     if (keyframes.length === 0) { alert('Please add at least one keyframe before saving'); return; }
// // //     const animationData = convertToAnimationData();
// // //     if (!animationData.joints || Object.keys(animationData.joints).length === 0) { alert('No joint data to save'); return; }
// // //     onSave({ name: motionName, duration, loop: true, animation_data: animationData });
// // //   };
  
// // //   const deleteKeyframe = (time) => setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // //   const resetPose = () => { setJointRotations({}); setRootPosition({ x: 0, y: 0, z: 0 }); };
// // //   const handleUndo = () => commandHistory.current.undo();
// // //   const handleRedo = () => commandHistory.current.redo();
// // //   const toggleJointVisibility = (jointName) => setJointVisibility(prev => ({ ...prev, [jointName]: !prev[jointName] }));
// // //   const toggleJointLock = (jointName) => setJointLock(prev => ({ ...prev, [jointName]: !prev[jointName] }));
  
// // //   // Keyboard shortcuts
// // //   useEffect(() => {
// // //     const handleKeyDown = (e) => {
// // //       if (e.key === 'g' && !e.ctrlKey) { e.preventDefault(); setTransformMode('translate'); }
// // //       if (e.key === 'r' && !e.ctrlKey) { e.preventDefault(); setTransformMode('rotate'); }
// // //       if (e.key === 's' && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); setTransformMode('scale'); }
// // //       if (e.key === 'k' && !e.ctrlKey) { e.preventDefault(); captureKeyframe(); }
// // //       if (e.key === ' ' && !e.ctrlKey) { e.preventDefault(); setIsPlaying(!isPlaying); }
// // //       if (e.ctrlKey && e.key === 'z') { e.preventDefault(); handleUndo(); }
// // //       if (e.ctrlKey && e.key === 'y') { e.preventDefault(); handleRedo(); }
// // //     };
// // //     window.addEventListener('keydown', handleKeyDown);
// // //     return () => window.removeEventListener('keydown', handleKeyDown);
// // //   }, [captureKeyframe, isPlaying]);
  
// // //   return (
// // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // //           <div className="flex items-center space-x-4">
// // //             <h2 className="text-xl font-bold">Joint Animation Editor</h2>
// // //             <input type="text" value={motionName} onChange={(e) => setMotionName(e.target.value)} className="px-3 py-1 bg-gray-700 rounded-lg text-sm" placeholder="Motion name" />
// // //           </div>
// // //           <div className="flex space-x-2 flex-wrap gap-1">
// // //             {/* Character Type */}
// // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // //               <button onClick={() => { setCharacterType(CHARACTER_TYPES.CLASSIC); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-600' : ''}`} title="Classic 6-bone figure">🟢 Classic</button>
// // //               <button onClick={() => { setCharacterType(CHARACTER_TYPES.ADVANCED); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-600' : ''}`} title="Advanced 11-segment figure">🔥 Advanced</button>
// // //             </div>
// // //             {/* Transform Mode */}
// // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // //               <button onClick={() => setTransformMode('translate')} className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`} title="Move (G)"><Move size={14} /></button>
// // //               <button onClick={() => setTransformMode('rotate')} className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`} title="Rotate (R)"><RotateCw size={14} /></button>
// // //               <button onClick={() => setTransformMode('scale')} className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`} title="Scale (S)"><Maximize size={14} /></button>
// // //             </div>
// // //             {/* Space toggle */}
// // //             <button onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')} className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs" title="Toggle World/Local Space"><Globe size={14} /><span>{transformSpace === 'world' ? 'World' : 'Local'}</span></button>
// // //             {/* Axis Locking */}
// // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // //               {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (<button key={lock} onClick={() => setAxisLock(lock)} className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`} title={`Lock ${lock.toUpperCase()} axis`}>{lock === 'none' ? 'None' : lock.toUpperCase()}</button>))}
// // //             </div>
// // //             {/* Camera Locks */}
// // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // //               <button onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`} title="Lock Horizontal Camera Rotation"><MoveHorizontal size={12} /><LockIcon size={10} /></button>
// // //               <button onClick={() => setCameraLockVertical(!cameraLockVertical)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`} title="Lock Vertical Camera Rotation"><MoveVertical size={12} /><LockIcon size={10} /></button>
// // //             </div>
// // //             {/* Strict Mode */}
// // //             <button onClick={() => setStrictMode(!strictMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${strictMode ? 'bg-red-600' : 'bg-gray-700'}`} title="Strict Mode: Enforces realistic movement constraints"><AlertTriangle size={12} /><span>Strict</span></button>
// // //             {/* Snapping */}
// // //             <button onClick={() => setSnapEnabled(!snapEnabled)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'}`} title="Toggle Snapping"><Target size={14} /><span>Snap</span></button>
// // //             {snapEnabled && (<select value={snapValue} onChange={(e) => setSnapValue(parseFloat(e.target.value))} className="px-1 py-1 bg-gray-700 rounded text-xs" title="Snap increment"><option value={0.05}>5°</option><option value={0.1}>10°</option><option value={0.25}>25°</option><option value={0.5}>45°</option></select>)}
// // //             {/* Auto Keyframe */}
// // //             <button onClick={() => setAutoKeyframe(!autoKeyframe)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${autoKeyframe ? 'bg-green-600' : 'bg-gray-700'}`} title="Auto Keyframe (automatically captures poses)"><Camera size={14} /><span>Auto Key</span></button>
// // //             {/* Onion Skin */}
// // //             <button onClick={() => setShowOnionSkin(!showOnionSkin)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'}`} title="Show Ghost Frames (Onion Skin)"><Sparkles size={14} /><span>Ghost</span></button>
// // //             {/* Undo/Redo */}
// // //             <button onClick={handleUndo} disabled={!commandHistory.current.canUndo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Undo (Ctrl+Z)"><Undo size={14} /></button>
// // //             <button onClick={handleRedo} disabled={!commandHistory.current.canRedo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Redo (Ctrl+Y)"><Redo size={14} /></button>
// // //             {/* Capture */}
// // //             <button id="captureBtn" onClick={captureKeyframe} className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs" title="Add Keyframe at current time (K)"><Bone size={14} /><span>Add Key</span></button>
// // //             {/* Reset */}
// // //             <button onClick={resetPose} className="px-2 py-1 bg-purple-600 rounded-lg" title="Reset to default pose"><RotateCcw size={14} /></button>
// // //             {/* Preview */}
// // //             <button onClick={() => setIsPlaying(!isPlaying)} className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${isPlaying ? 'bg-orange-600' : 'bg-blue-600'}`} title="Play/Preview Animation (Space)">{isPlaying ? <Square size={14} /> : <Play size={14} />}<span>{isPlaying ? 'Stop' : 'Preview'}</span></button>
// // //             {/* Save */}
// // //             <button onClick={handleSave} className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1" title="Save Motion"><Save size={14} /><span>Save</span></button>
// // //             {/* Close */}
// // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg" title="Close Editor">Close</button>
// // //           </div>
// // //         </div>
// // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // //           <span>🦴 Selected Joint: {selectedJoint || 'None'}</span>
// // //           <span>📍 Root Pos: ({rootPosition.x.toFixed(2)}, {rootPosition.y.toFixed(2)}, {rootPosition.z.toFixed(2)})</span>
// // //           <span>🔧 Mode: {transformMode}</span>
// // //           {strictMode && <span className="text-red-400">⚠️ Strict Mode ACTIVE</span>}
// // //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 H-Locked</span>}
// // //           {cameraLockVertical && <span className="text-yellow-400">🔒 V-Locked</span>}
// // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// // //           {snapEnabled && <span className="text-cyan-400">📐 Snap: {snapValue * 180 / Math.PI}°</span>}
// // //         </div>
// // //       </div>
      
// // //       <div className="flex-1 flex min-h-0">
// // //         <div className="flex-1 relative">
// // //           <Canvas shadows>
// // //             <PerspectiveCamera makeDefault position={[2, 1.5, 3]} />
// // //             <CustomOrbitControls cameraLockHorizontal={cameraLockHorizontal} cameraLockVertical={cameraLockVertical} />
// // //             <ambientLight intensity={0.6} />
// // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
// // //             <gridHelper args={[5, 20, '#3f51b5', '#1a1a2e']} position={[0, -PROPORTIONS.hipsY - 0.2, 0]} />
// // //             <CharacterPreview rotations={jointRotations} rootPosition={rootPosition} color="#ffaa44" />
// // //             {showOnionSkin && (<OnionSkin keyframes={keyframes} currentTime={currentTime} isPlaying={isPlaying} rootPosition={rootPosition} opacity={onionSkinOpacity} />)}
// // //             {JOINTS.map(joint => (<TransformableJoint key={joint.name} joint={joint} rotation={jointRotations[joint.name]} onRotate={handleRotate} onTranslate={joint.name === 'torso' ? handleTranslate : null} selected={selectedJoint === joint.name} onSelect={setSelectedJoint} color={joint.color} transformSpace={transformSpace} axisLock={axisLock} visible={jointVisibility[joint.name] !== false} locked={jointLock[joint.name] === true} snapEnabled={snapEnabled} snapValue={snapValue} strictMode={strictMode} onStrictViolation={handleStrictViolation} rootPosition={rootPosition} allRotations={jointRotations} />))}
// // //           </Canvas>
          
// // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // //             <p className="font-semibold">💡 Joint Animation System:</p>
// // //             <p>• Click TORSO → Drag to move entire body</p>
// // //             <p>• Click other joints → Rotate using gizmo</p>
// // //             <p>• <kbd className="px-1 bg-gray-700 rounded">G</kbd> Move | <kbd className="px-1 bg-gray-700 rounded">R</kbd> Rotate | <kbd className="px-1 bg-gray-700 rounded">S</kbd> Scale</p>
// // //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// // //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// // //             <p className="text-green-400 mt-1">✓ ONLY joint rotations are saved - positions computed at runtime!</p>
// // //           </div>
// // //         </div>
        
// // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // //           <BonePanel selectedJoint={selectedJoint} onSelectJoint={setSelectedJoint} onToggleVisibility={toggleJointVisibility} onToggleLock={toggleJointLock} jointVisibility={jointVisibility} jointLock={jointLock} />
          
// // //           {showOnionSkin && (<div className="mt-4"><label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label><input type="range" min="0.1" max="0.6" step="0.05" value={onionSkinOpacity} onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))} className="w-full" /></div>)}
          
// // //           <div className="mt-4"><button onClick={() => setShowKeyframeList(!showKeyframeList)} className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"><List size={14} /><span>Keyframes ({keyframes.length})</span></button></div>
          
// // //           {showKeyframeList && (<div className="mt-2 max-h-32 overflow-y-auto space-y-1 bg-gray-900 rounded-lg p-2">{keyframes.map((kf, idx) => (<div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded"><span>{kf.time.toFixed(2)}s</span><button onClick={() => { setCurrentTime(kf.time); applyKeyframePose(kf.time); }} className="px-2 py-0.5 bg-blue-600 rounded text-xs">Go</button><button onClick={() => deleteKeyframe(kf.time)} className="px-2 py-0.5 bg-red-600 rounded text-xs">Del</button></div>))}</div>)}
          
// // //           {strictMode && (<div className="mt-4 p-2 bg-red-900/30 border border-red-700 rounded-lg"><p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Mode Limits:</p><p className="text-xs text-gray-400">• Shoulders: ±90°</p><p className="text-xs text-gray-400">• Elbows: ±60°</p><p className="text-xs text-gray-400">• Hips: ±60°</p><p className="text-xs text-gray-400">• Knees: ±45°</p><p className="text-xs text-gray-400">• Head: ±30°</p></div>)}
// // //         </div>
// // //       </div>
      
// // //       <Timeline duration={duration} currentTime={currentTime} keyframes={keyframes} onTimeChange={(time) => { setCurrentTime(time); if (!isPlaying) applyKeyframePose(time); }} onKeyframeAdd={captureKeyframe} onKeyframeDelete={deleteKeyframe} onDurationChange={setDuration} />
// // //     </div>
// // //   );
// // // }








// // // // // ============================================================
// // // // // STICK FIGURE STUDIO - COMPLETE MotionEditor.jsx
// // // // // Joint-based animation editor that stores ONLY rotations
// // // // // Uses shared skeleton solver for consistency with Studio
// // // // // ============================================================

// // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // import { Canvas } from '@react-three/fiber';
// // // // import { OrbitControls, TransformControls, PerspectiveCamera, Sphere, Cylinder } from '@react-three/drei';
// // // // import * as THREE from 'three';
// // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // import { 
// // // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // // //   RotateCw, Lock, Unlock, Eye, EyeOff, Globe, Undo, Redo, 
// // // //   Target, Sparkles, Lock as LockIcon, MoveHorizontal, MoveVertical, AlertTriangle
// // // // } from 'lucide-react';

// // // // // ============================================================
// // // // // SHARED IMPORTS
// // // // // ============================================================
// // // // import { PROPORTIONS } from '../../utils/stickFigureProportions';
// // // // import { computeSkeletonPose } from '../../utils/computeSkeletonPose';
// // // // import { sampleKeyframes } from '../../utils/sampleMotion';

// // // // // ============================================================
// // // // // JOINT DEFINITIONS
// // // // // ============================================================
// // // // const JOINTS = [
// // // //   { name: 'torso', parent: null, color: 'rgb(255, 68, 208)', limits: { z: { min: -0.3, max: 0.3 } }, canTranslate: true },
// // // //   { name: 'head', parent: 'torso', color: '#e10e0e', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } }, canTranslate: false },
// // // //   { name: 'leftShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -1.8, max: 0.8 }, x: { min: -0.5, max: 0.8 } }, canTranslate: false },
// // // //   { name: 'leftElbow', parent: 'leftShoulder', color: '#63ff44', limits: { z: { min: -1.2, max: 0.5 } }, canTranslate: false },
// // // //   { name: 'rightShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -0.8, max: 1.8 }, x: { min: -0.8, max: 0.5 } }, canTranslate: false },
// // // //   { name: 'rightElbow', parent: 'rightShoulder', color: '#63ff44', limits: { z: { min: -0.5, max: 1.2 } }, canTranslate: false },
// // // //   { name: 'leftHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.2, max: 1.0 } }, canTranslate: false },
// // // //   { name: 'leftKnee', parent: 'leftHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false },
// // // //   { name: 'rightHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.0, max: 1.2 } }, canTranslate: false },
// // // //   { name: 'rightKnee', parent: 'rightHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } }, canTranslate: false },
// // // // ];

// // // // // ============================================================
// // // // // COMMAND HISTORY (Undo/Redo)
// // // // // ============================================================
// // // // class CommandHistory {
// // // //   constructor(maxSize = 50) {
// // // //     this.undoStack = [];
// // // //     this.redoStack = [];
// // // //     this.maxSize = maxSize;
// // // //   }
  
// // // //   execute(command) {
// // // //     command.execute();
// // // //     this.undoStack.push(command);
// // // //     this.redoStack = [];
// // // //     if (this.undoStack.length > this.maxSize) this.undoStack.shift();
// // // //   }
  
// // // //   undo() {
// // // //     const command = this.undoStack.pop();
// // // //     if (command) { command.undo(); this.redoStack.push(command); }
// // // //   }
  
// // // //   redo() {
// // // //     const command = this.redoStack.pop();
// // // //     if (command) { command.execute(); this.undoStack.push(command); }
// // // //   }
  
// // // //   canUndo() { return this.undoStack.length > 0; }
// // // //   canRedo() { return this.redoStack.length > 0; }
// // // // }

// // // // class RotationCommand {
// // // //   constructor(jointName, oldRotation, newRotation, onUpdate) {
// // // //     this.jointName = jointName;
// // // //     this.oldRotation = { ...oldRotation };
// // // //     this.newRotation = { ...newRotation };
// // // //     this.onUpdate = onUpdate;
// // // //   }
  
// // // //   execute() {
// // // //     this.onUpdate(this.jointName, this.newRotation);
// // // //   }
  
// // // //   undo() {
// // // //     this.onUpdate(this.jointName, this.oldRotation);
// // // //   }
// // // // }

// // // // // ============================================================
// // // // // CUSTOM ORBIT CONTROLS WITH LOCKS
// // // // // ============================================================
// // // // function CustomOrbitControls({ cameraLockHorizontal, cameraLockVertical }) {
// // // //   const controlsRef = useRef();
// // // //   const lockedAzimuthRef = useRef(null);
// // // //   const lockedPolarRef = useRef(null);

// // // //   useEffect(() => {
// // // //     const controls = controlsRef.current;
// // // //     if (!controls) return;

// // // //     if (cameraLockHorizontal) {
// // // //       if (lockedAzimuthRef.current === null) {
// // // //         lockedAzimuthRef.current = controls.getAzimuthalAngle();
// // // //       }
// // // //     } else {
// // // //       lockedAzimuthRef.current = null;
// // // //     }

// // // //     if (cameraLockVertical) {
// // // //       if (lockedPolarRef.current === null) {
// // // //         lockedPolarRef.current = controls.getPolarAngle();
// // // //       }
// // // //     } else {
// // // //       lockedPolarRef.current = null;
// // // //     }

// // // //     if (lockedAzimuthRef.current !== null) {
// // // //       controls.minAzimuthAngle = lockedAzimuthRef.current;
// // // //       controls.maxAzimuthAngle = lockedAzimuthRef.current;
// // // //     } else {
// // // //       controls.minAzimuthAngle = -Infinity;
// // // //       controls.maxAzimuthAngle = Infinity;
// // // //     }

// // // //     if (lockedPolarRef.current !== null) {
// // // //       controls.minPolarAngle = lockedPolarRef.current;
// // // //       controls.maxPolarAngle = lockedPolarRef.current;
// // // //     } else {
// // // //       controls.minPolarAngle = 0;
// // // //       controls.maxPolarAngle = Math.PI;
// // // //     }

// // // //     controls.update();
// // // //   }, [cameraLockHorizontal, cameraLockVertical]);

// // // //   return (
// // // //     <OrbitControls
// // // //       ref={controlsRef}
// // // //       enablePan
// // // //       enableZoom
// // // //       enableRotate
// // // //       zoomSpeed={1.2}
// // // //       panSpeed={0.8}
// // // //       rotateSpeed={1}
// // // //     />
// // // //   );
// // // // }

// // // // // ============================================================
// // // // // TRANSFORMABLE JOINT COMPONENT (Supports Translate for Torso)
// // // // // ============================================================
// // // // function TransformableJoint({ 
// // // //   joint, rotation, onRotate, onTranslate, selected, onSelect, color, transformSpace, axisLock, 
// // // //   visible, locked, snapEnabled, snapValue, strictMode, onStrictViolation, rootPosition, allRotations 
// // // // }) {
// // // //   const groupRef = useRef();
// // // //   const startRotationRef = useRef(null);
// // // //   const startPositionRef = useRef(null);
  
// // // //   // Get dynamic joint position from shared skeleton computation
// // // //   const getJointPosition = useCallback(() => {
// // // //     const pose = computeSkeletonPose(allRotations || {}, rootPosition || { x: 0, y: 0, z: 0 });
// // // //     const positionMap = {
// // // //       torso: pose.torsoPos,
// // // //       head: pose.headPos,
// // // //       leftShoulder: pose.leftShoulderPos,
// // // //       rightShoulder: pose.rightShoulderPos,
// // // //       leftElbow: pose.leftElbowPos,
// // // //       rightElbow: pose.rightElbowPos,
// // // //       leftHip: pose.leftHipPos,
// // // //       rightHip: pose.rightHipPos,
// // // //       leftKnee: pose.leftKneePos,
// // // //       rightKnee: pose.rightKneePos,
// // // //     };
// // // //     const pos = positionMap[joint.name];
// // // //     return pos ? [pos.x, pos.y, pos.z] : [0, 0, 0];
// // // //   }, [joint.name, allRotations, rootPosition]);
  
// // // //   const validateRotation = useCallback((rot) => {
// // // //     if (!strictMode || !joint.limits) return rot;
// // // //     let clamped = { ...rot };
// // // //     if (joint.limits.z) {
// // // //       if (rot.z < joint.limits.z.min) {
// // // //         clamped.z = joint.limits.z.min;
// // // //         onStrictViolation?.(`${joint.name} rotation limited`);
// // // //       } else if (rot.z > joint.limits.z.max) {
// // // //         clamped.z = joint.limits.z.max;
// // // //         onStrictViolation?.(`${joint.name} rotation limited`);
// // // //       }
// // // //     }
// // // //     if (joint.limits.x) {
// // // //       if (rot.x < joint.limits.x.min) {
// // // //         clamped.x = joint.limits.x.min;
// // // //       } else if (rot.x > joint.limits.x.max) {
// // // //         clamped.x = joint.limits.x.max;
// // // //       }
// // // //     }
// // // //     return clamped;
// // // //   }, [strictMode, joint, onStrictViolation]);
  
// // // //   const applySnapping = useCallback((rot) => {
// // // //     if (!snapEnabled) return rot;
// // // //     const snapRad = snapValue;
// // // //     return {
// // // //       x: Math.round(rot.x / snapRad) * snapRad,
// // // //       y: Math.round(rot.y / snapRad) * snapRad,
// // // //       z: Math.round(rot.z / snapRad) * snapRad,
// // // //     };
// // // //   }, [snapEnabled, snapValue]);
  
// // // //   const handleTransformStart = useCallback(() => {
// // // //     if (groupRef.current) {
// // // //       startRotationRef.current = groupRef.current.rotation.clone();
// // // //       startPositionRef.current = groupRef.current.position.clone();
// // // //     }
// // // //   }, []);
  
// // // //   const handleTransformChange = useCallback(() => {
// // // //     if (!groupRef.current) return;
    
// // // //     // Handle translation for torso
// // // //     if (joint.name === 'torso' && onTranslate) {
// // // //       const newPos = groupRef.current.position;
// // // //       onTranslate({
// // // //         x: newPos.x,
// // // //         y: newPos.y - PROPORTIONS.hipsY, // Adjust for root position storage
// // // //         z: newPos.z,
// // // //       });
// // // //     }
    
// // // //     // Handle rotation for all joints
// // // //     let newRot = groupRef.current.rotation;
// // // //     let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
// // // //     let snapped = applySnapping(validated);
    
// // // //     if (snapped.x !== newRot.x || snapped.z !== newRot.z) {
// // // //       groupRef.current.rotation.set(snapped.x, snapped.y, snapped.z);
// // // //     }
// // // //     onRotate(joint.name, snapped);
// // // //   }, [onRotate, onTranslate, joint, validateRotation, applySnapping]);
  
// // // //   const handleTransformEnd = useCallback(() => {
// // // //     // Optionally capture keyframe at end
// // // //   }, []);
  
// // // //   const getAxisVisibility = () => {
// // // //     switch(axisLock) {
// // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // //       default: return { showX: true, showY: true, showZ: true };
// // // //     }
// // // //   };
  
// // // //   const position = getJointPosition();
// // // //   const currentRot = rotation || { x: 0, y: 0, z: 0 };
  
// // // //   // Update group rotation when parent rotation changes
// // // //   useEffect(() => {
// // // //     if (groupRef.current) {
// // // //       groupRef.current.rotation.set(currentRot.x, currentRot.y, currentRot.z);
// // // //     }
// // // //   }, [currentRot]);
  
// // // //   // Update group position for torso
// // // //   useEffect(() => {
// // // //     if (groupRef.current && joint.name === 'torso') {
// // // //       groupRef.current.position.set(position[0], position[1], position[2]);
// // // //     }
// // // //   }, [position, joint.name]);
  
// // // //   if (!visible) return null;
  
// // // //   // Determine transform mode: translate for torso, rotate for others
// // // //   const transformMode = (joint.name === 'torso' && joint.canTranslate) ? 'translate' : 'rotate';
  
// // // //   return (
// // // //     <>
// // // //       <group ref={groupRef} position={position} rotation={[currentRot.x, currentRot.y, currentRot.z]}>
// // // //         <mesh onClick={() => !locked && onSelect(joint.name)}>
// // // //           <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
// // // //           <meshStandardMaterial 
// // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // //             emissive={selected ? '#ff0000' : '#000000'} 
// // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // //             transparent={locked}
// // // //             opacity={locked ? 0.5 : 1}
// // // //           />
// // // //         </mesh>
// // // //         {selected && !locked && (
// // // //           <mesh>
// // // //             <ringGeometry args={[PROPORTIONS.jointRadius * 1.3, PROPORTIONS.jointRadius * 1.5, 32]} />
// // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // //           </mesh>
// // // //         )}
// // // //       </group>
// // // //       {selected && !locked && groupRef.current && (
// // // //         <TransformControls 
// // // //           object={groupRef.current} 
// // // //           mode={transformMode}
// // // //           space={transformSpace === 'world' ? 'world' : 'local'} 
// // // //           size={0.6} 
// // // //           {...getAxisVisibility()} 
// // // //           onMouseDown={handleTransformStart}
// // // //           onObjectChange={handleTransformChange}
// // // //           onMouseUp={handleTransformEnd}
// // // //         />
// // // //       )}
// // // //     </>
// // // //   );
// // // // }

// // // // // ============================================================
// // // // // BONE HIERARCHY PANEL
// // // // // ============================================================
// // // // function BonePanel({ selectedJoint, onSelectJoint, onToggleVisibility, onToggleLock, jointVisibility, jointLock }) {
// // // //   return (
// // // //     <div className="bg-gray-800 rounded-lg p-3">
// // // //       <h3 className="text-sm font-semibold mb-2 flex items-center">
// // // //         <Bone size={14} className="mr-2" />
// // // //         Joint Hierarchy
// // // //       </h3>
// // // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // // //         {JOINTS.map(joint => {
// // // //           const isVisible = jointVisibility[joint.name] !== false;
// // // //           const isLocked = jointLock[joint.name] === true;
// // // //           const indent = joint.parent ? 20 : 0;
          
// // // //           return (
// // // //             <div 
// // // //               key={joint.name}
// // // //               className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${
// // // //                 selectedJoint === joint.name ? 'bg-blue-600' : ''
// // // //               }`}
// // // //               onClick={() => onSelectJoint(joint.name)}
// // // //               style={{ marginLeft: indent }}
// // // //             >
// // // //               <div className="flex items-center space-x-2">
// // // //                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: joint.color }} />
// // // //                 <span className="text-xs">{joint.name}</span>
// // // //               </div>
// // // //               <div className="flex space-x-1">
// // // //                 <button
// // // //                   onClick={(e) => { e.stopPropagation(); onToggleVisibility(joint.name); }}
// // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // //                   title={isVisible ? 'Hide' : 'Show'}
// // // //                 >
// // // //                   {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
// // // //                 </button>
// // // //                 <button
// // // //                   onClick={(e) => { e.stopPropagation(); onToggleLock(joint.name); }}
// // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // //                   title={isLocked ? 'Unlock' : 'Lock'}
// // // //                 >
// // // //                   {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
// // // //                 </button>
// // // //               </div>
// // // //             </div>
// // // //           );
// // // //         })}
// // // //       </div>
// // // //     </div>
// // // //   );
// // // // }

// // // // // ============================================================
// // // // // ONION SKIN (Ghost frames)
// // // // // ============================================================
// // // // function OnionSkin({ keyframes, currentTime, isPlaying, rootPosition, opacity = 0.3 }) {
// // // //   const [ghostFrames, setGhostFrames] = useState([]);
  
// // // //   useEffect(() => {
// // // //     if (!isPlaying && keyframes.length > 0) {
// // // //       let prevKf = null;
// // // //       let nextKf = null;
      
// // // //       for (let i = 0; i < keyframes.length; i++) {
// // // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // // //       }
      
// // // //       const ghosts = [];
// // // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, color: '#44ff44' });
// // // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, color: '#ffaa44' });
      
// // // //       setGhostFrames(ghosts);
// // // //     } else {
// // // //       setGhostFrames([]);
// // // //     }
// // // //   }, [currentTime, keyframes, isPlaying, opacity]);
  
// // // //   if (ghostFrames.length === 0) return null;
  
// // // //   return (
// // // //     <>
// // // //       {ghostFrames.map((ghost, idx) => {
// // // //         // Compute pose for ghost using shared solver
// // // //         const ghostPose = computeSkeletonPose(ghost.keyframe.joints || {}, rootPosition || { x: 0, y: 0, z: 0 });
// // // //         const ghostAngles = ghost.keyframe.joints || {};
        
// // // //         return (
// // // //           <group key={idx} opacity={ghost.opacity}>
// // // //             {/* Simplified ghost representation */}
// // // //             <CharacterPreviewSimple pose={ghostPose} rotations={ghostAngles} color={ghost.color} opacity={ghost.opacity} />
// // // //           </group>
// // // //         );
// // // //       })}
// // // //     </>
// // // //   );
// // // // }

// // // // // ============================================================
// // // // // SIMPLE CHARACTER PREVIEW (Uses shared skeleton computation)
// // // // // ============================================================
// // // // function CharacterPreviewSimple({ pose, rotations, color = '#ffaa44', opacity = 0.3 }) {
// // // //   const renderBone = (start, end, radius, boneColor) => {
// // // //     if (!start || !end) return null;
// // // //     const startVec = new THREE.Vector3(start.x, start.y, start.z);
// // // //     const endVec = new THREE.Vector3(end.x, end.y, end.z);
// // // //     const direction = new THREE.Vector3().subVectors(endVec, startVec);
// // // //     const length = direction.length();
// // // //     if (length < 0.01) return null;
// // // //     const center = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
// // // //     const quaternion = new THREE.Quaternion().setFromUnitVectors(
// // // //       new THREE.Vector3(0, 1, 0),
// // // //       direction.clone().normalize()
// // // //     );
// // // //     return (
// // // //       <group position={center} quaternion={quaternion}>
// // // //         <Cylinder args={[radius, radius, length, 8]}>
// // // //           <meshStandardMaterial color={boneColor} transparent opacity={opacity} roughness={0.4} metalness={0.1} />
// // // //         </Cylinder>
// // // //       </group>
// // // //     );
// // // //   };
  
// // // //   return (
// // // //     <group>
// // // //       {/* Torso */}
// // // //       {renderBone(pose.torsoPos, { x: pose.torsoPos.x, y: pose.torsoPos.y + PROPORTIONS.torsoLength, z: pose.torsoPos.z }, PROPORTIONS.torsoThickness, color)}
      
// // // //       {/* Head */}
// // // //       <group position={[pose.headPos.x, pose.headPos.y + PROPORTIONS.headRadius, pose.headPos.z]}>
// // // //         <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
// // // //           <meshStandardMaterial color={color} transparent opacity={opacity} roughness={0.2} />
// // // //         </Sphere>
// // // //       </group>
      
// // // //       {/* Left Arm */}
// // // //       {renderBone(pose.leftShoulderPos, pose.leftElbowPos, PROPORTIONS.armThickness, color)}
// // // //       {renderBone(pose.leftElbowPos, pose.leftWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944')}
      
// // // //       {/* Right Arm */}
// // // //       {renderBone(pose.rightShoulderPos, pose.rightElbowPos, PROPORTIONS.armThickness, color)}
// // // //       {renderBone(pose.rightElbowPos, pose.rightWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944')}
      
// // // //       {/* Left Leg */}
// // // //       {renderBone(pose.leftHipPos, pose.leftKneePos, PROPORTIONS.legThickness, color)}
// // // //       {renderBone(pose.leftKneePos, pose.leftAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944')}
// // // //       {renderBone(pose.leftAnklePos, pose.leftToePos, 0.04, '#ff8844')}
      
// // // //       {/* Right Leg */}
// // // //       {renderBone(pose.rightHipPos, pose.rightKneePos, PROPORTIONS.legThickness, color)}
// // // //       {renderBone(pose.rightKneePos, pose.rightAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944')}
// // // //       {renderBone(pose.rightAnklePos, pose.rightToePos, 0.04, '#ff8844')}
// // // //     </group>
// // // //   );
// // // // }

// // // // // ============================================================
// // // // // VISUAL CHARACTER PREVIEW (Uses shared skeleton computation)
// // // // // ============================================================
// // // // function CharacterPreview({ rotations, rootPosition, color = '#ffaa44' }) {
// // // //   const pose = computeSkeletonPose(rotations, rootPosition || { x: 0, y: 0, z: 0 });
  
// // // //   const renderBone = (start, end, radius, boneColor, key) => {
// // // //     if (!start || !end) return null;
// // // //     const startVec = new THREE.Vector3(start.x, start.y, start.z);
// // // //     const endVec = new THREE.Vector3(end.x, end.y, end.z);
// // // //     const direction = new THREE.Vector3().subVectors(endVec, startVec);
// // // //     const length = direction.length();
// // // //     if (length < 0.01) return null;
// // // //     const center = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
// // // //     const quaternion = new THREE.Quaternion().setFromUnitVectors(
// // // //       new THREE.Vector3(0, 1, 0),
// // // //       direction.clone().normalize()
// // // //     );
// // // //     return (
// // // //       <group key={key} position={center} quaternion={quaternion}>
// // // //         <Cylinder args={[radius, radius, length, 8]}>
// // // //           <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} />
// // // //         </Cylinder>
// // // //       </group>
// // // //     );
// // // //   };
  
// // // //   return (
// // // //     <group>
// // // //       {/* Torso */}
// // // //       {renderBone(pose.torsoPos, { x: pose.torsoPos.x, y: pose.torsoPos.y + PROPORTIONS.torsoLength, z: pose.torsoPos.z }, PROPORTIONS.torsoThickness, color, 'torso')}
      
// // // //       {/* Head */}
// // // //       <group position={[pose.headPos.x, pose.headPos.y + PROPORTIONS.headRadius, pose.headPos.z]}>
// // // //         <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
// // // //           <meshStandardMaterial color={color} roughness={0.2} />
// // // //         </Sphere>
// // // //         <Sphere args={[0.04, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// // // //           <meshStandardMaterial color="white" />
// // // //         </Sphere>
// // // //         <Sphere args={[0.04, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// // // //           <meshStandardMaterial color="white" />
// // // //         </Sphere>
// // // //         <Sphere args={[0.025, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// // // //           <meshStandardMaterial color="black" />
// // // //         </Sphere>
// // // //         <Sphere args={[0.025, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// // // //           <meshStandardMaterial color="black" />
// // // //         </Sphere>
// // // //       </group>
      
// // // //       {/* Left Arm */}
// // // //       {renderBone(pose.leftShoulderPos, pose.leftElbowPos, PROPORTIONS.armThickness, color, 'leftUpperArm')}
// // // //       {renderBone(pose.leftElbowPos, pose.leftWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'leftLowerArm')}
      
// // // //       {/* Right Arm */}
// // // //       {renderBone(pose.rightShoulderPos, pose.rightElbowPos, PROPORTIONS.armThickness, color, 'rightUpperArm')}
// // // //       {renderBone(pose.rightElbowPos, pose.rightWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'rightLowerArm')}
      
// // // //       {/* Left Leg */}
// // // //       {renderBone(pose.leftHipPos, pose.leftKneePos, PROPORTIONS.legThickness, color, 'leftUpperLeg')}
// // // //       {renderBone(pose.leftKneePos, pose.leftAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'leftLowerLeg')}
// // // //       {renderBone(pose.leftAnklePos, pose.leftToePos, 0.04, '#ff8844', 'leftFoot')}
      
// // // //       {/* Right Leg */}
// // // //       {renderBone(pose.rightHipPos, pose.rightKneePos, PROPORTIONS.legThickness, color, 'rightUpperLeg')}
// // // //       {renderBone(pose.rightKneePos, pose.rightAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'rightLowerLeg')}
// // // //       {renderBone(pose.rightAnklePos, pose.rightToePos, 0.04, '#ff8844', 'rightFoot')}
// // // //     </group>
// // // //   );
// // // // }

// // // // // ============================================================
// // // // // MAIN MOTION EDITOR COMPONENT
// // // // // ============================================================
// // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // //   const [selectedJoint, setSelectedJoint] = useState(null);
// // // //   const [keyframes, setKeyframes] = useState([]);
// // // //   const [currentTime, setCurrentTime] = useState(0);
// // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // // //   const [duration, setDuration] = useState(3.0);
// // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // //   const [transformSpace, setTransformSpace] = useState('world');
// // // //   const [axisLock, setAxisLock] = useState('none');
// // // //   const [jointVisibility, setJointVisibility] = useState({});
// // // //   const [jointLock, setJointLock] = useState({});
// // // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// // // //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// // // //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// // // //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// // // //   const [snapEnabled, setSnapEnabled] = useState(false);
// // // //   const [snapValue, setSnapValue] = useState(0.1);
// // // //   const [strictMode, setStrictMode] = useState(false);
// // // //   const [strictViolation, setStrictViolation] = useState(null);
// // // //   const [jointRotations, setJointRotations] = useState({});
// // // //   const [rootPosition, setRootPosition] = useState({ x: 0, y: 0, z: 0 });
// // // //   const [isDraggingRoot, setIsDraggingRoot] = useState(false);
  
// // // //   const animationRef = useRef();
// // // //   const lastKeyframeTimeRef = useRef(0);
// // // //   const commandHistory = useRef(new CommandHistory());
// // // //   const violationTimeoutRef = useRef(null);
// // // //   const rootDragStartRef = useRef(null);
// // // //   const isApplyingPoseRef = useRef(false);
  
// // // //   // Load initial rotations from motion if provided
// // // //   useEffect(() => {
// // // //     if (motion?.animation_data?.joints) {
// // // //       const loadedRotations = {};
// // // //       Object.entries(motion.animation_data.joints).forEach(([name, data]) => {
// // // //         if (data.x && data.x.length > 0) {
// // // //           loadedRotations[name] = { x: data.x[0][1], y: data.y?.[0]?.[1] || 0, z: data.z?.[0]?.[1] || 0 };
// // // //         }
// // // //       });
// // // //       setJointRotations(loadedRotations);
// // // //       if (motion.animation_data.duration) setDuration(motion.animation_data.duration);
// // // //       if (motion.animation_data.rootPosition) setRootPosition(motion.animation_data.rootPosition);
// // // //     }
// // // //   }, [motion]);
  
// // // //   const handleStrictViolation = useCallback((message) => {
// // // //     setStrictViolation(message);
// // // //     if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
// // // //     violationTimeoutRef.current = setTimeout(() => setStrictViolation(null), 2000);
// // // //   }, []);
  
// // // //   const handleRotate = useCallback((jointName, rotation) => {
// // // //     setJointRotations(prev => ({ ...prev, [jointName]: { x: rotation.x, y: rotation.y, z: rotation.z } }));
    
// // // //     if (autoKeyframe && !isPlaying) {
// // // //       const now = Date.now();
// // // //       if (now - lastKeyframeTimeRef.current > 100) {
// // // //         lastKeyframeTimeRef.current = now;
// // // //         captureKeyframe();
// // // //       }
// // // //     }
// // // //   }, [autoKeyframe, isPlaying]);
  
// // // //   const handleTranslate = useCallback((position) => {
// // // //     setRootPosition(position);
    
// // // //     if (autoKeyframe && !isPlaying) {
// // // //       const now = Date.now();
// // // //       if (now - lastKeyframeTimeRef.current > 100) {
// // // //         lastKeyframeTimeRef.current = now;
// // // //         captureKeyframe();
// // // //       }
// // // //     }
// // // //   }, [autoKeyframe, isPlaying]);
  
// // // //   const captureKeyframe = useCallback(() => {
// // // //     setKeyframes(prev => {
// // // //       const newKeyframe = {
// // // //         time: currentTime,
// // // //         joints: { ...jointRotations },
// // // //         rootPosition: { ...rootPosition }
// // // //       };

// // // //       const existingIndex = prev.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // //       let updated;

// // // //       if (existingIndex !== -1) {
// // // //         updated = [...prev];
// // // //         updated[existingIndex] = newKeyframe;
// // // //       } else {
// // // //         updated = [...prev, newKeyframe];
// // // //       }

// // // //       updated.sort((a, b) => a.time - b.time);

// // // //       const btn = document.getElementById('captureBtn');
// // // //       if (btn) {
// // // //         btn.classList.add('bg-green-600');
// // // //         setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // //       }

// // // //       return updated;
// // // //     });
// // // //   }, [currentTime, jointRotations, rootPosition]);
  
// // // //   const applyKeyframePose = useCallback((time) => {
// // // //     if (isApplyingPoseRef.current) return;
// // // //     if (keyframes.length === 0) return;
    
// // // //     isApplyingPoseRef.current = true;
    
// // // //     try {
// // // //       let prevKf = null;
// // // //       let nextKf = null;
      
// // // //       for (let i = 0; i < keyframes.length; i++) {
// // // //         if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // //         if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // //       }
// // // //       if (!prevKf) prevKf = keyframes[0];
// // // //       if (!nextKf) nextKf = keyframes[keyframes.length - 1];
      
// // // //       let t = 0;
// // // //       if (prevKf.time !== nextKf.time) t = (time - prevKf.time) / (nextKf.time - prevKf.time);
      
// // // //       const newRotations = {};
// // // //       Object.keys(prevKf.joints).forEach(jointName => {
// // // //         if (jointLock[jointName]) return;
// // // //         const prevRot = prevKf.joints[jointName];
// // // //         const nextRot = nextKf.joints[jointName];
// // // //         if (prevRot && nextRot) {
// // // //           newRotations[jointName] = {
// // // //             x: prevRot.x + (nextRot.x - prevRot.x) * t,
// // // //             y: prevRot.y + (nextRot.y - prevRot.y) * t,
// // // //             z: prevRot.z + (nextRot.z - prevRot.z) * t,
// // // //           };
// // // //         } else if (prevRot) {
// // // //           newRotations[jointName] = { ...prevRot };
// // // //         }
// // // //       });
      
// // // //       // Interpolate root position
// // // //       let newRootPosition = { ...rootPosition };
// // // //       if (prevKf.rootPosition && nextKf.rootPosition) {
// // // //         newRootPosition = {
// // // //           x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * t,
// // // //           y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * t,
// // // //           z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * t,
// // // //         };
// // // //       }
      
// // // //       setJointRotations(prev => {
// // // //         let hasChanges = false;
// // // //         Object.keys(newRotations).forEach(name => {
// // // //           const old = prev[name];
// // // //           const newRot = newRotations[name];
// // // //           if (!old || Math.abs(old.x - newRot.x) > 0.001 || Math.abs(old.y - newRot.y) > 0.001 || Math.abs(old.z - newRot.z) > 0.001) {
// // // //             hasChanges = true;
// // // //           }
// // // //         });
// // // //         if (!hasChanges && Object.keys(newRotations).length === Object.keys(prev).length) {
// // // //           return prev;
// // // //         }
// // // //         return { ...prev, ...newRotations };
// // // //       });
      
// // // //       setRootPosition(prev => {
// // // //         if (Math.abs(prev.x - newRootPosition.x) < 0.001 && 
// // // //             Math.abs(prev.y - newRootPosition.y) < 0.001 && 
// // // //             Math.abs(prev.z - newRootPosition.z) < 0.001) {
// // // //           return prev;
// // // //         }
// // // //         return newRootPosition;
// // // //       });
// // // //     } finally {
// // // //       setTimeout(() => { isApplyingPoseRef.current = false; }, 16);
// // // //     }
// // // //   }, [keyframes, jointLock, rootPosition]);

// // // //   // Preview animation
// // // //   useEffect(() => {
// // // //     let animationFrameId = null;
// // // //     let startTime = 0;
    
// // // //     if (isPlaying && keyframes.length >= 2) {
// // // //       startTime = performance.now() / 1000;
      
// // // //       const animate = () => {
// // // //         const now = performance.now() / 1000;
// // // //         const elapsed = now - startTime;
// // // //         let animTime = elapsed % duration;
// // // //         setCurrentTime(animTime);
// // // //         applyKeyframePose(animTime);
        
// // // //         if (isPlaying) {
// // // //           animationFrameId = requestAnimationFrame(animate);
// // // //         }
// // // //       };
      
// // // //       animationFrameId = requestAnimationFrame(animate);
      
// // // //       return () => {
// // // //         if (animationFrameId) {
// // // //           cancelAnimationFrame(animationFrameId);
// // // //         }
// // // //       };
// // // //     }
// // // //   }, [isPlaying, keyframes.length, duration, applyKeyframePose]);
  
// // // //   const convertToAnimationData = () => {
// // // //     const data = { name: motionName, duration, loop: false, joints: {} };
// // // //     JOINTS.forEach(j => { data.joints[j.name] = { x: [], y: [], z: [] }; });
// // // //     keyframes.forEach(kf => {
// // // //       Object.entries(kf.joints).forEach(([name, rot]) => {
// // // //         if (data.joints[name]) {
// // // //           data.joints[name].x.push([kf.time, rot.x]);
// // // //           data.joints[name].y.push([kf.time, rot.y]);
// // // //           data.joints[name].z.push([kf.time, rot.z]);
// // // //         }
// // // //       });
// // // //     });
// // // //     // Add root position if any keyframes have it
// // // //     if (keyframes.some(kf => kf.rootPosition)) {
// // // //       data.rootPosition = keyframes[keyframes.length - 1]?.rootPosition || rootPosition;
// // // //     }
// // // //     return data;
// // // //   };
  
// // // //   const handleSave = () => {
// // // //     if (keyframes.length === 0) { 
// // // //       alert('Please add at least one keyframe before saving'); 
// // // //       return; 
// // // //     }
// // // //     const animationData = convertToAnimationData();
// // // //     if (!animationData.joints || Object.keys(animationData.joints).length === 0) {
// // // //       alert('No joint data to save');
// // // //       return;
// // // //     }
// // // //     onSave({ name: motionName, duration, loop: false, animation_data: animationData });
// // // //   };
  
// // // //   const deleteKeyframe = (time) => { setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05)); };
// // // //   const resetPose = () => {
// // // //     setJointRotations({});
// // // //     setRootPosition({ x: 0, y: 0, z: 0 });
// // // //   };
// // // //   const handleUndo = () => commandHistory.current.undo();
// // // //   const handleRedo = () => commandHistory.current.redo();
  
// // // //   const toggleJointVisibility = (jointName) => { setJointVisibility(prev => ({ ...prev, [jointName]: !prev[jointName] })); };
// // // //   const toggleJointLock = (jointName) => { setJointLock(prev => ({ ...prev, [jointName]: !prev[jointName] })); };
  
// // // //   // Keyboard shortcuts
// // // //   useEffect(() => {
// // // //     const handleKeyDown = (e) => {
// // // //       if (e.key === 'k' && !e.ctrlKey) { e.preventDefault(); captureKeyframe(); }
// // // //       if (e.key === ' ' && !e.ctrlKey) { e.preventDefault(); setIsPlaying(!isPlaying); }
// // // //       if (e.ctrlKey && e.key === 'z') { e.preventDefault(); handleUndo(); }
// // // //       if (e.ctrlKey && e.key === 'y') { e.preventDefault(); handleRedo(); }
// // // //     };
// // // //     window.addEventListener('keydown', handleKeyDown);
// // // //     return () => window.removeEventListener('keydown', handleKeyDown);
// // // //   }, [captureKeyframe, isPlaying]);
  
// // // //   return (
// // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // //       {/* Header */}
// // // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // //           <div className="flex items-center space-x-4">
// // // //             <h2 className="text-xl font-bold">Joint Animation Editor</h2>
// // // //             <input type="text" value={motionName} onChange={(e) => setMotionName(e.target.value)} className="px-3 py-1 bg-gray-700 rounded-lg text-sm" placeholder="Motion name" />
// // // //           </div>
// // // //           <div className="flex space-x-2 flex-wrap gap-1">
// // // //             <button onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')} className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs"><Globe size={14} /><span>{transformSpace}</span></button>
// // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // //               {['none', 'x', 'y', 'z'].map(lock => (<button key={lock} onClick={() => setAxisLock(lock)} className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}>{lock.toUpperCase()}</button>))}
// // // //             </div>
// // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // //               <button onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`}><MoveHorizontal size={12} /><LockIcon size={10} /></button>
// // // //               <button onClick={() => setCameraLockVertical(!cameraLockVertical)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`}><MoveVertical size={12} /><LockIcon size={10} /></button>
// // // //             </div>
// // // //             <button onClick={() => setStrictMode(!strictMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${strictMode ? 'bg-red-600' : 'bg-gray-700'}`}><AlertTriangle size={12} /><span>Strict</span></button>
// // // //             <button onClick={() => setSnapEnabled(!snapEnabled)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'}`}><Target size={14} /><span>Snap</span></button>
// // // //             {snapEnabled && (<select value={snapValue} onChange={(e) => setSnapValue(parseFloat(e.target.value))} className="px-1 py-1 bg-gray-700 rounded text-xs"><option value={0.05}>5°</option><option value={0.1}>10°</option><option value={0.25}>25°</option><option value={0.5}>45°</option></select>)}
// // // //             <button onClick={() => setAutoKeyframe(!autoKeyframe)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${autoKeyframe ? 'bg-green-600' : 'bg-gray-700'}`}><Camera size={14} /><span>Auto Key</span></button>
// // // //             <button onClick={() => setShowOnionSkin(!showOnionSkin)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'}`}><Sparkles size={14} /><span>Ghost</span></button>
// // // //             <button onClick={handleUndo} disabled={!commandHistory.current.canUndo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"><Undo size={14} /></button>
// // // //             <button onClick={handleRedo} disabled={!commandHistory.current.canRedo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"><Redo size={14} /></button>
// // // //             <button id="captureBtn" onClick={captureKeyframe} className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs"><Bone size={14} /><span>Add Key</span></button>
// // // //             <button onClick={resetPose} className="px-2 py-1 bg-purple-600 rounded-lg"><RotateCcw size={14} /></button>
// // // //             <button onClick={() => setIsPlaying(!isPlaying)} className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${isPlaying ? 'bg-orange-600' : 'bg-blue-600'}`}>{isPlaying ? <Square size={14} /> : <Play size={14} />}<span>{isPlaying ? 'Stop' : 'Preview'}</span></button>
// // // //             <button onClick={handleSave} className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"><Save size={14} /><span>Save</span></button>
// // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">Close</button>
// // // //           </div>
// // // //         </div>
// // // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // //           <span>🦴 Selected Joint: {selectedJoint || 'None'}</span>
// // // //           <span>📍 Root Pos: ({rootPosition.x.toFixed(2)}, {rootPosition.y.toFixed(2)}, {rootPosition.z.toFixed(2)})</span>
// // // //           <span>🔧 Mode: {selectedJoint === 'torso' ? 'translate' : 'rotate'}</span>
// // // //           {strictMode && <span className="text-red-400">⚠️ Strict Mode ACTIVE</span>}
// // // //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 H-Locked</span>}
// // // //           {cameraLockVertical && <span className="text-yellow-400">🔒 V-Locked</span>}
// // // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// // // //           {strictViolation && <span className="text-red-400 animate-pulse">⚠️ {strictViolation}</span>}
// // // //         </div>
// // // //       </div>
      
// // // //       {/* Main content */}
// // // //       <div className="flex-1 flex min-h-0">
// // // //         {/* 3D Viewport */}
// // // //         <div className="flex-1 relative">
// // // //           <Canvas shadows>
// // // //             <PerspectiveCamera makeDefault position={[2, 1.5, 3]} />
// // // //             <CustomOrbitControls cameraLockHorizontal={cameraLockHorizontal} cameraLockVertical={cameraLockVertical} />
// // // //             <ambientLight intensity={0.6} />
// // // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
// // // //             <gridHelper args={[5, 20, '#3f51b5', '#1a1a2e']} position={[0, -PROPORTIONS.hipsY - 0.2, 0]} />
            
// // // //             {/* Visual character preview */}
// // // //             <CharacterPreview rotations={jointRotations} rootPosition={rootPosition} color="#ffaa44" />
            
// // // //             {/* Onion skin ghosts */}
// // // //             {showOnionSkin && (<OnionSkin keyframes={keyframes} currentTime={currentTime} isPlaying={isPlaying} rootPosition={rootPosition} opacity={onionSkinOpacity} />)}
            
// // // //             {/* Transformable joints */}
// // // //             {JOINTS.map(joint => (
// // // //               <TransformableJoint
// // // //                 key={joint.name}
// // // //                 joint={joint}
// // // //                 rotation={jointRotations[joint.name]}
// // // //                 onRotate={handleRotate}
// // // //                 onTranslate={joint.name === 'torso' ? handleTranslate : null}
// // // //                 selected={selectedJoint === joint.name}
// // // //                 onSelect={setSelectedJoint}
// // // //                 color={joint.color}
// // // //                 transformSpace={transformSpace}
// // // //                 axisLock={axisLock}
// // // //                 visible={jointVisibility[joint.name] !== false}
// // // //                 locked={jointLock[joint.name] === true}
// // // //                 snapEnabled={snapEnabled}
// // // //                 snapValue={snapValue}
// // // //                 strictMode={strictMode}
// // // //                 onStrictViolation={handleStrictViolation}
// // // //                 rootPosition={rootPosition}
// // // //                 allRotations={jointRotations}
// // // //               />
// // // //             ))}
// // // //           </Canvas>
          
// // // //           {/* Instructions */}
// // // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // // //             <p className="font-semibold">💡 Joint Animation System:</p>
// // // //             <p>• Select TORSO → Drag to move entire body</p>
// // // //             <p>• Select other joints → Rotate using gizmo</p>
// // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// // // //             <p>• Lower limbs AUTOMATICALLY follow upper limbs</p>
// // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// // // //             <p className="text-green-400 mt-1">✓ ONLY joint rotations are saved - positions computed at runtime!</p>
// // // //           </div>
// // // //         </div>
        
// // // //         {/* Right Panel */}
// // // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // // //           <BonePanel
// // // //             selectedJoint={selectedJoint}
// // // //             onSelectJoint={setSelectedJoint}
// // // //             onToggleVisibility={toggleJointVisibility}
// // // //             onToggleLock={toggleJointLock}
// // // //             jointVisibility={jointVisibility}
// // // //             jointLock={jointLock}
// // // //           />
          
// // // //           {showOnionSkin && (
// // // //             <div className="mt-4">
// // // //               <label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label>
// // // //               <input type="range" min="0.1" max="0.6" step="0.05" value={onionSkinOpacity} onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))} className="w-full" />
// // // //             </div>
// // // //           )}
          
// // // //           <div className="mt-4">
// // // //             <button onClick={() => setShowKeyframeList(!showKeyframeList)} className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2">
// // // //               <List size={14} />
// // // //               <span>Keyframes ({keyframes.length})</span>
// // // //             </button>
// // // //           </div>
          
// // // //           {strictMode && (
// // // //             <div className="mt-4 p-2 bg-red-900/30 border border-red-700 rounded-lg">
// // // //               <p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Mode Limits:</p>
// // // //               <p className="text-xs text-gray-400">• Shoulders: ±90°</p>
// // // //               <p className="text-xs text-gray-400">• Elbows: ±60°</p>
// // // //               <p className="text-xs text-gray-400">• Hips: ±60°</p>
// // // //               <p className="text-xs text-gray-400">• Knees: ±45°</p>
// // // //               <p className="text-xs text-gray-400">• Head: ±30°</p>
// // // //             </div>
// // // //           )}
// // // //         </div>
// // // //       </div>
      
// // // //       {/* Keyframe List Panel */}
// // // //       {showKeyframeList && (
// // // //         <div className="absolute bottom-24 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // //             {keyframes.map((kf, idx) => (
// // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // //                 <button onClick={() => { setCurrentTime(kf.time); applyKeyframePose(kf.time); }} className="px-2 py-0.5 bg-blue-600 rounded text-xs">Go</button>
// // // //                 <button onClick={() => deleteKeyframe(kf.time)} className="px-2 py-0.5 bg-red-600 rounded text-xs">Del</button>
// // // //               </div>
// // // //             ))}
// // // //           </div>
// // // //         </div>
// // // //       )}
      
// // // //       {/* Timeline */}
// // // //       <Timeline
// // // //         duration={duration}
// // // //         currentTime={currentTime}
// // // //         keyframes={keyframes}
// // // //         onTimeChange={(time) => { setCurrentTime(time); if (!isPlaying) applyKeyframePose(time); }}
// // // //         onKeyframeAdd={captureKeyframe}
// // // //         onKeyframeDelete={deleteKeyframe}
// // // //         onDurationChange={setDuration}
// // // //       />
// // // //     </div>
// // // //   );
// // // // }








// // // // // // ============================================================
// // // // // // STICK FIGURE STUDIO - COMPLETE MotionEditor.jsx (FIXED VERSION)
// // // // // // Joint-based animation editor that stores ONLY rotations
// // // // // // Anatomical proportions based on H = Head Diameter = 0.5 units
// // // // // // ============================================================

// // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // import { Canvas } from '@react-three/fiber';
// // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Sphere, Cylinder } from '@react-three/drei';
// // // // // import * as THREE from 'three';
// // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // import { 
// // // // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // // // //   RotateCw, Lock, Unlock, Eye, EyeOff, Globe, Undo, Redo, 
// // // // //   Target, Sparkles, Lock as LockIcon, MoveHorizontal, MoveVertical, AlertTriangle
// // // // // } from 'lucide-react';

// // // // // // ============================================================
// // // // // // ANATOMICAL PROPORTIONS (H = Head Diameter = 0.5 units)
// // // // // // Total Height = 5H = 2.5 units
// // // // // // ============================================================
// // // // // const H = 0.5;

// // // // // const PROPORTIONS = {
// // // // //   feetY: 0,
// // // // //   anklesY: 0.125 * H,
// // // // //   kneesY: 0.625 * H,
// // // // //   hipsY: 1.25 * H,
// // // // //   waistY: 1.5 * H,
// // // // //   // shouldersY: 1.875 * H,
// // // // //   shouldersY: 1.25 * H /*PROPORTIONS.hipsY*/ + 1.25 * H /*PROPORTIONS.torsoLength*/ * 0.7,   // 0.9375
// // // // //   neckY: 2.125 * H,
// // // // //   headTopY: 2.5 * H,
  
// // // // //   footLength: 0.125 * H,
// // // // //   lowerLegLength: 0.625 * H,
// // // // //   upperLegLength: 0.625 * H,
// // // // //   lowerArmLength: 0.625 * H,
// // // // //   upperArmLength: 0.625 * H,
// // // // //   torsoLength: 1.25 * H,
// // // // //   neckLength: 0.25 * H,
  
// // // // //   // shoulderWidth: 0.75 * H,
// // // // //   shoulderWidth: 0.1 * H, // 0.375
// // // // //   // hipWidth: 0.7 * H,
// // // // //   hipWidth: 0.2 * H,       // 0.35
// // // // //   armThickness: 0.05 * H,
// // // // //   legThickness: 0.06 * H,
// // // // //   torsoThickness: 0.06 * H,
// // // // //   headRadius: 0.25 * H,
// // // // //   jointRadius: 0.05 * H,
// // // // // };

// // // // // // ============================================================
// // // // // // JOINT DEFINITIONS
// // // // // // ============================================================
// // // // // const JOINTS1 = [
// // // // //   { name: 'torso', parent: null, color: '#ffaa44', limits: { z: { min: -0.3, max: 0.3 } } },
// // // // //   { name: 'head', parent: 'torso', color: '#ffcc88', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } } },
// // // // //   { name: 'leftShoulder', parent: 'torso', color: '#ffaa44', limits: { z: { min: -1.8, max: 0.8 }, x: { min: -0.5, max: 0.8 } } },
// // // // //   { name: 'leftElbow', parent: 'leftShoulder', color: '#ff9944', limits: { z: { min: -1.2, max: 0.5 } } },
// // // // //   { name: 'rightShoulder', parent: 'torso', color: '#ffaa44', limits: { z: { min: -0.8, max: 1.8 }, x: { min: -0.8, max: 0.5 } } },
// // // // //   { name: 'rightElbow', parent: 'rightShoulder', color: '#ff9944', limits: { z: { min: -0.5, max: 1.2 } } },
// // // // //   { name: 'leftHip', parent: 'torso', color: '#ffaa44', limits: { z: { min: -1.2, max: 1.0 } } },
// // // // //   { name: 'leftKnee', parent: 'leftHip', color: '#ff9944', limits: { z: { min: -0.8, max: 0.8 } } },
// // // // //   { name: 'rightHip', parent: 'torso', color: '#ffaa44', limits: { z: { min: -1.0, max: 1.2 } } },
// // // // //   { name: 'rightKnee', parent: 'rightHip', color: '#ff9944', limits: { z: { min: -0.8, max: 0.8 } } },
// // // // // ];

// // // // // const JOINTS = [
// // // // //   { name: 'torso', parent: null, color: 'rgb(255, 68, 208)', limits: { z: { min: -0.3, max: 0.3 } } },
// // // // //   { name: 'head', parent: 'torso', color: '#e10e0e', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } } },
// // // // //   { name: 'leftShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -1.8, max: 0.8 }, x: { min: -0.5, max: 0.8 } } },
// // // // //   { name: 'leftElbow', parent: 'leftShoulder', color: '#63ff44', limits: { z: { min: -1.2, max: 0.5 } } },
// // // // //   { name: 'rightShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -0.8, max: 1.8 }, x: { min: -0.8, max: 0.5 } } },
// // // // //   { name: 'rightElbow', parent: 'rightShoulder', color: '#63ff44', limits: { z: { min: -0.5, max: 1.2 } } },
// // // // //   { name: 'leftHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.2, max: 1.0 } } },
// // // // //   { name: 'leftKnee', parent: 'leftHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } } },
// // // // //   { name: 'rightHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.0, max: 1.2 } } },
// // // // //   { name: 'rightKnee', parent: 'rightHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } } },
// // // // // ];
// // // // // // ============================================================
// // // // // // SHARED SKELETON COMPUTATION ENGINE
// // // // // // ============================================================
// // // // // function computeSkeletonPose(rotations, rootPosition = { x: 0, y: 0, z: 0 }) {
// // // // //   const r = rotations;
  
// // // // //   // Helper to get accumulated rotation angle (parent + child)
// // // // //   const getAccumulatedAngle = (jointNames) => {
// // // // //     let total = 0;
// // // // //     for (const name of jointNames) {
// // // // //       total += r[name]?.z || 0;
// // // // //     }
// // // // //     return total;
// // // // //   };
  
// // // // //   // Torso position (root)
// // // // //   const torsoPos = { x: rootPosition.x, y: rootPosition.y + PROPORTIONS.hipsY, z: rootPosition.z };
  
// // // // //   // Head position
// // // // //   const headPos = { x: torsoPos.x, y: torsoPos.y + PROPORTIONS.torsoLength, z: torsoPos.z };
  
// // // // //   // Left Arm chain with accumulated rotations
// // // // //   const leftShoulderPos = { x: torsoPos.x - PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// // // // //   const leftShoulderAngle = r.leftShoulder?.z || 0;
  
// // // // //   const leftElbowPos = {
// // // // //     x: leftShoulderPos.x - Math.sin(leftShoulderAngle) * PROPORTIONS.upperArmLength,
// // // // //     y: leftShoulderPos.y - Math.cos(leftShoulderAngle) * PROPORTIONS.upperArmLength,
// // // // //     z: leftShoulderPos.z,
// // // // //   };
// // // // //   const leftElbowAngle = leftShoulderAngle + (r.leftElbow?.z || 0);
  
// // // // //   const leftWristPos = {
// // // // //     x: leftElbowPos.x - Math.sin(leftElbowAngle) * PROPORTIONS.lowerArmLength,
// // // // //     y: leftElbowPos.y - Math.cos(leftElbowAngle) * PROPORTIONS.lowerArmLength,
// // // // //     z: leftElbowPos.z,
// // // // //   };
  
// // // // //   // Right Arm chain with accumulated rotations
// // // // //   const rightShoulderPos = { x: torsoPos.x + PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// // // // //   const rightShoulderAngle = r.rightShoulder?.z || 0;
  
// // // // //   const rightElbowPos = {
// // // // //     x: rightShoulderPos.x + Math.sin(rightShoulderAngle) * PROPORTIONS.upperArmLength,
// // // // //     y: rightShoulderPos.y - Math.cos(rightShoulderAngle) * PROPORTIONS.upperArmLength,
// // // // //     z: rightShoulderPos.z,
// // // // //   };
// // // // //   const rightElbowAngle = rightShoulderAngle + (r.rightElbow?.z || 0);
  
// // // // //   const rightWristPos = {
// // // // //     x: rightElbowPos.x + Math.sin(rightElbowAngle) * PROPORTIONS.lowerArmLength,
// // // // //     y: rightElbowPos.y - Math.cos(rightElbowAngle) * PROPORTIONS.lowerArmLength,
// // // // //     z: rightElbowPos.z,
// // // // //   };
  
// // // // //   // Left Leg chain with accumulated rotations
// // // // //   const leftHipPos = { x: torsoPos.x - PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// // // // //   const leftHipAngle = r.leftHip?.z || 0;
  
// // // // //   const leftKneePos = {
// // // // //     x: leftHipPos.x - Math.sin(leftHipAngle) * PROPORTIONS.upperLegLength,
// // // // //     y: leftHipPos.y - Math.cos(leftHipAngle) * PROPORTIONS.upperLegLength,
// // // // //     z: leftHipPos.z,
// // // // //   };
// // // // //   const leftKneeAngle = leftHipAngle + (r.leftKnee?.z || 0);
  
// // // // //   const leftAnklePos = {
// // // // //     x: leftKneePos.x - Math.sin(leftKneeAngle) * PROPORTIONS.lowerLegLength,
// // // // //     y: leftKneePos.y - Math.cos(leftKneeAngle) * PROPORTIONS.lowerLegLength,
// // // // //     z: leftKneePos.z,
// // // // //   };
// // // // //   const leftAnkleAngle = leftKneeAngle;
  
// // // // //   const leftToePos = {
// // // // //     x: leftAnklePos.x - Math.sin(leftAnkleAngle) * PROPORTIONS.footLength,
// // // // //     y: leftAnklePos.y - Math.cos(leftAnkleAngle) * PROPORTIONS.footLength,
// // // // //     z: leftAnklePos.z + 0.05,
// // // // //   };
  
// // // // //   // Right Leg chain with accumulated rotations
// // // // //   const rightHipPos = { x: torsoPos.x + PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// // // // //   const rightHipAngle = r.rightHip?.z || 0;
  
// // // // //   const rightKneePos = {
// // // // //     x: rightHipPos.x + Math.sin(rightHipAngle) * PROPORTIONS.upperLegLength,
// // // // //     y: rightHipPos.y - Math.cos(rightHipAngle) * PROPORTIONS.upperLegLength,
// // // // //     z: rightHipPos.z,
// // // // //   };
// // // // //   const rightKneeAngle = rightHipAngle + (r.rightKnee?.z || 0);
  
// // // // //   const rightAnklePos = {
// // // // //     x: rightKneePos.x + Math.sin(rightKneeAngle) * PROPORTIONS.lowerLegLength,
// // // // //     y: rightKneePos.y - Math.cos(rightKneeAngle) * PROPORTIONS.lowerLegLength,
// // // // //     z: rightKneePos.z,
// // // // //   };
// // // // //   const rightAnkleAngle = rightKneeAngle;
  
// // // // //   const rightToePos = {
// // // // //     x: rightAnklePos.x + Math.sin(rightAnkleAngle) * PROPORTIONS.footLength,
// // // // //     y: rightAnklePos.y - Math.cos(rightAnkleAngle) * PROPORTIONS.footLength,
// // // // //     z: rightAnklePos.z + 0.05,
// // // // //   };
  
// // // // //   return {
// // // // //     torsoPos, headPos,
// // // // //     leftShoulderPos, leftElbowPos, leftWristPos,
// // // // //     rightShoulderPos, rightElbowPos, rightWristPos,
// // // // //     leftHipPos, leftKneePos, leftAnklePos, leftToePos,
// // // // //     rightHipPos, rightKneePos, rightAnklePos, rightToePos,
// // // // //     // Also return accumulated angles for transform gizmos
// // // // //     leftShoulderAngle, leftElbowAngle, rightShoulderAngle, rightElbowAngle,
// // // // //     leftHipAngle, leftKneeAngle, rightHipAngle, rightKneeAngle,
// // // // //   };
// // // // // }

// // // // // // ============================================================
// // // // // // COMMAND HISTORY (Undo/Redo)
// // // // // // ============================================================
// // // // // class CommandHistory {
// // // // //   constructor(maxSize = 50) {
// // // // //     this.undoStack = [];
// // // // //     this.redoStack = [];
// // // // //     this.maxSize = maxSize;
// // // // //   }
  
// // // // //   execute(command) {
// // // // //     command.execute();
// // // // //     this.undoStack.push(command);
// // // // //     this.redoStack = [];
// // // // //     if (this.undoStack.length > this.maxSize) this.undoStack.shift();
// // // // //   }
  
// // // // //   undo() {
// // // // //     const command = this.undoStack.pop();
// // // // //     if (command) { command.undo(); this.redoStack.push(command); }
// // // // //   }
  
// // // // //   redo() {
// // // // //     const command = this.redoStack.pop();
// // // // //     if (command) { command.execute(); this.undoStack.push(command); }
// // // // //   }
  
// // // // //   canUndo() { return this.undoStack.length > 0; }
// // // // //   canRedo() { return this.redoStack.length > 0; }
// // // // // }

// // // // // class RotationCommand {
// // // // //   constructor(jointName, oldRotation, newRotation, onUpdate) {
// // // // //     this.jointName = jointName;
// // // // //     this.oldRotation = { ...oldRotation };
// // // // //     this.newRotation = { ...newRotation };
// // // // //     this.onUpdate = onUpdate;
// // // // //   }
  
// // // // //   execute() {
// // // // //     this.onUpdate(this.jointName, this.newRotation);
// // // // //   }
  
// // // // //   undo() {
// // // // //     this.onUpdate(this.jointName, this.oldRotation);
// // // // //   }
// // // // // }

// // // // // // ============================================================
// // // // // // CUSTOM ORBIT CONTROLS WITH LOCKS
// // // // // // ============================================================
// // // // // function CustomOrbitControls({ cameraLockHorizontal, cameraLockVertical }) {
// // // // //   const controlsRef = useRef();
// // // // //   const lockedAzimuthRef = useRef(null);
// // // // //   const lockedPolarRef = useRef(null);

// // // // //   useEffect(() => {
// // // // //     const controls = controlsRef.current;
// // // // //     if (!controls) return;

// // // // //     if (cameraLockHorizontal) {
// // // // //       if (lockedAzimuthRef.current === null) {
// // // // //         lockedAzimuthRef.current = controls.getAzimuthalAngle();
// // // // //       }
// // // // //     } else {
// // // // //       lockedAzimuthRef.current = null;
// // // // //     }

// // // // //     if (cameraLockVertical) {
// // // // //       if (lockedPolarRef.current === null) {
// // // // //         lockedPolarRef.current = controls.getPolarAngle();
// // // // //       }
// // // // //     } else {
// // // // //       lockedPolarRef.current = null;
// // // // //     }

// // // // //     if (lockedAzimuthRef.current !== null) {
// // // // //       controls.minAzimuthAngle = lockedAzimuthRef.current;
// // // // //       controls.maxAzimuthAngle = lockedAzimuthRef.current;
// // // // //     } else {
// // // // //       controls.minAzimuthAngle = -Infinity;
// // // // //       controls.maxAzimuthAngle = Infinity;
// // // // //     }

// // // // //     if (lockedPolarRef.current !== null) {
// // // // //       controls.minPolarAngle = lockedPolarRef.current;
// // // // //       controls.maxPolarAngle = lockedPolarRef.current;
// // // // //     } else {
// // // // //       controls.minPolarAngle = 0;
// // // // //       controls.maxPolarAngle = Math.PI;
// // // // //     }

// // // // //     controls.update();
// // // // //   }, [cameraLockHorizontal, cameraLockVertical]);

// // // // //   return (
// // // // //     <OrbitControls
// // // // //       ref={controlsRef}
// // // // //       enablePan
// // // // //       enableZoom
// // // // //       enableRotate
// // // // //       zoomSpeed={1.2}
// // // // //       panSpeed={0.8}
// // // // //       rotateSpeed={1}
// // // // //     />
// // // // //   );
// // // // // }

// // // // // // ============================================================
// // // // // // VISUAL CHARACTER PREVIEW (Uses shared skeleton computation)
// // // // // // ============================================================
// // // // // // ============================================================
// // // // // // VISUAL CHARACTER PREVIEW (Computes positions from joint rotations)
// // // // // // FIXED: Uses accumulated rotations for all limbs
// // // // // // ============================================================
// // // // // function CharacterPreview({ rotations, color = '#ffaa44' }) {
// // // // //   const groupRef = useRef();
  
// // // // //   // Compute world positions from joint rotations with ACCUMULATED ANGLES
// // // // //   const computePositions = useCallback(() => {
// // // // //     const r = rotations;
    
// // // // //     // Helper to get accumulated rotation angle (parent + child)
// // // // //     const getAccumulatedAngle = (jointNames) => {
// // // // //       let total = 0;
// // // // //       for (const name of jointNames) {
// // // // //         total += r[name]?.z || 0;
// // // // //       }
// // // // //       return total;
// // // // //     };
    
// // // // //     // Torso position (root)
// // // // //     const torsoPos = { x: 0, y: PROPORTIONS.hipsY, z: 0 };
    
// // // // //     // Head position
// // // // //     const headPos = { x: torsoPos.x, y: torsoPos.y + PROPORTIONS.torsoLength, z: torsoPos.z };
    
// // // // //     // Left Arm chain with ACCUMULATED rotations
// // // // //     const leftShoulderPos = { x: torsoPos.x - PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// // // // //     const leftShoulderAngle = r.leftShoulder?.z || 0;
    
// // // // //     const leftElbowPos = {
// // // // //       x: leftShoulderPos.x - Math.sin(leftShoulderAngle) * PROPORTIONS.upperArmLength,
// // // // //       y: leftShoulderPos.y - Math.cos(leftShoulderAngle) * PROPORTIONS.upperArmLength,
// // // // //       z: leftShoulderPos.z,
// // // // //     };
// // // // //     // FIXED: Accumulate shoulder + elbow angle for wrist position
// // // // //     const leftElbowAngle = leftShoulderAngle + (r.leftElbow?.z || 0);
    
// // // // //     const leftWristPos = {
// // // // //       x: leftElbowPos.x - Math.sin(leftElbowAngle) * PROPORTIONS.lowerArmLength,
// // // // //       y: leftElbowPos.y - Math.cos(leftElbowAngle) * PROPORTIONS.lowerArmLength,
// // // // //       z: leftElbowPos.z,
// // // // //     };
    
// // // // //     // Right Arm chain with ACCUMULATED rotations
// // // // //     const rightShoulderPos = { x: torsoPos.x + PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// // // // //     const rightShoulderAngle = r.rightShoulder?.z || 0;
    
// // // // //     const rightElbowPos = {
// // // // //       x: rightShoulderPos.x + Math.sin(rightShoulderAngle) * PROPORTIONS.upperArmLength,
// // // // //       y: rightShoulderPos.y - Math.cos(rightShoulderAngle) * PROPORTIONS.upperArmLength,
// // // // //       z: rightShoulderPos.z,
// // // // //     };
// // // // //     // FIXED: Accumulate shoulder + elbow angle for wrist position
// // // // //     const rightElbowAngle = rightShoulderAngle + (r.rightElbow?.z || 0);
    
// // // // //     const rightWristPos = {
// // // // //       x: rightElbowPos.x + Math.sin(rightElbowAngle) * PROPORTIONS.lowerArmLength,
// // // // //       y: rightElbowPos.y - Math.cos(rightElbowAngle) * PROPORTIONS.lowerArmLength,
// // // // //       z: rightElbowPos.z,
// // // // //     };
    
// // // // //     // Left Leg chain (already correct with accumulated angles)
// // // // //     const leftHipPos = { x: torsoPos.x - PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// // // // //     const leftHipAngle = r.leftHip?.z || 0;
    
// // // // //     const leftKneePos = {
// // // // //       x: leftHipPos.x - Math.sin(leftHipAngle) * PROPORTIONS.upperLegLength,
// // // // //       y: leftHipPos.y - Math.cos(leftHipAngle) * PROPORTIONS.upperLegLength,
// // // // //       z: leftHipPos.z,
// // // // //     };
// // // // //     const leftKneeAngle = leftHipAngle + (r.leftKnee?.z || 0);
    
// // // // //     const leftAnklePos = {
// // // // //       x: leftKneePos.x - Math.sin(leftKneeAngle) * PROPORTIONS.lowerLegLength,
// // // // //       y: leftKneePos.y - Math.cos(leftKneeAngle) * PROPORTIONS.lowerLegLength,
// // // // //       z: leftKneePos.z,
// // // // //     };
// // // // //     const leftAnkleAngle = leftKneeAngle;
    
// // // // //     const leftToePos = {
// // // // //       x: leftAnklePos.x - Math.sin(leftAnkleAngle) * PROPORTIONS.footLength,
// // // // //       y: leftAnklePos.y - Math.cos(leftAnkleAngle) * PROPORTIONS.footLength,
// // // // //       z: leftAnklePos.z + 0.05,
// // // // //     };
    
// // // // //     // Right Leg chain (already correct with accumulated angles)
// // // // //     const rightHipPos = { x: torsoPos.x + PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// // // // //     const rightHipAngle = r.rightHip?.z || 0;
    
// // // // //     const rightKneePos = {
// // // // //       x: rightHipPos.x + Math.sin(rightHipAngle) * PROPORTIONS.upperLegLength,
// // // // //       y: rightHipPos.y - Math.cos(rightHipAngle) * PROPORTIONS.upperLegLength,
// // // // //       z: rightHipPos.z,
// // // // //     };
// // // // //     const rightKneeAngle = rightHipAngle + (r.rightKnee?.z || 0);
    
// // // // //     const rightAnklePos = {
// // // // //       x: rightKneePos.x + Math.sin(rightKneeAngle) * PROPORTIONS.lowerLegLength,
// // // // //       y: rightKneePos.y - Math.cos(rightKneeAngle) * PROPORTIONS.lowerLegLength,
// // // // //       z: rightKneePos.z,
// // // // //     };
// // // // //     const rightAnkleAngle = rightKneeAngle;
    
// // // // //     const rightToePos = {
// // // // //       x: rightAnklePos.x + Math.sin(rightAnkleAngle) * PROPORTIONS.footLength,
// // // // //       y: rightAnklePos.y - Math.cos(rightAnkleAngle) * PROPORTIONS.footLength,
// // // // //       z: rightAnklePos.z + 0.05,
// // // // //     };
    
// // // // //     return {
// // // // //       torsoPos, headPos,
// // // // //       leftShoulderPos, leftElbowPos, leftWristPos,
// // // // //       rightShoulderPos, rightElbowPos, rightWristPos,
// // // // //       leftHipPos, leftKneePos, leftAnklePos, leftToePos,
// // // // //       rightHipPos, rightKneePos, rightAnklePos, rightToePos,
// // // // //     };
// // // // //   }, [rotations]);
  
// // // // //   const pos = computePositions();
  
// // // // //   // Helper to create a cylinder between two points
// // // // //   const renderBone = (start, end, radius, boneColor, key) => {
// // // // //     const startVec = new THREE.Vector3(start.x, start.y, start.z);
// // // // //     const endVec = new THREE.Vector3(end.x, end.y, end.z);
// // // // //     const direction = new THREE.Vector3().subVectors(endVec, startVec);
// // // // //     const length = direction.length();
// // // // //     if (length < 0.01) return null;
// // // // //     const center = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
// // // // //     const quaternion = new THREE.Quaternion().setFromUnitVectors(
// // // // //       new THREE.Vector3(0, 1, 0),
// // // // //       direction.clone().normalize()
// // // // //     );
// // // // //     return (
// // // // //       <group key={key} position={center} quaternion={quaternion}>
// // // // //         <Cylinder args={[radius, radius, length, 8]}>
// // // // //           <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} />
// // // // //         </Cylinder>
// // // // //       </group>
// // // // //     );
// // // // //   };
  
// // // // //   return (
// // // // //     <group ref={groupRef}>
// // // // //       {/* Torso */}
// // // // //       {renderBone(pos.torsoPos, { x: pos.torsoPos.x, y: pos.torsoPos.y + PROPORTIONS.torsoLength, z: pos.torsoPos.z }, PROPORTIONS.torsoThickness, color, 'torso')}
      
// // // // //       {/* Head */}
// // // // //       <group position={[pos.headPos.x, pos.headPos.y + PROPORTIONS.headRadius, pos.headPos.z]}>
// // // // //         <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
// // // // //           <meshStandardMaterial color={color} roughness={0.2} />
// // // // //         </Sphere>
// // // // //         <Sphere args={[0.04, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// // // // //           <meshStandardMaterial color="white" />
// // // // //         </Sphere>
// // // // //         <Sphere args={[0.04, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// // // // //           <meshStandardMaterial color="white" />
// // // // //         </Sphere>
// // // // //         <Sphere args={[0.025, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// // // // //           <meshStandardMaterial color="black" />
// // // // //         </Sphere>
// // // // //         <Sphere args={[0.025, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// // // // //           <meshStandardMaterial color="black" />
// // // // //         </Sphere>
// // // // //       </group>
      
// // // // //       {/* Left Arm */}
// // // // //       {renderBone(pos.leftShoulderPos, pos.leftElbowPos, PROPORTIONS.armThickness, color, 'leftUpperArm')}
// // // // //       {renderBone(pos.leftElbowPos, pos.leftWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'leftLowerArm')}
      
// // // // //       {/* Right Arm */}
// // // // //       {renderBone(pos.rightShoulderPos, pos.rightElbowPos, PROPORTIONS.armThickness, color, 'rightUpperArm')}
// // // // //       {renderBone(pos.rightElbowPos, pos.rightWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'rightLowerArm')}
      
// // // // //       {/* Left Leg */}
// // // // //       {renderBone(pos.leftHipPos, pos.leftKneePos, PROPORTIONS.legThickness, color, 'leftUpperLeg')}
// // // // //       {renderBone(pos.leftKneePos, pos.leftAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'leftLowerLeg')}
// // // // //       {renderBone(pos.leftAnklePos, pos.leftToePos, 0.04, '#ff8844', 'leftFoot')}
      
// // // // //       {/* Right Leg */}
// // // // //       {renderBone(pos.rightHipPos, pos.rightKneePos, PROPORTIONS.legThickness, color, 'rightUpperLeg')}
// // // // //       {renderBone(pos.rightKneePos, pos.rightAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'rightLowerLeg')}
// // // // //       {renderBone(pos.rightAnklePos, pos.rightToePos, 0.04, '#ff8844', 'rightFoot')}
      
// // // // //       {/* Joint spheres for visual feedback */}
// // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.leftShoulderPos.x, pos.leftShoulderPos.y, pos.leftShoulderPos.z]}>
// // // // //         <meshStandardMaterial color="#ff8888" roughness={0.3} />
// // // // //       </Sphere>
// // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.rightShoulderPos.x, pos.rightShoulderPos.y, pos.rightShoulderPos.z]}>
// // // // //         <meshStandardMaterial color="#ff8888" roughness={0.3} />
// // // // //       </Sphere>
// // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.leftElbowPos.x, pos.leftElbowPos.y, pos.leftElbowPos.z]}>
// // // // //         <meshStandardMaterial color="#ffaa66" roughness={0.3} />
// // // // //       </Sphere>
// // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.rightElbowPos.x, pos.rightElbowPos.y, pos.rightElbowPos.z]}>
// // // // //         <meshStandardMaterial color="#ffaa66" roughness={0.3} />
// // // // //       </Sphere>
// // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.leftHipPos.x, pos.leftHipPos.y, pos.leftHipPos.z]}>
// // // // //         <meshStandardMaterial color="#ff8888" roughness={0.3} />
// // // // //       </Sphere>
// // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.rightHipPos.x, pos.rightHipPos.y, pos.rightHipPos.z]}>
// // // // //         <meshStandardMaterial color="#ff8888" roughness={0.3} />
// // // // //       </Sphere>
// // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.leftKneePos.x, pos.leftKneePos.y, pos.leftKneePos.z]}>
// // // // //         <meshStandardMaterial color="#ffaa66" roughness={0.3} />
// // // // //       </Sphere>
// // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.rightKneePos.x, pos.rightKneePos.y, pos.rightKneePos.z]}>
// // // // //         <meshStandardMaterial color="#ffaa66" roughness={0.3} />
// // // // //       </Sphere>
// // // // //     </group>
// // // // //   );
// // // // // }

// // // // // // ============================================================
// // // // // // TRANSFORMABLE JOINT COMPONENT (Uses shared skeleton)
// // // // // // ============================================================
// // // // // function TransformableJoint({ 
// // // // //   joint, rotation, onRotate, selected, onSelect, color, transformSpace, axisLock, 
// // // // //   visible, locked, snapEnabled, snapValue, strictMode, onStrictViolation, rootPosition, allRotations 
// // // // // }) {
// // // // //   const groupRef = useRef();
// // // // //   const startRotationRef = useRef(null);
  
// // // // //   // Get dynamic joint position from shared skeleton computation
// // // // //   const getJointPosition = useCallback(() => {
// // // // //     const pose = computeSkeletonPose(allRotations || {}, rootPosition || { x: 0, y: 0, z: 0 });
// // // // //     const positionMap = {
// // // // //       torso: pose.torsoPos,
// // // // //       head: pose.headPos,
// // // // //       leftShoulder: pose.leftShoulderPos,
// // // // //       rightShoulder: pose.rightShoulderPos,
// // // // //       leftElbow: pose.leftElbowPos,
// // // // //       rightElbow: pose.rightElbowPos,
// // // // //       leftHip: pose.leftHipPos,
// // // // //       rightHip: pose.rightHipPos,
// // // // //       leftKnee: pose.leftKneePos,
// // // // //       rightKnee: pose.rightKneePos,
// // // // //     };
// // // // //     const pos = positionMap[joint.name];
// // // // //     return pos ? [pos.x, pos.y, pos.z] : [0, 0, 0];
// // // // //   }, [joint.name, allRotations, rootPosition]);
  
// // // // //   const validateRotation = useCallback((rot) => {
// // // // //     if (!strictMode || !joint.limits) return rot;
// // // // //     let clamped = { ...rot };
// // // // //     if (joint.limits.z) {
// // // // //       if (rot.z < joint.limits.z.min) {
// // // // //         clamped.z = joint.limits.z.min;
// // // // //         onStrictViolation?.(`${joint.name} rotation limited`);
// // // // //       } else if (rot.z > joint.limits.z.max) {
// // // // //         clamped.z = joint.limits.z.max;
// // // // //         onStrictViolation?.(`${joint.name} rotation limited`);
// // // // //       }
// // // // //     }
// // // // //     if (joint.limits.x) {
// // // // //       if (rot.x < joint.limits.x.min) {
// // // // //         clamped.x = joint.limits.x.min;
// // // // //       } else if (rot.x > joint.limits.x.max) {
// // // // //         clamped.x = joint.limits.x.max;
// // // // //       }
// // // // //     }
// // // // //     return clamped;
// // // // //   }, [strictMode, joint, onStrictViolation]);
  
// // // // //   const applySnapping = useCallback((rot) => {
// // // // //     if (!snapEnabled) return rot;
// // // // //     const snapRad = snapValue;
// // // // //     return {
// // // // //       x: Math.round(rot.x / snapRad) * snapRad,
// // // // //       y: Math.round(rot.y / snapRad) * snapRad,
// // // // //       z: Math.round(rot.z / snapRad) * snapRad,
// // // // //     };
// // // // //   }, [snapEnabled, snapValue]);
  
// // // // //   const handleTransformStart = useCallback(() => {
// // // // //     if (groupRef.current) {
// // // // //       startRotationRef.current = groupRef.current.rotation.clone();
// // // // //     }
// // // // //   }, []);
  
// // // // //   const handleTransformChange = useCallback(() => {
// // // // //     if (!groupRef.current) return;
// // // // //     let newRot = groupRef.current.rotation;
// // // // //     let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
// // // // //     let snapped = applySnapping(validated);
    
// // // // //     if (snapped.x !== newRot.x || snapped.z !== newRot.z) {
// // // // //       groupRef.current.rotation.set(snapped.x, snapped.y, snapped.z);
// // // // //     }
// // // // //     onRotate(joint.name, snapped);
// // // // //   }, [onRotate, joint, validateRotation, applySnapping]);
  
// // // // //   const getAxisVisibility = () => {
// // // // //     switch(axisLock) {
// // // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // // //       default: return { showX: true, showY: true, showZ: true };
// // // // //     }
// // // // //   };
  
// // // // //   const position = getJointPosition();
// // // // //   const currentRot = rotation || { x: 0, y: 0, z: 0 };
  
// // // // //   // Update group rotation when parent rotation changes
// // // // //   useEffect(() => {
// // // // //     if (groupRef.current) {
// // // // //       groupRef.current.rotation.set(currentRot.x, currentRot.y, currentRot.z);
// // // // //     }
// // // // //   }, [currentRot]);
  
// // // // //   if (!visible) return null;
  
// // // // //   return (
// // // // //     <>
// // // // //       <group ref={groupRef} position={position} rotation={[currentRot.x, currentRot.y, currentRot.z]}>
// // // // //         <mesh onClick={() => !locked && onSelect(joint.name)}>
// // // // //           <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
// // // // //           <meshStandardMaterial 
// // // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // // //             emissive={selected ? '#ff0000' : '#000000'} 
// // // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // // //             transparent={locked}
// // // // //             opacity={locked ? 0.5 : 1}
// // // // //           />
// // // // //         </mesh>
// // // // //         {selected && !locked && (
// // // // //           <mesh>
// // // // //             <ringGeometry args={[PROPORTIONS.jointRadius * 1.3, PROPORTIONS.jointRadius * 1.5, 32]} />
// // // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // // //           </mesh>
// // // // //         )}
// // // // //       </group>
// // // // //       {selected && !locked && groupRef.current && (
// // // // //         <TransformControls 
// // // // //           object={groupRef.current} 
// // // // //           mode="rotate" 
// // // // //           space={transformSpace === 'world' ? 'world' : 'local'} 
// // // // //           size={0.6} 
// // // // //           {...getAxisVisibility()} 
// // // // //           onMouseDown={handleTransformStart}
// // // // //           onObjectChange={handleTransformChange} 
// // // // //         />
// // // // //       )}
// // // // //     </>
// // // // //   );
// // // // // }

// // // // // // ============================================================
// // // // // // BONE HIERARCHY PANEL
// // // // // // ============================================================
// // // // // function BonePanel({ selectedJoint, onSelectJoint, onToggleVisibility, onToggleLock, jointVisibility, jointLock }) {
// // // // //   return (
// // // // //     <div className="bg-gray-800 rounded-lg p-3">
// // // // //       <h3 className="text-sm font-semibold mb-2 flex items-center">
// // // // //         <Bone size={14} className="mr-2" />
// // // // //         Joint Hierarchy
// // // // //       </h3>
// // // // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // //         {JOINTS.map(joint => {
// // // // //           const isVisible = jointVisibility[joint.name] !== false;
// // // // //           const isLocked = jointLock[joint.name] === true;
// // // // //           const indent = joint.parent ? 20 : 0;
          
// // // // //           return (
// // // // //             <div 
// // // // //               key={joint.name}
// // // // //               className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${
// // // // //                 selectedJoint === joint.name ? 'bg-blue-600' : ''
// // // // //               }`}
// // // // //               onClick={() => onSelectJoint(joint.name)}
// // // // //               style={{ marginLeft: indent }}
// // // // //             >
// // // // //               <div className="flex items-center space-x-2">
// // // // //                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: joint.color }} />
// // // // //                 <span className="text-xs">{joint.name}</span>
// // // // //               </div>
// // // // //               <div className="flex space-x-1">
// // // // //                 <button
// // // // //                   onClick={(e) => { e.stopPropagation(); onToggleVisibility(joint.name); }}
// // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // //                   title={isVisible ? 'Hide' : 'Show'}
// // // // //                 >
// // // // //                   {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
// // // // //                 </button>
// // // // //                 <button
// // // // //                   onClick={(e) => { e.stopPropagation(); onToggleLock(joint.name); }}
// // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // //                   title={isLocked ? 'Unlock' : 'Lock'}
// // // // //                 >
// // // // //                   {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
// // // // //                 </button>
// // // // //               </div>
// // // // //             </div>
// // // // //           );
// // // // //         })}
// // // // //       </div>
// // // // //     </div>
// // // // //   );
// // // // // }

// // // // // // ============================================================
// // // // // // ONION SKIN (Ghost frames)
// // // // // // ============================================================
// // // // // function OnionSkin({ keyframes, currentTime, isPlaying, rootPosition, opacity = 0.3 }) {
// // // // //   const [ghostFrames, setGhostFrames] = useState([]);
  
// // // // //   useEffect(() => {
// // // // //     if (!isPlaying && keyframes.length > 0) {
// // // // //       let prevKf = null;
// // // // //       let nextKf = null;
      
// // // // //       for (let i = 0; i < keyframes.length; i++) {
// // // // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // // // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // // // //       }
      
// // // // //       const ghosts = [];
// // // // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, color: '#44ff44' });
// // // // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, color: '#ffaa44' });
      
// // // // //       setGhostFrames(ghosts);
// // // // //     } else {
// // // // //       setGhostFrames([]);
// // // // //     }
// // // // //   }, [currentTime, keyframes, isPlaying, opacity]);
  
// // // // //   if (ghostFrames.length === 0) return null;
  
// // // // //   return (
// // // // //     <>
// // // // //       {ghostFrames.map((ghost, idx) => (
// // // // //         <group key={idx}>
// // // // //           <CharacterPreview rotations={ghost.keyframe.joints || {}} rootPosition={rootPosition} color={ghost.color} />
// // // // //         </group>
// // // // //       ))}
// // // // //     </>
// // // // //   );
// // // // // }

// // // // // // ============================================================
// // // // // // MAIN MOTION EDITOR COMPONENT
// // // // // // ============================================================
// // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // //   const [selectedJoint, setSelectedJoint] = useState(null);
// // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // // // //   const [duration, setDuration] = useState(3.0);
// // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // // //   const [transformSpace, setTransformSpace] = useState('world');
// // // // //   const [axisLock, setAxisLock] = useState('none');
// // // // //   const [jointVisibility, setJointVisibility] = useState({});
// // // // //   const [jointLock, setJointLock] = useState({});
// // // // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// // // // //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// // // // //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// // // // //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// // // // //   const [snapEnabled, setSnapEnabled] = useState(false);
// // // // //   const [snapValue, setSnapValue] = useState(0.1);
// // // // //   const [strictMode, setStrictMode] = useState(false);
// // // // //   const [strictViolation, setStrictViolation] = useState(null);
// // // // //   const [jointRotations, setJointRotations] = useState({});
// // // // //   const [rootPosition, setRootPosition] = useState({ x: 0, y: 0, z: 0 });
// // // // //   const [isDraggingRoot, setIsDraggingRoot] = useState(false);
  
// // // // //   const animationRef = useRef();
// // // // //   const lastKeyframeTimeRef = useRef(0);
// // // // //   const commandHistory = useRef(new CommandHistory());
// // // // //   const violationTimeoutRef = useRef(null);
// // // // //   const rootDragStartRef = useRef(null);
// // // // //   const isApplyingPoseRef = useRef(false);
  
// // // // //   // Load initial rotations from motion if provided
// // // // //   useEffect(() => {
// // // // //     if (motion?.animation_data?.joints) {
// // // // //       const loadedRotations = {};
// // // // //       Object.entries(motion.animation_data.joints).forEach(([name, data]) => {
// // // // //         if (data.x && data.x.length > 0) {
// // // // //           loadedRotations[name] = { x: data.x[0][1], y: data.y?.[0]?.[1] || 0, z: data.z?.[0]?.[1] || 0 };
// // // // //         }
// // // // //       });
// // // // //       setJointRotations(loadedRotations);
// // // // //       if (motion.animation_data.duration) setDuration(motion.animation_data.duration);
// // // // //     }
// // // // //   }, [motion]);
  
// // // // //   const handleStrictViolation = useCallback((message) => {
// // // // //     setStrictViolation(message);
// // // // //     if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
// // // // //     violationTimeoutRef.current = setTimeout(() => setStrictViolation(null), 2000);
// // // // //   }, []);
  
// // // // //   const handleRotate = useCallback((jointName, rotation) => {
// // // // //     setJointRotations(prev => ({ ...prev, [jointName]: { x: rotation.x, y: rotation.y, z: rotation.z } }));
    
// // // // //     if (autoKeyframe && !isPlaying) {
// // // // //       const now = Date.now();
// // // // //       if (now - lastKeyframeTimeRef.current > 100) {
// // // // //         lastKeyframeTimeRef.current = now;
// // // // //         captureKeyframe();
// // // // //       }
// // // // //     }
// // // // //   }, [autoKeyframe, isPlaying]);
  
// // // // //   const captureKeyframe = useCallback(() => {
// // // // //     setKeyframes(prev => {
// // // // //       const newKeyframe = {
// // // // //         time: currentTime,
// // // // //         joints: { ...jointRotations },
// // // // //         rootPosition: { ...rootPosition }
// // // // //       };

// // // // //       const existingIndex = prev.findIndex(
// // // // //         kf => Math.abs(kf.time - currentTime) < 0.05
// // // // //       );

// // // // //       let updated;

// // // // //       if (existingIndex !== -1) {
// // // // //         updated = [...prev];
// // // // //         updated[existingIndex] = newKeyframe;
// // // // //       } else {
// // // // //         updated = [...prev, newKeyframe];
// // // // //       }

// // // // //       updated.sort((a, b) => a.time - b.time);

// // // // //       const btn = document.getElementById('captureBtn');
// // // // //       if (btn) {
// // // // //         btn.classList.add('bg-green-600');
// // // // //         setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // //       }

// // // // //       return updated;
// // // // //     });
// // // // //   }, [currentTime, jointRotations, rootPosition]);
  
// // // // //   const applyKeyframePose1 = useCallback((time) => {
// // // // //     if (keyframes.length === 0) return;
    
// // // // //     let prevKf = null;
// // // // //     let nextKf = null;
    
// // // // //     for (let i = 0; i < keyframes.length; i++) {
// // // // //       if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // // //       if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // // //     }
// // // // //     if (!prevKf) prevKf = keyframes[0];
// // // // //     if (!nextKf) nextKf = keyframes[keyframes.length - 1];
    
// // // // //     let t = 0;
// // // // //     if (prevKf.time !== nextKf.time) t = (time - prevKf.time) / (nextKf.time - prevKf.time);
    
// // // // //     const newRotations = {};
// // // // //     Object.keys(prevKf.joints).forEach(jointName => {
// // // // //       if (jointLock[jointName]) return;
// // // // //       const prevRot = prevKf.joints[jointName];
// // // // //       const nextRot = nextKf.joints[jointName];
// // // // //       if (prevRot && nextRot) {
// // // // //         newRotations[jointName] = {
// // // // //           x: prevRot.x + (nextRot.x - prevRot.x) * t,
// // // // //           y: prevRot.y + (nextRot.y - prevRot.y) * t,
// // // // //           z: prevRot.z + (nextRot.z - prevRot.z) * t,
// // // // //         };
// // // // //       } else if (prevRot) {
// // // // //         newRotations[jointName] = { ...prevRot };
// // // // //       }
// // // // //     });
    
// // // // //     // Interpolate root position
// // // // //     let newRootPosition = { ...rootPosition };
// // // // //     if (prevKf.rootPosition && nextKf.rootPosition) {
// // // // //       newRootPosition = {
// // // // //         x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * t,
// // // // //         y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * t,
// // // // //         z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * t,
// // // // //       };
// // // // //     }
    
// // // // //     setJointRotations(prev => ({ ...prev, ...newRotations }));
// // // // //     setRootPosition(newRootPosition);
// // // // //   }, [keyframes, jointLock, rootPosition]);
  
// // // // //   const applyKeyframePose = useCallback((time) => {
// // // // //     // Prevent recursive calls
// // // // //     if (isApplyingPoseRef.current) return;
// // // // //     if (keyframes.length === 0) return;
    
// // // // //     isApplyingPoseRef.current = true;
    
// // // // //     try {
// // // // //       let prevKf = null;
// // // // //       let nextKf = null;
      
// // // // //       for (let i = 0; i < keyframes.length; i++) {
// // // // //         if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // // //         if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // // //       }
// // // // //       if (!prevKf) prevKf = keyframes[0];
// // // // //       if (!nextKf) nextKf = keyframes[keyframes.length - 1];
      
// // // // //       let t = 0;
// // // // //       if (prevKf.time !== nextKf.time) t = (time - prevKf.time) / (nextKf.time - prevKf.time);
      
// // // // //       const newRotations = {};
// // // // //       Object.keys(prevKf.joints).forEach(jointName => {
// // // // //         if (jointLock[jointName]) return;
// // // // //         const prevRot = prevKf.joints[jointName];
// // // // //         const nextRot = nextKf.joints[jointName];
// // // // //         if (prevRot && nextRot) {
// // // // //           newRotations[jointName] = {
// // // // //             x: prevRot.x + (nextRot.x - prevRot.x) * t,
// // // // //             y: prevRot.y + (nextRot.y - prevRot.y) * t,
// // // // //             z: prevRot.z + (nextRot.z - prevRot.z) * t,
// // // // //           };
// // // // //         } else if (prevRot) {
// // // // //           newRotations[jointName] = { ...prevRot };
// // // // //         }
// // // // //       });
      
// // // // //       // Interpolate root position
// // // // //       let newRootPosition = { ...rootPosition };
// // // // //       if (prevKf.rootPosition && nextKf.rootPosition) {
// // // // //         newRootPosition = {
// // // // //           x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * t,
// // // // //           y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * t,
// // // // //           z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * t,
// // // // //         };
// // // // //       }
      
// // // // //       // Batch updates to avoid multiple re-renders
// // // // //       setJointRotations(prev => {
// // // // //         let hasChanges = false;
// // // // //         Object.keys(newRotations).forEach(name => {
// // // // //           const old = prev[name];
// // // // //           const newRot = newRotations[name];
// // // // //           if (!old || Math.abs(old.x - newRot.x) > 0.001 || Math.abs(old.y - newRot.y) > 0.001 || Math.abs(old.z - newRot.z) > 0.001) {
// // // // //             hasChanges = true;
// // // // //           }
// // // // //         });
// // // // //         if (!hasChanges && Object.keys(newRotations).length === Object.keys(prev).length) {
// // // // //           return prev;
// // // // //         }
// // // // //         return { ...prev, ...newRotations };
// // // // //       });
      
// // // // //       setRootPosition(prev => {
// // // // //         if (Math.abs(prev.x - newRootPosition.x) < 0.001 && 
// // // // //             Math.abs(prev.y - newRootPosition.y) < 0.001 && 
// // // // //             Math.abs(prev.z - newRootPosition.z) < 0.001) {
// // // // //           return prev;
// // // // //         }
// // // // //         return newRootPosition;
// // // // //       });
// // // // //     } finally {
// // // // //       // Allow next updates after a short delay
// // // // //       setTimeout(() => {
// // // // //         isApplyingPoseRef.current = false;
// // // // //       }, 16);
// // // // //     }
// // // // //   }, [keyframes, jointLock, rootPosition]);

// // // // //   // Preview animation - FIXED to prevent infinite loop
// // // // //   useEffect(() => {
// // // // //     let animationFrameId = null;
// // // // //     let startTime = 0;
    
// // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // //       startTime = performance.now() / 1000;
      
// // // // //       const animate = () => {
// // // // //         const now = performance.now() / 1000;
// // // // //         const elapsed = now - startTime;
// // // // //         let animTime = elapsed % duration;
// // // // //         setCurrentTime(animTime);
// // // // //         applyKeyframePose(animTime);
        
// // // // //         if (isPlaying) {
// // // // //           animationFrameId = requestAnimationFrame(animate);
// // // // //         }
// // // // //       };
      
// // // // //       animationFrameId = requestAnimationFrame(animate);
      
// // // // //       return () => {
// // // // //         if (animationFrameId) {
// // // // //           cancelAnimationFrame(animationFrameId);
// // // // //         }
// // // // //       };
// // // // //     }
// // // // //   }, [isPlaying, keyframes.length, duration, applyKeyframePose]);
  
// // // // //   const convertToAnimationData = () => {
// // // // //     const data = { name: motionName, duration, loop: false, joints: {} };
// // // // //     JOINTS.forEach(j => { data.joints[j.name] = { x: [], y: [], z: [] }; });
// // // // //     keyframes.forEach(kf => {
// // // // //       Object.entries(kf.joints).forEach(([name, rot]) => {
// // // // //         if (data.joints[name]) {
// // // // //           data.joints[name].x.push([kf.time, rot.x]);
// // // // //           data.joints[name].y.push([kf.time, rot.y]);
// // // // //           data.joints[name].z.push([kf.time, rot.z]);
// // // // //         }
// // // // //       });
// // // // //     });
// // // // //     return data;
// // // // //   };
  
// // // // //   const handleSave = () => {
// // // // //     if (keyframes.length === 0) { 
// // // // //       alert('Please add at least one keyframe before saving'); 
// // // // //       return; 
// // // // //     }
// // // // //     const animationData = convertToAnimationData();
// // // // //     // Ensure the data has joints
// // // // //     if (!animationData.joints || Object.keys(animationData.joints).length === 0) {
// // // // //       alert('No joint data to save');
// // // // //       return;
// // // // //     }
// // // // //     onSave({ name: motionName, duration, loop: false, animation_data: animationData });
// // // // //   };
  
// // // // //   const deleteKeyframe = (time) => { setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05)); };
// // // // //   const resetPose = () => {
// // // // //     setJointRotations({});
// // // // //     setRootPosition({ x: 0, y: 0, z: 0 });
// // // // //   };
// // // // //   const handleUndo = () => commandHistory.current.undo();
// // // // //   const handleRedo = () => commandHistory.current.redo();
  
// // // // //   const toggleJointVisibility = (jointName) => { setJointVisibility(prev => ({ ...prev, [jointName]: !prev[jointName] })); };
// // // // //   const toggleJointLock = (jointName) => { setJointLock(prev => ({ ...prev, [jointName]: !prev[jointName] })); };
  
// // // // //   // Root drag handling for torso movement
// // // // //   const handleRootDragStart = (e) => {
// // // // //     setIsDraggingRoot(true);
// // // // //     rootDragStartRef.current = { x: e.clientX, y: e.clientY, rootPos: { ...rootPosition } };
// // // // //   };
  
// // // // //   const handleRootDragMove = useCallback((e) => {
// // // // //     if (!isDraggingRoot || !rootDragStartRef.current) return;
// // // // //     const deltaX = (e.clientX - rootDragStartRef.current.x) * 0.005;
// // // // //     const deltaY = (e.clientY - rootDragStartRef.current.y) * 0.005;
// // // // //     setRootPosition({
// // // // //       x: rootDragStartRef.current.rootPos.x + deltaX,
// // // // //       y: rootDragStartRef.current.rootPos.y + deltaY,
// // // // //       z: rootDragStartRef.current.rootPos.z,
// // // // //     });
// // // // //   }, [isDraggingRoot]);
  
// // // // //   const handleRootDragEnd = () => {
// // // // //     setIsDraggingRoot(false);
// // // // //     rootDragStartRef.current = null;
// // // // //   };
  
// // // // //   useEffect(() => {
// // // // //     if (isDraggingRoot) {
// // // // //       window.addEventListener('mousemove', handleRootDragMove);
// // // // //       window.addEventListener('mouseup', handleRootDragEnd);
// // // // //       return () => {
// // // // //         window.removeEventListener('mousemove', handleRootDragMove);
// // // // //         window.removeEventListener('mouseup', handleRootDragEnd);
// // // // //       };
// // // // //     }
// // // // //   }, [isDraggingRoot, handleRootDragMove]);
  
// // // // //   // Keyboard shortcuts
// // // // //   useEffect(() => {
// // // // //     const handleKeyDown = (e) => {
// // // // //       if (e.key === 'k' && !e.ctrlKey) { e.preventDefault(); captureKeyframe(); }
// // // // //       if (e.key === ' ' && !e.ctrlKey) { e.preventDefault(); setIsPlaying(!isPlaying); }
// // // // //       if (e.ctrlKey && e.key === 'z') { e.preventDefault(); handleUndo(); }
// // // // //       if (e.ctrlKey && e.key === 'y') { e.preventDefault(); handleRedo(); }
// // // // //     };
// // // // //     window.addEventListener('keydown', handleKeyDown);
// // // // //     return () => window.removeEventListener('keydown', handleKeyDown);
// // // // //   }, [captureKeyframe, isPlaying]);
  
// // // // //   return (
// // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // //       {/* Header */}
// // // // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // //           <div className="flex items-center space-x-4">
// // // // //             <h2 className="text-xl font-bold">Joint Animation Editor</h2>
// // // // //             <input type="text" value={motionName} onChange={(e) => setMotionName(e.target.value)} className="px-3 py-1 bg-gray-700 rounded-lg text-sm" placeholder="Motion name" />
// // // // //           </div>
// // // // //           <div className="flex space-x-2 flex-wrap gap-1">
// // // // //             <button 
// // // // //               onMouseDown={handleRootDragStart}
// // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${isDraggingRoot ? 'bg-green-600' : 'bg-gray-700'}`}
// // // // //               title="Drag to move torso/whole body"
// // // // //             >
// // // // //               <MoveHorizontal size={14} />
// // // // //               <span>Move Body</span>
// // // // //             </button>
// // // // //             <button onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')} className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs"><Globe size={14} /><span>{transformSpace}</span></button>
// // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // //               {['none', 'x', 'y', 'z'].map(lock => (<button key={lock} onClick={() => setAxisLock(lock)} className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}>{lock.toUpperCase()}</button>))}
// // // // //             </div>
// // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // //               <button onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`}><MoveHorizontal size={12} /><LockIcon size={10} /></button>
// // // // //               <button onClick={() => setCameraLockVertical(!cameraLockVertical)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`}><MoveVertical size={12} /><LockIcon size={10} /></button>
// // // // //             </div>
// // // // //             <button onClick={() => setStrictMode(!strictMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${strictMode ? 'bg-red-600' : 'bg-gray-700'}`}><AlertTriangle size={12} /><span>Strict</span></button>
// // // // //             <button onClick={() => setSnapEnabled(!snapEnabled)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'}`}><Target size={14} /><span>Snap</span></button>
// // // // //             {snapEnabled && (<select value={snapValue} onChange={(e) => setSnapValue(parseFloat(e.target.value))} className="px-1 py-1 bg-gray-700 rounded text-xs"><option value={0.05}>5°</option><option value={0.1}>10°</option><option value={0.25}>25°</option><option value={0.5}>45°</option></select>)}
// // // // //             <button onClick={() => setAutoKeyframe(!autoKeyframe)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${autoKeyframe ? 'bg-green-600' : 'bg-gray-700'}`}><Camera size={14} /><span>Auto Key</span></button>
// // // // //             <button onClick={() => setShowOnionSkin(!showOnionSkin)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'}`}><Sparkles size={14} /><span>Ghost</span></button>
// // // // //             <button onClick={handleUndo} disabled={!commandHistory.current.canUndo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"><Undo size={14} /></button>
// // // // //             <button onClick={handleRedo} disabled={!commandHistory.current.canRedo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"><Redo size={14} /></button>
// // // // //             <button id="captureBtn" onClick={captureKeyframe} className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs"><Bone size={14} /><span>Add Key</span></button>
// // // // //             <button onClick={resetPose} className="px-2 py-1 bg-purple-600 rounded-lg"><RotateCcw size={14} /></button>
// // // // //             <button onClick={() => setIsPlaying(!isPlaying)} className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${isPlaying ? 'bg-orange-600' : 'bg-blue-600'}`}>{isPlaying ? <Square size={14} /> : <Play size={14} />}<span>{isPlaying ? 'Stop' : 'Preview'}</span></button>
// // // // //             <button onClick={handleSave} className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"><Save size={14} /><span>Save</span></button>
// // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">Close</button>
// // // // //           </div>
// // // // //         </div>
// // // // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // //           <span>🦴 Selected Joint: {selectedJoint || 'None'}</span>
// // // // //           <span>📍 Root Pos: ({rootPosition.x.toFixed(2)}, {rootPosition.y.toFixed(2)}, {rootPosition.z.toFixed(2)})</span>
// // // // //           <span>🔧 Mode: rotate</span>
// // // // //           {strictMode && <span className="text-red-400">⚠️ Strict Mode ACTIVE</span>}
// // // // //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 H-Locked</span>}
// // // // //           {cameraLockVertical && <span className="text-yellow-400">🔒 V-Locked</span>}
// // // // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// // // // //           {strictViolation && <span className="text-red-400 animate-pulse">⚠️ {strictViolation}</span>}
// // // // //         </div>
// // // // //       </div>
      
// // // // //       {/* Main content */}
// // // // //       <div className="flex-1 flex min-h-0">
// // // // //         {/* 3D Viewport */}
// // // // //         <div className="flex-1 relative">
// // // // //           <Canvas shadows>
// // // // //             <PerspectiveCamera makeDefault position={[2, 1.5, 3]} />
// // // // //             <CustomOrbitControls cameraLockHorizontal={cameraLockHorizontal} cameraLockVertical={cameraLockVertical} />
// // // // //             <ambientLight intensity={0.6} />
// // // // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
// // // // //             <gridHelper args={[5, 20, '#3f51b5', '#1a1a2e']} position={[0, -PROPORTIONS.hipsY - 0.2, 0]} />
            
// // // // //             {/* Visual character preview */}
// // // // //             <CharacterPreview rotations={jointRotations} rootPosition={rootPosition} color="#ffaa44" />
            
// // // // //             {/* Onion skin ghosts */}
// // // // //             {showOnionSkin && (<OnionSkin keyframes={keyframes} currentTime={currentTime} isPlaying={isPlaying} rootPosition={rootPosition} opacity={onionSkinOpacity} />)}
            
// // // // //             {/* Transformable joints */}
// // // // //             {JOINTS.map(joint => (
// // // // //               <TransformableJoint
// // // // //                 key={joint.name}
// // // // //                 joint={joint}
// // // // //                 rotation={jointRotations[joint.name]}
// // // // //                 onRotate={handleRotate}
// // // // //                 selected={selectedJoint === joint.name}
// // // // //                 onSelect={setSelectedJoint}
// // // // //                 color={joint.color}
// // // // //                 transformSpace={transformSpace}
// // // // //                 axisLock={axisLock}
// // // // //                 visible={jointVisibility[joint.name] !== false}
// // // // //                 locked={jointLock[joint.name] === true}
// // // // //                 snapEnabled={snapEnabled}
// // // // //                 snapValue={snapValue}
// // // // //                 strictMode={strictMode}
// // // // //                 onStrictViolation={handleStrictViolation}
// // // // //                 rootPosition={rootPosition}
// // // // //                 allRotations={jointRotations}
// // // // //               />
// // // // //             ))}
// // // // //           </Canvas>
          
// // // // //           {/* Instructions */}
// // // // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // // // //             <p className="font-semibold">💡 Joint Animation System:</p>
// // // // //             <p>• Select a joint (sphere) → Rotate using gizmo</p>
// // // // //             <p>• Click "Move Body" and drag → Move entire character</p>
// // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// // // // //             <p>• Lower limbs AUTOMATICALLY follow upper limbs</p>
// // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// // // // //             <p className="text-green-400 mt-1">✓ ONLY joint rotations are saved - positions computed at runtime!</p>
// // // // //           </div>
// // // // //         </div>
        
// // // // //         {/* Right Panel */}
// // // // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // // // //           <BonePanel
// // // // //             selectedJoint={selectedJoint}
// // // // //             onSelectJoint={setSelectedJoint}
// // // // //             onToggleVisibility={toggleJointVisibility}
// // // // //             onToggleLock={toggleJointLock}
// // // // //             jointVisibility={jointVisibility}
// // // // //             jointLock={jointLock}
// // // // //           />
          
// // // // //           {showOnionSkin && (
// // // // //             <div className="mt-4">
// // // // //               <label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label>
// // // // //               <input type="range" min="0.1" max="0.6" step="0.05" value={onionSkinOpacity} onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))} className="w-full" />
// // // // //             </div>
// // // // //           )}
          
// // // // //           <div className="mt-4">
// // // // //             <button onClick={() => setShowKeyframeList(!showKeyframeList)} className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2">
// // // // //               <List size={14} />
// // // // //               <span>Keyframes ({keyframes.length})</span>
// // // // //             </button>
// // // // //           </div>
          
// // // // //           {strictMode && (
// // // // //             <div className="mt-4 p-2 bg-red-900/30 border border-red-700 rounded-lg">
// // // // //               <p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Mode Limits:</p>
// // // // //               <p className="text-xs text-gray-400">• Shoulders: ±90°</p>
// // // // //               <p className="text-xs text-gray-400">• Elbows: ±60°</p>
// // // // //               <p className="text-xs text-gray-400">• Hips: ±60°</p>
// // // // //               <p className="text-xs text-gray-400">• Knees: ±45°</p>
// // // // //               <p className="text-xs text-gray-400">• Head: ±30°</p>
// // // // //             </div>
// // // // //           )}
// // // // //         </div>
// // // // //       </div>
      
// // // // //       {/* Keyframe List Panel */}
// // // // //       {showKeyframeList && (
// // // // //         <div className="absolute bottom-24 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // //             {keyframes.map((kf, idx) => (
// // // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // // //                 <button onClick={() => { setCurrentTime(kf.time); applyKeyframePose(kf.time); }} className="px-2 py-0.5 bg-blue-600 rounded text-xs">Go</button>
// // // // //                 <button onClick={() => deleteKeyframe(kf.time)} className="px-2 py-0.5 bg-red-600 rounded text-xs">Del</button>
// // // // //               </div>
// // // // //             ))}
// // // // //           </div>
// // // // //         </div>
// // // // //       )}
      
// // // // //       {/* Timeline */}
// // // // //       <Timeline
// // // // //         duration={duration}
// // // // //         currentTime={currentTime}
// // // // //         keyframes={keyframes}
// // // // //         onTimeChange={(time) => { setCurrentTime(time); if (!isPlaying) applyKeyframePose(time); }}
// // // // //         onKeyframeAdd={captureKeyframe}
// // // // //         onKeyframeDelete={deleteKeyframe}
// // // // //         onDurationChange={setDuration}
// // // // //       />
// // // // //     </div>
// // // // //   );
// // // // // }







// // // // // // // ============================================================
// // // // // // // STICK FIGURE STUDIO - COMPLETE MotionEditor.jsx
// // // // // // // Joint-based animation editor that stores ONLY rotations
// // // // // // // Anatomical proportions based on H = Head Diameter = 0.5 units
// // // // // // // ============================================================

// // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // import { Canvas } from '@react-three/fiber';
// // // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Line, Sphere, Cylinder } from '@react-three/drei';
// // // // // // import * as THREE from 'three';
// // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // import { 
// // // // // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // // // // //   RotateCw, Lock, Unlock, Eye, EyeOff, Globe, Undo, Redo, 
// // // // // //   Target, Sparkles, Lock as LockIcon, MoveHorizontal, MoveVertical, AlertTriangle
// // // // // // } from 'lucide-react';

// // // // // // // ============================================================
// // // // // // // ANATOMICAL PROPORTIONS (H = Head Diameter = 0.5 units)
// // // // // // // Total Height = 5H = 2.5 units
// // // // // // // ============================================================
// // // // // // const H = 0.5;

// // // // // // const PROPORTIONS = {
// // // // // //   // Vertical positions (from bottom up, Y=0 at feet)
// // // // // //   feetY: 0,
// // // // // //   anklesY: 0.125 * H,      // 0.0625
// // // // // //   kneesY: 0.625 * H,       // 0.3125
// // // // // //   hipsY: 1.25 * H,         // 0.625
// // // // // //   waistY: 1.5 * H,         // 0.75
// // // // // //   // shouldersY: 1.875 * H,   // 0.9375
// // // // // //   shouldersY: 1.25 * H /*PROPORTIONS.hipsY*/ + 1.25 * H /*PROPORTIONS.torsoLength*/ * 0.7,   // 0.9375
// // // // // //   neckY: 2.125 * H,        // 1.0625
// // // // // //   headTopY: 2.5 * H,       // 1.25
  
// // // // // //   // Segment lengths
// // // // // //   footLength: 0.125 * H,   // 0.0625
// // // // // //   lowerLegLength: 0.625 * H, // 0.3125
// // // // // //   upperLegLength: 0.625 * H, // 0.3125
// // // // // //   lowerArmLength: 0.625 * H, // 0.3125
// // // // // //   upperArmLength: 0.625 * H, // 0.3125
// // // // // //   torsoLength: 1.25 * H,   // 0.625
// // // // // //   neckLength: 0.25 * H,    // 0.125
  
// // // // // //   // Widths X(Horizontal distance from torso)
// // // // // //   shoulderWidth: 0.1 * H, // 0.375
// // // // // //   // shoulderWidth: 0.75 * H, // 0.375
// // // // // //   hipWidth: 0.2 * H,       // 0.35
// // // // // //   // hipWidth: 0.7 * H,       // 0.35
// // // // // //   armThickness: 0.05 * H,  // 0.025
// // // // // //   legThickness: 0.06 * H,  // 0.03
// // // // // //   torsoThickness: 0.06 * H,// 0.03
// // // // // //   headRadius: 0.25 * H,    // 0.125
// // // // // //   jointRadius: 0.05 * H,   // 0.025
// // // // // // };

// // // // // // // ============================================================
// // // // // // // JOINT DEFINITIONS
// // // // // // // ============================================================
// // // // // // const JOINTS = [
// // // // // //   { name: 'torso', parent: null, color: 'rgb(255, 68, 208)', limits: { z: { min: -0.3, max: 0.3 } } },
// // // // // //   { name: 'head', parent: 'torso', color: '#e10e0e', limits: { z: { min: -0.5, max: 0.5 }, x: { min: -0.3, max: 0.3 } } },
// // // // // //   { name: 'leftShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -1.8, max: 0.8 }, x: { min: -0.5, max: 0.8 } } },
// // // // // //   { name: 'leftElbow', parent: 'leftShoulder', color: '#63ff44', limits: { z: { min: -1.2, max: 0.5 } } },
// // // // // //   { name: 'rightShoulder', parent: 'torso', color: '#63ff44', limits: { z: { min: -0.8, max: 1.8 }, x: { min: -0.8, max: 0.5 } } },
// // // // // //   { name: 'rightElbow', parent: 'rightShoulder', color: '#63ff44', limits: { z: { min: -0.5, max: 1.2 } } },
// // // // // //   { name: 'leftHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.2, max: 1.0 } } },
// // // // // //   { name: 'leftKnee', parent: 'leftHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } } },
// // // // // //   { name: 'rightHip', parent: 'torso', color: '#5444ff', limits: { z: { min: -1.0, max: 1.2 } } },
// // // // // //   { name: 'rightKnee', parent: 'rightHip', color: '#5444ff', limits: { z: { min: -0.8, max: 0.8 } } },
// // // // // // ];

// // // // // // // ============================================================
// // // // // // // COMMAND HISTORY (Undo/Redo)
// // // // // // // ============================================================
// // // // // // class CommandHistory {
// // // // // //   constructor(maxSize = 50) {
// // // // // //     this.undoStack = [];
// // // // // //     this.redoStack = [];
// // // // // //     this.maxSize = maxSize;
// // // // // //   }
  
// // // // // //   execute(command) {
// // // // // //     command.execute();
// // // // // //     this.undoStack.push(command);
// // // // // //     this.redoStack = [];
// // // // // //     if (this.undoStack.length > this.maxSize) this.undoStack.shift();
// // // // // //   }
  
// // // // // //   undo() {
// // // // // //     const command = this.undoStack.pop();
// // // // // //     if (command) { command.undo(); this.redoStack.push(command); }
// // // // // //   }
  
// // // // // //   redo() {
// // // // // //     const command = this.redoStack.pop();
// // // // // //     if (command) { command.execute(); this.undoStack.push(command); }
// // // // // //   }
  
// // // // // //   canUndo() { return this.undoStack.length > 0; }
// // // // // //   canRedo() { return this.redoStack.length > 0; }
// // // // // // }

// // // // // // class RotationCommand {
// // // // // //   constructor(jointName, oldRotation, newRotation, onUpdate) {
// // // // // //     this.jointName = jointName;
// // // // // //     this.oldRotation = { ...oldRotation };
// // // // // //     this.newRotation = { ...newRotation };
// // // // // //     this.onUpdate = onUpdate;
// // // // // //   }
  
// // // // // //   execute() {
// // // // // //     this.onUpdate(this.jointName, this.newRotation);
// // // // // //   }
  
// // // // // //   undo() {
// // // // // //     this.onUpdate(this.jointName, this.oldRotation);
// // // // // //   }
// // // // // // }

// // // // // // // ============================================================
// // // // // // // CUSTOM ORBIT CONTROLS WITH LOCKS
// // // // // // // ============================================================
// // // // // // function CustomOrbitControls({ cameraLockHorizontal, cameraLockVertical }) {
// // // // // //   const controlsRef = useRef();
// // // // // //   const lockedAzimuthRef = useRef(null);
// // // // // //   const lockedPolarRef = useRef(null);

// // // // // //   useEffect(() => {
// // // // // //     const controls = controlsRef.current;
// // // // // //     if (!controls) return;

// // // // // //     if (cameraLockHorizontal) {
// // // // // //       if (lockedAzimuthRef.current === null) {
// // // // // //         lockedAzimuthRef.current = controls.getAzimuthalAngle();
// // // // // //       }
// // // // // //     } else {
// // // // // //       lockedAzimuthRef.current = null;
// // // // // //     }

// // // // // //     if (cameraLockVertical) {
// // // // // //       if (lockedPolarRef.current === null) {
// // // // // //         lockedPolarRef.current = controls.getPolarAngle();
// // // // // //       }
// // // // // //     } else {
// // // // // //       lockedPolarRef.current = null;
// // // // // //     }

// // // // // //     if (lockedAzimuthRef.current !== null) {
// // // // // //       controls.minAzimuthAngle = lockedAzimuthRef.current;
// // // // // //       controls.maxAzimuthAngle = lockedAzimuthRef.current;
// // // // // //     } else {
// // // // // //       controls.minAzimuthAngle = -Infinity;
// // // // // //       controls.maxAzimuthAngle = Infinity;
// // // // // //     }

// // // // // //     if (lockedPolarRef.current !== null) {
// // // // // //       controls.minPolarAngle = lockedPolarRef.current;
// // // // // //       controls.maxPolarAngle = lockedPolarRef.current;
// // // // // //     } else {
// // // // // //       controls.minPolarAngle = 0;
// // // // // //       controls.maxPolarAngle = Math.PI;
// // // // // //     }

// // // // // //     controls.update();
// // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);

// // // // // //   return (
// // // // // //     <OrbitControls
// // // // // //       ref={controlsRef}
// // // // // //       enablePan
// // // // // //       enableZoom
// // // // // //       enableRotate
// // // // // //       zoomSpeed={1.2}
// // // // // //       panSpeed={0.8}
// // // // // //       rotateSpeed={1}
// // // // // //     />
// // // // // //   );
// // // // // // }

// // // // // // // ============================================================
// // // // // // // VISUAL CHARACTER PREVIEW (Computes positions from joint rotations)
// // // // // // // ============================================================
// // // // // // function CharacterPreview({ rotations, color = '#ffaa44' }) {
// // // // // //   const groupRef = useRef();
  
// // // // // //   // Compute world positions from joint rotations
// // // // // //   const computePositions = useCallback(() => {
// // // // // //     const r = rotations;
    
// // // // // //     // Torso position (root)
// // // // // //     const torsoPos = { x: 0, y: PROPORTIONS.hipsY, z: 0 };
    
// // // // // //     // Head position
// // // // // //     const headPos = { x: torsoPos.x, y: torsoPos.y + PROPORTIONS.torsoLength, z: torsoPos.z };
    
// // // // // //     // Left Arm chain
// // // // // //     const leftShoulderPos = { x: torsoPos.x - PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// // // // // //     const leftElbowPos = {
// // // // // //       x: leftShoulderPos.x - Math.sin(r.leftShoulder?.z || 0) * PROPORTIONS.upperArmLength,
// // // // // //       y: leftShoulderPos.y - Math.cos(r.leftShoulder?.z || 0) * PROPORTIONS.upperArmLength,
// // // // // //       z: leftShoulderPos.z,
// // // // // //     };
// // // // // //     const leftWristPos = {
// // // // // //       x: leftElbowPos.x - Math.sin(r.leftElbow?.z || 0) * PROPORTIONS.lowerArmLength,
// // // // // //       y: leftElbowPos.y - Math.cos(r.leftElbow?.z || 0) * PROPORTIONS.lowerArmLength,
// // // // // //       z: leftElbowPos.z,
// // // // // //     };
    
// // // // // //     // Right Arm chain
// // // // // //     const rightShoulderPos = { x: torsoPos.x + PROPORTIONS.shoulderWidth, y: torsoPos.y + PROPORTIONS.torsoLength * 0.7, z: torsoPos.z };
// // // // // //     const rightElbowPos = {
// // // // // //       x: rightShoulderPos.x + Math.sin(r.rightShoulder?.z || 0) * PROPORTIONS.upperArmLength,
// // // // // //       y: rightShoulderPos.y - Math.cos(r.rightShoulder?.z || 0) * PROPORTIONS.upperArmLength,
// // // // // //       z: rightShoulderPos.z,
// // // // // //     };
// // // // // //     const rightWristPos = {
// // // // // //       x: rightElbowPos.x + Math.sin(r.rightElbow?.z || 0) * PROPORTIONS.lowerArmLength,
// // // // // //       y: rightElbowPos.y - Math.cos(r.rightElbow?.z || 0) * PROPORTIONS.lowerArmLength,
// // // // // //       z: rightElbowPos.z,
// // // // // //     };
    
// // // // // //     // Left Leg chain
// // // // // //     const leftHipPos = { x: torsoPos.x - PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// // // // // //     const leftKneePos = {
// // // // // //       x: leftHipPos.x - Math.sin(r.leftHip?.z || 0) * PROPORTIONS.upperLegLength,
// // // // // //       y: leftHipPos.y - Math.cos(r.leftHip?.z || 0) * PROPORTIONS.upperLegLength,
// // // // // //       z: leftHipPos.z,
// // // // // //     };
// // // // // //     const leftAnklePos = {
// // // // // //       x: leftKneePos.x - Math.sin(r.leftKnee?.z || 0) * PROPORTIONS.lowerLegLength,
// // // // // //       y: leftKneePos.y - Math.cos(r.leftKnee?.z || 0) * PROPORTIONS.lowerLegLength,
// // // // // //       z: leftKneePos.z,
// // // // // //     };
// // // // // //     const leftToePos = {
// // // // // //       x: leftAnklePos.x,
// // // // // //       y: leftAnklePos.y - PROPORTIONS.footLength,
// // // // // //       z: leftAnklePos.z + 0.05,
// // // // // //     };
    
// // // // // //     // Right Leg chain
// // // // // //     const rightHipPos = { x: torsoPos.x + PROPORTIONS.hipWidth, y: torsoPos.y, z: torsoPos.z };
// // // // // //     const rightKneePos = {
// // // // // //       x: rightHipPos.x + Math.sin(r.rightHip?.z || 0) * PROPORTIONS.upperLegLength,
// // // // // //       y: rightHipPos.y - Math.cos(r.rightHip?.z || 0) * PROPORTIONS.upperLegLength,
// // // // // //       z: rightHipPos.z,
// // // // // //     };
// // // // // //     const rightAnklePos = {
// // // // // //       x: rightKneePos.x + Math.sin(r.rightKnee?.z || 0) * PROPORTIONS.lowerLegLength,
// // // // // //       y: rightKneePos.y - Math.cos(r.rightKnee?.z || 0) * PROPORTIONS.lowerLegLength,
// // // // // //       z: rightKneePos.z,
// // // // // //     };
// // // // // //     const rightToePos = {
// // // // // //       x: rightAnklePos.x,
// // // // // //       y: rightAnklePos.y - PROPORTIONS.footLength,
// // // // // //       z: rightAnklePos.z + 0.05,
// // // // // //     };
    
// // // // // //     return {
// // // // // //       torsoPos, headPos,
// // // // // //       leftShoulderPos, leftElbowPos, leftWristPos,
// // // // // //       rightShoulderPos, rightElbowPos, rightWristPos,
// // // // // //       leftHipPos, leftKneePos, leftAnklePos, leftToePos,
// // // // // //       rightHipPos, rightKneePos, rightAnklePos, rightToePos,
// // // // // //     };
// // // // // //   }, [rotations]);
  
// // // // // //   const pos = computePositions();
  
// // // // // //   // Helper to create a cylinder between two points
// // // // // //   const renderBone = (start, end, radius, boneColor, key) => {
// // // // // //     const startVec = new THREE.Vector3(start.x, start.y, start.z);
// // // // // //     const endVec = new THREE.Vector3(end.x, end.y, end.z);
// // // // // //     const direction = new THREE.Vector3().subVectors(endVec, startVec);
// // // // // //     const length = direction.length();
// // // // // //     if (length < 0.01) return null;
// // // // // //     const center = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
// // // // // //     const quaternion = new THREE.Quaternion().setFromUnitVectors(
// // // // // //       new THREE.Vector3(0, 1, 0),
// // // // // //       direction.clone().normalize()
// // // // // //     );
// // // // // //     return (
// // // // // //       <group key={key} position={center} quaternion={quaternion}>
// // // // // //         <Cylinder args={[radius, radius, length, 8]}>
// // // // // //           <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} />
// // // // // //         </Cylinder>
// // // // // //       </group>
// // // // // //     );
// // // // // //   };
  
// // // // // //   return (
// // // // // //     <group ref={groupRef}>
// // // // // //       {/* Torso */}
// // // // // //       {renderBone(pos.torsoPos, { x: pos.torsoPos.x, y: pos.torsoPos.y + PROPORTIONS.torsoLength, z: pos.torsoPos.z }, PROPORTIONS.torsoThickness, color, 'torso')}
      
// // // // // //       {/* Head */}
// // // // // //       <group position={[pos.headPos.x, pos.headPos.y + PROPORTIONS.headRadius, pos.headPos.z]}>
// // // // // //         <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
// // // // // //           <meshStandardMaterial color={color} roughness={0.2} />
// // // // // //         </Sphere>
// // // // // //         <Sphere args={[0.04, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// // // // // //           <meshStandardMaterial color="white" />
// // // // // //         </Sphere>
// // // // // //         <Sphere args={[0.04, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.01]}>
// // // // // //           <meshStandardMaterial color="white" />
// // // // // //         </Sphere>
// // // // // //         <Sphere args={[0.025, 16, 16]} position={[-0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// // // // // //           <meshStandardMaterial color="black" />
// // // // // //         </Sphere>
// // // // // //         <Sphere args={[0.025, 16, 16]} position={[0.08, 0.08, PROPORTIONS.headRadius + 0.05]}>
// // // // // //           <meshStandardMaterial color="black" />
// // // // // //         </Sphere>
// // // // // //       </group>
      
// // // // // //       {/* Left Arm */}
// // // // // //       {renderBone(pos.leftShoulderPos, pos.leftElbowPos, PROPORTIONS.armThickness, color, 'leftUpperArm')}
// // // // // //       {renderBone(pos.leftElbowPos, pos.leftWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'leftLowerArm')}
      
// // // // // //       {/* Right Arm */}
// // // // // //       {renderBone(pos.rightShoulderPos, pos.rightElbowPos, PROPORTIONS.armThickness, color, 'rightUpperArm')}
// // // // // //       {renderBone(pos.rightElbowPos, pos.rightWristPos, PROPORTIONS.armThickness * 0.9, '#ff9944', 'rightLowerArm')}
      
// // // // // //       {/* Left Leg */}
// // // // // //       {renderBone(pos.leftHipPos, pos.leftKneePos, PROPORTIONS.legThickness, color, 'leftUpperLeg')}
// // // // // //       {renderBone(pos.leftKneePos, pos.leftAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'leftLowerLeg')}
// // // // // //       {renderBone(pos.leftAnklePos, pos.leftToePos, 0.04, '#ff8844', 'leftFoot')}
      
// // // // // //       {/* Right Leg */}
// // // // // //       {renderBone(pos.rightHipPos, pos.rightKneePos, PROPORTIONS.legThickness, color, 'rightUpperLeg')}
// // // // // //       {renderBone(pos.rightKneePos, pos.rightAnklePos, PROPORTIONS.legThickness * 0.9, '#ff9944', 'rightLowerLeg')}
// // // // // //       {renderBone(pos.rightAnklePos, pos.rightToePos, 0.04, '#ff8844', 'rightFoot')}
      
// // // // // //       {/* Joint spheres for visual feedback */}
// // // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.leftShoulderPos.x, pos.leftShoulderPos.y, pos.leftShoulderPos.z]}>
// // // // // //         <meshStandardMaterial color="#ff8888" roughness={0.3} />
// // // // // //       </Sphere>
// // // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.rightShoulderPos.x, pos.rightShoulderPos.y, pos.rightShoulderPos.z]}>
// // // // // //         <meshStandardMaterial color="#ff8888" roughness={0.3} />
// // // // // //       </Sphere>
// // // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.leftElbowPos.x, pos.leftElbowPos.y, pos.leftElbowPos.z]}>
// // // // // //         <meshStandardMaterial color="#ffaa66" roughness={0.3} />
// // // // // //       </Sphere>
// // // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.rightElbowPos.x, pos.rightElbowPos.y, pos.rightElbowPos.z]}>
// // // // // //         <meshStandardMaterial color="#ffaa66" roughness={0.3} />
// // // // // //       </Sphere>
// // // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.leftHipPos.x, pos.leftHipPos.y, pos.leftHipPos.z]}>
// // // // // //         <meshStandardMaterial color="#ff8888" roughness={0.3} />
// // // // // //       </Sphere>
// // // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.rightHipPos.x, pos.rightHipPos.y, pos.rightHipPos.z]}>
// // // // // //         <meshStandardMaterial color="#ff8888" roughness={0.3} />
// // // // // //       </Sphere>
// // // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.leftKneePos.x, pos.leftKneePos.y, pos.leftKneePos.z]}>
// // // // // //         <meshStandardMaterial color="#ffaa66" roughness={0.3} />
// // // // // //       </Sphere>
// // // // // //       <Sphere args={[PROPORTIONS.jointRadius, 16, 16]} position={[pos.rightKneePos.x, pos.rightKneePos.y, pos.rightKneePos.z]}>
// // // // // //         <meshStandardMaterial color="#ffaa66" roughness={0.3} />
// // // // // //       </Sphere>
// // // // // //     </group>
// // // // // //   );
// // // // // // }

// // // // // // // ============================================================
// // // // // // // TRANSFORMABLE JOINT COMPONENT
// // // // // // // ============================================================
// // // // // // function TransformableJoint({ 
// // // // // //   joint, rotation, onRotate, selected, onSelect, color, transformSpace, axisLock, 
// // // // // //   visible, locked, snapEnabled, snapValue, strictMode, onStrictViolation 
// // // // // // }) {
// // // // // //   const groupRef = useRef();
// // // // // //   const startRotationRef = useRef(null);
  
// // // // // //   // Get joint position based on parent chain
// // // // // //   const getJointPosition = useCallback(() => {
// // // // // //     const positions = {
// // // // // //       torso: [0, PROPORTIONS.hipsY, 0],
// // // // // //       head: [0, PROPORTIONS.hipsY + PROPORTIONS.torsoLength, 0],
// // // // // //       leftShoulder: [-PROPORTIONS.shoulderWidth, PROPORTIONS.shouldersY, 0],
// // // // // //       rightShoulder: [PROPORTIONS.shoulderWidth, PROPORTIONS.shouldersY, 0],
// // // // // //       leftElbow: [-PROPORTIONS.shoulderWidth /*- PROPORTIONS.upperArmLength*/, PROPORTIONS.shouldersY - PROPORTIONS.upperArmLength, 0],
// // // // // //       rightElbow: [PROPORTIONS.shoulderWidth /*+ PROPORTIONS.upperArmLength*/, PROPORTIONS.shouldersY - PROPORTIONS.upperArmLength, 0],
// // // // // //       leftHip: [-PROPORTIONS.hipWidth, PROPORTIONS.hipsY, 0],
// // // // // //       rightHip: [PROPORTIONS.hipWidth, PROPORTIONS.hipsY, 0],
// // // // // //       leftKnee: [-PROPORTIONS.hipWidth, PROPORTIONS.hipsY - PROPORTIONS.upperLegLength, 0],
// // // // // //       rightKnee: [PROPORTIONS.hipWidth, PROPORTIONS.hipsY - PROPORTIONS.upperLegLength, 0],
// // // // // //     };
// // // // // //     return positions[joint.name] || [0, 0, 0];
// // // // // //   }, [joint.name]);
  
// // // // // //   const validateRotation = useCallback((rot) => {
// // // // // //     if (!strictMode || !joint.limits) return rot;
// // // // // //     let clamped = { ...rot };
// // // // // //     if (joint.limits.z) {
// // // // // //       if (rot.z < joint.limits.z.min) {
// // // // // //         clamped.z = joint.limits.z.min;
// // // // // //         onStrictViolation?.(`${joint.name} rotation limited`);
// // // // // //       } else if (rot.z > joint.limits.z.max) {
// // // // // //         clamped.z = joint.limits.z.max;
// // // // // //         onStrictViolation?.(`${joint.name} rotation limited`);
// // // // // //       }
// // // // // //     }
// // // // // //     if (joint.limits.x) {
// // // // // //       if (rot.x < joint.limits.x.min) {
// // // // // //         clamped.x = joint.limits.x.min;
// // // // // //       } else if (rot.x > joint.limits.x.max) {
// // // // // //         clamped.x = joint.limits.x.max;
// // // // // //       }
// // // // // //     }
// // // // // //     return clamped;
// // // // // //   }, [strictMode, joint, onStrictViolation]);
  
// // // // // //   const applySnapping = useCallback((rot) => {
// // // // // //     if (!snapEnabled) return rot;
// // // // // //     const snapRad = snapValue;
// // // // // //     return {
// // // // // //       x: Math.round(rot.x / snapRad) * snapRad,
// // // // // //       y: Math.round(rot.y / snapRad) * snapRad,
// // // // // //       z: Math.round(rot.z / snapRad) * snapRad,
// // // // // //     };
// // // // // //   }, [snapEnabled, snapValue]);
  
// // // // // //   const handleTransformStart = useCallback(() => {
// // // // // //     if (groupRef.current) {
// // // // // //       startRotationRef.current = groupRef.current.rotation.clone();
// // // // // //     }
// // // // // //   }, []);
  
// // // // // //   const handleTransformChange = useCallback(() => {
// // // // // //     if (!groupRef.current) return;
// // // // // //     let newRot = groupRef.current.rotation;
// // // // // //     let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
// // // // // //     let snapped = applySnapping(validated);
    
// // // // // //     if (snapped.x !== newRot.x || snapped.z !== newRot.z) {
// // // // // //       groupRef.current.rotation.set(snapped.x, snapped.y, snapped.z);
// // // // // //     }
// // // // // //     onRotate(joint.name, snapped);
// // // // // //   }, [onRotate, joint, validateRotation, applySnapping]);
  
// // // // // //   const getAxisVisibility = () => {
// // // // // //     switch(axisLock) {
// // // // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // // // //       default: return { showX: true, showY: true, showZ: true };
// // // // // //     }
// // // // // //   };
  
// // // // // //   const position = getJointPosition();
// // // // // //   const currentRot = rotation || { x: 0, y: 0, z: 0 };
  
// // // // // //   // Update group rotation when parent rotation changes (for playback)
// // // // // //   useEffect(() => {
// // // // // //     if (groupRef.current) {
// // // // // //       groupRef.current.rotation.set(currentRot.x, currentRot.y, currentRot.z);
// // // // // //     }
// // // // // //   }, [currentRot]);
  
// // // // // //   if (!visible) return null;
  
// // // // // //   return (
// // // // // //     <>
// // // // // //       <group ref={groupRef} position={position} rotation={[currentRot.x, currentRot.y, currentRot.z]}>
// // // // // //         <mesh onClick={() => !locked && onSelect(joint.name)}>
// // // // // //           <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
// // // // // //           <meshStandardMaterial 
// // // // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // // // //             emissive={selected ? '#ff0000' : '#000000'} 
// // // // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // // // //             transparent={locked}
// // // // // //             opacity={locked ? 0.5 : 1}
// // // // // //           />
// // // // // //         </mesh>
// // // // // //         {selected && !locked && (
// // // // // //           <mesh>
// // // // // //             <ringGeometry args={[PROPORTIONS.jointRadius * 1.3, PROPORTIONS.jointRadius * 1.5, 32]} />
// // // // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // // // //           </mesh>
// // // // // //         )}
// // // // // //       </group>
// // // // // //       {selected && !locked && groupRef.current && (
// // // // // //         <TransformControls 
// // // // // //           object={groupRef.current} 
// // // // // //           mode="rotate" 
// // // // // //           space={transformSpace === 'world' ? 'world' : 'local'} 
// // // // // //           size={0.6} 
// // // // // //           {...getAxisVisibility()} 
// // // // // //           onMouseDown={handleTransformStart}
// // // // // //           onObjectChange={handleTransformChange} 
// // // // // //         />
// // // // // //       )}
// // // // // //     </>
// // // // // //   );
// // // // // // }

// // // // // // function TransformableJoint1({ 
// // // // // //   joint, onRotate, selected, onSelect, color, transformSpace, axisLock, 
// // // // // //   visible, locked, snapEnabled, snapValue, strictMode, onStrictViolation, rotation
// // // // // // }) {
// // // // // //   const groupRef = useRef();
// // // // // //   const [currentRotation, setCurrentRotation] = useState({ x: 0, y: 0, z: 0 });
  
// // // // // //   // Get joint position based on parent chain
// // // // // //   const getJointPosition = useCallback(() => {
// // // // // //     // For demo, return default positions
// // // // // //     // In full implementation, compute from parent rotations
// // // // // //     const positions = {
// // // // // //       torso: [0, PROPORTIONS.hipsY, 0],
// // // // // //       head: [0, PROPORTIONS.hipsY + PROPORTIONS.torsoLength, 0],
// // // // // //       leftShoulder: [-PROPORTIONS.shoulderWidth, PROPORTIONS.shouldersY, 0],
// // // // // //       rightShoulder: [PROPORTIONS.shoulderWidth, PROPORTIONS.shouldersY, 0],
// // // // // //       leftElbow: [-PROPORTIONS.shoulderWidth - PROPORTIONS.upperArmLength, PROPORTIONS.shouldersY - PROPORTIONS.upperArmLength, 0],
// // // // // //       rightElbow: [PROPORTIONS.shoulderWidth + PROPORTIONS.upperArmLength, PROPORTIONS.shouldersY - PROPORTIONS.upperArmLength, 0],
// // // // // //       leftHip: [-PROPORTIONS.hipWidth, PROPORTIONS.hipsY, 0],
// // // // // //       rightHip: [PROPORTIONS.hipWidth, PROPORTIONS.hipsY, 0],
// // // // // //       leftKnee: [-PROPORTIONS.hipWidth, PROPORTIONS.hipsY - PROPORTIONS.upperLegLength, 0],
// // // // // //       rightKnee: [PROPORTIONS.hipWidth, PROPORTIONS.hipsY - PROPORTIONS.upperLegLength, 0],
// // // // // //     };
// // // // // //     return positions[joint.name] || [0, 0, 0];
// // // // // //   }, [joint.name]);
  
// // // // // //   const validateRotation = useCallback((rot) => {
// // // // // //     if (!strictMode || !joint.limits) return rot;
// // // // // //     let clamped = { ...rot };
// // // // // //     if (joint.limits.z) {
// // // // // //       if (rot.z < joint.limits.z.min) {
// // // // // //         clamped.z = joint.limits.z.min;
// // // // // //         onStrictViolation?.(`${joint.name} rotation limited`);
// // // // // //       } else if (rot.z > joint.limits.z.max) {
// // // // // //         clamped.z = joint.limits.z.max;
// // // // // //         onStrictViolation?.(`${joint.name} rotation limited`);
// // // // // //       }
// // // // // //     }
// // // // // //     if (joint.limits.x) {
// // // // // //       if (rot.x < joint.limits.x.min) {
// // // // // //         clamped.x = joint.limits.x.min;
// // // // // //       } else if (rot.x > joint.limits.x.max) {
// // // // // //         clamped.x = joint.limits.x.max;
// // // // // //       }
// // // // // //     }
// // // // // //     return clamped;
// // // // // //   }, [strictMode, joint, onStrictViolation]);
  
// // // // // //   const applySnapping = useCallback((rot) => {
// // // // // //     if (!snapEnabled) return rot;
// // // // // //     const snapRad = snapValue;
// // // // // //     return {
// // // // // //       x: Math.round(rot.x / snapRad) * snapRad,
// // // // // //       y: Math.round(rot.y / snapRad) * snapRad,
// // // // // //       z: Math.round(rot.z / snapRad) * snapRad,
// // // // // //     };
// // // // // //   }, [snapEnabled, snapValue]);
  
// // // // // //   const handleChange = useCallback(() => {
// // // // // //     if (!groupRef.current) return;
// // // // // //     let newRot = groupRef.current.rotation;
// // // // // //     let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
// // // // // //     let snapped = applySnapping(validated);
    
// // // // // //     if (snapped.x !== newRot.x || snapped.z !== newRot.z) {
// // // // // //       groupRef.current.rotation.set(snapped.x, snapped.y, snapped.z);
// // // // // //     }
// // // // // //     setCurrentRotation(snapped);
// // // // // //     onRotate(joint.name, snapped);
// // // // // //   }, [onRotate, joint, validateRotation, applySnapping]);
  
// // // // // //   const getAxisVisibility = () => {
// // // // // //     switch(axisLock) {
// // // // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // // // //       default: return { showX: true, showY: true, showZ: true };
// // // // // //     }
// // // // // //   };
  
// // // // // //   const position = getJointPosition();
  
// // // // // //   if (!visible) return null;
  
// // // // // //   return (
// // // // // //     <>
// // // // // //       <group ref={groupRef} position={position} rotation={[currentRotation.x, currentRotation.y, currentRotation.z]}>
// // // // // //         <mesh onClick={() => !locked && onSelect(joint.name)}>
// // // // // //           <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
// // // // // //           <meshStandardMaterial 
// // // // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // // // //             emissive={selected ? '#ff0000' : '#000000'} 
// // // // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // // // //             transparent={locked}
// // // // // //             opacity={locked ? 0.5 : 1}
// // // // // //           />
// // // // // //         </mesh>
// // // // // //         {selected && !locked && (
// // // // // //           <mesh>
// // // // // //             <ringGeometry args={[PROPORTIONS.jointRadius * 1.3, PROPORTIONS.jointRadius * 1.5, 32]} />
// // // // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // // // //           </mesh>
// // // // // //         )}
// // // // // //       </group>
// // // // // //       {selected && !locked && groupRef.current && (
// // // // // //         <TransformControls 
// // // // // //           object={groupRef.current} 
// // // // // //           mode="rotate" 
// // // // // //           space={transformSpace === 'world' ? 'world' : 'local'} 
// // // // // //           size={0.6} 
// // // // // //           {...getAxisVisibility()} 
// // // // // //           onObjectChange={handleChange} 
// // // // // //         />
// // // // // //       )}
// // // // // //     </>
// // // // // //   );
// // // // // // }

// // // // // // // ============================================================
// // // // // // // BONE HIERARCHY PANEL
// // // // // // // ============================================================
// // // // // // function BonePanel({ selectedJoint, onSelectJoint, onToggleVisibility, onToggleLock, jointVisibility, jointLock }) {
// // // // // //   return (
// // // // // //     <div className="bg-gray-800 rounded-lg p-3">
// // // // // //       <h3 className="text-sm font-semibold mb-2 flex items-center">
// // // // // //         <Bone size={14} className="mr-2" />
// // // // // //         Joint Hierarchy
// // // // // //       </h3>
// // // // // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // //         {JOINTS.map(joint => {
// // // // // //           const isVisible = jointVisibility[joint.name] !== false;
// // // // // //           const isLocked = jointLock[joint.name] === true;
// // // // // //           const indent = joint.parent ? 20 : 0;
          
// // // // // //           return (
// // // // // //             <div 
// // // // // //               key={joint.name}
// // // // // //               className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${
// // // // // //                 selectedJoint === joint.name ? 'bg-blue-600' : ''
// // // // // //               }`}
// // // // // //               onClick={() => onSelectJoint(joint.name)}
// // // // // //               style={{ marginLeft: indent }}
// // // // // //             >
// // // // // //               <div className="flex items-center space-x-2">
// // // // // //                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: joint.color }} />
// // // // // //                 <span className="text-xs">{joint.name}</span>
// // // // // //               </div>
// // // // // //               <div className="flex space-x-1">
// // // // // //                 <button
// // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleVisibility(joint.name); }}
// // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // //                   title={isVisible ? 'Hide' : 'Show'}
// // // // // //                 >
// // // // // //                   {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
// // // // // //                 </button>
// // // // // //                 <button
// // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleLock(joint.name); }}
// // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // //                   title={isLocked ? 'Unlock' : 'Lock'}
// // // // // //                 >
// // // // // //                   {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
// // // // // //                 </button>
// // // // // //               </div>
// // // // // //             </div>
// // // // // //           );
// // // // // //         })}
// // // // // //       </div>
// // // // // //     </div>
// // // // // //   );
// // // // // // }

// // // // // // // ============================================================
// // // // // // // ONION SKIN (Ghost frames)
// // // // // // // ============================================================
// // // // // // function OnionSkin({ keyframes, currentTime, isPlaying, opacity = 0.3 }) {
// // // // // //   const [ghostFrames, setGhostFrames] = useState([]);
  
// // // // // //   useEffect(() => {
// // // // // //     if (!isPlaying && keyframes.length > 0) {
// // // // // //       let prevKf = null;
// // // // // //       let nextKf = null;
      
// // // // // //       for (let i = 0; i < keyframes.length; i++) {
// // // // // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // // // // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // // // // //       }
      
// // // // // //       const ghosts = [];
// // // // // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, color: '#44ff44' });
// // // // // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, color: '#ffaa44' });
      
// // // // // //       setGhostFrames(ghosts);
// // // // // //     } else {
// // // // // //       setGhostFrames([]);
// // // // // //     }
// // // // // //   }, [currentTime, keyframes, isPlaying, opacity]);
  
// // // // // //   if (ghostFrames.length === 0) return null;
  
// // // // // //   return (
// // // // // //     <>
// // // // // //       {ghostFrames.map((ghost, idx) => (
// // // // // //         <group key={idx}>
// // // // // //           <CharacterPreview rotations={ghost.keyframe.joints || {}} color={ghost.color} />
// // // // // //         </group>
// // // // // //       ))}
// // // // // //     </>
// // // // // //   );
// // // // // // }

// // // // // // // ============================================================
// // // // // // // MAIN MOTION EDITOR COMPONENT
// // // // // // // ============================================================
// // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // //   const [selectedJoint, setSelectedJoint] = useState(null);
// // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // // // //   const [transformSpace, setTransformSpace] = useState('world');
// // // // // //   const [axisLock, setAxisLock] = useState('none');
// // // // // //   const [jointVisibility, setJointVisibility] = useState({});
// // // // // //   const [jointLock, setJointLock] = useState({});
// // // // // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// // // // // //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// // // // // //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// // // // // //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// // // // // //   const [snapEnabled, setSnapEnabled] = useState(false);
// // // // // //   const [snapValue, setSnapValue] = useState(0.1);
// // // // // //   const [strictMode, setStrictMode] = useState(false);
// // // // // //   const [strictViolation, setStrictViolation] = useState(null);
// // // // // //   const [jointRotations, setJointRotations] = useState({});
  
// // // // // //   const animationRef = useRef();
// // // // // //   const lastKeyframeTimeRef = useRef(0);
// // // // // //   const commandHistory = useRef(new CommandHistory());
// // // // // //   const violationTimeoutRef = useRef(null);
  
// // // // // //   // Load initial rotations from motion if provided
// // // // // //   useEffect(() => {
// // // // // //     if (motion?.animation_data?.joints) {
// // // // // //       const loadedRotations = {};
// // // // // //       Object.entries(motion.animation_data.joints).forEach(([name, data]) => {
// // // // // //         if (data.x && data.x.length > 0) {
// // // // // //           loadedRotations[name] = { x: data.x[0][1], y: data.y?.[0]?.[1] || 0, z: data.z?.[0]?.[1] || 0 };
// // // // // //         }
// // // // // //       });
// // // // // //       setJointRotations(loadedRotations);
// // // // // //       if (motion.animation_data.duration) setDuration(motion.animation_data.duration);
// // // // // //     }
// // // // // //   }, [motion]);
  
// // // // // //   const handleStrictViolation = useCallback((message) => {
// // // // // //     setStrictViolation(message);
// // // // // //     if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
// // // // // //     violationTimeoutRef.current = setTimeout(() => setStrictViolation(null), 2000);
// // // // // //   }, []);
  
// // // // // //   const handleRotate = useCallback((jointName, rotation) => {
// // // // // //     setJointRotations(prev => ({ ...prev, [jointName]: { x: rotation.x, y: rotation.y, z: rotation.z } }));
    
// // // // // //     if (autoKeyframe && !isPlaying) {
// // // // // //       const now = Date.now();
// // // // // //       if (now - lastKeyframeTimeRef.current > 100) {
// // // // // //         lastKeyframeTimeRef.current = now;
// // // // // //         captureKeyframe();
// // // // // //       }
// // // // // //     }
// // // // // //   }, [autoKeyframe, isPlaying]);
  
// // // // // //   const captureKeyframe = useCallback(() => {
// // // // // //     setKeyframes(prev => {
// // // // // //       const newKeyframe = {
// // // // // //         time: currentTime,
// // // // // //         joints: { ...jointRotations }
// // // // // //       };

// // // // // //       const existingIndex = prev.findIndex(
// // // // // //         kf => Math.abs(kf.time - currentTime) < 0.05
// // // // // //       );

// // // // // //       let updated;

// // // // // //       if (existingIndex !== -1) {
// // // // // //         updated = [...prev];
// // // // // //         updated[existingIndex] = newKeyframe;
// // // // // //       } else {
// // // // // //         updated = [...prev, newKeyframe];
// // // // // //       }

// // // // // //       updated.sort((a, b) => a.time - b.time);

// // // // // //       // Visual feedback
// // // // // //       const btn = document.getElementById('captureBtn');
// // // // // //       if (btn) {
// // // // // //         btn.classList.add('bg-green-600');
// // // // // //         setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // //       }

// // // // // //       return updated;
// // // // // //     });
// // // // // //   }, [currentTime, jointRotations]);

// // // // // //   const captureKeyframe1 = useCallback(() => {
// // // // // //     const newKeyframe = {
// // // // // //       time: currentTime,
// // // // // //       joints: { ...jointRotations }
// // // // // //     };
    
// // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // //     let newKeyframes;
// // // // // //     if (existingIndex !== -1) {
// // // // // //       newKeyframes = [...keyframes];
// // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // //     } else {
// // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // //     }
// // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // //     setKeyframes(newKeyframes);
// // // // // //     // setKeyframes(prev => {
// // // // // //     //   const newKeyframe = {
// // // // // //     //     time: currentTime,
// // // // // //     //     joints: { ...jointRotations }
// // // // // //     //   };

// // // // // //     //   const existingIndex = prev.findIndex(
// // // // // //     //     kf => Math.abs(kf.time - currentTime) < 0.05
// // // // // //     //   );

// // // // // //     //   let updated;

// // // // // //     //   if (existingIndex !== -1) {
// // // // // //     //     updated = [...prev];
// // // // // //     //     updated[existingIndex] = newKeyframe;
// // // // // //     //   } else {
// // // // // //     //     updated = [...prev, newKeyframe];
// // // // // //     //   }

// // // // // //     //   updated.sort((a, b) => a.time - b.time);

// // // // // //     //   return updated;
// // // // // //     // });
    
// // // // // //     const btn = document.getElementById('captureBtn');
// // // // // //     if (btn) {
// // // // // //       btn.classList.add('bg-green-600');
// // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // //     }
// // // // // //   }, [currentTime, keyframes, jointRotations]);
  
// // // // // //   const applyKeyframePose = useCallback((time) => {
// // // // // //     if (keyframes.length === 0) return;
    
// // // // // //     let prevKf = null;
// // // // // //     let nextKf = null;
    
// // // // // //     for (let i = 0; i < keyframes.length; i++) {
// // // // // //       if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // // // //       if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // // // //     }
// // // // // //     if (!prevKf) prevKf = keyframes[0];
// // // // // //     if (!nextKf) nextKf = keyframes[keyframes.length - 1];
    
// // // // // //     let t = 0;
// // // // // //     if (prevKf.time !== nextKf.time) t = (time - prevKf.time) / (nextKf.time - prevKf.time);
    
// // // // // //     const newRotations = {};
// // // // // //     Object.keys(prevKf.joints).forEach(jointName => {
// // // // // //       if (jointLock[jointName]) return;
// // // // // //       const prevRot = prevKf.joints[jointName];
// // // // // //       const nextRot = nextKf.joints[jointName];
// // // // // //       if (prevRot && nextRot) {
// // // // // //         newRotations[jointName] = {
// // // // // //           x: prevRot.x + (nextRot.x - prevRot.x) * t,
// // // // // //           y: prevRot.y + (nextRot.y - prevRot.y) * t,
// // // // // //           z: prevRot.z + (nextRot.z - prevRot.z) * t,
// // // // // //         };
// // // // // //       } else if (prevRot) {
// // // // // //         newRotations[jointName] = { ...prevRot };
// // // // // //       }
// // // // // //     });
// // // // // //     setJointRotations(prev => ({ ...prev, ...newRotations }));
// // // // // //   }, [keyframes, jointLock]);
  
// // // // // //   // Preview animation 
// // // // // //    useEffect(() => {
// // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // //       const startTime = performance.now() / 1000;
// // // // // //       const animate = () => {
// // // // // //         const now = performance.now() / 1000;
// // // // // //         const elapsed = now - startTime;
// // // // // //         let animTime = elapsed % duration;
// // // // // //         setCurrentTime(animTime);
// // // // // //         applyKeyframePose(animTime);
// // // // // //         if (isPlaying) animationRef.current = requestAnimationFrame(animate);
// // // // // //       };
// // // // // //       animate();
// // // // // //       return () => { if (animationRef.current) cancelAnimationFrame(animationRef.current); };
// // // // // //     }
// // // // // //   }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
// // // // // //   const convertToAnimationData = () => {
// // // // // //     const data = { name: motionName, duration, loop: false, joints: {} };
// // // // // //     JOINTS.forEach(j => { data.joints[j.name] = { x: [], y: [], z: [] }; });
// // // // // //     keyframes.forEach(kf => {
// // // // // //       Object.entries(kf.joints).forEach(([name, rot]) => {
// // // // // //         if (data.joints[name]) {
// // // // // //           data.joints[name].x.push([kf.time, rot.x]);
// // // // // //           data.joints[name].y.push([kf.time, rot.y]);
// // // // // //           data.joints[name].z.push([kf.time, rot.z]);
// // // // // //         }
// // // // // //       });
// // // // // //     });
// // // // // //     return data;
// // // // // //   };
  
// // // // // //   const handleSave = () => {
// // // // // //     if (keyframes.length === 0) { alert('Please add at least one keyframe before saving'); return; }
// // // // // //     const animationData = convertToAnimationData();
// // // // // //     onSave({ name: motionName, duration, loop: false, animation_data: animationData });
// // // // // //   };
  
// // // // // //   const deleteKeyframe = (time) => { setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05)); };
// // // // // //   const resetPose = () => setJointRotations({});
// // // // // //   const handleUndo = () => commandHistory.current.undo();
// // // // // //   const handleRedo = () => commandHistory.current.redo();
  
// // // // // //   const toggleJointVisibility = (jointName) => { setJointVisibility(prev => ({ ...prev, [jointName]: !prev[jointName] })); };
// // // // // //   const toggleJointLock = (jointName) => { setJointLock(prev => ({ ...prev, [jointName]: !prev[jointName] })); };
  
// // // // // //   // Keyboard shortcuts
// // // // // //   useEffect(() => {
// // // // // //     const handleKeyDown = (e) => {
// // // // // //       if (e.key === 'k' && !e.ctrlKey) { e.preventDefault(); captureKeyframe(); }
// // // // // //       if (e.key === ' ' && !e.ctrlKey) { e.preventDefault(); setIsPlaying(!isPlaying); }
// // // // // //       if (e.ctrlKey && e.key === 'z') { e.preventDefault(); handleUndo(); }
// // // // // //       if (e.ctrlKey && e.key === 'y') { e.preventDefault(); handleRedo(); }
// // // // // //     };
// // // // // //     window.addEventListener('keydown', handleKeyDown);
// // // // // //     return () => window.removeEventListener('keydown', handleKeyDown);
// // // // // //   }, [captureKeyframe, isPlaying]);
  
// // // // // //   return (
// // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // //       {/* Header */}
// // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // // //           <div className="flex items-center space-x-4">
// // // // // //             <h2 className="text-xl font-bold">Joint Animation Editor</h2>
// // // // // //             <input type="text" value={motionName} onChange={(e) => setMotionName(e.target.value)} className="px-3 py-1 bg-gray-700 rounded-lg text-sm" placeholder="Motion name" />
// // // // // //           </div>
// // // // // //           <div className="flex space-x-2 flex-wrap gap-1">
// // // // // //             <button onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')} className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs"><Globe size={14} /><span>{transformSpace}</span></button>
// // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // //               {['none', 'x', 'y', 'z'].map(lock => (<button key={lock} onClick={() => setAxisLock(lock)} className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}>{lock.toUpperCase()}</button>))}
// // // // // //             </div>
// // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // //               <button onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`}><MoveHorizontal size={12} /><LockIcon size={10} /></button>
// // // // // //               <button onClick={() => setCameraLockVertical(!cameraLockVertical)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`}><MoveVertical size={12} /><LockIcon size={10} /></button>
// // // // // //             </div>
// // // // // //             <button onClick={() => setStrictMode(!strictMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${strictMode ? 'bg-red-600' : 'bg-gray-700'}`}><AlertTriangle size={12} /><span>Strict</span></button>
// // // // // //             <button onClick={() => setSnapEnabled(!snapEnabled)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'}`}><Target size={14} /><span>Snap</span></button>
// // // // // //             {snapEnabled && (<select value={snapValue} onChange={(e) => setSnapValue(parseFloat(e.target.value))} className="px-1 py-1 bg-gray-700 rounded text-xs"><option value={0.05}>5°</option><option value={0.1}>10°</option><option value={0.25}>25°</option><option value={0.5}>45°</option></select>)}
// // // // // //             <button onClick={() => setAutoKeyframe(!autoKeyframe)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${autoKeyframe ? 'bg-green-600' : 'bg-gray-700'}`}><Camera size={14} /><span>Auto Key</span></button>
// // // // // //             <button onClick={() => setShowOnionSkin(!showOnionSkin)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'}`}><Sparkles size={14} /><span>Ghost</span></button>
// // // // // //             <button onClick={handleUndo} disabled={!commandHistory.current.canUndo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"><Undo size={14} /></button>
// // // // // //             <button onClick={handleRedo} disabled={!commandHistory.current.canRedo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"><Redo size={14} /></button>
// // // // // //             <button id="captureBtn" onClick={captureKeyframe} className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs"><Bone size={14} /><span>Add Key</span></button>
// // // // // //             <button onClick={resetPose} className="px-2 py-1 bg-purple-600 rounded-lg"><RotateCcw size={14} /></button>
// // // // // //             <button onClick={() => setIsPlaying(!isPlaying)} className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${isPlaying ? 'bg-orange-600' : 'bg-blue-600'}`}>{isPlaying ? <Square size={14} /> : <Play size={14} />}<span>{isPlaying ? 'Stop' : 'Preview'}</span></button>
// // // // // //             <button onClick={handleSave} className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"><Save size={14} /><span>Save</span></button>
// // // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">Close</button>
// // // // // //           </div>
// // // // // //         </div>
// // // // // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // //           <span>🦴 Selected Joint: {selectedJoint || 'None'}</span>
// // // // // //           <span>🔧 Mode: rotate</span>
// // // // // //           {strictMode && <span className="text-red-400">⚠️ Strict Mode ACTIVE</span>}
// // // // // //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 H-Locked</span>}
// // // // // //           {cameraLockVertical && <span className="text-yellow-400">🔒 V-Locked</span>}
// // // // // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// // // // // //           {strictViolation && <span className="text-red-400 animate-pulse">⚠️ {strictViolation}</span>}
// // // // // //         </div>
// // // // // //       </div>
      
// // // // // //       {/* Main content */}
// // // // // //       <div className="flex-1 flex min-h-0">
// // // // // //         {/* 3D Viewport */}
// // // // // //         <div className="flex-1 relative">
// // // // // //           <Canvas shadows>
// // // // // //             <PerspectiveCamera makeDefault position={[2, 1.5, 3]} />
// // // // // //             <CustomOrbitControls cameraLockHorizontal={cameraLockHorizontal} cameraLockVertical={cameraLockVertical} />
// // // // // //             <ambientLight intensity={0.6} />
// // // // // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
// // // // // //             <gridHelper args={[5, 20, '#3f51b5', '#1a1a2e']} position={[0, -PROPORTIONS.hipsY - 0.2, 0]} />
            
// // // // // //             {/* Visual character preview */}
// // // // // //             <CharacterPreview rotations={jointRotations} color="#ffaa44" />
            
// // // // // //             {/* Onion skin ghosts */}
// // // // // //             {showOnionSkin && (<OnionSkin keyframes={keyframes} currentTime={currentTime} isPlaying={isPlaying} opacity={onionSkinOpacity} />)}
            
// // // // // //             {/* Transformable joints */}
// // // // // //             {JOINTS.map(joint => (
// // // // // //               <TransformableJoint
// // // // // //                 key={joint.name}
// // // // // //                 joint={joint}
// // // // // //                 rotation={jointRotations[joint.name] /*|| { x:0, y:0, z:0 }*/}
// // // // // //                 onRotate={handleRotate}
// // // // // //                 selected={selectedJoint === joint.name}
// // // // // //                 onSelect={setSelectedJoint}
// // // // // //                 color={joint.color}
// // // // // //                 transformSpace={transformSpace}
// // // // // //                 axisLock={axisLock}
// // // // // //                 visible={jointVisibility[joint.name] !== false}
// // // // // //                 locked={jointLock[joint.name] === true}
// // // // // //                 snapEnabled={snapEnabled}
// // // // // //                 snapValue={snapValue}
// // // // // //                 strictMode={strictMode}
// // // // // //                 onStrictViolation={handleStrictViolation}
// // // // // //               />
// // // // // //             ))}
// // // // // //           </Canvas>
          
// // // // // //           {/* Instructions */}
// // // // // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // // // // //             <p className="font-semibold">💡 Joint Animation System:</p>
// // // // // //             <p>• Select a joint (sphere) → Rotate using gizmo</p>
// // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// // // // // //             <p>• Lower limbs AUTOMATICALLY follow upper limbs</p>
// // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// // // // // //             <p className="text-green-400 mt-1">✓ ONLY joint rotations are saved - positions computed at runtime!</p>
// // // // // //           </div>
// // // // // //         </div>
        
// // // // // //         {/* Right Panel */}
// // // // // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // // // // //           <BonePanel
// // // // // //             selectedJoint={selectedJoint}
// // // // // //             onSelectJoint={setSelectedJoint}
// // // // // //             onToggleVisibility={toggleJointVisibility}
// // // // // //             onToggleLock={toggleJointLock}
// // // // // //             jointVisibility={jointVisibility}
// // // // // //             jointLock={jointLock}
// // // // // //           />
          
// // // // // //           {showOnionSkin && (
// // // // // //             <div className="mt-4">
// // // // // //               <label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label>
// // // // // //               <input type="range" min="0.1" max="0.6" step="0.05" value={onionSkinOpacity} onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))} className="w-full" />
// // // // // //             </div>
// // // // // //           )}
          
// // // // // //           <div className="mt-4">
// // // // // //             <button onClick={() => setShowKeyframeList(!showKeyframeList)} className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2">
// // // // // //               <List size={14} />
// // // // // //               <span>Keyframes ({keyframes.length})</span>
// // // // // //             </button>
// // // // // //           </div>
          
// // // // // //           {strictMode && (
// // // // // //             <div className="mt-4 p-2 bg-red-900/30 border border-red-700 rounded-lg">
// // // // // //               <p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Mode Limits:</p>
// // // // // //               <p className="text-xs text-gray-400">• Shoulders: ±90°</p>
// // // // // //               <p className="text-xs text-gray-400">• Elbows: ±60°</p>
// // // // // //               <p className="text-xs text-gray-400">• Hips: ±60°</p>
// // // // // //               <p className="text-xs text-gray-400">• Knees: ±45°</p>
// // // // // //               <p className="text-xs text-gray-400">• Head: ±30°</p>
// // // // // //             </div>
// // // // // //           )}
// // // // // //         </div>
// // // // // //       </div>
      
// // // // // //       {/* Keyframe List Panel */}
// // // // // //       {showKeyframeList && (
// // // // // //         <div className="absolute bottom-24 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // //             {keyframes.map((kf, idx) => (
// // // // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // // // //                 <button onClick={() => { setCurrentTime(kf.time); applyKeyframePose(kf.time); }} className="px-2 py-0.5 bg-blue-600 rounded text-xs">Go</button>
// // // // // //                 <button onClick={() => deleteKeyframe(kf.time)} className="px-2 py-0.5 bg-red-600 rounded text-xs">Del</button>
// // // // // //               </div>
// // // // // //             ))}
// // // // // //           </div>
// // // // // //         </div>
// // // // // //       )}
      
// // // // // //       {/* Timeline */}
// // // // // //       <Timeline
// // // // // //         duration={duration}
// // // // // //         currentTime={currentTime}
// // // // // //         keyframes={keyframes}
// // // // // //         onTimeChange={(time) => { setCurrentTime(time); if (!isPlaying) applyKeyframePose(time); }}
// // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // //         onDurationChange={setDuration}
// // // // // //       />
// // // // // //     </div>
// // // // // //   );
// // // // // // }








// // // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // // import { Canvas, useThree } from '@react-three/fiber';
// // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Line } from '@react-three/drei';
// // // // // // // import * as THREE from 'three';
// // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // import { CHARACTER_TYPES, CHARACTER_DEFINITIONS } from '../../constants/characterTypes';
// // // // // // // import { 
// // // // // // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // // // // // //   Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
// // // // // // //   Grid, Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
// // // // // // //   MoveHorizontal, MoveVertical, MousePointer2, AlertTriangle
// // // // // // // } from 'lucide-react';

// // // // // // // // ============ COMMAND HISTORY ============
// // // // // // // class CommandHistory {
// // // // // // //   constructor(maxSize = 50) {
// // // // // // //     this.undoStack = [];
// // // // // // //     this.redoStack = [];
// // // // // // //     this.maxSize = maxSize;
// // // // // // //   }
  
// // // // // // //   execute(command) {
// // // // // // //     command.execute();
// // // // // // //     this.undoStack.push(command);
// // // // // // //     this.redoStack = [];
// // // // // // //     if (this.undoStack.length > this.maxSize) {
// // // // // // //       this.undoStack.shift();
// // // // // // //     }
// // // // // // //   }
  
// // // // // // //   undo() {
// // // // // // //     const command = this.undoStack.pop();
// // // // // // //     if (command) {
// // // // // // //       command.undo();
// // // // // // //       this.redoStack.push(command);
// // // // // // //     }
// // // // // // //   }
  
// // // // // // //   redo() {
// // // // // // //     const command = this.redoStack.pop();
// // // // // // //     if (command) {
// // // // // // //       command.execute();
// // // // // // //       this.undoStack.push(command);
// // // // // // //     }
// // // // // // //   }
  
// // // // // // //   canUndo() { return this.undoStack.length > 0; }
// // // // // // //   canRedo() { return this.redoStack.length > 0; }
// // // // // // // }

// // // // // // // class TransformCommand {
// // // // // // //   constructor(bone, boneName, oldPosition, oldRotation, newPosition, newRotation, onUpdate) {
// // // // // // //     this.bone = bone;
// // // // // // //     this.boneName = boneName;
// // // // // // //     this.oldPosition = oldPosition.clone();
// // // // // // //     this.oldRotation = oldRotation.clone();
// // // // // // //     this.newPosition = newPosition.clone();
// // // // // // //     this.newRotation = newRotation.clone();
// // // // // // //     this.onUpdate = onUpdate;
// // // // // // //   }
  
// // // // // // //   execute() {
// // // // // // //     this.bone.position.copy(this.newPosition);
// // // // // // //     this.bone.rotation.copy(this.newRotation);
// // // // // // //     if (this.onUpdate) this.onUpdate(this.boneName, this.newPosition, this.newRotation);
// // // // // // //   }
  
// // // // // // //   undo() {
// // // // // // //     this.bone.position.copy(this.oldPosition);
// // // // // // //     this.bone.rotation.copy(this.oldRotation);
// // // // // // //     if (this.onUpdate) this.onUpdate(this.boneName, this.oldPosition, this.oldRotation);
// // // // // // //   }
// // // // // // // }

// // // // // // // // ============ CUSTOM ORBIT CONTROLS ============
// // // // // // // function CustomOrbitControls({
// // // // // // //   cameraLockHorizontal,
// // // // // // //   cameraLockVertical
// // // // // // // }) {
// // // // // // //   const controlsRef = useRef();
// // // // // // //   const lockedAzimuthRef = useRef(null);
// // // // // // //   const lockedPolarRef = useRef(null);

// // // // // // //   useEffect(() => {
// // // // // // //     const controls = controlsRef.current;
// // // // // // //     if (!controls) return;

// // // // // // //     // Horizontal lock
// // // // // // //     if (cameraLockHorizontal) {
// // // // // // //       if (lockedAzimuthRef.current === null) {
// // // // // // //         lockedAzimuthRef.current = controls.getAzimuthalAngle();
// // // // // // //       }
// // // // // // //     } else {
// // // // // // //       lockedAzimuthRef.current = null;
// // // // // // //     }

// // // // // // //     // Vertical lock
// // // // // // //     if (cameraLockVertical) {
// // // // // // //       if (lockedPolarRef.current === null) {
// // // // // // //         lockedPolarRef.current = controls.getPolarAngle();
// // // // // // //       }
// // // // // // //     } else {
// // // // // // //       lockedPolarRef.current = null;
// // // // // // //     }

// // // // // // //     // Apply horizontal lock
// // // // // // //     if (lockedAzimuthRef.current !== null) {
// // // // // // //       controls.minAzimuthAngle = lockedAzimuthRef.current;
// // // // // // //       controls.maxAzimuthAngle = lockedAzimuthRef.current;
// // // // // // //     } else {
// // // // // // //       controls.minAzimuthAngle = -Infinity;
// // // // // // //       controls.maxAzimuthAngle = Infinity;
// // // // // // //     }

// // // // // // //     // Apply vertical lock
// // // // // // //     if (lockedPolarRef.current !== null) {
// // // // // // //       controls.minPolarAngle = lockedPolarRef.current;
// // // // // // //       controls.maxPolarAngle = lockedPolarRef.current;
// // // // // // //     } else {
// // // // // // //       controls.minPolarAngle = 0;
// // // // // // //       controls.maxPolarAngle = Math.PI;
// // // // // // //     }

// // // // // // //     controls.update();
// // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);

// // // // // // //   return (
// // // // // // //     <OrbitControls
// // // // // // //       ref={controlsRef}
// // // // // // //       enablePan
// // // // // // //       enableZoom
// // // // // // //       enableRotate
// // // // // // //       zoomSpeed={1.2}
// // // // // // //       panSpeed={0.8}
// // // // // // //       rotateSpeed={1}
// // // // // // //     />
// // // // // // //   );
// // // // // // // }

// // // // // // // // ============ TRANSFORMABLE BONE ============
// // // // // // // function TransformableBone({ 
// // // // // // //   boneName, initialPosition, initialRotation, onUpdate, selected, onSelect, 
// // // // // // //   color, boneRef, transformMode, space, axisLock, visible, locked,
// // // // // // //   onTransformStart, onTransformEnd, snapEnabled, snapValue,
// // // // // // //   isTransforming, setIsTransforming, strictMode, onStrictViolation
// // // // // // // }) {
// // // // // // //   const groupRef = useRef(null);
// // // // // // //   const transformControlRef = useRef(null);
// // // // // // //   const startPositionRef = useRef(null);
// // // // // // //   const startRotationRef = useRef(null);
// // // // // // //   const lastEmitTimeRef = useRef(0);
  
// // // // // // //   // Strict mode constraints for Advanced Stick Figure
// // // // // // //   const getStrictConstraints = (bone) => {
// // // // // // //     const constraints = {
// // // // // // //       // Rotation limits (in radians) - ~-90 to +90 degrees for most limbs
// // // // // // //       leftUpperArm: { minZ: -1.8, maxZ: 0.8, minX: -0.5, maxX: 0.8, dependentOn: null, inheritFactor: 0 },
// // // // // // //       rightUpperArm: { minZ: -0.8, maxZ: 1.8, minX: -0.8, maxX: 0.5, dependentOn: null, inheritFactor: 0 },
// // // // // // //       leftLowerArm: { minZ: -1.2, maxZ: 0.5, dependentOn: 'leftUpperArm', inheritFactor: 0.6, followParent: true },
// // // // // // //       rightLowerArm: { minZ: -0.5, maxZ: 1.2, dependentOn: 'rightUpperArm', inheritFactor: 0.6, followParent: true },
// // // // // // //       leftUpperLeg: { minZ: -1.2, maxZ: 1.0, dependentOn: null, inheritFactor: 0 },
// // // // // // //       rightUpperLeg: { minZ: -1.0, maxZ: 1.2, dependentOn: null, inheritFactor: 0 },
// // // // // // //       leftLowerLeg: { minZ: -0.8, maxZ: 0.8, dependentOn: 'leftUpperLeg', inheritFactor: 0.5, followParent: true },
// // // // // // //       rightLowerLeg: { minZ: -0.8, maxZ: 0.8, dependentOn: 'rightUpperLeg', inheritFactor: 0.5, followParent: true },
// // // // // // //       head: { minZ: -0.5, maxZ: 0.5, minX: -0.3, maxX: 0.3 },
// // // // // // //       torso: { minZ: -0.3, maxZ: 0.3, positionY: { min: -0.1, max: 0.2 } }
// // // // // // //     };
// // // // // // //     return constraints[bone];
// // // // // // //   };
  
// // // // // // //   // Validate and adjust bone movement based on strict mode
// // // // // // //   const validateMovement = useCallback((bone, position, rotation) => {
// // // // // // //     if (!strictMode) return { position, rotation, valid: true };
    
// // // // // // //     const constraint = getStrictConstraints(bone);
// // // // // // //     if (!constraint) return { position, rotation, valid: true };
    
// // // // // // //     let adjustedRotation = { ...rotation };
// // // // // // //     let adjustedPosition = { ...position };
// // // // // // //     let valid = true;
// // // // // // //     let violationMessage = null;
    
// // // // // // //     // Apply rotation constraints
// // // // // // //     if (constraint.minZ !== undefined && rotation.z !== undefined) {
// // // // // // //       if (rotation.z < constraint.minZ) {
// // // // // // //         adjustedRotation.z = constraint.minZ;
// // // // // // //         valid = false;
// // // // // // //         violationMessage = `${bone} rotation below minimum limit`;
// // // // // // //       } else if (rotation.z > constraint.maxZ) {
// // // // // // //         adjustedRotation.z = constraint.maxZ;
// // // // // // //         valid = false;
// // // // // // //         violationMessage = `${bone} rotation above maximum limit`;
// // // // // // //       }
// // // // // // //     }
    
// // // // // // //     if (constraint.minX !== undefined && rotation.x !== undefined) {
// // // // // // //       if (rotation.x < constraint.minX) {
// // // // // // //         adjustedRotation.x = constraint.minX;
// // // // // // //         valid = false;
// // // // // // //       } else if (rotation.x > constraint.maxX) {
// // // // // // //         adjustedRotation.x = constraint.maxX;
// // // // // // //         valid = false;
// // // // // // //       }
// // // // // // //     }
    
// // // // // // //     // For lower limbs, ensure they follow upper limbs
// // // // // // //     if (constraint.followParent && constraint.dependentOn) {
// // // // // // //       const parentRef = constraint.dependentOn === 'leftUpperArm' ? 'leftUpperArmRef' :
// // // // // // //                        constraint.dependentOn === 'rightUpperArm' ? 'rightUpperArmRef' :
// // // // // // //                        constraint.dependentOn === 'leftUpperLeg' ? 'leftUpperLegRef' :
// // // // // // //                        constraint.dependentOn === 'rightUpperLeg' ? 'rightUpperLegRef' : null;
      
// // // // // // //       // This is handled in the parent component via refs
// // // // // // //     }
    
// // // // // // //     if (!valid && violationMessage && onStrictViolation) {
// // // // // // //       onStrictViolation(violationMessage);
// // // // // // //     }
    
// // // // // // //     return { position: adjustedPosition, rotation: adjustedRotation, valid };
// // // // // // //   }, [strictMode, onStrictViolation]);
  
// // // // // // //   // Setup ref
// // // // // // //   useEffect(() => {
// // // // // // //     if (groupRef.current && boneRef) {
// // // // // // //       boneRef(groupRef.current);
// // // // // // //     }
// // // // // // //   }, [boneRef]);
  
// // // // // // //   // Initialize position and rotation
// // // // // // //   useEffect(() => {
// // // // // // //     if (groupRef.current) {
// // // // // // //       groupRef.current.position.set(initialPosition[0], initialPosition[1], initialPosition[2]);
// // // // // // //       groupRef.current.rotation.set(initialRotation[0], initialRotation[1], initialRotation[2]);
// // // // // // //     }
// // // // // // //   }, []);
  
// // // // // // //   const applySnapping = useCallback((position) => {
// // // // // // //     if (!snapEnabled) return position;
// // // // // // //     return {
// // // // // // //       x: Math.round(position.x / snapValue) * snapValue,
// // // // // // //       y: Math.round(position.y / snapValue) * snapValue,
// // // // // // //       z: Math.round(position.z / snapValue) * snapValue
// // // // // // //     };
// // // // // // //   }, [snapEnabled, snapValue]);
  
// // // // // // //   const handleTransformStart = useCallback(() => {
// // // // // // //     if (groupRef.current) {
// // // // // // //       startPositionRef.current = groupRef.current.position.clone();
// // // // // // //       startRotationRef.current = groupRef.current.rotation.clone();
// // // // // // //       setIsTransforming(true);
// // // // // // //       if (onTransformStart) onTransformStart(boneName);
// // // // // // //     }
// // // // // // //   }, [boneName, onTransformStart, setIsTransforming]);
  
// // // // // // //   const handleTransformChange = useCallback(() => {
// // // // // // //     if (!groupRef.current || !onUpdate) return;
    
// // // // // // //     const now = Date.now();
// // // // // // //     if (now - lastEmitTimeRef.current < 16) return;
// // // // // // //     lastEmitTimeRef.current = now;
    
// // // // // // //     let position = groupRef.current.position.clone();
// // // // // // //     let rotation = groupRef.current.rotation.clone();
    
// // // // // // //     // Apply strict mode validation
// // // // // // //     const validation = validateMovement(boneName, { x: position.x, y: position.y, z: position.z }, 
// // // // // // //                                          { x: rotation.x, y: rotation.y, z: rotation.z });
    
// // // // // // //     if (!validation.valid) {
// // // // // // //       // Revert to validated values
// // // // // // //       groupRef.current.position.set(validation.position.x, validation.position.y, validation.position.z);
// // // // // // //       groupRef.current.rotation.set(validation.rotation.x, validation.rotation.y, validation.rotation.z);
// // // // // // //       position = groupRef.current.position.clone();
// // // // // // //       rotation = groupRef.current.rotation.clone();
// // // // // // //     }
    
// // // // // // //     if (snapEnabled && transformMode === 'translate') {
// // // // // // //       const snapped = applySnapping(position);
// // // // // // //       position.set(snapped.x, snapped.y, snapped.z);
// // // // // // //       groupRef.current.position.copy(position);
// // // // // // //     }
    
// // // // // // //     onUpdate(position, rotation);
// // // // // // //   }, [onUpdate, snapEnabled, transformMode, applySnapping, boneName, validateMovement]);
  
// // // // // // //   const handleTransformEnd = useCallback(() => {
// // // // // // //     if (groupRef.current && startPositionRef.current && onTransformEnd) {
// // // // // // //       onTransformEnd(
// // // // // // //         boneName, 
// // // // // // //         startPositionRef.current, 
// // // // // // //         startRotationRef.current, 
// // // // // // //         groupRef.current.position.clone(), 
// // // // // // //         groupRef.current.rotation.clone()
// // // // // // //       );
// // // // // // //     }
// // // // // // //     setIsTransforming(false);
// // // // // // //   }, [boneName, onTransformEnd, setIsTransforming]);
  
// // // // // // //   const getAxisVisibility = () => {
// // // // // // //     switch(axisLock) {
// // // // // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // // // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // // // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // // // // //       case 'xy': return { showX: true, showY: true, showZ: false };
// // // // // // //       case 'xz': return { showX: true, showY: false, showZ: true };
// // // // // // //       case 'yz': return { showX: false, showY: true, showZ: true };
// // // // // // //       default: return { showX: true, showY: true, showZ: true };
// // // // // // //     }
// // // // // // //   };
  
// // // // // // //   if (!visible) return null;
  
// // // // // // //   return (
// // // // // // //     <>
// // // // // // //       <group ref={groupRef}>
// // // // // // //         <mesh 
// // // // // // //           onClick={(e) => { e.stopPropagation(); if (!locked) onSelect(boneName); }}
// // // // // // //           onPointerOver={(e) => { if (!selected) document.body.style.cursor = 'pointer'; }}
// // // // // // //           onPointerOut={() => { document.body.style.cursor = 'default'; }}
// // // // // // //         >
// // // // // // //           <sphereGeometry args={[0.15, 32, 32]} />
// // // // // // //           <meshStandardMaterial 
// // // // // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // // // // //             emissive={selected ? '#ff0000' : '#000000'}
// // // // // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // // // // //             roughness={0.3}
// // // // // // //             metalness={0.1}
// // // // // // //             transparent={locked}
// // // // // // //             opacity={locked ? 0.5 : 1}
// // // // // // //           />
// // // // // // //         </mesh>
        
// // // // // // //         {selected && !locked && (
// // // // // // //           <mesh>
// // // // // // //             <ringGeometry args={[0.18, 0.22, 32]} />
// // // // // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // // // // //           </mesh>
// // // // // // //         )}
// // // // // // //       </group>
      
// // // // // // //       {selected && !locked && groupRef.current && (
// // // // // // //         <TransformControls
// // // // // // //           ref={transformControlRef}
// // // // // // //           object={groupRef.current}
// // // // // // //           mode={transformMode}
// // // // // // //           space={space === 'world' ? 'world' : 'local'}
// // // // // // //           size={0.8}
// // // // // // //           {...getAxisVisibility()}
// // // // // // //           onMouseDown={handleTransformStart}
// // // // // // //           onObjectChange={handleTransformChange}
// // // // // // //           onMouseUp={handleTransformEnd}
// // // // // // //         />
// // // // // // //       )}
// // // // // // //     </>
// // // // // // //   );
// // // // // // // }

// // // // // // // // ============ BONE HIERARCHY PANEL ============
// // // // // // // function BonePanel({ bones, selectedBone, onSelectBone, onToggleVisibility, onToggleLock, boneVisibility, boneLock }) {
// // // // // // //   return (
// // // // // // //     <div className="bg-gray-800 rounded-lg p-3">
// // // // // // //       <h3 className="text-sm font-semibold mb-2 flex items-center">
// // // // // // //         <Bone size={14} className="mr-2" />
// // // // // // //         Bone Hierarchy
// // // // // // //       </h3>
// // // // // // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // //         {Object.keys(bones).map(boneName => {
// // // // // // //           const def = bones[boneName];
// // // // // // //           const isVisible = boneVisibility[boneName] !== false;
// // // // // // //           const isLocked = boneLock[boneName] === true;
          
// // // // // // //           return (
// // // // // // //             <div 
// // // // // // //               key={boneName}
// // // // // // //               className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${
// // // // // // //                 selectedBone === boneName ? 'bg-blue-600' : ''
// // // // // // //               }`}
// // // // // // //               onClick={() => onSelectBone(boneName)}
// // // // // // //               style={{ marginLeft: def.parent ? '20px' : '0px' }}
// // // // // // //             >
// // // // // // //               <div className="flex items-center space-x-2">
// // // // // // //                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: def.color }} />
// // // // // // //                 <span className="text-xs">{boneName}</span>
// // // // // // //               </div>
// // // // // // //               <div className="flex space-x-1">
// // // // // // //                 <button
// // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleVisibility(boneName); }}
// // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // //                   title={isVisible ? 'Hide' : 'Show'}
// // // // // // //                 >
// // // // // // //                   {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
// // // // // // //                 </button>
// // // // // // //                 <button
// // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleLock(boneName); }}
// // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // //                   title={isLocked ? 'Unlock' : 'Lock'}
// // // // // // //                 >
// // // // // // //                   {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
// // // // // // //                 </button>
// // // // // // //               </div>
// // // // // // //             </div>
// // // // // // //           );
// // // // // // //         })}
// // // // // // //       </div>
// // // // // // //     </div>
// // // // // // //   );
// // // // // // // }

// // // // // // // // ============ ONION SKIN ============
// // // // // // // function OnionSkin({ keyframes, currentTime, bonesRef, boneDefinitions, isPlaying, opacity = 0.3 }) {
// // // // // // //   const [ghostFrames, setGhostFrames] = useState([]);
  
// // // // // // //   useEffect(() => {
// // // // // // //     if (!isPlaying && keyframes.length > 0) {
// // // // // // //       let prevKf = null;
// // // // // // //       let nextKf = null;
      
// // // // // // //       for (let i = 0; i < keyframes.length; i++) {
// // // // // // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // // // // // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // // // // // //       }
      
// // // // // // //       const ghosts = [];
// // // // // // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, label: 'Previous', color: '#44ff44' });
// // // // // // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, label: 'Next', color: '#ffaa44' });
      
// // // // // // //       setGhostFrames(ghosts);
// // // // // // //     } else {
// // // // // // //       setGhostFrames([]);
// // // // // // //     }
// // // // // // //   }, [currentTime, keyframes, isPlaying, opacity]);
  
// // // // // // //   if (ghostFrames.length === 0) return null;
  
// // // // // // //   return (
// // // // // // //     <>
// // // // // // //       {ghostFrames.map((ghost, idx) => (
// // // // // // //         <group key={idx}>
// // // // // // //           {Object.keys(boneDefinitions).map(boneName => {
// // // // // // //             const ghostBone = ghost.keyframe.bones[boneName];
// // // // // // //             if (!ghostBone) return null;
            
// // // // // // //             return (
// // // // // // //               <mesh
// // // // // // //                 key={`ghost-${idx}-${boneName}`}
// // // // // // //                 position={[ghostBone.position.x, ghostBone.position.y, ghostBone.position.z]}
// // // // // // //                 rotation={[ghostBone.rotation.x, ghostBone.rotation.y, ghostBone.rotation.z]}
// // // // // // //               >
// // // // // // //                 <sphereGeometry args={[0.1, 16, 16]} />
// // // // // // //                 <meshStandardMaterial 
// // // // // // //                   color={ghost.color || '#888888'} 
// // // // // // //                   transparent 
// // // // // // //                   opacity={ghost.opacity}
// // // // // // //                   emissive={ghost.color || '#444444'}
// // // // // // //                   emissiveIntensity={0.2}
// // // // // // //                 />
// // // // // // //               </mesh>
// // // // // // //             );
// // // // // // //           })}
// // // // // // //         </group>
// // // // // // //       ))}
// // // // // // //     </>
// // // // // // //   );
// // // // // // // }

// // // // // // // // ============ MAIN MOTION EDITOR ============
// // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // // // // //   const [transformMode, setTransformMode] = useState('translate');
// // // // // // //   const [transformSpace, setTransformSpace] = useState('world');
// // // // // // //   const [axisLock, setAxisLock] = useState('none');
// // // // // // //   const [boneVisibility, setBoneVisibility] = useState({});
// // // // // // //   const [boneLock, setBoneLock] = useState({});
// // // // // // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// // // // // // //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// // // // // // //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// // // // // // //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// // // // // // //   const [snapEnabled, setSnapEnabled] = useState(false);
// // // // // // //   const [snapValue, setSnapValue] = useState(0.1);
// // // // // // //   const [isTransforming, setIsTransforming] = useState(false);
// // // // // // //   const [strictMode, setStrictMode] = useState(false);
// // // // // // //   const [strictViolation, setStrictViolation] = useState(null);
// // // // // // //   const [characterType, setCharacterType] = useState(() => {
// // // // // // //     const saved = localStorage.getItem('preferredCharacterType');
// // // // // // //     return saved || CHARACTER_TYPES.ADVANCED;
// // // // // // //   });
  
// // // // // // //   const animationRef = useRef();
// // // // // // //   const bonesRef = useRef({});
// // // // // // //   const lastKeyframeTimeRef = useRef(0);
// // // // // // //   const initialPoseRef = useRef(null);
// // // // // // //   const commandHistory = useRef(new CommandHistory());
// // // // // // //   const violationTimeoutRef = useRef(null);
  
// // // // // // //   const boneDefinitions = CHARACTER_DEFINITIONS[characterType].bones;
  
// // // // // // //   // Handle strict mode violation feedback
// // // // // // //   const handleStrictViolation = useCallback((message) => {
// // // // // // //     setStrictViolation(message);
// // // // // // //     if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
// // // // // // //     violationTimeoutRef.current = setTimeout(() => {
// // // // // // //       setStrictViolation(null);
// // // // // // //     }, 2000);
// // // // // // //   }, []);
  
// // // // // // //   // Handle transform update
// // // // // // //   const handleTransformUpdate = useCallback((boneName, position, rotation) => {
// // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // //     const bone = bonesRef.current[boneName];
// // // // // // //     bone.position.copy(position);
// // // // // // //     bone.rotation.copy(rotation);
    
// // // // // // //     // Auto-capture keyframe
// // // // // // //     if (autoKeyframe && !isPlaying) {
// // // // // // //       const now = Date.now();
// // // // // // //       if (now - lastKeyframeTimeRef.current > 100) {
// // // // // // //         lastKeyframeTimeRef.current = now;
// // // // // // //         captureKeyframe();
// // // // // // //       }
// // // // // // //     }
// // // // // // //   }, [autoKeyframe, isPlaying]);
  
// // // // // // //   // Capture keyframe
// // // // // // //   const captureKeyframe = useCallback(() => {
// // // // // // //     if (!bonesRef.current) return;
    
// // // // // // //     const newKeyframe = {
// // // // // // //       time: currentTime,
// // // // // // //       bones: {}
// // // // // // //     };
    
// // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // //       if (boneVisibility[boneName] !== false) {
// // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // //         if (bone) {
// // // // // // //           newKeyframe.bones[boneName] = {
// // // // // // //             position: {
// // // // // // //               x: bone.position.x,
// // // // // // //               y: bone.position.y,
// // // // // // //               z: bone.position.z
// // // // // // //             },
// // // // // // //             rotation: {
// // // // // // //               x: bone.rotation.x,
// // // // // // //               y: bone.rotation.y,
// // // // // // //               z: bone.rotation.z
// // // // // // //             }
// // // // // // //           };
// // // // // // //         }
// // // // // // //       }
// // // // // // //     });
    
// // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // //     let newKeyframes;
// // // // // // //     if (existingIndex !== -1) {
// // // // // // //       newKeyframes = [...keyframes];
// // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // //     } else {
// // // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // // //     }
    
// // // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // // //     setKeyframes(newKeyframes);
    
// // // // // // //     const btn = document.getElementById('captureBtn');
// // // // // // //     if (btn) {
// // // // // // //       btn.classList.add('bg-green-600');
// // // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // // //     }
// // // // // // //   }, [currentTime, keyframes, boneVisibility]);
  
// // // // // // //   // Handle transform end for undo
// // // // // // //   const handleTransformEnd = useCallback((boneName, oldPos, oldRot, newPos, newRot) => {
// // // // // // //     const command = new TransformCommand(
// // // // // // //       bonesRef.current[boneName],
// // // // // // //       boneName,
// // // // // // //       oldPos, oldRot, newPos, newRot,
// // // // // // //       handleTransformUpdate
// // // // // // //     );
// // // // // // //     commandHistory.current.execute(command);
// // // // // // //   }, [handleTransformUpdate]);
  
// // // // // // //   // Undo/Redo
// // // // // // //   const handleUndo = () => commandHistory.current.undo();
// // // // // // //   const handleRedo = () => commandHistory.current.redo();
  
// // // // // // //   // Apply keyframe pose
// // // // // // //   const applyKeyframePose = useCallback((time) => {
// // // // // // //     if (keyframes.length === 0 || !bonesRef.current) return;
    
// // // // // // //     let prevKf = null;
// // // // // // //     let nextKf = null;
    
// // // // // // //     for (let i = 0; i < keyframes.length; i++) {
// // // // // // //       if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // // // // //       if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // // // // //     }
    
// // // // // // //     if (!prevKf) prevKf = keyframes[0];
// // // // // // //     if (!nextKf) nextKf = keyframes[keyframes.length - 1];
    
// // // // // // //     let t = 0;
// // // // // // //     if (prevKf.time !== nextKf.time) {
// // // // // // //       t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// // // // // // //     }
    
// // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // //       if (boneLock[boneName]) return;
      
// // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // //       const prevBone = prevKf.bones[boneName];
// // // // // // //       const nextBone = nextKf.bones[boneName];
      
// // // // // // //       if (prevBone && nextBone && bone && boneVisibility[boneName] !== false) {
// // // // // // //         bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
// // // // // // //         bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
// // // // // // //         bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
        
// // // // // // //         bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
// // // // // // //         bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
// // // // // // //         bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
// // // // // // //       }
// // // // // // //     });
// // // // // // //   }, [keyframes, boneLock, boneVisibility]);
  
// // // // // // //   // Preview animation
// // // // // // //   useEffect(() => {
// // // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // // //       const startTime = performance.now() / 1000;
      
// // // // // // //       const animate = () => {
// // // // // // //         const now = performance.now() / 1000;
// // // // // // //         const elapsed = now - startTime;
// // // // // // //         let animTime = elapsed % duration;
// // // // // // //         setCurrentTime(animTime);
// // // // // // //         applyKeyframePose(animTime);
        
// // // // // // //         if (isPlaying) {
// // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // //         }
// // // // // // //       };
      
// // // // // // //       animate();
// // // // // // //       return () => {
// // // // // // //         if (animationRef.current) cancelAnimationFrame(animationRef.current);
// // // // // // //       };
// // // // // // //     }
// // // // // // //   }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
// // // // // // //   // Save initial pose
// // // // // // //   useEffect(() => {
// // // // // // //     if (initialPoseRef.current === null && Object.keys(bonesRef.current).length === Object.keys(boneDefinitions).length) {
// // // // // // //       const pose = {};
// // // // // // //       Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // //         if (bone) {
// // // // // // //           pose[boneName] = {
// // // // // // //             position: bone.position.clone(),
// // // // // // //             rotation: bone.rotation.clone()
// // // // // // //           };
// // // // // // //         }
// // // // // // //       });
// // // // // // //       initialPoseRef.current = pose;
// // // // // // //     }
// // // // // // //   }, [bonesRef.current, boneDefinitions]);
  
// // // // // // //   // Reset pose
// // // // // // //   const resetPose = () => {
// // // // // // //     if (initialPoseRef.current) {
// // // // // // //       Object.keys(initialPoseRef.current).forEach(boneName => {
// // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // //         const pose = initialPoseRef.current[boneName];
// // // // // // //         if (bone && pose) {
// // // // // // //           bone.position.copy(pose.position);
// // // // // // //           bone.rotation.copy(pose.rotation);
// // // // // // //         }
// // // // // // //       });
// // // // // // //     }
// // // // // // //   };
  
// // // // // // //   // Convert to animation data
// // // // // // //   const convertToAnimationData = () => {
// // // // // // //     const animationData = {
// // // // // // //       name: motionName,
// // // // // // //       duration: duration,
// // // // // // //       loop: false,
// // // // // // //       bones: {}
// // // // // // //     };
    
// // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // //       animationData.bones[boneName] = {
// // // // // // //         rotation_z: [], rotation_x: [], rotation_y: [],
// // // // // // //         position_x: [], position_y: [], position_z: []
// // // // // // //       };
      
// // // // // // //       keyframes.forEach(kf => {
// // // // // // //         const boneData = kf.bones[boneName];
// // // // // // //         if (boneData) {
// // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // //         }
// // // // // // //       });
// // // // // // //     });
    
// // // // // // //     return animationData;
// // // // // // //   };
  
// // // // // // //   // Save motion
// // // // // // //   const handleSave = () => {
// // // // // // //     if (keyframes.length === 0) {
// // // // // // //       alert('Please add at least one keyframe before saving');
// // // // // // //       return;
// // // // // // //     }
    
// // // // // // //     const animationData = convertToAnimationData();
// // // // // // //     onSave({
// // // // // // //       name: motionName,
// // // // // // //       duration: duration,
// // // // // // //       loop: false,
// // // // // // //       animation_data: animationData
// // // // // // //     });
// // // // // // //   };
  
// // // // // // //   // Delete keyframe
// // // // // // //   const deleteKeyframe = (time) => {
// // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // //   };
  
// // // // // // //   // Toggle bone functions
// // // // // // //   const toggleBoneVisibility = (boneName) => {
// // // // // // //     setBoneVisibility(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // //   };
  
// // // // // // //   const toggleBoneLock = (boneName) => {
// // // // // // //     setBoneLock(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // //   };
  
// // // // // // //   // Keyboard shortcuts
// // // // // // //   useEffect(() => {
// // // // // // //     const handleKeyDown = (e) => {
// // // // // // //       if (isTransforming) return;
      
// // // // // // //       if (e.ctrlKey && e.key === 'z') {
// // // // // // //         e.preventDefault();
// // // // // // //         handleUndo();
// // // // // // //       }
// // // // // // //       if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'Z')) {
// // // // // // //         e.preventDefault();
// // // // // // //         handleRedo();
// // // // // // //       }
// // // // // // //       if (e.key === 'g' && !e.ctrlKey) {
// // // // // // //         e.preventDefault();
// // // // // // //         setTransformMode('translate');
// // // // // // //       }
// // // // // // //       if (e.key === 'r' && !e.ctrlKey) {
// // // // // // //         e.preventDefault();
// // // // // // //         setTransformMode('rotate');
// // // // // // //       }
// // // // // // //       if (e.key === 's' && !e.ctrlKey && !e.shiftKey) {
// // // // // // //         e.preventDefault();
// // // // // // //         setTransformMode('scale');
// // // // // // //       }
// // // // // // //       if (e.key === 'k' && !e.ctrlKey) {
// // // // // // //         e.preventDefault();
// // // // // // //         captureKeyframe();
// // // // // // //       }
// // // // // // //       if (e.key === ' ' && !e.ctrlKey) {
// // // // // // //         e.preventDefault();
// // // // // // //         setIsPlaying(!isPlaying);
// // // // // // //       }
// // // // // // //     };
    
// // // // // // //     window.addEventListener('keydown', handleKeyDown);
// // // // // // //     return () => window.removeEventListener('keydown', handleKeyDown);
// // // // // // //   }, [handleUndo, handleRedo, captureKeyframe, isPlaying, isTransforming]);
  
// // // // // // //   // Render bone hierarchy
// // // // // // //   const renderBoneHierarchy = (parentName = null) => {
// // // // // // //     const bones = Object.keys(boneDefinitions).filter(boneName => 
// // // // // // //       boneDefinitions[boneName].parent === parentName
// // // // // // //     );
    
// // // // // // //     return bones.map(boneName => {
// // // // // // //       const def = boneDefinitions[boneName];
      
// // // // // // //       return (
// // // // // // //         <group key={boneName}>
// // // // // // //           <TransformableBone
// // // // // // //             boneName={boneName}
// // // // // // //             initialPosition={def.position}
// // // // // // //             initialRotation={def.rotation}
// // // // // // //             onUpdate={(pos, rot) => handleTransformUpdate(boneName, pos, rot)}
// // // // // // //             onTransformStart={() => {}}
// // // // // // //             onTransformEnd={handleTransformEnd}
// // // // // // //             selected={selectedBone === boneName}
// // // // // // //             onSelect={setSelectedBone}
// // // // // // //             color={def.color}
// // // // // // //             boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // //             transformMode={transformMode}
// // // // // // //             space={transformSpace}
// // // // // // //             axisLock={axisLock}
// // // // // // //             visible={boneVisibility[boneName] !== false}
// // // // // // //             locked={boneLock[boneName] === true}
// // // // // // //             snapEnabled={snapEnabled}
// // // // // // //             snapValue={snapValue}
// // // // // // //             isTransforming={isTransforming}
// // // // // // //             setIsTransforming={setIsTransforming}
// // // // // // //             strictMode={strictMode && characterType === CHARACTER_TYPES.ADVANCED}
// // // // // // //             onStrictViolation={handleStrictViolation}
// // // // // // //           />
// // // // // // //           {renderBoneHierarchy(boneName)}
// // // // // // //         </group>
// // // // // // //       );
// // // // // // //     });
// // // // // // //   };
  
// // // // // // //   // Render bone lines
// // // // // // //   const renderBoneLines = () => {
// // // // // // //     const lines = [];
    
// // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // //       const def = boneDefinitions[boneName];
// // // // // // //       if (def.parent && bonesRef.current[boneName] && bonesRef.current[def.parent]) {
// // // // // // //         lines.push(
// // // // // // //           <Line
// // // // // // //             key={`line-${boneName}`}
// // // // // // //             points={[bonesRef.current[def.parent].position, bonesRef.current[boneName].position]}
// // // // // // //             color="#888888"
// // // // // // //             lineWidth={2}
// // // // // // //           />
// // // // // // //         );
// // // // // // //       }
// // // // // // //     });
    
// // // // // // //     return lines;
// // // // // // //   };
  
// // // // // // //   return (
// // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // //       {/* Header */}
// // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // // // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // // // //           <div className="flex items-center space-x-4">
// // // // // // //             <h2 className="text-xl font-bold">Motion Editor</h2>
// // // // // // //             <input
// // // // // // //               type="text"
// // // // // // //               value={motionName}
// // // // // // //               onChange={(e) => setMotionName(e.target.value)}
// // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
// // // // // // //               placeholder="Motion name"
// // // // // // //             />
// // // // // // //           </div>
          
// // // // // // //           <div className="flex space-x-2 flex-wrap gap-1">
// // // // // // //             {/* Character Type */}
// // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // //               <button
// // // // // // //                 onClick={() => {
// // // // // // //                   setCharacterType(CHARACTER_TYPES.CLASSIC);
// // // // // // //                   localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC);
// // // // // // //                 }}
// // // // // // //                 className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-600' : ''}`}
// // // // // // //               >
// // // // // // //                 🟢 Classic
// // // // // // //               </button>
// // // // // // //               <button
// // // // // // //                 onClick={() => {
// // // // // // //                   setCharacterType(CHARACTER_TYPES.ADVANCED);
// // // // // // //                   localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED);
// // // // // // //                 }}
// // // // // // //                 className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-600' : ''}`}
// // // // // // //               >
// // // // // // //                 🔥 Advanced
// // // // // // //               </button>
// // // // // // //             </div>
            
// // // // // // //             {/* Transform Mode */}
// // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // //               <button
// // // // // // //                 onClick={() => setTransformMode('translate')}
// // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`}
// // // // // // //                 title="Move (G)"
// // // // // // //               >
// // // // // // //                 <Move size={14} />
// // // // // // //               </button>
// // // // // // //               <button
// // // // // // //                 onClick={() => setTransformMode('rotate')}
// // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`}
// // // // // // //                 title="Rotate (R)"
// // // // // // //               >
// // // // // // //                 <RotateCw size={14} />
// // // // // // //               </button>
// // // // // // //               <button
// // // // // // //                 onClick={() => setTransformMode('scale')}
// // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`}
// // // // // // //                 title="Scale (S)"
// // // // // // //               >
// // // // // // //                 <Maximize size={14} />
// // // // // // //               </button>
// // // // // // //             </div>
            
// // // // // // //             {/* Space toggle */}
// // // // // // //             <button
// // // // // // //               onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')}
// // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // //               title="Toggle World/Local Space"
// // // // // // //             >
// // // // // // //               <Globe size={14} />
// // // // // // //               <span>{transformSpace === 'world' ? 'World' : 'Local'}</span>
// // // // // // //             </button>
            
// // // // // // //             {/* Axis Locking */}
// // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // //               {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (
// // // // // // //                 <button
// // // // // // //                   key={lock}
// // // // // // //                   onClick={() => setAxisLock(lock)}
// // // // // // //                   className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}
// // // // // // //                   title={`Lock ${lock.toUpperCase()} axis`}
// // // // // // //                 >
// // // // // // //                   {lock === 'none' ? 'All' : lock.toUpperCase()}
// // // // // // //                 </button>
// // // // // // //               ))}
// // // // // // //             </div>
            
// // // // // // //             {/* Camera Locks */}
// // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // //               <button
// // // // // // //                 onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)}
// // // // // // //                 className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`}
// // // // // // //                 title="Lock Horizontal Camera Rotation"
// // // // // // //               >
// // // // // // //                 <MoveHorizontal size={12} />
// // // // // // //                 <LockIcon size={10} />
// // // // // // //               </button>
// // // // // // //               <button
// // // // // // //                 onClick={() => setCameraLockVertical(!cameraLockVertical)}
// // // // // // //                 className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`}
// // // // // // //                 title="Lock Vertical Camera Rotation"
// // // // // // //               >
// // // // // // //                 <MoveVertical size={12} />
// // // // // // //                 <LockIcon size={10} />
// // // // // // //               </button>
// // // // // // //             </div>
            
// // // // // // //             {/* STRICT MODE BUTTON */}
// // // // // // //             <button
// // // // // // //               onClick={() => setStrictMode(!strictMode)}
// // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // //                 strictMode ? 'bg-red-600' : 'bg-gray-700'
// // // // // // //               }`}
// // // // // // //               title="Strict Mode: Enforces realistic movement constraints for Advanced character"
// // // // // // //             >
// // // // // // //               <AlertTriangle size={12} />
// // // // // // //               <span>Strict</span>
// // // // // // //             </button>
            
// // // // // // //             {/* Snapping */}
// // // // // // //             <button
// // // // // // //               onClick={() => setSnapEnabled(!snapEnabled)}
// // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // //                 snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'
// // // // // // //               }`}
// // // // // // //               title="Toggle Snapping"
// // // // // // //             >
// // // // // // //               <Target size={14} />
// // // // // // //               <span>Snap</span>
// // // // // // //             </button>
            
// // // // // // //             {snapEnabled && (
// // // // // // //               <select
// // // // // // //                 value={snapValue}
// // // // // // //                 onChange={(e) => setSnapValue(parseFloat(e.target.value))}
// // // // // // //                 className="px-1 py-1 bg-gray-700 rounded text-xs"
// // // // // // //               >
// // // // // // //                 <option value={0.05}>0.05</option>
// // // // // // //                 <option value={0.1}>0.1</option>
// // // // // // //                 <option value={0.25}>0.25</option>
// // // // // // //                 <option value={0.5}>0.5</option>
// // // // // // //                 <option value={1}>1</option>
// // // // // // //               </select>
// // // // // // //             )}
            
// // // // // // //             {/* Auto Keyframe */}
// // // // // // //             <button
// // // // // // //               onClick={() => setAutoKeyframe(!autoKeyframe)}
// // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // //                 autoKeyframe ? 'bg-green-600' : 'bg-gray-700'
// // // // // // //               }`}
// // // // // // //               title="Auto Keyframe"
// // // // // // //             >
// // // // // // //               <Camera size={14} />
// // // // // // //               <span>Auto Key</span>
// // // // // // //             </button>
            
// // // // // // //             {/* Onion Skin */}
// // // // // // //             <button
// // // // // // //               onClick={() => setShowOnionSkin(!showOnionSkin)}
// // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // //                 showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'
// // // // // // //               }`}
// // // // // // //               title="Show Ghost Frames"
// // // // // // //             >
// // // // // // //               <Sparkles size={14} />
// // // // // // //               <span>Ghost</span>
// // // // // // //             </button>
            
// // // // // // //             {/* Undo/Redo */}
// // // // // // //             <button
// // // // // // //               onClick={handleUndo}
// // // // // // //               disabled={!commandHistory.current.canUndo()}
// // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // //               title="Undo (Ctrl+Z)"
// // // // // // //             >
// // // // // // //               <Undo size={14} />
// // // // // // //             </button>
// // // // // // //             <button
// // // // // // //               onClick={handleRedo}
// // // // // // //               disabled={!commandHistory.current.canRedo()}
// // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // //               title="Redo (Ctrl+Y)"
// // // // // // //             >
// // // // // // //               <Redo size={14} />
// // // // // // //             </button>
            
// // // // // // //             {/* Capture */}
// // // // // // //             <button
// // // // // // //               id="captureBtn"
// // // // // // //               onClick={captureKeyframe}
// // // // // // //               className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // //               title="Add Keyframe (K)"
// // // // // // //             >
// // // // // // //               <Bone size={14} />
// // // // // // //               <span>Add Key</span>
// // // // // // //             </button>
            
// // // // // // //             {/* Reset */}
// // // // // // //             <button
// // // // // // //               onClick={resetPose}
// // // // // // //               className="px-2 py-1 bg-purple-600 rounded-lg"
// // // // // // //               title="Reset to default pose"
// // // // // // //             >
// // // // // // //               <RotateCcw size={14} />
// // // // // // //             </button>
            
// // // // // // //             {/* Preview */}
// // // // // // //             <button
// // // // // // //               onClick={() => setIsPlaying(!isPlaying)}
// // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${
// // // // // // //                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
// // // // // // //               }`}
// // // // // // //               title="Play/Preview (Space)"
// // // // // // //             >
// // // // // // //               {isPlaying ? <Square size={14} /> : <Play size={14} />}
// // // // // // //               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
// // // // // // //             </button>
            
// // // // // // //             {/* Save */}
// // // // // // //             <button
// // // // // // //               onClick={handleSave}
// // // // // // //               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"
// // // // // // //             >
// // // // // // //               <Save size={14} />
// // // // // // //               <span>Save</span>
// // // // // // //             </button>
            
// // // // // // //             {/* Close */}
// // // // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">
// // // // // // //               Close
// // // // // // //             </button>
// // // // // // //           </div>
// // // // // // //         </div>
        
// // // // // // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // // //           <span>🦴 Selected: {selectedBone || 'None'}</span>
// // // // // // //           <span>🔧 Mode: {transformMode}</span>
// // // // // // //           <span>🔒 Lock: {axisLock.toUpperCase()}</span>
// // // // // // //           {strictMode && characterType === CHARACTER_TYPES.ADVANCED && (
// // // // // // //             <span className="text-red-400">⚠️ Strict Mode ACTIVE - Realistic constraints enforced</span>
// // // // // // //           )}
// // // // // // //           {strictMode && characterType === CHARACTER_TYPES.CLASSIC && (
// // // // // // //             <span className="text-yellow-400">⚠️ Strict Mode only available for Advanced character</span>
// // // // // // //           )}
// // // // // // //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 Camera H-Locked</span>}
// // // // // // //           {cameraLockVertical && <span className="text-yellow-400">🔒 Camera V-Locked</span>}
// // // // // // //           {!cameraLockHorizontal && cameraLockVertical && (
// // // // // // //             <span className="text-yellow-400">🔒 Camera: V-LOCKED (Horizontal only)</span>
// // // // // // //           )}
// // // // // // //           {!cameraLockHorizontal && !cameraLockVertical && (
// // // // // // //             <span className="text-green-400">🔓 Camera: FREE (Full rotation)</span>
// // // // // // //           )}
// // // // // // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// // // // // // //           {snapEnabled && <span className="text-cyan-400">📐 Snap: {snapValue}</span>}
// // // // // // //           {isTransforming && <span className="text-blue-400">🎮 Transforming...</span>}
// // // // // // //           {strictViolation && (
// // // // // // //             <span className="text-red-400 animate-pulse">⚠️ {strictViolation}</span>
// // // // // // //           )}
// // // // // // //         </div>
// // // // // // //       </div>
      
// // // // // // //       {/* Main content */}
// // // // // // //       <div className="flex-1 flex min-h-0">
// // // // // // //         {/* 3D Viewport */}
// // // // // // //         <div className="flex-1 relative">
// // // // // // //           <Canvas shadows>
// // // // // // //             <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// // // // // // //             <CustomOrbitControls 
// // // // // // //               cameraLockHorizontal={cameraLockHorizontal}
// // // // // // //               cameraLockVertical={cameraLockVertical}
// // // // // // //             />
            
// // // // // // //             <ambientLight intensity={0.6} />
// // // // // // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
            
// // // // // // //             <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
            
// // // // // // //             {renderBoneLines()}
            
// // // // // // //             {showOnionSkin && (
// // // // // // //               <OnionSkin 
// // // // // // //                 keyframes={keyframes}
// // // // // // //                 currentTime={currentTime}
// // // // // // //                 bonesRef={bonesRef}
// // // // // // //                 boneDefinitions={boneDefinitions}
// // // // // // //                 isPlaying={isPlaying}
// // // // // // //                 opacity={onionSkinOpacity}
// // // // // // //               />
// // // // // // //             )}
            
// // // // // // //             {renderBoneHierarchy()}
// // // // // // //           </Canvas>
          
// // // // // // //           {/* Instructions */}
// // // // // // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // // // // // //             <p className="font-semibold">💡 Controls:</p>
// // // // // // //             <p>• Click bone → Drag gizmo to move/rotate</p>
// // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">G</kbd> Move | <kbd className="px-1 bg-gray-700 rounded">R</kbd> Rotate | <kbd className="px-1 bg-gray-700 rounded">S</kbd> Scale</p>
// // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// // // // // // //             {strictMode && characterType === CHARACTER_TYPES.ADVANCED && (
// // // // // // //               <p className="text-red-400 mt-1">⚠️ Strict Mode ON - Bone movements are constrained to realistic ranges!</p>
// // // // // // //             )}
// // // // // // //           </div>
// // // // // // //         </div>
        
// // // // // // //         {/* Right Panel */}
// // // // // // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // // // // // //           <BonePanel
// // // // // // //             bones={boneDefinitions}
// // // // // // //             selectedBone={selectedBone}
// // // // // // //             onSelectBone={setSelectedBone}
// // // // // // //             onToggleVisibility={toggleBoneVisibility}
// // // // // // //             onToggleLock={toggleBoneLock}
// // // // // // //             boneVisibility={boneVisibility}
// // // // // // //             boneLock={boneLock}
// // // // // // //           />
          
// // // // // // //           {showOnionSkin && (
// // // // // // //             <div className="mt-4">
// // // // // // //               <label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label>
// // // // // // //               <input
// // // // // // //                 type="range"
// // // // // // //                 min="0.1"
// // // // // // //                 max="0.6"
// // // // // // //                 step="0.05"
// // // // // // //                 value={onionSkinOpacity}
// // // // // // //                 onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))}
// // // // // // //                 className="w-full"
// // // // // // //               />
// // // // // // //             </div>
// // // // // // //           )}
          
// // // // // // //           <div className="mt-4">
// // // // // // //             <button
// // // // // // //               onClick={() => setShowKeyframeList(!showKeyframeList)}
// // // // // // //               className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"
// // // // // // //             >
// // // // // // //               <List size={14} />
// // // // // // //               <span>Show Keyframes ({keyframes.length})</span>
// // // // // // //             </button>
// // // // // // //           </div>
          
// // // // // // //           {/* Strict Mode Info Panel */}
// // // // // // //           {strictMode && characterType === CHARACTER_TYPES.ADVANCED && (
// // // // // // //             <div className="mt-4 p-2 bg-red-900/30 border border-red-700 rounded-lg">
// // // // // // //               <p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Mode Constraints:</p>
// // // // // // //               <p className="text-xs text-gray-400">• Upper arms: ±90° range</p>
// // // // // // //               <p className="text-xs text-gray-400">• Lower arms follow upper arms</p>
// // // // // // //               <p className="text-xs text-gray-400">• Upper legs: ±60° range</p>
// // // // // // //               <p className="text-xs text-gray-400">• Lower legs follow upper legs</p>
// // // // // // //               <p className="text-xs text-gray-400">• Head: ±30° tilt</p>
// // // // // // //             </div>
// // // // // // //           )}
// // // // // // //         </div>
// // // // // // //       </div>
      
// // // // // // //       {/* Keyframe List Panel */}
// // // // // // //       {showKeyframeList && (
// // // // // // //         <div className="absolute bottom-24 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // // // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // // // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // //             {keyframes.map((kf, idx) => (
// // // // // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // // // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // // // // //                 <button
// // // // // // //                   onClick={() => {
// // // // // // //                     setCurrentTime(kf.time);
// // // // // // //                     applyKeyframePose(kf.time);
// // // // // // //                   }}
// // // // // // //                   className="px-2 py-0.5 bg-blue-600 rounded text-xs"
// // // // // // //                 >
// // // // // // //                   Go
// // // // // // //                 </button>
// // // // // // //                 <button
// // // // // // //                   onClick={() => deleteKeyframe(kf.time)}
// // // // // // //                   className="px-2 py-0.5 bg-red-600 rounded text-xs"
// // // // // // //                 >
// // // // // // //                   Del
// // // // // // //                 </button>
// // // // // // //               </div>
// // // // // // //             ))}
// // // // // // //           </div>
// // // // // // //         </div>
// // // // // // //       )}
      
// // // // // // //       {/* Timeline */}
// // // // // // //       <Timeline
// // // // // // //         duration={duration}
// // // // // // //         currentTime={currentTime}
// // // // // // //         keyframes={keyframes}
// // // // // // //         onTimeChange={(time) => {
// // // // // // //           setCurrentTime(time);
// // // // // // //           if (!isPlaying) applyKeyframePose(time);
// // // // // // //         }}
// // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // //         onDurationChange={setDuration}
// // // // // // //       />
// // // // // // //     </div>
// // // // // // //   );
// // // // // // // }








// // // // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // // // import { Canvas, useThree } from '@react-three/fiber';
// // // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Line } from '@react-three/drei';
// // // // // // // // import * as THREE from 'three';
// // // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // // import { CHARACTER_TYPES, CHARACTER_DEFINITIONS } from '../../constants/characterTypes';
// // // // // // // // import { 
// // // // // // // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // // // // // // //   Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
// // // // // // // //   Grid, Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
// // // // // // // //   MoveHorizontal, MoveVertical, MousePointer2
// // // // // // // // } from 'lucide-react';

// // // // // // // // // ============ COMMAND HISTORY ============
// // // // // // // // class CommandHistory {
// // // // // // // //   constructor(maxSize = 50) {
// // // // // // // //     this.undoStack = [];
// // // // // // // //     this.redoStack = [];
// // // // // // // //     this.maxSize = maxSize;
// // // // // // // //   }
  
// // // // // // // //   execute(command) {
// // // // // // // //     command.execute();
// // // // // // // //     this.undoStack.push(command);
// // // // // // // //     this.redoStack = [];
// // // // // // // //     if (this.undoStack.length > this.maxSize) {
// // // // // // // //       this.undoStack.shift();
// // // // // // // //     }
// // // // // // // //   }
  
// // // // // // // //   undo() {
// // // // // // // //     const command = this.undoStack.pop();
// // // // // // // //     if (command) {
// // // // // // // //       command.undo();
// // // // // // // //       this.redoStack.push(command);
// // // // // // // //     }
// // // // // // // //   }
  
// // // // // // // //   redo() {
// // // // // // // //     const command = this.redoStack.pop();
// // // // // // // //     if (command) {
// // // // // // // //       command.execute();
// // // // // // // //       this.undoStack.push(command);
// // // // // // // //     }
// // // // // // // //   }
  
// // // // // // // //   canUndo() { return this.undoStack.length > 0; }
// // // // // // // //   canRedo() { return this.redoStack.length > 0; }
// // // // // // // // }

// // // // // // // // class TransformCommand {
// // // // // // // //   constructor(bone, boneName, oldPosition, oldRotation, newPosition, newRotation, onUpdate) {
// // // // // // // //     this.bone = bone;
// // // // // // // //     this.boneName = boneName;
// // // // // // // //     this.oldPosition = oldPosition.clone();
// // // // // // // //     this.oldRotation = oldRotation.clone();
// // // // // // // //     this.newPosition = newPosition.clone();
// // // // // // // //     this.newRotation = newRotation.clone();
// // // // // // // //     this.onUpdate = onUpdate;
// // // // // // // //   }
  
// // // // // // // //   execute() {
// // // // // // // //     this.bone.position.copy(this.newPosition);
// // // // // // // //     this.bone.rotation.copy(this.newRotation);
// // // // // // // //     if (this.onUpdate) this.onUpdate(this.boneName, this.newPosition, this.newRotation);
// // // // // // // //   }
  
// // // // // // // //   undo() {
// // // // // // // //     this.bone.position.copy(this.oldPosition);
// // // // // // // //     this.bone.rotation.copy(this.oldRotation);
// // // // // // // //     if (this.onUpdate) this.onUpdate(this.boneName, this.oldPosition, this.oldRotation);
// // // // // // // //   }
// // // // // // // // }

// // // // // // // // // ============ CUSTOM ORBIT CONTROLS ============
// // // // // // // // function CustomOrbitControls1({ mode, cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // //   const { camera, gl } = useThree();
// // // // // // // //   const controlsRef = useRef();
// // // // // // // //   const isTransformMode = mode === 'translate' || mode === 'rotate' || mode === 'scale';
  
// // // // // // // //   // Store original limits when locks change
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // //         const currentAzimuth = controls.getAzimuthalAngle();
// // // // // // // //         controls.minAzimuth = currentAzimuth;
// // // // // // // //         controls.maxAzimuth = currentAzimuth;
// // // // // // // //       } else {
// // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // //       }
      
// // // // // // // //       if (cameraLockVertical) {
// // // // // // // //         const currentPolar = controls.getPolarAngle();
// // // // // // // //         controls.minPolarAngle = currentPolar;
// // // // // // // //         controls.maxPolarAngle = currentPolar;
// // // // // // // //       } else {
// // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // //       }
      
// // // // // // // //       controls.update();
// // // // // // // //     }
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enabled={!isTransformMode}
// // // // // // // //       enablePan={true}
// // // // // // // //       enableZoom={true}
// // // // // // // //       enableRotate={!isTransformMode}
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1.0}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }

// // // // // // // // // ============ CUSTOM ORBIT CONTROLS - FREE BY DEFAULT ============
// // // // // // // // function CustomOrbitControls2({ mode, cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // //   const controlsRef = useRef();
// // // // // // // //   const isTransformMode = mode === 'translate' || mode === 'rotate' || mode === 'scale';
  
// // // // // // // //   // Apply camera locks based on button states
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // //       // HORIZONTAL LOCK (Yaw/Azimuth) - prevents left/right rotation
// // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // //         const currentAzimuth = controls.getAzimuthalAngle();
// // // // // // // //         controls.minAzimuth = currentAzimuth;
// // // // // // // //         controls.maxAzimuth = currentAzimuth;
// // // // // // // //       } else {
// // // // // // // //         // FREE horizontal rotation
// // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // //       }
      
// // // // // // // //       // VERTICAL LOCK (Pitch/Polar) - prevents up/down rotation
// // // // // // // //       if (cameraLockVertical) {
// // // // // // // //         const currentPolar = controls.getPolarAngle();
// // // // // // // //         controls.minPolarAngle = currentPolar;
// // // // // // // //         controls.maxPolarAngle = currentPolar;
// // // // // // // //       } else {
// // // // // // // //         // FREE vertical rotation (limited to avoid flipping)
// // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // //       }
      
// // // // // // // //       controls.update();
// // // // // // // //     }
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enabled={!isTransformMode}
// // // // // // // //       enablePan={true}
// // // // // // // //       enableZoom={true}
// // // // // // // //       enableRotate={!isTransformMode}
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1.0}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }
// // // // // // // // // ============ CUSTOM ORBIT CONTROLS - NORMAL FREE ROTATION ============
// // // // // // // // function CustomOrbitControls4({ mode, cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // //   const controlsRef = useRef();
// // // // // // // //   const isTransformMode = mode === 'translate' || mode === 'rotate' || mode === 'scale';
  
// // // // // // // //   // Store original limits when locks change
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // //       // HORIZONTAL LOCK - prevents left/right rotation
// // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // //         const currentAzimuth = controls.getAzimuthalAngle();
// // // // // // // //         controls.minAzimuth = currentAzimuth;
// // // // // // // //         controls.maxAzimuth = currentAzimuth;
// // // // // // // //       } else {
// // // // // // // //         // FREE horizontal rotation
// // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // //       }
      
// // // // // // // //       // VERTICAL LOCK - prevents up/down rotation
// // // // // // // //       if (cameraLockVertical) {
// // // // // // // //         const currentPolar = controls.getPolarAngle();
// // // // // // // //         controls.minPolarAngle = currentPolar;
// // // // // // // //         controls.maxPolarAngle = currentPolar;
// // // // // // // //       } else {
// // // // // // // //         // FREE vertical rotation
// // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // //       }
      
// // // // // // // //       controls.update();
// // // // // // // //     }
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enabled={true}
// // // // // // // //       enablePan={true}
// // // // // // // //       enableZoom={true}
// // // // // // // //       enableRotate={true}
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1.0}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }
// // // // // // // // // ============ CUSTOM ORBIT CONTROLS - CORRECT LOCK BEHAVIOR ============
// // // // // // // // function CustomOrbitControls5({ cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // //   const controlsRef = useRef();
  
// // // // // // // //   // Apply camera locks based on button states
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // //       // HORIZONTAL LOCK = prevent left/right rotation
// // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // //         // Lock the current azimuth angle
// // // // // // // //         const currentAzimuth = controls.getAzimuthalAngle();
// // // // // // // //         controls.minAzimuth = currentAzimuth;
// // // // // // // //         controls.maxAzimuth = currentAzimuth;
// // // // // // // //       } else {
// // // // // // // //         // Allow free horizontal rotation
// // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // //       }
      
// // // // // // // //       // VERTICAL LOCK = prevent up/down rotation
// // // // // // // //       if (cameraLockVertical) {
// // // // // // // //         // Lock the current polar angle
// // // // // // // //         const currentPolar = controls.getPolarAngle();
// // // // // // // //         controls.minPolarAngle = currentPolar;
// // // // // // // //         controls.maxPolarAngle = currentPolar;
// // // // // // // //       } else {
// // // // // // // //         // Allow free vertical rotation (0 to PI to prevent flipping)
// // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // //       }
      
// // // // // // // //       controls.update();
// // // // // // // //     }
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enablePan={true}
// // // // // // // //       enableZoom={true}
// // // // // // // //       enableRotate={true}
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1.0}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }
// // // // // // // // // ============ CUSTOM ORBIT CONTROLS - BOTH LOCKS WORKING ============
// // // // // // // // function CustomOrbitControls6({ cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // //   const controlsRef = useRef();
// // // // // // // //   const lockedAngleRef = useRef({ azimuth: 0, polar: 0 });
  
// // // // // // // //   // Update locked angles when locks are activated
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // //         lockedAngleRef.current.azimuth = controlsRef.current.getAzimuthalAngle();
// // // // // // // //       }
// // // // // // // //       if (cameraLockVertical) {
// // // // // // // //         lockedAngleRef.current.polar = controlsRef.current.getPolarAngle();
// // // // // // // //       }
// // // // // // // //     }
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   // Apply camera locks on each frame
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (!controlsRef.current) return;
    
// // // // // // // //     const controls = controlsRef.current;
    
// // // // // // // //     // HORIZONTAL LOCK - prevent left/right rotation
// // // // // // // //     if (cameraLockHorizontal) {
// // // // // // // //       const lockedAzimuth = lockedAngleRef.current.azimuth;
// // // // // // // //       controls.minAzimuth = lockedAzimuth;
// // // // // // // //       controls.maxAzimuth = lockedAzimuth;
// // // // // // // //     } else {
// // // // // // // //       controls.minAzimuth = -Infinity;
// // // // // // // //       controls.maxAzimuth = Infinity;
// // // // // // // //     }
    
// // // // // // // //     // VERTICAL LOCK - prevent up/down rotation
// // // // // // // //     if (cameraLockVertical) {
// // // // // // // //       const lockedPolar = lockedAngleRef.current.polar;
// // // // // // // //       controls.minPolarAngle = lockedPolar;
// // // // // // // //       controls.maxPolarAngle = lockedPolar;
// // // // // // // //     } else {
// // // // // // // //       controls.minPolarAngle = 0;
// // // // // // // //       controls.maxPolarAngle = Math.PI;
// // // // // // // //     }
    
// // // // // // // //     controls.update();
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enablePan={true}
// // // // // // // //       enableZoom={true}
// // // // // // // //       enableRotate={true}
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1.0}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }
// // // // // // // // // ============ ALTERNATIVE: MANUAL CAMERA CONTROL ============
// // // // // // // // function CustomOrbitControls7({ cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // //   const { camera, gl } = useThree();
// // // // // // // //   const controlsRef = useRef();
// // // // // // // //   const lastPositionRef = useRef({ azimuth: 0, polar: 0 });
  
// // // // // // // //   // Track camera position
// // // // // // // //   const updateCameraConstraints = useCallback(() => {
// // // // // // // //     if (!controlsRef.current) return;
    
// // // // // // // //     const controls = controlsRef.current;
    
// // // // // // // //     if (cameraLockHorizontal) {
// // // // // // // //       // Force camera to stay at locked azimuth
// // // // // // // //       const currentAzimuth = controls.getAzimuthalAngle();
// // // // // // // //       if (Math.abs(currentAzimuth - lastPositionRef.current.azimuth) > 0.001) {
// // // // // // // //         controls.minAzimuth = lastPositionRef.current.azimuth;
// // // // // // // //         controls.maxAzimuth = lastPositionRef.current.azimuth;
// // // // // // // //       }
// // // // // // // //     } else {
// // // // // // // //       controls.minAzimuth = -Infinity;
// // // // // // // //       controls.maxAzimuth = Infinity;
// // // // // // // //       lastPositionRef.current.azimuth = controls.getAzimuthalAngle();
// // // // // // // //     }
    
// // // // // // // //     if (cameraLockVertical) {
// // // // // // // //       // Force camera to stay at locked polar
// // // // // // // //       const currentPolar = controls.getPolarAngle();
// // // // // // // //       if (Math.abs(currentPolar - lastPositionRef.current.polar) > 0.001) {
// // // // // // // //         controls.minPolarAngle = lastPositionRef.current.polar;
// // // // // // // //         controls.maxPolarAngle = lastPositionRef.current.polar;
// // // // // // // //       }
// // // // // // // //     } else {
// // // // // // // //       controls.minPolarAngle = 0;
// // // // // // // //       controls.maxPolarAngle = Math.PI;
// // // // // // // //       lastPositionRef.current.polar = controls.getPolarAngle();
// // // // // // // //     }
    
// // // // // // // //     controls.update();
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   // Update constraints on change
// // // // // // // //   const handleChange = useCallback(() => {
// // // // // // // //     updateCameraConstraints();
// // // // // // // //   }, [updateCameraConstraints]);
  
// // // // // // // //   // Set initial locked positions when locks are activated
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // //         lastPositionRef.current.azimuth = controlsRef.current.getAzimuthalAngle();
// // // // // // // //       }
// // // // // // // //       if (cameraLockVertical) {
// // // // // // // //         lastPositionRef.current.polar = controlsRef.current.getPolarAngle();
// // // // // // // //       }
// // // // // // // //       updateCameraConstraints();
// // // // // // // //     }
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical, updateCameraConstraints]);
  
// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enablePan={true}
// // // // // // // //       enableZoom={true}
// // // // // // // //       enableRotate={true}
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1.0}
// // // // // // // //       onChange={handleChange}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }
// // // // // // // // // ============ WORKING VERSION WITH DEBUG ============
// // // // // // // // function CustomOrbitControls8({ cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // //   const controlsRef = useRef();
// // // // // // // //   const lockedAzimuthRef = useRef(null);
// // // // // // // //   const lockedPolarRef = useRef(null);
  
// // // // // // // //   // Store the current angles when lock is activated
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       if (cameraLockHorizontal && lockedAzimuthRef.current === null) {
// // // // // // // //         lockedAzimuthRef.current = controlsRef.current.getAzimuthalAngle();
// // // // // // // //         console.log('🔒 Horizontal locked at:', lockedAzimuthRef.current);
// // // // // // // //       } else if (!cameraLockHorizontal) {
// // // // // // // //         lockedAzimuthRef.current = null;
// // // // // // // //       }
      
// // // // // // // //       if (cameraLockVertical && lockedPolarRef.current === null) {
// // // // // // // //         lockedPolarRef.current = controlsRef.current.getPolarAngle();
// // // // // // // //         console.log('🔒 Vertical locked at:', lockedPolarRef.current);
// // // // // // // //       } else if (!cameraLockVertical) {
// // // // // // // //         lockedPolarRef.current = null;
// // // // // // // //       }
// // // // // // // //     }
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   // Apply constraints
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // //       // Horizontal lock
// // // // // // // //       if (lockedAzimuthRef.current !== null) {
// // // // // // // //         controls.minAzimuth = lockedAzimuthRef.current;
// // // // // // // //         controls.maxAzimuth = lockedAzimuthRef.current;
// // // // // // // //         console.log('Applying horizontal lock:', lockedAzimuthRef.current);
// // // // // // // //       } else {
// // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // //       }
      
// // // // // // // //       // Vertical lock
// // // // // // // //       if (lockedPolarRef.current !== null) {
// // // // // // // //         controls.minPolarAngle = lockedPolarRef.current;
// // // // // // // //         controls.maxPolarAngle = lockedPolarRef.current;
// // // // // // // //         console.log('Applying vertical lock:', lockedPolarRef.current);
// // // // // // // //       } else {
// // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // //       }
      
// // // // // // // //       controls.update();
// // // // // // // //     }
// // // // // // // //   }, [lockedAzimuthRef.current, lockedPolarRef.current]);
  
// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enablePan={true}
// // // // // // // //       enableZoom={true}
// // // // // // // //       enableRotate={true}
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1.0}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }
// // // // // // // // // ============ CUSTOM ORBIT CONTROLS - SAME PATTERN FOR BOTH LOCKS ============
// // // // // // // // function CustomOrbitControls9({ cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // //   const controlsRef = useRef();
// // // // // // // //   const lockedAzimuthRef = useRef(null);
// // // // // // // //   const lockedPolarRef = useRef(null);
  
// // // // // // // //   // Store the current angles when lock is activated (same pattern for both)
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       // HORIZONTAL LOCK - same pattern as vertical lock
// // // // // // // //       if (cameraLockHorizontal && lockedAzimuthRef.current === null) {
// // // // // // // //         const currentAzimuth = controlsRef.current.getAzimuthalAngle();
// // // // // // // //         lockedAzimuthRef.current = currentAzimuth;
// // // // // // // //         console.log('🔒 Horizontal locked at:', currentAzimuth);
// // // // // // // //       } else if (!cameraLockHorizontal) {
// // // // // // // //         lockedAzimuthRef.current = null;
// // // // // // // //         console.log('🔓 Horizontal unlocked');
// // // // // // // //       }
      
// // // // // // // //       // VERTICAL LOCK - working pattern
// // // // // // // //       if (cameraLockVertical && lockedPolarRef.current === null) {
// // // // // // // //         const currentPolar = controlsRef.current.getPolarAngle();
// // // // // // // //         lockedPolarRef.current = currentPolar;
// // // // // // // //         console.log('🔒 Vertical locked at:', currentPolar);
// // // // // // // //       } else if (!cameraLockVertical) {
// // // // // // // //         lockedPolarRef.current = null;
// // // // // // // //         console.log('🔓 Vertical unlocked');
// // // // // // // //       }
// // // // // // // //     }
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // //   // Apply constraints - identical pattern for both axes
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (controlsRef.current) {
// // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // //       // HORIZONTAL lock - SAME as vertical lock pattern
// // // // // // // //       if (lockedAzimuthRef.current !== null) {
// // // // // // // //         // Set both min and max to the same value to lock
// // // // // // // //         controls.minAzimuth = lockedAzimuthRef.current;
// // // // // // // //         controls.maxAzimuth = lockedAzimuthRef.current;
// // // // // // // //       } else {
// // // // // // // //         // Free rotation
// // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // //       }
      
// // // // // // // //       // VERTICAL lock - working pattern
// // // // // // // //       if (lockedPolarRef.current !== null) {
// // // // // // // //         // Set both min and max to the same value to lock
// // // // // // // //         controls.minPolarAngle = lockedPolarRef.current;
// // // // // // // //         controls.maxPolarAngle = lockedPolarRef.current;
// // // // // // // //       } else {
// // // // // // // //         // Free rotation (limited to avoid flipping)
// // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // //       }
      
// // // // // // // //       controls.update();
// // // // // // // //     }
// // // // // // // //   }, [lockedAzimuthRef.current, lockedPolarRef.current]);
  
// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enablePan={true}
// // // // // // // //       enableZoom={true}
// // // // // // // //       enableRotate={true}
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1.0}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }
// // // // // // // // function CustomOrbitControls({
// // // // // // // //   cameraLockHorizontal,
// // // // // // // //   cameraLockVertical
// // // // // // // // }) {
// // // // // // // //   const controlsRef = useRef();
// // // // // // // //   const lockedAzimuthRef = useRef(null);
// // // // // // // //   const lockedPolarRef = useRef(null);

// // // // // // // //   useEffect(() => {
// // // // // // // //     const controls = controlsRef.current;
// // // // // // // //     if (!controls) return;

// // // // // // // //     // Horizontal lock
// // // // // // // //     if (cameraLockHorizontal) {
// // // // // // // //       if (lockedAzimuthRef.current === null) {
// // // // // // // //         lockedAzimuthRef.current =
// // // // // // // //           controls.getAzimuthalAngle();
// // // // // // // //       }
// // // // // // // //     } else {
// // // // // // // //       lockedAzimuthRef.current = null;
// // // // // // // //     }

// // // // // // // //     // Vertical lock
// // // // // // // //     if (cameraLockVertical) {
// // // // // // // //       if (lockedPolarRef.current === null) {
// // // // // // // //         lockedPolarRef.current =
// // // // // // // //           controls.getPolarAngle();
// // // // // // // //       }
// // // // // // // //     } else {
// // // // // // // //       lockedPolarRef.current = null;
// // // // // // // //     }

// // // // // // // //     // Apply horizontal lock
// // // // // // // //     if (lockedAzimuthRef.current !== null) {
// // // // // // // //       controls.minAzimuthAngle =
// // // // // // // //         lockedAzimuthRef.current;
// // // // // // // //       controls.maxAzimuthAngle =
// // // // // // // //         lockedAzimuthRef.current;
// // // // // // // //     } else {
// // // // // // // //       controls.minAzimuthAngle = -Infinity;
// // // // // // // //       controls.maxAzimuthAngle = Infinity;
// // // // // // // //     }

// // // // // // // //     // Apply vertical lock
// // // // // // // //     if (lockedPolarRef.current !== null) {
// // // // // // // //       controls.minPolarAngle =
// // // // // // // //         lockedPolarRef.current;
// // // // // // // //       controls.maxPolarAngle =
// // // // // // // //         lockedPolarRef.current;
// // // // // // // //     } else {
// // // // // // // //       controls.minPolarAngle = 0;
// // // // // // // //       controls.maxPolarAngle = Math.PI;
// // // // // // // //     }

// // // // // // // //     controls.update();
// // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);

// // // // // // // //   return (
// // // // // // // //     <OrbitControls
// // // // // // // //       ref={controlsRef}
// // // // // // // //       enablePan
// // // // // // // //       enableZoom
// // // // // // // //       enableRotate
// // // // // // // //       zoomSpeed={1.2}
// // // // // // // //       panSpeed={0.8}
// // // // // // // //       rotateSpeed={1}
// // // // // // // //     />
// // // // // // // //   );
// // // // // // // // }



// // // // // // // // // ============ TRANSFORMABLE BONE - FIXED FOR ROTATION ============
// // // // // // // // function TransformableBone({ 
// // // // // // // //   boneName, initialPosition, initialRotation, onUpdate, selected, onSelect, 
// // // // // // // //   color, boneRef, transformMode, space, axisLock, visible, locked,
// // // // // // // //   onTransformStart, onTransformEnd, snapEnabled, snapValue,
// // // // // // // //   isTransforming, setIsTransforming
// // // // // // // // }) {
// // // // // // // //   const groupRef = useRef(null);
// // // // // // // //   const transformControlRef = useRef(null);
// // // // // // // //   const startPositionRef = useRef(null);
// // // // // // // //   const startRotationRef = useRef(null);
// // // // // // // //   const lastEmitTimeRef = useRef(0);
  
// // // // // // // //   // Setup ref
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (groupRef.current && boneRef) {
// // // // // // // //       boneRef(groupRef.current);
// // // // // // // //     }
// // // // // // // //   }, [boneRef]);
  
// // // // // // // //   // Initialize position and rotation
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (groupRef.current) {
// // // // // // // //       groupRef.current.position.set(initialPosition[0], initialPosition[1], initialPosition[2]);
// // // // // // // //       groupRef.current.rotation.set(initialRotation[0], initialRotation[1], initialRotation[2]);
// // // // // // // //     }
// // // // // // // //   }, []);
  
// // // // // // // //   const applySnapping = useCallback((position) => {
// // // // // // // //     if (!snapEnabled) return position;
// // // // // // // //     return {
// // // // // // // //       x: Math.round(position.x / snapValue) * snapValue,
// // // // // // // //       y: Math.round(position.y / snapValue) * snapValue,
// // // // // // // //       z: Math.round(position.z / snapValue) * snapValue
// // // // // // // //     };
// // // // // // // //   }, [snapEnabled, snapValue]);
  
// // // // // // // //   // Handle transform start
// // // // // // // //   const handleTransformStart = useCallback(() => {
// // // // // // // //     if (groupRef.current) {
// // // // // // // //       startPositionRef.current = groupRef.current.position.clone();
// // // // // // // //       startRotationRef.current = groupRef.current.rotation.clone();
// // // // // // // //       setIsTransforming(true);
// // // // // // // //       if (onTransformStart) onTransformStart(boneName);
// // // // // // // //     }
// // // // // // // //   }, [boneName, onTransformStart, setIsTransforming]);
  
// // // // // // // //   // Handle transform change - FIXED to capture rotation properly
// // // // // // // //   const handleTransformChange = useCallback(() => {
// // // // // // // //     if (!groupRef.current || !onUpdate) return;
    
// // // // // // // //     const now = Date.now();
// // // // // // // //     // Throttle updates to 60fps
// // // // // // // //     if (now - lastEmitTimeRef.current < 16) return;
// // // // // // // //     lastEmitTimeRef.current = now;
    
// // // // // // // //     let position = groupRef.current.position.clone();
// // // // // // // //     const rotation = groupRef.current.rotation.clone();
    
// // // // // // // //     if (snapEnabled && transformMode === 'translate') {
// // // // // // // //       const snapped = applySnapping(position);
// // // // // // // //       position.set(snapped.x, snapped.y, snapped.z);
// // // // // // // //       groupRef.current.position.copy(position);
// // // // // // // //     }
    
// // // // // // // //     // Log rotation changes for debugging
// // // // // // // //     if (Math.abs(rotation.z) > 0.01) {
// // // // // // // //       console.log(`🦴 ${boneName} rotation changed:`, {
// // // // // // // //         x: rotation.x.toFixed(3),
// // // // // // // //         y: rotation.y.toFixed(3),
// // // // // // // //         z: rotation.z.toFixed(3)
// // // // // // // //       });
// // // // // // // //     }
    
// // // // // // // //     onUpdate(position, rotation);
// // // // // // // //   }, [onUpdate, snapEnabled, transformMode, applySnapping, boneName]);
  
// // // // // // // //   // Handle transform end
// // // // // // // //   const handleTransformEnd = useCallback(() => {
// // // // // // // //     if (groupRef.current && startPositionRef.current && onTransformEnd) {
// // // // // // // //       onTransformEnd(
// // // // // // // //         boneName, 
// // // // // // // //         startPositionRef.current, 
// // // // // // // //         startRotationRef.current, 
// // // // // // // //         groupRef.current.position.clone(), 
// // // // // // // //         groupRef.current.rotation.clone()
// // // // // // // //       );
// // // // // // // //     }
// // // // // // // //     setIsTransforming(false);
// // // // // // // //   }, [boneName, onTransformEnd, setIsTransforming]);
  
// // // // // // // //   const getAxisVisibility = () => {
// // // // // // // //     switch(axisLock) {
// // // // // // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // // // // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // // // // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // // // // // //       case 'xy': return { showX: true, showY: true, showZ: false };
// // // // // // // //       case 'xz': return { showX: true, showY: false, showZ: true };
// // // // // // // //       case 'yz': return { showX: false, showY: true, showZ: true };
// // // // // // // //       default: return { showX: true, showY: true, showZ: true };
// // // // // // // //     }
// // // // // // // //   };
  
// // // // // // // //   if (!visible) return null;
  
// // // // // // // //   return (
// // // // // // // //     <>
// // // // // // // //       {/* The actual bone group */}
// // // // // // // //       <group ref={groupRef}>
// // // // // // // //         <mesh 
// // // // // // // //           onClick={(e) => { e.stopPropagation(); if (!locked) onSelect(boneName); }}
// // // // // // // //           onPointerOver={(e) => { if (!selected) document.body.style.cursor = 'pointer'; }}
// // // // // // // //           onPointerOut={() => { document.body.style.cursor = 'default'; }}
// // // // // // // //         >
// // // // // // // //           <sphereGeometry args={[0.15, 32, 32]} />
// // // // // // // //           <meshStandardMaterial 
// // // // // // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // // // // // //             emissive={selected ? '#ff0000' : '#000000'}
// // // // // // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // // // // // //             roughness={0.3}
// // // // // // // //             metalness={0.1}
// // // // // // // //             transparent={locked}
// // // // // // // //             opacity={locked ? 0.5 : 1}
// // // // // // // //           />
// // // // // // // //         </mesh>
        
// // // // // // // //         {selected && !locked && (
// // // // // // // //           <mesh>
// // // // // // // //             <ringGeometry args={[0.18, 0.22, 32]} />
// // // // // // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // // // // // //           </mesh>
// // // // // // // //         )}
// // // // // // // //       </group>
      
// // // // // // // //       {/* Transform controls as sibling */}
// // // // // // // //       {selected && !locked && groupRef.current && (
// // // // // // // //         <TransformControls
// // // // // // // //           ref={transformControlRef}
// // // // // // // //           object={groupRef.current}
// // // // // // // //           mode={transformMode}
// // // // // // // //           space={space === 'world' ? 'world' : 'local'}
// // // // // // // //           size={0.8}
// // // // // // // //           {...getAxisVisibility()}
// // // // // // // //           onMouseDown={handleTransformStart}
// // // // // // // //           onObjectChange={handleTransformChange}
// // // // // // // //           onMouseUp={handleTransformEnd}
// // // // // // // //         />
// // // // // // // //       )}
// // // // // // // //     </>
// // // // // // // //   );
// // // // // // // // }

// // // // // // // // // ============ BONE HIERARCHY PANEL ============
// // // // // // // // function BonePanel({ bones, selectedBone, onSelectBone, onToggleVisibility, onToggleLock, boneVisibility, boneLock }) {
// // // // // // // //   return (
// // // // // // // //     <div className="bg-gray-800 rounded-lg p-3">
// // // // // // // //       <h3 className="text-sm font-semibold mb-2 flex items-center">
// // // // // // // //         <Bone size={14} className="mr-2" />
// // // // // // // //         Bone Hierarchy
// // // // // // // //       </h3>
// // // // // // // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // //         {Object.keys(bones).map(boneName => {
// // // // // // // //           const def = bones[boneName];
// // // // // // // //           const isVisible = boneVisibility[boneName] !== false;
// // // // // // // //           const isLocked = boneLock[boneName] === true;
          
// // // // // // // //           return (
// // // // // // // //             <div 
// // // // // // // //               key={boneName}
// // // // // // // //               className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${
// // // // // // // //                 selectedBone === boneName ? 'bg-blue-600' : ''
// // // // // // // //               }`}
// // // // // // // //               onClick={() => onSelectBone(boneName)}
// // // // // // // //               style={{ marginLeft: def.parent ? '20px' : '0px' }}
// // // // // // // //             >
// // // // // // // //               <div className="flex items-center space-x-2">
// // // // // // // //                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: def.color }} />
// // // // // // // //                 <span className="text-xs">{boneName}</span>
// // // // // // // //               </div>
// // // // // // // //               <div className="flex space-x-1">
// // // // // // // //                 <button
// // // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleVisibility(boneName); }}
// // // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // // //                   title={isVisible ? 'Hide' : 'Show'}
// // // // // // // //                 >
// // // // // // // //                   {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
// // // // // // // //                 </button>
// // // // // // // //                 <button
// // // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleLock(boneName); }}
// // // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // // //                   title={isLocked ? 'Unlock' : 'Lock'}
// // // // // // // //                 >
// // // // // // // //                   {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
// // // // // // // //                 </button>
// // // // // // // //               </div>
// // // // // // // //             </div>
// // // // // // // //           );
// // // // // // // //         })}
// // // // // // // //       </div>
// // // // // // // //     </div>
// // // // // // // //   );
// // // // // // // // }

// // // // // // // // // ============ ONION SKIN ============
// // // // // // // // function OnionSkin({ keyframes, currentTime, bonesRef, boneDefinitions, isPlaying, opacity = 0.3 }) {
// // // // // // // //   const [ghostFrames, setGhostFrames] = useState([]);
  
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (!isPlaying && keyframes.length > 0) {
// // // // // // // //       let prevKf = null;
// // // // // // // //       let nextKf = null;
      
// // // // // // // //       for (let i = 0; i < keyframes.length; i++) {
// // // // // // // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // // // // // // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // // // // // // //       }
      
// // // // // // // //       const ghosts = [];
// // // // // // // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, label: 'Previous', color: '#44ff44' });
// // // // // // // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, label: 'Next', color: '#ffaa44' });
      
// // // // // // // //       setGhostFrames(ghosts);
// // // // // // // //     } else {
// // // // // // // //       setGhostFrames([]);
// // // // // // // //     }
// // // // // // // //   }, [currentTime, keyframes, isPlaying, opacity]);
  
// // // // // // // //   if (ghostFrames.length === 0) return null;
  
// // // // // // // //   return (
// // // // // // // //     <>
// // // // // // // //       {ghostFrames.map((ghost, idx) => (
// // // // // // // //         <group key={idx}>
// // // // // // // //           {Object.keys(boneDefinitions).map(boneName => {
// // // // // // // //             const ghostBone = ghost.keyframe.bones[boneName];
// // // // // // // //             if (!ghostBone) return null;
            
// // // // // // // //             return (
// // // // // // // //               <mesh
// // // // // // // //                 key={`ghost-${idx}-${boneName}`}
// // // // // // // //                 position={[ghostBone.position.x, ghostBone.position.y, ghostBone.position.z]}
// // // // // // // //                 rotation={[ghostBone.rotation.x, ghostBone.rotation.y, ghostBone.rotation.z]}
// // // // // // // //               >
// // // // // // // //                 <sphereGeometry args={[0.1, 16, 16]} />
// // // // // // // //                 <meshStandardMaterial 
// // // // // // // //                   color={ghost.color || '#888888'} 
// // // // // // // //                   transparent 
// // // // // // // //                   opacity={ghost.opacity}
// // // // // // // //                   emissive={ghost.color || '#444444'}
// // // // // // // //                   emissiveIntensity={0.2}
// // // // // // // //                 />
// // // // // // // //               </mesh>
// // // // // // // //             );
// // // // // // // //           })}
// // // // // // // //         </group>
// // // // // // // //       ))}
// // // // // // // //     </>
// // // // // // // //   );
// // // // // // // // }

// // // // // // // // // ============ MAIN MOTION EDITOR ============
// // // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // // // // // //   const [transformMode, setTransformMode] = useState('translate');
// // // // // // // //   const [transformSpace, setTransformSpace] = useState('world');
// // // // // // // //   const [axisLock, setAxisLock] = useState('none');
// // // // // // // //   const [boneVisibility, setBoneVisibility] = useState({});
// // // // // // // //   const [boneLock, setBoneLock] = useState({});
// // // // // // // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// // // // // // // //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// // // // // // // //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// // // // // // // //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// // // // // // // //   const [snapEnabled, setSnapEnabled] = useState(false);
// // // // // // // //   const [snapValue, setSnapValue] = useState(0.1);
// // // // // // // //   const [isTransforming, setIsTransforming] = useState(false);
// // // // // // // //   const [characterType, setCharacterType] = useState(() => {
// // // // // // // //     const saved = localStorage.getItem('preferredCharacterType');
// // // // // // // //     return saved || CHARACTER_TYPES.ADVANCED;
// // // // // // // //   });
  
// // // // // // // //   const animationRef = useRef();
// // // // // // // //   const bonesRef = useRef({});
// // // // // // // //   const lastKeyframeTimeRef = useRef(0);
// // // // // // // //   const initialPoseRef = useRef(null);
// // // // // // // //   const commandHistory = useRef(new CommandHistory());
  
// // // // // // // //   const boneDefinitions = CHARACTER_DEFINITIONS[characterType].bones;
  
// // // // // // // //   // Handle transform update - FIXED to properly capture rotation
// // // // // // // //   const handleTransformUpdate = useCallback((boneName, position, rotation) => {
// // // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // // //     const bone = bonesRef.current[boneName];
// // // // // // // //     bone.position.copy(position);
// // // // // // // //     bone.rotation.copy(rotation);
    
// // // // // // // //     // Debug logging
// // // // // // // //     console.log(`🦴 ${boneName} updated:`, {
// // // // // // // //       pos: `${position.x.toFixed(2)}, ${position.y.toFixed(2)}, ${position.z.toFixed(2)}`,
// // // // // // // //       rot: `${rotation.x.toFixed(2)}, ${rotation.y.toFixed(2)}, ${rotation.z.toFixed(2)}`
// // // // // // // //     });
    
// // // // // // // //     // Auto-capture keyframe
// // // // // // // //     if (autoKeyframe && !isPlaying) {
// // // // // // // //       const now = Date.now();
// // // // // // // //       if (now - lastKeyframeTimeRef.current > 100) {
// // // // // // // //         lastKeyframeTimeRef.current = now;
// // // // // // // //         captureKeyframe();
// // // // // // // //       }
// // // // // // // //     }
// // // // // // // //   }, [autoKeyframe, isPlaying]);
  
// // // // // // // //   // Capture keyframe - FIXED to store actual rotation values
// // // // // // // //   const captureKeyframe = useCallback(() => {
// // // // // // // //     if (!bonesRef.current) return;
    
// // // // // // // //     const newKeyframe = {
// // // // // // // //       time: currentTime,
// // // // // // // //       bones: {}
// // // // // // // //     };
    
// // // // // // // //     // Capture current transforms from all bones
// // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // //       if (boneVisibility[boneName] !== false) {
// // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // //         if (bone) {
// // // // // // // //           newKeyframe.bones[boneName] = {
// // // // // // // //             position: {
// // // // // // // //               x: bone.position.x,
// // // // // // // //               y: bone.position.y,
// // // // // // // //               z: bone.position.z
// // // // // // // //             },
// // // // // // // //             rotation: {
// // // // // // // //               x: bone.rotation.x,
// // // // // // // //               y: bone.rotation.y,
// // // // // // // //               z: bone.rotation.z
// // // // // // // //             }
// // // // // // // //           };
// // // // // // // //         }
// // // // // // // //       }
// // // // // // // //     });
    
// // // // // // // //     // Check if any rotation values are non-zero
// // // // // // // //     let hasRotation = false;
// // // // // // // //     Object.values(newKeyframe.bones).forEach(bone => {
// // // // // // // //       if (Math.abs(bone.rotation.x) > 0.01 || 
// // // // // // // //           Math.abs(bone.rotation.y) > 0.01 || 
// // // // // // // //           Math.abs(bone.rotation.z) > 0.01) {
// // // // // // // //         hasRotation = true;
// // // // // // // //       }
// // // // // // // //     });
    
// // // // // // // //     console.log(`📸 Captured keyframe at ${currentTime.toFixed(2)}s`, {
// // // // // // // //       hasRotation,
// // // // // // // //       sampleBone: newKeyframe.bones.rightUpperArm?.rotation
// // // // // // // //     });
    
// // // // // // // //     // Add or replace keyframe
// // // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // //     let newKeyframes;
// // // // // // // //     if (existingIndex !== -1) {
// // // // // // // //       newKeyframes = [...keyframes];
// // // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // // //     } else {
// // // // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // // // //     }
    
// // // // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // // // //     setKeyframes(newKeyframes);
    
// // // // // // // //     // Visual feedback
// // // // // // // //     const btn = document.getElementById('captureBtn');
// // // // // // // //     if (btn) {
// // // // // // // //       btn.classList.add('bg-green-600');
// // // // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // // // //     }
// // // // // // // //   }, [currentTime, keyframes, boneVisibility]);
  
// // // // // // // //   // Handle transform end for undo
// // // // // // // //   const handleTransformEnd = useCallback((boneName, oldPos, oldRot, newPos, newRot) => {
// // // // // // // //     const command = new TransformCommand(
// // // // // // // //       bonesRef.current[boneName],
// // // // // // // //       boneName,
// // // // // // // //       oldPos, oldRot, newPos, newRot,
// // // // // // // //       handleTransformUpdate
// // // // // // // //     );
// // // // // // // //     commandHistory.current.execute(command);
// // // // // // // //   }, [handleTransformUpdate]);
  
// // // // // // // //   // Undo/Redo
// // // // // // // //   const handleUndo = () => commandHistory.current.undo();
// // // // // // // //   const handleRedo = () => commandHistory.current.redo();
  
// // // // // // // //   // Apply keyframe pose
// // // // // // // //   const applyKeyframePose = useCallback((time) => {
// // // // // // // //     if (keyframes.length === 0 || !bonesRef.current) return;
    
// // // // // // // //     let prevKf = null;
// // // // // // // //     let nextKf = null;
    
// // // // // // // //     for (let i = 0; i < keyframes.length; i++) {
// // // // // // // //       if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // // // // // //       if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // // // // // //     }
    
// // // // // // // //     if (!prevKf) prevKf = keyframes[0];
// // // // // // // //     if (!nextKf) nextKf = keyframes[keyframes.length - 1];
    
// // // // // // // //     let t = 0;
// // // // // // // //     if (prevKf.time !== nextKf.time) {
// // // // // // // //       t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// // // // // // // //     }
    
// // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // //       if (boneLock[boneName]) return;
      
// // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // //       const prevBone = prevKf.bones[boneName];
// // // // // // // //       const nextBone = nextKf.bones[boneName];
      
// // // // // // // //       if (prevBone && nextBone && bone && boneVisibility[boneName] !== false) {
// // // // // // // //         // Interpolate position
// // // // // // // //         bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
// // // // // // // //         bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
// // // // // // // //         bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
        
// // // // // // // //         // Interpolate rotation
// // // // // // // //         bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
// // // // // // // //         bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
// // // // // // // //         bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
// // // // // // // //       }
// // // // // // // //     });
// // // // // // // //   }, [keyframes, boneLock, boneVisibility]);
  
// // // // // // // //   // Preview animation
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // // // //       const startTime = performance.now() / 1000;
      
// // // // // // // //       const animate = () => {
// // // // // // // //         const now = performance.now() / 1000;
// // // // // // // //         const elapsed = now - startTime;
// // // // // // // //         let animTime = elapsed % duration;
// // // // // // // //         setCurrentTime(animTime);
// // // // // // // //         applyKeyframePose(animTime);
        
// // // // // // // //         if (isPlaying) {
// // // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // // //         }
// // // // // // // //       };
      
// // // // // // // //       animate();
// // // // // // // //       return () => {
// // // // // // // //         if (animationRef.current) cancelAnimationFrame(animationRef.current);
// // // // // // // //       };
// // // // // // // //     }
// // // // // // // //   }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
// // // // // // // //   // Save initial pose
// // // // // // // //   useEffect(() => {
// // // // // // // //     if (initialPoseRef.current === null && Object.keys(bonesRef.current).length === Object.keys(boneDefinitions).length) {
// // // // // // // //       const pose = {};
// // // // // // // //       Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // //         if (bone) {
// // // // // // // //           pose[boneName] = {
// // // // // // // //             position: bone.position.clone(),
// // // // // // // //             rotation: bone.rotation.clone()
// // // // // // // //           };
// // // // // // // //         }
// // // // // // // //       });
// // // // // // // //       initialPoseRef.current = pose;
// // // // // // // //       console.log('✅ Initial pose captured');
// // // // // // // //     }
// // // // // // // //   }, [bonesRef.current, boneDefinitions]);
  
// // // // // // // //   // Reset pose
// // // // // // // //   const resetPose = () => {
// // // // // // // //     if (initialPoseRef.current) {
// // // // // // // //       Object.keys(initialPoseRef.current).forEach(boneName => {
// // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // //         const pose = initialPoseRef.current[boneName];
// // // // // // // //         if (bone && pose) {
// // // // // // // //           bone.position.copy(pose.position);
// // // // // // // //           bone.rotation.copy(pose.rotation);
// // // // // // // //         }
// // // // // // // //       });
// // // // // // // //     }
// // // // // // // //   };
  
// // // // // // // //   // Convert to animation data
// // // // // // // //   const convertToAnimationData = () => {
// // // // // // // //     const animationData = {
// // // // // // // //       name: motionName,
// // // // // // // //       duration: duration,
// // // // // // // //       loop: false,
// // // // // // // //       bones: {}
// // // // // // // //     };
    
// // // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // // //       animationData.bones[boneName] = {
// // // // // // // //         rotation_z: [], rotation_x: [], rotation_y: [],
// // // // // // // //         position_x: [], position_y: [], position_z: []
// // // // // // // //       };
      
// // // // // // // //       keyframes.forEach(kf => {
// // // // // // // //         const boneData = kf.bones[boneName];
// // // // // // // //         if (boneData) {
// // // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // //         }
// // // // // // // //       });
// // // // // // // //     });
    
// // // // // // // //     console.log('💾 Saving animation data with rotations:', animationData);
// // // // // // // //     return animationData;
// // // // // // // //   };
  
// // // // // // // //   // Save motion
// // // // // // // //   const handleSave = () => {
// // // // // // // //     if (keyframes.length === 0) {
// // // // // // // //       alert('Please add at least one keyframe before saving');
// // // // // // // //       return;
// // // // // // // //     }
    
// // // // // // // //     const animationData = convertToAnimationData();
// // // // // // // //     onSave({
// // // // // // // //       name: motionName,
// // // // // // // //       duration: duration,
// // // // // // // //       loop: false,
// // // // // // // //       animation_data: animationData
// // // // // // // //     });
// // // // // // // //   };
  
// // // // // // // //   // Delete keyframe
// // // // // // // //   const deleteKeyframe = (time) => {
// // // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // // //   };
  
// // // // // // // //   // Toggle bone functions
// // // // // // // //   const toggleBoneVisibility = (boneName) => {
// // // // // // // //     setBoneVisibility(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // // //   };
  
// // // // // // // //   const toggleBoneLock = (boneName) => {
// // // // // // // //     setBoneLock(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // // //   };
  
// // // // // // // //   // Keyboard shortcuts
// // // // // // // //   useEffect(() => {
// // // // // // // //     const handleKeyDown = (e) => {
// // // // // // // //       if (isTransforming) return;
      
// // // // // // // //       if (e.ctrlKey && e.key === 'z') {
// // // // // // // //         e.preventDefault();
// // // // // // // //         handleUndo();
// // // // // // // //       }
// // // // // // // //       if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'Z')) {
// // // // // // // //         e.preventDefault();
// // // // // // // //         handleRedo();
// // // // // // // //       }
// // // // // // // //       if (e.key === 'g' && !e.ctrlKey) {
// // // // // // // //         e.preventDefault();
// // // // // // // //         setTransformMode('translate');
// // // // // // // //       }
// // // // // // // //       if (e.key === 'r' && !e.ctrlKey) {
// // // // // // // //         e.preventDefault();
// // // // // // // //         setTransformMode('rotate');
// // // // // // // //       }
// // // // // // // //       if (e.key === 's' && !e.ctrlKey && !e.shiftKey) {
// // // // // // // //         e.preventDefault();
// // // // // // // //         setTransformMode('scale');
// // // // // // // //       }
// // // // // // // //       if (e.key === 'k' && !e.ctrlKey) {
// // // // // // // //         e.preventDefault();
// // // // // // // //         captureKeyframe();
// // // // // // // //       }
// // // // // // // //       if (e.key === ' ' && !e.ctrlKey) {
// // // // // // // //         e.preventDefault();
// // // // // // // //         setIsPlaying(!isPlaying);
// // // // // // // //       }
// // // // // // // //     };
    
// // // // // // // //     window.addEventListener('keydown', handleKeyDown);
// // // // // // // //     return () => window.removeEventListener('keydown', handleKeyDown);
// // // // // // // //   }, [handleUndo, handleRedo, captureKeyframe, isPlaying, isTransforming]);
  
// // // // // // // //   // Render bone hierarchy
// // // // // // // //   const renderBoneHierarchy = (parentName = null) => {
// // // // // // // //     const bones = Object.keys(boneDefinitions).filter(boneName => 
// // // // // // // //       boneDefinitions[boneName].parent === parentName
// // // // // // // //     );
    
// // // // // // // //     return bones.map(boneName => {
// // // // // // // //       const def = boneDefinitions[boneName];
      
// // // // // // // //       return (
// // // // // // // //         <group key={boneName}>
// // // // // // // //           <TransformableBone
// // // // // // // //             boneName={boneName}
// // // // // // // //             initialPosition={def.position}
// // // // // // // //             initialRotation={def.rotation}
// // // // // // // //             onUpdate={(pos, rot) => handleTransformUpdate(boneName, pos, rot)}
// // // // // // // //             onTransformStart={() => {}}
// // // // // // // //             onTransformEnd={handleTransformEnd}
// // // // // // // //             selected={selectedBone === boneName}
// // // // // // // //             onSelect={setSelectedBone}
// // // // // // // //             color={def.color}
// // // // // // // //             boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // // //             transformMode={transformMode}
// // // // // // // //             space={transformSpace}
// // // // // // // //             axisLock={axisLock}
// // // // // // // //             visible={boneVisibility[boneName] !== false}
// // // // // // // //             locked={boneLock[boneName] === true}
// // // // // // // //             snapEnabled={snapEnabled}
// // // // // // // //             snapValue={snapValue}
// // // // // // // //             isTransforming={isTransforming}
// // // // // // // //             setIsTransforming={setIsTransforming}
// // // // // // // //           />
// // // // // // // //           {renderBoneHierarchy(boneName)}
// // // // // // // //         </group>
// // // // // // // //       );
// // // // // // // //     });
// // // // // // // //   };
  
// // // // // // // //   // Render bone lines
// // // // // // // //   const renderBoneLines = () => {
// // // // // // // //     const lines = [];
    
// // // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // // //       const def = boneDefinitions[boneName];
// // // // // // // //       if (def.parent && bonesRef.current[boneName] && bonesRef.current[def.parent]) {
// // // // // // // //         lines.push(
// // // // // // // //           <Line
// // // // // // // //             key={`line-${boneName}`}
// // // // // // // //             points={[bonesRef.current[def.parent].position, bonesRef.current[boneName].position]}
// // // // // // // //             color="#888888"
// // // // // // // //             lineWidth={2}
// // // // // // // //           />
// // // // // // // //         );
// // // // // // // //       }
// // // // // // // //     });
    
// // // // // // // //     return lines;
// // // // // // // //   };
  
// // // // // // // //   return (
// // // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // // //       {/* Header */}
// // // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // // // // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // // // // //           <div className="flex items-center space-x-4">
// // // // // // // //             <h2 className="text-xl font-bold">Motion Editor</h2>
// // // // // // // //             <input
// // // // // // // //               type="text"
// // // // // // // //               value={motionName}
// // // // // // // //               onChange={(e) => setMotionName(e.target.value)}
// // // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
// // // // // // // //               placeholder="Motion name"
// // // // // // // //             />
// // // // // // // //           </div>
          
// // // // // // // //           <div className="flex space-x-2 flex-wrap gap-1">
// // // // // // // //             {/* Character Type */}
// // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // //               <button
// // // // // // // //                 onClick={() => {
// // // // // // // //                   setCharacterType(CHARACTER_TYPES.CLASSIC);
// // // // // // // //                   localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC);
// // // // // // // //                 }}
// // // // // // // //                 className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-600' : ''}`}
// // // // // // // //               >
// // // // // // // //                 🟢 Classic
// // // // // // // //               </button>
// // // // // // // //               <button
// // // // // // // //                 onClick={() => {
// // // // // // // //                   setCharacterType(CHARACTER_TYPES.ADVANCED);
// // // // // // // //                   localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED);
// // // // // // // //                 }}
// // // // // // // //                 className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-600' : ''}`}
// // // // // // // //               >
// // // // // // // //                 🔥 Advanced
// // // // // // // //               </button>
// // // // // // // //             </div>
            
// // // // // // // //             {/* Transform Mode */}
// // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // //               <button
// // // // // // // //                 onClick={() => setTransformMode('translate')}
// // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`}
// // // // // // // //                 title="Move (G)"
// // // // // // // //               >
// // // // // // // //                 <Move size={14} />
// // // // // // // //               </button>
// // // // // // // //               <button
// // // // // // // //                 onClick={() => setTransformMode('rotate')}
// // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`}
// // // // // // // //                 title="Rotate (R)"
// // // // // // // //               >
// // // // // // // //                 <RotateCw size={14} />
// // // // // // // //               </button>
// // // // // // // //               <button
// // // // // // // //                 onClick={() => setTransformMode('scale')}
// // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`}
// // // // // // // //                 title="Scale (S)"
// // // // // // // //               >
// // // // // // // //                 <Maximize size={14} />
// // // // // // // //               </button>
// // // // // // // //             </div>
            
// // // // // // // //             {/* Space toggle */}
// // // // // // // //             <button
// // // // // // // //               onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')}
// // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // // //               title="Toggle World/Local Space"
// // // // // // // //             >
// // // // // // // //               <Globe size={14} />
// // // // // // // //               <span>{transformSpace === 'world' ? 'World' : 'Local'}</span>
// // // // // // // //             </button>
            
// // // // // // // //             {/* Axis Locking */}
// // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // //               {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (
// // // // // // // //                 <button
// // // // // // // //                   key={lock}
// // // // // // // //                   onClick={() => setAxisLock(lock)}
// // // // // // // //                   className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}
// // // // // // // //                   title={`Lock ${lock.toUpperCase()} axis`}
// // // // // // // //                 >
// // // // // // // //                   {lock === 'none' ? 'All' : lock.toUpperCase()}
// // // // // // // //                 </button>
// // // // // // // //               ))}
// // // // // // // //             </div>
            
// // // // // // // //             {/* Camera Locks - Manual only, not automatic */}
// // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // //               <button
// // // // // // // //                 onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)}
// // // // // // // //                 className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`}
// // // // // // // //                 title="Lock Horizontal Camera Rotation (Left/Right)"
// // // // // // // //               >
// // // // // // // //                 <MoveHorizontal size={12} />
// // // // // // // //                 <LockIcon size={10} />
// // // // // // // //               </button>
// // // // // // // //               <button
// // // // // // // //                 onClick={() => setCameraLockVertical(!cameraLockVertical)}
// // // // // // // //                 className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`}
// // // // // // // //                 title="Lock Vertical Camera Rotation (Up/Down)"
// // // // // // // //               >
// // // // // // // //                 <MoveVertical size={12} />
// // // // // // // //                 <LockIcon size={10} />
// // // // // // // //               </button>
// // // // // // // //             </div>
            
// // // // // // // //             {/* Snapping */}
// // // // // // // //             <button
// // // // // // // //               onClick={() => setSnapEnabled(!snapEnabled)}
// // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // //                 snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'
// // // // // // // //               }`}
// // // // // // // //               title="Toggle Snapping"
// // // // // // // //             >
// // // // // // // //               <Target size={14} />
// // // // // // // //               <span>Snap</span>
// // // // // // // //             </button>
            
// // // // // // // //             {snapEnabled && (
// // // // // // // //               <select
// // // // // // // //                 value={snapValue}
// // // // // // // //                 onChange={(e) => setSnapValue(parseFloat(e.target.value))}
// // // // // // // //                 className="px-1 py-1 bg-gray-700 rounded text-xs"
// // // // // // // //               >
// // // // // // // //                 <option value={0.05}>0.05</option>
// // // // // // // //                 <option value={0.1}>0.1</option>
// // // // // // // //                 <option value={0.25}>0.25</option>
// // // // // // // //                 <option value={0.5}>0.5</option>
// // // // // // // //                 <option value={1}>1</option>
// // // // // // // //               </select>
// // // // // // // //             )}
            
// // // // // // // //             {/* Auto Keyframe */}
// // // // // // // //             <button
// // // // // // // //               onClick={() => setAutoKeyframe(!autoKeyframe)}
// // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // //                 autoKeyframe ? 'bg-green-600' : 'bg-gray-700'
// // // // // // // //               }`}
// // // // // // // //               title="Auto Keyframe"
// // // // // // // //             >
// // // // // // // //               <Camera size={14} />
// // // // // // // //               <span>Auto Key</span>
// // // // // // // //             </button>
            
// // // // // // // //             {/* Onion Skin */}
// // // // // // // //             <button
// // // // // // // //               onClick={() => setShowOnionSkin(!showOnionSkin)}
// // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // //                 showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'
// // // // // // // //               }`}
// // // // // // // //               title="Show Ghost Frames"
// // // // // // // //             >
// // // // // // // //               <Sparkles size={14} />
// // // // // // // //               <span>Ghost</span>
// // // // // // // //             </button>
            
// // // // // // // //             {/* Undo/Redo */}
// // // // // // // //             <button
// // // // // // // //               onClick={handleUndo}
// // // // // // // //               disabled={!commandHistory.current.canUndo()}
// // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // // //               title="Undo (Ctrl+Z)"
// // // // // // // //             >
// // // // // // // //               <Undo size={14} />
// // // // // // // //             </button>
// // // // // // // //             <button
// // // // // // // //               onClick={handleRedo}
// // // // // // // //               disabled={!commandHistory.current.canRedo()}
// // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // // //               title="Redo (Ctrl+Y)"
// // // // // // // //             >
// // // // // // // //               <Redo size={14} />
// // // // // // // //             </button>
            
// // // // // // // //             {/* Capture */}
// // // // // // // //             <button
// // // // // // // //               id="captureBtn"
// // // // // // // //               onClick={captureKeyframe}
// // // // // // // //               className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // // //               title="Add Keyframe (K)"
// // // // // // // //             >
// // // // // // // //               <Bone size={14} />
// // // // // // // //               <span>Add Key</span>
// // // // // // // //             </button>
            
// // // // // // // //             {/* Reset */}
// // // // // // // //             <button
// // // // // // // //               onClick={resetPose}
// // // // // // // //               className="px-2 py-1 bg-purple-600 rounded-lg"
// // // // // // // //               title="Reset to default pose"
// // // // // // // //             >
// // // // // // // //               <RotateCcw size={14} />
// // // // // // // //             </button>
            
// // // // // // // //             {/* Preview */}
// // // // // // // //             <button
// // // // // // // //               onClick={() => setIsPlaying(!isPlaying)}
// // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${
// // // // // // // //                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
// // // // // // // //               }`}
// // // // // // // //               title="Play/Preview (Space)"
// // // // // // // //             >
// // // // // // // //               {isPlaying ? <Square size={14} /> : <Play size={14} />}
// // // // // // // //               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
// // // // // // // //             </button>
            
// // // // // // // //             {/* Save */}
// // // // // // // //             <button
// // // // // // // //               onClick={handleSave}
// // // // // // // //               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"
// // // // // // // //             >
// // // // // // // //               <Save size={14} />
// // // // // // // //               <span>Save</span>
// // // // // // // //             </button>
            
// // // // // // // //             {/* Close */}
// // // // // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">
// // // // // // // //               Close
// // // // // // // //             </button>
// // // // // // // //           </div>
// // // // // // // //         </div>
        
// // // // // // // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // // // //           <span>🦴 Selected: {selectedBone || 'None'}</span>
// // // // // // // //           <span>🔧 Mode: {transformMode}</span>
// // // // // // // //           <span>🔒 Lock: {axisLock.toUpperCase()}</span>
// // // // // // // //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 Camera H-Locked</span>}
// // // // // // // //           {cameraLockVertical && <span className="text-yellow-400">🔒 Camera V-Locked</span>}

// // // // // // // //           {!cameraLockHorizontal && cameraLockVertical && (
// // // // // // // //             <span className="text-yellow-400">🔒 Camera: V-LOCKED (Horizontal only)</span>
// // // // // // // //           )}
// // // // // // // //           {!cameraLockHorizontal && !cameraLockVertical && (
// // // // // // // //             <span className="text-green-400">🔓 Camera: FREE (Full rotation)</span>
// // // // // // // //           )}
// // // // // // // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// // // // // // // //           {snapEnabled && <span className="text-cyan-400">📐 Snap: {snapValue}</span>}
// // // // // // // //           {isTransforming && <span className="text-blue-400">🎮 Transforming...</span>}
// // // // // // // //         </div>
// // // // // // // //       </div>
      
// // // // // // // //       {/* Main content */}
// // // // // // // //       <div className="flex-1 flex min-h-0">
// // // // // // // //         {/* 3D Viewport */}
// // // // // // // //         <div className="flex-1 relative">
// // // // // // // //           <Canvas shadows>
// // // // // // // //             <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// // // // // // // //             <CustomOrbitControls 
// // // // // // // //               mode={transformMode}
// // // // // // // //               cameraLockHorizontal={cameraLockHorizontal}
// // // // // // // //               cameraLockVertical={cameraLockVertical}
// // // // // // // //             />
            
// // // // // // // //             <ambientLight intensity={0.6} />
// // // // // // // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
            
// // // // // // // //             <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
            
// // // // // // // //             {renderBoneLines()}
            
// // // // // // // //             {showOnionSkin && (
// // // // // // // //               <OnionSkin 
// // // // // // // //                 keyframes={keyframes}
// // // // // // // //                 currentTime={currentTime}
// // // // // // // //                 bonesRef={bonesRef}
// // // // // // // //                 boneDefinitions={boneDefinitions}
// // // // // // // //                 isPlaying={isPlaying}
// // // // // // // //                 opacity={onionSkinOpacity}
// // // // // // // //               />
// // // // // // // //             )}
            
// // // // // // // //             {renderBoneHierarchy()}
// // // // // // // //           </Canvas>
          
// // // // // // // //           {/* Instructions */}
// // // // // // // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // // // // // // //             <p className="font-semibold">💡 Controls:</p>
// // // // // // // //             <p>• Click bone → Drag gizmo to move/rotate</p>
// // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">G</kbd> Move | <kbd className="px-1 bg-gray-700 rounded">R</kbd> Rotate | <kbd className="px-1 bg-gray-700 rounded">S</kbd> Scale</p>
// // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// // // // // // // //             <p className="text-yellow-400 mt-1">🔒 Camera locks only when you click the buttons!</p>
// // // // // // // //           </div>
// // // // // // // //         </div>
        
// // // // // // // //         {/* Right Panel */}
// // // // // // // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // // // // // // //           <BonePanel
// // // // // // // //             bones={boneDefinitions}
// // // // // // // //             selectedBone={selectedBone}
// // // // // // // //             onSelectBone={setSelectedBone}
// // // // // // // //             onToggleVisibility={toggleBoneVisibility}
// // // // // // // //             onToggleLock={toggleBoneLock}
// // // // // // // //             boneVisibility={boneVisibility}
// // // // // // // //             boneLock={boneLock}
// // // // // // // //           />
          
// // // // // // // //           {showOnionSkin && (
// // // // // // // //             <div className="mt-4">
// // // // // // // //               <label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label>
// // // // // // // //               <input
// // // // // // // //                 type="range"
// // // // // // // //                 min="0.1"
// // // // // // // //                 max="0.6"
// // // // // // // //                 step="0.05"
// // // // // // // //                 value={onionSkinOpacity}
// // // // // // // //                 onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))}
// // // // // // // //                 className="w-full"
// // // // // // // //               />
// // // // // // // //             </div>
// // // // // // // //           )}
          
// // // // // // // //           <div className="mt-4">
// // // // // // // //             <button
// // // // // // // //               onClick={() => setShowKeyframeList(!showKeyframeList)}
// // // // // // // //               className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"
// // // // // // // //             >
// // // // // // // //               <List size={14} />
// // // // // // // //               <span>Show Keyframes ({keyframes.length})</span>
// // // // // // // //             </button>
// // // // // // // //           </div>
// // // // // // // //         </div>
// // // // // // // //       </div>
      
// // // // // // // //       {/* Keyframe List Panel */}
// // // // // // // //       {showKeyframeList && (
// // // // // // // //         <div className="absolute bottom-24 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // // // // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // // // // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // //             {keyframes.map((kf, idx) => (
// // // // // // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // // // // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // // // // // //                 <button
// // // // // // // //                   onClick={() => {
// // // // // // // //                     setCurrentTime(kf.time);
// // // // // // // //                     applyKeyframePose(kf.time);
// // // // // // // //                   }}
// // // // // // // //                   className="px-2 py-0.5 bg-blue-600 rounded text-xs"
// // // // // // // //                 >
// // // // // // // //                   Go
// // // // // // // //                 </button>
// // // // // // // //                 <button
// // // // // // // //                   onClick={() => deleteKeyframe(kf.time)}
// // // // // // // //                   className="px-2 py-0.5 bg-red-600 rounded text-xs"
// // // // // // // //                 >
// // // // // // // //                   Del
// // // // // // // //                 </button>
// // // // // // // //               </div>
// // // // // // // //             ))}
// // // // // // // //           </div>
// // // // // // // //         </div>
// // // // // // // //       )}
      
// // // // // // // //       {/* Timeline */}
// // // // // // // //       <Timeline
// // // // // // // //         duration={duration}
// // // // // // // //         currentTime={currentTime}
// // // // // // // //         keyframes={keyframes}
// // // // // // // //         onTimeChange={(time) => {
// // // // // // // //           setCurrentTime(time);
// // // // // // // //           if (!isPlaying) applyKeyframePose(time);
// // // // // // // //         }}
// // // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // // //         onDurationChange={setDuration}
// // // // // // // //       />
// // // // // // // //     </div>
// // // // // // // //   );
// // // // // // // // }




// // // // // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // // // // import { Canvas, useThree } from '@react-three/fiber';
// // // // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Line } from '@react-three/drei';
// // // // // // // // // import * as THREE from 'three';
// // // // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // // // import { 
// // // // // // // // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // // // // // // // //   Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
// // // // // // // // //   Grid, Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
// // // // // // // // //   MoveHorizontal, MoveVertical, MousePointer2
// // // // // // // // // } from 'lucide-react';
// // // // // // // // // // Add at the top with imports
// // // // // // // // // import { CHARACTER_TYPES, CHARACTER_DEFINITIONS } from '../../constants/characterTypes';

// // // // // // // // // // ============ COMMAND HISTORY FOR UNDO/REDO ============
// // // // // // // // // class CommandHistory {
// // // // // // // // //   constructor(maxSize = 50) {
// // // // // // // // //     this.undoStack = [];
// // // // // // // // //     this.redoStack = [];
// // // // // // // // //     this.maxSize = maxSize;
// // // // // // // // //   }
  
// // // // // // // // //   execute(command) {
// // // // // // // // //     command.execute();
// // // // // // // // //     this.undoStack.push(command);
// // // // // // // // //     this.redoStack = [];
// // // // // // // // //     if (this.undoStack.length > this.maxSize) {
// // // // // // // // //       this.undoStack.shift();
// // // // // // // // //     }
// // // // // // // // //   }
  
// // // // // // // // //   undo() {
// // // // // // // // //     const command = this.undoStack.pop();
// // // // // // // // //     if (command) {
// // // // // // // // //       command.undo();
// // // // // // // // //       this.redoStack.push(command);
// // // // // // // // //     }
// // // // // // // // //   }
  
// // // // // // // // //   redo() {
// // // // // // // // //     const command = this.redoStack.pop();
// // // // // // // // //     if (command) {
// // // // // // // // //       command.execute();
// // // // // // // // //       this.undoStack.push(command);
// // // // // // // // //     }
// // // // // // // // //   }
  
// // // // // // // // //   canUndo() { return this.undoStack.length > 0; }
// // // // // // // // //   canRedo() { return this.redoStack.length > 0; }
// // // // // // // // // }

// // // // // // // // // class TransformCommand {
// // // // // // // // //   constructor(bone, oldPosition, oldRotation, newPosition, newRotation, onUpdate) {
// // // // // // // // //     this.bone = bone;
// // // // // // // // //     this.oldPosition = oldPosition.clone();
// // // // // // // // //     this.oldRotation = oldRotation.clone();
// // // // // // // // //     this.newPosition = newPosition.clone();
// // // // // // // // //     this.newRotation = newRotation.clone();
// // // // // // // // //     this.onUpdate = onUpdate;
// // // // // // // // //   }
  
// // // // // // // // //   execute() {
// // // // // // // // //     this.bone.position.copy(this.newPosition);
// // // // // // // // //     this.bone.rotation.copy(this.newRotation);
// // // // // // // // //     if (this.onUpdate) this.onUpdate(this.bone.name, this.newPosition, this.newRotation);
// // // // // // // // //   }
  
// // // // // // // // //   undo() {
// // // // // // // // //     this.bone.position.copy(this.oldPosition);
// // // // // // // // //     this.bone.rotation.copy(this.oldRotation);
// // // // // // // // //     if (this.onUpdate) this.onUpdate(this.bone.name, this.oldPosition, this.oldRotation);
// // // // // // // // //   }
// // // // // // // // // }

// // // // // // // // // // ============ CUSTOM ORBIT CONTROLS WITH MODE SYSTEM ============
// // // // // // // // // function CustomOrbitControls1({ mode, cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // // //   const { camera, gl } = useThree();
// // // // // // // // //   const controlsRef = useRef();
  
// // // // // // // // //   // Disable OrbitControls when in transform mode to prevent conflicts
// // // // // // // // //   const isTransformMode = mode === 'translate' || mode === 'rotate' || mode === 'scale';
  
// // // // // // // // //   const handleCameraChange = useCallback(() => {
// // // // // // // // //     if (controlsRef.current) {
// // // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // // //         const currentAzimuth = controls.getAzimuthalAngle();
// // // // // // // // //         controls.minAzimuth = currentAzimuth;
// // // // // // // // //         controls.maxAzimuth = currentAzimuth;
// // // // // // // // //       } else {
// // // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // // //       }
      
// // // // // // // // //       if (cameraLockVertical) {
// // // // // // // // //         const currentPolar = controls.getPolarAngle();
// // // // // // // // //         controls.minPolarAngle = currentPolar;
// // // // // // // // //         controls.maxPolarAngle = currentPolar;
// // // // // // // // //       } else {
// // // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // // //       }
      
// // // // // // // // //       controls.update();
// // // // // // // // //     }
// // // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // // //   useEffect(() => {
// // // // // // // // //     handleCameraChange();
// // // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical, handleCameraChange]);
  
// // // // // // // // //   return (
// // // // // // // // //     <OrbitControls
// // // // // // // // //       ref={controlsRef}
// // // // // // // // //       enabled={!isTransformMode} // DISABLE OrbitControls when transforming!
// // // // // // // // //       enablePan={true}
// // // // // // // // //       enableZoom={true}
// // // // // // // // //       enableRotate={!isTransformMode}
// // // // // // // // //       zoomSpeed={1.2}
// // // // // // // // //       panSpeed={0.8}
// // // // // // // // //       rotateSpeed={1.0}
// // // // // // // // //       onChange={handleCameraChange}
// // // // // // // // //     />
// // // // // // // // //   );
// // // // // // // // // }
// // // // // // // // // // Custom Orbit Controls with proper camera lock logic
// // // // // // // // // function CustomOrbitControls({ mode, cameraLockHorizontal, cameraLockVertical }) {
// // // // // // // // //   const { camera, gl } = useThree();
// // // // // // // // //   const controlsRef = useRef();
  
// // // // // // // // //   const isTransformMode = mode === 'translate' || mode === 'rotate' || mode === 'scale';
  
// // // // // // // // //   const handleCameraChange = useCallback(() => {
// // // // // // // // //     if (controlsRef.current) {
// // // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // // //       // IMPORTANT: Camera lock logic - independent locks
// // // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // // //         // Lock horizontal - preserve current azimuth
// // // // // // // // //         const currentAzimuth = controls.getAzimuthalAngle();
// // // // // // // // //         controls.minAzimuth = currentAzimuth;
// // // // // // // // //         controls.maxAzimuth = currentAzimuth;
// // // // // // // // //       } else {
// // // // // // // // //         // Free horizontal movement
// // // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // // //       }
      
// // // // // // // // //       if (cameraLockVertical) {
// // // // // // // // //         // Lock vertical - preserve current polar angle
// // // // // // // // //         const currentPolar = controls.getPolarAngle();
// // // // // // // // //         controls.minPolarAngle = currentPolar;
// // // // // // // // //         controls.maxPolarAngle = currentPolar;
// // // // // // // // //       } else {
// // // // // // // // //         // Free vertical movement (limited to avoid flipping)
// // // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // // //       }
      
// // // // // // // // //       controls.update();
// // // // // // // // //     }
// // // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical]);
  
// // // // // // // // //   useEffect(() => {
// // // // // // // // //     handleCameraChange();
// // // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical, handleCameraChange]);
  
// // // // // // // // //   return (
// // // // // // // // //     <OrbitControls
// // // // // // // // //       ref={controlsRef}
// // // // // // // // //       enabled={!isTransformMode}
// // // // // // // // //       enablePan={true}
// // // // // // // // //       enableZoom={true}
// // // // // // // // //       enableRotate={!isTransformMode}
// // // // // // // // //       zoomSpeed={1.2}
// // // // // // // // //       panSpeed={0.8}
// // // // // // // // //       rotateSpeed={1.0}
// // // // // // // // //       onChange={handleCameraChange}
// // // // // // // // //     />
// // // // // // // // //   );
// // // // // // // // // }

// // // // // // // // // // ============ TRANSFORMABLE BONE ============
// // // // // // // // // function TransformableBone({ 
// // // // // // // // //   boneName, initialPosition, initialRotation, onUpdate, selected, onSelect, 
// // // // // // // // //   color, boneRef, transformMode, space, axisLock, visible, locked,
// // // // // // // // //   onTransformStart, onTransformEnd, snapEnabled, snapValue,
// // // // // // // // //   isTransforming, setIsTransforming
// // // // // // // // // }) {
// // // // // // // // //   const groupRef = useRef(null);
// // // // // // // // //   const [transformControl, setTransformControl] = useState(null);
// // // // // // // // //   const startPositionRef = useRef(null);
// // // // // // // // //   const startRotationRef = useRef(null);
  
// // // // // // // // //   useEffect(() => {
// // // // // // // // //     if (groupRef.current && boneRef) {
// // // // // // // // //       boneRef(groupRef.current);
// // // // // // // // //     }
// // // // // // // // //   }, [boneRef]);
  
// // // // // // // // //   useEffect(() => {
// // // // // // // // //     if (groupRef.current) {
// // // // // // // // //       groupRef.current.position.set(initialPosition[0], initialPosition[1], initialPosition[2]);
// // // // // // // // //       groupRef.current.rotation.set(initialRotation[0], initialRotation[1], initialRotation[2]);
// // // // // // // // //     }
// // // // // // // // //   }, []);
  
// // // // // // // // //   const applySnapping = useCallback((position) => {
// // // // // // // // //     if (!snapEnabled) return position;
// // // // // // // // //     return {
// // // // // // // // //       x: Math.round(position.x / snapValue) * snapValue,
// // // // // // // // //       y: Math.round(position.y / snapValue) * snapValue,
// // // // // // // // //       z: Math.round(position.z / snapValue) * snapValue
// // // // // // // // //     };
// // // // // // // // //   }, [snapEnabled, snapValue]);
  
// // // // // // // // //   const handleTransformStart = useCallback(() => {
// // // // // // // // //     if (groupRef.current) {
// // // // // // // // //       startPositionRef.current = groupRef.current.position.clone();
// // // // // // // // //       startRotationRef.current = groupRef.current.rotation.clone();
// // // // // // // // //       setIsTransforming(true);
// // // // // // // // //       if (onTransformStart) onTransformStart(boneName);
// // // // // // // // //     }
// // // // // // // // //   }, [boneName, onTransformStart, setIsTransforming]);
  
// // // // // // // // //   const handleTransformChange = useCallback(() => {
// // // // // // // // //     if (groupRef.current && onUpdate && isTransforming) {
// // // // // // // // //       let position = groupRef.current.position.clone();
// // // // // // // // //       const rotation = groupRef.current.rotation.clone();
      
// // // // // // // // //       if (snapEnabled && transformMode === 'translate') {
// // // // // // // // //         const snapped = applySnapping(position);
// // // // // // // // //         position.set(snapped.x, snapped.y, snapped.z);
// // // // // // // // //         groupRef.current.position.copy(position);
// // // // // // // // //       }
      
// // // // // // // // //       onUpdate(position, rotation);
// // // // // // // // //     }
// // // // // // // // //   }, [onUpdate, isTransforming, snapEnabled, transformMode, applySnapping]);
  
// // // // // // // // //   const handleTransformEnd = useCallback(() => {
// // // // // // // // //     if (groupRef.current && startPositionRef.current && onTransformEnd) {
// // // // // // // // //       onTransformEnd(boneName, startPositionRef.current, startRotationRef.current, 
// // // // // // // // //         groupRef.current.position.clone(), groupRef.current.rotation.clone());
// // // // // // // // //     }
// // // // // // // // //     setIsTransforming(false);
// // // // // // // // //   }, [boneName, onTransformEnd, setIsTransforming]);
  
// // // // // // // // //   const getAxisVisibility = () => {
// // // // // // // // //     switch(axisLock) {
// // // // // // // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // // // // // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // // // // // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // // // // // // //       case 'xy': return { showX: true, showY: true, showZ: false };
// // // // // // // // //       case 'xz': return { showX: true, showY: false, showZ: true };
// // // // // // // // //       case 'yz': return { showX: false, showY: true, showZ: true };
// // // // // // // // //       default: return { showX: true, showY: true, showZ: true };
// // // // // // // // //     }
// // // // // // // // //   };
  
// // // // // // // // //   if (!visible) return null;
  
// // // // // // // // //   return (
// // // // // // // // //     <>
// // // // // // // // //       <group ref={groupRef}>
// // // // // // // // //         <mesh 
// // // // // // // // //           onClick={(e) => { e.stopPropagation(); if (!locked) onSelect(boneName); }}
// // // // // // // // //           onPointerOver={(e) => { if (!selected) document.body.style.cursor = 'pointer'; }}
// // // // // // // // //           onPointerOut={() => { document.body.style.cursor = 'default'; }}
// // // // // // // // //         >
// // // // // // // // //           <sphereGeometry args={[0.15, 32, 32]} />
// // // // // // // // //           <meshStandardMaterial 
// // // // // // // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // // // // // // //             emissive={selected ? '#ff0000' : '#000000'}
// // // // // // // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // // // // // // //             roughness={0.3}
// // // // // // // // //             metalness={0.1}
// // // // // // // // //             transparent={locked}
// // // // // // // // //             opacity={locked ? 0.5 : 1}
// // // // // // // // //           />
// // // // // // // // //         </mesh>
        
// // // // // // // // //         {selected && !locked && (
// // // // // // // // //           <mesh>
// // // // // // // // //             <ringGeometry args={[0.18, 0.22, 32]} />
// // // // // // // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // // // // // // //           </mesh>
// // // // // // // // //         )}
// // // // // // // // //       </group>
      
// // // // // // // // //       {selected && !locked && groupRef.current && (
// // // // // // // // //         <TransformControls
// // // // // // // // //           ref={setTransformControl}
// // // // // // // // //           object={groupRef.current}
// // // // // // // // //           mode={transformMode}
// // // // // // // // //           space={space === 'world' ? 'world' : 'local'}
// // // // // // // // //           size={0.8}
// // // // // // // // //           {...getAxisVisibility()}
// // // // // // // // //           onMouseDown={handleTransformStart}
// // // // // // // // //           onObjectChange={handleTransformChange}
// // // // // // // // //           onMouseUp={handleTransformEnd}
// // // // // // // // //         />
// // // // // // // // //       )}
// // // // // // // // //     </>
// // // // // // // // //   );
// // // // // // // // // }

// // // // // // // // // // ============ BONE HIERARCHY PANEL ============
// // // // // // // // // function BonePanel({ bones, selectedBone, onSelectBone, onToggleVisibility, onToggleLock, boneVisibility, boneLock }) {
// // // // // // // // //   return (
// // // // // // // // //     <div className="bg-gray-800 rounded-lg p-3">
// // // // // // // // //       <h3 className="text-sm font-semibold mb-2 flex items-center">
// // // // // // // // //         <Bone size={14} className="mr-2" />
// // // // // // // // //         Bone Hierarchy
// // // // // // // // //       </h3>
// // // // // // // // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // // //         {Object.keys(bones).map(boneName => {
// // // // // // // // //           const def = bones[boneName];
// // // // // // // // //           const isVisible = boneVisibility[boneName] !== false;
// // // // // // // // //           const isLocked = boneLock[boneName] === true;
          
// // // // // // // // //           return (
// // // // // // // // //             <div 
// // // // // // // // //               key={boneName}
// // // // // // // // //               className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${
// // // // // // // // //                 selectedBone === boneName ? 'bg-blue-600' : ''
// // // // // // // // //               }`}
// // // // // // // // //               onClick={() => onSelectBone(boneName)}
// // // // // // // // //               style={{ marginLeft: def.parent ? '20px' : '0px' }}
// // // // // // // // //             >
// // // // // // // // //               <div className="flex items-center space-x-2">
// // // // // // // // //                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: def.color }} />
// // // // // // // // //                 <span className="text-xs">{boneName}</span>
// // // // // // // // //               </div>
// // // // // // // // //               <div className="flex space-x-1">
// // // // // // // // //                 <button
// // // // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleVisibility(boneName); }}
// // // // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // // // //                   title={isVisible ? 'Hide' : 'Show'}
// // // // // // // // //                 >
// // // // // // // // //                   {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
// // // // // // // // //                 </button>
// // // // // // // // //                 <button
// // // // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleLock(boneName); }}
// // // // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // // // //                   title={isLocked ? 'Unlock' : 'Lock'}
// // // // // // // // //                 >
// // // // // // // // //                   {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
// // // // // // // // //                 </button>
// // // // // // // // //               </div>
// // // // // // // // //             </div>
// // // // // // // // //           );
// // // // // // // // //         })}
// // // // // // // // //       </div>
// // // // // // // // //     </div>
// // // // // // // // //   );
// // // // // // // // // }

// // // // // // // // // // ============ ONION SKIN ============
// // // // // // // // // function OnionSkin({ keyframes, currentTime, bonesRef, boneDefinitions, isPlaying, opacity = 0.3 }) {
// // // // // // // // //   const [ghostFrames, setGhostFrames] = useState([]);
  
// // // // // // // // //   useEffect(() => {
// // // // // // // // //     if (!isPlaying && keyframes.length > 0) {
// // // // // // // // //       let prevKf = null;
// // // // // // // // //       let nextKf = null;
      
// // // // // // // // //       for (let i = 0; i < keyframes.length; i++) {
// // // // // // // // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // // // // // // // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // // // // // // // //       }
      
// // // // // // // // //       const ghosts = [];
// // // // // // // // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, label: 'Previous', color: '#44ff44' });
// // // // // // // // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, label: 'Next', color: '#ffaa44' });
      
// // // // // // // // //       setGhostFrames(ghosts);
// // // // // // // // //     } else {
// // // // // // // // //       setGhostFrames([]);
// // // // // // // // //     }
// // // // // // // // //   }, [currentTime, keyframes, isPlaying, opacity]);
  
// // // // // // // // //   if (ghostFrames.length === 0) return null;
  
// // // // // // // // //   return (
// // // // // // // // //     <>
// // // // // // // // //       {ghostFrames.map((ghost, idx) => (
// // // // // // // // //         <group key={idx}>
// // // // // // // // //           {Object.keys(boneDefinitions).map(boneName => {
// // // // // // // // //             const ghostBone = ghost.keyframe.bones[boneName];
// // // // // // // // //             if (!ghostBone) return null;
            
// // // // // // // // //             return (
// // // // // // // // //               <mesh
// // // // // // // // //                 key={`ghost-${idx}-${boneName}`}
// // // // // // // // //                 position={[ghostBone.position.x, ghostBone.position.y, ghostBone.position.z]}
// // // // // // // // //                 rotation={[ghostBone.rotation.x, ghostBone.rotation.y, ghostBone.rotation.z]}
// // // // // // // // //               >
// // // // // // // // //                 <sphereGeometry args={[0.1, 16, 16]} />
// // // // // // // // //                 <meshStandardMaterial 
// // // // // // // // //                   color={ghost.color || '#888888'} 
// // // // // // // // //                   transparent 
// // // // // // // // //                   opacity={ghost.opacity}
// // // // // // // // //                   emissive={ghost.color || '#444444'}
// // // // // // // // //                   emissiveIntensity={0.2}
// // // // // // // // //                 />
// // // // // // // // //               </mesh>
// // // // // // // // //             );
// // // // // // // // //           })}
// // // // // // // // //         </group>
// // // // // // // // //       ))}
// // // // // // // // //     </>
// // // // // // // // //   );
// // // // // // // // // }

// // // // // // // // // // ============ MAIN MOTION EDITOR COMPONENT ============
// // // // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // // // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // // // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // // // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // // // // // // //   const [transformMode, setTransformMode] = useState('translate');
// // // // // // // // //   const [transformSpace, setTransformSpace] = useState('world');
// // // // // // // // //   const [axisLock, setAxisLock] = useState('none');
// // // // // // // // //   const [boneVisibility, setBoneVisibility] = useState({});
// // // // // // // // //   const [boneLock, setBoneLock] = useState({});
// // // // // // // // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// // // // // // // // //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// // // // // // // // //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// // // // // // // // //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// // // // // // // // //   const [snapEnabled, setSnapEnabled] = useState(false);
// // // // // // // // //   const [snapValue, setSnapValue] = useState(0.1);
// // // // // // // // //   const [isTransforming, setIsTransforming] = useState(false);
  
// // // // // // // // //   // In the MotionEditor component, add state for character type
// // // // // // // // //   const [characterType, setCharacterType] = useState(() => {
// // // // // // // // //     const saved = localStorage.getItem('preferredCharacterType');
// // // // // // // // //     return saved || CHARACTER_TYPES.ADVANCED;
// // // // // // // // //   });

// // // // // // // // //   const animationRef = useRef();
// // // // // // // // //   const bonesRef = useRef({});
// // // // // // // // //   const lastKeyframeTimeRef = useRef(0);
// // // // // // // // //   const initialPoseRef = useRef(null);
// // // // // // // // //   const commandHistory = useRef(new CommandHistory());
  


// // // // // // // // //   // Bone definitions
// // // // // // // // //   const boneDefinitions1 = {
// // // // // // // // //     torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: null, color: '#ffaa44' },
// // // // // // // // //     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
// // // // // // // // //     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // //     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // //     leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // //     rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
// // // // // // // // //   };
  
// // // // // // // // //   // Replace the boneDefinitions with dynamic loading
// // // // // // // // //   const boneDefinitions = CHARACTER_DEFINITIONS[characterType].bones;

// // // // // // // // //   // Handle transform update
// // // // // // // // //   const handleTransformUpdate = useCallback((boneName, position, rotation) => {
// // // // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // // // //     const bone = bonesRef.current[boneName];
// // // // // // // // //     bone.position.copy(position);
// // // // // // // // //     bone.rotation.copy(rotation);
    
// // // // // // // // //     if (autoKeyframe && !isPlaying) {
// // // // // // // // //       const now = Date.now();
// // // // // // // // //       if (now - lastKeyframeTimeRef.current > 100) {
// // // // // // // // //         lastKeyframeTimeRef.current = now;
// // // // // // // // //         captureKeyframe();
// // // // // // // // //       }
// // // // // // // // //     }
// // // // // // // // //   }, [autoKeyframe, isPlaying]);
  
// // // // // // // // //   // Capture keyframe
// // // // // // // // //   const captureKeyframe = useCallback(() => {
// // // // // // // // //     if (!bonesRef.current) return;
    
// // // // // // // // //     const newKeyframe = {
// // // // // // // // //       time: currentTime,
// // // // // // // // //       bones: {}
// // // // // // // // //     };
    
// // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // //       if (boneVisibility[boneName] !== false) {
// // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // //         if (bone) {
// // // // // // // // //           newKeyframe.bones[boneName] = {
// // // // // // // // //             position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
// // // // // // // // //             rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z }
// // // // // // // // //           };
// // // // // // // // //         }
// // // // // // // // //       }
// // // // // // // // //     });
    
// // // // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // //     let newKeyframes;
// // // // // // // // //     if (existingIndex !== -1) {
// // // // // // // // //       newKeyframes = [...keyframes];
// // // // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // // // //     } else {
// // // // // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // // // // //     }
    
// // // // // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // // // // //     setKeyframes(newKeyframes);
    
// // // // // // // // //     const btn = document.getElementById('captureBtn');
// // // // // // // // //     if (btn) {
// // // // // // // // //       btn.classList.add('bg-green-600');
// // // // // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // // // // //     }
// // // // // // // // //   }, [currentTime, keyframes, boneVisibility]);
  
// // // // // // // // //   // Handle transform end for undo
// // // // // // // // //   const handleTransformEnd = useCallback((boneName, oldPos, oldRot, newPos, newRot) => {
// // // // // // // // //     const command = new TransformCommand(
// // // // // // // // //       bonesRef.current[boneName],
// // // // // // // // //       oldPos, oldRot, newPos, newRot,
// // // // // // // // //       handleTransformUpdate
// // // // // // // // //     );
// // // // // // // // //     commandHistory.current.execute(command);
// // // // // // // // //   }, [handleTransformUpdate]);
  
// // // // // // // // //   // Undo/Redo
// // // // // // // // //   const handleUndo = () => {
// // // // // // // // //     commandHistory.current.undo();
// // // // // // // // //   };
  
// // // // // // // // //   const handleRedo = () => {
// // // // // // // // //     commandHistory.current.redo();
// // // // // // // // //   };
  
// // // // // // // // //   // Apply keyframe pose
// // // // // // // // //   const applyKeyframePose = useCallback((time) => {
// // // // // // // // //     if (keyframes.length === 0 || !bonesRef.current) return;
    
// // // // // // // // //     let prevKf = null;
// // // // // // // // //     let nextKf = null;
    
// // // // // // // // //     for (let i = 0; i < keyframes.length; i++) {
// // // // // // // // //       if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // // // // // // //       if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // // // // // // //     }
    
// // // // // // // // //     if (!prevKf) prevKf = keyframes[0];
// // // // // // // // //     if (!nextKf) nextKf = keyframes[keyframes.length - 1];
    
// // // // // // // // //     let t = 0;
// // // // // // // // //     if (prevKf.time !== nextKf.time) {
// // // // // // // // //       t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// // // // // // // // //     }
    
// // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // //       if (boneLock[boneName]) return;
      
// // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // //       const prevBone = prevKf.bones[boneName];
// // // // // // // // //       const nextBone = nextKf.bones[boneName];
      
// // // // // // // // //       if (prevBone && nextBone && bone && boneVisibility[boneName] !== false) {
// // // // // // // // //         bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
// // // // // // // // //         bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
// // // // // // // // //         bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
        
// // // // // // // // //         bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
// // // // // // // // //         bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
// // // // // // // // //         bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
// // // // // // // // //       }
// // // // // // // // //     });
// // // // // // // // //   }, [keyframes, boneLock, boneVisibility]);
  
// // // // // // // // //   // Preview animation
// // // // // // // // //   useEffect(() => {
// // // // // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // // // // //       const startTime = performance.now() / 1000;
      
// // // // // // // // //       const animate = () => {
// // // // // // // // //         const now = performance.now() / 1000;
// // // // // // // // //         const elapsed = now - startTime;
// // // // // // // // //         let animTime = elapsed % duration;
// // // // // // // // //         setCurrentTime(animTime);
// // // // // // // // //         applyKeyframePose(animTime);
        
// // // // // // // // //         if (isPlaying) {
// // // // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // // // //         }
// // // // // // // // //       };
      
// // // // // // // // //       animate();
// // // // // // // // //       return () => {
// // // // // // // // //         if (animationRef.current) cancelAnimationFrame(animationRef.current);
// // // // // // // // //       };
// // // // // // // // //     }
// // // // // // // // //   }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
// // // // // // // // //   // Save initial pose
// // // // // // // // //   useEffect(() => {
// // // // // // // // //     if (initialPoseRef.current === null && Object.keys(bonesRef.current).length === Object.keys(boneDefinitions).length) {
// // // // // // // // //       const pose = {};
// // // // // // // // //       Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // //         if (bone) {
// // // // // // // // //           pose[boneName] = {
// // // // // // // // //             position: bone.position.clone(),
// // // // // // // // //             rotation: bone.rotation.clone()
// // // // // // // // //           };
// // // // // // // // //         }
// // // // // // // // //       });
// // // // // // // // //       initialPoseRef.current = pose;
// // // // // // // // //     }
// // // // // // // // //   }, [bonesRef.current]);
  
// // // // // // // // //   // Reset pose
// // // // // // // // //   const resetPose = () => {
// // // // // // // // //     if (initialPoseRef.current) {
// // // // // // // // //       Object.keys(initialPoseRef.current).forEach(boneName => {
// // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // //         const pose = initialPoseRef.current[boneName];
// // // // // // // // //         if (bone && pose) {
// // // // // // // // //           bone.position.copy(pose.position);
// // // // // // // // //           bone.rotation.copy(pose.rotation);
// // // // // // // // //         }
// // // // // // // // //       });
// // // // // // // // //     }
// // // // // // // // //   };
  
// // // // // // // // //   // Convert to animation data
// // // // // // // // //   const convertToAnimationData = () => {
// // // // // // // // //     const animationData = {
// // // // // // // // //       name: motionName,
// // // // // // // // //       duration: duration,
// // // // // // // // //       loop: false,
// // // // // // // // //       bones: {}
// // // // // // // // //     };
    
// // // // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // // // //       animationData.bones[boneName] = {
// // // // // // // // //         rotation_z: [], rotation_x: [], rotation_y: [],
// // // // // // // // //         position_x: [], position_y: [], position_z: []
// // // // // // // // //       };
      
// // // // // // // // //       keyframes.forEach(kf => {
// // // // // // // // //         const boneData = kf.bones[boneName];
// // // // // // // // //         if (boneData) {
// // // // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // // //         }
// // // // // // // // //       });
// // // // // // // // //     });
    
// // // // // // // // //     return animationData;
// // // // // // // // //   };
  
// // // // // // // // //   // Save motion
// // // // // // // // //   const handleSave = () => {
// // // // // // // // //     if (keyframes.length === 0) {
// // // // // // // // //       alert('Please add at least one keyframe before saving');
// // // // // // // // //       return;
// // // // // // // // //     }
    
// // // // // // // // //     const animationData = convertToAnimationData();
// // // // // // // // //     onSave({
// // // // // // // // //       name: motionName,
// // // // // // // // //       duration: duration,
// // // // // // // // //       loop: false,
// // // // // // // // //       animation_data: animationData
// // // // // // // // //     });
// // // // // // // // //   };
  
// // // // // // // // //   // Delete keyframe
// // // // // // // // //   const deleteKeyframe = (time) => {
// // // // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // // // //   };
  
// // // // // // // // //   // Toggle bone functions
// // // // // // // // //   const toggleBoneVisibility = (boneName) => {
// // // // // // // // //     setBoneVisibility(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // // // //   };
  
// // // // // // // // //   const toggleBoneLock = (boneName) => {
// // // // // // // // //     setBoneLock(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // // // //   };
  
// // // // // // // // //   // Keyboard shortcuts
// // // // // // // // //   useEffect(() => {
// // // // // // // // //     const handleKeyDown = (e) => {
// // // // // // // // //       if (isTransforming) return; // Don't process shortcuts while transforming
      
// // // // // // // // //       if (e.ctrlKey && e.key === 'z') {
// // // // // // // // //         e.preventDefault();
// // // // // // // // //         handleUndo();
// // // // // // // // //       }
// // // // // // // // //       if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'Z')) {
// // // // // // // // //         e.preventDefault();
// // // // // // // // //         handleRedo();
// // // // // // // // //       }
// // // // // // // // //       if (e.key === 'g' && !e.ctrlKey) {
// // // // // // // // //         e.preventDefault();
// // // // // // // // //         setTransformMode('translate');
// // // // // // // // //       }
// // // // // // // // //       if (e.key === 'r' && !e.ctrlKey) {
// // // // // // // // //         e.preventDefault();
// // // // // // // // //         setTransformMode('rotate');
// // // // // // // // //       }
// // // // // // // // //       if (e.key === 's' && !e.ctrlKey && !e.shiftKey) {
// // // // // // // // //         e.preventDefault();
// // // // // // // // //         setTransformMode('scale');
// // // // // // // // //       }
// // // // // // // // //       if (e.key === 'k' && !e.ctrlKey) {
// // // // // // // // //         e.preventDefault();
// // // // // // // // //         captureKeyframe();
// // // // // // // // //       }
// // // // // // // // //       if (e.key === ' ' && !e.ctrlKey) {
// // // // // // // // //         e.preventDefault();
// // // // // // // // //         setIsPlaying(!isPlaying);
// // // // // // // // //       }
// // // // // // // // //       if (e.key === 'Delete' && selectedBone) {
// // // // // // // // //         const kfToDelete = keyframes.find(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // //         if (kfToDelete) {
// // // // // // // // //           deleteKeyframe(currentTime);
// // // // // // // // //         }
// // // // // // // // //       }
// // // // // // // // //     };
    
// // // // // // // // //     window.addEventListener('keydown', handleKeyDown);
// // // // // // // // //     return () => window.removeEventListener('keydown', handleKeyDown);
// // // // // // // // //   }, [handleUndo, handleRedo, captureKeyframe, isPlaying, selectedBone, currentTime, keyframes, isTransforming]);
  
// // // // // // // // //   // Render bone hierarchy
// // // // // // // // //   const renderBoneHierarchy1 = (parentName = null) => {
// // // // // // // // //     const bones = Object.keys(boneDefinitions).filter(boneName => 
// // // // // // // // //       boneDefinitions[boneName].parent === parentName
// // // // // // // // //     );
    
// // // // // // // // //     return bones.map(boneName => {
// // // // // // // // //       const def = boneDefinitions[boneName];
      
// // // // // // // // //       return (
// // // // // // // // //         <group key={boneName}>
// // // // // // // // //           <TransformableBone
// // // // // // // // //             boneName={boneName}
// // // // // // // // //             initialPosition={def.position}
// // // // // // // // //             initialRotation={def.rotation}
// // // // // // // // //             onUpdate={(pos, rot) => handleTransformUpdate(boneName, pos, rot)}
// // // // // // // // //             onTransformStart={() => {}}
// // // // // // // // //             onTransformEnd={handleTransformEnd}
// // // // // // // // //             selected={selectedBone === boneName}
// // // // // // // // //             onSelect={setSelectedBone}
// // // // // // // // //             color={def.color}
// // // // // // // // //             boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // // // //             transformMode={transformMode}
// // // // // // // // //             space={transformSpace}
// // // // // // // // //             axisLock={axisLock}
// // // // // // // // //             visible={boneVisibility[boneName] !== false}
// // // // // // // // //             locked={boneLock[boneName] === true}
// // // // // // // // //             snapEnabled={snapEnabled}
// // // // // // // // //             snapValue={snapValue}
// // // // // // // // //             isTransforming={isTransforming}
// // // // // // // // //             setIsTransforming={setIsTransforming}
// // // // // // // // //           />
// // // // // // // // //           {renderBoneHierarchy(boneName)}
// // // // // // // // //         </group>
// // // // // // // // //       );
// // // // // // // // //     });
// // // // // // // // //   };
// // // // // // // // //   // Update the TransformableBone component to use dynamic bone definitions
// // // // // // // // // const renderBoneHierarchy = (parentName = null) => {
// // // // // // // // //   const bones = Object.keys(boneDefinitions).filter(boneName => 
// // // // // // // // //     boneDefinitions[boneName].parent === parentName
// // // // // // // // //   );
  
// // // // // // // // //   return bones.map(boneName => {
// // // // // // // // //     const def = boneDefinitions[boneName];
    
// // // // // // // // //     return (
// // // // // // // // //       <group key={boneName}>
// // // // // // // // //         <TransformableBone
// // // // // // // // //           boneName={boneName}
// // // // // // // // //           initialPosition={def.position}
// // // // // // // // //           initialRotation={def.rotation}
// // // // // // // // //           onUpdate={(pos, rot) => updateBoneTransform(boneName, pos, rot)}
// // // // // // // // //           onTransformStart={() => {}}
// // // // // // // // //           onTransformEnd={handleTransformEnd}
// // // // // // // // //           selected={selectedBone === boneName}
// // // // // // // // //           onSelect={setSelectedBone}
// // // // // // // // //           color={def.color}
// // // // // // // // //           boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // // // //           transformMode={transformMode}
// // // // // // // // //           space={transformSpace}
// // // // // // // // //           axisLock={axisLock}
// // // // // // // // //           visible={boneVisibility[boneName] !== false}
// // // // // // // // //           locked={boneLock[boneName] === true}
// // // // // // // // //           snapEnabled={snapEnabled}
// // // // // // // // //           snapValue={snapValue}
// // // // // // // // //           isTransforming={isTransforming}
// // // // // // // // //           setIsTransforming={setIsTransforming}
// // // // // // // // //         />
// // // // // // // // //         {renderBoneHierarchy(boneName)}
// // // // // // // // //       </group>
// // // // // // // // //     );
// // // // // // // // //   });
// // // // // // // // // };
  
// // // // // // // // //   // Render bone lines
// // // // // // // // //   const renderBoneLines = () => {
// // // // // // // // //     const lines = [];
    
// // // // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // // // //       const def = boneDefinitions[boneName];
// // // // // // // // //       if (def.parent && bonesRef.current[boneName] && bonesRef.current[def.parent]) {
// // // // // // // // //         lines.push(
// // // // // // // // //           <Line
// // // // // // // // //             key={`line-${boneName}`}
// // // // // // // // //             points={[bonesRef.current[def.parent].position, bonesRef.current[boneName].position]}
// // // // // // // // //             color="#888888"
// // // // // // // // //             lineWidth={2}
// // // // // // // // //           />
// // // // // // // // //         );
// // // // // // // // //       }
// // // // // // // // //     });
    
// // // // // // // // //     return lines;
// // // // // // // // //   };
  
// // // // // // // // //   // Determine current interaction mode display
// // // // // // // // //   const getModeDisplay = () => {
// // // // // // // // //     if (isTransforming) return `🟢 Transforming ${selectedBone || ''}`;
// // // // // // // // //     if (isPlaying) return '▶️ Playing';
// // // // // // // // //     return '⚡ Ready';
// // // // // // // // //   };
  
// // // // // // // // //   return (
// // // // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // // // //       {/* Header */}
// // // // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // // // // // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // // // // // //           <div className="flex items-center space-x-4">
// // // // // // // // //             <h2 className="text-xl font-bold">Motion Editor</h2>
// // // // // // // // //             <input
// // // // // // // // //               type="text"
// // // // // // // // //               value={motionName}
// // // // // // // // //               onChange={(e) => setMotionName(e.target.value)}
// // // // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
// // // // // // // // //               placeholder="Motion name"
// // // // // // // // //             />
// // // // // // // // //           </div>
          
// // // // // // // // //           <div className="flex space-x-2 flex-wrap gap-1">
// // // // // // // // //             {/* Mode indicator */}
// // // // // // // // //             <div className="px-2 py-1 bg-gray-700 rounded-lg text-xs flex items-center">
// // // // // // // // //               <MousePointer2 size={12} className="mr-1" />
// // // // // // // // //               {getModeDisplay()}
// // // // // // // // //             </div>
// // // // // // // // //             {/* Add character type switcher in the header toolbar */}
// // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // //               <button
// // // // // // // // //                 onClick={() => {
// // // // // // // // //                   setCharacterType(CHARACTER_TYPES.CLASSIC);
// // // // // // // // //                   localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC);
// // // // // // // // //                 }}
// // // // // // // // //                 className={`px-3 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-600' : ''}`}
// // // // // // // // //                 title="Classic 6-Bone Figure"
// // // // // // // // //               >
// // // // // // // // //                 🟢 Classic
// // // // // // // // //               </button>
// // // // // // // // //               <button
// // // // // // // // //                 onClick={() => {
// // // // // // // // //                   setCharacterType(CHARACTER_TYPES.ADVANCED);
// // // // // // // // //                   localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED);
// // // // // // // // //                 }}
// // // // // // // // //                 className={`px-3 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-600' : ''}`}
// // // // // // // // //                 title="Advanced 11-Bone Figure"
// // // // // // // // //               >
// // // // // // // // //                 🔥 Advanced
// // // // // // // // //               </button>
// // // // // // // // //             </div>

// // // // // // // // //             {/* Transform Mode */}
// // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // //               <button
// // // // // // // // //                 onClick={() => setTransformMode('translate')}
// // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`}
// // // // // // // // //                 title="Move (G)"
// // // // // // // // //               >
// // // // // // // // //                 <Move size={14} />
// // // // // // // // //               </button>
// // // // // // // // //               <button
// // // // // // // // //                 onClick={() => setTransformMode('rotate')}
// // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`}
// // // // // // // // //                 title="Rotate (R)"
// // // // // // // // //               >
// // // // // // // // //                 <RotateCw size={14} />
// // // // // // // // //               </button>
// // // // // // // // //               <button
// // // // // // // // //                 onClick={() => setTransformMode('scale')}
// // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`}
// // // // // // // // //                 title="Scale (S)"
// // // // // // // // //               >
// // // // // // // // //                 <Maximize size={14} />
// // // // // // // // //               </button>
// // // // // // // // //             </div>
            
// // // // // // // // //             {/* Space toggle */}
// // // // // // // // //             <button
// // // // // // // // //               onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')}
// // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // // // //               title="Toggle World/Local Space"
// // // // // // // // //             >
// // // // // // // // //               <Globe size={14} />
// // // // // // // // //               <span>{transformSpace === 'world' ? 'World' : 'Local'}</span>
// // // // // // // // //             </button>
            
// // // // // // // // //             {/* Axis Locking */}
// // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // //               {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (
// // // // // // // // //                 <button
// // // // // // // // //                   key={lock}
// // // // // // // // //                   onClick={() => setAxisLock(lock)}
// // // // // // // // //                   className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}
// // // // // // // // //                   title={`Lock ${lock.toUpperCase()} axis`}
// // // // // // // // //                 >
// // // // // // // // //                   {lock === 'none' ? 'All' : lock.toUpperCase()}
// // // // // // // // //                 </button>
// // // // // // // // //               ))}
// // // // // // // // //             </div>
            
// // // // // // // // //             {/* Camera Lock */}
// // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // //               <button
// // // // // // // // //                 onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)}
// // // // // // // // //                 className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`}
// // // // // // // // //                 title="Lock Horizontal Camera Rotation"
// // // // // // // // //               >
// // // // // // // // //                 <MoveHorizontal size={12} />
// // // // // // // // //                 <LockIcon size={10} />
// // // // // // // // //               </button>
// // // // // // // // //               <button
// // // // // // // // //                 onClick={() => setCameraLockVertical(!cameraLockVertical)}
// // // // // // // // //                 className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`}
// // // // // // // // //                 title="Lock Vertical Camera Rotation"
// // // // // // // // //               >
// // // // // // // // //                 <MoveVertical size={12} />
// // // // // // // // //                 <LockIcon size={10} />
// // // // // // // // //               </button>
// // // // // // // // //             </div>
            
// // // // // // // // //             {/* Snapping */}
// // // // // // // // //             <button
// // // // // // // // //               onClick={() => setSnapEnabled(!snapEnabled)}
// // // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // // //                 snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'
// // // // // // // // //               }`}
// // // // // // // // //               title="Toggle Snapping"
// // // // // // // // //             >
// // // // // // // // //               <Target size={14} />
// // // // // // // // //               <span>Snap</span>
// // // // // // // // //             </button>
            
// // // // // // // // //             {snapEnabled && (
// // // // // // // // //               <select
// // // // // // // // //                 value={snapValue}
// // // // // // // // //                 onChange={(e) => setSnapValue(parseFloat(e.target.value))}
// // // // // // // // //                 className="px-1 py-1 bg-gray-700 rounded text-xs"
// // // // // // // // //               >
// // // // // // // // //                 <option value={0.05}>0.05</option>
// // // // // // // // //                 <option value={0.1}>0.1</option>
// // // // // // // // //                 <option value={0.25}>0.25</option>
// // // // // // // // //                 <option value={0.5}>0.5</option>
// // // // // // // // //                 <option value={1}>1</option>
// // // // // // // // //               </select>
// // // // // // // // //             )}
            
// // // // // // // // //             {/* Auto Keyframe */}
// // // // // // // // //             <button
// // // // // // // // //               onClick={() => setAutoKeyframe(!autoKeyframe)}
// // // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // // //                 autoKeyframe ? 'bg-green-600' : 'bg-gray-700'
// // // // // // // // //               }`}
// // // // // // // // //             >
// // // // // // // // //               <Camera size={14} />
// // // // // // // // //               <span>Auto Key</span>
// // // // // // // // //             </button>
            
// // // // // // // // //             {/* Onion Skin */}
// // // // // // // // //             <button
// // // // // // // // //               onClick={() => setShowOnionSkin(!showOnionSkin)}
// // // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // // //                 showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'
// // // // // // // // //               }`}
// // // // // // // // //             >
// // // // // // // // //               <Sparkles size={14} />
// // // // // // // // //               <span>Ghost</span>
// // // // // // // // //             </button>
            
// // // // // // // // //             {/* Undo/Redo */}
// // // // // // // // //             <button
// // // // // // // // //               onClick={handleUndo}
// // // // // // // // //               disabled={!commandHistory.current.canUndo()}
// // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // // // //               title="Undo (Ctrl+Z)"
// // // // // // // // //             >
// // // // // // // // //               <Undo size={14} />
// // // // // // // // //             </button>
// // // // // // // // //             <button
// // // // // // // // //               onClick={handleRedo}
// // // // // // // // //               disabled={!commandHistory.current.canRedo()}
// // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // // // //               title="Redo (Ctrl+Y)"
// // // // // // // // //             >
// // // // // // // // //               <Redo size={14} />
// // // // // // // // //             </button>
            
// // // // // // // // //             {/* Capture */}
// // // // // // // // //             <button
// // // // // // // // //               id="captureBtn"
// // // // // // // // //               onClick={captureKeyframe}
// // // // // // // // //               className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // // // //               title="Add Keyframe (K)"
// // // // // // // // //             >
// // // // // // // // //               <Bone size={14} />
// // // // // // // // //               <span>Add Key</span>
// // // // // // // // //             </button>
            
// // // // // // // // //             {/* Reset */}
// // // // // // // // //             <button
// // // // // // // // //               onClick={resetPose}
// // // // // // // // //               className="px-2 py-1 bg-purple-600 rounded-lg"
// // // // // // // // //               title="Reset to default pose"
// // // // // // // // //             >
// // // // // // // // //               <RotateCcw size={14} />
// // // // // // // // //             </button>
            
// // // // // // // // //             {/* Preview */}
// // // // // // // // //             <button
// // // // // // // // //               onClick={() => setIsPlaying(!isPlaying)}
// // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${
// // // // // // // // //                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
// // // // // // // // //               }`}
// // // // // // // // //               title="Play/Preview (Space)"
// // // // // // // // //             >
// // // // // // // // //               {isPlaying ? <Square size={14} /> : <Play size={14} />}
// // // // // // // // //               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
// // // // // // // // //             </button>
            
// // // // // // // // //             {/* Save */}
// // // // // // // // //             <button
// // // // // // // // //               onClick={handleSave}
// // // // // // // // //               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"
// // // // // // // // //             >
// // // // // // // // //               <Save size={14} />
// // // // // // // // //               <span>Save</span>
// // // // // // // // //             </button>
            
// // // // // // // // //             {/* Close */}
// // // // // // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">
// // // // // // // // //               Close
// // // // // // // // //             </button>
// // // // // // // // //           </div>
// // // // // // // // //         </div>
        
// // // // // // // // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // // // // //           <span>🦴 Selected: {selectedBone || 'None'}</span>
// // // // // // // // //           <span>🔧 Mode: {transformMode}</span>
// // // // // // // // //           <span>🔒 Lock: {axisLock.toUpperCase()}</span>
// // // // // // // // //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 Camera H-Locked</span>}
// // // // // // // // //           {cameraLockVertical && <span className="text-yellow-400">🔒 Camera V-Locked</span>}
// // // // // // // // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// // // // // // // // //           {snapEnabled && <span className="text-cyan-400">📐 Snap: {snapValue}</span>}
// // // // // // // // //           {isTransforming && <span className="text-blue-400">🎮 Transforming...</span>}
// // // // // // // // //         </div>
// // // // // // // // //       </div>
      
// // // // // // // // //       {/* Main content */}
// // // // // // // // //       <div className="flex-1 flex min-h-0">
// // // // // // // // //         {/* 3D Viewport */}
// // // // // // // // //         <div className="flex-1 relative">
// // // // // // // // //           <Canvas shadows>
// // // // // // // // //             <PerspectiveCamera makeDefault position={[3, 2, 4]} />
            
// // // // // // // // //             {/* Custom OrbitControls with mode awareness */}
// // // // // // // // //             <CustomOrbitControls 
// // // // // // // // //               mode={transformMode}
// // // // // // // // //               cameraLockHorizontal={cameraLockHorizontal}
// // // // // // // // //               cameraLockVertical={cameraLockVertical}
// // // // // // // // //             />
            
// // // // // // // // //             <ambientLight intensity={0.6} />
// // // // // // // // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // // // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
            
// // // // // // // // //             <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
            
// // // // // // // // //             {renderBoneLines()}
            
// // // // // // // // //             {showOnionSkin && (
// // // // // // // // //               <OnionSkin 
// // // // // // // // //                 keyframes={keyframes}
// // // // // // // // //                 currentTime={currentTime}
// // // // // // // // //                 bonesRef={bonesRef}
// // // // // // // // //                 boneDefinitions={boneDefinitions}
// // // // // // // // //                 isPlaying={isPlaying}
// // // // // // // // //                 opacity={onionSkinOpacity}
// // // // // // // // //               />
// // // // // // // // //             )}
            
// // // // // // // // //             {renderBoneHierarchy()}
// // // // // // // // //           </Canvas>
          
// // // // // // // // //           {/* Instructions */}
// // // // // // // // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // // // // // // // //             <p className="font-semibold">💡 Controls:</p>
// // // // // // // // //             <p>• Click bone → Drag gizmo → Auto-keyframe creates poses</p>
// // // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">G</kbd> Move | <kbd className="px-1 bg-gray-700 rounded">R</kbd> Rotate | <kbd className="px-1 bg-gray-700 rounded">S</kbd> Scale</p>
// // // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// // // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// // // // // // // // //             <p className="text-green-400 mt-1">✓ Camera auto-disabled when transforming bones!</p>
// // // // // // // // //           </div>
// // // // // // // // //         </div>
        
// // // // // // // // //         {/* Right Panel */}
// // // // // // // // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // // // // // // // //           <BonePanel
// // // // // // // // //             bones={boneDefinitions}
// // // // // // // // //             selectedBone={selectedBone}
// // // // // // // // //             onSelectBone={setSelectedBone}
// // // // // // // // //             onToggleVisibility={toggleBoneVisibility}
// // // // // // // // //             onToggleLock={toggleBoneLock}
// // // // // // // // //             boneVisibility={boneVisibility}
// // // // // // // // //             boneLock={boneLock}
// // // // // // // // //           />
          
// // // // // // // // //           {/* Onion Skin Opacity */}
// // // // // // // // //           {showOnionSkin && (
// // // // // // // // //             <div className="mt-4">
// // // // // // // // //               <label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label>
// // // // // // // // //               <input
// // // // // // // // //                 type="range"
// // // // // // // // //                 min="0.1"
// // // // // // // // //                 max="0.6"
// // // // // // // // //                 step="0.05"
// // // // // // // // //                 value={onionSkinOpacity}
// // // // // // // // //                 onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))}
// // // // // // // // //                 className="w-full"
// // // // // // // // //               />
// // // // // // // // //             </div>
// // // // // // // // //           )}
          
// // // // // // // // //           {/* Keyframe list button */}
// // // // // // // // //           <div className="mt-4">
// // // // // // // // //             <button
// // // // // // // // //               onClick={() => setShowKeyframeList(!showKeyframeList)}
// // // // // // // // //               className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"
// // // // // // // // //             >
// // // // // // // // //               <List size={14} />
// // // // // // // // //               <span>Show Keyframes ({keyframes.length})</span>
// // // // // // // // //             </button>
// // // // // // // // //           </div>
// // // // // // // // //         </div>
// // // // // // // // //       </div>
      
// // // // // // // // //       {/* Keyframe List Panel */}
// // // // // // // // //       {showKeyframeList && (
// // // // // // // // //         <div className="absolute bottom-24 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // // // // // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // // // // // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // // //             {keyframes.map((kf, idx) => (
// // // // // // // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // // // // // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // // // // // // //                 <button
// // // // // // // // //                   onClick={() => {
// // // // // // // // //                     setCurrentTime(kf.time);
// // // // // // // // //                     applyKeyframePose(kf.time);
// // // // // // // // //                   }}
// // // // // // // // //                   className="px-2 py-0.5 bg-blue-600 rounded text-xs"
// // // // // // // // //                 >
// // // // // // // // //                   Go
// // // // // // // // //                 </button>
// // // // // // // // //                 <button
// // // // // // // // //                   onClick={() => deleteKeyframe(kf.time)}
// // // // // // // // //                   className="px-2 py-0.5 bg-red-600 rounded text-xs"
// // // // // // // // //                 >
// // // // // // // // //                   Del
// // // // // // // // //                 </button>
// // // // // // // // //               </div>
// // // // // // // // //             ))}
// // // // // // // // //           </div>
// // // // // // // // //         </div>
// // // // // // // // //       )}
      
// // // // // // // // //       {/* Timeline */}
// // // // // // // // //       <Timeline
// // // // // // // // //         duration={duration}
// // // // // // // // //         currentTime={currentTime}
// // // // // // // // //         keyframes={keyframes}
// // // // // // // // //         onTimeChange={(time) => {
// // // // // // // // //           setCurrentTime(time);
// // // // // // // // //           if (!isPlaying) applyKeyframePose(time);
// // // // // // // // //         }}
// // // // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // // // //         onDurationChange={setDuration}
// // // // // // // // //       />
// // // // // // // // //     </div>
// // // // // // // // //   );
// // // // // // // // // }




// // // // // // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // // // // // import { Canvas, useThree } from '@react-three/fiber';
// // // // // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Line } from '@react-three/drei';
// // // // // // // // // // import * as THREE from 'three';
// // // // // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // // // // import { 
// // // // // // // // // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // // // // // // // // //   Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
// // // // // // // // // //   Grid, Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
// // // // // // // // // //   MoveHorizontal, MoveVertical, RotateCcw as RotateIcon, ZoomIn, ZoomOut,
// // // // // // // // // //   ArrowUp, ArrowDown, ArrowLeft, ArrowRight, CornerDownLeft, Menu
// // // // // // // // // // } from 'lucide-react';

// // // // // // // // // // // Command history for Undo/Redo
// // // // // // // // // // class CommandHistory {
// // // // // // // // // //   constructor(maxSize = 50) {
// // // // // // // // // //     this.undoStack = [];
// // // // // // // // // //     this.redoStack = [];
// // // // // // // // // //     this.maxSize = maxSize;
// // // // // // // // // //   }
  
// // // // // // // // // //   execute(command) {
// // // // // // // // // //     command.execute();
// // // // // // // // // //     this.undoStack.push(command);
// // // // // // // // // //     this.redoStack = [];
// // // // // // // // // //     if (this.undoStack.length > this.maxSize) {
// // // // // // // // // //       this.undoStack.shift();
// // // // // // // // // //     }
// // // // // // // // // //   }
  
// // // // // // // // // //   undo() {
// // // // // // // // // //     const command = this.undoStack.pop();
// // // // // // // // // //     if (command) {
// // // // // // // // // //       command.undo();
// // // // // // // // // //       this.redoStack.push(command);
// // // // // // // // // //     }
// // // // // // // // // //   }
  
// // // // // // // // // //   redo() {
// // // // // // // // // //     const command = this.redoStack.pop();
// // // // // // // // // //     if (command) {
// // // // // // // // // //       command.execute();
// // // // // // // // // //       this.undoStack.push(command);
// // // // // // // // // //     }
// // // // // // // // // //   }
  
// // // // // // // // // //   canUndo() { return this.undoStack.length > 0; }
// // // // // // // // // //   canRedo() { return this.redoStack.length > 0; }
// // // // // // // // // // }

// // // // // // // // // // // Transform command for Undo/Redo
// // // // // // // // // // class TransformCommand {
// // // // // // // // // //   constructor(bone, oldPosition, oldRotation, newPosition, newRotation, onUpdate) {
// // // // // // // // // //     this.bone = bone;
// // // // // // // // // //     this.oldPosition = oldPosition.clone();
// // // // // // // // // //     this.oldRotation = oldRotation.clone();
// // // // // // // // // //     this.newPosition = newPosition.clone();
// // // // // // // // // //     this.newRotation = newRotation.clone();
// // // // // // // // // //     this.onUpdate = onUpdate;
// // // // // // // // // //   }
  
// // // // // // // // // //   execute() {
// // // // // // // // // //     this.bone.position.copy(this.newPosition);
// // // // // // // // // //     this.bone.rotation.copy(this.newRotation);
// // // // // // // // // //     if (this.onUpdate) this.onUpdate(this.bone.name, this.newPosition, this.newRotation);
// // // // // // // // // //   }
  
// // // // // // // // // //   undo() {
// // // // // // // // // //     this.bone.position.copy(this.oldPosition);
// // // // // // // // // //     this.bone.rotation.copy(this.oldRotation);
// // // // // // // // // //     if (this.onUpdate) this.onUpdate(this.bone.name, this.oldPosition, this.oldRotation);
// // // // // // // // // //   }
// // // // // // // // // // }

// // // // // // // // // // // Camera Controls with Lock functionality
// // // // // // // // // // function CameraControls({ cameraLockHorizontal, cameraLockVertical, onCameraChange }) {
// // // // // // // // // //   const { camera, gl } = useThree();
// // // // // // // // // //   const controlsRef = useRef();
  
// // // // // // // // // //   // Apply camera locks by restricting rotation
// // // // // // // // // //   const handleCameraChange = useCallback(() => {
// // // // // // // // // //     if (controlsRef.current) {
// // // // // // // // // //       const controls = controlsRef.current;
      
// // // // // // // // // //       if (cameraLockHorizontal) {
// // // // // // // // // //         // Lock horizontal rotation - preserve current azimuth
// // // // // // // // // //         const currentAzimuth = controls.getAzimuthalAngle();
// // // // // // // // // //         controls.minAzimuth = currentAzimuth;
// // // // // // // // // //         controls.maxAzimuth = currentAzimuth;
// // // // // // // // // //       } else {
// // // // // // // // // //         controls.minAzimuth = -Infinity;
// // // // // // // // // //         controls.maxAzimuth = Infinity;
// // // // // // // // // //       }
      
// // // // // // // // // //       if (cameraLockVertical) {
// // // // // // // // // //         // Lock vertical rotation - preserve current polar angle
// // // // // // // // // //         const currentPolar = controls.getPolarAngle();
// // // // // // // // // //         controls.minPolarAngle = currentPolar;
// // // // // // // // // //         controls.maxPolarAngle = currentPolar;
// // // // // // // // // //       } else {
// // // // // // // // // //         controls.minPolarAngle = 0;
// // // // // // // // // //         controls.maxPolarAngle = Math.PI;
// // // // // // // // // //       }
      
// // // // // // // // // //       controls.update();
// // // // // // // // // //       if (onCameraChange) onCameraChange();
// // // // // // // // // //     }
// // // // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical, onCameraChange]);
  
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     handleCameraChange();
// // // // // // // // // //   }, [cameraLockHorizontal, cameraLockVertical, handleCameraChange]);
  
// // // // // // // // // //   return (
// // // // // // // // // //     <OrbitControls
// // // // // // // // // //       ref={controlsRef}
// // // // // // // // // //       enablePan={!cameraLockHorizontal || !cameraLockVertical}
// // // // // // // // // //       enableZoom={true}
// // // // // // // // // //       enableRotate={!cameraLockHorizontal || !cameraLockVertical}
// // // // // // // // // //       zoomSpeed={1.2}
// // // // // // // // // //       panSpeed={0.8}
// // // // // // // // // //       rotateSpeed={1.0}
// // // // // // // // // //       onChange={handleCameraChange}
// // // // // // // // // //     />
// // // // // // // // // //   );
// // // // // // // // // // }

// // // // // // // // // // // TransformableBone with all features
// // // // // // // // // // function TransformableBone({ 
// // // // // // // // // //   boneName, initialPosition, initialRotation, onUpdate, selected, onSelect, 
// // // // // // // // // //   color, boneRef, transformMode, space, axisLock, visible, locked,
// // // // // // // // // //   onTransformStart, onTransformEnd, snapEnabled, snapValue 
// // // // // // // // // // }) {
// // // // // // // // // //   const groupRef = useRef(null);
// // // // // // // // // //   const [transformControl, setTransformControl] = useState(null);
// // // // // // // // // //   const [isDragging, setIsDragging] = useState(false);
// // // // // // // // // //   const startPositionRef = useRef(null);
// // // // // // // // // //   const startRotationRef = useRef(null);
  
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     if (groupRef.current && boneRef) {
// // // // // // // // // //       boneRef(groupRef.current);
// // // // // // // // // //     }
// // // // // // // // // //   }, [boneRef]);
  
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     if (groupRef.current) {
// // // // // // // // // //       groupRef.current.position.set(initialPosition[0], initialPosition[1], initialPosition[2]);
// // // // // // // // // //       groupRef.current.rotation.set(initialRotation[0], initialRotation[1], initialRotation[2]);
// // // // // // // // // //     }
// // // // // // // // // //   }, []);
  
// // // // // // // // // //   // Apply snapping to position
// // // // // // // // // //   const applySnapping = useCallback((position) => {
// // // // // // // // // //     if (!snapEnabled) return position;
    
// // // // // // // // // //     return {
// // // // // // // // // //       x: Math.round(position.x / snapValue) * snapValue,
// // // // // // // // // //       y: Math.round(position.y / snapValue) * snapValue,
// // // // // // // // // //       z: Math.round(position.z / snapValue) * snapValue
// // // // // // // // // //     };
// // // // // // // // // //   }, [snapEnabled, snapValue]);
  
// // // // // // // // // //   const handleTransformStart = useCallback(() => {
// // // // // // // // // //     if (groupRef.current) {
// // // // // // // // // //       startPositionRef.current = groupRef.current.position.clone();
// // // // // // // // // //       startRotationRef.current = groupRef.current.rotation.clone();
// // // // // // // // // //       setIsDragging(true);
// // // // // // // // // //       if (onTransformStart) onTransformStart(boneName);
// // // // // // // // // //     }
// // // // // // // // // //   }, [boneName, onTransformStart]);
  
// // // // // // // // // //   const handleTransformChange = useCallback(() => {
// // // // // // // // // //     if (groupRef.current && onUpdate && isDragging) {
// // // // // // // // // //       let position = groupRef.current.position.clone();
// // // // // // // // // //       const rotation = groupRef.current.rotation.clone();
      
// // // // // // // // // //       // Apply snapping
// // // // // // // // // //       if (snapEnabled && transformMode === 'translate') {
// // // // // // // // // //         const snapped = applySnapping(position);
// // // // // // // // // //         position.set(snapped.x, snapped.y, snapped.z);
// // // // // // // // // //         groupRef.current.position.copy(position);
// // // // // // // // // //       }
      
// // // // // // // // // //       onUpdate(position, rotation);
// // // // // // // // // //     }
// // // // // // // // // //   }, [onUpdate, isDragging, snapEnabled, transformMode, applySnapping]);
  
// // // // // // // // // //   const handleTransformEnd = useCallback(() => {
// // // // // // // // // //     if (groupRef.current && startPositionRef.current && onTransformEnd) {
// // // // // // // // // //       onTransformEnd(boneName, startPositionRef.current, startRotationRef.current, 
// // // // // // // // // //         groupRef.current.position.clone(), groupRef.current.rotation.clone());
// // // // // // // // // //     }
// // // // // // // // // //     setIsDragging(false);
// // // // // // // // // //   }, [boneName, onTransformEnd]);
  
// // // // // // // // // //   const getAxisVisibility = () => {
// // // // // // // // // //     switch(axisLock) {
// // // // // // // // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // // // // // // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // // // // // // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // // // // // // // //       case 'xy': return { showX: true, showY: true, showZ: false };
// // // // // // // // // //       case 'xz': return { showX: true, showY: false, showZ: true };
// // // // // // // // // //       case 'yz': return { showX: false, showY: true, showZ: true };
// // // // // // // // // //       default: return { showX: true, showY: true, showZ: true };
// // // // // // // // // //     }
// // // // // // // // // //   };
  
// // // // // // // // // //   if (!visible) return null;
  
// // // // // // // // // //   return (
// // // // // // // // // //     <>
// // // // // // // // // //       <group ref={groupRef}>
// // // // // // // // // //         <mesh 
// // // // // // // // // //           onClick={(e) => { e.stopPropagation(); if (!locked) onSelect(boneName); }}
// // // // // // // // // //           onPointerOver={(e) => { if (!selected) document.body.style.cursor = 'pointer'; }}
// // // // // // // // // //           onPointerOut={() => { document.body.style.cursor = 'default'; }}
// // // // // // // // // //         >
// // // // // // // // // //           <sphereGeometry args={[0.15, 32, 32]} />
// // // // // // // // // //           <meshStandardMaterial 
// // // // // // // // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // // // // // // // //             emissive={selected ? '#ff0000' : '#000000'}
// // // // // // // // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // // // // // // // //             roughness={0.3}
// // // // // // // // // //             metalness={0.1}
// // // // // // // // // //             transparent={locked}
// // // // // // // // // //             opacity={locked ? 0.5 : 1}
// // // // // // // // // //           />
// // // // // // // // // //         </mesh>
        
// // // // // // // // // //         {selected && !locked && (
// // // // // // // // // //           <mesh>
// // // // // // // // // //             <ringGeometry args={[0.18, 0.22, 32]} />
// // // // // // // // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // // // // // // // //           </mesh>
// // // // // // // // // //         )}
// // // // // // // // // //       </group>
      
// // // // // // // // // //       {selected && !locked && groupRef.current && (
// // // // // // // // // //         <TransformControls
// // // // // // // // // //           ref={setTransformControl}
// // // // // // // // // //           object={groupRef.current}
// // // // // // // // // //           mode={transformMode}
// // // // // // // // // //           space={space === 'world' ? 'world' : 'local'}
// // // // // // // // // //           size={0.8}
// // // // // // // // // //           {...getAxisVisibility()}
// // // // // // // // // //           onMouseDown={handleTransformStart}
// // // // // // // // // //           onObjectChange={handleTransformChange}
// // // // // // // // // //           onMouseUp={handleTransformEnd}
// // // // // // // // // //         />
// // // // // // // // // //       )}
// // // // // // // // // //     </>
// // // // // // // // // //   );
// // // // // // // // // // }

// // // // // // // // // // // Bone visibility/hierarchy panel
// // // // // // // // // // function BonePanel({ bones, selectedBone, onSelectBone, onToggleVisibility, onToggleLock, boneVisibility, boneLock }) {
// // // // // // // // // //   return (
// // // // // // // // // //     <div className="bg-gray-800 rounded-lg p-3">
// // // // // // // // // //       <h3 className="text-sm font-semibold mb-2 flex items-center">
// // // // // // // // // //         <Menu size={14} className="mr-2" />
// // // // // // // // // //         Bone Hierarchy
// // // // // // // // // //       </h3>
// // // // // // // // // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // // // //         {Object.keys(bones).map(boneName => {
// // // // // // // // // //           const def = bones[boneName];
// // // // // // // // // //           const isVisible = boneVisibility[boneName] !== false;
// // // // // // // // // //           const isLocked = boneLock[boneName] === true;
          
// // // // // // // // // //           return (
// // // // // // // // // //             <div 
// // // // // // // // // //               key={boneName}
// // // // // // // // // //               className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${
// // // // // // // // // //                 selectedBone === boneName ? 'bg-blue-600' : ''
// // // // // // // // // //               }`}
// // // // // // // // // //               onClick={() => onSelectBone(boneName)}
// // // // // // // // // //               style={{ marginLeft: def.parent ? '20px' : '0px' }}
// // // // // // // // // //             >
// // // // // // // // // //               <div className="flex items-center space-x-2">
// // // // // // // // // //                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: def.color }} />
// // // // // // // // // //                 <span className="text-xs">{boneName}</span>
// // // // // // // // // //               </div>
// // // // // // // // // //               <div className="flex space-x-1">
// // // // // // // // // //                 <button
// // // // // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleVisibility(boneName); }}
// // // // // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // // // // //                   title={isVisible ? 'Hide' : 'Show'}
// // // // // // // // // //                 >
// // // // // // // // // //                   {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
// // // // // // // // // //                 </button>
// // // // // // // // // //                 <button
// // // // // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleLock(boneName); }}
// // // // // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // // // // //                   title={isLocked ? 'Unlock' : 'Lock'}
// // // // // // // // // //                 >
// // // // // // // // // //                   {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
// // // // // // // // // //                 </button>
// // // // // // // // // //               </div>
// // // // // // // // // //             </div>
// // // // // // // // // //           );
// // // // // // // // // //         })}
// // // // // // // // // //       </div>
// // // // // // // // // //     </div>
// // // // // // // // // //   );
// // // // // // // // // // }

// // // // // // // // // // // Onion skin / ghost frames
// // // // // // // // // // function OnionSkin({ keyframes, currentTime, bonesRef, boneDefinitions, isPlaying, opacity = 0.3 }) {
// // // // // // // // // //   const [ghostFrames, setGhostFrames] = useState([]);
  
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     if (!isPlaying && keyframes.length > 0) {
// // // // // // // // // //       let prevKf = null;
// // // // // // // // // //       let nextKf = null;
      
// // // // // // // // // //       for (let i = 0; i < keyframes.length; i++) {
// // // // // // // // // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // // // // // // // // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // // // // // // // // //       }
      
// // // // // // // // // //       const ghosts = [];
// // // // // // // // // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: opacity, label: 'Previous', color: '#44ff44' });
// // // // // // // // // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: opacity * 0.7, label: 'Next', color: '#ffaa44' });
      
// // // // // // // // // //       setGhostFrames(ghosts);
// // // // // // // // // //     } else {
// // // // // // // // // //       setGhostFrames([]);
// // // // // // // // // //     }
// // // // // // // // // //   }, [currentTime, keyframes, isPlaying, opacity]);
  
// // // // // // // // // //   if (ghostFrames.length === 0) return null;
  
// // // // // // // // // //   return (
// // // // // // // // // //     <>
// // // // // // // // // //       {ghostFrames.map((ghost, idx) => (
// // // // // // // // // //         <group key={idx}>
// // // // // // // // // //           {Object.keys(boneDefinitions).map(boneName => {
// // // // // // // // // //             const ghostBone = ghost.keyframe.bones[boneName];
// // // // // // // // // //             if (!ghostBone) return null;
            
// // // // // // // // // //             return (
// // // // // // // // // //               <mesh
// // // // // // // // // //                 key={`ghost-${idx}-${boneName}`}
// // // // // // // // // //                 position={[ghostBone.position.x, ghostBone.position.y, ghostBone.position.z]}
// // // // // // // // // //                 rotation={[ghostBone.rotation.x, ghostBone.rotation.y, ghostBone.rotation.z]}
// // // // // // // // // //               >
// // // // // // // // // //                 <sphereGeometry args={[0.1, 16, 16]} />
// // // // // // // // // //                 <meshStandardMaterial 
// // // // // // // // // //                   color={ghost.color || '#888888'} 
// // // // // // // // // //                   transparent 
// // // // // // // // // //                   opacity={ghost.opacity}
// // // // // // // // // //                   emissive={ghost.color || '#444444'}
// // // // // // // // // //                   emissiveIntensity={0.2}
// // // // // // // // // //                 />
// // // // // // // // // //               </mesh>
// // // // // // // // // //             );
// // // // // // // // // //           })}
// // // // // // // // // //         </group>
// // // // // // // // // //       ))}
// // // // // // // // // //     </>
// // // // // // // // // //   );
// // // // // // // // // // }

// // // // // // // // // // // Quick Transform Gizmo for precise numeric input
// // // // // // // // // // function TransformInput({ bone, onUpdate, label }) {
// // // // // // // // // //   const [position, setPosition] = useState({ x: 0, y: 0, z: 0 });
// // // // // // // // // //   const [rotation, setRotation] = useState({ x: 0, y: 0, z: 0 });
  
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     if (bone) {
// // // // // // // // // //       setPosition({
// // // // // // // // // //         x: bone.position.x.toFixed(3),
// // // // // // // // // //         y: bone.position.y.toFixed(3),
// // // // // // // // // //         z: bone.position.z.toFixed(3)
// // // // // // // // // //       });
// // // // // // // // // //       setRotation({
// // // // // // // // // //         x: (bone.rotation.x * 180 / Math.PI).toFixed(1),
// // // // // // // // // //         y: (bone.rotation.y * 180 / Math.PI).toFixed(1),
// // // // // // // // // //         z: (bone.rotation.z * 180 / Math.PI).toFixed(1)
// // // // // // // // // //       });
// // // // // // // // // //     }
// // // // // // // // // //   }, [bone]);
  
// // // // // // // // // //   const handlePositionChange = (axis, value) => {
// // // // // // // // // //     if (!bone) return;
// // // // // // // // // //     const newPos = { ...position, [axis]: parseFloat(value) };
// // // // // // // // // //     setPosition(newPos);
// // // // // // // // // //     bone.position[axis] = parseFloat(value);
// // // // // // // // // //     if (onUpdate) onUpdate(bone.position, bone.rotation);
// // // // // // // // // //   };
  
// // // // // // // // // //   const handleRotationChange = (axis, value) => {
// // // // // // // // // //     if (!bone) return;
// // // // // // // // // //     const newRot = { ...rotation, [axis]: parseFloat(value) };
// // // // // // // // // //     setRotation(newRot);
// // // // // // // // // //     bone.rotation[axis] = parseFloat(value) * Math.PI / 180;
// // // // // // // // // //     if (onUpdate) onUpdate(bone.position, bone.rotation);
// // // // // // // // // //   };
  
// // // // // // // // // //   if (!bone) return null;
  
// // // // // // // // // //   return (
// // // // // // // // // //     <div className="bg-gray-900 rounded-lg p-2 mt-2">
// // // // // // // // // //       <label className="text-xs text-gray-400 mb-1 block">{label}</label>
// // // // // // // // // //       <div className="space-y-1">
// // // // // // // // // //         <div className="flex items-center space-x-1">
// // // // // // // // // //           <span className="text-xs text-red-400 w-6">X</span>
// // // // // // // // // //           <input
// // // // // // // // // //             type="number"
// // // // // // // // // //             value={position.x}
// // // // // // // // // //             onChange={(e) => handlePositionChange('x', e.target.value)}
// // // // // // // // // //             className="flex-1 px-2 py-0.5 bg-gray-700 rounded text-xs"
// // // // // // // // // //             step="0.01"
// // // // // // // // // //           />
// // // // // // // // // //           <span className="text-xs text-blue-400 w-6 ml-2">RX</span>
// // // // // // // // // //           <input
// // // // // // // // // //             type="number"
// // // // // // // // // //             value={rotation.x}
// // // // // // // // // //             onChange={(e) => handleRotationChange('x', e.target.value)}
// // // // // // // // // //             className="flex-1 px-2 py-0.5 bg-gray-700 rounded text-xs"
// // // // // // // // // //             step="5"
// // // // // // // // // //           />
// // // // // // // // // //         </div>
// // // // // // // // // //         <div className="flex items-center space-x-1">
// // // // // // // // // //           <span className="text-xs text-green-400 w-6">Y</span>
// // // // // // // // // //           <input
// // // // // // // // // //             type="number"
// // // // // // // // // //             value={position.y}
// // // // // // // // // //             onChange={(e) => handlePositionChange('y', e.target.value)}
// // // // // // // // // //             className="flex-1 px-2 py-0.5 bg-gray-700 rounded text-xs"
// // // // // // // // // //             step="0.01"
// // // // // // // // // //           />
// // // // // // // // // //           <span className="text-xs text-blue-400 w-6 ml-2">RY</span>
// // // // // // // // // //           <input
// // // // // // // // // //             type="number"
// // // // // // // // // //             value={rotation.y}
// // // // // // // // // //             onChange={(e) => handleRotationChange('y', e.target.value)}
// // // // // // // // // //             className="flex-1 px-2 py-0.5 bg-gray-700 rounded text-xs"
// // // // // // // // // //             step="5"
// // // // // // // // // //           />
// // // // // // // // // //         </div>
// // // // // // // // // //         <div className="flex items-center space-x-1">
// // // // // // // // // //           <span className="text-xs text-blue-400 w-6">Z</span>
// // // // // // // // // //           <input
// // // // // // // // // //             type="number"
// // // // // // // // // //             value={position.z}
// // // // // // // // // //             onChange={(e) => handlePositionChange('z', e.target.value)}
// // // // // // // // // //             className="flex-1 px-2 py-0.5 bg-gray-700 rounded text-xs"
// // // // // // // // // //             step="0.01"
// // // // // // // // // //           />
// // // // // // // // // //           <span className="text-xs text-blue-400 w-6 ml-2">RZ</span>
// // // // // // // // // //           <input
// // // // // // // // // //             type="number"
// // // // // // // // // //             value={rotation.z}
// // // // // // // // // //             onChange={(e) => handleRotationChange('z', e.target.value)}
// // // // // // // // // //             className="flex-1 px-2 py-0.5 bg-gray-700 rounded text-xs"
// // // // // // // // // //             step="5"
// // // // // // // // // //           />
// // // // // // // // // //         </div>
// // // // // // // // // //       </div>
// // // // // // // // // //     </div>
// // // // // // // // // //   );
// // // // // // // // // // }

// // // // // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // // // // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // // // // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // // // // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // // // // // // // //   const [transformMode, setTransformMode] = useState('translate');
// // // // // // // // // //   const [transformSpace, setTransformSpace] = useState('world');
// // // // // // // // // //   const [axisLock, setAxisLock] = useState('none');
// // // // // // // // // //   const [boneVisibility, setBoneVisibility] = useState({});
// // // // // // // // // //   const [boneLock, setBoneLock] = useState({});
// // // // // // // // // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
// // // // // // // // // //   const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.3);
// // // // // // // // // //   const [cameraLockHorizontal, setCameraLockHorizontal] = useState(false);
// // // // // // // // // //   const [cameraLockVertical, setCameraLockVertical] = useState(false);
// // // // // // // // // //   const [snapEnabled, setSnapEnabled] = useState(false);
// // // // // // // // // //   const [snapValue, setSnapValue] = useState(0.1);
// // // // // // // // // //   const [showTransformInput, setShowTransformInput] = useState(false);
  
// // // // // // // // // //   const animationRef = useRef();
// // // // // // // // // //   const bonesRef = useRef({});
// // // // // // // // // //   const lastKeyframeTimeRef = useRef(0);
// // // // // // // // // //   const initialPoseRef = useRef(null);
// // // // // // // // // //   const commandHistory = useRef(new CommandHistory());
// // // // // // // // // //   const selectedBoneRef = useRef(null);
  
// // // // // // // // // //   // Bone definitions
// // // // // // // // // //   const boneDefinitions = {
// // // // // // // // // //     torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: null, color: '#ffaa44' },
// // // // // // // // // //     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
// // // // // // // // // //     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // //     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // //     leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // //     rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
// // // // // // // // // //   };
  
// // // // // // // // // //   // Update selected bone ref
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     if (selectedBone && bonesRef.current[selectedBone]) {
// // // // // // // // // //       selectedBoneRef.current = bonesRef.current[selectedBone];
// // // // // // // // // //     } else {
// // // // // // // // // //       selectedBoneRef.current = null;
// // // // // // // // // //     }
// // // // // // // // // //   }, [selectedBone]);
  
// // // // // // // // // //   // Handle transform update
// // // // // // // // // //   const handleTransformUpdate = useCallback((boneName, position, rotation) => {
// // // // // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // // // // //     const bone = bonesRef.current[boneName];
// // // // // // // // // //     bone.position.copy(position);
// // // // // // // // // //     bone.rotation.copy(rotation);
    
// // // // // // // // // //     if (autoKeyframe) {
// // // // // // // // // //       const now = Date.now();
// // // // // // // // // //       if (now - lastKeyframeTimeRef.current > 100) {
// // // // // // // // // //         lastKeyframeTimeRef.current = now;
// // // // // // // // // //         captureKeyframe();
// // // // // // // // // //       }
// // // // // // // // // //     }
// // // // // // // // // //   }, [autoKeyframe]);
  
// // // // // // // // // //   // Capture keyframe
// // // // // // // // // //   const captureKeyframe = useCallback(() => {
// // // // // // // // // //     if (!bonesRef.current) return;
    
// // // // // // // // // //     const newKeyframe = {
// // // // // // // // // //       time: currentTime,
// // // // // // // // // //       bones: {}
// // // // // // // // // //     };
    
// // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // //       if (boneVisibility[boneName] !== false) {
// // // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // // //         if (bone) {
// // // // // // // // // //           newKeyframe.bones[boneName] = {
// // // // // // // // // //             position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
// // // // // // // // // //             rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z }
// // // // // // // // // //           };
// // // // // // // // // //         }
// // // // // // // // // //       }
// // // // // // // // // //     });
    
// // // // // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // // //     let newKeyframes;
// // // // // // // // // //     if (existingIndex !== -1) {
// // // // // // // // // //       newKeyframes = [...keyframes];
// // // // // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // // // // //     } else {
// // // // // // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // // // // // //     }
    
// // // // // // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // // // // // //     setKeyframes(newKeyframes);
    
// // // // // // // // // //     const btn = document.getElementById('captureBtn');
// // // // // // // // // //     if (btn) {
// // // // // // // // // //       btn.classList.add('bg-green-600');
// // // // // // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // // // // // //     }
// // // // // // // // // //   }, [currentTime, keyframes, boneVisibility]);
  
// // // // // // // // // //   // Handle transform end for undo
// // // // // // // // // //   const handleTransformEnd = useCallback((boneName, oldPos, oldRot, newPos, newRot) => {
// // // // // // // // // //     const command = new TransformCommand(
// // // // // // // // // //       bonesRef.current[boneName],
// // // // // // // // // //       oldPos, oldRot, newPos, newRot,
// // // // // // // // // //       handleTransformUpdate
// // // // // // // // // //     );
// // // // // // // // // //     commandHistory.current.execute(command);
// // // // // // // // // //   }, [handleTransformUpdate]);
  
// // // // // // // // // //   // Undo/Redo
// // // // // // // // // //   const handleUndo = () => {
// // // // // // // // // //     commandHistory.current.undo();
// // // // // // // // // //   };
  
// // // // // // // // // //   const handleRedo = () => {
// // // // // // // // // //     commandHistory.current.redo();
// // // // // // // // // //   };
  
// // // // // // // // // //   // Apply keyframe pose
// // // // // // // // // //   const applyKeyframePose = useCallback((time) => {
// // // // // // // // // //     if (keyframes.length === 0 || !bonesRef.current) return;
    
// // // // // // // // // //     let prevKf = null;
// // // // // // // // // //     let nextKf = null;
    
// // // // // // // // // //     for (let i = 0; i < keyframes.length; i++) {
// // // // // // // // // //       if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // // // // // // // //       if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // // // // // // // //     }
    
// // // // // // // // // //     if (!prevKf) prevKf = keyframes[0];
// // // // // // // // // //     if (!nextKf) nextKf = keyframes[keyframes.length - 1];
    
// // // // // // // // // //     let t = 0;
// // // // // // // // // //     if (prevKf.time !== nextKf.time) {
// // // // // // // // // //       t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// // // // // // // // // //     }
    
// // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // //       if (boneLock[boneName]) return;
      
// // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // //       const prevBone = prevKf.bones[boneName];
// // // // // // // // // //       const nextBone = nextKf.bones[boneName];
      
// // // // // // // // // //       if (prevBone && nextBone && bone && boneVisibility[boneName] !== false) {
// // // // // // // // // //         bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
// // // // // // // // // //         bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
// // // // // // // // // //         bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
        
// // // // // // // // // //         bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
// // // // // // // // // //         bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
// // // // // // // // // //         bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
// // // // // // // // // //       }
// // // // // // // // // //     });
// // // // // // // // // //   }, [keyframes, boneLock, boneVisibility]);
  
// // // // // // // // // //   // Preview animation
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // // // // // //       const startTime = performance.now() / 1000;
      
// // // // // // // // // //       const animate = () => {
// // // // // // // // // //         const now = performance.now() / 1000;
// // // // // // // // // //         const elapsed = now - startTime;
// // // // // // // // // //         let animTime = elapsed % duration;
// // // // // // // // // //         setCurrentTime(animTime);
// // // // // // // // // //         applyKeyframePose(animTime);
        
// // // // // // // // // //         if (isPlaying) {
// // // // // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // // // // //         }
// // // // // // // // // //       };
      
// // // // // // // // // //       animate();
// // // // // // // // // //       return () => {
// // // // // // // // // //         if (animationRef.current) cancelAnimationFrame(animationRef.current);
// // // // // // // // // //       };
// // // // // // // // // //     }
// // // // // // // // // //   }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
// // // // // // // // // //   // Save initial pose
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     if (initialPoseRef.current === null && Object.keys(bonesRef.current).length === Object.keys(boneDefinitions).length) {
// // // // // // // // // //       const pose = {};
// // // // // // // // // //       Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // // //         if (bone) {
// // // // // // // // // //           pose[boneName] = {
// // // // // // // // // //             position: bone.position.clone(),
// // // // // // // // // //             rotation: bone.rotation.clone()
// // // // // // // // // //           };
// // // // // // // // // //         }
// // // // // // // // // //       });
// // // // // // // // // //       initialPoseRef.current = pose;
// // // // // // // // // //     }
// // // // // // // // // //   }, [bonesRef.current]);
  
// // // // // // // // // //   // Reset pose
// // // // // // // // // //   const resetPose = () => {
// // // // // // // // // //     if (initialPoseRef.current) {
// // // // // // // // // //       Object.keys(initialPoseRef.current).forEach(boneName => {
// // // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // // //         const pose = initialPoseRef.current[boneName];
// // // // // // // // // //         if (bone && pose) {
// // // // // // // // // //           bone.position.copy(pose.position);
// // // // // // // // // //           bone.rotation.copy(pose.rotation);
// // // // // // // // // //         }
// // // // // // // // // //       });
// // // // // // // // // //     }
// // // // // // // // // //   };
  
// // // // // // // // // //   // Convert to animation data
// // // // // // // // // //   const convertToAnimationData = () => {
// // // // // // // // // //     const animationData = {
// // // // // // // // // //       name: motionName,
// // // // // // // // // //       duration: duration,
// // // // // // // // // //       loop: false,
// // // // // // // // // //       bones: {}
// // // // // // // // // //     };
    
// // // // // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // // // // //       animationData.bones[boneName] = {
// // // // // // // // // //         rotation_z: [], rotation_x: [], rotation_y: [],
// // // // // // // // // //         position_x: [], position_y: [], position_z: []
// // // // // // // // // //       };
      
// // // // // // // // // //       keyframes.forEach(kf => {
// // // // // // // // // //         const boneData = kf.bones[boneName];
// // // // // // // // // //         if (boneData) {
// // // // // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // // // //         }
// // // // // // // // // //       });
// // // // // // // // // //     });
    
// // // // // // // // // //     return animationData;
// // // // // // // // // //   };
  
// // // // // // // // // //   // Save motion
// // // // // // // // // //   const handleSave = () => {
// // // // // // // // // //     if (keyframes.length === 0) {
// // // // // // // // // //       alert('Please add at least one keyframe before saving');
// // // // // // // // // //       return;
// // // // // // // // // //     }
    
// // // // // // // // // //     const animationData = convertToAnimationData();
// // // // // // // // // //     onSave({
// // // // // // // // // //       name: motionName,
// // // // // // // // // //       duration: duration,
// // // // // // // // // //       loop: false,
// // // // // // // // // //       animation_data: animationData
// // // // // // // // // //     });
// // // // // // // // // //   };
  
// // // // // // // // // //   // Delete keyframe
// // // // // // // // // //   const deleteKeyframe = (time) => {
// // // // // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // // // // //   };
  
// // // // // // // // // //   // Toggle bone functions
// // // // // // // // // //   const toggleBoneVisibility = (boneName) => {
// // // // // // // // // //     setBoneVisibility(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // // // // //   };
  
// // // // // // // // // //   const toggleBoneLock = (boneName) => {
// // // // // // // // // //     setBoneLock(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // // // // //   };
  
// // // // // // // // // //   // Keyboard shortcuts
// // // // // // // // // //   useEffect(() => {
// // // // // // // // // //     const handleKeyDown = (e) => {
// // // // // // // // // //       // Ctrl+Z for Undo
// // // // // // // // // //       if (e.ctrlKey && e.key === 'z') {
// // // // // // // // // //         e.preventDefault();
// // // // // // // // // //         handleUndo();
// // // // // // // // // //       }
// // // // // // // // // //       // Ctrl+Y or Ctrl+Shift+Z for Redo
// // // // // // // // // //       if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'Z')) {
// // // // // // // // // //         e.preventDefault();
// // // // // // // // // //         handleRedo();
// // // // // // // // // //       }
// // // // // // // // // //       // G for Move mode
// // // // // // // // // //       if (e.key === 'g' && !e.ctrlKey) {
// // // // // // // // // //         e.preventDefault();
// // // // // // // // // //         setTransformMode('translate');
// // // // // // // // // //       }
// // // // // // // // // //       // R for Rotate mode
// // // // // // // // // //       if (e.key === 'r' && !e.ctrlKey) {
// // // // // // // // // //         e.preventDefault();
// // // // // // // // // //         setTransformMode('rotate');
// // // // // // // // // //       }
// // // // // // // // // //       // S for Scale mode
// // // // // // // // // //       if (e.key === 's' && !e.ctrlKey && !e.shiftKey) {
// // // // // // // // // //         e.preventDefault();
// // // // // // // // // //         setTransformMode('scale');
// // // // // // // // // //       }
// // // // // // // // // //       // K for Keyframe
// // // // // // // // // //       if (e.key === 'k' && !e.ctrlKey) {
// // // // // // // // // //         e.preventDefault();
// // // // // // // // // //         captureKeyframe();
// // // // // // // // // //       }
// // // // // // // // // //       // Space for Play/Pause
// // // // // // // // // //       if (e.key === ' ' && !e.ctrlKey) {
// // // // // // // // // //         e.preventDefault();
// // // // // // // // // //         setIsPlaying(!isPlaying);
// // // // // // // // // //       }
// // // // // // // // // //       // Delete for removing selected keyframe
// // // // // // // // // //       if (e.key === 'Delete' && selectedBone) {
// // // // // // // // // //         // Find keyframe at current time and delete
// // // // // // // // // //         const kfToDelete = keyframes.find(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // // //         if (kfToDelete) {
// // // // // // // // // //           deleteKeyframe(currentTime);
// // // // // // // // // //         }
// // // // // // // // // //       }
// // // // // // // // // //     };
    
// // // // // // // // // //     window.addEventListener('keydown', handleKeyDown);
// // // // // // // // // //     return () => window.removeEventListener('keydown', handleKeyDown);
// // // // // // // // // //   }, [handleUndo, handleRedo, captureKeyframe, isPlaying, selectedBone, currentTime, keyframes]);
  
// // // // // // // // // //   // Render bone hierarchy
// // // // // // // // // //   const renderBoneHierarchy = (parentName = null) => {
// // // // // // // // // //     const bones = Object.keys(boneDefinitions).filter(boneName => 
// // // // // // // // // //       boneDefinitions[boneName].parent === parentName
// // // // // // // // // //     );
    
// // // // // // // // // //     return bones.map(boneName => {
// // // // // // // // // //       const def = boneDefinitions[boneName];
      
// // // // // // // // // //       return (
// // // // // // // // // //         <group key={boneName}>
// // // // // // // // // //           <TransformableBone
// // // // // // // // // //             boneName={boneName}
// // // // // // // // // //             initialPosition={def.position}
// // // // // // // // // //             initialRotation={def.rotation}
// // // // // // // // // //             onUpdate={(pos, rot) => handleTransformUpdate(boneName, pos, rot)}
// // // // // // // // // //             onTransformStart={() => {}}
// // // // // // // // // //             onTransformEnd={handleTransformEnd}
// // // // // // // // // //             selected={selectedBone === boneName}
// // // // // // // // // //             onSelect={setSelectedBone}
// // // // // // // // // //             color={def.color}
// // // // // // // // // //             boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // // // // //             transformMode={transformMode}
// // // // // // // // // //             space={transformSpace}
// // // // // // // // // //             axisLock={axisLock}
// // // // // // // // // //             visible={boneVisibility[boneName] !== false}
// // // // // // // // // //             locked={boneLock[boneName] === true}
// // // // // // // // // //             snapEnabled={snapEnabled}
// // // // // // // // // //             snapValue={snapValue}
// // // // // // // // // //           />
// // // // // // // // // //           {renderBoneHierarchy(boneName)}
// // // // // // // // // //         </group>
// // // // // // // // // //       );
// // // // // // // // // //     });
// // // // // // // // // //   };
  
// // // // // // // // // //   // Render bone lines
// // // // // // // // // //   const renderBoneLines = () => {
// // // // // // // // // //     const lines = [];
    
// // // // // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // // // // //       const def = boneDefinitions[boneName];
// // // // // // // // // //       if (def.parent && bonesRef.current[boneName] && bonesRef.current[def.parent]) {
// // // // // // // // // //         lines.push(
// // // // // // // // // //           <Line
// // // // // // // // // //             key={`line-${boneName}`}
// // // // // // // // // //             points={[bonesRef.current[def.parent].position, bonesRef.current[boneName].position]}
// // // // // // // // // //             color="#888888"
// // // // // // // // // //             lineWidth={2}
// // // // // // // // // //           />
// // // // // // // // // //         );
// // // // // // // // // //       }
// // // // // // // // // //     });
    
// // // // // // // // // //     return lines;
// // // // // // // // // //   };
  
// // // // // // // // // //   return (
// // // // // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // // // // //       {/* Header */}
// // // // // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // // // // // // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // // // // // // //           <div className="flex items-center space-x-4">
// // // // // // // // // //             <h2 className="text-xl font-bold">Motion Editor</h2>
// // // // // // // // // //             <input
// // // // // // // // // //               type="text"
// // // // // // // // // //               value={motionName}
// // // // // // // // // //               onChange={(e) => setMotionName(e.target.value)}
// // // // // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
// // // // // // // // // //               placeholder="Motion name"
// // // // // // // // // //             />
// // // // // // // // // //           </div>
          
// // // // // // // // // //           <div className="flex space-x-2 flex-wrap gap-1">
// // // // // // // // // //             {/* Transform Mode */}
// // // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // // //               <button
// // // // // // // // // //                 onClick={() => setTransformMode('translate')}
// // // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`}
// // // // // // // // // //                 title="Move (G)"
// // // // // // // // // //               >
// // // // // // // // // //                 <Move size={14} />
// // // // // // // // // //               </button>
// // // // // // // // // //               <button
// // // // // // // // // //                 onClick={() => setTransformMode('rotate')}
// // // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`}
// // // // // // // // // //                 title="Rotate (R)"
// // // // // // // // // //               >
// // // // // // // // // //                 <RotateCw size={14} />
// // // // // // // // // //               </button>
// // // // // // // // // //               <button
// // // // // // // // // //                 onClick={() => setTransformMode('scale')}
// // // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`}
// // // // // // // // // //                 title="Scale (S)"
// // // // // // // // // //               >
// // // // // // // // // //                 <Maximize size={14} />
// // // // // // // // // //               </button>
// // // // // // // // // //             </div>
            
// // // // // // // // // //             {/* Space toggle */}
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')}
// // // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // // // // //               title="Toggle World/Local Space"
// // // // // // // // // //             >
// // // // // // // // // //               <Globe size={14} />
// // // // // // // // // //               <span>{transformSpace === 'world' ? 'World' : 'Local'}</span>
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {/* Axis Locking */}
// // // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // // //               {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (
// // // // // // // // // //                 <button
// // // // // // // // // //                   key={lock}
// // // // // // // // // //                   onClick={() => setAxisLock(lock)}
// // // // // // // // // //                   className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}
// // // // // // // // // //                   title={`Lock ${lock.toUpperCase()} axis`}
// // // // // // // // // //                 >
// // // // // // // // // //                   {lock === 'none' ? 'All' : lock.toUpperCase()}
// // // // // // // // // //                 </button>
// // // // // // // // // //               ))}
// // // // // // // // // //             </div>
            
// // // // // // // // // //             {/* Camera Lock - NEW! */}
// // // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // // //               <button
// // // // // // // // // //                 onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)}
// // // // // // // // // //                 className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`}
// // // // // // // // // //                 title="Lock Horizontal Camera Rotation (Left/Right)"
// // // // // // // // // //               >
// // // // // // // // // //                 <MoveHorizontal size={12} />
// // // // // // // // // //                 <LockIcon size={10} />
// // // // // // // // // //               </button>
// // // // // // // // // //               <button
// // // // // // // // // //                 onClick={() => setCameraLockVertical(!cameraLockVertical)}
// // // // // // // // // //                 className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`}
// // // // // // // // // //                 title="Lock Vertical Camera Rotation (Up/Down)"
// // // // // // // // // //               >
// // // // // // // // // //                 <MoveVertical size={12} />
// // // // // // // // // //                 <LockIcon size={10} />
// // // // // // // // // //               </button>
// // // // // // // // // //             </div>
            
// // // // // // // // // //             {/* Snapping */}
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={() => setSnapEnabled(!snapEnabled)}
// // // // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // // // //                 snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'
// // // // // // // // // //               }`}
// // // // // // // // // //               title="Toggle Snapping"
// // // // // // // // // //             >
// // // // // // // // // //               <Target size={14} />
// // // // // // // // // //               <span>Snap</span>
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {snapEnabled && (
// // // // // // // // // //               <select
// // // // // // // // // //                 value={snapValue}
// // // // // // // // // //                 onChange={(e) => setSnapValue(parseFloat(e.target.value))}
// // // // // // // // // //                 className="px-1 py-1 bg-gray-700 rounded text-xs"
// // // // // // // // // //                 title="Snap Value"
// // // // // // // // // //               >
// // // // // // // // // //                 <option value={0.05}>0.05</option>
// // // // // // // // // //                 <option value={0.1}>0.1</option>
// // // // // // // // // //                 <option value={0.25}>0.25</option>
// // // // // // // // // //                 <option value={0.5}>0.5</option>
// // // // // // // // // //                 <option value={1}>1</option>
// // // // // // // // // //               </select>
// // // // // // // // // //             )}
            
// // // // // // // // // //             {/* Auto Keyframe */}
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={() => setAutoKeyframe(!autoKeyframe)}
// // // // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // // // //                 autoKeyframe ? 'bg-green-600' : 'bg-gray-700'
// // // // // // // // // //               }`}
// // // // // // // // // //               title="Auto Keyframe (automatically creates keyframes when moving bones)"
// // // // // // // // // //             >
// // // // // // // // // //               <Target size={14} />
// // // // // // // // // //               <span>Auto Key</span>
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {/* Onion Skin */}
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={() => setShowOnionSkin(!showOnionSkin)}
// // // // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // // // //                 showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'
// // // // // // // // // //               }`}
// // // // // // // // // //               title="Show Ghost Frames (Onion Skin)"
// // // // // // // // // //             >
// // // // // // // // // //               <Sparkles size={14} />
// // // // // // // // // //               <span>Ghost</span>
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {/* Undo/Redo */}
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={handleUndo}
// // // // // // // // // //               disabled={!commandHistory.current.canUndo()}
// // // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // // // // //               title="Undo (Ctrl+Z)"
// // // // // // // // // //             >
// // // // // // // // // //               <Undo size={14} />
// // // // // // // // // //             </button>
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={handleRedo}
// // // // // // // // // //               disabled={!commandHistory.current.canRedo()}
// // // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // // // // //               title="Redo (Ctrl+Y)"
// // // // // // // // // //             >
// // // // // // // // // //               <Redo size={14} />
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {/* Capture */}
// // // // // // // // // //             <button
// // // // // // // // // //               id="captureBtn"
// // // // // // // // // //               onClick={captureKeyframe}
// // // // // // // // // //               className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // // // // //               title="Add Keyframe at current time (K)"
// // // // // // // // // //             >
// // // // // // // // // //               <Bone size={14} />
// // // // // // // // // //               <span>Add Key</span>
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {/* Reset */}
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={resetPose}
// // // // // // // // // //               className="px-2 py-1 bg-purple-600 rounded-lg"
// // // // // // // // // //               title="Reset to default pose"
// // // // // // // // // //             >
// // // // // // // // // //               <RotateCcw size={14} />
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {/* Preview */}
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={() => setIsPlaying(!isPlaying)}
// // // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${
// // // // // // // // // //                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
// // // // // // // // // //               }`}
// // // // // // // // // //               title="Play/Preview (Space)"
// // // // // // // // // //             >
// // // // // // // // // //               {isPlaying ? <Square size={14} /> : <Play size={14} />}
// // // // // // // // // //               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {/* Save */}
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={handleSave}
// // // // // // // // // //               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"
// // // // // // // // // //             >
// // // // // // // // // //               <Save size={14} />
// // // // // // // // // //               <span>Save</span>
// // // // // // // // // //             </button>
            
// // // // // // // // // //             {/* Close */}
// // // // // // // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">
// // // // // // // // // //               Close
// // // // // // // // // //             </button>
// // // // // // // // // //           </div>
// // // // // // // // // //         </div>
        
// // // // // // // // // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // // // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // // // // // //           <span>🦴 Selected: {selectedBone || 'None'}</span>
// // // // // // // // // //           <span>🔧 Mode: {transformMode}</span>
// // // // // // // // // //           <span>🔒 Lock: {axisLock.toUpperCase()}</span>
// // // // // // // // // //           {cameraLockHorizontal && <span className="text-yellow-400">🔒 Camera H-Locked</span>}
// // // // // // // // // //           {cameraLockVertical && <span className="text-yellow-400">🔒 Camera V-Locked</span>}
// // // // // // // // // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Key ON</span>}
// // // // // // // // // //           {snapEnabled && <span className="text-cyan-400">📐 Snap: {snapValue}</span>}
// // // // // // // // // //         </div>
// // // // // // // // // //       </div>
      
// // // // // // // // // //       {/* Main content */}
// // // // // // // // // //       <div className="flex-1 flex min-h-0">
// // // // // // // // // //         {/* 3D Viewport */}
// // // // // // // // // //         <div className="flex-1 relative">
// // // // // // // // // //           <Canvas shadows>
// // // // // // // // // //             <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// // // // // // // // // //             <CameraControls 
// // // // // // // // // //               cameraLockHorizontal={cameraLockHorizontal}
// // // // // // // // // //               cameraLockVertical={cameraLockVertical}
// // // // // // // // // //             />
            
// // // // // // // // // //             <ambientLight intensity={0.6} />
// // // // // // // // // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // // // // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
            
// // // // // // // // // //             <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
            
// // // // // // // // // //             {renderBoneLines()}
            
// // // // // // // // // //             {showOnionSkin && (
// // // // // // // // // //               <OnionSkin 
// // // // // // // // // //                 keyframes={keyframes}
// // // // // // // // // //                 currentTime={currentTime}
// // // // // // // // // //                 bonesRef={bonesRef}
// // // // // // // // // //                 boneDefinitions={boneDefinitions}
// // // // // // // // // //                 isPlaying={isPlaying}
// // // // // // // // // //                 opacity={onionSkinOpacity}
// // // // // // // // // //               />
// // // // // // // // // //             )}
            
// // // // // // // // // //             {renderBoneHierarchy()}
// // // // // // // // // //           </Canvas>
          
// // // // // // // // // //           {/* Instructions */}
// // // // // // // // // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // // // // // // // // //             <p className="font-semibold">💡 Controls:</p>
// // // // // // // // // //             <p>• Click bone → Drag gizmo → Auto-keyframe creates poses</p>
// // // // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">G</kbd> Move | <kbd className="px-1 bg-gray-700 rounded">R</kbd> Rotate | <kbd className="px-1 bg-gray-700 rounded">S</kbd> Scale</p>
// // // // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">K</kbd> Add Keyframe | <kbd className="px-1 bg-gray-700 rounded">Space</kbd> Play/Pause</p>
// // // // // // // // // //             <p>• <kbd className="px-1 bg-gray-700 rounded">Ctrl+Z</kbd> Undo | <kbd className="px-1 bg-gray-700 rounded">Ctrl+Y</kbd> Redo</p>
// // // // // // // // // //             <p className="text-yellow-400 mt-1">🔒 Camera Lock: Prevents scene from rotating while posing!</p>
// // // // // // // // // //           </div>
          
// // // // // // // // // //           {/* Transform Input Panel */}
// // // // // // // // // //           {showTransformInput && selectedBoneRef.current && (
// // // // // // // // // //             <div className="absolute top-4 right-4 w-56">
// // // // // // // // // //               <TransformInput 
// // // // // // // // // //                 bone={selectedBoneRef.current}
// // // // // // // // // //                 onUpdate={() => {
// // // // // // // // // //                   if (autoKeyframe) captureKeyframe();
// // // // // // // // // //                 }}
// // // // // // // // // //                 label={`Transform: ${selectedBone}`}
// // // // // // // // // //               />
// // // // // // // // // //             </div>
// // // // // // // // // //           )}
// // // // // // // // // //         </div>
        
// // // // // // // // // //         {/* Right Panel */}
// // // // // // // // // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // // // // // // // // //           <BonePanel
// // // // // // // // // //             bones={boneDefinitions}
// // // // // // // // // //             selectedBone={selectedBone}
// // // // // // // // // //             onSelectBone={setSelectedBone}
// // // // // // // // // //             onToggleVisibility={toggleBoneVisibility}
// // // // // // // // // //             onToggleLock={toggleBoneLock}
// // // // // // // // // //             boneVisibility={boneVisibility}
// // // // // // // // // //             boneLock={boneLock}
// // // // // // // // // //           />
          
// // // // // // // // // //           {/* Transform input toggle */}
// // // // // // // // // //           <button
// // // // // // // // // //             onClick={() => setShowTransformInput(!showTransformInput)}
// // // // // // // // // //             className="w-full mt-4 px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"
// // // // // // // // // //           >
// // // // // // // // // //             <Target size={14} />
// // // // // // // // // //             <span>{showTransformInput ? 'Hide' : 'Show'} Numeric Input</span>
// // // // // // // // // //           </button>
          
// // // // // // // // // //           {/* Onion Skin Opacity */}
// // // // // // // // // //           {showOnionSkin && (
// // // // // // // // // //             <div className="mt-4">
// // // // // // // // // //               <label className="text-xs text-gray-400 mb-1 block">Ghost Opacity</label>
// // // // // // // // // //               <input
// // // // // // // // // //                 type="range"
// // // // // // // // // //                 min="0.1"
// // // // // // // // // //                 max="0.6"
// // // // // // // // // //                 step="0.05"
// // // // // // // // // //                 value={onionSkinOpacity}
// // // // // // // // // //                 onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))}
// // // // // // // // // //                 className="w-full"
// // // // // // // // // //               />
// // // // // // // // // //             </div>
// // // // // // // // // //           )}
          
// // // // // // // // // //           {/* Keyframe list button */}
// // // // // // // // // //           <div className="mt-4">
// // // // // // // // // //             <button
// // // // // // // // // //               onClick={() => setShowKeyframeList(!showKeyframeList)}
// // // // // // // // // //               className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"
// // // // // // // // // //             >
// // // // // // // // // //               <List size={14} />
// // // // // // // // // //               <span>Show Keyframes ({keyframes.length})</span>
// // // // // // // // // //             </button>
// // // // // // // // // //           </div>
// // // // // // // // // //         </div>
// // // // // // // // // //       </div>
      
// // // // // // // // // //       {/* Keyframe List Panel */}
// // // // // // // // // //       {showKeyframeList && (
// // // // // // // // // //         <div className="absolute bottom-24 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // // // // // // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // // // // // // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // // // //             {keyframes.map((kf, idx) => (
// // // // // // // // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // // // // // // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // // // // // // // //                 <button
// // // // // // // // // //                   onClick={() => {
// // // // // // // // // //                     setCurrentTime(kf.time);
// // // // // // // // // //                     applyKeyframePose(kf.time);
// // // // // // // // // //                   }}
// // // // // // // // // //                   className="px-2 py-0.5 bg-blue-600 rounded text-xs"
// // // // // // // // // //                 >
// // // // // // // // // //                   Go
// // // // // // // // // //                 </button>
// // // // // // // // // //                 <button
// // // // // // // // // //                   onClick={() => deleteKeyframe(kf.time)}
// // // // // // // // // //                   className="px-2 py-0.5 bg-red-600 rounded text-xs"
// // // // // // // // // //                 >
// // // // // // // // // //                   Del
// // // // // // // // // //                 </button>
// // // // // // // // // //               </div>
// // // // // // // // // //             ))}
// // // // // // // // // //           </div>
// // // // // // // // // //         </div>
// // // // // // // // // //       )}
      
// // // // // // // // // //       {/* Timeline */}
// // // // // // // // // //       <Timeline
// // // // // // // // // //         duration={duration}
// // // // // // // // // //         currentTime={currentTime}
// // // // // // // // // //         keyframes={keyframes}
// // // // // // // // // //         onTimeChange={(time) => {
// // // // // // // // // //           setCurrentTime(time);
// // // // // // // // // //           if (!isPlaying) applyKeyframePose(time);
// // // // // // // // // //         }}
// // // // // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // // // // //         onDurationChange={setDuration}
// // // // // // // // // //       />
// // // // // // // // // //     </div>
// // // // // // // // // //   );
// // // // // // // // // // }




// // // // // // // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // // // // // // import { Canvas } from '@react-three/fiber';
// // // // // // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Line } from '@react-three/drei';
// // // // // // // // // // // import * as THREE from 'three';
// // // // // // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // // // // // import { 
// // // // // // // // // // //   Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
// // // // // // // // // // //   Move, RotateCw, Maximize, Lock, Unlock, Eye, EyeOff,
// // // // // // // // // // //   Grid, Globe, Undo, Redo, Target, Sparkles
// // // // // // // // // // // } from 'lucide-react';

// // // // // // // // // // // // Command history for Undo/Redo
// // // // // // // // // // // class CommandHistory {
// // // // // // // // // // //   constructor(maxSize = 50) {
// // // // // // // // // // //     this.undoStack = [];
// // // // // // // // // // //     this.redoStack = [];
// // // // // // // // // // //     this.maxSize = maxSize;
// // // // // // // // // // //   }
  
// // // // // // // // // // //   execute(command) {
// // // // // // // // // // //     command.execute();
// // // // // // // // // // //     this.undoStack.push(command);
// // // // // // // // // // //     this.redoStack = [];
// // // // // // // // // // //     if (this.undoStack.length > this.maxSize) {
// // // // // // // // // // //       this.undoStack.shift();
// // // // // // // // // // //     }
// // // // // // // // // // //   }
  
// // // // // // // // // // //   undo() {
// // // // // // // // // // //     const command = this.undoStack.pop();
// // // // // // // // // // //     if (command) {
// // // // // // // // // // //       command.undo();
// // // // // // // // // // //       this.redoStack.push(command);
// // // // // // // // // // //     }
// // // // // // // // // // //   }
  
// // // // // // // // // // //   redo() {
// // // // // // // // // // //     const command = this.redoStack.pop();
// // // // // // // // // // //     if (command) {
// // // // // // // // // // //       command.execute();
// // // // // // // // // // //       this.undoStack.push(command);
// // // // // // // // // // //     }
// // // // // // // // // // //   }
  
// // // // // // // // // // //   canUndo() { return this.undoStack.length > 0; }
// // // // // // // // // // //   canRedo() { return this.redoStack.length > 0; }
// // // // // // // // // // // }

// // // // // // // // // // // // Transform command for Undo/Redo
// // // // // // // // // // // class TransformCommand {
// // // // // // // // // // //   constructor(bone, oldPosition, oldRotation, newPosition, newRotation, onUpdate) {
// // // // // // // // // // //     this.bone = bone;
// // // // // // // // // // //     this.oldPosition = oldPosition.clone();
// // // // // // // // // // //     this.oldRotation = oldRotation.clone();
// // // // // // // // // // //     this.newPosition = newPosition.clone();
// // // // // // // // // // //     this.newRotation = newRotation.clone();
// // // // // // // // // // //     this.onUpdate = onUpdate;
// // // // // // // // // // //   }
  
// // // // // // // // // // //   execute() {
// // // // // // // // // // //     this.bone.position.copy(this.newPosition);
// // // // // // // // // // //     this.bone.rotation.copy(this.newRotation);
// // // // // // // // // // //     if (this.onUpdate) this.onUpdate(this.bone.name, this.newPosition, this.newRotation);
// // // // // // // // // // //   }
  
// // // // // // // // // // //   undo() {
// // // // // // // // // // //     this.bone.position.copy(this.oldPosition);
// // // // // // // // // // //     this.bone.rotation.copy(this.oldRotation);
// // // // // // // // // // //     if (this.onUpdate) this.onUpdate(this.bone.name, this.oldPosition, this.oldRotation);
// // // // // // // // // // //   }
// // // // // // // // // // // }

// // // // // // // // // // // // TransformableBone with all features
// // // // // // // // // // // function TransformableBone({ 
// // // // // // // // // // //   boneName, initialPosition, initialRotation, onUpdate, selected, onSelect, 
// // // // // // // // // // //   color, boneRef, transformMode, space, axisLock, visible, locked,
// // // // // // // // // // //   onTransformStart, onTransformEnd 
// // // // // // // // // // // }) {
// // // // // // // // // // //   const groupRef = useRef(null);
// // // // // // // // // // //   const [transformControl, setTransformControl] = useState(null);
// // // // // // // // // // //   const [isDragging, setIsDragging] = useState(false);
// // // // // // // // // // //   const startPositionRef = useRef(null);
// // // // // // // // // // //   const startRotationRef = useRef(null);
  
// // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // //     if (groupRef.current && boneRef) {
// // // // // // // // // // //       boneRef(groupRef.current);
// // // // // // // // // // //     }
// // // // // // // // // // //   }, [boneRef]);
  
// // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // //     if (groupRef.current) {
// // // // // // // // // // //       groupRef.current.position.set(initialPosition[0], initialPosition[1], initialPosition[2]);
// // // // // // // // // // //       groupRef.current.rotation.set(initialRotation[0], initialRotation[1], initialRotation[2]);
// // // // // // // // // // //     }
// // // // // // // // // // //   }, []);
  
// // // // // // // // // // //   // Handle transform start - store initial state for undo
// // // // // // // // // // //   const handleTransformStart = useCallback(() => {
// // // // // // // // // // //     if (groupRef.current) {
// // // // // // // // // // //       startPositionRef.current = groupRef.current.position.clone();
// // // // // // // // // // //       startRotationRef.current = groupRef.current.rotation.clone();
// // // // // // // // // // //       setIsDragging(true);
// // // // // // // // // // //       if (onTransformStart) onTransformStart(boneName);
// // // // // // // // // // //     }
// // // // // // // // // // //   }, [boneName, onTransformStart]);
  
// // // // // // // // // // //   // Handle transform change - continuous updates
// // // // // // // // // // //   const handleTransformChange = useCallback(() => {
// // // // // // // // // // //     if (groupRef.current && onUpdate && isDragging) {
// // // // // // // // // // //       onUpdate(groupRef.current.position.clone(), groupRef.current.rotation.clone());
// // // // // // // // // // //     }
// // // // // // // // // // //   }, [onUpdate, isDragging]);
  
// // // // // // // // // // //   // Handle transform end - create undo command
// // // // // // // // // // //   const handleTransformEnd = useCallback(() => {
// // // // // // // // // // //     if (groupRef.current && startPositionRef.current && onTransformEnd) {
// // // // // // // // // // //       onTransformEnd(boneName, startPositionRef.current, startRotationRef.current, 
// // // // // // // // // // //         groupRef.current.position.clone(), groupRef.current.rotation.clone());
// // // // // // // // // // //     }
// // // // // // // // // // //     setIsDragging(false);
// // // // // // // // // // //   }, [boneName, onTransformEnd]);
  
// // // // // // // // // // //   // Apply axis locking by modifying transform controls props
// // // // // // // // // // //   const getAxisVisibility = () => {
// // // // // // // // // // //     switch(axisLock) {
// // // // // // // // // // //       case 'x': return { showX: true, showY: false, showZ: false };
// // // // // // // // // // //       case 'y': return { showX: false, showY: true, showZ: false };
// // // // // // // // // // //       case 'z': return { showX: false, showY: false, showZ: true };
// // // // // // // // // // //       case 'xy': return { showX: true, showY: true, showZ: false };
// // // // // // // // // // //       case 'xz': return { showX: true, showY: false, showZ: true };
// // // // // // // // // // //       case 'yz': return { showX: false, showY: true, showZ: true };
// // // // // // // // // // //       default: return { showX: true, showY: true, showZ: true };
// // // // // // // // // // //     }
// // // // // // // // // // //   };
  
// // // // // // // // // // //   if (!visible) return null;
  
// // // // // // // // // // //   return (
// // // // // // // // // // //     <>
// // // // // // // // // // //       <group ref={groupRef}>
// // // // // // // // // // //         {/* Visual representation with selection highlighting */}
// // // // // // // // // // //         <mesh 
// // // // // // // // // // //           onClick={(e) => { e.stopPropagation(); if (!locked) onSelect(boneName); }}
// // // // // // // // // // //           onPointerOver={(e) => { if (!selected) document.body.style.cursor = 'pointer'; }}
// // // // // // // // // // //           onPointerOut={() => { document.body.style.cursor = 'default'; }}
// // // // // // // // // // //         >
// // // // // // // // // // //           <sphereGeometry args={[0.15, 32, 32]} />
// // // // // // // // // // //           <meshStandardMaterial 
// // // // // // // // // // //             color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
// // // // // // // // // // //             emissive={selected ? '#ff0000' : '#000000'}
// // // // // // // // // // //             emissiveIntensity={selected ? 0.3 : 0}
// // // // // // // // // // //             roughness={0.3}
// // // // // // // // // // //             metalness={0.1}
// // // // // // // // // // //             transparent={locked}
// // // // // // // // // // //             opacity={locked ? 0.5 : 1}
// // // // // // // // // // //           />
// // // // // // // // // // //         </mesh>
        
// // // // // // // // // // //         {/* Selection ring */}
// // // // // // // // // // //         {selected && !locked && (
// // // // // // // // // // //           <mesh>
// // // // // // // // // // //             <ringGeometry args={[0.18, 0.22, 32]} />
// // // // // // // // // // //             <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
// // // // // // // // // // //           </mesh>
// // // // // // // // // // //         )}
// // // // // // // // // // //       </group>
      
// // // // // // // // // // //       {/* Transform controls - only if selected and not locked */}
// // // // // // // // // // //       {selected && !locked && groupRef.current && (
// // // // // // // // // // //         <TransformControls
// // // // // // // // // // //           ref={setTransformControl}
// // // // // // // // // // //           object={groupRef.current}
// // // // // // // // // // //           mode={transformMode}
// // // // // // // // // // //           space={space === 'world' ? 'world' : 'local'}
// // // // // // // // // // //           size={0.8}
// // // // // // // // // // //           {...getAxisVisibility()}
// // // // // // // // // // //           onMouseDown={handleTransformStart}
// // // // // // // // // // //           onObjectChange={handleTransformChange}
// // // // // // // // // // //           onMouseUp={handleTransformEnd}
// // // // // // // // // // //         />
// // // // // // // // // // //       )}
// // // // // // // // // // //     </>
// // // // // // // // // // //   );
// // // // // // // // // // // }

// // // // // // // // // // // // Bone visibility/hierarchy panel
// // // // // // // // // // // function BonePanel({ bones, selectedBone, onSelectBone, onToggleVisibility, onToggleLock, boneVisibility, boneLock }) {
// // // // // // // // // // //   return (
// // // // // // // // // // //     <div className="bg-gray-800 rounded-lg p-3">
// // // // // // // // // // //       <h3 className="text-sm font-semibold mb-2">Bone Hierarchy</h3>
// // // // // // // // // // //       <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // // // // //         {Object.keys(bones).map(boneName => {
// // // // // // // // // // //           const def = bones[boneName];
// // // // // // // // // // //           const isVisible = boneVisibility[boneName] !== false;
// // // // // // // // // // //           const isLocked = boneLock[boneName] === true;
          
// // // // // // // // // // //           return (
// // // // // // // // // // //             <div 
// // // // // // // // // // //               key={boneName}
// // // // // // // // // // //               className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${
// // // // // // // // // // //                 selectedBone === boneName ? 'bg-blue-600' : ''
// // // // // // // // // // //               }`}
// // // // // // // // // // //               onClick={() => onSelectBone(boneName)}
// // // // // // // // // // //               style={{ marginLeft: def.parent ? '20px' : '0px' }}
// // // // // // // // // // //             >
// // // // // // // // // // //               <div className="flex items-center space-x-2">
// // // // // // // // // // //                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: def.color }} />
// // // // // // // // // // //                 <span className="text-xs">{boneName}</span>
// // // // // // // // // // //               </div>
// // // // // // // // // // //               <div className="flex space-x-1">
// // // // // // // // // // //                 <button
// // // // // // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleVisibility(boneName); }}
// // // // // // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // // // // // //                 >
// // // // // // // // // // //                   {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
// // // // // // // // // // //                 </button>
// // // // // // // // // // //                 <button
// // // // // // // // // // //                   onClick={(e) => { e.stopPropagation(); onToggleLock(boneName); }}
// // // // // // // // // // //                   className="p-0.5 hover:bg-gray-600 rounded"
// // // // // // // // // // //                 >
// // // // // // // // // // //                   {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
// // // // // // // // // // //                 </button>
// // // // // // // // // // //               </div>
// // // // // // // // // // //             </div>
// // // // // // // // // // //           );
// // // // // // // // // // //         })}
// // // // // // // // // // //       </div>
// // // // // // // // // // //     </div>
// // // // // // // // // // //   );
// // // // // // // // // // // }

// // // // // // // // // // // // Onion skin / ghost frames
// // // // // // // // // // // function OnionSkin({ keyframes, currentTime, bonesRef, boneDefinitions, isPlaying }) {
// // // // // // // // // // //   const [ghostFrames, setGhostFrames] = useState([]);
  
// // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // //     if (!isPlaying && keyframes.length > 0) {
// // // // // // // // // // //       // Find previous and next keyframes
// // // // // // // // // // //       let prevKf = null;
// // // // // // // // // // //       let nextKf = null;
      
// // // // // // // // // // //       for (let i = 0; i < keyframes.length; i++) {
// // // // // // // // // // //         if (keyframes[i].time < currentTime) prevKf = keyframes[i];
// // // // // // // // // // //         if (keyframes[i].time > currentTime && !nextKf) nextKf = keyframes[i];
// // // // // // // // // // //       }
      
// // // // // // // // // // //       const ghosts = [];
// // // // // // // // // // //       if (prevKf) ghosts.push({ keyframe: prevKf, opacity: 0.3, label: 'Previous' });
// // // // // // // // // // //       if (nextKf) ghosts.push({ keyframe: nextKf, opacity: 0.2, label: 'Next' });
      
// // // // // // // // // // //       setGhostFrames(ghosts);
// // // // // // // // // // //     } else {
// // // // // // // // // // //       setGhostFrames([]);
// // // // // // // // // // //     }
// // // // // // // // // // //   }, [currentTime, keyframes, isPlaying]);
  
// // // // // // // // // // //   if (ghostFrames.length === 0) return null;
  
// // // // // // // // // // //   return (
// // // // // // // // // // //     <>
// // // // // // // // // // //       {ghostFrames.map((ghost, idx) => (
// // // // // // // // // // //         <group key={idx} position={[0, 0, 0]}>
// // // // // // // // // // //           {Object.keys(boneDefinitions).map(boneName => {
// // // // // // // // // // //             const ghostBone = ghost.keyframe.bones[boneName];
// // // // // // // // // // //             if (!ghostBone) return null;
            
// // // // // // // // // // //             return (
// // // // // // // // // // //               <mesh
// // // // // // // // // // //                 key={`ghost-${idx}-${boneName}`}
// // // // // // // // // // //                 position={[ghostBone.position.x, ghostBone.position.y, ghostBone.position.z]}
// // // // // // // // // // //                 rotation={[ghostBone.rotation.x, ghostBone.rotation.y, ghostBone.rotation.z]}
// // // // // // // // // // //               >
// // // // // // // // // // //                 <sphereGeometry args={[0.1, 16, 16]} />
// // // // // // // // // // //                 <meshStandardMaterial 
// // // // // // // // // // //                   color="#888888" 
// // // // // // // // // // //                   transparent 
// // // // // // // // // // //                   opacity={ghost.opacity}
// // // // // // // // // // //                   emissive="#444444"
// // // // // // // // // // //                 />
// // // // // // // // // // //               </mesh>
// // // // // // // // // // //             );
// // // // // // // // // // //           })}
// // // // // // // // // // //         </group>
// // // // // // // // // // //       ))}
// // // // // // // // // // //     </>
// // // // // // // // // // //   );
// // // // // // // // // // // }

// // // // // // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // // // // // //   const [autoKeyframe, setAutoKeyframe] = useState(true);
// // // // // // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // // // // // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // // // // // // // // //   const [transformMode, setTransformMode] = useState('translate');
// // // // // // // // // // //   const [transformSpace, setTransformSpace] = useState('world');
// // // // // // // // // // //   const [axisLock, setAxisLock] = useState('none');
// // // // // // // // // // //   const [boneVisibility, setBoneVisibility] = useState({});
// // // // // // // // // // //   const [boneLock, setBoneLock] = useState({});
// // // // // // // // // // //   const [showOnionSkin, setShowOnionSkin] = useState(true);
  
// // // // // // // // // // //   const animationRef = useRef();
// // // // // // // // // // //   const bonesRef = useRef({});
// // // // // // // // // // //   const lastKeyframeTimeRef = useRef(0);
// // // // // // // // // // //   const initialPoseRef = useRef(null);
// // // // // // // // // // //   const commandHistory = useRef(new CommandHistory());
  
// // // // // // // // // // //   // Bone definitions
// // // // // // // // // // //   const boneDefinitions = {
// // // // // // // // // // //     torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: null, color: '#ffaa44' },
// // // // // // // // // // //     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
// // // // // // // // // // //     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // //     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // //     leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // //     rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Auto-keyframing - called when transform changes
// // // // // // // // // // //   const handleTransformUpdate = useCallback((boneName, position, rotation) => {
// // // // // // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // // // // // //     const bone = bonesRef.current[boneName];
// // // // // // // // // // //     bone.position.copy(position);
// // // // // // // // // // //     bone.rotation.copy(rotation);
    
// // // // // // // // // // //     // Auto-create keyframe if enabled
// // // // // // // // // // //     if (autoKeyframe) {
// // // // // // // // // // //       const now = Date.now();
// // // // // // // // // // //       if (now - lastKeyframeTimeRef.current > 100) { // Throttle to 10fps max
// // // // // // // // // // //         lastKeyframeTimeRef.current = now;
// // // // // // // // // // //         captureKeyframe();
// // // // // // // // // // //       }
// // // // // // // // // // //     }
// // // // // // // // // // //   }, [autoKeyframe]);
  
// // // // // // // // // // //   // Capture keyframe
// // // // // // // // // // //   const captureKeyframe = useCallback(() => {
// // // // // // // // // // //     if (!bonesRef.current) return;
    
// // // // // // // // // // //     const newKeyframe = {
// // // // // // // // // // //       time: currentTime,
// // // // // // // // // // //       bones: {}
// // // // // // // // // // //     };
    
// // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // //       if (boneVisibility[boneName] !== false) {
// // // // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // // // //         if (bone) {
// // // // // // // // // // //           newKeyframe.bones[boneName] = {
// // // // // // // // // // //             position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
// // // // // // // // // // //             rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z }
// // // // // // // // // // //           };
// // // // // // // // // // //         }
// // // // // // // // // // //       }
// // // // // // // // // // //     });
    
// // // // // // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // // // //     let newKeyframes;
// // // // // // // // // // //     if (existingIndex !== -1) {
// // // // // // // // // // //       newKeyframes = [...keyframes];
// // // // // // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // // // // // //     } else {
// // // // // // // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // // // // // // //     }
    
// // // // // // // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // // // // // // //     setKeyframes(newKeyframes);
    
// // // // // // // // // // //     // Visual feedback
// // // // // // // // // // //     const btn = document.getElementById('captureBtn');
// // // // // // // // // // //     if (btn) {
// // // // // // // // // // //       btn.classList.add('bg-green-600');
// // // // // // // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // // // // // // //     }
// // // // // // // // // // //   }, [currentTime, keyframes, boneVisibility]);
  
// // // // // // // // // // //   // Handle transform end - create undo command
// // // // // // // // // // //   const handleTransformEnd = useCallback((boneName, oldPos, oldRot, newPos, newRot) => {
// // // // // // // // // // //     const command = new TransformCommand(
// // // // // // // // // // //       bonesRef.current[boneName],
// // // // // // // // // // //       oldPos, oldRot, newPos, newRot,
// // // // // // // // // // //       handleTransformUpdate
// // // // // // // // // // //     );
// // // // // // // // // // //     commandHistory.current.execute(command);
// // // // // // // // // // //   }, [handleTransformUpdate]);
  
// // // // // // // // // // //   // Undo/Redo
// // // // // // // // // // //   const handleUndo = () => {
// // // // // // // // // // //     commandHistory.current.undo();
// // // // // // // // // // //     // Refresh view
// // // // // // // // // // //     if (selectedBone && bonesRef.current[selectedBone]) {
// // // // // // // // // // //       const bone = bonesRef.current[selectedBone];
// // // // // // // // // // //       console.log('Undo applied');
// // // // // // // // // // //     }
// // // // // // // // // // //   };
  
// // // // // // // // // // //   const handleRedo = () => {
// // // // // // // // // // //     commandHistory.current.redo();
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Apply keyframe pose with interpolation
// // // // // // // // // // //   const applyKeyframePose = useCallback((time) => {
// // // // // // // // // // //     if (keyframes.length === 0 || !bonesRef.current) return;
    
// // // // // // // // // // //     let prevKf = null;
// // // // // // // // // // //     let nextKf = null;
    
// // // // // // // // // // //     for (let i = 0; i < keyframes.length; i++) {
// // // // // // // // // // //       if (keyframes[i].time <= time) prevKf = keyframes[i];
// // // // // // // // // // //       if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
// // // // // // // // // // //     }
    
// // // // // // // // // // //     if (!prevKf) prevKf = keyframes[0];
// // // // // // // // // // //     if (!nextKf) nextKf = keyframes[keyframes.length - 1];
    
// // // // // // // // // // //     let t = 0;
// // // // // // // // // // //     if (prevKf.time !== nextKf.time) {
// // // // // // // // // // //       t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// // // // // // // // // // //     }
    
// // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // //       if (boneLock[boneName]) return;
      
// // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // //       const prevBone = prevKf.bones[boneName];
// // // // // // // // // // //       const nextBone = nextKf.bones[boneName];
      
// // // // // // // // // // //       if (prevBone && nextBone && bone && boneVisibility[boneName] !== false) {
// // // // // // // // // // //         bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
// // // // // // // // // // //         bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
// // // // // // // // // // //         bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
        
// // // // // // // // // // //         bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
// // // // // // // // // // //         bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
// // // // // // // // // // //         bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
// // // // // // // // // // //       }
// // // // // // // // // // //     });
// // // // // // // // // // //   }, [keyframes, boneLock, boneVisibility]);
  
// // // // // // // // // // //   // Preview animation
// // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // // // // // // //       const startTime = performance.now() / 1000;
      
// // // // // // // // // // //       const animate = () => {
// // // // // // // // // // //         const now = performance.now() / 1000;
// // // // // // // // // // //         const elapsed = now - startTime;
// // // // // // // // // // //         let animTime = elapsed % duration;
// // // // // // // // // // //         setCurrentTime(animTime);
// // // // // // // // // // //         applyKeyframePose(animTime);
        
// // // // // // // // // // //         if (isPlaying) {
// // // // // // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // // // // // //         }
// // // // // // // // // // //       };
      
// // // // // // // // // // //       animate();
// // // // // // // // // // //       return () => {
// // // // // // // // // // //         if (animationRef.current) cancelAnimationFrame(animationRef.current);
// // // // // // // // // // //       };
// // // // // // // // // // //     }
// // // // // // // // // // //   }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
// // // // // // // // // // //   // Reset pose
// // // // // // // // // // //   const resetPose = () => {
// // // // // // // // // // //     if (initialPoseRef.current) {
// // // // // // // // // // //       Object.keys(initialPoseRef.current).forEach(boneName => {
// // // // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // // // //         const pose = initialPoseRef.current[boneName];
// // // // // // // // // // //         if (bone && pose) {
// // // // // // // // // // //           bone.position.copy(pose.position);
// // // // // // // // // // //           bone.rotation.copy(pose.rotation);
// // // // // // // // // // //         }
// // // // // // // // // // //       });
// // // // // // // // // // //     }
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Convert to animation data
// // // // // // // // // // //   const convertToAnimationData = () => {
// // // // // // // // // // //     const animationData = {
// // // // // // // // // // //       name: motionName,
// // // // // // // // // // //       duration: duration,
// // // // // // // // // // //       loop: false,
// // // // // // // // // // //       bones: {}
// // // // // // // // // // //     };
    
// // // // // // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // // // // // //       animationData.bones[boneName] = {
// // // // // // // // // // //         rotation_z: [], rotation_x: [], rotation_y: [],
// // // // // // // // // // //         position_x: [], position_y: [], position_z: []
// // // // // // // // // // //       };
      
// // // // // // // // // // //       keyframes.forEach(kf => {
// // // // // // // // // // //         const boneData = kf.bones[boneName];
// // // // // // // // // // //         if (boneData) {
// // // // // // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // // // // //         }
// // // // // // // // // // //       });
// // // // // // // // // // //     });
    
// // // // // // // // // // //     return animationData;
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Save motion
// // // // // // // // // // //   const handleSave = () => {
// // // // // // // // // // //     if (keyframes.length === 0) {
// // // // // // // // // // //       alert('Please add at least one keyframe before saving');
// // // // // // // // // // //       return;
// // // // // // // // // // //     }
    
// // // // // // // // // // //     const animationData = convertToAnimationData();
// // // // // // // // // // //     onSave({
// // // // // // // // // // //       name: motionName,
// // // // // // // // // // //       duration: duration,
// // // // // // // // // // //       loop: false,
// // // // // // // // // // //       animation_data: animationData
// // // // // // // // // // //     });
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Delete keyframe
// // // // // // // // // // //   const deleteKeyframe = (time) => {
// // // // // // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Toggle bone visibility
// // // // // // // // // // //   const toggleBoneVisibility = (boneName) => {
// // // // // // // // // // //     setBoneVisibility(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Toggle bone lock
// // // // // // // // // // //   const toggleBoneLock = (boneName) => {
// // // // // // // // // // //     setBoneLock(prev => ({ ...prev, [boneName]: !prev[boneName] }));
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Render bone hierarchy
// // // // // // // // // // //   const renderBoneHierarchy = (parentName = null) => {
// // // // // // // // // // //     const bones = Object.keys(boneDefinitions).filter(boneName => 
// // // // // // // // // // //       boneDefinitions[boneName].parent === parentName
// // // // // // // // // // //     );
    
// // // // // // // // // // //     return bones.map(boneName => {
// // // // // // // // // // //       const def = boneDefinitions[boneName];
      
// // // // // // // // // // //       return (
// // // // // // // // // // //         <group key={boneName}>
// // // // // // // // // // //           <TransformableBone
// // // // // // // // // // //             boneName={boneName}
// // // // // // // // // // //             initialPosition={def.position}
// // // // // // // // // // //             initialRotation={def.rotation}
// // // // // // // // // // //             onUpdate={(pos, rot) => handleTransformUpdate(boneName, pos, rot)}
// // // // // // // // // // //             onTransformStart={() => {}}
// // // // // // // // // // //             onTransformEnd={handleTransformEnd}
// // // // // // // // // // //             selected={selectedBone === boneName}
// // // // // // // // // // //             onSelect={setSelectedBone}
// // // // // // // // // // //             color={def.color}
// // // // // // // // // // //             boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // // // // // //             transformMode={transformMode}
// // // // // // // // // // //             space={transformSpace}
// // // // // // // // // // //             axisLock={axisLock}
// // // // // // // // // // //             visible={boneVisibility[boneName] !== false}
// // // // // // // // // // //             locked={boneLock[boneName] === true}
// // // // // // // // // // //           />
// // // // // // // // // // //           {renderBoneHierarchy(boneName)}
// // // // // // // // // // //         </group>
// // // // // // // // // // //       );
// // // // // // // // // // //     });
// // // // // // // // // // //   };
  
// // // // // // // // // // //   // Render bone lines
// // // // // // // // // // //   const renderBoneLines = () => {
// // // // // // // // // // //     const lines = [];
    
// // // // // // // // // // //     Object.keys(boneDefinitions).forEach(boneName => {
// // // // // // // // // // //       const def = boneDefinitions[boneName];
// // // // // // // // // // //       if (def.parent && bonesRef.current[boneName] && bonesRef.current[def.parent]) {
// // // // // // // // // // //         lines.push(
// // // // // // // // // // //           <Line
// // // // // // // // // // //             key={`line-${boneName}`}
// // // // // // // // // // //             points={[bonesRef.current[def.parent].position, bonesRef.current[boneName].position]}
// // // // // // // // // // //             color="#888888"
// // // // // // // // // // //             lineWidth={2}
// // // // // // // // // // //           />
// // // // // // // // // // //         );
// // // // // // // // // // //       }
// // // // // // // // // // //     });
    
// // // // // // // // // // //     return lines;
// // // // // // // // // // //   };
  
// // // // // // // // // // //   return (
// // // // // // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // // // // // //       {/* Header */}
// // // // // // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
// // // // // // // // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // // // // // // // //           <div className="flex items-center space-x-4">
// // // // // // // // // // //             <h2 className="text-xl font-bold">Motion Editor</h2>
// // // // // // // // // // //             <input
// // // // // // // // // // //               type="text"
// // // // // // // // // // //               value={motionName}
// // // // // // // // // // //               onChange={(e) => setMotionName(e.target.value)}
// // // // // // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
// // // // // // // // // // //               placeholder="Motion name"
// // // // // // // // // // //             />
// // // // // // // // // // //           </div>
          
// // // // // // // // // // //           <div className="flex space-x-2 flex-wrap gap-1">
// // // // // // // // // // //             {/* Transform Mode */}
// // // // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // // // //               <button
// // // // // // // // // // //                 onClick={() => setTransformMode('translate')}
// // // // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`}
// // // // // // // // // // //                 title="Move (G)"
// // // // // // // // // // //               >
// // // // // // // // // // //                 <Move size={14} />
// // // // // // // // // // //               </button>
// // // // // // // // // // //               <button
// // // // // // // // // // //                 onClick={() => setTransformMode('rotate')}
// // // // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`}
// // // // // // // // // // //                 title="Rotate (R)"
// // // // // // // // // // //               >
// // // // // // // // // // //                 <RotateCw size={14} />
// // // // // // // // // // //               </button>
// // // // // // // // // // //               <button
// // // // // // // // // // //                 onClick={() => setTransformMode('scale')}
// // // // // // // // // // //                 className={`px-2 py-1 rounded ${transformMode === 'scale' ? 'bg-blue-600' : ''}`}
// // // // // // // // // // //                 title="Scale (S)"
// // // // // // // // // // //               >
// // // // // // // // // // //                 <Maximize size={14} />
// // // // // // // // // // //               </button>
// // // // // // // // // // //             </div>
            
// // // // // // // // // // //             {/* Space toggle */}
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')}
// // // // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // // // // // //               title="Toggle World/Local Space"
// // // // // // // // // // //             >
// // // // // // // // // // //               <Globe size={14} />
// // // // // // // // // // //               <span>{transformSpace === 'world' ? 'World' : 'Local'}</span>
// // // // // // // // // // //             </button>
            
// // // // // // // // // // //             {/* Axis Locking */}
// // // // // // // // // // //             <div className="flex bg-gray-700 rounded-lg p-1">
// // // // // // // // // // //               {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (
// // // // // // // // // // //                 <button
// // // // // // // // // // //                   key={lock}
// // // // // // // // // // //                   onClick={() => setAxisLock(lock)}
// // // // // // // // // // //                   className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}
// // // // // // // // // // //                   title={`Lock ${lock.toUpperCase()}`}
// // // // // // // // // // //                 >
// // // // // // // // // // //                   {lock === 'none' ? 'All' : lock.toUpperCase()}
// // // // // // // // // // //                 </button>
// // // // // // // // // // //               ))}
// // // // // // // // // // //             </div>
            
// // // // // // // // // // //             {/* Auto Keyframe */}
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={() => setAutoKeyframe(!autoKeyframe)}
// // // // // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // // // // //                 autoKeyframe ? 'bg-green-600' : 'bg-gray-700'
// // // // // // // // // // //               }`}
// // // // // // // // // // //             >
// // // // // // // // // // //               <Target size={14} />
// // // // // // // // // // //               <span>Auto Key</span>
// // // // // // // // // // //             </button>
            
// // // // // // // // // // //             {/* Onion Skin */}
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={() => setShowOnionSkin(!showOnionSkin)}
// // // // // // // // // // //               className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${
// // // // // // // // // // //                 showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'
// // // // // // // // // // //               }`}
// // // // // // // // // // //             >
// // // // // // // // // // //               <Sparkles size={14} />
// // // // // // // // // // //               <span>Ghost</span>
// // // // // // // // // // //             </button>
            
// // // // // // // // // // //             {/* Undo/Redo */}
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={handleUndo}
// // // // // // // // // // //               disabled={!commandHistory.current.canUndo()}
// // // // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // // // // // //               title="Undo (Ctrl+Z)"
// // // // // // // // // // //             >
// // // // // // // // // // //               <Undo size={14} />
// // // // // // // // // // //             </button>
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={handleRedo}
// // // // // // // // // // //               disabled={!commandHistory.current.canRedo()}
// // // // // // // // // // //               className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50"
// // // // // // // // // // //               title="Redo (Ctrl+Y)"
// // // // // // // // // // //             >
// // // // // // // // // // //               <Redo size={14} />
// // // // // // // // // // //             </button>
            
// // // // // // // // // // //             {/* Capture */}
// // // // // // // // // // //             <button
// // // // // // // // // // //               id="captureBtn"
// // // // // // // // // // //               onClick={captureKeyframe}
// // // // // // // // // // //               className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs"
// // // // // // // // // // //             >
// // // // // // // // // // //               <Bone size={14} />
// // // // // // // // // // //               <span>Add Key</span>
// // // // // // // // // // //             </button>
            
// // // // // // // // // // //             {/* Reset */}
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={resetPose}
// // // // // // // // // // //               className="px-2 py-1 bg-purple-600 rounded-lg"
// // // // // // // // // // //             >
// // // // // // // // // // //               <RotateCcw size={14} />
// // // // // // // // // // //             </button>
            
// // // // // // // // // // //             {/* Preview */}
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={() => setIsPlaying(!isPlaying)}
// // // // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${
// // // // // // // // // // //                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
// // // // // // // // // // //               }`}
// // // // // // // // // // //             >
// // // // // // // // // // //               {isPlaying ? <Square size={14} /> : <Play size={14} />}
// // // // // // // // // // //               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
// // // // // // // // // // //             </button>
            
// // // // // // // // // // //             {/* Save */}
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={handleSave}
// // // // // // // // // // //               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"
// // // // // // // // // // //             >
// // // // // // // // // // //               <Save size={14} />
// // // // // // // // // // //               <span>Save</span>
// // // // // // // // // // //             </button>
            
// // // // // // // // // // //             {/* Close */}
// // // // // // // // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">
// // // // // // // // // // //               Close
// // // // // // // // // // //             </button>
// // // // // // // // // // //           </div>
// // // // // // // // // // //         </div>
        
// // // // // // // // // // //         <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // // // // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // // // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // // // // // // //           <span>🦴 Selected: {selectedBone || 'None'}</span>
// // // // // // // // // // //           <span>🔧 Mode: {transformMode}</span>
// // // // // // // // // // //           <span>🔒 Lock: {axisLock.toUpperCase()}</span>
// // // // // // // // // // //           {autoKeyframe && <span className="text-green-400">⚡ Auto-Keyframe ON</span>}
// // // // // // // // // // //         </div>
// // // // // // // // // // //       </div>
      
// // // // // // // // // // //       {/* Main content */}
// // // // // // // // // // //       <div className="flex-1 flex min-h-0">
// // // // // // // // // // //         {/* 3D Viewport */}
// // // // // // // // // // //         <div className="flex-1 relative">
// // // // // // // // // // //           <Canvas shadows>
// // // // // // // // // // //             <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// // // // // // // // // // //             <OrbitControls enablePan enableZoom enableRotate />
            
// // // // // // // // // // //             <ambientLight intensity={0.6} />
// // // // // // // // // // //             <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // // // // // //             <pointLight position={[-2, 3, 4]} intensity={0.5} />
            
// // // // // // // // // // //             <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
            
// // // // // // // // // // //             {renderBoneLines()}
            
// // // // // // // // // // //             {showOnionSkin && (
// // // // // // // // // // //               <OnionSkin 
// // // // // // // // // // //                 keyframes={keyframes}
// // // // // // // // // // //                 currentTime={currentTime}
// // // // // // // // // // //                 bonesRef={bonesRef}
// // // // // // // // // // //                 boneDefinitions={boneDefinitions}
// // // // // // // // // // //                 isPlaying={isPlaying}
// // // // // // // // // // //               />
// // // // // // // // // // //             )}
            
// // // // // // // // // // //             {renderBoneHierarchy()}
// // // // // // // // // // //           </Canvas>
          
// // // // // // // // // // //           {/* Instructions */}
// // // // // // // // // // //           <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs">
// // // // // // // // // // //             <p>💡 Controls: Click bone → Drag gizmo → Auto-keyframe creates poses</p>
// // // // // // // // // // //             <p>⌨️ G=Move, R=Rotate, S=Scale, Ctrl+Z=Undo</p>
// // // // // // // // // // //           </div>
// // // // // // // // // // //         </div>
        
// // // // // // // // // // //         {/* Right Panel - Bone Hierarchy */}
// // // // // // // // // // //         <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto">
// // // // // // // // // // //           <BonePanel
// // // // // // // // // // //             bones={boneDefinitions}
// // // // // // // // // // //             selectedBone={selectedBone}
// // // // // // // // // // //             onSelectBone={setSelectedBone}
// // // // // // // // // // //             onToggleVisibility={toggleBoneVisibility}
// // // // // // // // // // //             onToggleLock={toggleBoneLock}
// // // // // // // // // // //             boneVisibility={boneVisibility}
// // // // // // // // // // //             boneLock={boneLock}
// // // // // // // // // // //           />
          
// // // // // // // // // // //           {/* Keyframe quick list */}
// // // // // // // // // // //           <div className="mt-4">
// // // // // // // // // // //             <button
// // // // // // // // // // //               onClick={() => setShowKeyframeList(!showKeyframeList)}
// // // // // // // // // // //               className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2"
// // // // // // // // // // //             >
// // // // // // // // // // //               <List size={14} />
// // // // // // // // // // //               <span>Show Keyframes ({keyframes.length})</span>
// // // // // // // // // // //             </button>
// // // // // // // // // // //           </div>
// // // // // // // // // // //         </div>
// // // // // // // // // // //       </div>
      
// // // // // // // // // // //       {/* Keyframe List Panel */}
// // // // // // // // // // //       {showKeyframeList && (
// // // // // // // // // // //         <div className="absolute bottom-24 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // // // // // // // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // // // // // // // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // // // // //             {keyframes.map((kf, idx) => (
// // // // // // // // // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // // // // // // // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // // // // // // // // //                 <button
// // // // // // // // // // //                   onClick={() => {
// // // // // // // // // // //                     setCurrentTime(kf.time);
// // // // // // // // // // //                     applyKeyframePose(kf.time);
// // // // // // // // // // //                   }}
// // // // // // // // // // //                   className="px-2 py-0.5 bg-blue-600 rounded text-xs"
// // // // // // // // // // //                 >
// // // // // // // // // // //                   Go
// // // // // // // // // // //                 </button>
// // // // // // // // // // //                 <button
// // // // // // // // // // //                   onClick={() => deleteKeyframe(kf.time)}
// // // // // // // // // // //                   className="px-2 py-0.5 bg-red-600 rounded text-xs"
// // // // // // // // // // //                 >
// // // // // // // // // // //                   Del
// // // // // // // // // // //                 </button>
// // // // // // // // // // //               </div>
// // // // // // // // // // //             ))}
// // // // // // // // // // //           </div>
// // // // // // // // // // //         </div>
// // // // // // // // // // //       )}
      
// // // // // // // // // // //       {/* Timeline */}
// // // // // // // // // // //       <Timeline
// // // // // // // // // // //         duration={duration}
// // // // // // // // // // //         currentTime={currentTime}
// // // // // // // // // // //         keyframes={keyframes}
// // // // // // // // // // //         onTimeChange={(time) => {
// // // // // // // // // // //           setCurrentTime(time);
// // // // // // // // // // //           if (!isPlaying) applyKeyframePose(time);
// // // // // // // // // // //         }}
// // // // // // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // // // // // //         onDurationChange={setDuration}
// // // // // // // // // // //       />
// // // // // // // // // // //     </div>
// // // // // // // // // // //   );
// // // // // // // // // // // }


// // // // // // // // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // // // // // // // import { Canvas } from '@react-three/fiber';
// // // // // // // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Line } from '@react-three/drei';
// // // // // // // // // // // // import * as THREE from 'three';
// // // // // // // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // // // // // // import { Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List } from 'lucide-react';

// // // // // // // // // // // // // TransformableBone component
// // // // // // // // // // // // function TransformableBone({ bone, position, rotation, onUpdate, selected, onSelect, color, boneRef }) {
// // // // // // // // // // // //   const meshRef = useRef();
// // // // // // // // // // // //   const controlRef = useRef();
  
// // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // //     if (boneRef) boneRef.current = meshRef.current;
// // // // // // // // // // // //   }, [boneRef]);
  
// // // // // // // // // // // //   const handleTransformChange = useCallback(() => {
// // // // // // // // // // // //     if (meshRef.current && onUpdate) {
// // // // // // // // // // // //       onUpdate(meshRef.current.position, meshRef.current.rotation);
// // // // // // // // // // // //     }
// // // // // // // // // // // //   }, [onUpdate]);
  
// // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // //     if (selected && controlRef.current) {
// // // // // // // // // // // //       const controls = controlRef.current;
// // // // // // // // // // // //       controls.addEventListener('dragging-changed', handleTransformChange);
// // // // // // // // // // // //       return () => {
// // // // // // // // // // // //         if (controls) {
// // // // // // // // // // // //           controls.removeEventListener('dragging-changed', handleTransformChange);
// // // // // // // // // // // //         }
// // // // // // // // // // // //       };
// // // // // // // // // // // //     }
// // // // // // // // // // // //   }, [selected, handleTransformChange]);
  
// // // // // // // // // // // //   return (
// // // // // // // // // // // //     <group ref={meshRef} position={position} rotation={rotation}>
// // // // // // // // // // // //       {selected && controlRef.current && (
// // // // // // // // // // // //         <TransformControls ref={controlRef} mode="translate">
// // // // // // // // // // // //           <mesh onClick={() => onSelect(bone)}>
// // // // // // // // // // // //             <sphereGeometry args={[0.2, 16, 16]} />
// // // // // // // // // // // //             <meshStandardMaterial color="#ff4444" emissive="#ff0000" emissiveIntensity={0.3} />
// // // // // // // // // // // //           </mesh>
// // // // // // // // // // // //         </TransformControls>
// // // // // // // // // // // //       )}
// // // // // // // // // // // //       {(!selected || !controlRef.current) && (
// // // // // // // // // // // //         <mesh onClick={() => onSelect(bone)}>
// // // // // // // // // // // //           <sphereGeometry args={[0.12, 16, 16]} />
// // // // // // // // // // // //           <meshStandardMaterial color={selected ? '#ff8888' : color} />
// // // // // // // // // // // //         </mesh>
// // // // // // // // // // // //       )}
// // // // // // // // // // // //     </group>
// // // // // // // // // // // //   );
// // // // // // // // // // // // }

// // // // // // // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // // // // // // //   const [recording, setRecording] = useState(false);
// // // // // // // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // // // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // // // // // // // //   const [showKeyframeList, setShowKeyframeList] = useState(false);
// // // // // // // // // // // //   const animationRef = useRef();
// // // // // // // // // // // //   const bonesRef = useRef({});
// // // // // // // // // // // //   const lastRecordTimeRef = useRef(0);
  
// // // // // // // // // // // //   // Bone definitions with initial positions
// // // // // // // // // // // //   const boneDefinitions = {
// // // // // // // // // // // //     torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: null, color: '#ffaa44' },
// // // // // // // // // // // //     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
// // // // // // // // // // // //     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // //     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // //     leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // //     rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
// // // // // // // // // // // //   };
  
// // // // // // // // // // // //   // Capture current pose as keyframe - FIXED to capture actual values
// // // // // // // // // // // //   const captureKeyframe = useCallback(() => {
// // // // // // // // // // // //     const newKeyframe = {
// // // // // // // // // // // //       time: currentTime,
// // // // // // // // // // // //       bones: {}
// // // // // // // // // // // //     };
    
// // // // // // // // // // // //     // Capture actual current positions and rotations
// // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // //       if (bone) {
// // // // // // // // // // // //         newKeyframe.bones[boneName] = {
// // // // // // // // // // // //           position: {
// // // // // // // // // // // //             x: bone.position.x,
// // // // // // // // // // // //             y: bone.position.y,
// // // // // // // // // // // //             z: bone.position.z
// // // // // // // // // // // //           },
// // // // // // // // // // // //           rotation: {
// // // // // // // // // // // //             x: bone.rotation.x,
// // // // // // // // // // // //             y: bone.rotation.y,
// // // // // // // // // // // //             z: bone.rotation.z
// // // // // // // // // // // //           }
// // // // // // // // // // // //         };
// // // // // // // // // // // //       }
// // // // // // // // // // // //     });
    
// // // // // // // // // // // //     console.log('Captured keyframe at time', currentTime, ':', newKeyframe);
    
// // // // // // // // // // // //     // Add or replace keyframe at this time
// // // // // // // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // // // // //     let newKeyframes;
// // // // // // // // // // // //     if (existingIndex !== -1) {
// // // // // // // // // // // //       newKeyframes = [...keyframes];
// // // // // // // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // // // // // // //     } else {
// // // // // // // // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // // // // // // // //     }
    
// // // // // // // // // // // //     // Sort by time
// // // // // // // // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // // // // // // // //     setKeyframes(newKeyframes);
    
// // // // // // // // // // // //     // Visual feedback
// // // // // // // // // // // //     const btn = document.getElementById('captureBtn');
// // // // // // // // // // // //     if (btn) {
// // // // // // // // // // // //       btn.classList.add('bg-green-600');
// // // // // // // // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // // // // // // // //     }
// // // // // // // // // // // //   }, [currentTime, keyframes]);
  
// // // // // // // // // // // //   // Apply keyframe pose at specific time
// // // // // // // // // // // //   const applyKeyframePose = useCallback((time) => {
// // // // // // // // // // // //     if (keyframes.length === 0) return;
    
// // // // // // // // // // // //     // Find surrounding keyframes
// // // // // // // // // // // //     let prevKf = null;
// // // // // // // // // // // //     let nextKf = null;
    
// // // // // // // // // // // //     for (let i = 0; i < keyframes.length; i++) {
// // // // // // // // // // // //       if (keyframes[i].time <= time) {
// // // // // // // // // // // //         prevKf = keyframes[i];
// // // // // // // // // // // //       }
// // // // // // // // // // // //       if (keyframes[i].time >= time && !nextKf) {
// // // // // // // // // // // //         nextKf = keyframes[i];
// // // // // // // // // // // //       }
// // // // // // // // // // // //     }
    
// // // // // // // // // // // //     if (!prevKf) prevKf = keyframes[0];
// // // // // // // // // // // //     if (!nextKf) nextKf = keyframes[keyframes.length - 1];
    
// // // // // // // // // // // //     // Calculate interpolation factor
// // // // // // // // // // // //     let t = 0;
// // // // // // // // // // // //     if (prevKf.time !== nextKf.time) {
// // // // // // // // // // // //       t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// // // // // // // // // // // //     }
    
// // // // // // // // // // // //     // Apply to all bones with interpolation
// // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // //       const prevBone = prevKf.bones[boneName];
// // // // // // // // // // // //       const nextBone = nextKf.bones[boneName];
      
// // // // // // // // // // // //       if (prevBone && nextBone && bone) {
// // // // // // // // // // // //         // Interpolate position
// // // // // // // // // // // //         bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
// // // // // // // // // // // //         bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
// // // // // // // // // // // //         bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
        
// // // // // // // // // // // //         // Interpolate rotation
// // // // // // // // // // // //         bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
// // // // // // // // // // // //         bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
// // // // // // // // // // // //         bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
// // // // // // // // // // // //       }
// // // // // // // // // // // //     });
// // // // // // // // // // // //   }, [keyframes]);
  
// // // // // // // // // // // //   // Update bone transform
// // // // // // // // // // // //   const updateBone = (boneName, position, rotation) => {
// // // // // // // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // // // // // // //     const bone = bonesRef.current[boneName];
// // // // // // // // // // // //     bone.position.copy(position);
// // // // // // // // // // // //     bone.rotation.copy(rotation);
    
// // // // // // // // // // // //     // Auto-capture when recording
// // // // // // // // // // // //     if (recording) {
// // // // // // // // // // // //       const now = Date.now();
// // // // // // // // // // // //       if (now - lastRecordTimeRef.current > 100) {
// // // // // // // // // // // //         lastRecordTimeRef.current = now;
// // // // // // // // // // // //         captureKeyframe();
// // // // // // // // // // // //       }
// // // // // // // // // // // //     }
// // // // // // // // // // // //   };
  
// // // // // // // // // // // //   // Delete keyframe
// // // // // // // // // // // //   const deleteKeyframe = (time) => {
// // // // // // // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // // // // // // //   };
  
// // // // // // // // // // // //   // Convert keyframes to animation data for saving
// // // // // // // // // // // //   const convertToAnimationData = () => {
// // // // // // // // // // // //     const animationData = {
// // // // // // // // // // // //       name: motionName,
// // // // // // // // // // // //       duration: duration,
// // // // // // // // // // // //       loop: false,
// // // // // // // // // // // //       bones: {}
// // // // // // // // // // // //     };
    
// // // // // // // // // // // //     const boneNames = Object.keys(boneDefinitions);
    
// // // // // // // // // // // //     boneNames.forEach(boneName => {
// // // // // // // // // // // //       // Initialize arrays for each channel
// // // // // // // // // // // //       animationData.bones[boneName] = {
// // // // // // // // // // // //         rotation_z: [],
// // // // // // // // // // // //         rotation_x: [],
// // // // // // // // // // // //         rotation_y: [],
// // // // // // // // // // // //         position_x: [],
// // // // // // // // // // // //         position_y: [],
// // // // // // // // // // // //         position_z: []
// // // // // // // // // // // //       };
      
// // // // // // // // // // // //       // Add all keyframes for this bone
// // // // // // // // // // // //       keyframes.forEach(kf => {
// // // // // // // // // // // //         const boneData = kf.bones[boneName];
// // // // // // // // // // // //         if (boneData) {
// // // // // // // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // // // // // //         }
// // // // // // // // // // // //       });
      
// // // // // // // // // // // //       // If no keyframes, add default
// // // // // // // // // // // //       if (animationData.bones[boneName].rotation_z.length === 0) {
// // // // // // // // // // // //         animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
// // // // // // // // // // // //         animationData.bones[boneName].rotation_x = [[0, 0], [duration, 0]];
// // // // // // // // // // // //         animationData.bones[boneName].rotation_y = [[0, 0], [duration, 0]];
// // // // // // // // // // // //         animationData.bones[boneName].position_x = [[0, 0], [duration, 0]];
// // // // // // // // // // // //         animationData.bones[boneName].position_y = [[0, 0], [duration, 0]];
// // // // // // // // // // // //         animationData.bones[boneName].position_z = [[0, 0], [duration, 0]];
// // // // // // // // // // // //       }
// // // // // // // // // // // //     });
    
// // // // // // // // // // // //     console.log('Converted animation data:', animationData);
// // // // // // // // // // // //     return animationData;
// // // // // // // // // // // //   };
  
// // // // // // // // // // // //   // Save motion
// // // // // // // // // // // //   const handleSave = () => {
// // // // // // // // // // // //     if (keyframes.length === 0) {
// // // // // // // // // // // //       alert('Please add at least one keyframe before saving');
// // // // // // // // // // // //       return;
// // // // // // // // // // // //     }
    
// // // // // // // // // // // //     const animationData = convertToAnimationData();
// // // // // // // // // // // //     onSave({
// // // // // // // // // // // //       name: motionName,
// // // // // // // // // // // //       duration: duration,
// // // // // // // // // // // //       loop: false,
// // // // // // // // // // // //       animation_data: animationData
// // // // // // // // // // // //     });
// // // // // // // // // // // //   };
  
// // // // // // // // // // // //   // Preview animation
// // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // // // // // // // //       const startTime = performance.now() / 1000;
// // // // // // // // // // // //       let lastFrameTime = startTime;
      
// // // // // // // // // // // //       const animate = () => {
// // // // // // // // // // // //         const now = performance.now() / 1000;
// // // // // // // // // // // //         const elapsed = now - startTime;
// // // // // // // // // // // //         let animTime = elapsed % duration;
// // // // // // // // // // // //         setCurrentTime(animTime);
// // // // // // // // // // // //         applyKeyframePose(animTime);
        
// // // // // // // // // // // //         if (isPlaying) {
// // // // // // // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // // // // // // //         }
// // // // // // // // // // // //       };
      
// // // // // // // // // // // //       animate();
// // // // // // // // // // // //       return () => {
// // // // // // // // // // // //         if (animationRef.current) {
// // // // // // // // // // // //           cancelAnimationFrame(animationRef.current);
// // // // // // // // // // // //         }
// // // // // // // // // // // //       };
// // // // // // // // // // // //     }
// // // // // // // // // // // //   }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
// // // // // // // // // // // //   // Reset to default pose
// // // // // // // // // // // //   const resetPose = () => {
// // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // //       const def = boneDefinitions[boneName];
// // // // // // // // // // // //       if (bone && def) {
// // // // // // // // // // // //         bone.position.set(def.position[0], def.position[1], def.position[2]);
// // // // // // // // // // // //         bone.rotation.set(def.rotation[0], def.rotation[1], def.rotation[2]);
// // // // // // // // // // // //       }
// // // // // // // // // // // //     });
// // // // // // // // // // // //   };
  
// // // // // // // // // // // //   // Create a simple test animation (waving)
// // // // // // // // // // // //   const createTestAnimation = () => {
// // // // // // // // // // // //     resetPose();
    
// // // // // // // // // // // //     // Clear existing keyframes
// // // // // // // // // // // //     setKeyframes([]);
    
// // // // // // // // // // // //     // Wait a bit for positions to reset
// // // // // // // // // // // //     setTimeout(() => {
// // // // // // // // // // // //       // Keyframe at 0s (original pose)
// // // // // // // // // // // //       const kf0 = { time: 0, bones: {} };
// // // // // // // // // // // //       Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // // // // //         kf0.bones[boneName] = {
// // // // // // // // // // // //           position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
// // // // // // // // // // // //           rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z }
// // // // // // // // // // // //         };
// // // // // // // // // // // //       });
      
// // // // // // // // // // // //       // Raise right arm for wave (0.5s)
// // // // // // // // // // // //       const rightArm = bonesRef.current.rightArm;
// // // // // // // // // // // //       if (rightArm) {
// // // // // // // // // // // //         rightArm.rotation.z = -0.8;
// // // // // // // // // // // //         rightArm.rotation.x = 0.3;
// // // // // // // // // // // //       }
      
// // // // // // // // // // // //       const kf1 = { time: 0.5, bones: {} };
// // // // // // // // // // // //       Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // // // // //         kf1.bones[boneName] = {
// // // // // // // // // // // //           position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
// // // // // // // // // // // //           rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z }
// // // // // // // // // // // //         };
// // // // // // // // // // // //       });
      
// // // // // // // // // // // //       // Return arm (1.0s)
// // // // // // // // // // // //       if (rightArm) {
// // // // // // // // // // // //         rightArm.rotation.z = 0;
// // // // // // // // // // // //         rightArm.rotation.x = 0;
// // // // // // // // // // // //       }
      
// // // // // // // // // // // //       const kf2 = { time: 1.0, bones: {} };
// // // // // // // // // // // //       Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // //         const bone = bonesRef.current[boneName];
// // // // // // // // // // // //         kf2.bones[boneName] = {
// // // // // // // // // // // //           position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
// // // // // // // // // // // //           rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z }
// // // // // // // // // // // //         };
// // // // // // // // // // // //       });
      
// // // // // // // // // // // //       const newKeyframes = [kf0, kf1, kf2];
// // // // // // // // // // // //       setKeyframes(newKeyframes);
// // // // // // // // // // // //       setDuration(1.0);
// // // // // // // // // // // //       alert('Test waving animation created! Click Preview to see it.');
// // // // // // // // // // // //     }, 100);
// // // // // // // // // // // //   };
  
// // // // // // // // // // // //   const renderBone = (boneName) => {
// // // // // // // // // // // //     const def = boneDefinitions[boneName];
// // // // // // // // // // // //     if (!def) return null;
    
// // // // // // // // // // // //     return (
// // // // // // // // // // // //       <TransformableBone
// // // // // // // // // // // //         key={boneName}
// // // // // // // // // // // //         bone={boneName}
// // // // // // // // // // // //         position={new THREE.Vector3(def.position[0], def.position[1], def.position[2])}
// // // // // // // // // // // //         rotation={new THREE.Euler(def.rotation[0], def.rotation[1], def.rotation[2])}
// // // // // // // // // // // //         onUpdate={(pos, rot) => updateBone(boneName, pos, rot)}
// // // // // // // // // // // //         selected={selectedBone === boneName}
// // // // // // // // // // // //         onSelect={setSelectedBone}
// // // // // // // // // // // //         color={def.color}
// // // // // // // // // // // //         boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // // // // // // //       />
// // // // // // // // // // // //     );
// // // // // // // // // // // //   };
  
// // // // // // // // // // // //   return (
// // // // // // // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // // // // // // //       {/* Header */}
// // // // // // // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-6 py-3">
// // // // // // // // // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // // // // // // // // //           <div className="flex items-center space-x-4">
// // // // // // // // // // // //             <h2 className="text-xl font-bold">Motion Editor</h2>
// // // // // // // // // // // //             <input
// // // // // // // // // // // //               type="text"
// // // // // // // // // // // //               value={motionName}
// // // // // // // // // // // //               onChange={(e) => setMotionName(e.target.value)}
// // // // // // // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
// // // // // // // // // // // //               placeholder="Motion name"
// // // // // // // // // // // //             />
// // // // // // // // // // // //           </div>
          
// // // // // // // // // // // //           <div className="flex space-x-2 flex-wrap gap-2">
// // // // // // // // // // // //             <button
// // // // // // // // // // // //               onClick={() => setRecording(!recording)}
// // // // // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
// // // // // // // // // // // //                 recording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'
// // // // // // // // // // // //               }`}
// // // // // // // // // // // //             >
// // // // // // // // // // // //               <Camera size={16} />
// // // // // // // // // // // //               <span>{recording ? 'Recording...' : 'Record'}</span>
// // // // // // // // // // // //             </button>
            
// // // // // // // // // // // //             <button
// // // // // // // // // // // //               id="captureBtn"
// // // // // // // // // // // //               onClick={captureKeyframe}
// // // // // // // // // // // //               className="px-3 py-1 bg-yellow-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // //             >
// // // // // // // // // // // //               <Bone size={16} />
// // // // // // // // // // // //               <span>Add Keyframe</span>
// // // // // // // // // // // //             </button>
            
// // // // // // // // // // // //             <button
// // // // // // // // // // // //               onClick={resetPose}
// // // // // // // // // // // //               className="px-3 py-1 bg-purple-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // //             >
// // // // // // // // // // // //               <RotateCcw size={16} />
// // // // // // // // // // // //               <span>Reset Pose</span>
// // // // // // // // // // // //             </button>
            
// // // // // // // // // // // //             <button
// // // // // // // // // // // //               onClick={createTestAnimation}
// // // // // // // // // // // //               className="px-3 py-1 bg-teal-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // //             >
// // // // // // // // // // // //               <List size={16} />
// // // // // // // // // // // //               <span>Test Wave</span>
// // // // // // // // // // // //             </button>
            
// // // // // // // // // // // //             <button
// // // // // // // // // // // //               onClick={() => setShowKeyframeList(!showKeyframeList)}
// // // // // // // // // // // //               className="px-3 py-1 bg-indigo-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // //             >
// // // // // // // // // // // //               <List size={16} />
// // // // // // // // // // // //               <span>Keyframes ({keyframes.length})</span>
// // // // // // // // // // // //             </button>
            
// // // // // // // // // // // //             <button
// // // // // // // // // // // //               onClick={() => setIsPlaying(!isPlaying)}
// // // // // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
// // // // // // // // // // // //                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
// // // // // // // // // // // //               }`}
// // // // // // // // // // // //             >
// // // // // // // // // // // //               {isPlaying ? <Square size={16} /> : <Play size={16} />}
// // // // // // // // // // // //               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
// // // // // // // // // // // //             </button>
            
// // // // // // // // // // // //             <button
// // // // // // // // // // // //               onClick={handleSave}
// // // // // // // // // // // //               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // //             >
// // // // // // // // // // // //               <Save size={16} />
// // // // // // // // // // // //               <span>Save Motion</span>
// // // // // // // // // // // //             </button>
            
// // // // // // // // // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">
// // // // // // // // // // // //               Close
// // // // // // // // // // // //             </button>
// // // // // // // // // // // //           </div>
// // // // // // // // // // // //         </div>
        
// // // // // // // // // // // //         <div className="mt-2 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // // // // // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // // // // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // // // // // // // //           <span>🦴 Selected: {selectedBone || 'None'}</span>
// // // // // // // // // // // //           {recording && <span className="text-red-400">🔴 Recording active - every move is captured!</span>}
// // // // // // // // // // // //         </div>
// // // // // // // // // // // //       </div>
      
// // // // // // // // // // // //       {/* Main content - 3D Viewport */}
// // // // // // // // // // // //       <div className="flex-1 relative min-h-0">
// // // // // // // // // // // //         <Canvas shadows>
// // // // // // // // // // // //           <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// // // // // // // // // // // //           <OrbitControls enablePan enableZoom enableRotate />
          
// // // // // // // // // // // //           <ambientLight intensity={0.6} />
// // // // // // // // // // // //           <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // // // // // // //           <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
// // // // // // // // // // // //           <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
          
// // // // // // // // // // // //           {/* Bone connection lines */}
// // // // // // // // // // // //           {Object.keys(bonesRef.current).map(boneName => {
// // // // // // // // // // // //             const bone = bonesRef.current[boneName];
// // // // // // // // // // // //             const def = boneDefinitions[boneName];
// // // // // // // // // // // //             if (!bone || !def || !def.parent) return null;
            
// // // // // // // // // // // //             const parent = bonesRef.current[def.parent];
// // // // // // // // // // // //             if (!parent) return null;
            
// // // // // // // // // // // //             return (
// // // // // // // // // // // //               <Line
// // // // // // // // // // // //                 key={`line-${boneName}`}
// // // // // // // // // // // //                 points={[parent.position, bone.position]}
// // // // // // // // // // // //                 color="#888888"
// // // // // // // // // // // //                 lineWidth={2}
// // // // // // // // // // // //               />
// // // // // // // // // // // //             );
// // // // // // // // // // // //           })}
          
// // // // // // // // // // // //           {Object.keys(boneDefinitions).map(boneName => renderBone(boneName))}
// // // // // // // // // // // //         </Canvas>
        
// // // // // // // // // // // //         {/* Instructions */}
// // // // // // // // // // // //         <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 text-xs max-w-sm">
// // // // // // // // // // // //           <p className="font-semibold mb-1">💡 How to Use:</p>
// // // // // // // // // // // //           <p>1. Click on any colored sphere to select a bone</p>
// // // // // // // // // // // //           <p>2. Use the 3D widget to move/rotate the bone</p>
// // // // // // // // // // // //           <p>3. Click "Add Keyframe" to save current pose</p>
// // // // // // // // // // // //           <p>4. Enable "Record" to auto-capture every move</p>
// // // // // // // // // // // //           <p>5. Click "Preview" to watch your animation</p>
// // // // // // // // // // // //           <p>6. Click "Test Wave" to create a sample animation</p>
// // // // // // // // // // // //         </div>
// // // // // // // // // // // //       </div>
      
// // // // // // // // // // // //       {/* Keyframe List Panel */}
// // // // // // // // // // // //       {showKeyframeList && (
// // // // // // // // // // // //         <div className="absolute bottom-20 right-4 w-64 bg-gray-800 rounded-lg p-3 shadow-xl z-10">
// // // // // // // // // // // //           <h3 className="text-sm font-semibold mb-2">Keyframes</h3>
// // // // // // // // // // // //           <div className="space-y-1 max-h-48 overflow-y-auto">
// // // // // // // // // // // //             {keyframes.map((kf, idx) => (
// // // // // // // // // // // //               <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
// // // // // // // // // // // //                 <span>{kf.time.toFixed(2)}s</span>
// // // // // // // // // // // //                 <button
// // // // // // // // // // // //                   onClick={() => {
// // // // // // // // // // // //                     setCurrentTime(kf.time);
// // // // // // // // // // // //                     applyKeyframePose(kf.time);
// // // // // // // // // // // //                   }}
// // // // // // // // // // // //                   className="px-2 py-0.5 bg-blue-600 rounded text-xs"
// // // // // // // // // // // //                 >
// // // // // // // // // // // //                   Go
// // // // // // // // // // // //                 </button>
// // // // // // // // // // // //                 <button
// // // // // // // // // // // //                   onClick={() => deleteKeyframe(kf.time)}
// // // // // // // // // // // //                   className="px-2 py-0.5 bg-red-600 rounded text-xs"
// // // // // // // // // // // //                 >
// // // // // // // // // // // //                   Delete
// // // // // // // // // // // //                 </button>
// // // // // // // // // // // //               </div>
// // // // // // // // // // // //             ))}
// // // // // // // // // // // //             {keyframes.length === 0 && (
// // // // // // // // // // // //               <p className="text-xs text-gray-400 text-center">No keyframes yet</p>
// // // // // // // // // // // //             )}
// // // // // // // // // // // //           </div>
// // // // // // // // // // // //         </div>
// // // // // // // // // // // //       )}
      
// // // // // // // // // // // //       {/* Timeline */}
// // // // // // // // // // // //       <Timeline
// // // // // // // // // // // //         duration={duration}
// // // // // // // // // // // //         currentTime={currentTime}
// // // // // // // // // // // //         keyframes={keyframes}
// // // // // // // // // // // //         onTimeChange={(time) => {
// // // // // // // // // // // //           setCurrentTime(time);
// // // // // // // // // // // //           if (!isPlaying) {
// // // // // // // // // // // //             applyKeyframePose(time);
// // // // // // // // // // // //           }
// // // // // // // // // // // //         }}
// // // // // // // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // // // // // // //         onDurationChange={setDuration}
// // // // // // // // // // // //       />
// // // // // // // // // // // //     </div>
// // // // // // // // // // // //   );
// // // // // // // // // // // // }

// // // // // // // // // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // // // // // // // // import { Canvas } from '@react-three/fiber';
// // // // // // // // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera, Line } from '@react-three/drei';
// // // // // // // // // // // // // import * as THREE from 'three';
// // // // // // // // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // // // // // // // import { Save, Camera, Play, Square, RotateCcw, Bone, Trash2 } from 'lucide-react';

// // // // // // // // // // // // // // Fixed TransformableBone component - no event listener errors
// // // // // // // // // // // // // function TransformableBone({ bone, position, rotation, onUpdate, selected, onSelect, color, boneRef }) {
// // // // // // // // // // // // //   const meshRef = useRef();
// // // // // // // // // // // // //   const controlRef = useRef();
  
// // // // // // // // // // // // //   // Set ref
// // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // //     if (boneRef) boneRef.current = meshRef.current;
// // // // // // // // // // // // //   }, [boneRef]);
  
// // // // // // // // // // // // //   // Handle transform changes safely
// // // // // // // // // // // // //   const handleTransformChange = useCallback(() => {
// // // // // // // // // // // // //     if (meshRef.current && onUpdate) {
// // // // // // // // // // // // //       onUpdate(meshRef.current.position, meshRef.current.rotation);
// // // // // // // // // // // // //     }
// // // // // // // // // // // // //   }, [onUpdate]);
  
// // // // // // // // // // // // //   // Set up and clean up event listeners safely
// // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // //     if (selected && controlRef.current) {
// // // // // // // // // // // // //       const controls = controlRef.current;
// // // // // // // // // // // // //       controls.addEventListener('dragging-changed', handleTransformChange);
// // // // // // // // // // // // //       return () => {
// // // // // // // // // // // // //         if (controls) {
// // // // // // // // // // // // //           controls.removeEventListener('dragging-changed', handleTransformChange);
// // // // // // // // // // // // //         }
// // // // // // // // // // // // //       };
// // // // // // // // // // // // //     }
// // // // // // // // // // // // //   }, [selected, handleTransformChange]);
  
// // // // // // // // // // // // //   return (
// // // // // // // // // // // // //     <group ref={meshRef} position={position} rotation={rotation}>
// // // // // // // // // // // // //       {selected && controlRef.current && (
// // // // // // // // // // // // //         <TransformControls ref={controlRef} mode="translate">
// // // // // // // // // // // // //           <mesh onClick={() => onSelect(bone)}>
// // // // // // // // // // // // //             <sphereGeometry args={[0.2, 16, 16]} />
// // // // // // // // // // // // //             <meshStandardMaterial color="#ff4444" emissive="#ff0000" emissiveIntensity={0.3} />
// // // // // // // // // // // // //           </mesh>
// // // // // // // // // // // // //         </TransformControls>
// // // // // // // // // // // // //       )}
// // // // // // // // // // // // //       {(!selected || !controlRef.current) && (
// // // // // // // // // // // // //         <mesh onClick={() => onSelect(bone)}>
// // // // // // // // // // // // //           <sphereGeometry args={[0.12, 16, 16]} />
// // // // // // // // // // // // //           <meshStandardMaterial color={selected ? '#ff8888' : color} />
// // // // // // // // // // // // //         </mesh>
// // // // // // // // // // // // //       )}
// // // // // // // // // // // // //     </group>
// // // // // // // // // // // // //   );
// // // // // // // // // // // // // }

// // // // // // // // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // // // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // // // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // // // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // // // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // // // // // // // //   const [recording, setRecording] = useState(false);
// // // // // // // // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // // // // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // // // // // // // // //   const animationRef = useRef();
// // // // // // // // // // // // //   const bonesRef = useRef({});
// // // // // // // // // // // // //   const lastRecordTimeRef = useRef(0);
// // // // // // // // // // // // //   const previewTimeRef = useRef(0);
  
// // // // // // // // // // // // //   // Bone definitions
// // // // // // // // // // // // //   const boneDefinitions = {
// // // // // // // // // // // // //     root: { position: [0, 0, 0], rotation: [0, 0, 0], parent: null, color: '#888888' },
// // // // // // // // // // // // //     torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: 'root', color: '#ffaa44' },
// // // // // // // // // // // // //     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
// // // // // // // // // // // // //     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // // //     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // // //     leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // // //     rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
// // // // // // // // // // // // //   };
  
// // // // // // // // // // // // //   // Apply keyframe pose at specific time
// // // // // // // // // // // // //   const applyKeyframePose = useCallback((time) => {
// // // // // // // // // // // // //     if (keyframes.length === 0) return;
    
// // // // // // // // // // // // //     // Find surrounding keyframes
// // // // // // // // // // // // //     let prevKf = keyframes[0];
// // // // // // // // // // // // //     let nextKf = keyframes[keyframes.length - 1];
    
// // // // // // // // // // // // //     for (let i = 0; i < keyframes.length - 1; i++) {
// // // // // // // // // // // // //       if (time >= keyframes[i].time && time <= keyframes[i + 1].time) {
// // // // // // // // // // // // //         prevKf = keyframes[i];
// // // // // // // // // // // // //         nextKf = keyframes[i + 1];
// // // // // // // // // // // // //         break;
// // // // // // // // // // // // //       }
// // // // // // // // // // // // //     }
    
// // // // // // // // // // // // //     // Calculate interpolation factor
// // // // // // // // // // // // //     let t = 0;
// // // // // // // // // // // // //     if (prevKf.time !== nextKf.time) {
// // // // // // // // // // // // //       t = (time - prevKf.time) / (nextKf.time - prevKf.time);
// // // // // // // // // // // // //     }
    
// // // // // // // // // // // // //     // Apply to all bones
// // // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // // //       const prevBone = prevKf.bones[boneName];
// // // // // // // // // // // // //       const nextBone = nextKf.bones[boneName];
      
// // // // // // // // // // // // //       if (prevBone && nextBone && bone) {
// // // // // // // // // // // // //         bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
// // // // // // // // // // // // //         bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
// // // // // // // // // // // // //         bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
        
// // // // // // // // // // // // //         bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
// // // // // // // // // // // // //         bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
// // // // // // // // // // // // //         bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
// // // // // // // // // // // // //       }
// // // // // // // // // // // // //     });
// // // // // // // // // // // // //   }, [keyframes]);
  
// // // // // // // // // // // // //   // Capture current pose as keyframe
// // // // // // // // // // // // //   const captureKeyframe = useCallback(() => {
// // // // // // // // // // // // //     const newKeyframe = {
// // // // // // // // // // // // //       time: currentTime,
// // // // // // // // // // // // //       bones: {}
// // // // // // // // // // // // //     };
    
// // // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // // //       if (bone) {
// // // // // // // // // // // // //         newKeyframe.bones[boneName] = {
// // // // // // // // // // // // //           position: bone.position.clone(),
// // // // // // // // // // // // //           rotation: bone.rotation.clone()
// // // // // // // // // // // // //         };
// // // // // // // // // // // // //       }
// // // // // // // // // // // // //     });
    
// // // // // // // // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // // // // // //     let newKeyframes;
// // // // // // // // // // // // //     if (existingIndex !== -1) {
// // // // // // // // // // // // //       newKeyframes = [...keyframes];
// // // // // // // // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // // // // // // // //     } else {
// // // // // // // // // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // // // // // // // // //     }
    
// // // // // // // // // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // // // // // // // // //     setKeyframes(newKeyframes);
    
// // // // // // // // // // // // //     const btn = document.getElementById('captureBtn');
// // // // // // // // // // // // //     if (btn) {
// // // // // // // // // // // // //       btn.classList.add('bg-green-600');
// // // // // // // // // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // // // // // // // // //     }
// // // // // // // // // // // // //   }, [currentTime, keyframes]);
  
// // // // // // // // // // // // //   const deleteKeyframe = (time) => {
// // // // // // // // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // // // // // // // //   };
  
// // // // // // // // // // // // //   const updateBone = (boneName, position, rotation) => {
// // // // // // // // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // // // // // // // //     const bone = bonesRef.current[boneName];
// // // // // // // // // // // // //     bone.position.copy(position);
// // // // // // // // // // // // //     bone.rotation.copy(rotation);
    
// // // // // // // // // // // // //     if (recording) {
// // // // // // // // // // // // //       const now = Date.now();
// // // // // // // // // // // // //       if (now - lastRecordTimeRef.current > 100) {
// // // // // // // // // // // // //         lastRecordTimeRef.current = now;
// // // // // // // // // // // // //         captureKeyframe();
// // // // // // // // // // // // //       }
// // // // // // // // // // // // //     }
// // // // // // // // // // // // //   };
  
// // // // // // // // // // // // //   const convertToAnimationData1 = () => {
// // // // // // // // // // // // //     const animationData = {
// // // // // // // // // // // // //       name: motionName,
// // // // // // // // // // // // //       duration: duration,
// // // // // // // // // // // // //       loop: false,
// // // // // // // // // // // // //       bones: {}
// // // // // // // // // // // // //     };
    
// // // // // // // // // // // // //     const boneNames = Object.keys(boneDefinitions).filter(name => name !== 'root');
    
// // // // // // // // // // // // //     boneNames.forEach(boneName => {
// // // // // // // // // // // // //       animationData.bones[boneName] = {
// // // // // // // // // // // // //         rotation_z: [],
// // // // // // // // // // // // //         rotation_x: [],
// // // // // // // // // // // // //         rotation_y: [],
// // // // // // // // // // // // //         position_x: [],
// // // // // // // // // // // // //         position_y: [],
// // // // // // // // // // // // //         position_z: []
// // // // // // // // // // // // //       };
      
// // // // // // // // // // // // //       keyframes.forEach(kf => {
// // // // // // // // // // // // //         const boneData = kf.bones[boneName];
// // // // // // // // // // // // //         if (boneData) {
// // // // // // // // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // // // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // // // // // // //         }
// // // // // // // // // // // // //       });
      
// // // // // // // // // // // // //       if (animationData.bones[boneName].rotation_z.length === 0) {
// // // // // // // // // // // // //         animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
// // // // // // // // // // // // //       }
// // // // // // // // // // // // //     });
    
// // // // // // // // // // // // //     return animationData;
// // // // // // // // // // // // //   };

// // // // // // // // // // // // //   // Replace the convertToAnimationData function in MotionEditor.jsx
// // // // // // // // // // // // //     const convertToAnimationData = () => {
// // // // // // // // // // // // //         const animationData = {
// // // // // // // // // // // // //             name: motionName,
// // // // // // // // // // // // //             duration: duration,
// // // // // // // // // // // // //             loop: false,
// // // // // // // // // // // // //             bones: {}
// // // // // // // // // // // // //         };

// // // // // // // // // // // // //         const boneNames = Object.keys(boneDefinitions).filter(name => name !== 'root');

// // // // // // // // // // // // //         boneNames.forEach(boneName => {
// // // // // // // // // // // // //             // Initialize with default values
// // // // // // // // // // // // //             animationData.bones[boneName] = {
// // // // // // // // // // // // //             rotation_z: [],
// // // // // // // // // // // // //             rotation_x: [],
// // // // // // // // // // // // //             rotation_y: [],
// // // // // // // // // // // // //             position_x: [],
// // // // // // // // // // // // //             position_y: [],
// // // // // // // // // // // // //             position_z: []
// // // // // // // // // // // // //             };
            
// // // // // // // // // // // // //             // Add keyframes for this bone
// // // // // // // // // // // // //             keyframes.forEach(kf => {
// // // // // // // // // // // // //             const boneData = kf.bones[boneName];
// // // // // // // // // // // // //             if (boneData) {
// // // // // // // // // // // // //                 // Store rotations in the format StickFigure expects: [[time, value]]
// // // // // // // // // // // // //                 animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // // // // // // //                 animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // // // // // // //                 animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
                
// // // // // // // // // // // // //                 // Store positions
// // // // // // // // // // // // //                 animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // // // // // // //                 animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // // // // // // //                 animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // // // // // // //             }
// // // // // // // // // // // // //             });
            
// // // // // // // // // // // // //             // Ensure we have at least start and end keyframes
// // // // // // // // // // // // //             if (animationData.bones[boneName].rotation_z.length === 0) {
// // // // // // // // // // // // //             animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
// // // // // // // // // // // // //             animationData.bones[boneName].rotation_x = [[0, 0], [duration, 0]];
// // // // // // // // // // // // //             animationData.bones[boneName].rotation_y = [[0, 0], [duration, 0]];
// // // // // // // // // // // // //             animationData.bones[boneName].position_x = [[0, 0], [duration, 0]];
// // // // // // // // // // // // //             animationData.bones[boneName].position_y = [[0, 0], [duration, 0]];
// // // // // // // // // // // // //             animationData.bones[boneName].position_z = [[0, 0], [duration, 0]];
// // // // // // // // // // // // //             }
// // // // // // // // // // // // //         });

// // // // // // // // // // // // //         console.log('Converted animation data:', animationData);
// // // // // // // // // // // // //         return animationData;
// // // // // // // // // // // // //     };
  
// // // // // // // // // // // // //   // Animation preview - FIXED
// // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // // // // // // // // //       const startTime = performance.now() / 1000;
      
// // // // // // // // // // // // //       const animate = () => {
// // // // // // // // // // // // //         const elapsed = (performance.now() / 1000 - startTime);
// // // // // // // // // // // // //         let animTime = elapsed % duration;
// // // // // // // // // // // // //         setCurrentTime(animTime);
// // // // // // // // // // // // //         applyKeyframePose(animTime);
        
// // // // // // // // // // // // //         if (isPlaying) {
// // // // // // // // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // // // // // // // //         }
// // // // // // // // // // // // //       };
      
// // // // // // // // // // // // //       animate();
// // // // // // // // // // // // //       return () => {
// // // // // // // // // // // // //         if (animationRef.current) {
// // // // // // // // // // // // //           cancelAnimationFrame(animationRef.current);
// // // // // // // // // // // // //         }
// // // // // // // // // // // // //       };
// // // // // // // // // // // // //     }
// // // // // // // // // // // // //   }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
// // // // // // // // // // // // //   const resetPose = () => {
// // // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // // //       const def = boneDefinitions[boneName];
// // // // // // // // // // // // //       if (bone && def) {
// // // // // // // // // // // // //         bone.position.set(def.position[0], def.position[1], def.position[2]);
// // // // // // // // // // // // //         bone.rotation.set(def.rotation[0], def.rotation[1], def.rotation[2]);
// // // // // // // // // // // // //       }
// // // // // // // // // // // // //     });
// // // // // // // // // // // // //     captureKeyframe();
// // // // // // // // // // // // //   };
  
// // // // // // // // // // // // //   const clearKeyframes = () => {
// // // // // // // // // // // // //     if (confirm('Are you sure you want to clear all keyframes?')) {
// // // // // // // // // // // // //       setKeyframes([]);
// // // // // // // // // // // // //     }
// // // // // // // // // // // // //   };
  
// // // // // // // // // // // // //   const handleSave1 = () => {
// // // // // // // // // // // // //     if (keyframes.length === 0) {
// // // // // // // // // // // // //       alert('Please add at least one keyframe before saving');
// // // // // // // // // // // // //       return;
// // // // // // // // // // // // //     }
    
// // // // // // // // // // // // //     const animationData = convertToAnimationData();
// // // // // // // // // // // // //     onSave({
// // // // // // // // // // // // //       name: motionName,
// // // // // // // // // // // // //       description: 'Created with Motion Editor',
// // // // // // // // // // // // //       duration: duration,
// // // // // // // // // // // // //       loop: false,
// // // // // // // // // // // // //       animation_data: animationData
// // // // // // // // // // // // //     });
// // // // // // // // // // // // //   };
// // // // // // // // // // // // //   const handleSave = () => {
// // // // // // // // // // // // //     if (keyframes.length === 0) {
// // // // // // // // // // // // //         alert('Please add at least one keyframe before saving');
// // // // // // // // // // // // //         return;
// // // // // // // // // // // // //     }

// // // // // // // // // // // // //     const animationData = convertToAnimationData();

// // // // // // // // // // // // //     // Make sure the data has the correct structure
// // // // // // // // // // // // //     if (!animationData.bones || Object.keys(animationData.bones).length === 0) {
// // // // // // // // // // // // //         alert('No bone data found. Please add keyframes first.');
// // // // // // // // // // // // //         return;
// // // // // // // // // // // // //     }

// // // // // // // // // // // // //     console.log('Saving from editor:', animationData);

// // // // // // // // // // // // //     // Pass the data in the format that handleSaveMotion expects
// // // // // // // // // // // // //     onSave({
// // // // // // // // // // // // //         name: motionName,
// // // // // // // // // // // // //         duration: duration,
// // // // // // // // // // // // //         loop: false,
// // // // // // // // // // // // //         bones: animationData.bones,
// // // // // // // // // // // // //         animation_data: animationData // Include both formats for compatibility
// // // // // // // // // // // // //     });
// // // // // // // // // // // // //   };
  
// // // // // // // // // // // // //   const renderBone = (boneName) => {
// // // // // // // // // // // // //     const def = boneDefinitions[boneName];
// // // // // // // // // // // // //     if (!def || boneName === 'root') return null;
    
// // // // // // // // // // // // //     return (
// // // // // // // // // // // // //       <TransformableBone
// // // // // // // // // // // // //         key={boneName}
// // // // // // // // // // // // //         bone={boneName}
// // // // // // // // // // // // //         position={new THREE.Vector3(def.position[0], def.position[1], def.position[2])}
// // // // // // // // // // // // //         rotation={new THREE.Euler(def.rotation[0], def.rotation[1], def.rotation[2])}
// // // // // // // // // // // // //         onUpdate={(pos, rot) => updateBone(boneName, pos, rot)}
// // // // // // // // // // // // //         selected={selectedBone === boneName}
// // // // // // // // // // // // //         onSelect={setSelectedBone}
// // // // // // // // // // // // //         color={def.color}
// // // // // // // // // // // // //         boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // // // // // // // //       />
// // // // // // // // // // // // //     );
// // // // // // // // // // // // //   };
  
// // // // // // // // // // // // //   return (
// // // // // // // // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // // // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-6 py-3">
// // // // // // // // // // // // //         <div className="flex justify-between items-center flex-wrap gap-2">
// // // // // // // // // // // // //           <div className="flex items-center space-x-4">
// // // // // // // // // // // // //             <h2 className="text-xl font-bold">Motion Editor</h2>
// // // // // // // // // // // // //             <input
// // // // // // // // // // // // //               type="text"
// // // // // // // // // // // // //               value={motionName}
// // // // // // // // // // // // //               onChange={(e) => setMotionName(e.target.value)}
// // // // // // // // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
// // // // // // // // // // // // //               placeholder="Motion name"
// // // // // // // // // // // // //             />
// // // // // // // // // // // // //           </div>
          
// // // // // // // // // // // // //           <div className="flex space-x-2 flex-wrap gap-2">
// // // // // // // // // // // // //             <button
// // // // // // // // // // // // //               onClick={() => setRecording(!recording)}
// // // // // // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
// // // // // // // // // // // // //                 recording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'
// // // // // // // // // // // // //               }`}
// // // // // // // // // // // // //             >
// // // // // // // // // // // // //               <Camera size={16} />
// // // // // // // // // // // // //               <span>{recording ? 'Recording...' : 'Record'}</span>
// // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // //             <button
// // // // // // // // // // // // //               id="captureBtn"
// // // // // // // // // // // // //               onClick={captureKeyframe}
// // // // // // // // // // // // //               className="px-3 py-1 bg-yellow-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // //             >
// // // // // // // // // // // // //               <Bone size={16} />
// // // // // // // // // // // // //               <span>Add Keyframe</span>
// // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // //             <button
// // // // // // // // // // // // //               onClick={resetPose}
// // // // // // // // // // // // //               className="px-3 py-1 bg-purple-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // //             >
// // // // // // // // // // // // //               <RotateCcw size={16} />
// // // // // // // // // // // // //               <span>Reset Pose</span>
// // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // //             <button
// // // // // // // // // // // // //               onClick={clearKeyframes}
// // // // // // // // // // // // //               className="px-3 py-1 bg-red-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // //             >
// // // // // // // // // // // // //               <Trash2 size={16} />
// // // // // // // // // // // // //               <span>Clear</span>
// // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // //             <button
// // // // // // // // // // // // //               onClick={() => setIsPlaying(!isPlaying)}
// // // // // // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
// // // // // // // // // // // // //                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
// // // // // // // // // // // // //               }`}
// // // // // // // // // // // // //             >
// // // // // // // // // // // // //               {isPlaying ? <Square size={16} /> : <Play size={16} />}
// // // // // // // // // // // // //               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
// // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // //             <button
// // // // // // // // // // // // //               onClick={handleSave}
// // // // // // // // // // // // //               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // //             >
// // // // // // // // // // // // //               <Save size={16} />
// // // // // // // // // // // // //               <span>Save Motion</span>
// // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // //             <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">
// // // // // // // // // // // // //               Close
// // // // // // // // // // // // //             </button>
// // // // // // // // // // // // //           </div>
// // // // // // // // // // // // //         </div>
        
// // // // // // // // // // // // //         <div className="mt-2 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
// // // // // // // // // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // // // // // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // // // // // // // // //           <span>🦴 Selected: {selectedBone || 'None'}</span>
// // // // // // // // // // // // //           {recording && <span className="text-red-400">🔴 Recording active!</span>}
// // // // // // // // // // // // //         </div>
// // // // // // // // // // // // //       </div>
      
// // // // // // // // // // // // //       <div className="flex-1 relative">
// // // // // // // // // // // // //         <Canvas shadows>
// // // // // // // // // // // // //           <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// // // // // // // // // // // // //           <OrbitControls enablePan enableZoom enableRotate />
          
// // // // // // // // // // // // //           <ambientLight intensity={0.6} />
// // // // // // // // // // // // //           <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // // // // // // // //           <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
// // // // // // // // // // // // //           <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
          
// // // // // // // // // // // // //           {/* Bone connection lines */}
// // // // // // // // // // // // //           {Object.keys(bonesRef.current).map(boneName => {
// // // // // // // // // // // // //             const bone = bonesRef.current[boneName];
// // // // // // // // // // // // //             const def = boneDefinitions[boneName];
// // // // // // // // // // // // //             if (!bone || !def || !def.parent) return null;
            
// // // // // // // // // // // // //             const parent = bonesRef.current[def.parent];
// // // // // // // // // // // // //             if (!parent) return null;
            
// // // // // // // // // // // // //             return (
// // // // // // // // // // // // //               <Line
// // // // // // // // // // // // //                 key={`line-${boneName}`}
// // // // // // // // // // // // //                 points={[parent.position, bone.position]}
// // // // // // // // // // // // //                 color="#888888"
// // // // // // // // // // // // //                 lineWidth={2}
// // // // // // // // // // // // //               />
// // // // // // // // // // // // //             );
// // // // // // // // // // // // //           })}
          
// // // // // // // // // // // // //           {Object.keys(boneDefinitions).map(boneName => renderBone(boneName))}
// // // // // // // // // // // // //         </Canvas>
        
// // // // // // // // // // // // //         <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 text-xs max-w-sm">
// // // // // // // // // // // // //           <p className="font-semibold mb-1">💡 How to Use:</p>
// // // // // // // // // // // // //           <p>1. Click on any colored sphere to select a bone</p>
// // // // // // // // // // // // //           <p>2. Use the 3D widget to move/rotate the bone</p>
// // // // // // // // // // // // //           <p>3. Click "Add Keyframe" to save current pose</p>
// // // // // // // // // // // // //           <p>4. Enable "Record" to auto-capture every move</p>
// // // // // // // // // // // // //           <p>5. Click "Preview" to watch your animation</p>
// // // // // // // // // // // // //         </div>
// // // // // // // // // // // // //       </div>
      
// // // // // // // // // // // // //       <Timeline
// // // // // // // // // // // // //         duration={duration}
// // // // // // // // // // // // //         currentTime={currentTime}
// // // // // // // // // // // // //         keyframes={keyframes}
// // // // // // // // // // // // //         onTimeChange={(time) => {
// // // // // // // // // // // // //           setCurrentTime(time);
// // // // // // // // // // // // //           if (!isPlaying) {
// // // // // // // // // // // // //             applyKeyframePose(time);
// // // // // // // // // // // // //           }
// // // // // // // // // // // // //         }}
// // // // // // // // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // // // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // // // // // // // //         onDurationChange={setDuration}
// // // // // // // // // // // // //       />
// // // // // // // // // // // // //     </div>
// // // // // // // // // // // // //   );
// // // // // // // // // // // // // }


// // // // // // // // // // // // // // import { Line } from '@react-three/drei';
// // // // // // // // // // // // // // import React, { useState, useRef, useEffect, useCallback } from 'react';
// // // // // // // // // // // // // // import { Canvas } from '@react-three/fiber';
// // // // // // // // // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera } from '@react-three/drei';
// // // // // // // // // // // // // // import * as THREE from 'three';
// // // // // // // // // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // // // // // // // // import { Save, Camera, Play, Square, RotateCcw, Bone, Trash2, Download } from 'lucide-react';

// // // // // // // // // // // // // // function TransformableBone({ bone, position, rotation, onUpdate, selected, onSelect, color, boneRef }) {
// // // // // // // // // // // // // //   const meshRef = useRef();
// // // // // // // // // // // // // //   const controlRef = useRef();
  
// // // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // // //     if (boneRef) boneRef.current = meshRef.current;
// // // // // // // // // // // // // //   }, [boneRef]);
  
// // // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // // //     if (meshRef.current && selected && controlRef.current) {
// // // // // // // // // // // // // //       const handleChange = () => {
// // // // // // // // // // // // // //         if (meshRef.current) {
// // // // // // // // // // // // // //           onUpdate(meshRef.current.position, meshRef.current.rotation);
// // // // // // // // // // // // // //         }
// // // // // // // // // // // // // //       };
// // // // // // // // // // // // // //       controlRef.current.addEventListener('dragging-changed', handleChange);
// // // // // // // // // // // // // //       return () => controlRef.current.removeEventListener('dragging-changed', handleChange);
// // // // // // // // // // // // // //     }
// // // // // // // // // // // // // //   }, [selected, onUpdate]);
  
// // // // // // // // // // // // // //   return (
// // // // // // // // // // // // // //     <group ref={meshRef} position={position} rotation={rotation}>
// // // // // // // // // // // // // //       {selected && (
// // // // // // // // // // // // // //         <TransformControls ref={controlRef} mode="translate">
// // // // // // // // // // // // // //           <mesh onClick={() => onSelect(bone)}>
// // // // // // // // // // // // // //             <sphereGeometry args={[0.2, 16, 16]} />
// // // // // // // // // // // // // //             <meshStandardMaterial color="#ff4444" emissive="#ff0000" emissiveIntensity={0.3} />
// // // // // // // // // // // // // //           </mesh>
// // // // // // // // // // // // // //         </TransformControls>
// // // // // // // // // // // // // //       )}
// // // // // // // // // // // // // //       <mesh onClick={() => onSelect(bone)}>
// // // // // // // // // // // // // //         <sphereGeometry args={[0.12, 16, 16]} />
// // // // // // // // // // // // // //         <meshStandardMaterial color={selected ? '#ff8888' : color} />
// // // // // // // // // // // // // //       </mesh>
// // // // // // // // // // // // // //     </group>
// // // // // // // // // // // // // //   );
// // // // // // // // // // // // // // }

// // // // // // // // // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // // // // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // // // // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // // // // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // // // // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // // // // // // // // //   const [recording, setRecording] = useState(false);
// // // // // // // // // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // // // // // // // // //   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
// // // // // // // // // // // // // //   const animationRef = useRef();
// // // // // // // // // // // // // //   const bonesRef = useRef({});
// // // // // // // // // // // // // //   const lastRecordTimeRef = useRef(0);
  
// // // // // // // // // // // // // //   // Bone definitions with parent-child relationships
// // // // // // // // // // // // // //   const boneDefinitions = {
// // // // // // // // // // // // // //     root: { position: [0, 0, 0], rotation: [0, 0, 0], parent: null, color: '#888888' },
// // // // // // // // // // // // // //     torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: 'root', color: '#ffaa44' },
// // // // // // // // // // // // // //     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
// // // // // // // // // // // // // //     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // // // //     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // // // //     leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
// // // // // // // // // // // // // //     rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
// // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // //   // Capture current pose as keyframe
// // // // // // // // // // // // // //   const captureKeyframe = useCallback(() => {
// // // // // // // // // // // // // //     const newKeyframe = {
// // // // // // // // // // // // // //       time: currentTime,
// // // // // // // // // // // // // //       bones: {}
// // // // // // // // // // // // // //     };
    
// // // // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // // // //       if (bone) {
// // // // // // // // // // // // // //         newKeyframe.bones[boneName] = {
// // // // // // // // // // // // // //           position: bone.position.clone(),
// // // // // // // // // // // // // //           rotation: bone.rotation.clone()
// // // // // // // // // // // // // //         };
// // // // // // // // // // // // // //       }
// // // // // // // // // // // // // //     });
    
// // // // // // // // // // // // // //     // Add or replace keyframe at this time
// // // // // // // // // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // // // // // // //     let newKeyframes;
// // // // // // // // // // // // // //     if (existingIndex !== -1) {
// // // // // // // // // // // // // //       newKeyframes = [...keyframes];
// // // // // // // // // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // // // // // // // // //     } else {
// // // // // // // // // // // // // //       newKeyframes = [...keyframes, newKeyframe];
// // // // // // // // // // // // // //     }
    
// // // // // // // // // // // // // //     // Sort by time
// // // // // // // // // // // // // //     newKeyframes.sort((a, b) => a.time - b.time);
// // // // // // // // // // // // // //     setKeyframes(newKeyframes);
    
// // // // // // // // // // // // // //     // Visual feedback
// // // // // // // // // // // // // //     const btn = document.getElementById('captureBtn');
// // // // // // // // // // // // // //     if (btn) {
// // // // // // // // // // // // // //       btn.classList.add('bg-green-600');
// // // // // // // // // // // // // //       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
// // // // // // // // // // // // // //     }
// // // // // // // // // // // // // //   }, [currentTime, keyframes]);
  
// // // // // // // // // // // // // //   // Delete keyframe
// // // // // // // // // // // // // //   const deleteKeyframe = (time) => {
// // // // // // // // // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // //   // Update bone transform
// // // // // // // // // // // // // //   const updateBone = (boneName, position, rotation) => {
// // // // // // // // // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // // // // // // // // //     // Auto-capture keyframe when recording
// // // // // // // // // // // // // //     if (recording) {
// // // // // // // // // // // // // //       const now = Date.now();
// // // // // // // // // // // // // //       if (now - lastRecordTimeRef.current > 100) { // Capture every 100ms max
// // // // // // // // // // // // // //         lastRecordTimeRef.current = now;
// // // // // // // // // // // // // //         captureKeyframe();
// // // // // // // // // // // // // //       }
// // // // // // // // // // // // // //     }
    
// // // // // // // // // // // // // //     // Update bone transform directly for real-time feedback
// // // // // // // // // // // // // //     const bone = bonesRef.current[boneName];
// // // // // // // // // // // // // //     if (bone) {
// // // // // // // // // // // // // //       bone.position.copy(position);
// // // // // // // // // // // // // //       bone.rotation.copy(rotation);
// // // // // // // // // // // // // //     }
// // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // //   // Convert keyframes to animation data
// // // // // // // // // // // // // //   const convertToAnimationData = () => {
// // // // // // // // // // // // // //     const animationData = {
// // // // // // // // // // // // // //       name: motionName,
// // // // // // // // // // // // // //       duration: duration,
// // // // // // // // // // // // // //       loop: false,
// // // // // // // // // // // // // //       bones: {}
// // // // // // // // // // // // // //     };
    
// // // // // // // // // // // // // //     const boneNames = Object.keys(boneDefinitions);
    
// // // // // // // // // // // // // //     boneNames.forEach(boneName => {
// // // // // // // // // // // // // //       if (boneName === 'root') return;
      
// // // // // // // // // // // // // //       animationData.bones[boneName] = {
// // // // // // // // // // // // // //         rotation_z: [],
// // // // // // // // // // // // // //         rotation_x: [],
// // // // // // // // // // // // // //         rotation_y: [],
// // // // // // // // // // // // // //         position_x: [],
// // // // // // // // // // // // // //         position_y: [],
// // // // // // // // // // // // // //         position_z: []
// // // // // // // // // // // // // //       };
      
// // // // // // // // // // // // // //       // Add keyframes for this bone
// // // // // // // // // // // // // //       keyframes.forEach(kf => {
// // // // // // // // // // // // // //         const boneData = kf.bones[boneName];
// // // // // // // // // // // // // //         if (boneData) {
// // // // // // // // // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // // // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // // // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // // // // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // // // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // // // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // // // // // // // //         }
// // // // // // // // // // // // // //       });
      
// // // // // // // // // // // // // //       // Ensure start and end keyframes exist
// // // // // // // // // // // // // //       if (animationData.bones[boneName].rotation_z.length === 0) {
// // // // // // // // // // // // // //         animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
// // // // // // // // // // // // // //       }
// // // // // // // // // // // // // //     });
    
// // // // // // // // // // // // // //     return animationData;
// // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // //   // Play animation preview
// // // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // // //     if (isPlaying && keyframes.length >= 2) {
// // // // // // // // // // // // // //       const startTime = performance.now() / 1000;
// // // // // // // // // // // // // //       let lastTime = currentTime;
      
// // // // // // // // // // // // // //       const animate = () => {
// // // // // // // // // // // // // //         const now = (performance.now() / 1000 - startTime);
// // // // // // // // // // // // // //         let animTime = now % duration;
// // // // // // // // // // // // // //         setCurrentTime(animTime);
        
// // // // // // // // // // // // // //         // Find surrounding keyframes for interpolation
// // // // // // // // // // // // // //         let prevKf = keyframes[0];
// // // // // // // // // // // // // //         let nextKf = keyframes[keyframes.length - 1];
        
// // // // // // // // // // // // // //         for (let i = 0; i < keyframes.length - 1; i++) {
// // // // // // // // // // // // // //           if (animTime >= keyframes[i].time && animTime <= keyframes[i + 1].time) {
// // // // // // // // // // // // // //             prevKf = keyframes[i];
// // // // // // // // // // // // // //             nextKf = keyframes[i + 1];
// // // // // // // // // // // // // //             break;
// // // // // // // // // // // // // //           }
// // // // // // // // // // // // // //         }
        
// // // // // // // // // // // // // //         // Calculate interpolation factor
// // // // // // // // // // // // // //         const t = (animTime - prevKf.time) / (nextKf.time - prevKf.time);
        
// // // // // // // // // // // // // //         // Interpolate all bones
// // // // // // // // // // // // // //         Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // // // //           const bone = bonesRef.current[boneName];
// // // // // // // // // // // // // //           const prevBone = prevKf.bones[boneName];
// // // // // // // // // // // // // //           const nextBone = nextKf.bones[boneName];
          
// // // // // // // // // // // // // //           if (prevBone && nextBone && bone) {
// // // // // // // // // // // // // //             // Interpolate position
// // // // // // // // // // // // // //             bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
// // // // // // // // // // // // // //             bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
// // // // // // // // // // // // // //             bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
            
// // // // // // // // // // // // // //             // Interpolate rotation
// // // // // // // // // // // // // //             bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
// // // // // // // // // // // // // //             bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
// // // // // // // // // // // // // //             bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
// // // // // // // // // // // // // //           }
// // // // // // // // // // // // // //         });
        
// // // // // // // // // // // // // //         if (isPlaying) {
// // // // // // // // // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // // // // // // // // //         }
// // // // // // // // // // // // // //       };
      
// // // // // // // // // // // // // //       animate();
// // // // // // // // // // // // // //       return () => cancelAnimationFrame(animationRef.current);
// // // // // // // // // // // // // //     }
// // // // // // // // // // // // // //   }, [isPlaying, keyframes, duration]);
  
// // // // // // // // // // // // // //   // Clear recording when stopped
// // // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // // //     if (!recording) {
// // // // // // // // // // // // // //       lastRecordTimeRef.current = 0;
// // // // // // // // // // // // // //     }
// // // // // // // // // // // // // //   }, [recording]);
  
// // // // // // // // // // // // // //   // Save motion
// // // // // // // // // // // // // //   const handleSave = () => {
// // // // // // // // // // // // // //     if (keyframes.length === 0) {
// // // // // // // // // // // // // //       alert('Please add at least one keyframe before saving');
// // // // // // // // // // // // // //       return;
// // // // // // // // // // // // // //     }
    
// // // // // // // // // // // // // //     const animationData = convertToAnimationData();
// // // // // // // // // // // // // //     onSave({
// // // // // // // // // // // // // //       name: motionName,
// // // // // // // // // // // // // //       description: 'Created with Motion Editor',
// // // // // // // // // // // // // //       duration: duration,
// // // // // // // // // // // // // //       loop: false,
// // // // // // // // // // // // // //       animation_data: animationData
// // // // // // // // // // // // // //     });
// // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // //   // Reset to default pose
// // // // // // // // // // // // // //   const resetPose = () => {
// // // // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // // // //       const def = boneDefinitions[boneName];
// // // // // // // // // // // // // //       if (bone && def) {
// // // // // // // // // // // // // //         bone.position.set(def.position[0], def.position[1], def.position[2]);
// // // // // // // // // // // // // //         bone.rotation.set(def.rotation[0], def.rotation[1], def.rotation[2]);
// // // // // // // // // // // // // //       }
// // // // // // // // // // // // // //     });
// // // // // // // // // // // // // //     captureKeyframe();
// // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // //   // Clear all keyframes
// // // // // // // // // // // // // //   const clearKeyframes = () => {
// // // // // // // // // // // // // //     if (confirm('Are you sure you want to clear all keyframes?')) {
// // // // // // // // // // // // // //       setKeyframes([]);
// // // // // // // // // // // // // //     }
// // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // //   // Render bones
// // // // // // // // // // // // // //   const renderBone = (boneName) => {
// // // // // // // // // // // // // //     const def = boneDefinitions[boneName];
// // // // // // // // // // // // // //     if (!def || boneName === 'root') return null;
    
// // // // // // // // // // // // // //     // Get position relative to parent
// // // // // // // // // // // // // //     let position = new THREE.Vector3(def.position[0], def.position[1], def.position[2]);
    
// // // // // // // // // // // // // //     return (
// // // // // // // // // // // // // //       <TransformableBone
// // // // // // // // // // // // // //         key={boneName}
// // // // // // // // // // // // // //         bone={boneName}
// // // // // // // // // // // // // //         position={position}
// // // // // // // // // // // // // //         rotation={new THREE.Euler(def.rotation[0], def.rotation[1], def.rotation[2])}
// // // // // // // // // // // // // //         onUpdate={(pos, rot) => updateBone(boneName, pos, rot)}
// // // // // // // // // // // // // //         selected={selectedBone === boneName}
// // // // // // // // // // // // // //         onSelect={setSelectedBone}
// // // // // // // // // // // // // //         color={def.color}
// // // // // // // // // // // // // //         boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
// // // // // // // // // // // // // //       />
// // // // // // // // // // // // // //     );
// // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // //   return (
// // // // // // // // // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // // // // // // // // //       {/* Header */}
// // // // // // // // // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-6 py-3">
// // // // // // // // // // // // // //         <div className="flex justify-between items-center">
// // // // // // // // // // // // // //           <div className="flex items-center space-x-4">
// // // // // // // // // // // // // //             <h2 className="text-xl font-bold">Motion Editor</h2>
// // // // // // // // // // // // // //             <input
// // // // // // // // // // // // // //               type="text"
// // // // // // // // // // // // // //               value={motionName}
// // // // // // // // // // // // // //               onChange={(e) => setMotionName(e.target.value)}
// // // // // // // // // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
// // // // // // // // // // // // // //               placeholder="Motion name"
// // // // // // // // // // // // // //             />
// // // // // // // // // // // // // //           </div>
          
// // // // // // // // // // // // // //           <div className="flex space-x-2">
// // // // // // // // // // // // // //             <button
// // // // // // // // // // // // // //               onClick={() => setRecording(!recording)}
// // // // // // // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
// // // // // // // // // // // // // //                 recording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'
// // // // // // // // // // // // // //               }`}
// // // // // // // // // // // // // //             >
// // // // // // // // // // // // // //               <Camera size={16} />
// // // // // // // // // // // // // //               <span>{recording ? 'Recording...' : 'Record'}</span>
// // // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // // //             <button
// // // // // // // // // // // // // //               id="captureBtn"
// // // // // // // // // // // // // //               onClick={captureKeyframe}
// // // // // // // // // // // // // //               className="px-3 py-1 bg-yellow-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // // //             >
// // // // // // // // // // // // // //               <Bone size={16} />
// // // // // // // // // // // // // //               <span>Add Keyframe</span>
// // // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // // //             <button
// // // // // // // // // // // // // //               onClick={resetPose}
// // // // // // // // // // // // // //               className="px-3 py-1 bg-purple-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // // //             >
// // // // // // // // // // // // // //               <RotateCcw size={16} />
// // // // // // // // // // // // // //               <span>Reset Pose</span>
// // // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // // //             <button
// // // // // // // // // // // // // //               onClick={clearKeyframes}
// // // // // // // // // // // // // //               className="px-3 py-1 bg-red-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // // //             >
// // // // // // // // // // // // // //               <Trash2 size={16} />
// // // // // // // // // // // // // //               <span>Clear</span>
// // // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // // //             <button
// // // // // // // // // // // // // //               onClick={() => setIsPlaying(!isPlaying)}
// // // // // // // // // // // // // //               className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
// // // // // // // // // // // // // //                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
// // // // // // // // // // // // // //               }`}
// // // // // // // // // // // // // //             >
// // // // // // // // // // // // // //               {isPlaying ? <Square size={16} /> : <Play size={16} />}
// // // // // // // // // // // // // //               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
// // // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // // //             <button
// // // // // // // // // // // // // //               onClick={handleSave}
// // // // // // // // // // // // // //               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // // //             >
// // // // // // // // // // // // // //               <Save size={16} />
// // // // // // // // // // // // // //               <span>Save Motion</span>
// // // // // // // // // // // // // //             </button>
            
// // // // // // // // // // // // // //             <button
// // // // // // // // // // // // // //               onClick={onClose}
// // // // // // // // // // // // // //               className="px-3 py-1 bg-gray-700 rounded-lg"
// // // // // // // // // // // // // //             >
// // // // // // // // // // // // // //               Close
// // // // // // // // // // // // // //             </button>
// // // // // // // // // // // // // //           </div>
// // // // // // // // // // // // // //         </div>
        
// // // // // // // // // // // // // //         {/* Stats */}
// // // // // // // // // // // // // //         <div className="mt-2 text-xs text-gray-400 flex space-x-4">
// // // // // // // // // // // // // //           <span>🎯 Keyframes: {keyframes.length}</span>
// // // // // // // // // // // // // //           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
// // // // // // // // // // // // // //           <span>🦴 Selected: {selectedBone || 'None'}</span>
// // // // // // // // // // // // // //           {recording && <span className="text-red-400">🔴 Recording active - every move is captured!</span>}
// // // // // // // // // // // // // //         </div>
// // // // // // // // // // // // // //       </div>
      
// // // // // // // // // // // // // //       {/* 3D Viewport */}
// // // // // // // // // // // // // //       <div className="flex-1 relative">
// // // // // // // // // // // // // //         <Canvas shadows>
// // // // // // // // // // // // // //           <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// // // // // // // // // // // // // //           <OrbitControls enablePan enableZoom enableRotate />
          
// // // // // // // // // // // // // //           <ambientLight intensity={0.6} />
// // // // // // // // // // // // // //           <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // // // // // // // // //           <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
// // // // // // // // // // // // // //           <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
          
// // // // // // // // // // // // // //           {/* Render connecting lines between bones */}
// // // // // // // // // // // // // //           <group>
// // // // // // // // // // // // // //             {Object.keys(bonesRef.current).map(boneName => {
// // // // // // // // // // // // // //               const bone = bonesRef.current[boneName];
// // // // // // // // // // // // // //               const def = boneDefinitions[boneName];
// // // // // // // // // // // // // //               if (!bone || !def || !def.parent) return null;
              
// // // // // // // // // // // // // //               const parent = bonesRef.current[def.parent];
// // // // // // // // // // // // // //               if (!parent) return null;
              
// // // // // // // // // // // // // //               return (
// // // // // // // // // // // // // //                 <Line
// // // // // // // // // // // // // //                   key={`line-${boneName}`}
// // // // // // // // // // // // // //                   points={[parent.position, bone.position]}
// // // // // // // // // // // // // //                   color="#888888"
// // // // // // // // // // // // // //                   lineWidth={2}
// // // // // // // // // // // // // //                 />
// // // // // // // // // // // // // //               );
// // // // // // // // // // // // // //             })}
// // // // // // // // // // // // // //           </group>
          
// // // // // // // // // // // // // //           {/* Render all bones */}
// // // // // // // // // // // // // //           {Object.keys(boneDefinitions).map(boneName => renderBone(boneName))}
// // // // // // // // // // // // // //         </Canvas>
        
// // // // // // // // // // // // // //         {/* Instructions */}
// // // // // // // // // // // // // //         <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 text-xs max-w-sm">
// // // // // // // // // // // // // //           <p className="font-semibold mb-1">💡 How to Use:</p>
// // // // // // // // // // // // // //           <p>1. Click on any colored sphere to select a bone</p>
// // // // // // // // // // // // // //           <p>2. Use the 3D widget to move/rotate the bone</p>
// // // // // // // // // // // // // //           <p>3. Click "Add Keyframe" to save current pose</p>
// // // // // // // // // // // // // //           <p>4. Enable "Record" to auto-capture every move</p>
// // // // // // // // // // // // // //           <p>5. Click "Preview" to watch your animation</p>
// // // // // // // // // // // // // //         </div>
// // // // // // // // // // // // // //       </div>
      
// // // // // // // // // // // // // //       {/* Timeline */}
// // // // // // // // // // // // // //       <Timeline
// // // // // // // // // // // // // //         duration={duration}
// // // // // // // // // // // // // //         currentTime={currentTime}
// // // // // // // // // // // // // //         keyframes={keyframes}
// // // // // // // // // // // // // //         onTimeChange={setCurrentTime}
// // // // // // // // // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // // // // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // // // // // // // // //         onDurationChange={setDuration}
// // // // // // // // // // // // // //       />
// // // // // // // // // // // // // //     </div>
// // // // // // // // // // // // // //   );
// // // // // // // // // // // // // // }


// // // // // // // // // // // // // // // import React, { useState, useRef, useEffect } from 'react';
// // // // // // // // // // // // // // // import { Canvas } from '@react-three/fiber';
// // // // // // // // // // // // // // // import { OrbitControls, TransformControls, PerspectiveCamera } from '@react-three/drei';
// // // // // // // // // // // // // // // import * as THREE from 'three';
// // // // // // // // // // // // // // // import { Timeline } from '../AnimationTimeline/Timeline';
// // // // // // // // // // // // // // // import { Save, Camera, Play, Square, RotateCcw, Bone } from 'lucide-react';

// // // // // // // // // // // // // // // // Individual bone with transform controls
// // // // // // // // // // // // // // // function TransformableBone({ bone, position, rotation, onUpdate, selected, onSelect, color }) {
// // // // // // // // // // // // // // //   const meshRef = useRef();
// // // // // // // // // // // // // // //   const controlRef = useRef();
  
// // // // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // // // //     if (meshRef.current && selected && controlRef.current) {
// // // // // // // // // // // // // // //       controlRef.current.addEventListener('dragging-changed', (event) => {
// // // // // // // // // // // // // // //         if (meshRef.current) {
// // // // // // // // // // // // // // //           onUpdate(meshRef.current.position, meshRef.current.rotation);
// // // // // // // // // // // // // // //         }
// // // // // // // // // // // // // // //       });
// // // // // // // // // // // // // // //     }
// // // // // // // // // // // // // // //   }, [selected]);
  
// // // // // // // // // // // // // // //   return (
// // // // // // // // // // // // // // //     <group ref={meshRef} position={position} rotation={rotation}>
// // // // // // // // // // // // // // //       {selected && (
// // // // // // // // // // // // // // //         <TransformControls ref={controlRef} mode="translate">
// // // // // // // // // // // // // // //           <mesh onClick={() => onSelect(bone)}>
// // // // // // // // // // // // // // //             <sphereGeometry args={[0.15, 16, 16]} />
// // // // // // // // // // // // // // //             <meshStandardMaterial color="#ff4444" emissive="#ff0000" emissiveIntensity={0.3} />
// // // // // // // // // // // // // // //           </mesh>
// // // // // // // // // // // // // // //         </TransformControls>
// // // // // // // // // // // // // // //       )}
// // // // // // // // // // // // // // //       {/* Bone visual */}
// // // // // // // // // // // // // // //       <mesh onClick={() => onSelect(bone)}>
// // // // // // // // // // // // // // //         <sphereGeometry args={[0.1, 8, 8]} />
// // // // // // // // // // // // // // //         <meshStandardMaterial color={selected ? '#ff6666' : color} />
// // // // // // // // // // // // // // //       </mesh>
// // // // // // // // // // // // // // //       {/* Connector line to parent would go here */}
// // // // // // // // // // // // // // //     </group>
// // // // // // // // // // // // // // //   );
// // // // // // // // // // // // // // // }

// // // // // // // // // // // // // // // export function MotionEditor({ motion, onSave, onClose }) {
// // // // // // // // // // // // // // //   const [selectedBone, setSelectedBone] = useState(null);
// // // // // // // // // // // // // // //   const [keyframes, setKeyframes] = useState([]);
// // // // // // // // // // // // // // //   const [currentTime, setCurrentTime] = useState(0);
// // // // // // // // // // // // // // //   const [isPlaying, setIsPlaying] = useState(false);
// // // // // // // // // // // // // // //   const [recording, setRecording] = useState(false);
// // // // // // // // // // // // // // //   const [duration, setDuration] = useState(3.0);
// // // // // // // // // // // // // // //   const animationRef = useRef();
// // // // // // // // // // // // // // //   const bonesRef = useRef({});
  
// // // // // // // // // // // // // // //   // Bone hierarchy definition
// // // // // // // // // // // // // // //   const boneHierarchy = {
// // // // // // // // // // // // // // //     root: { position: [0, 0, 0], rotation: [0, 0, 0], children: ['torso'] },
// // // // // // // // // // // // // // //     torso: { position: [0, 1, 0], rotation: [0, 0, 0], children: ['head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] },
// // // // // // // // // // // // // // //     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], children: [] },
// // // // // // // // // // // // // // //     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], children: [] },
// // // // // // // // // // // // // // //     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], children: [] },
// // // // // // // // // // // // // // //     leftLeg: { position: [-0.3, -0.5, 0], rotation: [0, 0, 0], children: [] },
// // // // // // // // // // // // // // //     rightLeg: { position: [0.3, -0.5, 0], rotation: [0, 0, 0], children: [] }
// // // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // // //   // Update bone position
// // // // // // // // // // // // // // //   const updateBone = (boneName, position, rotation) => {
// // // // // // // // // // // // // // //     if (!bonesRef.current[boneName]) return;
    
// // // // // // // // // // // // // // //     // Capture keyframe if recording
// // // // // // // // // // // // // // //     if (recording) {
// // // // // // // // // // // // // // //       captureKeyframe();
// // // // // // // // // // // // // // //     }
    
// // // // // // // // // // // // // // //     // Update bone transform
// // // // // // // // // // // // // // //     bonesRef.current[boneName].position.copy(position);
// // // // // // // // // // // // // // //     bonesRef.current[boneName].rotation.copy(rotation);
// // // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // // //   // Capture current pose as keyframe
// // // // // // // // // // // // // // //   const captureKeyframe = () => {
// // // // // // // // // // // // // // //     const newKeyframe = {
// // // // // // // // // // // // // // //       time: currentTime,
// // // // // // // // // // // // // // //       bones: {}
// // // // // // // // // // // // // // //     };
    
// // // // // // // // // // // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // // // // //       const bone = bonesRef.current[boneName];
// // // // // // // // // // // // // // //       newKeyframe.bones[boneName] = {
// // // // // // // // // // // // // // //         position: bone.position.clone(),
// // // // // // // // // // // // // // //         rotation: bone.rotation.clone()
// // // // // // // // // // // // // // //       };
// // // // // // // // // // // // // // //     });
    
// // // // // // // // // // // // // // //     // Add or update keyframe
// // // // // // // // // // // // // // //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// // // // // // // // // // // // // // //     if (existingIndex !== -1) {
// // // // // // // // // // // // // // //       const newKeyframes = [...keyframes];
// // // // // // // // // // // // // // //       newKeyframes[existingIndex] = newKeyframe;
// // // // // // // // // // // // // // //       setKeyframes(newKeyframes);
// // // // // // // // // // // // // // //     } else {
// // // // // // // // // // // // // // //       setKeyframes([...keyframes, newKeyframe].sort((a, b) => a.time - b.time));
// // // // // // // // // // // // // // //     }
// // // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // // //   // Delete keyframe
// // // // // // // // // // // // // // //   const deleteKeyframe = (time) => {
// // // // // // // // // // // // // // //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// // // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // // //   // Convert keyframes to animation data
// // // // // // // // // // // // // // //   const convertToAnimationData = () => {
// // // // // // // // // // // // // // //     const animationData = {
// // // // // // // // // // // // // // //       bones: {},
// // // // // // // // // // // // // // //       duration: duration,
// // // // // // // // // // // // // // //       loop: false
// // // // // // // // // // // // // // //     };
    
// // // // // // // // // // // // // // //     const boneNames = Object.keys(boneHierarchy);
    
// // // // // // // // // // // // // // //     boneNames.forEach(boneName => {
// // // // // // // // // // // // // // //       animationData.bones[boneName] = {
// // // // // // // // // // // // // // //         rotation_z: [],
// // // // // // // // // // // // // // //         rotation_x: [],
// // // // // // // // // // // // // // //         rotation_y: [],
// // // // // // // // // // // // // // //         position_x: [],
// // // // // // // // // // // // // // //         position_y: [],
// // // // // // // // // // // // // // //         position_z: []
// // // // // // // // // // // // // // //       };
      
// // // // // // // // // // // // // // //       // Add keyframes for this bone
// // // // // // // // // // // // // // //       keyframes.forEach(kf => {
// // // // // // // // // // // // // // //         const boneData = kf.bones[boneName];
// // // // // // // // // // // // // // //         if (boneData) {
// // // // // // // // // // // // // // //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// // // // // // // // // // // // // // //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// // // // // // // // // // // // // // //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// // // // // // // // // // // // // // //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// // // // // // // // // // // // // // //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// // // // // // // // // // // // // // //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// // // // // // // // // // // // // // //         }
// // // // // // // // // // // // // // //       });
      
// // // // // // // // // // // // // // //       // Add start and end keyframes if missing
// // // // // // // // // // // // // // //       if (animationData.bones[boneName].rotation_z.length === 0) {
// // // // // // // // // // // // // // //         animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
// // // // // // // // // // // // // // //       }
// // // // // // // // // // // // // // //     });
    
// // // // // // // // // // // // // // //     return animationData;
// // // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // // //   // Save the motion
// // // // // // // // // // // // // // //   const handleSave = () => {
// // // // // // // // // // // // // // //     const animationData = convertToAnimationData();
// // // // // // // // // // // // // // //     onSave({
// // // // // // // // // // // // // // //       name: motion?.name || 'Custom Motion',
// // // // // // // // // // // // // // //       description: 'Created with Motion Editor',
// // // // // // // // // // // // // // //       duration: duration,
// // // // // // // // // // // // // // //       is_looping: false,
// // // // // // // // // // // // // // //       animation_data: animationData
// // // // // // // // // // // // // // //     });
// // // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // // //   // Play animation preview
// // // // // // // // // // // // // // //   useEffect(() => {
// // // // // // // // // // // // // // //     if (isPlaying) {
// // // // // // // // // // // // // // //       const startTime = performance.now() / 1000;
// // // // // // // // // // // // // // //       const animate = () => {
// // // // // // // // // // // // // // //         const now = (performance.now() / 1000 - startTime) % duration;
// // // // // // // // // // // // // // //         setCurrentTime(now);
        
// // // // // // // // // // // // // // //         // Interpolate between keyframes
// // // // // // // // // // // // // // //         if (keyframes.length >= 2) {
// // // // // // // // // // // // // // //           // Find surrounding keyframes
// // // // // // // // // // // // // // //           let prevKf = keyframes[0];
// // // // // // // // // // // // // // //           let nextKf = keyframes[keyframes.length - 1];
          
// // // // // // // // // // // // // // //           for (let i = 0; i < keyframes.length - 1; i++) {
// // // // // // // // // // // // // // //             if (now >= keyframes[i].time && now <= keyframes[i + 1].time) {
// // // // // // // // // // // // // // //               prevKf = keyframes[i];
// // // // // // // // // // // // // // //               nextKf = keyframes[i + 1];
// // // // // // // // // // // // // // //               break;
// // // // // // // // // // // // // // //             }
// // // // // // // // // // // // // // //           }
          
// // // // // // // // // // // // // // //           // Calculate interpolation factor
// // // // // // // // // // // // // // //           const t = (now - prevKf.time) / (nextKf.time - prevKf.time);
          
// // // // // // // // // // // // // // //           // Interpolate all bones
// // // // // // // // // // // // // // //           Object.keys(bonesRef.current).forEach(boneName => {
// // // // // // // // // // // // // // //             const bone = bonesRef.current[boneName];
// // // // // // // // // // // // // // //             const prevPos = prevKf.bones[boneName]?.position;
// // // // // // // // // // // // // // //             const nextPos = nextKf.bones[boneName]?.position;
// // // // // // // // // // // // // // //             const prevRot = prevKf.bones[boneName]?.rotation;
// // // // // // // // // // // // // // //             const nextRot = nextKf.bones[boneName]?.rotation;
            
// // // // // // // // // // // // // // //             if (prevPos && nextPos) {
// // // // // // // // // // // // // // //               bone.position.lerpVectors(prevPos, nextPos, t);
// // // // // // // // // // // // // // //             }
// // // // // // // // // // // // // // //             if (prevRot && nextRot) {
// // // // // // // // // // // // // // //               bone.rotation.x = prevRot.x + (nextRot.x - prevRot.x) * t;
// // // // // // // // // // // // // // //               bone.rotation.y = prevRot.y + (nextRot.y - prevRot.y) * t;
// // // // // // // // // // // // // // //               bone.rotation.z = prevRot.z + (nextRot.z - prevRot.z) * t;
// // // // // // // // // // // // // // //             }
// // // // // // // // // // // // // // //           });
// // // // // // // // // // // // // // //         }
        
// // // // // // // // // // // // // // //         if (isPlaying) {
// // // // // // // // // // // // // // //           animationRef.current = requestAnimationFrame(animate);
// // // // // // // // // // // // // // //         }
// // // // // // // // // // // // // // //       };
      
// // // // // // // // // // // // // // //       animate();
// // // // // // // // // // // // // // //       return () => cancelAnimationFrame(animationRef.current);
// // // // // // // // // // // // // // //     }
// // // // // // // // // // // // // // //   }, [isPlaying, keyframes, duration]);
  
// // // // // // // // // // // // // // //   // Render bones recursively
// // // // // // // // // // // // // // //   const renderBone = (boneName, depth = 0) => {
// // // // // // // // // // // // // // //     const boneDef = boneHierarchy[boneName];
// // // // // // // // // // // // // // //     if (!boneDef) return null;
    
// // // // // // // // // // // // // // //     return (
// // // // // // // // // // // // // // //       <TransformableBone
// // // // // // // // // // // // // // //         key={boneName}
// // // // // // // // // // // // // // //         bone={boneName}
// // // // // // // // // // // // // // //         position={new THREE.Vector3(...boneDef.position)}
// // // // // // // // // // // // // // //         rotation={new THREE.Euler(...boneDef.rotation)}
// // // // // // // // // // // // // // //         onUpdate={(pos, rot) => updateBone(boneName, pos, rot)}
// // // // // // // // // // // // // // //         selected={selectedBone === boneName}
// // // // // // // // // // // // // // //         onSelect={setSelectedBone}
// // // // // // // // // // // // // // //         color={`hsl(${depth * 30}, 70%, 50%)`}
// // // // // // // // // // // // // // //       />
// // // // // // // // // // // // // // //     );
// // // // // // // // // // // // // // //   };
  
// // // // // // // // // // // // // // //   return (
// // // // // // // // // // // // // // //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// // // // // // // // // // // // // // //       {/* Header */}
// // // // // // // // // // // // // // //       <div className="bg-gray-800 border-b border-gray-700 px-6 py-3 flex justify-between items-center">
// // // // // // // // // // // // // // //         <h2 className="text-xl font-bold">Motion Editor: {motion?.name || 'New Motion'}</h2>
// // // // // // // // // // // // // // //         <div className="flex space-x-2">
// // // // // // // // // // // // // // //           <button
// // // // // // // // // // // // // // //             onClick={() => setRecording(!recording)}
// // // // // // // // // // // // // // //             className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
// // // // // // // // // // // // // // //               recording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'
// // // // // // // // // // // // // // //             }`}
// // // // // // // // // // // // // // //           >
// // // // // // // // // // // // // // //             <Camera size={16} />
// // // // // // // // // // // // // // //             <span>{recording ? 'Recording...' : 'Record'}</span>
// // // // // // // // // // // // // // //           </button>
// // // // // // // // // // // // // // //           <button
// // // // // // // // // // // // // // //             onClick={captureKeyframe}
// // // // // // // // // // // // // // //             className="px-3 py-1 bg-yellow-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // // // //           >
// // // // // // // // // // // // // // //             <Bone size={16} />
// // // // // // // // // // // // // // //             <span>Add Keyframe</span>
// // // // // // // // // // // // // // //           </button>
// // // // // // // // // // // // // // //           <button
// // // // // // // // // // // // // // //             onClick={() => setIsPlaying(!isPlaying)}
// // // // // // // // // // // // // // //             className="px-3 py-1 bg-blue-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // // // //           >
// // // // // // // // // // // // // // //             {isPlaying ? <Square size={16} /> : <Play size={16} />}
// // // // // // // // // // // // // // //             <span>{isPlaying ? 'Stop' : 'Play'}</span>
// // // // // // // // // // // // // // //           </button>
// // // // // // // // // // // // // // //           <button
// // // // // // // // // // // // // // //             onClick={() => setCurrentTime(0)}
// // // // // // // // // // // // // // //             className="px-3 py-1 bg-gray-700 rounded-lg"
// // // // // // // // // // // // // // //           >
// // // // // // // // // // // // // // //             <RotateCcw size={16} />
// // // // // // // // // // // // // // //           </button>
// // // // // // // // // // // // // // //           <button
// // // // // // // // // // // // // // //             onClick={handleSave}
// // // // // // // // // // // // // // //             className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-2"
// // // // // // // // // // // // // // //           >
// // // // // // // // // // // // // // //             <Save size={16} />
// // // // // // // // // // // // // // //             <span>Save Motion</span>
// // // // // // // // // // // // // // //           </button>
// // // // // // // // // // // // // // //           <button
// // // // // // // // // // // // // // //             onClick={onClose}
// // // // // // // // // // // // // // //             className="px-3 py-1 bg-gray-700 rounded-lg"
// // // // // // // // // // // // // // //           >
// // // // // // // // // // // // // // //             Close
// // // // // // // // // // // // // // //           </button>
// // // // // // // // // // // // // // //         </div>
// // // // // // // // // // // // // // //       </div>
      
// // // // // // // // // // // // // // //       {/* 3D Viewport */}
// // // // // // // // // // // // // // //       <div className="flex-1 relative">
// // // // // // // // // // // // // // //         <Canvas shadows>
// // // // // // // // // // // // // // //           <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// // // // // // // // // // // // // // //           <OrbitControls enablePan enableZoom enableRotate />
          
// // // // // // // // // // // // // // //           <ambientLight intensity={0.6} />
// // // // // // // // // // // // // // //           <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // // // // // // // // // // // // //           <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
// // // // // // // // // // // // // // //           <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
          
// // // // // // // // // // // // // // //           {/* Render all bones */}
// // // // // // // // // // // // // // //           {Object.keys(boneHierarchy).map(boneName => renderBone(boneName))}
// // // // // // // // // // // // // // //         </Canvas>
        
// // // // // // // // // // // // // // //         {/* Instructions overlay */}
// // // // // // // // // // // // // // //         <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 text-xs">
// // // // // // // // // // // // // // //           <p>💡 Instructions:</p>
// // // // // // // // // // // // // // //           <p>• Click on any colored sphere to select a bone</p>
// // // // // // // // // // // // // // //           <p>• Use the 3D widget to move/rotate the bone</p>
// // // // // // // // // // // // // // //           <p>• Click "Add Keyframe" to save current pose</p>
// // // // // // // // // // // // // // //           <p>• Enable "Record" to auto-capture changes</p>
// // // // // // // // // // // // // // //         </div>
// // // // // // // // // // // // // // //       </div>
      
// // // // // // // // // // // // // // //       {/* Timeline */}
// // // // // // // // // // // // // // //       <Timeline
// // // // // // // // // // // // // // //         duration={duration}
// // // // // // // // // // // // // // //         currentTime={currentTime}
// // // // // // // // // // // // // // //         keyframes={keyframes}
// // // // // // // // // // // // // // //         onTimeChange={setCurrentTime}
// // // // // // // // // // // // // // //         onKeyframeAdd={captureKeyframe}
// // // // // // // // // // // // // // //         onKeyframeDelete={deleteKeyframe}
// // // // // // // // // // // // // // //         onDurationChange={setDuration}
// // // // // // // // // // // // // // //       />
// // // // // // // // // // // // // // //     </div>
// // // // // // // // // // // // // // //   );
// // // // // // // // // // // // // // // }