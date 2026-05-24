import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, TransformControls, PerspectiveCamera, Line } from '@react-three/drei';
import * as THREE from 'three';
import { Timeline } from '../AnimationTimeline/Timeline';
import { Save, Camera, Play, Square, RotateCcw, Bone, Trash2 } from 'lucide-react';

// Fixed TransformableBone component - no event listener errors
function TransformableBone({ bone, position, rotation, onUpdate, selected, onSelect, color, boneRef }) {
  const meshRef = useRef();
  const controlRef = useRef();
  
  // Set ref
  useEffect(() => {
    if (boneRef) boneRef.current = meshRef.current;
  }, [boneRef]);
  
  // Handle transform changes safely
  const handleTransformChange = useCallback(() => {
    if (meshRef.current && onUpdate) {
      onUpdate(meshRef.current.position, meshRef.current.rotation);
    }
  }, [onUpdate]);
  
  // Set up and clean up event listeners safely
  useEffect(() => {
    if (selected && controlRef.current) {
      const controls = controlRef.current;
      controls.addEventListener('dragging-changed', handleTransformChange);
      return () => {
        if (controls) {
          controls.removeEventListener('dragging-changed', handleTransformChange);
        }
      };
    }
  }, [selected, handleTransformChange]);
  
  return (
    <group ref={meshRef} position={position} rotation={rotation}>
      {selected && controlRef.current && (
        <TransformControls ref={controlRef} mode="translate">
          <mesh onClick={() => onSelect(bone)}>
            <sphereGeometry args={[0.2, 16, 16]} />
            <meshStandardMaterial color="#ff4444" emissive="#ff0000" emissiveIntensity={0.3} />
          </mesh>
        </TransformControls>
      )}
      {(!selected || !controlRef.current) && (
        <mesh onClick={() => onSelect(bone)}>
          <sphereGeometry args={[0.12, 16, 16]} />
          <meshStandardMaterial color={selected ? '#ff8888' : color} />
        </mesh>
      )}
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
  const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
  const animationRef = useRef();
  const bonesRef = useRef({});
  const lastRecordTimeRef = useRef(0);
  const previewTimeRef = useRef(0);
  
  // Bone definitions
  const boneDefinitions = {
    root: { position: [0, 0, 0], rotation: [0, 0, 0], parent: null, color: '#888888' },
    torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: 'root', color: '#ffaa44' },
    head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
    leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
    rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
    leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
    rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
  };
  
  // Apply keyframe pose at specific time
  const applyKeyframePose = useCallback((time) => {
    if (keyframes.length === 0) return;
    
    // Find surrounding keyframes
    let prevKf = keyframes[0];
    let nextKf = keyframes[keyframes.length - 1];
    
    for (let i = 0; i < keyframes.length - 1; i++) {
      if (time >= keyframes[i].time && time <= keyframes[i + 1].time) {
        prevKf = keyframes[i];
        nextKf = keyframes[i + 1];
        break;
      }
    }
    
    // Calculate interpolation factor
    let t = 0;
    if (prevKf.time !== nextKf.time) {
      t = (time - prevKf.time) / (nextKf.time - prevKf.time);
    }
    
    // Apply to all bones
    Object.keys(bonesRef.current).forEach(boneName => {
      const bone = bonesRef.current[boneName];
      const prevBone = prevKf.bones[boneName];
      const nextBone = nextKf.bones[boneName];
      
      if (prevBone && nextBone && bone) {
        bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
        bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
        bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
        
        bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
        bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
        bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
      }
    });
  }, [keyframes]);
  
  // Capture current pose as keyframe
  const captureKeyframe = useCallback(() => {
    const newKeyframe = {
      time: currentTime,
      bones: {}
    };
    
    Object.keys(bonesRef.current).forEach(boneName => {
      const bone = bonesRef.current[boneName];
      if (bone) {
        newKeyframe.bones[boneName] = {
          position: bone.position.clone(),
          rotation: bone.rotation.clone()
        };
      }
    });
    
    const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
    let newKeyframes;
    if (existingIndex !== -1) {
      newKeyframes = [...keyframes];
      newKeyframes[existingIndex] = newKeyframe;
    } else {
      newKeyframes = [...keyframes, newKeyframe];
    }
    
    newKeyframes.sort((a, b) => a.time - b.time);
    setKeyframes(newKeyframes);
    
    const btn = document.getElementById('captureBtn');
    if (btn) {
      btn.classList.add('bg-green-600');
      setTimeout(() => btn.classList.remove('bg-green-600'), 200);
    }
  }, [currentTime, keyframes]);
  
  const deleteKeyframe = (time) => {
    setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
  };
  
  const updateBone = (boneName, position, rotation) => {
    if (!bonesRef.current[boneName]) return;
    
    const bone = bonesRef.current[boneName];
    bone.position.copy(position);
    bone.rotation.copy(rotation);
    
    if (recording) {
      const now = Date.now();
      if (now - lastRecordTimeRef.current > 100) {
        lastRecordTimeRef.current = now;
        captureKeyframe();
      }
    }
  };
  
  const convertToAnimationData = () => {
    const animationData = {
      name: motionName,
      duration: duration,
      loop: false,
      bones: {}
    };
    
    const boneNames = Object.keys(boneDefinitions).filter(name => name !== 'root');
    
    boneNames.forEach(boneName => {
      animationData.bones[boneName] = {
        rotation_z: [],
        rotation_x: [],
        rotation_y: [],
        position_x: [],
        position_y: [],
        position_z: []
      };
      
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
      
      if (animationData.bones[boneName].rotation_z.length === 0) {
        animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
      }
    });
    
    return animationData;
  };
  
  // Animation preview - FIXED
  useEffect(() => {
    if (isPlaying && keyframes.length >= 2) {
      const startTime = performance.now() / 1000;
      
      const animate = () => {
        const elapsed = (performance.now() / 1000 - startTime);
        let animTime = elapsed % duration;
        setCurrentTime(animTime);
        applyKeyframePose(animTime);
        
        if (isPlaying) {
          animationRef.current = requestAnimationFrame(animate);
        }
      };
      
      animate();
      return () => {
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
        }
      };
    }
  }, [isPlaying, keyframes, duration, applyKeyframePose]);
  
  const resetPose = () => {
    Object.keys(bonesRef.current).forEach(boneName => {
      const bone = bonesRef.current[boneName];
      const def = boneDefinitions[boneName];
      if (bone && def) {
        bone.position.set(def.position[0], def.position[1], def.position[2]);
        bone.rotation.set(def.rotation[0], def.rotation[1], def.rotation[2]);
      }
    });
    captureKeyframe();
  };
  
  const clearKeyframes = () => {
    if (confirm('Are you sure you want to clear all keyframes?')) {
      setKeyframes([]);
    }
  };
  
  const handleSave = () => {
    if (keyframes.length === 0) {
      alert('Please add at least one keyframe before saving');
      return;
    }
    
    const animationData = convertToAnimationData();
    onSave({
      name: motionName,
      description: 'Created with Motion Editor',
      duration: duration,
      loop: false,
      animation_data: animationData
    });
  };
  
  const renderBone = (boneName) => {
    const def = boneDefinitions[boneName];
    if (!def || boneName === 'root') return null;
    
    return (
      <TransformableBone
        key={boneName}
        bone={boneName}
        position={new THREE.Vector3(def.position[0], def.position[1], def.position[2])}
        rotation={new THREE.Euler(def.rotation[0], def.rotation[1], def.rotation[2])}
        onUpdate={(pos, rot) => updateBone(boneName, pos, rot)}
        selected={selectedBone === boneName}
        onSelect={setSelectedBone}
        color={def.color}
        boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
      />
    );
  };
  
  return (
    <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
      <div className="bg-gray-800 border-b border-gray-700 px-6 py-3">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <div className="flex items-center space-x-4">
            <h2 className="text-xl font-bold">Motion Editor</h2>
            <input
              type="text"
              value={motionName}
              onChange={(e) => setMotionName(e.target.value)}
              className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
              placeholder="Motion name"
            />
          </div>
          
          <div className="flex space-x-2 flex-wrap gap-2">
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
              id="captureBtn"
              onClick={captureKeyframe}
              className="px-3 py-1 bg-yellow-600 rounded-lg flex items-center space-x-2"
            >
              <Bone size={16} />
              <span>Add Keyframe</span>
            </button>
            
            <button
              onClick={resetPose}
              className="px-3 py-1 bg-purple-600 rounded-lg flex items-center space-x-2"
            >
              <RotateCcw size={16} />
              <span>Reset Pose</span>
            </button>
            
            <button
              onClick={clearKeyframes}
              className="px-3 py-1 bg-red-600 rounded-lg flex items-center space-x-2"
            >
              <Trash2 size={16} />
              <span>Clear</span>
            </button>
            
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
                isPlaying ? 'bg-orange-600' : 'bg-blue-600'
              }`}
            >
              {isPlaying ? <Square size={16} /> : <Play size={16} />}
              <span>{isPlaying ? 'Stop' : 'Preview'}</span>
            </button>
            
            <button
              onClick={handleSave}
              className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-2"
            >
              <Save size={16} />
              <span>Save Motion</span>
            </button>
            
            <button onClick={onClose} className="px-3 py-1 bg-gray-700 rounded-lg">
              Close
            </button>
          </div>
        </div>
        
        <div className="mt-2 text-xs text-gray-400 flex space-x-4 flex-wrap gap-2">
          <span>🎯 Keyframes: {keyframes.length}</span>
          <span>⏱️ Duration: {duration.toFixed(1)}s</span>
          <span>🦴 Selected: {selectedBone || 'None'}</span>
          {recording && <span className="text-red-400">🔴 Recording active!</span>}
        </div>
      </div>
      
      <div className="flex-1 relative">
        <Canvas shadows>
          <PerspectiveCamera makeDefault position={[3, 2, 4]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
          
          {/* Bone connection lines */}
          {Object.keys(bonesRef.current).map(boneName => {
            const bone = bonesRef.current[boneName];
            const def = boneDefinitions[boneName];
            if (!bone || !def || !def.parent) return null;
            
            const parent = bonesRef.current[def.parent];
            if (!parent) return null;
            
            return (
              <Line
                key={`line-${boneName}`}
                points={[parent.position, bone.position]}
                color="#888888"
                lineWidth={2}
              />
            );
          })}
          
          {Object.keys(boneDefinitions).map(boneName => renderBone(boneName))}
        </Canvas>
        
        <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 text-xs max-w-sm">
          <p className="font-semibold mb-1">💡 How to Use:</p>
          <p>1. Click on any colored sphere to select a bone</p>
          <p>2. Use the 3D widget to move/rotate the bone</p>
          <p>3. Click "Add Keyframe" to save current pose</p>
          <p>4. Enable "Record" to auto-capture every move</p>
          <p>5. Click "Preview" to watch your animation</p>
        </div>
      </div>
      
      <Timeline
        duration={duration}
        currentTime={currentTime}
        keyframes={keyframes}
        onTimeChange={(time) => {
          setCurrentTime(time);
          if (!isPlaying) {
            applyKeyframePose(time);
          }
        }}
        onKeyframeAdd={captureKeyframe}
        onKeyframeDelete={deleteKeyframe}
        onDurationChange={setDuration}
      />
    </div>
  );
}


// import { Line } from '@react-three/drei';
// import React, { useState, useRef, useEffect, useCallback } from 'react';
// import { Canvas } from '@react-three/fiber';
// import { OrbitControls, TransformControls, PerspectiveCamera } from '@react-three/drei';
// import * as THREE from 'three';
// import { Timeline } from '../AnimationTimeline/Timeline';
// import { Save, Camera, Play, Square, RotateCcw, Bone, Trash2, Download } from 'lucide-react';

// function TransformableBone({ bone, position, rotation, onUpdate, selected, onSelect, color, boneRef }) {
//   const meshRef = useRef();
//   const controlRef = useRef();
  
//   useEffect(() => {
//     if (boneRef) boneRef.current = meshRef.current;
//   }, [boneRef]);
  
//   useEffect(() => {
//     if (meshRef.current && selected && controlRef.current) {
//       const handleChange = () => {
//         if (meshRef.current) {
//           onUpdate(meshRef.current.position, meshRef.current.rotation);
//         }
//       };
//       controlRef.current.addEventListener('dragging-changed', handleChange);
//       return () => controlRef.current.removeEventListener('dragging-changed', handleChange);
//     }
//   }, [selected, onUpdate]);
  
//   return (
//     <group ref={meshRef} position={position} rotation={rotation}>
//       {selected && (
//         <TransformControls ref={controlRef} mode="translate">
//           <mesh onClick={() => onSelect(bone)}>
//             <sphereGeometry args={[0.2, 16, 16]} />
//             <meshStandardMaterial color="#ff4444" emissive="#ff0000" emissiveIntensity={0.3} />
//           </mesh>
//         </TransformControls>
//       )}
//       <mesh onClick={() => onSelect(bone)}>
//         <sphereGeometry args={[0.12, 16, 16]} />
//         <meshStandardMaterial color={selected ? '#ff8888' : color} />
//       </mesh>
//     </group>
//   );
// }

// export function MotionEditor({ motion, onSave, onClose }) {
//   const [selectedBone, setSelectedBone] = useState(null);
//   const [keyframes, setKeyframes] = useState([]);
//   const [currentTime, setCurrentTime] = useState(0);
//   const [isPlaying, setIsPlaying] = useState(false);
//   const [recording, setRecording] = useState(false);
//   const [duration, setDuration] = useState(3.0);
//   const [motionName, setMotionName] = useState(motion?.name || 'New Motion');
//   const animationRef = useRef();
//   const bonesRef = useRef({});
//   const lastRecordTimeRef = useRef(0);
  
//   // Bone definitions with parent-child relationships
//   const boneDefinitions = {
//     root: { position: [0, 0, 0], rotation: [0, 0, 0], parent: null, color: '#888888' },
//     torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: 'root', color: '#ffaa44' },
//     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
//     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
//     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
//     leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
//     rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
//   };
  
//   // Capture current pose as keyframe
//   const captureKeyframe = useCallback(() => {
//     const newKeyframe = {
//       time: currentTime,
//       bones: {}
//     };
    
//     Object.keys(bonesRef.current).forEach(boneName => {
//       const bone = bonesRef.current[boneName];
//       if (bone) {
//         newKeyframe.bones[boneName] = {
//           position: bone.position.clone(),
//           rotation: bone.rotation.clone()
//         };
//       }
//     });
    
//     // Add or replace keyframe at this time
//     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
//     let newKeyframes;
//     if (existingIndex !== -1) {
//       newKeyframes = [...keyframes];
//       newKeyframes[existingIndex] = newKeyframe;
//     } else {
//       newKeyframes = [...keyframes, newKeyframe];
//     }
    
//     // Sort by time
//     newKeyframes.sort((a, b) => a.time - b.time);
//     setKeyframes(newKeyframes);
    
//     // Visual feedback
//     const btn = document.getElementById('captureBtn');
//     if (btn) {
//       btn.classList.add('bg-green-600');
//       setTimeout(() => btn.classList.remove('bg-green-600'), 200);
//     }
//   }, [currentTime, keyframes]);
  
//   // Delete keyframe
//   const deleteKeyframe = (time) => {
//     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
//   };
  
//   // Update bone transform
//   const updateBone = (boneName, position, rotation) => {
//     if (!bonesRef.current[boneName]) return;
    
//     // Auto-capture keyframe when recording
//     if (recording) {
//       const now = Date.now();
//       if (now - lastRecordTimeRef.current > 100) { // Capture every 100ms max
//         lastRecordTimeRef.current = now;
//         captureKeyframe();
//       }
//     }
    
//     // Update bone transform directly for real-time feedback
//     const bone = bonesRef.current[boneName];
//     if (bone) {
//       bone.position.copy(position);
//       bone.rotation.copy(rotation);
//     }
//   };
  
//   // Convert keyframes to animation data
//   const convertToAnimationData = () => {
//     const animationData = {
//       name: motionName,
//       duration: duration,
//       loop: false,
//       bones: {}
//     };
    
//     const boneNames = Object.keys(boneDefinitions);
    
//     boneNames.forEach(boneName => {
//       if (boneName === 'root') return;
      
//       animationData.bones[boneName] = {
//         rotation_z: [],
//         rotation_x: [],
//         rotation_y: [],
//         position_x: [],
//         position_y: [],
//         position_z: []
//       };
      
//       // Add keyframes for this bone
//       keyframes.forEach(kf => {
//         const boneData = kf.bones[boneName];
//         if (boneData) {
//           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
//           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
//           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
//           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
//           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
//           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
//         }
//       });
      
//       // Ensure start and end keyframes exist
//       if (animationData.bones[boneName].rotation_z.length === 0) {
//         animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
//       }
//     });
    
//     return animationData;
//   };
  
//   // Play animation preview
//   useEffect(() => {
//     if (isPlaying && keyframes.length >= 2) {
//       const startTime = performance.now() / 1000;
//       let lastTime = currentTime;
      
//       const animate = () => {
//         const now = (performance.now() / 1000 - startTime);
//         let animTime = now % duration;
//         setCurrentTime(animTime);
        
//         // Find surrounding keyframes for interpolation
//         let prevKf = keyframes[0];
//         let nextKf = keyframes[keyframes.length - 1];
        
//         for (let i = 0; i < keyframes.length - 1; i++) {
//           if (animTime >= keyframes[i].time && animTime <= keyframes[i + 1].time) {
//             prevKf = keyframes[i];
//             nextKf = keyframes[i + 1];
//             break;
//           }
//         }
        
//         // Calculate interpolation factor
//         const t = (animTime - prevKf.time) / (nextKf.time - prevKf.time);
        
//         // Interpolate all bones
//         Object.keys(bonesRef.current).forEach(boneName => {
//           const bone = bonesRef.current[boneName];
//           const prevBone = prevKf.bones[boneName];
//           const nextBone = nextKf.bones[boneName];
          
//           if (prevBone && nextBone && bone) {
//             // Interpolate position
//             bone.position.x = prevBone.position.x + (nextBone.position.x - prevBone.position.x) * t;
//             bone.position.y = prevBone.position.y + (nextBone.position.y - prevBone.position.y) * t;
//             bone.position.z = prevBone.position.z + (nextBone.position.z - prevBone.position.z) * t;
            
//             // Interpolate rotation
//             bone.rotation.x = prevBone.rotation.x + (nextBone.rotation.x - prevBone.rotation.x) * t;
//             bone.rotation.y = prevBone.rotation.y + (nextBone.rotation.y - prevBone.rotation.y) * t;
//             bone.rotation.z = prevBone.rotation.z + (nextBone.rotation.z - prevBone.rotation.z) * t;
//           }
//         });
        
//         if (isPlaying) {
//           animationRef.current = requestAnimationFrame(animate);
//         }
//       };
      
//       animate();
//       return () => cancelAnimationFrame(animationRef.current);
//     }
//   }, [isPlaying, keyframes, duration]);
  
//   // Clear recording when stopped
//   useEffect(() => {
//     if (!recording) {
//       lastRecordTimeRef.current = 0;
//     }
//   }, [recording]);
  
//   // Save motion
//   const handleSave = () => {
//     if (keyframes.length === 0) {
//       alert('Please add at least one keyframe before saving');
//       return;
//     }
    
//     const animationData = convertToAnimationData();
//     onSave({
//       name: motionName,
//       description: 'Created with Motion Editor',
//       duration: duration,
//       loop: false,
//       animation_data: animationData
//     });
//   };
  
//   // Reset to default pose
//   const resetPose = () => {
//     Object.keys(bonesRef.current).forEach(boneName => {
//       const bone = bonesRef.current[boneName];
//       const def = boneDefinitions[boneName];
//       if (bone && def) {
//         bone.position.set(def.position[0], def.position[1], def.position[2]);
//         bone.rotation.set(def.rotation[0], def.rotation[1], def.rotation[2]);
//       }
//     });
//     captureKeyframe();
//   };
  
//   // Clear all keyframes
//   const clearKeyframes = () => {
//     if (confirm('Are you sure you want to clear all keyframes?')) {
//       setKeyframes([]);
//     }
//   };
  
//   // Render bones
//   const renderBone = (boneName) => {
//     const def = boneDefinitions[boneName];
//     if (!def || boneName === 'root') return null;
    
//     // Get position relative to parent
//     let position = new THREE.Vector3(def.position[0], def.position[1], def.position[2]);
    
//     return (
//       <TransformableBone
//         key={boneName}
//         bone={boneName}
//         position={position}
//         rotation={new THREE.Euler(def.rotation[0], def.rotation[1], def.rotation[2])}
//         onUpdate={(pos, rot) => updateBone(boneName, pos, rot)}
//         selected={selectedBone === boneName}
//         onSelect={setSelectedBone}
//         color={def.color}
//         boneRef={(ref) => { if (ref) bonesRef.current[boneName] = ref; }}
//       />
//     );
//   };
  
//   return (
//     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
//       {/* Header */}
//       <div className="bg-gray-800 border-b border-gray-700 px-6 py-3">
//         <div className="flex justify-between items-center">
//           <div className="flex items-center space-x-4">
//             <h2 className="text-xl font-bold">Motion Editor</h2>
//             <input
//               type="text"
//               value={motionName}
//               onChange={(e) => setMotionName(e.target.value)}
//               className="px-3 py-1 bg-gray-700 rounded-lg text-sm"
//               placeholder="Motion name"
//             />
//           </div>
          
//           <div className="flex space-x-2">
//             <button
//               onClick={() => setRecording(!recording)}
//               className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
//                 recording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'
//               }`}
//             >
//               <Camera size={16} />
//               <span>{recording ? 'Recording...' : 'Record'}</span>
//             </button>
            
//             <button
//               id="captureBtn"
//               onClick={captureKeyframe}
//               className="px-3 py-1 bg-yellow-600 rounded-lg flex items-center space-x-2"
//             >
//               <Bone size={16} />
//               <span>Add Keyframe</span>
//             </button>
            
//             <button
//               onClick={resetPose}
//               className="px-3 py-1 bg-purple-600 rounded-lg flex items-center space-x-2"
//             >
//               <RotateCcw size={16} />
//               <span>Reset Pose</span>
//             </button>
            
//             <button
//               onClick={clearKeyframes}
//               className="px-3 py-1 bg-red-600 rounded-lg flex items-center space-x-2"
//             >
//               <Trash2 size={16} />
//               <span>Clear</span>
//             </button>
            
//             <button
//               onClick={() => setIsPlaying(!isPlaying)}
//               className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
//                 isPlaying ? 'bg-orange-600' : 'bg-blue-600'
//               }`}
//             >
//               {isPlaying ? <Square size={16} /> : <Play size={16} />}
//               <span>{isPlaying ? 'Stop' : 'Preview'}</span>
//             </button>
            
//             <button
//               onClick={handleSave}
//               className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-2"
//             >
//               <Save size={16} />
//               <span>Save Motion</span>
//             </button>
            
//             <button
//               onClick={onClose}
//               className="px-3 py-1 bg-gray-700 rounded-lg"
//             >
//               Close
//             </button>
//           </div>
//         </div>
        
//         {/* Stats */}
//         <div className="mt-2 text-xs text-gray-400 flex space-x-4">
//           <span>🎯 Keyframes: {keyframes.length}</span>
//           <span>⏱️ Duration: {duration.toFixed(1)}s</span>
//           <span>🦴 Selected: {selectedBone || 'None'}</span>
//           {recording && <span className="text-red-400">🔴 Recording active - every move is captured!</span>}
//         </div>
//       </div>
      
//       {/* 3D Viewport */}
//       <div className="flex-1 relative">
//         <Canvas shadows>
//           <PerspectiveCamera makeDefault position={[3, 2, 4]} />
//           <OrbitControls enablePan enableZoom enableRotate />
          
//           <ambientLight intensity={0.6} />
//           <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
//           <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
//           <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
          
//           {/* Render connecting lines between bones */}
//           <group>
//             {Object.keys(bonesRef.current).map(boneName => {
//               const bone = bonesRef.current[boneName];
//               const def = boneDefinitions[boneName];
//               if (!bone || !def || !def.parent) return null;
              
//               const parent = bonesRef.current[def.parent];
//               if (!parent) return null;
              
//               return (
//                 <Line
//                   key={`line-${boneName}`}
//                   points={[parent.position, bone.position]}
//                   color="#888888"
//                   lineWidth={2}
//                 />
//               );
//             })}
//           </group>
          
//           {/* Render all bones */}
//           {Object.keys(boneDefinitions).map(boneName => renderBone(boneName))}
//         </Canvas>
        
//         {/* Instructions */}
//         <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 text-xs max-w-sm">
//           <p className="font-semibold mb-1">💡 How to Use:</p>
//           <p>1. Click on any colored sphere to select a bone</p>
//           <p>2. Use the 3D widget to move/rotate the bone</p>
//           <p>3. Click "Add Keyframe" to save current pose</p>
//           <p>4. Enable "Record" to auto-capture every move</p>
//           <p>5. Click "Preview" to watch your animation</p>
//         </div>
//       </div>
      
//       {/* Timeline */}
//       <Timeline
//         duration={duration}
//         currentTime={currentTime}
//         keyframes={keyframes}
//         onTimeChange={setCurrentTime}
//         onKeyframeAdd={captureKeyframe}
//         onKeyframeDelete={deleteKeyframe}
//         onDurationChange={setDuration}
//       />
//     </div>
//   );
// }


// // import React, { useState, useRef, useEffect } from 'react';
// // import { Canvas } from '@react-three/fiber';
// // import { OrbitControls, TransformControls, PerspectiveCamera } from '@react-three/drei';
// // import * as THREE from 'three';
// // import { Timeline } from '../AnimationTimeline/Timeline';
// // import { Save, Camera, Play, Square, RotateCcw, Bone } from 'lucide-react';

// // // Individual bone with transform controls
// // function TransformableBone({ bone, position, rotation, onUpdate, selected, onSelect, color }) {
// //   const meshRef = useRef();
// //   const controlRef = useRef();
  
// //   useEffect(() => {
// //     if (meshRef.current && selected && controlRef.current) {
// //       controlRef.current.addEventListener('dragging-changed', (event) => {
// //         if (meshRef.current) {
// //           onUpdate(meshRef.current.position, meshRef.current.rotation);
// //         }
// //       });
// //     }
// //   }, [selected]);
  
// //   return (
// //     <group ref={meshRef} position={position} rotation={rotation}>
// //       {selected && (
// //         <TransformControls ref={controlRef} mode="translate">
// //           <mesh onClick={() => onSelect(bone)}>
// //             <sphereGeometry args={[0.15, 16, 16]} />
// //             <meshStandardMaterial color="#ff4444" emissive="#ff0000" emissiveIntensity={0.3} />
// //           </mesh>
// //         </TransformControls>
// //       )}
// //       {/* Bone visual */}
// //       <mesh onClick={() => onSelect(bone)}>
// //         <sphereGeometry args={[0.1, 8, 8]} />
// //         <meshStandardMaterial color={selected ? '#ff6666' : color} />
// //       </mesh>
// //       {/* Connector line to parent would go here */}
// //     </group>
// //   );
// // }

// // export function MotionEditor({ motion, onSave, onClose }) {
// //   const [selectedBone, setSelectedBone] = useState(null);
// //   const [keyframes, setKeyframes] = useState([]);
// //   const [currentTime, setCurrentTime] = useState(0);
// //   const [isPlaying, setIsPlaying] = useState(false);
// //   const [recording, setRecording] = useState(false);
// //   const [duration, setDuration] = useState(3.0);
// //   const animationRef = useRef();
// //   const bonesRef = useRef({});
  
// //   // Bone hierarchy definition
// //   const boneHierarchy = {
// //     root: { position: [0, 0, 0], rotation: [0, 0, 0], children: ['torso'] },
// //     torso: { position: [0, 1, 0], rotation: [0, 0, 0], children: ['head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'] },
// //     head: { position: [0, 0.5, 0], rotation: [0, 0, 0], children: [] },
// //     leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], children: [] },
// //     rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], children: [] },
// //     leftLeg: { position: [-0.3, -0.5, 0], rotation: [0, 0, 0], children: [] },
// //     rightLeg: { position: [0.3, -0.5, 0], rotation: [0, 0, 0], children: [] }
// //   };
  
// //   // Update bone position
// //   const updateBone = (boneName, position, rotation) => {
// //     if (!bonesRef.current[boneName]) return;
    
// //     // Capture keyframe if recording
// //     if (recording) {
// //       captureKeyframe();
// //     }
    
// //     // Update bone transform
// //     bonesRef.current[boneName].position.copy(position);
// //     bonesRef.current[boneName].rotation.copy(rotation);
// //   };
  
// //   // Capture current pose as keyframe
// //   const captureKeyframe = () => {
// //     const newKeyframe = {
// //       time: currentTime,
// //       bones: {}
// //     };
    
// //     Object.keys(bonesRef.current).forEach(boneName => {
// //       const bone = bonesRef.current[boneName];
// //       newKeyframe.bones[boneName] = {
// //         position: bone.position.clone(),
// //         rotation: bone.rotation.clone()
// //       };
// //     });
    
// //     // Add or update keyframe
// //     const existingIndex = keyframes.findIndex(kf => Math.abs(kf.time - currentTime) < 0.05);
// //     if (existingIndex !== -1) {
// //       const newKeyframes = [...keyframes];
// //       newKeyframes[existingIndex] = newKeyframe;
// //       setKeyframes(newKeyframes);
// //     } else {
// //       setKeyframes([...keyframes, newKeyframe].sort((a, b) => a.time - b.time));
// //     }
// //   };
  
// //   // Delete keyframe
// //   const deleteKeyframe = (time) => {
// //     setKeyframes(keyframes.filter(kf => Math.abs(kf.time - time) >= 0.05));
// //   };
  
// //   // Convert keyframes to animation data
// //   const convertToAnimationData = () => {
// //     const animationData = {
// //       bones: {},
// //       duration: duration,
// //       loop: false
// //     };
    
// //     const boneNames = Object.keys(boneHierarchy);
    
// //     boneNames.forEach(boneName => {
// //       animationData.bones[boneName] = {
// //         rotation_z: [],
// //         rotation_x: [],
// //         rotation_y: [],
// //         position_x: [],
// //         position_y: [],
// //         position_z: []
// //       };
      
// //       // Add keyframes for this bone
// //       keyframes.forEach(kf => {
// //         const boneData = kf.bones[boneName];
// //         if (boneData) {
// //           animationData.bones[boneName].rotation_z.push([kf.time, boneData.rotation.z]);
// //           animationData.bones[boneName].rotation_x.push([kf.time, boneData.rotation.x]);
// //           animationData.bones[boneName].rotation_y.push([kf.time, boneData.rotation.y]);
// //           animationData.bones[boneName].position_x.push([kf.time, boneData.position.x]);
// //           animationData.bones[boneName].position_y.push([kf.time, boneData.position.y]);
// //           animationData.bones[boneName].position_z.push([kf.time, boneData.position.z]);
// //         }
// //       });
      
// //       // Add start and end keyframes if missing
// //       if (animationData.bones[boneName].rotation_z.length === 0) {
// //         animationData.bones[boneName].rotation_z = [[0, 0], [duration, 0]];
// //       }
// //     });
    
// //     return animationData;
// //   };
  
// //   // Save the motion
// //   const handleSave = () => {
// //     const animationData = convertToAnimationData();
// //     onSave({
// //       name: motion?.name || 'Custom Motion',
// //       description: 'Created with Motion Editor',
// //       duration: duration,
// //       is_looping: false,
// //       animation_data: animationData
// //     });
// //   };
  
// //   // Play animation preview
// //   useEffect(() => {
// //     if (isPlaying) {
// //       const startTime = performance.now() / 1000;
// //       const animate = () => {
// //         const now = (performance.now() / 1000 - startTime) % duration;
// //         setCurrentTime(now);
        
// //         // Interpolate between keyframes
// //         if (keyframes.length >= 2) {
// //           // Find surrounding keyframes
// //           let prevKf = keyframes[0];
// //           let nextKf = keyframes[keyframes.length - 1];
          
// //           for (let i = 0; i < keyframes.length - 1; i++) {
// //             if (now >= keyframes[i].time && now <= keyframes[i + 1].time) {
// //               prevKf = keyframes[i];
// //               nextKf = keyframes[i + 1];
// //               break;
// //             }
// //           }
          
// //           // Calculate interpolation factor
// //           const t = (now - prevKf.time) / (nextKf.time - prevKf.time);
          
// //           // Interpolate all bones
// //           Object.keys(bonesRef.current).forEach(boneName => {
// //             const bone = bonesRef.current[boneName];
// //             const prevPos = prevKf.bones[boneName]?.position;
// //             const nextPos = nextKf.bones[boneName]?.position;
// //             const prevRot = prevKf.bones[boneName]?.rotation;
// //             const nextRot = nextKf.bones[boneName]?.rotation;
            
// //             if (prevPos && nextPos) {
// //               bone.position.lerpVectors(prevPos, nextPos, t);
// //             }
// //             if (prevRot && nextRot) {
// //               bone.rotation.x = prevRot.x + (nextRot.x - prevRot.x) * t;
// //               bone.rotation.y = prevRot.y + (nextRot.y - prevRot.y) * t;
// //               bone.rotation.z = prevRot.z + (nextRot.z - prevRot.z) * t;
// //             }
// //           });
// //         }
        
// //         if (isPlaying) {
// //           animationRef.current = requestAnimationFrame(animate);
// //         }
// //       };
      
// //       animate();
// //       return () => cancelAnimationFrame(animationRef.current);
// //     }
// //   }, [isPlaying, keyframes, duration]);
  
// //   // Render bones recursively
// //   const renderBone = (boneName, depth = 0) => {
// //     const boneDef = boneHierarchy[boneName];
// //     if (!boneDef) return null;
    
// //     return (
// //       <TransformableBone
// //         key={boneName}
// //         bone={boneName}
// //         position={new THREE.Vector3(...boneDef.position)}
// //         rotation={new THREE.Euler(...boneDef.rotation)}
// //         onUpdate={(pos, rot) => updateBone(boneName, pos, rot)}
// //         selected={selectedBone === boneName}
// //         onSelect={setSelectedBone}
// //         color={`hsl(${depth * 30}, 70%, 50%)`}
// //       />
// //     );
// //   };
  
// //   return (
// //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">
// //       {/* Header */}
// //       <div className="bg-gray-800 border-b border-gray-700 px-6 py-3 flex justify-between items-center">
// //         <h2 className="text-xl font-bold">Motion Editor: {motion?.name || 'New Motion'}</h2>
// //         <div className="flex space-x-2">
// //           <button
// //             onClick={() => setRecording(!recording)}
// //             className={`px-3 py-1 rounded-lg flex items-center space-x-2 ${
// //               recording ? 'bg-red-600 animate-pulse' : 'bg-gray-700'
// //             }`}
// //           >
// //             <Camera size={16} />
// //             <span>{recording ? 'Recording...' : 'Record'}</span>
// //           </button>
// //           <button
// //             onClick={captureKeyframe}
// //             className="px-3 py-1 bg-yellow-600 rounded-lg flex items-center space-x-2"
// //           >
// //             <Bone size={16} />
// //             <span>Add Keyframe</span>
// //           </button>
// //           <button
// //             onClick={() => setIsPlaying(!isPlaying)}
// //             className="px-3 py-1 bg-blue-600 rounded-lg flex items-center space-x-2"
// //           >
// //             {isPlaying ? <Square size={16} /> : <Play size={16} />}
// //             <span>{isPlaying ? 'Stop' : 'Play'}</span>
// //           </button>
// //           <button
// //             onClick={() => setCurrentTime(0)}
// //             className="px-3 py-1 bg-gray-700 rounded-lg"
// //           >
// //             <RotateCcw size={16} />
// //           </button>
// //           <button
// //             onClick={handleSave}
// //             className="px-3 py-1 bg-green-600 rounded-lg flex items-center space-x-2"
// //           >
// //             <Save size={16} />
// //             <span>Save Motion</span>
// //           </button>
// //           <button
// //             onClick={onClose}
// //             className="px-3 py-1 bg-gray-700 rounded-lg"
// //           >
// //             Close
// //           </button>
// //         </div>
// //       </div>
      
// //       {/* 3D Viewport */}
// //       <div className="flex-1 relative">
// //         <Canvas shadows>
// //           <PerspectiveCamera makeDefault position={[3, 2, 4]} />
// //           <OrbitControls enablePan enableZoom enableRotate />
          
// //           <ambientLight intensity={0.6} />
// //           <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// //           <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
// //           <gridHelper args={[10, 20, '#3f51b5', '#1a1a2e']} position={[0, -1, 0]} />
          
// //           {/* Render all bones */}
// //           {Object.keys(boneHierarchy).map(boneName => renderBone(boneName))}
// //         </Canvas>
        
// //         {/* Instructions overlay */}
// //         <div className="absolute bottom-4 left-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 text-xs">
// //           <p>💡 Instructions:</p>
// //           <p>• Click on any colored sphere to select a bone</p>
// //           <p>• Use the 3D widget to move/rotate the bone</p>
// //           <p>• Click "Add Keyframe" to save current pose</p>
// //           <p>• Enable "Record" to auto-capture changes</p>
// //         </div>
// //       </div>
      
// //       {/* Timeline */}
// //       <Timeline
// //         duration={duration}
// //         currentTime={currentTime}
// //         keyframes={keyframes}
// //         onTimeChange={setCurrentTime}
// //         onKeyframeAdd={captureKeyframe}
// //         onKeyframeDelete={deleteKeyframe}
// //         onDurationChange={setDuration}
// //       />
// //     </div>
// //   );
// // }