// ============================================================
// STICK FIGURE STUDIO - COMPLETE MotionEditor.jsx
// Uses shared skeleton system for perfect sync with Studio page
// Features: FK hierarchy, undo/redo, ghost frames, recording
// RESTORED: Jump Mode (Root Y lock toggle)
// FIXED: Character properly grounded at Y=0
// FIXED: Store ALL joints when adding keyframes (no empty arrays)
// ============================================================

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, TransformControls, PerspectiveCamera, Sphere, Cylinder, Box } from '@react-three/drei';
import * as THREE from 'three';
import { Timeline } from '../AnimationTimeline/Timeline';
import { CHARACTER_TYPES } from '../../constants/characterTypes';
import { 
  Save, Camera, Play, Square, RotateCcw, Bone, Trash2, List, 
  Move, RotateCw, Lock, Unlock, Eye, EyeOff,
  Globe, Undo, Redo, Target, Sparkles, Lock as LockIcon,
  MoveHorizontal, MoveVertical, AlertTriangle, Radio
} from 'lucide-react';

// Import shared skeleton system
import { 
  PROPORTIONS, 
  JOINTS, 
  DEFAULT_BIND_POSE,
  BIND_POSE_ROOT_Y,
  computeHierarchicalPose,
  sampleKeyframes
} from '../../utils/sharedSkeleton';

// ============================================================
// INTERPOLATION MODES - Animation curves
// ============================================================
const INTERPOLATION_MODES = {
  linear: t => t,
  easeIn: t => t * t,
  easeOut: t => 1 - (1 - t) * (1 - t),
  easeInOut: t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  smoothstep: t => t * t * (3 - 2 * t)
};

// ============================================================
// HELPER: Render cylinder between two points with opacity
// ============================================================
function renderBoneBetweenPoints(start, end, radius, boneColor, key, opacity = 1) {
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
        <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} transparent={opacity < 1} opacity={opacity} />
      </Cylinder>
    </group>
  );
}

// ============================================================
// CHARACTER PREVIEW with proper FK rendering
// ============================================================
function CharacterPreview({ rotations, rootPosition, color = '#ffaa44', opacity = 1 }) {
  const pose = useMemo(() => {
    return computeHierarchicalPose(rotations, rootPosition || { x: 0, y: BIND_POSE_ROOT_Y, z: 0 });
  }, [rotations, rootPosition]);
  
  const getPos = (name) => pose[name]?.position || { x: 0, y: 0, z: 0 };
  const getRot = (name) => pose[name]?.rotation || { x: 0, y: 0, z: 0 };
  
  return (
    <group>
      {/* Debug marker at pelvis position */}
      <mesh position={[getPos('pelvis').x, getPos('pelvis').y, getPos('pelvis').z]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshStandardMaterial color="red" emissive="red" emissiveIntensity={0.3} />
      </mesh>
      
      {/* Pelvis */}
      {pose.pelvis && (
        <group position={[pose.pelvis.position.x, pose.pelvis.position.y, pose.pelvis.position.z]}>
          <Box args={[PROPORTIONS.pelvisWidth, PROPORTIONS.pelvisHeight, PROPORTIONS.pelvisWidth * 0.8]}>
            <meshStandardMaterial color={PROPORTIONS.pelvisColor} roughness={0.3} transparent={opacity < 1} opacity={opacity} />
          </Box>
        </group>
      )}
      
      {/* Waist to Pelvis connection */}
      {pose.waist && pose.pelvis && (
        renderBoneBetweenPoints(pose.pelvis.position, pose.waist.position, PROPORTIONS.legThickness * 0.8, PROPORTIONS.waistColor, 'waistBone', opacity)
      )}
      
      {/* Chest to Waist connection */}
      {pose.chest && pose.waist && (
        renderBoneBetweenPoints(pose.waist.position, pose.chest.position, PROPORTIONS.armThickness, PROPORTIONS.chestColor, 'chestBone', opacity)
      )}
      
      {/* Neck */}
      {pose.neck && pose.chest && (
        renderBoneBetweenPoints(pose.chest.position, pose.neck.position, PROPORTIONS.neckRadius, PROPORTIONS.neckColor, 'neckBone', opacity)
      )}
      
      {/* Head */}
      {pose.head && (
        <group position={[pose.head.position.x, pose.head.position.y + PROPORTIONS.headRadius, pose.head.position.z]} rotation={[getRot('head').x, getRot('head').y, getRot('head').z]}>
          <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
            <meshStandardMaterial color={PROPORTIONS.headColor} roughness={0.2} transparent={opacity < 1} opacity={opacity} />
          </Sphere>
          <Sphere args={[0.05, 24, 24]} position={[-0.12, 0.1, PROPORTIONS.headRadius]}>
            <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
          </Sphere>
          <Sphere args={[0.05, 24, 24]} position={[0.12, 0.1, PROPORTIONS.headRadius]}>
            <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
          </Sphere>
          <Sphere args={[0.03, 24, 24]} position={[-0.12, 0.1, PROPORTIONS.headRadius + 0.02]}>
            <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
          </Sphere>
          <Sphere args={[0.03, 24, 24]} position={[0.12, 0.1, PROPORTIONS.headRadius + 0.02]}>
            <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
          </Sphere>
        </group>
      )}
      
      {/* Left Arm */}
      {pose.leftShoulder && pose.leftElbow && renderBoneBetweenPoints(pose.leftShoulder.position, pose.leftElbow.position, PROPORTIONS.armThickness, '#88ffaa', 'leftUpperArm', opacity)}
      {pose.leftElbow && pose.leftWrist && renderBoneBetweenPoints(pose.leftElbow.position, pose.leftWrist.position, PROPORTIONS.armThickness * 0.8, '#66ffcc', 'leftLowerArm', opacity)}
      
      {/* Right Arm */}
      {pose.rightShoulder && pose.rightElbow && renderBoneBetweenPoints(pose.rightShoulder.position, pose.rightElbow.position, PROPORTIONS.armThickness, '#88ffaa', 'rightUpperArm', opacity)}
      {pose.rightElbow && pose.rightWrist && renderBoneBetweenPoints(pose.rightElbow.position, pose.rightWrist.position, PROPORTIONS.armThickness * 0.8, '#66ffcc', 'rightLowerArm', opacity)}
      
      {/* Left Leg */}
      {pose.leftHip && pose.leftKnee && renderBoneBetweenPoints(pose.leftHip.position, pose.leftKnee.position, PROPORTIONS.legThickness, '#8866ff', 'leftUpperLeg', opacity)}
      {pose.leftKnee && pose.leftAnkle && renderBoneBetweenPoints(pose.leftKnee.position, pose.leftAnkle.position, PROPORTIONS.legThickness * 0.8, '#aa88ff', 'leftLowerLeg', opacity)}
      {pose.leftAnkle && pose.leftFoot && renderBoneBetweenPoints(pose.leftAnkle.position, pose.leftFoot.position, 0.05, '#ccaaFF', 'leftFoot', opacity)}
      
      {/* Right Leg */}
      {pose.rightHip && pose.rightKnee && renderBoneBetweenPoints(pose.rightHip.position, pose.rightKnee.position, PROPORTIONS.legThickness, '#8866ff', 'rightUpperLeg', opacity)}
      {pose.rightKnee && pose.rightAnkle && renderBoneBetweenPoints(pose.rightKnee.position, pose.rightAnkle.position, PROPORTIONS.legThickness * 0.8, '#aa88ff', 'rightLowerLeg', opacity)}
      {pose.rightAnkle && pose.rightFoot && renderBoneBetweenPoints(pose.rightAnkle.position, pose.rightFoot.position, 0.05, '#ccaaFF', 'rightFoot', opacity)}
      
      {/* Joint spheres for visual feedback */}
      {Object.entries(pose).map(([name, data]) => (
        <Sphere key={name} args={[PROPORTIONS.jointRadius * 0.8, 12, 12]} position={[data.position.x, data.position.y, data.position.z]}>
          <meshStandardMaterial color="#ffaa66" roughness={0.3} transparent={opacity < 1} opacity={opacity * 0.5} />
        </Sphere>
      ))}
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
// COMMAND CLASS FOR UNDO/REDO
// ============================================================
class TransformCommand {
  constructor(jointName, oldRotation, newRotation, oldRootPosition, newRootPosition, onUpdate, onRootUpdate) {
    this.jointName = jointName;
    this.oldRotation = oldRotation ? { ...oldRotation } : null;
    this.newRotation = newRotation ? { ...newRotation } : null;
    this.oldRootPosition = oldRootPosition ? { ...oldRootPosition } : null;
    this.newRootPosition = newRootPosition ? { ...newRootPosition } : null;
    this.onUpdate = onUpdate;
    this.onRootUpdate = onRootUpdate;
  }
  
  execute() {
    if (this.jointName && this.onUpdate && this.newRotation) {
      this.onUpdate(this.jointName, this.newRotation);
    }
    if (this.onRootUpdate && this.newRootPosition) {
      this.onRootUpdate(this.newRootPosition);
    }
  }
  
  undo() {
    if (this.jointName && this.onUpdate && this.oldRotation) {
      this.onUpdate(this.jointName, this.oldRotation);
    }
    if (this.onRootUpdate && this.oldRootPosition) {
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
  
  push(command) {
    this.undoStack.push(command);
    this.redoStack = [];
    if (this.undoStack.length > this.maxSize) this.undoStack.shift();
  }
  
  executeAndPush(command) {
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
// TRANSFORMABLE JOINT - With FK support
// ============================================================
function TransformableJoint({ 
  joint, rotation, onRotatePreview, onRotateCommit, 
  onTranslatePreview, onTranslateCommit, selected, onSelect, 
  color, transformSpace, axisLock, visible, locked, 
  snapEnabled, snapValue, strictMode, onStrictViolation, 
  rootPosition, allRotations, pelvisTransformMode 
}) {
  const groupRef = useRef();
  const dragStartState = useRef(null);
  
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
  
  // Get current world position from FK system
  const currentPos = useMemo(() => {
    const pose = computeHierarchicalPose(allRotations || {}, rootPosition || { x: 0, y: BIND_POSE_ROOT_Y, z: 0 });
    return pose[joint.name]?.position || { x: 0, y: 0, z: 0 };
  }, [allRotations, rootPosition, joint.name]);
  
  const currentRot = rotation || { x: 0, y: 0, z: 0 };
  
  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.set(currentPos.x, currentPos.y, currentPos.z);
      groupRef.current.rotation.set(currentRot.x, currentRot.y, currentRot.z);
    }
  }, [currentPos, currentRot]);
  
  if (!visible) return null;
  
  // Determine transform mode
  let transformMode = 'rotate';
  if (joint.name === 'pelvis') {
    transformMode = pelvisTransformMode === 'translate' ? 'translate' : 'rotate';
  } else {
    transformMode = 'rotate';
  }
  
  const getAxisVisibility = () => {
    switch(axisLock) {
      case 'x': return { showX: true, showY: false, showZ: false };
      case 'y': return { showX: false, showY: true, showZ: false };
      case 'z': return { showX: false, showY: false, showZ: true };
      case 'xy': return { showX: true, showY: true, showZ: false };
      case 'xz': return { showX: true, showY: false, showZ: true };
      case 'yz': return { showX: false, showY: true, showZ: true };
      default: return { showX: true, showY: true, showZ: true };
    }
  };
  
  const handleTransformPreview = () => {
    if (!groupRef.current) return;
    
    if (joint.name === 'pelvis' && transformMode === 'translate' && onTranslatePreview) {
      const newPos = groupRef.current.position;
      onTranslatePreview({ x: newPos.x, y: newPos.y, z: newPos.z });
    } else if (onRotatePreview) {
      let newRot = groupRef.current.rotation;
      let validated = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
      onRotatePreview(joint.name, validated);
    }
  };
  
  const handleDragStart = () => {
    if (locked) return;
    dragStartState.current = {
      rotation: { x: currentRot.x, y: currentRot.y, z: currentRot.z },
      rootPosition: { ...rootPosition }
    };
  };
  
  const handleDragEnd = () => {
    if (locked || !dragStartState.current || !groupRef.current) {
      dragStartState.current = null;
      return;
    }
    
    const before = dragStartState.current;
    
    if (joint.name === 'pelvis' && transformMode === 'translate' && onTranslateCommit) {
      const newPos = groupRef.current.position;
      const afterPos = { x: newPos.x, y: newPos.y, z: newPos.z };
      onTranslateCommit(before.rootPosition, afterPos);
    } else if (onRotateCommit) {
      let newRot = groupRef.current.rotation;
      let afterRot = validateRotation({ x: newRot.x, y: newRot.y, z: newRot.z });
      onRotateCommit(joint.name, before.rotation, afterRot);
    }
    
    dragStartState.current = null;
  };
  
  return (
    <>
      <group ref={groupRef} position={[currentPos.x, currentPos.y, currentPos.z]} rotation={[currentRot.x, currentRot.y, currentRot.z]}>
        <mesh onClick={() => !locked && onSelect(joint.name)}>
          <sphereGeometry args={[PROPORTIONS.jointRadius * 1.2, 24, 24]} />
          <meshStandardMaterial 
            color={locked ? '#666666' : (selected ? '#ff6666' : color)} 
            emissive={selected ? '#ff0000' : '#000000'} 
            emissiveIntensity={selected ? 0.3 : 0} 
            transparent={locked} 
            opacity={locked ? 0.5 : 1} 
          />
        </mesh>
        {selected && !locked && (
          <mesh>
            <ringGeometry args={[0.22, 0.26, 32]} />
            <meshStandardMaterial color="#ff6666" emissive="#ff0000" emissiveIntensity={0.5} side={THREE.DoubleSide} />
          </mesh>
        )}
      </group>
      {selected && !locked && groupRef.current && (
        <TransformControls 
          object={groupRef.current} 
          mode={transformMode} 
          space={transformSpace === 'world' ? 'world' : 'local'} 
          size={0.6} 
          {...getAxisVisibility()} 
          onMouseDown={handleDragStart}
          onObjectChange={handleTransformPreview}
          onMouseUp={handleDragEnd}
        />
      )}
    </>
  );
}

// ============================================================
// BONE PANEL - Recursive depth calculation
// ============================================================
function getDepth(jointName) {
  let depth = 0;
  let current = JOINTS.find(j => j.name === jointName);
  while (current?.parent) {
    depth++;
    current = JOINTS.find(j => j.name === current.parent);
  }
  return depth;
}

function BonePanel({ selectedJoint, onSelectJoint, onToggleVisibility, onToggleLock, jointVisibility, jointLock }) {
  return (
    <div className="bg-gray-800 rounded-lg p-3">
      <h3 className="text-sm font-semibold mb-2 flex items-center"><Bone size={14} className="mr-2" />Skeleton Hierarchy</h3>
      <div className="space-y-1 max-h-48 overflow-y-auto">
        {JOINTS.map(joint => {
          const isVisible = jointVisibility[joint.name] !== false;
          const isLocked = jointLock[joint.name] === true;
          const depth = getDepth(joint.name);
          const indent = depth * 16;
          return (
            <div 
              key={joint.name} 
              className={`flex items-center justify-between p-1 rounded cursor-pointer hover:bg-gray-700 ${selectedJoint === joint.name ? 'bg-blue-600' : ''}`} 
              onClick={() => onSelectJoint(joint.name)} 
              style={{ paddingLeft: 4 + indent }}
            >
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: joint.color }} />
                <span className="text-xs">{joint.name}</span>
              </div>
              <div className="flex space-x-1">
                <button onClick={(e) => { e.stopPropagation(); onToggleVisibility(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded">
                  {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                </button>
                <button onClick={(e) => { e.stopPropagation(); onToggleLock(joint.name); }} className="p-0.5 hover:bg-gray-600 rounded">
                  {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// ONION SKIN (Ghost frames)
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
            rootPosition={ghost.keyframe.rootPosition || rootPosition} 
            color={ghost.color} 
            opacity={ghost.opacity}
          />
        </group>
      ))}
    </>
  );
}

// ============================================================
// MAIN MOTION EDITOR COMPONENT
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
  const [rootPosition, setRootPosition] = useState({ x: 0, y: BIND_POSE_ROOT_Y, z: 0 });
  const [characterType, setCharacterType] = useState(() => {
    const saved = localStorage.getItem('preferredCharacterType');
    return saved || CHARACTER_TYPES.ADVANCED;
  });
  const [pelvisTransformMode, setPelvisTransformMode] = useState('translate');
  const [interpolationMode, setInterpolationMode] = useState('linear');
  const [jumpMode, setJumpMode] = useState(false);
  
  const animationStartTimeRef = useRef(0);
  const lastKeyframeTimeRef = useRef(0);
  const commandHistory = useRef(new CommandHistory());
  const violationTimeoutRef = useRef(null);
  const isApplyingPoseRef = useRef(false);
  const recordingIntervalRef = useRef(null);
  
  // Load initial rotations from motion prop
  useEffect(() => {
    if (motion?.animation_data?.joints) {
      const loadedRotations = {};
      Object.entries(motion.animation_data.joints).forEach(([name, data]) => {
        if (data.x && data.x.length > 0) {
          loadedRotations[name] = { 
            x: data.x[0][1], 
            y: data.y?.[0]?.[1] || 0, 
            z: data.z?.[0]?.[1] || 0 
          };
        } else {
          loadedRotations[name] = { x: 0, y: 0, z: 0 };
        }
      });
      setJointRotations(loadedRotations);
      if (motion.animation_data.duration) setDuration(motion.animation_data.duration);
      if (motion.animation_data.rootPosition) {
        if (typeof motion.animation_data.rootPosition === 'object' && !Array.isArray(motion.animation_data.rootPosition.x)) {
          setRootPosition(motion.animation_data.rootPosition);
        } else if (motion.animation_data.rootPosition.x && motion.animation_data.rootPosition.x.length > 0) {
          setRootPosition({ 
            x: motion.animation_data.rootPosition.x[0][1], 
            y: motion.animation_data.rootPosition.y[0][1] ?? BIND_POSE_ROOT_Y, 
            z: motion.animation_data.rootPosition.z[0][1] 
          });
        }
      }
    } else {
      // Reset to bind pose if no motion data
      setRootPosition({ ...DEFAULT_BIND_POSE.rootPosition });
      setJointRotations({ ...DEFAULT_BIND_POSE.rotations });
    }
    commandHistory.current.clear();
  }, [motion]);
  
  const handleStrictViolation = useCallback((message) => {
    setStrictViolation(message);
    if (violationTimeoutRef.current) clearTimeout(violationTimeoutRef.current);
    violationTimeoutRef.current = setTimeout(() => setStrictViolation(null), 2000);
  }, []);
  
  // Preview functions (visual updates only, no undo)
  const handleRotatePreview = useCallback((jointName, rotation) => {
    setJointRotations(prev => ({ ...prev, [jointName]: rotation }));
  }, []);
  
  const handleTranslatePreview = useCallback((position) => {
    // Root Y lock unless jump mode
    if (!jumpMode && position.y !== BIND_POSE_ROOT_Y) {
      position = { ...position, y: BIND_POSE_ROOT_Y };
    }
    setRootPosition(position);
  }, [jumpMode]);
  
  // Commit functions (create undo commands)
  const handleRotateCommit = useCallback((jointName, oldRotation, newRotation) => {
    if (oldRotation.x === newRotation.x && oldRotation.y === newRotation.y && oldRotation.z === newRotation.z) return;
    
    const command = new TransformCommand(
      jointName, oldRotation, newRotation, null, null,
      (name, rot) => { setJointRotations(prev => ({ ...prev, [name]: rot })); },
      null
    );
    commandHistory.current.push(command);
    
    if ((autoKeyframe || isRecording) && !isPlaying) {
      captureKeyframe();
    }
  }, [autoKeyframe, isRecording, isPlaying]);
  
  const handleTranslateCommit = useCallback((oldRootPosition, newRootPosition) => {
    // Root Y lock unless jump mode
    let clampedPos = { ...newRootPosition };
    if (!jumpMode) {
      clampedPos.y = BIND_POSE_ROOT_Y;
    }
    
    if (oldRootPosition.x === clampedPos.x && oldRootPosition.y === clampedPos.y && oldRootPosition.z === clampedPos.z) return;
    
    const command = new TransformCommand(
      null, null, null, oldRootPosition, clampedPos,
      null,
      (pos) => { setRootPosition(pos); }
    );
    commandHistory.current.push(command);
    
    if ((autoKeyframe || isRecording) && !isPlaying) {
      captureKeyframe();
    }
  }, [autoKeyframe, isRecording, isPlaying, jumpMode]);
  
  // ============================================================
  // FIXED: captureKeyframe - Stores ALL joints, not just changed ones
  // ============================================================
  const captureKeyframe = useCallback(() => {
    setKeyframes(prev => {
      // CRITICAL FIX: Store ALL joints with their current values
      // This prevents interpolation issues in Studio page
      const allJoints = {};
      
      JOINTS.forEach(joint => {
        const rot = jointRotations[joint.name];
        if (rot) {
          allJoints[joint.name] = {
            x: rot.x,
            y: rot.y,
            z: rot.z
          };
        } else {
          allJoints[joint.name] = { x: 0, y: 0, z: 0 };
        }
      });
      
      const newKeyframe = { 
        time: currentTime, 
        joints: allJoints,  // Store ALL joints (every joint has a value)
        rootPosition: { ...rootPosition }
      };
      
      const existingIndex = prev.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
      let updated;
      
      if (existingIndex !== -1) {
        // Replace existing keyframe
        updated = [...prev.slice(0, existingIndex), newKeyframe, ...prev.slice(existingIndex + 1)];
      } else {
        // Add new keyframe
        updated = [...prev, newKeyframe];
      }
      
      // Sort by time
      updated.sort((a, b) => a.time - b.time);
      
      // Visual feedback
      const btn = document.getElementById('captureBtn');
      if (btn) { 
        btn.classList.add('bg-green-600'); 
        setTimeout(() => btn.classList.remove('bg-green-600'), 200); 
      }
      
      return updated;
    });
  }, [currentTime, jointRotations, rootPosition, JOINTS]);
  
  // ============================================================
  // FIXED: applyKeyframePose - Handles interpolation for ALL joints
  // ============================================================
  const applyKeyframePose = useCallback((time) => {
    if (isApplyingPoseRef.current || keyframes.length === 0) return;
    isApplyingPoseRef.current = true;
    
    try {
      let prevKf = null, nextKf = null;
      for (let i = 0; i < keyframes.length; i++) {
        if (keyframes[i].time <= time) prevKf = keyframes[i];
        if (keyframes[i].time >= time && !nextKf) nextKf = keyframes[i];
      }
      if (!prevKf) prevKf = keyframes[0];
      if (!nextKf) nextKf = keyframes[keyframes.length - 1];
      
      let t = 0;
      if (prevKf.time !== nextKf.time) t = (time - prevKf.time) / (nextKf.time - prevKf.time);
      
      // Apply interpolation curve
      const easeFn = INTERPOLATION_MODES[interpolationMode] || INTERPOLATION_MODES.linear;
      const easedT = easeFn(t);
      
      const newRotations = {};
      
      // Interpolate ALL joints (every joint now exists in keyframes)
      JOINTS.forEach(joint => {
        const jointName = joint.name;
        
        if (jointLock[jointName]) {
          // Keep existing rotation if locked
          if (jointRotations[jointName]) {
            newRotations[jointName] = { ...jointRotations[jointName] };
          }
          return;
        }
        
        const prevRot = prevKf.joints?.[jointName];
        const nextRot = nextKf.joints?.[jointName];
        
        if (prevRot && nextRot) {
          newRotations[jointName] = {
            x: prevRot.x + (nextRot.x - prevRot.x) * easedT,
            y: prevRot.y + (nextRot.y - prevRot.y) * easedT,
            z: prevRot.z + (nextRot.z - prevRot.z) * easedT,
          };
        } else if (prevRot) {
          newRotations[jointName] = { ...prevRot };
        } else if (nextRot) {
          newRotations[jointName] = { ...nextRot };
        } else {
          newRotations[jointName] = { x: 0, y: 0, z: 0 };
        }
      });
      
      // Interpolate root position
      let newRootPosition = { ...rootPosition };
      if (prevKf.rootPosition && nextKf.rootPosition) {
        newRootPosition = {
          x: prevKf.rootPosition.x + (nextKf.rootPosition.x - prevKf.rootPosition.x) * easedT,
          y: prevKf.rootPosition.y + (nextKf.rootPosition.y - prevKf.rootPosition.y) * easedT,
          z: prevKf.rootPosition.z + (nextKf.rootPosition.z - prevKf.rootPosition.z) * easedT,
        };
      } else if (prevKf.rootPosition) {
        newRootPosition = { ...prevKf.rootPosition };
      } else if (nextKf.rootPosition) {
        newRootPosition = { ...nextKf.rootPosition };
      }
      
      // Root Y lock during playback unless jump mode
      if (!jumpMode) {
        newRootPosition.y = BIND_POSE_ROOT_Y;
      }
      
      setJointRotations(prev => ({ ...prev, ...newRotations }));
      setRootPosition(newRootPosition);
    } finally {
      setTimeout(() => { isApplyingPoseRef.current = false; }, 16);
    }
  }, [keyframes, jointLock, rootPosition, interpolationMode, jumpMode, JOINTS]);
  
  // Animation loop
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
        if (isPlaying) frameId = requestAnimationFrame(animate);
        else animationStartTimeRef.current = 0;
      };
      
      frameId = requestAnimationFrame(animate);
      return () => { if (frameId) cancelAnimationFrame(frameId); };
    } else {
      animationStartTimeRef.current = 0;
    }
  }, [isPlaying, keyframes.length, duration, applyKeyframePose]);
  
  // Recording
  useEffect(() => {
    if (isRecording) {
      recordingIntervalRef.current = setInterval(() => {
        captureKeyframe();
      }, 100);
      return () => {
        if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
      };
    } else {
      if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
    }
  }, [isRecording, captureKeyframe]);
  
  const handleUndo = () => { commandHistory.current.undo(); };
  const handleRedo = () => { commandHistory.current.redo(); };
  
  // ============================================================
  // FIXED: convertToAnimationData - Ensures all joints have keyframes
  // ============================================================
  const convertToAnimationData = () => {
    const data = { name: motionName, duration, loop: true, joints: {} };
    
    // Initialize ALL joints with empty arrays
    JOINTS.forEach(j => { 
      data.joints[j.name] = { x: [], y: [], z: [] }; 
    });
    
    const rootPosData = { x: [], y: [], z: [] };
    
    // Sort keyframes by time to ensure proper order
    const sortedKeyframes = [...keyframes].sort((a, b) => a.time - b.time);
    
    sortedKeyframes.forEach(kf => {
      // Store ALL joints from the keyframe
      JOINTS.forEach(joint => {
        const rot = kf.joints[joint.name];
        if (rot) {
          data.joints[joint.name].x.push([kf.time, rot.x]);
          data.joints[joint.name].y.push([kf.time, rot.y]);
          data.joints[joint.name].z.push([kf.time, rot.z]);
        } else {
          // If a joint is missing (shouldn't happen after fix), store zero
          data.joints[joint.name].x.push([kf.time, 0]);
          data.joints[joint.name].y.push([kf.time, 0]);
          data.joints[joint.name].z.push([kf.time, 0]);
        }
      });
      
      // Store root position
      if (kf.rootPosition) {
        rootPosData.x.push([kf.time, kf.rootPosition.x]);
        rootPosData.y.push([kf.time, kf.rootPosition.y]);
        rootPosData.z.push([kf.time, kf.rootPosition.z]);
      }
    });
    
    if (rootPosData.x.length > 0) {
      data.rootPosition = rootPosData;
    }
    
    return data;
  };
  
  const handleSave = () => {
    if (keyframes.length === 0) { alert('Please add at least one keyframe before saving'); return; }
    const animationData = convertToAnimationData();
    onSave({ name: motionName, duration, loop: true, animation_data: animationData });
  };
  
  const deleteKeyframe = (time) => setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
  
  const resetPose = () => {
    const rootCommand = new TransformCommand(
      null, null, null, rootPosition, { ...DEFAULT_BIND_POSE.rootPosition },
      null,
      (pos) => { setRootPosition(pos); }
    );
    commandHistory.current.executeAndPush(rootCommand);
    
    Object.keys(jointRotations).forEach(jointName => {
      const oldRot = jointRotations[jointName];
      const bindRot = DEFAULT_BIND_POSE.rotations[jointName];
      if (oldRot && (oldRot.x !== bindRot.x || oldRot.y !== bindRot.y || oldRot.z !== bindRot.z)) {
        const rotCommand = new TransformCommand(
          jointName, oldRot, { ...bindRot }, null, null,
          (name, rot) => { setJointRotations(prev => ({ ...prev, [name]: rot })); },
          null
        );
        commandHistory.current.executeAndPush(rotCommand);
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
      {/* Header Toolbar */}
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-2">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <div className="flex items-center space-x-4">
            <h2 className="text-xl font-bold">FK Animation Studio</h2>
            <input 
              type="text" 
              value={motionName} 
              onChange={(e) => setMotionName(e.target.value)} 
              className="px-3 py-1 bg-gray-700 rounded-lg text-sm" 
              placeholder="Motion name" 
            />
          </div>
          <div className="flex space-x-2 flex-wrap gap-1">
            {/* Character Type */}
            <div className="flex bg-gray-700 rounded-lg p-1">
              <button onClick={() => { setCharacterType(CHARACTER_TYPES.CLASSIC); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-600' : ''}`}>🟢 Classic</button>
              <button onClick={() => { setCharacterType(CHARACTER_TYPES.ADVANCED); localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED); }} className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-600' : ''}`}>🔥 Advanced</button>
            </div>
            
            {/* Transform Mode */}
            <div className="flex bg-gray-700 rounded-lg p-1">
              <button onClick={() => setTransformMode('translate')} className={`px-2 py-1 rounded ${transformMode === 'translate' ? 'bg-blue-600' : ''}`} title="Move (G)"><Move size={14} /></button>
              <button onClick={() => setTransformMode('rotate')} className={`px-2 py-1 rounded ${transformMode === 'rotate' ? 'bg-blue-600' : ''}`} title="Rotate (R)"><RotateCw size={14} /></button>
            </div>
            
            {/* Pelvis Transform Mode Toggle */}
            {selectedJoint === 'pelvis' && (
              <div className="flex bg-gray-700 rounded-lg p-1 ml-2">
                <button onClick={() => setPelvisTransformMode('translate')} className={`px-2 py-1 rounded flex items-center space-x-1 text-xs ${pelvisTransformMode === 'translate' ? 'bg-green-600' : ''}`}>
                  <Move size={12} /><span>Move Body</span>
                </button>
                <button onClick={() => setPelvisTransformMode('rotate')} className={`px-2 py-1 rounded flex items-center space-x-1 text-xs ${pelvisTransformMode === 'rotate' ? 'bg-blue-600' : ''}`}>
                  <RotateCw size={12} /><span>Rotate Pelvis</span>
                </button>
              </div>
            )}
            
            {/* Space Toggle */}
            <button onClick={() => setTransformSpace(transformSpace === 'world' ? 'local' : 'world')} className="px-2 py-1 bg-gray-700 rounded-lg flex items-center space-x-1 text-xs">
              <Globe size={14} /><span>{transformSpace === 'world' ? 'World' : 'Local'}</span>
            </button>
            
            {/* Axis Locking - All options restored */}
            <div className="flex bg-gray-700 rounded-lg p-1">
              {['none', 'x', 'y', 'z', 'xy', 'xz', 'yz'].map(lock => (
                <button key={lock} onClick={() => setAxisLock(lock)} className={`px-2 py-1 rounded text-xs ${axisLock === lock ? 'bg-blue-600' : ''}`}>
                  {lock === 'none' ? 'None' : lock.toUpperCase()}
                </button>
              ))}
            </div>
            
            {/* Camera Locks */}
            <div className="flex bg-gray-700 rounded-lg p-1">
              <button onClick={() => setCameraLockHorizontal(!cameraLockHorizontal)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockHorizontal ? 'bg-yellow-600' : ''}`}>
                <MoveHorizontal size={12} /><LockIcon size={10} />
              </button>
              <button onClick={() => setCameraLockVertical(!cameraLockVertical)} className={`px-2 py-1 rounded flex items-center space-x-1 ${cameraLockVertical ? 'bg-yellow-600' : ''}`}>
                <MoveVertical size={12} /><LockIcon size={10} />
              </button>
            </div>
            
            {/* Strict Mode */}
            <button onClick={() => setStrictMode(!strictMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${strictMode ? 'bg-red-600' : 'bg-gray-700'}`}>
              <AlertTriangle size={12} /><span>Strict</span>
            </button>
            
            {/* Snapping */}
            <button onClick={() => setSnapEnabled(!snapEnabled)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${snapEnabled ? 'bg-cyan-600' : 'bg-gray-700'}`}>
              <Target size={14} /><span>Snap</span>
            </button>
            {snapEnabled && (
              <select value={snapValue} onChange={(e) => setSnapValue(parseFloat(e.target.value))} className="px-1 py-1 bg-gray-700 rounded text-xs">
                <option value={0.05}>5°</option><option value={0.1}>10°</option><option value={0.25}>25°</option><option value={0.5}>45°</option>
              </select>
            )}
            
            {/* Interpolation Mode */}
            <select 
              value={interpolationMode} 
              onChange={(e) => setInterpolationMode(e.target.value)} 
              className="px-2 py-1 bg-gray-700 rounded-lg text-xs"
            >
              <option value="linear">Linear</option>
              <option value="easeIn">Ease In</option>
              <option value="easeOut">Ease Out</option>
              <option value="easeInOut">Ease In/Out</option>
              <option value="smoothstep">Smoothstep</option>
            </select>
            
            {/* JUMP MODE BUTTON - RESTORED */}
            <button onClick={() => setJumpMode(!jumpMode)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${jumpMode ? 'bg-orange-600' : 'bg-gray-700'}`}>
              <Radio size={14} /><span>{jumpMode ? 'Jump' : 'Ground'}</span>
            </button>
            
            {/* Record Button */}
            <button onClick={() => setIsRecording(!isRecording)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${isRecording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'}`}>
              <Radio size={14} /><span>Record</span>
            </button>
            
            {/* Auto Keyframe */}
            <button onClick={() => setAutoKeyframe(!autoKeyframe)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${autoKeyframe ? 'bg-green-600' : 'bg-gray-700'}`}>
              <Camera size={14} /><span>Auto Key</span>
            </button>
            
            {/* Onion Skin */}
            <button onClick={() => setShowOnionSkin(!showOnionSkin)} className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-xs ${showOnionSkin ? 'bg-purple-600' : 'bg-gray-700'}`}>
              <Sparkles size={14} /><span>Ghost</span>
            </button>
            
            {/* Undo/Redo */}
            <button onClick={handleUndo} disabled={!commandHistory.current.canUndo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Undo (Ctrl+Z)"><Undo size={14} /></button>
            <button onClick={handleRedo} disabled={!commandHistory.current.canRedo()} className="px-2 py-1 bg-gray-700 rounded-lg disabled:opacity-50" title="Redo (Ctrl+Y)"><Redo size={14} /></button>
            
            {/* Capture Keyframe */}
            <button id="captureBtn" onClick={captureKeyframe} className="px-2 py-1 bg-yellow-600 rounded-lg flex items-center space-x-1 text-xs" title="Add Keyframe (K)">
              <Bone size={14} /><span>Add Key</span>
            </button>
            
            {/* Reset Pose */}
            <button onClick={resetPose} className="px-2 py-1 bg-purple-600 rounded-lg" title="Reset to default pose"><RotateCcw size={14} /></button>
            
            {/* Play/Preview */}
            <button onClick={() => setIsPlaying(!isPlaying)} className={`px-3 py-1 rounded-lg flex items-center space-x-1 ${isPlaying ? 'bg-orange-600' : 'bg-blue-600'}`}>
              {isPlaying ? <Square size={14} /> : <Play size={14} />}<span>{isPlaying ? 'Stop' : 'Preview'}</span>
            </button>
            
            {/* Save */}
            <button onClick={handleSave} className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-1"><Save size={14} /><span>Save</span></button>
            
            {/* Close */}
            <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">Close</button>
          </div>
        </div>
        
        {/* Status Bar */}
        <div className="mt-1 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
          <span>🎯 Keyframes: {keyframes.length}</span>
          <span>⏱️ Duration: {duration.toFixed(1)}s</span>
          <span>🦴 Selected: {selectedJoint || 'None'}</span>
          <span>📍 Root: ({rootPosition.x.toFixed(2)}, {rootPosition.y.toFixed(2)})</span>
          <span>🔧 Mode: {transformMode}</span>
          <span>🔒 Lock: {axisLock.toUpperCase()}</span>
          <span>📐 Curve: {interpolationMode}</span>
          {strictMode && <span className="text-red-400">⚠️ Strict Mode</span>}
          {autoKeyframe && <span className="text-green-400">⚡ Auto-Key</span>}
          {isRecording && <span className="text-red-400 animate-pulse">🔴 RECORDING</span>}
          {jumpMode && <span className="text-orange-400">🚀 Jump Mode</span>}
        </div>
      </div>
      
      {/* Main Content: 3D View + Side Panel */}
      <div className="flex-1 flex min-h-0">
        {/* 3D Canvas */}
        <div className="flex-1 relative">
          <Canvas shadows>
            <PerspectiveCamera makeDefault position={[3, 2.5, 4]} />
            <CustomOrbitControls cameraLockHorizontal={cameraLockHorizontal} cameraLockVertical={cameraLockVertical} />
            <ambientLight intensity={0.6} />
            <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
            <pointLight position={[-2, 3, 4]} intensity={0.5} />
            {/* Ground plane at Y=0 */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
              <planeGeometry args={[10, 10]} />
              <meshStandardMaterial color="#1a1a2e" />
            </mesh>
            <gridHelper args={[10, 20, '#3f51b5', '#2a2a4e']} position={[0, 0, 0]} />
            
            {/* Main Character */}
            <CharacterPreview rotations={jointRotations} rootPosition={rootPosition} color="#ffaa44" />
            
            {/* Ghost Frames */}
            {showOnionSkin && (
              <OnionSkin keyframes={keyframes} currentTime={currentTime} isPlaying={isPlaying} rootPosition={rootPosition} opacity={onionSkinOpacity} />
            )}
            
            {/* Transformable Joints */}
            {JOINTS.map(joint => (
              <TransformableJoint 
                key={joint.name} 
                joint={joint} 
                rotation={jointRotations[joint.name]} 
                onRotatePreview={handleRotatePreview}
                onRotateCommit={handleRotateCommit}
                onTranslatePreview={handleTranslatePreview}
                onTranslateCommit={handleTranslateCommit}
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
                pelvisTransformMode={pelvisTransformMode}
              />
            ))}
          </Canvas>
          
          {/* Help Text */}
          <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-2 text-xs pointer-events-none">
            <p className="font-semibold">💡 FK Animation System:</p>
            <p>• <span className="text-orange-400">Pelvis</span> → Move Body / Rotate hips</p>
            <p>• <span className="text-yellow-400">Waist</span> → Bend lower spine</p>
            <p>• <span className="text-green-400">Chest</span> → Upper torso orientation</p>
            <p>• <span className="text-blue-400">Neck</span> + <span className="text-purple-400">Head</span> → Look/nod naturally</p>
            <p className="text-cyan-400 mt-1">✓ Every keyframe stores ALL joints for perfect interpolation!</p>
          </div>
        </div>
        
        {/* Right Side Panel */}
        <div className="w-64 bg-gray-800 border-l border-gray-700 p-3 overflow-y-auto flex flex-col gap-4">
          <BonePanel 
            selectedJoint={selectedJoint} 
            onSelectJoint={setSelectedJoint} 
            onToggleVisibility={toggleJointVisibility} 
            onToggleLock={toggleJointLock} 
            jointVisibility={jointVisibility} 
            jointLock={jointLock} 
          />
          
          {showOnionSkin && (
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Ghost Opacity: {Math.round(onionSkinOpacity * 100)}%</label>
              <input type="range" min="0.1" max="0.6" step="0.05" value={onionSkinOpacity} onChange={(e) => setOnionSkinOpacity(parseFloat(e.target.value))} className="w-full" />
            </div>
          )}
          
          <button onClick={() => setShowKeyframeList(!showKeyframeList)} className="w-full px-3 py-2 bg-gray-700 rounded-lg text-sm flex items-center justify-center space-x-2">
            <List size={14} /><span>Keyframes ({keyframes.length})</span>
          </button>
          
          {showKeyframeList && (
            <div className="max-h-32 overflow-y-auto space-y-1 bg-gray-900 rounded-lg p-2">
              {keyframes.map((kf, idx) => (
                <div key={idx} className="flex justify-between items-center text-xs p-1 hover:bg-gray-700 rounded">
                  <span>{kf.time.toFixed(2)}s</span>
                  <button onClick={() => { setCurrentTime(kf.time); applyKeyframePose(kf.time); }} className="px-2 py-0.5 bg-blue-600 rounded text-xs">Go</button>
                  <button onClick={() => deleteKeyframe(kf.time)} className="px-2 py-0.5 bg-red-600 rounded text-xs">Del</button>
                </div>
              ))}
            </div>
          )}
          
          {strictMode && (
            <div className="p-2 bg-red-900/30 border border-red-700 rounded-lg">
              <p className="text-xs text-red-300 font-semibold mb-1">⚠️ Strict Limits (Local Rotations):</p>
              <p className="text-xs text-gray-400">Waist: ±30° | Chest: ±25° | Neck: ±20°</p>
              <p className="text-xs text-gray-400">Head: ±35° | Shoulders: ±70°</p>
              <p className="text-xs text-gray-400">Hips: ±60° | Knees: ±45°</p>
            </div>
          )}
        </div>
      </div>
      
      {/* Timeline Component */}
      <Timeline 
        duration={duration} 
        currentTime={currentTime} 
        keyframes={keyframes} 
        onTimeChange={(time) => { setCurrentTime(time); if (!isPlaying) applyKeyframePose(time); }} 
        onKeyframeAdd={captureKeyframe} 
        onKeyframeDelete={deleteKeyframe} 
        onDurationChange={setDuration} 
      />
    </div>
  );
}