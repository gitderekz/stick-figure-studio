import React, { useRef, useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line, Sphere, Cylinder } from '@react-three/drei';
import * as THREE from 'three';

export function StickFigure({ motion, isPlaying, blendFactor, color = '#ffaa44' }) {
  const groupRef = useRef();
  const timeRef = useRef(0);
  const startTimeRef = useRef(performance.now() / 1000);
  
  // Bone references
  const bones = useRef({
    torso: null,
    head: null,
    leftArm: null,
    rightArm: null,
    leftLeg: null,
    rightLeg: null
  });
  
  // Evaluate keyframe animation
  const evaluateAnimation = (boneName, currentTime, motionData) => {
    if (!motionData || !motionData.bones || !motionData.bones[boneName]) {
      return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
    }
    
    const boneData = motionData.bones[boneName];
    const result = { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
    
    // Handle looping
    let animTime = currentTime;
    if (motionData.loop) {
      animTime = currentTime % motionData.duration;
    } else if (animTime > motionData.duration) {
      animTime = motionData.duration;
    }
    
    // Evaluate each rotation component
    ['rotation_z', 'rotation_x', 'rotation_y'].forEach(rotAxis => {
      if (boneData[rotAxis]) {
        const keyframes = boneData[rotAxis];
        // Find surrounding keyframes
        let prevFrame = keyframes[0];
        let nextFrame = keyframes[keyframes.length - 1];
        
        for (let i = 0; i < keyframes.length - 1; i++) {
          if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
            prevFrame = keyframes[i];
            nextFrame = keyframes[i + 1];
            break;
          }
        }
        
        // Linear interpolation
        const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
        const value = prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
        
        const axis = rotAxis.replace('rotation_', '');
        result.rotation[axis] = value;
      }
    });
    
    // Evaluate position
    if (boneData.position_y) {
      const keyframes = boneData.position_y;
      let prevFrame = keyframes[0];
      let nextFrame = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
          prevFrame = keyframes[i];
          nextFrame = keyframes[i + 1];
          break;
        }
      }
      
      const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
      result.position.y = prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
    }
    
    return result;
  };
  
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    
    if (isPlaying) {
      timeRef.current += delta;
    }
    
    // Apply animation to bones
    const currentTime = timeRef.current;
    
    Object.keys(bones.current).forEach(boneName => {
      const boneObj = bones.current[boneName];
      if (!boneObj) return;
      
      const animData = evaluateAnimation(boneName, currentTime, motion);
      
      // Apply rotations
      boneObj.rotation.x = animData.rotation.x || 0;
      boneObj.rotation.y = animData.rotation.y || 0;
      boneObj.rotation.z = animData.rotation.z || 0;
      
      // Apply position offsets
      if (animData.position.y !== undefined && boneName === 'torso') {
        boneObj.position.y = animData.position.y;
      }
    });
  });
  
  // Reset time when motion changes
  useEffect(() => {
    timeRef.current = 0;
    startTimeRef.current = performance.now() / 1000;
  }, [motion]);
  
  return (
    <group ref={groupRef} position={[0, 0, 0]}>
      {/* Torso */}
      <group ref={el => bones.current.torso = el}>
        <Line
          points={[[0, 1.2, 0], [0, 0, 0]]}
          color={color}
          lineWidth={4}
        />
        
        {/* Head */}
        <group ref={el => bones.current.head = el} position={[0, 1.6, 0]}>
          <Sphere args={[0.4, 32, 32]}>
            <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
          </Sphere>
          {/* Eyes */}
          <Sphere args={[0.08, 16, 16]} position={[-0.15, 0.15, 0.41]}>
            <meshStandardMaterial color="white" />
          </Sphere>
          <Sphere args={[0.08, 16, 16]} position={[0.15, 0.15, 0.41]}>
            <meshStandardMaterial color="white" />
          </Sphere>
          <Sphere args={[0.05, 16, 16]} position={[-0.15, 0.15, 0.45]}>
            <meshStandardMaterial color="black" />
          </Sphere>
          <Sphere args={[0.05, 16, 16]} position={[0.15, 0.15, 0.45]}>
            <meshStandardMaterial color="black" />
          </Sphere>
        </group>
        
        {/* Left Arm */}
        <group ref={el => bones.current.leftArm = el} position={[-0.7, 1.1, 0]}>
          <Cylinder args={[0.08, 0.08, 0.8, 6]} position={[0, -0.4, 0]}>
            <meshStandardMaterial color={color} />
          </Cylinder>
        </group>
        
        {/* Right Arm */}
        <group ref={el => bones.current.rightArm = el} position={[0.7, 1.1, 0]}>
          <Cylinder args={[0.08, 0.08, 0.8, 6]} position={[0, -0.4, 0]}>
            <meshStandardMaterial color={color} />
          </Cylinder>
        </group>
        
        {/* Left Leg */}
        <group ref={el => bones.current.leftLeg = el} position={[-0.4, 0, 0]}>
          <Cylinder args={[0.1, 0.08, 0.9, 6]} position={[0, -0.45, 0]}>
            <meshStandardMaterial color={color} />
          </Cylinder>
        </group>
        
        {/* Right Leg */}
        <group ref={el => bones.current.rightLeg = el} position={[0.4, 0, 0]}>
          <Cylinder args={[0.1, 0.08, 0.9, 6]} position={[0, -0.45, 0]}>
            <meshStandardMaterial color={color} />
          </Cylinder>
        </group>
      </group>
    </group>
  );
}