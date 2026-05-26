import React, { useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line, Sphere, Cylinder } from '@react-three/drei';
import * as THREE from 'three';

export function StickFigureAdvanced({ motion, isPlaying, blendFactor = 0, color = '#ffaa44', scale = 1 }) {
  const groupRef = useRef();
  const timeRef = useRef(0);
  const bonesRef = useRef({});
  
  // Define all 11 bones with their hierarchy
  const boneDefinitions = {
    // Torso (1 part)
    torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: null, color: '#ffaa44' },
    
    // Head (1 part)
    head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
    
    // Left Arm (2 segments)
    leftUpperArm: { position: [-0.45, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
    leftLowerArm: { position: [-0.45, -0.35, 0], rotation: [0, 0, 0], parent: 'leftUpperArm', color: '#ff9944' },
    
    // Right Arm (2 segments)
    rightUpperArm: { position: [0.45, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
    rightLowerArm: { position: [0.45, -0.35, 0], rotation: [0, 0, 0], parent: 'rightUpperArm', color: '#ff9944' },
    
    // Left Leg (2 segments)
    leftUpperLeg: { position: [-0.35, -0.2, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
    leftLowerLeg: { position: [-0.35, -0.65, 0], rotation: [0, 0, 0], parent: 'leftUpperLeg', color: '#ff9944' },
    leftFoot: { position: [-0.35, -1.0, 0], rotation: [0, 0, 0], parent: 'leftLowerLeg', color: '#ff8844' },
    
    // Right Leg (2 segments)
    rightUpperLeg: { position: [0.35, -0.2, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
    rightLowerLeg: { position: [0.35, -0.65, 0], rotation: [0, 0, 0], parent: 'rightUpperLeg', color: '#ff9944' },
    rightFoot: { position: [0.35, -1.0, 0], rotation: [0, 0, 0], parent: 'rightLowerLeg', color: '#ff8844' }
  };
  
  // Helper to get bone visual length
  const getBoneLength = (boneName) => {
    const lengths = {
      leftUpperArm: 0.65, rightUpperArm: 0.65,
      leftLowerArm: 0.5, rightLowerArm: 0.5,
      leftUpperLeg: 0.45, rightUpperLeg: 0.45,
      leftLowerLeg: 0.35, rightLowerLeg: 0.35,
      leftFoot: 0.15, rightFoot: 0.15,
      torso: 1.2, head: 0.5
    };
    return lengths[boneName] || 0.4;
  };
  
  // Sample keyframes helper
  const sampleKeyframes = (keyframes, time, duration, loop) => {
    if (!keyframes || keyframes.length === 0) return 0;
    if (keyframes.length === 1) return keyframes[0][1];
    
    let animTime = time;
    if (loop && duration > 0) {
      animTime = time % duration;
    } else if (animTime > duration) {
      animTime = duration;
    }
    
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
  };
  
  // Evaluate animation
  const evaluateAnimation = (boneName, time, motionData) => {
    if (!motionData || !motionData.bones) {
      return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
    }
    
    const boneData = motionData.bones[boneName];
    if (!boneData) {
      return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
    }
    
    const duration = motionData.duration || 2.0;
    const loop = motionData.loop !== false;
    
    const result = {
      rotation: {
        x: sampleKeyframes(boneData.rotation_x, time, duration, loop),
        y: sampleKeyframes(boneData.rotation_y, time, duration, loop),
        z: sampleKeyframes(boneData.rotation_z, time, duration, loop)
      },
      position: {
        x: sampleKeyframes(boneData.position_x, time, duration, loop),
        y: sampleKeyframes(boneData.position_y, time, duration, loop),
        z: sampleKeyframes(boneData.position_z, time, duration, loop)
      }
    };
    
    return result;
  };
  
  // Get animation data from different formats
  const getAnimationData = (motionProp) => {
    if (!motionProp) return null;
    if (motionProp.bones) return motionProp;
    if (motionProp.animation_data && motionProp.animation_data.bones) return motionProp.animation_data;
    return null;
  };
  
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    
    if (isPlaying) {
      timeRef.current += delta;
    }
    
    const animData = getAnimationData(motion);
    if (!animData) return;
    
    const currentTime = timeRef.current;
    
    Object.keys(bonesRef.current).forEach(boneName => {
      const boneObj = bonesRef.current[boneName];
      if (!boneObj) return;
      
      const evalData = evaluateAnimation(boneName, currentTime, animData);
      
      boneObj.rotation.x = evalData.rotation.x || 0;
      boneObj.rotation.y = evalData.rotation.y || 0;
      boneObj.rotation.z = evalData.rotation.z || 0;
    });
  });
  
  useEffect(() => {
    timeRef.current = 0;
  }, [motion]);
  
  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.scale.set(scale, scale, scale);
    }
  }, [scale]);
  
  // Render bone as cylinder with joints
  const renderBone = (boneName) => {
    const def = boneDefinitions[boneName];
    if (!def) return null;
    
    const length = getBoneLength(boneName);
    const direction = new THREE.Vector3(0, -length, 0);
    
    return (
      <group key={boneName} ref={el => { if (el) bonesRef.current[boneName] = el; }} position={def.position}>
        {/* Bone cylinder */}
        <Cylinder 
          args={[0.06, 0.06, length, 6]} 
          position={[0, -length/2, 0]}
          rotation={[0, 0, 0]}
        >
          <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
        </Cylinder>
        
        {/* Joint sphere at end */}
        <Sphere args={[0.08, 16, 16]} position={[0, -length, 0]}>
          <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
        </Sphere>
      </group>
    );
  };
  
  return (
    <group ref={groupRef} position={[0, 0, 0]}>
      {/* Torso - central body */}
      <group ref={el => bonesRef.current.torso = el} position={[0, 0.6, 0]}>
        <Cylinder args={[0.15, 0.12, 1.2, 8]} position={[0, 0, 0]}>
          <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
        </Cylinder>
      </group>
      
      {/* Head */}
      <group ref={el => bonesRef.current.head = el} position={[0, 1.2, 0]}>
        <Sphere args={[0.35, 32, 32]}>
          <meshStandardMaterial color={color} roughness={0.2} />
        </Sphere>
        {/* Eyes */}
        <Sphere args={[0.08, 16, 16]} position={[-0.12, 0.15, 0.36]}>
          <meshStandardMaterial color="white" />
        </Sphere>
        <Sphere args={[0.08, 16, 16]} position={[0.12, 0.15, 0.36]}>
          <meshStandardMaterial color="white" />
        </Sphere>
        <Sphere args={[0.05, 16, 16]} position={[-0.12, 0.15, 0.42]}>
          <meshStandardMaterial color="black" />
        </Sphere>
        <Sphere args={[0.05, 16, 16]} position={[0.12, 0.15, 0.42]}>
          <meshStandardMaterial color="black" />
        </Sphere>
      </group>
      
      {/* Left Arm Segments */}
      {renderBone('leftUpperArm')}
      {renderBone('leftLowerArm')}
      
      {/* Right Arm Segments */}
      {renderBone('rightUpperArm')}
      {renderBone('rightLowerArm')}
      
      {/* Left Leg Segments */}
      {renderBone('leftUpperLeg')}
      {renderBone('leftLowerLeg')}
      {renderBone('leftFoot')}
      
      {/* Right Leg Segments */}
      {renderBone('rightUpperLeg')}
      {renderBone('rightLowerLeg')}
      {renderBone('rightFoot')}
    </group>
  );
}