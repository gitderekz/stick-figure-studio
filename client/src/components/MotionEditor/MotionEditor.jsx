import React, { useState, useRef, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, TransformControls, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { Timeline } from '../AnimationTimeline/Timeline';
import { Save, Camera, Play, Square, RotateCcw, Bone } from 'lucide-react';

// Individual bone with transform controls
function TransformableBone({ bone, position, rotation, onUpdate, selected, onSelect, color }) {
  const meshRef = useRef();
  const controlRef = useRef();
  
  useEffect(() => {
    if (meshRef.current && selected && controlRef.current) {
      controlRef.current.addEventListener('dragging-changed', (event) => {
        if (meshRef.current) {
          onUpdate(meshRef.current.position, meshRef.current.rotation);
        }
      });
    }
  }, [selected]);
  
  return (
    <group ref={meshRef} position={position} rotation={rotation}>
      {selected && (
        <TransformControls ref={controlRef} mode="translate">
          <mesh onClick={() => onSelect(bone)}>
            <sphereGeometry args={[0.15, 16, 16]} />
            <meshStandardMaterial color="#ff4444" emissive="#ff0000" emissiveIntensity={0.3} />
          </mesh>
        </TransformControls>
      )}
      {/* Bone visual */}
      <mesh onClick={() => onSelect(bone)}>
        <sphereGeometry args={[0.1, 8, 8]} />
        <meshStandardMaterial color={selected ? '#ff6666' : color} />
      </mesh>
      {/* Connector line to parent would go here */}
    </group>
  );
}

export function MotionEditor({ motion, onSave, onClose }) {
  const [selectedBone, setSelectedBone] = useState(null);
  const [keyframes, setKeyframes] = useState([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [duration, setDuration] = useState(3.0);
  const animationRef = useRef();
  const bonesRef = useRef({});
  
  // Bone hierarchy definition
  const boneHierarchy = {
    root: { position: [0, 0, 0], rotation: [0, 0, 0], children: ['torso'] },
    torso: { position: [0, 1, 0], rotation: [0, 0, 0], children: ['head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] },
    head: { position: [0, 0.5, 0], rotation: [0, 0, 0], children: [] },
    leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], children: [] },
    rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], children: [] },
    leftLeg: { position: [-0.3, -0.5, 0], rotation: [0, 0, 0], children: [] },
    rightLeg: { position: [0.3, -0.5, 0], rotation: [0, 0, 0], children: [] }
  };
  
  // Update bone position
  const updateBone = (boneName, position, rotation) => {
    if (!bonesRef.current[boneName]) return;
    
    // Capture keyframe if recording
    if (recording) {
      captureKeyframe();
    }
    
    // Update bone transform
    bonesRef.current[boneName].position.copy(position);
    bonesRef.current[boneName].rotation.copy(rotation);
  };
  
  // Capture current pose as keyframe
  const captureKeyframe = () => {
    const newKeyframe = {
      time: currentTime,
      bones: {}
    };
    
    Object.keys(bonesRef.current).forEach(boneName => {
      const bone = bonesRef.current[boneName];
      newKeyframe.bones[boneName] = {
        position: bone.position.clone(),
        rotation: bone.rotation.clone()
      };
    });
    
    // Add or update keyframe
    const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
    if (existingIndex !== -1) {
      const newKeyframes = [...keyframes];
      newKeyframes[existingIndex] = newKeyframe;
      setKeyframes(newKeyframes);
    } else {
      setKeyframes([...keyframes, newKeyframe].sort((a, b) => a.time - b.time));
    }
  };
  
  // Delete keyframe
  const deleteKeyframe = (time) => {
    setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
  };
  
  // Convert keyframes to animation data
  const convertToAnimationData = () => {
    const animationData = {
      bones: {},
      duration: duration,
      loop: false
    };
    
    const boneNames = Object.keys(boneHierarchy);
    
    boneNames.forEach(boneName => {
      animationData.bones[boneName] = {
        rotation_z: [],
        rotation_x: [],
        rotation_y: [],
        position_x: [],
        position_y: [],
        position_z: []
      };
      
      // Add keyframes for this bone
      keyframes.forEach(kf => {
        const boneData = kf.bones[boneName];
        if (boneData) {
          animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
          animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
          animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
          animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
          animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
          animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
        }
      });
      
      // Add start and end keyframes if missing
      if (animationData.bones[boneName].rotation_z.length === 0) {
        animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
      }
    });
    
    return animationData;
  };
  
  // Save the motion
  const handleSave = () => {
    const animationData = convertToAnimationData();
    onSave({
      name: motion?.name || 'Custom Motion',
      description: 'Created with Motion Editor',
      duration: duration,
      is_looping: false,
      animation_data: animationData
    });
  };
  
  // Play animation preview
  useEffect(() => {
    if (isPlaying) {
      const startTime = performance.now() / 1000;
      const animate = () => {
        const now = (performance.now() / 1000 - startTime) % duration;
        setCurrentTime(now);
        
        // Interpolate between keyframes
        if (keyframes.length >= 2) {
          // Find surrounding keyframes
          let prevKf = keyframes[0];
          let nextKf = keyframes[keyframes.length - 1];
          
          for (let i = 0; i < keyframes.length - 1; i++) {
            if (now >= keyframes[i].time && now <= keyframes[i + 1].time) {
              prevKf = keyframes[i];
              nextKf = keyframes[i + 1];
              break;
            }
          }
          
          // Calculate interpolation factor
          const t = (now - prevKf.time) / (nextKf.time - prevKf.time);
          
          // Interpolate all bones
          Object.keys(bonesRef.current).forEach(boneName => {
            const bone = bonesRef.current[boneName];
            const prevPos = prevKf.bones[boneName]?.position;
            const nextPos = nextKf.bones[boneName]?.position;
            const prevRot = prevKf.bones[boneName]?.rotation;
            const nextRot = nextKf.bones[boneName]?.rotation;
            
            if (prevPos && nextPos) {
              bone.position.lerpVectors(prevPos, nextPos, t);
            }
            if (prevRot && nextRot) {
              bone.rotation.x = prevRot.x + (nextRot.x - prevRot.x) * t;
              bone.rotation.y = prevRot.y + (nextRot.y - prevRot.y) * t;
              bone.rotation.z = prevRot.z + (nextRot.z - prevRot.z) * t;
            }
          });
        }
        
        if (isPlaying) {
          animationRef.current = requestAnimationFrame(animate);
        }
      };
      
      animate();
      return () => cancelAnimationFrame(animationRef.current);
    }
  }, [isPlaying, keyframes, duration]);
  
  // Render bones recursively
  const renderBone = (boneName, depth = 0) => {
    const boneDef = boneHierarchy[boneName];
    if (!boneDef) return null;
    
    return (
      <TransformableBone
        key={boneName}
        bone={boneName}
        position={new THREE.Vector3(...boneDef.position)}
        rotation={new THREE.Euler(...boneDef.rotation)}
        onUpdate={(pos, rot) => updateBone(boneName, pos, rot)}
        selected={selectedBone === boneName}
        onSelect={setSelectedBone}
        color={`hsl(${depth * 30}, 70%, 50%)`}
      />
    );
  };
  
  return (
    <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700 px-6 py-3 flex justify-between items-center">
        <h2 className="text-xl font-bold">Motion Editor: {motion?.name || 'New Motion'}</h2>
        <div className="flex space-x-2">
          <button
            onClick={() => setRecording(!recording)}
            className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
              recording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'
            }`}
          >
            <Camera size={16} />
            <span>{recording ? 'Recording...' : 'Record'}</span>
          </button>
          <button
            onClick={captureKeyframe}
            className="px-3 py-1 bg-yellow-600 rounded-lg flex items-center space-x-2"
          >
            <Bone size={16} />
            <span>Add Keyframe</span>
          </button>
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="px-3 py-1 bg-blue-600 rounded-lg flex items-center space-x-2"
          >
            {isPlaying ? <Square size={16} /> : <Play size={16} />}
            <span>{isPlaying ? 'Stop' : 'Play'}</span>
          </button>
          <button
            onClick={() => setCurrentTime(0)}
            className="px-3 py-1 bg-gray-700 rounded-lg"
          >
            <RotateCcw size={16} />
          </button>
          <button
            onClick={handleSave}
            className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-2"
          >
            <Save size={16} />
            <span>Save Motion</span>
          </button>
          <button
            onClick={onClose}
            className="px-3 py-1 bg-gray-700 rounded-lg"
          >
            Close
          </button>
        </div>
      </div>
      
      {/* 3D Viewport */}
      <div className="flex-1 relative">
        <Canvas shadows>
          <PerspectiveCamera makeDefault position={[3, 2, 4]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
          
          {/* Render all bones */}
          {Object.keys(boneHierarchy).map(boneName => renderBone(boneName))}
        </Canvas>
        
        {/* Instructions overlay */}
        <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 text-xs">
          <p>💡 Instructions:</p>
          <p>• Click on any colored sphere to select a bone</p>
          <p>• Use the 3D widget to move/rotate the bone</p>
          <p>• Click "Add Keyframe" to save current pose</p>
          <p>• Enable "Record" to auto-capture changes</p>
        </div>
      </div>
      
      {/* Timeline */}
      <Timeline
        duration={duration}
        currentTime={currentTime}
        keyframes={keyframes}
        onTimeChange={setCurrentTime}
        onKeyframeAdd={captureKeyframe}
        onKeyframeDelete={deleteKeyframe}
        onDurationChange={setDuration}
      />
    </div>
  );
}