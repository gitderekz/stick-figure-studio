import React, { useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sphere, Cylinder } from '@react-three/drei';
import * as THREE from 'three';
import { CHARACTER_TYPES, CHARACTER_DEFINITIONS } from '../constants/characterTypes';

export function StickFigure({ motion, isPlaying, blendFactor = 0, color = '#ffaa44', scale = 1, characterType = CHARACTER_TYPES.ADVANCED }) {
  const groupRef = useRef();
  const timeRef = useRef(0);
  const bonesRef = useRef({});
  const upperArmRefs = useRef({ left: null, right: null });
  const upperLegRefs = useRef({ left: null, right: null });
  
  // Torso dimensions - from bottom to top
  const TORSO_HEIGHT = 1.0;
  const TORSO_BOTTOM_Y = 0.3;
  const TORSO_TOP_Y = TORSO_BOTTOM_Y + TORSO_HEIGHT; // 1.3
  
  // Attachment points from TOP of torso:
  const TORSO_QUARTER_FROM_TOP = TORSO_TOP_Y - (TORSO_HEIGHT * 0.25); // 1.3 - 0.25 = 1.05
  const TORSO_BOTTOM_ATTACH = TORSO_BOTTOM_Y; // 0.3
  
  // Arm dimensions
  const UPPER_ARM_LENGTH = 0.4;
  const LOWER_ARM_LENGTH = 0.38;
  const ARM_RADIUS = 0.06;
  
  // Leg dimensions
  const UPPER_LEG_LENGTH = 0.42;
  const LOWER_LEG_LENGTH = 0.4;
  const LEG_RADIUS = 0.07;
  const FOOT_LENGTH = 0.12;
  
  // Default positions for bones
  const DEFAULT_POSITIONS = {
    leftUpperArm: { x: -0.48, y: 1.05, z: 0 },
    rightUpperArm: { x: 0.48, y: 1.05, z: 0 },
    leftUpperLeg: { x: -0.38, y: 0.3, z: 0 },
    rightUpperLeg: { x: 0.38, y: 0.3, z: 0 },
    leftLowerArm: { x: -0.48, y: 0.65, z: 0 },
    rightLowerArm: { x: 0.48, y: 0.65, z: 0 },
    leftLowerLeg: { x: -0.38, y: -0.12, z: 0 },
    rightLowerLeg: { x: 0.38, y: -0.12, z: 0 },
    leftFoot: { x: -0.38, y: -0.52, z: 0 },
    rightFoot: { x: 0.38, y: -0.52, z: 0 }
  };
  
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
  
  const evaluateAnimation = (boneName, time, motionData) => {
    if (!motionData || !motionData.bones) {
      return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
    }
    
    let boneData = motionData.bones[boneName];
    
    // Compatibility mapping
    if (!boneData && characterType === CHARACTER_TYPES.CLASSIC) {
      if (boneName === 'leftUpperArm') boneData = motionData.bones['leftArm'];
      if (boneName === 'rightUpperArm') boneData = motionData.bones['rightArm'];
      if (boneName === 'leftUpperLeg') boneData = motionData.bones['leftLeg'];
      if (boneName === 'rightUpperLeg') boneData = motionData.bones['rightLeg'];
    } else if (!boneData && characterType === CHARACTER_TYPES.ADVANCED) {
      if (boneName === 'leftArm') boneData = motionData.bones['leftUpperArm'];
      if (boneName === 'rightArm') boneData = motionData.bones['rightUpperArm'];
      if (boneName === 'leftLeg') boneData = motionData.bones['leftUpperLeg'];
      if (boneName === 'rightLeg') boneData = motionData.bones['rightUpperLeg'];
    }
    
    const duration = motionData.duration || 2.0;
    const loop = motionData.loop !== false;
    
    const result = {
      rotation: { x: 0, y: 0, z: 0 },
      position: { x: 0, y: 0, z: 0 }
    };
    
    if (boneData) {
      result.rotation = {
        x: sampleKeyframes(boneData.rotation_x, time, duration, loop),
        y: sampleKeyframes(boneData.rotation_y, time, duration, loop),
        z: sampleKeyframes(boneData.rotation_z, time, duration, loop)
      };
      result.position = {
        x: sampleKeyframes(boneData.position_x, time, duration, loop),
        y: sampleKeyframes(boneData.position_y, time, duration, loop),
        z: sampleKeyframes(boneData.position_z, time, duration, loop)
      };
    }
    
    return result;
  };
  
  const getAnimationData = (motionProp) => {
    if (!motionProp) return null;
    if (motionProp.bones) return motionProp;
    if (motionProp.animation_data && motionProp.animation_data.bones) return motionProp.animation_data;
    return null;
  };
  
  // Calculate elbow position based on upper arm rotation
  const getElbowPosition = (shoulderX, shoulderY, shoulderZ, rotationZ, armLength) => {
    const angle = rotationZ;
    const dx = -Math.sin(angle) * armLength;
    const dy = -Math.cos(angle) * armLength;
    return {
      x: shoulderX + dx,
      y: shoulderY + dy,
      z: shoulderZ
    };
  };
  
  // Calculate knee position based on upper leg rotation
  const getKneePosition = (hipX, hipY, hipZ, rotationZ, legLength) => {
    const angle = rotationZ;
    const dx = -Math.sin(angle) * legLength;
    const dy = -Math.cos(angle) * legLength;
    return {
      x: hipX + dx,
      y: hipY + dy,
      z: hipZ
    };
  };
  
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    
    if (isPlaying) {
      timeRef.current += delta;
    }
    
    const animData = getAnimationData(motion);
    const currentTimeValue = timeRef.current;
    
    // Update rotations and positions for all bones
    Object.keys(bonesRef.current).forEach(boneName => {
      const boneObj = bonesRef.current[boneName];
      if (!boneObj) return;
      
      const evalData = animData ? evaluateAnimation(boneName, currentTimeValue, animData) : null;
      
      if (evalData) {
        // Apply rotation
        boneObj.rotation.x = evalData.rotation.x || 0;
        boneObj.rotation.y = evalData.rotation.y || 0;
        boneObj.rotation.z = evalData.rotation.z || 0;
        
        // Apply position if available (for motion capture data)
        if (evalData.position.x !== 0 || evalData.position.y !== 0 || evalData.position.z !== 0) {
          boneObj.position.x = (DEFAULT_POSITIONS[boneName]?.x || 0) + evalData.position.x;
          boneObj.position.y = (DEFAULT_POSITIONS[boneName]?.y || 0) + evalData.position.y;
          boneObj.position.z = (DEFAULT_POSITIONS[boneName]?.z || 0) + evalData.position.z;
        }
      }
    });
    
    // Update lower arm positions based on upper arm rotation (for rotation-based animation)
    if (upperArmRefs.current.left && bonesRef.current.leftUpperArm) {
      const upperArm = bonesRef.current.leftUpperArm;
      const shoulderPos = { x: -0.48, y: TORSO_QUARTER_FROM_TOP, z: 0 };
      const elbowPos = getElbowPosition(shoulderPos.x, shoulderPos.y, shoulderPos.z, upperArm.rotation.z, UPPER_ARM_LENGTH);
      
      if (bonesRef.current.leftLowerArm) {
        bonesRef.current.leftLowerArm.position.x = elbowPos.x;
        bonesRef.current.leftLowerArm.position.y = elbowPos.y;
        bonesRef.current.leftLowerArm.position.z = elbowPos.z;
      }
    }
    
    if (upperArmRefs.current.right && bonesRef.current.rightUpperArm) {
      const upperArm = bonesRef.current.rightUpperArm;
      const shoulderPos = { x: 0.48, y: TORSO_QUARTER_FROM_TOP, z: 0 };
      const elbowPos = getElbowPosition(shoulderPos.x, shoulderPos.y, shoulderPos.z, upperArm.rotation.z, UPPER_ARM_LENGTH);
      
      if (bonesRef.current.rightLowerArm) {
        bonesRef.current.rightLowerArm.position.x = elbowPos.x;
        bonesRef.current.rightLowerArm.position.y = elbowPos.y;
        bonesRef.current.rightLowerArm.position.z = elbowPos.z;
      }
    }
    
    // Update lower leg positions based on upper leg rotation
    if (upperLegRefs.current.left && bonesRef.current.leftUpperLeg) {
      const upperLeg = bonesRef.current.leftUpperLeg;
      const hipPos = { x: -0.38, y: TORSO_BOTTOM_ATTACH, z: 0 };
      const kneePos = getKneePosition(hipPos.x, hipPos.y, hipPos.z, upperLeg.rotation.z, UPPER_LEG_LENGTH);
      
      if (bonesRef.current.leftLowerLeg) {
        bonesRef.current.leftLowerLeg.position.x = kneePos.x;
        bonesRef.current.leftLowerLeg.position.y = kneePos.y;
        bonesRef.current.leftLowerLeg.position.z = kneePos.z;
      }
      
      if (bonesRef.current.leftFoot && bonesRef.current.leftLowerLeg) {
        const lowerLeg = bonesRef.current.leftLowerLeg;
        const anklePos = getKneePosition(kneePos.x, kneePos.y, kneePos.z, lowerLeg.rotation.z, LOWER_LEG_LENGTH);
        bonesRef.current.leftFoot.position.x = anklePos.x;
        bonesRef.current.leftFoot.position.y = anklePos.y;
        bonesRef.current.leftFoot.position.z = anklePos.z;
      }
    }
    
    if (upperLegRefs.current.right && bonesRef.current.rightUpperLeg) {
      const upperLeg = bonesRef.current.rightUpperLeg;
      const hipPos = { x: 0.38, y: TORSO_BOTTOM_ATTACH, z: 0 };
      const kneePos = getKneePosition(hipPos.x, hipPos.y, hipPos.z, upperLeg.rotation.z, UPPER_LEG_LENGTH);
      
      if (bonesRef.current.rightLowerLeg) {
        bonesRef.current.rightLowerLeg.position.x = kneePos.x;
        bonesRef.current.rightLowerLeg.position.y = kneePos.y;
        bonesRef.current.rightLowerLeg.position.z = kneePos.z;
      }
      
      if (bonesRef.current.rightFoot && bonesRef.current.rightLowerLeg) {
        const lowerLeg = bonesRef.current.rightLowerLeg;
        const anklePos = getKneePosition(kneePos.x, kneePos.y, kneePos.z, lowerLeg.rotation.z, LOWER_LEG_LENGTH);
        bonesRef.current.rightFoot.position.x = anklePos.x;
        bonesRef.current.rightFoot.position.y = anklePos.y;
        bonesRef.current.rightFoot.position.z = anklePos.z;
      }
    }
  });
  
  useEffect(() => {
    timeRef.current = 0;
  }, [motion, characterType]);
  
  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.scale.set(scale, scale, scale);
    }
  }, [scale]);
  
  // Render Torso
  const renderTorso = () => {
    return (
      <group ref={el => { if (el) bonesRef.current.torso = el; }} position={[0, TORSO_BOTTOM_Y, 0]}>
        <Cylinder args={[0.13, 0.11, TORSO_HEIGHT, 8]} position={[0, TORSO_HEIGHT / 2, 0]}>
          <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
        </Cylinder>
      </group>
    );
  };
  
  // Render Head
  const renderHead = () => {
    const neckLength = 0.12;
    const headTopY = TORSO_TOP_Y;
    
    return (
      <group ref={el => { if (el) bonesRef.current.head = el; }} position={[0, headTopY, 0]}>
        <Cylinder args={[0.07, 0.07, neckLength, 6]} position={[0, neckLength / 2, 0]}>
          <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
        </Cylinder>
        <Sphere args={[0.32, 32, 32]} position={[0, neckLength + 0.1, 0]}>
          <meshStandardMaterial color={color} roughness={0.2} />
        </Sphere>
        <Sphere args={[0.08, 16, 16]} position={[-0.13, neckLength + 0.2, 0.33]}>
          <meshStandardMaterial color="white" />
        </Sphere>
        <Sphere args={[0.08, 16, 16]} position={[0.13, neckLength + 0.2, 0.33]}>
          <meshStandardMaterial color="white" />
        </Sphere>
        <Sphere args={[0.05, 16, 16]} position={[-0.13, neckLength + 0.2, 0.39]}>
          <meshStandardMaterial color="black" />
        </Sphere>
        <Sphere args={[0.05, 16, 16]} position={[0.13, neckLength + 0.2, 0.39]}>
          <meshStandardMaterial color="black" />
        </Sphere>
      </group>
    );
  };
  
  // Render Advanced Character - Connected Limbs
  const renderAdvancedCharacter = () => {
    const shoulderY = TORSO_QUARTER_FROM_TOP;
    const hipY = TORSO_BOTTOM_ATTACH;
    
    return (
      <>
        {/* LEFT UPPER ARM */}
        <group 
          ref={el => { 
            if (el) {
              bonesRef.current.leftUpperArm = el;
              upperArmRefs.current.left = el;
            }
          }} 
          position={[-0.48, shoulderY, 0]}
        >
          <Cylinder args={[ARM_RADIUS, ARM_RADIUS, UPPER_ARM_LENGTH, 8]} position={[0, -UPPER_ARM_LENGTH / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
          <Sphere args={[ARM_RADIUS + 0.02, 8, 8]} position={[0, -UPPER_ARM_LENGTH, 0]}>
            <meshStandardMaterial color={color} roughness={0.3} />
          </Sphere>
        </group>
        
        {/* LEFT LOWER ARM */}
        <group 
          ref={el => { if (el) bonesRef.current.leftLowerArm = el; }} 
          position={[-0.48, shoulderY - UPPER_ARM_LENGTH, 0]}
        >
          <Cylinder args={[ARM_RADIUS - 0.01, ARM_RADIUS - 0.01, LOWER_ARM_LENGTH, 8]} position={[0, -LOWER_ARM_LENGTH / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
          <Sphere args={[ARM_RADIUS, 8, 8]} position={[0, -LOWER_ARM_LENGTH, 0]}>
            <meshStandardMaterial color={color} roughness={0.3} />
          </Sphere>
        </group>
        
        {/* RIGHT UPPER ARM */}
        <group 
          ref={el => { 
            if (el) {
              bonesRef.current.rightUpperArm = el;
              upperArmRefs.current.right = el;
            }
          }} 
          position={[0.48, shoulderY, 0]}
        >
          <Cylinder args={[ARM_RADIUS, ARM_RADIUS, UPPER_ARM_LENGTH, 8]} position={[0, -UPPER_ARM_LENGTH / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
          <Sphere args={[ARM_RADIUS + 0.02, 8, 8]} position={[0, -UPPER_ARM_LENGTH, 0]}>
            <meshStandardMaterial color={color} roughness={0.3} />
          </Sphere>
        </group>
        
        {/* RIGHT LOWER ARM */}
        <group 
          ref={el => { if (el) bonesRef.current.rightLowerArm = el; }} 
          position={[0.48, shoulderY - UPPER_ARM_LENGTH, 0]}
        >
          <Cylinder args={[ARM_RADIUS - 0.01, ARM_RADIUS - 0.01, LOWER_ARM_LENGTH, 8]} position={[0, -LOWER_ARM_LENGTH / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
          <Sphere args={[ARM_RADIUS, 8, 8]} position={[0, -LOWER_ARM_LENGTH, 0]}>
            <meshStandardMaterial color={color} roughness={0.3} />
          </Sphere>
        </group>
        
        {/* LEFT UPPER LEG */}
        <group 
          ref={el => { 
            if (el) {
              bonesRef.current.leftUpperLeg = el;
              upperLegRefs.current.left = el;
            }
          }} 
          position={[-0.38, hipY, 0]}
        >
          <Cylinder args={[LEG_RADIUS, LEG_RADIUS, UPPER_LEG_LENGTH, 8]} position={[0, -UPPER_LEG_LENGTH / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
          <Sphere args={[LEG_RADIUS + 0.02, 8, 8]} position={[0, -UPPER_LEG_LENGTH, 0]}>
            <meshStandardMaterial color={color} roughness={0.3} />
          </Sphere>
        </group>
        
        {/* LEFT LOWER LEG */}
        <group 
          ref={el => { if (el) bonesRef.current.leftLowerLeg = el; }} 
          position={[-0.38, hipY - UPPER_LEG_LENGTH, 0]}
        >
          <Cylinder args={[LEG_RADIUS - 0.01, LEG_RADIUS - 0.01, LOWER_LEG_LENGTH, 8]} position={[0, -LOWER_LEG_LENGTH / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
        </group>
        
        {/* LEFT FOOT */}
        <group 
          ref={el => { if (el) bonesRef.current.leftFoot = el; }} 
          position={[-0.38, hipY - UPPER_LEG_LENGTH - LOWER_LEG_LENGTH, 0]}
        >
          <Cylinder args={[0.05, 0.05, FOOT_LENGTH, 6]} position={[0, -FOOT_LENGTH / 2, 0]} rotation={[0, 0, 0.2]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
        </group>
        
        {/* RIGHT UPPER LEG */}
        <group 
          ref={el => { 
            if (el) {
              bonesRef.current.rightUpperLeg = el;
              upperLegRefs.current.right = el;
            }
          }} 
          position={[0.38, hipY, 0]}
        >
          <Cylinder args={[LEG_RADIUS, LEG_RADIUS, UPPER_LEG_LENGTH, 8]} position={[0, -UPPER_LEG_LENGTH / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
          <Sphere args={[LEG_RADIUS + 0.02, 8, 8]} position={[0, -UPPER_LEG_LENGTH, 0]}>
            <meshStandardMaterial color={color} roughness={0.3} />
          </Sphere>
        </group>
        
        {/* RIGHT LOWER LEG */}
        <group 
          ref={el => { if (el) bonesRef.current.rightLowerLeg = el; }} 
          position={[0.38, hipY - UPPER_LEG_LENGTH, 0]}
        >
          <Cylinder args={[LEG_RADIUS - 0.01, LEG_RADIUS - 0.01, LOWER_LEG_LENGTH, 8]} position={[0, -LOWER_LEG_LENGTH / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
        </group>
        
        {/* RIGHT FOOT */}
        <group 
          ref={el => { if (el) bonesRef.current.rightFoot = el; }} 
          position={[0.38, hipY - UPPER_LEG_LENGTH - LOWER_LEG_LENGTH, 0]}
        >
          <Cylinder args={[0.05, 0.05, FOOT_LENGTH, 6]} position={[0, -FOOT_LENGTH / 2, 0]} rotation={[0, 0, -0.2]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
        </group>
      </>
    );
  };
  
  // Render Classic Character
  const renderClassicCharacter = () => {
    const shoulderY = TORSO_QUARTER_FROM_TOP;
    const hipY = TORSO_BOTTOM_ATTACH;
    const armLength = 0.7;
    const legLength = 0.85;
    const armRadius = 0.07;
    const legRadius = 0.08;
    
    return (
      <>
        {/* Left Arm */}
        <group ref={el => { if (el) bonesRef.current.leftArm = el; }} position={[-0.48, shoulderY, 0]}>
          <Cylinder args={[armRadius, armRadius, armLength, 8]} position={[0, -armLength / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
          <Sphere args={[armRadius + 0.02, 8, 8]} position={[0, -armLength, 0]}>
            <meshStandardMaterial color={color} roughness={0.3} />
          </Sphere>
        </group>
        
        {/* Right Arm */}
        <group ref={el => { if (el) bonesRef.current.rightArm = el; }} position={[0.48, shoulderY, 0]}>
          <Cylinder args={[armRadius, armRadius, armLength, 8]} position={[0, -armLength / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
          <Sphere args={[armRadius + 0.02, 8, 8]} position={[0, -armLength, 0]}>
            <meshStandardMaterial color={color} roughness={0.3} />
          </Sphere>
        </group>
        
        {/* Left Leg */}
        <group ref={el => { if (el) bonesRef.current.leftLeg = el; }} position={[-0.38, hipY, 0]}>
          <Cylinder args={[legRadius, legRadius, legLength, 8]} position={[0, -legLength / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
        </group>
        
        {/* Right Leg */}
        <group ref={el => { if (el) bonesRef.current.rightLeg = el; }} position={[0.38, hipY, 0]}>
          <Cylinder args={[legRadius, legRadius, legLength, 8]} position={[0, -legLength / 2, 0]}>
            <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
          </Cylinder>
        </group>
      </>
    );
  };
  
  return (
    <group ref={groupRef} position={[0, 0, 0]}>
      {renderTorso()}
      {renderHead()}
      {characterType === CHARACTER_TYPES.CLASSIC ? renderClassicCharacter() : renderAdvancedCharacter()}
    </group>
  );
}






// import React, { useRef, useEffect } from 'react';
// import { useFrame } from '@react-three/fiber';
// import { Sphere, Cylinder } from '@react-three/drei';
// import * as THREE from 'three';
// import { CHARACTER_TYPES, CHARACTER_DEFINITIONS } from '../constants/characterTypes';

// export function StickFigure({ motion, isPlaying, blendFactor = 0, color = '#ffaa44', scale = 1, characterType = CHARACTER_TYPES.ADVANCED }) {
//   const groupRef = useRef();
//   const timeRef = useRef(0);
//   const bonesRef = useRef({});
//   const upperArmRefs = useRef({ left: null, right: null });
//   const upperLegRefs = useRef({ left: null, right: null });
  
//   // Torso dimensions - from bottom to top
//   const TORSO_HEIGHT = 1.0;
//   const TORSO_BOTTOM_Y = 0.3;
//   const TORSO_TOP_Y = TORSO_BOTTOM_Y + TORSO_HEIGHT; // 1.3
  
//   // Attachment points from TOP of torso:
//   const TORSO_QUARTER_FROM_TOP = TORSO_TOP_Y - (TORSO_HEIGHT * 0.25); // 1.3 - 0.25 = 1.05
//   const TORSO_BOTTOM_ATTACH = TORSO_BOTTOM_Y; // 0.3
  
//   // Arm dimensions
//   const UPPER_ARM_LENGTH = 0.4;
//   const LOWER_ARM_LENGTH = 0.38;
//   const ARM_RADIUS = 0.06;
  
//   // Leg dimensions
//   const UPPER_LEG_LENGTH = 0.42;
//   const LOWER_LEG_LENGTH = 0.4;
//   const LEG_RADIUS = 0.07;
//   const FOOT_LENGTH = 0.12;
  
//   const sampleKeyframes = (keyframes, time, duration, loop) => {
//     if (!keyframes || keyframes.length === 0) return 0;
//     if (keyframes.length === 1) return keyframes[0][1];
    
//     let animTime = time;
//     if (loop && duration > 0) {
//       animTime = time % duration;
//     } else if (animTime > duration) {
//       animTime = duration;
//     }
    
//     let prevFrame = keyframes[0];
//     let nextFrame = keyframes[keyframes.length - 1];
    
//     for (let i = 0; i < keyframes.length - 1; i++) {
//       if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
//         prevFrame = keyframes[i];
//         nextFrame = keyframes[i + 1];
//         break;
//       }
//     }
    
//     if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
//     const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
//     return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
//   };
  
//   const evaluateAnimation = (boneName, time, motionData) => {
//     if (!motionData || !motionData.bones) {
//       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
//     }
    
//     let boneData = motionData.bones[boneName];
    
//     // Compatibility mapping
//     if (!boneData && characterType === CHARACTER_TYPES.CLASSIC) {
//       if (boneName === 'leftUpperArm') boneData = motionData.bones['leftArm'];
//       if (boneName === 'rightUpperArm') boneData = motionData.bones['rightArm'];
//       if (boneName === 'leftUpperLeg') boneData = motionData.bones['leftLeg'];
//       if (boneName === 'rightUpperLeg') boneData = motionData.bones['rightLeg'];
//     } else if (!boneData && characterType === CHARACTER_TYPES.ADVANCED) {
//       if (boneName === 'leftArm') boneData = motionData.bones['leftUpperArm'];
//       if (boneName === 'rightArm') boneData = motionData.bones['rightUpperArm'];
//       if (boneName === 'leftLeg') boneData = motionData.bones['leftUpperLeg'];
//       if (boneName === 'rightLeg') boneData = motionData.bones['rightUpperLeg'];
//     }
    
//     if (!boneData) {
//       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
//     }
    
//     const duration = motionData.duration || 2.0;
//     const loop = motionData.loop !== false;
    
//     return {
//       rotation: {
//         x: sampleKeyframes(boneData.rotation_x, time, duration, loop),
//         y: sampleKeyframes(boneData.rotation_y, time, duration, loop),
//         z: sampleKeyframes(boneData.rotation_z, time, duration, loop)
//       },
//       position: {
//         x: sampleKeyframes(boneData.position_x, time, duration, loop),
//         y: sampleKeyframes(boneData.position_y, time, duration, loop),
//         z: sampleKeyframes(boneData.position_z, time, duration, loop)
//       }
//     };
//   };
  
//   const getAnimationData = (motionProp) => {
//     if (!motionProp) return null;
//     if (motionProp.bones) return motionProp;
//     if (motionProp.animation_data && motionProp.animation_data.bones) return motionProp.animation_data;
//     return null;
//   };
  
//   // Calculate elbow position based on upper arm rotation
//   const getElbowPosition = (shoulderX, shoulderY, shoulderZ, rotationZ, armLength) => {
//     // Apply rotation to the direction vector (0, -armLength, 0)
//     const angle = rotationZ;
//     const dx = -Math.sin(angle) * armLength;
//     const dy = -Math.cos(angle) * armLength;
//     return {
//       x: shoulderX + dx,
//       y: shoulderY + dy,
//       z: shoulderZ
//     };
//   };
  
//   // Calculate knee position based on upper leg rotation
//   const getKneePosition = (hipX, hipY, hipZ, rotationZ, legLength) => {
//     const angle = rotationZ;
//     const dx = -Math.sin(angle) * legLength;
//     const dy = -Math.cos(angle) * legLength;
//     return {
//       x: hipX + dx,
//       y: hipY + dy,
//       z: hipZ
//     };
//   };
  
//   useFrame((state, delta) => {
//     if (!groupRef.current) return;
    
//     if (isPlaying) {
//       timeRef.current += delta;
//     }
    
//     const animData = getAnimationData(motion);
//     if (!animData) return;
    
//     const currentTimeValue = timeRef.current;
    
//     // Update rotations for all bones
//     Object.keys(bonesRef.current).forEach(boneName => {
//       const boneObj = bonesRef.current[boneName];
//       if (!boneObj) return;
      
//       const evalData = evaluateAnimation(boneName, currentTimeValue, animData);
//       boneObj.rotation.x = evalData.rotation.x || 0;
//       boneObj.rotation.y = evalData.rotation.y || 0;
//       boneObj.rotation.z = evalData.rotation.z || 0;
//     });
    
//     // Update lower arm positions based on upper arm elbow position
//     if (upperArmRefs.current.left && bonesRef.current.leftUpperArm) {
//       const upperArm = bonesRef.current.leftUpperArm;
//       const shoulderPos = { x: -0.48, y: TORSO_QUARTER_FROM_TOP, z: 0 };
//       const elbowPos = getElbowPosition(shoulderPos.x, shoulderPos.y, shoulderPos.z, upperArm.rotation.z, UPPER_ARM_LENGTH);
      
//       if (bonesRef.current.leftLowerArm) {
//         bonesRef.current.leftLowerArm.position.x = elbowPos.x;
//         bonesRef.current.leftLowerArm.position.y = elbowPos.y;
//         bonesRef.current.leftLowerArm.position.z = elbowPos.z;
//       }
//     }
    
//     if (upperArmRefs.current.right && bonesRef.current.rightUpperArm) {
//       const upperArm = bonesRef.current.rightUpperArm;
//       const shoulderPos = { x: 0.48, y: TORSO_QUARTER_FROM_TOP, z: 0 };
//       const elbowPos = getElbowPosition(shoulderPos.x, shoulderPos.y, shoulderPos.z, upperArm.rotation.z, UPPER_ARM_LENGTH);
      
//       if (bonesRef.current.rightLowerArm) {
//         bonesRef.current.rightLowerArm.position.x = elbowPos.x;
//         bonesRef.current.rightLowerArm.position.y = elbowPos.y;
//         bonesRef.current.rightLowerArm.position.z = elbowPos.z;
//       }
//     }
    
//     // Update lower leg positions based on upper leg knee position
//     if (upperLegRefs.current.left && bonesRef.current.leftUpperLeg) {
//       const upperLeg = bonesRef.current.leftUpperLeg;
//       const hipPos = { x: -0.38, y: TORSO_BOTTOM_ATTACH, z: 0 };
//       const kneePos = getKneePosition(hipPos.x, hipPos.y, hipPos.z, upperLeg.rotation.z, UPPER_LEG_LENGTH);
      
//       if (bonesRef.current.leftLowerLeg) {
//         bonesRef.current.leftLowerLeg.position.x = kneePos.x;
//         bonesRef.current.leftLowerLeg.position.y = kneePos.y;
//         bonesRef.current.leftLowerLeg.position.z = kneePos.z;
//       }
      
//       // Update foot position based on lower leg
//       if (bonesRef.current.leftFoot && bonesRef.current.leftLowerLeg) {
//         const lowerLeg = bonesRef.current.leftLowerLeg;
//         const anklePos = getKneePosition(kneePos.x, kneePos.y, kneePos.z, lowerLeg.rotation.z, LOWER_LEG_LENGTH);
//         bonesRef.current.leftFoot.position.x = anklePos.x;
//         bonesRef.current.leftFoot.position.y = anklePos.y;
//         bonesRef.current.leftFoot.position.z = anklePos.z;
//       }
//     }
    
//     if (upperLegRefs.current.right && bonesRef.current.rightUpperLeg) {
//       const upperLeg = bonesRef.current.rightUpperLeg;
//       const hipPos = { x: 0.38, y: TORSO_BOTTOM_ATTACH, z: 0 };
//       const kneePos = getKneePosition(hipPos.x, hipPos.y, hipPos.z, upperLeg.rotation.z, UPPER_LEG_LENGTH);
      
//       if (bonesRef.current.rightLowerLeg) {
//         bonesRef.current.rightLowerLeg.position.x = kneePos.x;
//         bonesRef.current.rightLowerLeg.position.y = kneePos.y;
//         bonesRef.current.rightLowerLeg.position.z = kneePos.z;
//       }
      
//       // Update foot position based on lower leg
//       if (bonesRef.current.rightFoot && bonesRef.current.rightLowerLeg) {
//         const lowerLeg = bonesRef.current.rightLowerLeg;
//         const anklePos = getKneePosition(kneePos.x, kneePos.y, kneePos.z, lowerLeg.rotation.z, LOWER_LEG_LENGTH);
//         bonesRef.current.rightFoot.position.x = anklePos.x;
//         bonesRef.current.rightFoot.position.y = anklePos.y;
//         bonesRef.current.rightFoot.position.z = anklePos.z;
//       }
//     }
//   });
  
//   useEffect(() => {
//     timeRef.current = 0;
//   }, [motion, characterType]);
  
//   useEffect(() => {
//     if (groupRef.current) {
//       groupRef.current.scale.set(scale, scale, scale);
//     }
//   }, [scale]);
  
//   // Render Torso
//   const renderTorso = () => {
//     return (
//       <group ref={el => { if (el) bonesRef.current.torso = el; }} position={[0, TORSO_BOTTOM_Y, 0]}>
//         <Cylinder args={[0.13, 0.11, TORSO_HEIGHT, 8]} position={[0, TORSO_HEIGHT / 2, 0]}>
//           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
//         </Cylinder>
//       </group>
//     );
//   };
  
//   // Render Head
//   const renderHead = () => {
//     const neckLength = 0.12;
//     const headTopY = TORSO_TOP_Y;
    
//     return (
//       <group ref={el => { if (el) bonesRef.current.head = el; }} position={[0, headTopY, 0]}>
//         <Cylinder args={[0.07, 0.07, neckLength, 6]} position={[0, neckLength / 2, 0]}>
//           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
//         </Cylinder>
//         <Sphere args={[0.32, 32, 32]} position={[0, neckLength + 0.1, 0]}>
//           <meshStandardMaterial color={color} roughness={0.2} />
//         </Sphere>
//         {/* Eyes */}
//         <Sphere args={[0.08, 16, 16]} position={[-0.13, neckLength + 0.2, 0.33]}>
//           <meshStandardMaterial color="white" />
//         </Sphere>
//         <Sphere args={[0.08, 16, 16]} position={[0.13, neckLength + 0.2, 0.33]}>
//           <meshStandardMaterial color="white" />
//         </Sphere>
//         <Sphere args={[0.05, 16, 16]} position={[-0.13, neckLength + 0.2, 0.39]}>
//           <meshStandardMaterial color="black" />
//         </Sphere>
//         <Sphere args={[0.05, 16, 16]} position={[0.13, neckLength + 0.2, 0.39]}>
//           <meshStandardMaterial color="black" />
//         </Sphere>
//       </group>
//     );
//   };
  
//   // Render Advanced Character - Connected Limbs
//   const renderAdvancedCharacter = () => {
//     const shoulderY = TORSO_QUARTER_FROM_TOP;
//     const hipY = TORSO_BOTTOM_ATTACH;
    
//     // Left Upper Arm
//     const leftShoulderX = -0.48;
//     const leftUpperArmStartY = shoulderY;
    
//     // Right Upper Arm
//     const rightShoulderX = 0.48;
//     const rightUpperArmStartY = shoulderY;
    
//     // Left Leg
//     const leftHipX = -0.38;
//     const leftUpperLegStartY = hipY;
    
//     // Right Leg
//     const rightHipX = 0.38;
//     const rightUpperLegStartY = hipY;
    
//     return (
//       <>
//         {/* LEFT UPPER ARM */}
//         <group 
//           ref={el => { 
//             if (el) {
//               bonesRef.current.leftUpperArm = el;
//               upperArmRefs.current.left = el;
//             }
//           }} 
//           position={[leftShoulderX, leftUpperArmStartY, 0]}
//         >
//           <Cylinder args={[ARM_RADIUS, ARM_RADIUS, UPPER_ARM_LENGTH, 8]} position={[0, -UPPER_ARM_LENGTH / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//           <Sphere args={[ARM_RADIUS + 0.02, 8, 8]} position={[0, -UPPER_ARM_LENGTH, 0]}>
//             <meshStandardMaterial color={color} roughness={0.3} />
//           </Sphere>
//         </group>
        
//         {/* LEFT LOWER ARM - Connected to elbow */}
//         <group 
//           ref={el => { if (el) bonesRef.current.leftLowerArm = el; }} 
//           position={[leftShoulderX, leftUpperArmStartY - UPPER_ARM_LENGTH, 0]}
//         >
//           <Cylinder args={[ARM_RADIUS - 0.01, ARM_RADIUS - 0.01, LOWER_ARM_LENGTH, 8]} position={[0, -LOWER_ARM_LENGTH / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//           <Sphere args={[ARM_RADIUS, 8, 8]} position={[0, -LOWER_ARM_LENGTH, 0]}>
//             <meshStandardMaterial color={color} roughness={0.3} />
//           </Sphere>
//         </group>
        
//         {/* RIGHT UPPER ARM */}
//         <group 
//           ref={el => { 
//             if (el) {
//               bonesRef.current.rightUpperArm = el;
//               upperArmRefs.current.right = el;
//             }
//           }} 
//           position={[rightShoulderX, rightUpperArmStartY, 0]}
//         >
//           <Cylinder args={[ARM_RADIUS, ARM_RADIUS, UPPER_ARM_LENGTH, 8]} position={[0, -UPPER_ARM_LENGTH / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//           <Sphere args={[ARM_RADIUS + 0.02, 8, 8]} position={[0, -UPPER_ARM_LENGTH, 0]}>
//             <meshStandardMaterial color={color} roughness={0.3} />
//           </Sphere>
//         </group>
        
//         {/* RIGHT LOWER ARM - Connected to elbow */}
//         <group 
//           ref={el => { if (el) bonesRef.current.rightLowerArm = el; }} 
//           position={[rightShoulderX, rightUpperArmStartY - UPPER_ARM_LENGTH, 0]}
//         >
//           <Cylinder args={[ARM_RADIUS - 0.01, ARM_RADIUS - 0.01, LOWER_ARM_LENGTH, 8]} position={[0, -LOWER_ARM_LENGTH / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//           <Sphere args={[ARM_RADIUS, 8, 8]} position={[0, -LOWER_ARM_LENGTH, 0]}>
//             <meshStandardMaterial color={color} roughness={0.3} />
//           </Sphere>
//         </group>
        
//         {/* LEFT UPPER LEG */}
//         <group 
//           ref={el => { 
//             if (el) {
//               bonesRef.current.leftUpperLeg = el;
//               upperLegRefs.current.left = el;
//             }
//           }} 
//           position={[leftHipX, leftUpperLegStartY, 0]}
//         >
//           <Cylinder args={[LEG_RADIUS, LEG_RADIUS, UPPER_LEG_LENGTH, 8]} position={[0, -UPPER_LEG_LENGTH / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//           <Sphere args={[LEG_RADIUS + 0.02, 8, 8]} position={[0, -UPPER_LEG_LENGTH, 0]}>
//             <meshStandardMaterial color={color} roughness={0.3} />
//           </Sphere>
//         </group>
        
//         {/* LEFT LOWER LEG - Connected to knee */}
//         <group 
//           ref={el => { if (el) bonesRef.current.leftLowerLeg = el; }} 
//           position={[leftHipX, leftUpperLegStartY - UPPER_LEG_LENGTH, 0]}
//         >
//           <Cylinder args={[LEG_RADIUS - 0.01, LEG_RADIUS - 0.01, LOWER_LEG_LENGTH, 8]} position={[0, -LOWER_LEG_LENGTH / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//         </group>
        
//         {/* LEFT FOOT - Connected to ankle */}
//         <group 
//           ref={el => { if (el) bonesRef.current.leftFoot = el; }} 
//           position={[leftHipX, leftUpperLegStartY - UPPER_LEG_LENGTH - LOWER_LEG_LENGTH, 0]}
//         >
//           <Cylinder args={[0.05, 0.05, FOOT_LENGTH, 6]} position={[0, -FOOT_LENGTH / 2, 0]} rotation={[0, 0, 0.2]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//         </group>
        
//         {/* RIGHT UPPER LEG */}
//         <group 
//           ref={el => { 
//             if (el) {
//               bonesRef.current.rightUpperLeg = el;
//               upperLegRefs.current.right = el;
//             }
//           }} 
//           position={[rightHipX, rightUpperLegStartY, 0]}
//         >
//           <Cylinder args={[LEG_RADIUS, LEG_RADIUS, UPPER_LEG_LENGTH, 8]} position={[0, -UPPER_LEG_LENGTH / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//           <Sphere args={[LEG_RADIUS + 0.02, 8, 8]} position={[0, -UPPER_LEG_LENGTH, 0]}>
//             <meshStandardMaterial color={color} roughness={0.3} />
//           </Sphere>
//         </group>
        
//         {/* RIGHT LOWER LEG - Connected to knee */}
//         <group 
//           ref={el => { if (el) bonesRef.current.rightLowerLeg = el; }} 
//           position={[rightHipX, rightUpperLegStartY - UPPER_LEG_LENGTH, 0]}
//         >
//           <Cylinder args={[LEG_RADIUS - 0.01, LEG_RADIUS - 0.01, LOWER_LEG_LENGTH, 8]} position={[0, -LOWER_LEG_LENGTH / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//         </group>
        
//         {/* RIGHT FOOT - Connected to ankle */}
//         <group 
//           ref={el => { if (el) bonesRef.current.rightFoot = el; }} 
//           position={[rightHipX, rightUpperLegStartY - UPPER_LEG_LENGTH - LOWER_LEG_LENGTH, 0]}
//         >
//           <Cylinder args={[0.05, 0.05, FOOT_LENGTH, 6]} position={[0, -FOOT_LENGTH / 2, 0]} rotation={[0, 0, -0.2]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//         </group>
//       </>
//     );
//   };
  
//   // Render Classic Character (simplified, no connected joints needed)
//   const renderClassicCharacter = () => {
//     const shoulderY = TORSO_QUARTER_FROM_TOP;
//     const hipY = TORSO_BOTTOM_ATTACH;
//     const armLength = 0.7;
//     const legLength = 0.85;
//     const armRadius = 0.07;
//     const legRadius = 0.08;
    
//     return (
//       <>
//         {/* Left Arm */}
//         <group ref={el => { if (el) bonesRef.current.leftArm = el; }} position={[-0.48, shoulderY, 0]}>
//           <Cylinder args={[armRadius, armRadius, armLength, 8]} position={[0, -armLength / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//           <Sphere args={[armRadius + 0.02, 8, 8]} position={[0, -armLength, 0]}>
//             <meshStandardMaterial color={color} roughness={0.3} />
//           </Sphere>
//         </group>
        
//         {/* Right Arm */}
//         <group ref={el => { if (el) bonesRef.current.rightArm = el; }} position={[0.48, shoulderY, 0]}>
//           <Cylinder args={[armRadius, armRadius, armLength, 8]} position={[0, -armLength / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//           <Sphere args={[armRadius + 0.02, 8, 8]} position={[0, -armLength, 0]}>
//             <meshStandardMaterial color={color} roughness={0.3} />
//           </Sphere>
//         </group>
        
//         {/* Left Leg */}
//         <group ref={el => { if (el) bonesRef.current.leftLeg = el; }} position={[-0.38, hipY, 0]}>
//           <Cylinder args={[legRadius, legRadius, legLength, 8]} position={[0, -legLength / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//         </group>
        
//         {/* Right Leg */}
//         <group ref={el => { if (el) bonesRef.current.rightLeg = el; }} position={[0.38, hipY, 0]}>
//           <Cylinder args={[legRadius, legRadius, legLength, 8]} position={[0, -legLength / 2, 0]}>
//             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
//           </Cylinder>
//         </group>
//       </>
//     );
//   };
  
//   return (
//     <group ref={groupRef} position={[0, 0, 0]}>
//       {renderTorso()}
//       {renderHead()}
//       {characterType === CHARACTER_TYPES.CLASSIC ? renderClassicCharacter() : renderAdvancedCharacter()}
//     </group>
//   );
// }






// // import React, { useRef, useEffect } from 'react';
// // import { useFrame } from '@react-three/fiber';
// // import { Sphere, Cylinder } from '@react-three/drei';
// // import * as THREE from 'three';
// // import { CHARACTER_TYPES, CHARACTER_DEFINITIONS } from '../constants/characterTypes';

// // export function StickFigure({ motion, isPlaying, blendFactor = 0, color = '#ffaa44', scale = 1, characterType = CHARACTER_TYPES.ADVANCED }) {
// //   const groupRef = useRef();
// //   const timeRef = useRef(0);
// //   const bonesRef = useRef({});
  
// //   // Torso dimensions - from bottom to top
// //   const TORSO_HEIGHT = 1.0;
// //   const TORSO_BOTTOM_Y = 0.3;
// //   const TORSO_TOP_Y = TORSO_BOTTOM_Y + TORSO_HEIGHT; // 1.3
  
// //   // Attachment points from TOP of torso:
// //   // 1st quarter from top = 25% down from top = 0.75 from top
// //   const TORSO_QUARTER_FROM_TOP = TORSO_TOP_Y - (TORSO_HEIGHT * 0.25); // 1.3 - 0.25 = 1.05
// //   // Bottom for legs
// //   const TORSO_BOTTOM_ATTACH = TORSO_BOTTOM_Y; // 0.3
  
// //   const sampleKeyframes = (keyframes, time, duration, loop) => {
// //     if (!keyframes || keyframes.length === 0) return 0;
// //     if (keyframes.length === 1) return keyframes[0][1];
    
// //     let animTime = time;
// //     if (loop && duration > 0) {
// //       animTime = time % duration;
// //     } else if (animTime > duration) {
// //       animTime = duration;
// //     }
    
// //     let prevFrame = keyframes[0];
// //     let nextFrame = keyframes[keyframes.length - 1];
    
// //     for (let i = 0; i < keyframes.length - 1; i++) {
// //       if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// //         prevFrame = keyframes[i];
// //         nextFrame = keyframes[i + 1];
// //         break;
// //       }
// //     }
    
// //     if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
// //     const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// //     return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// //   };
  
// //   const evaluateAnimation = (boneName, time, motionData) => {
// //     if (!motionData || !motionData.bones) {
// //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// //     }
    
// //     let boneData = motionData.bones[boneName];
    
// //     // Compatibility mapping
// //     if (!boneData && characterType === CHARACTER_TYPES.CLASSIC) {
// //       if (boneName === 'leftUpperArm') boneData = motionData.bones['leftArm'];
// //       if (boneName === 'rightUpperArm') boneData = motionData.bones['rightArm'];
// //       if (boneName === 'leftUpperLeg') boneData = motionData.bones['leftLeg'];
// //       if (boneName === 'rightUpperLeg') boneData = motionData.bones['rightLeg'];
// //     } else if (!boneData && characterType === CHARACTER_TYPES.ADVANCED) {
// //       if (boneName === 'leftArm') boneData = motionData.bones['leftUpperArm'];
// //       if (boneName === 'rightArm') boneData = motionData.bones['rightUpperArm'];
// //       if (boneName === 'leftLeg') boneData = motionData.bones['leftUpperLeg'];
// //       if (boneName === 'rightLeg') boneData = motionData.bones['rightUpperLeg'];
// //     }
    
// //     if (!boneData) {
// //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// //     }
    
// //     const duration = motionData.duration || 2.0;
// //     const loop = motionData.loop !== false;
    
// //     return {
// //       rotation: {
// //         x: sampleKeyframes(boneData.rotation_x, time, duration, loop),
// //         y: sampleKeyframes(boneData.rotation_y, time, duration, loop),
// //         z: sampleKeyframes(boneData.rotation_z, time, duration, loop)
// //       },
// //       position: {
// //         x: sampleKeyframes(boneData.position_x, time, duration, loop),
// //         y: sampleKeyframes(boneData.position_y, time, duration, loop),
// //         z: sampleKeyframes(boneData.position_z, time, duration, loop)
// //       }
// //     };
// //   };
  
// //   const getAnimationData = (motionProp) => {
// //     if (!motionProp) return null;
// //     if (motionProp.bones) return motionProp;
// //     if (motionProp.animation_data && motionProp.animation_data.bones) return motionProp.animation_data;
// //     return null;
// //   };
  
// //   useFrame((state, delta) => {
// //     if (!groupRef.current) return;
    
// //     if (isPlaying) {
// //       timeRef.current += delta;
// //     }
    
// //     const animData = getAnimationData(motion);
// //     if (!animData) return;
    
// //     const currentTimeValue = timeRef.current;
    
// //     Object.keys(bonesRef.current).forEach(boneName => {
// //       const boneObj = bonesRef.current[boneName];
// //       if (!boneObj) return;
      
// //       const evalData = evaluateAnimation(boneName, currentTimeValue, animData);
      
// //       boneObj.rotation.x = evalData.rotation.x || 0;
// //       boneObj.rotation.y = evalData.rotation.y || 0;
// //       boneObj.rotation.z = evalData.rotation.z || 0;
// //     });
// //   });
  
// //   useEffect(() => {
// //     timeRef.current = 0;
// //   }, [motion, characterType]);
  
// //   useEffect(() => {
// //     if (groupRef.current) {
// //       groupRef.current.scale.set(scale, scale, scale);
// //     }
// //   }, [scale]);
  
// //   // Render Torso
// //   const renderTorso = () => {
// //     return (
// //       <group ref={el => { if (el) bonesRef.current.torso = el; }} position={[0, TORSO_BOTTOM_Y, 0]}>
// //         <Cylinder args={[0.13, 0.11, TORSO_HEIGHT, 8]} position={[0, TORSO_HEIGHT / 2, 0]}>
// //           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// //         </Cylinder>
        
// //         {/* Debug markers for attachment points */}
// //         <Sphere args={[0.05, 8, 8]} position={[0, TORSO_HEIGHT, 0]} color="red" /> {/* Top */}
// //         <Sphere args={[0.05, 8, 8]} position={[0, TORSO_HEIGHT * 0.75, 0]} color="yellow" /> {/* 1st quarter */}
// //         <Sphere args={[0.05, 8, 8]} position={[0, 0, 0]} color="green" /> {/* Bottom */}
// //       </group>
// //     );
// //   };
  
// //   // Render Head (attached at very top of torso)
// //   const renderHead = () => {
// //     const neckLength = 0.12;
// //     const headTopY = TORSO_TOP_Y;
    
// //     return (
// //       <group ref={el => { if (el) bonesRef.current.head = el; }} position={[0, headTopY, 0]}>
// //         {/* Neck */}
// //         <Cylinder args={[0.07, 0.07, neckLength, 6]} position={[0, neckLength / 2, 0]}>
// //           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// //         </Cylinder>
// //         {/* Head */}
// //         <Sphere args={[0.32, 32, 32]} position={[0, neckLength + 0.1, 0]}>
// //           <meshStandardMaterial color={color} roughness={0.2} />
// //         </Sphere>
// //         {/* Eyes */}
// //         <Sphere args={[0.08, 16, 16]} position={[-0.13, neckLength + 0.2, 0.33]}>
// //           <meshStandardMaterial color="white" />
// //         </Sphere>
// //         <Sphere args={[0.08, 16, 16]} position={[0.13, neckLength + 0.2, 0.33]}>
// //           <meshStandardMaterial color="white" />
// //         </Sphere>
// //         <Sphere args={[0.05, 16, 16]} position={[-0.13, neckLength + 0.2, 0.39]}>
// //           <meshStandardMaterial color="black" />
// //         </Sphere>
// //         <Sphere args={[0.05, 16, 16]} position={[0.13, neckLength + 0.2, 0.39]}>
// //           <meshStandardMaterial color="black" />
// //         </Sphere>
// //       </group>
// //     );
// //   };
  
// //   // Render Classic Character
// //   const renderClassicCharacter = () => {
// //     // Arms at 1st quarter from TOP (near shoulders)
// //     const shoulderY = TORSO_QUARTER_FROM_TOP;
// //     // Legs at BOTTOM of torso
// //     const hipY = TORSO_BOTTOM_ATTACH;
    
// //     const armLength = 0.7;
// //     const legLength = 0.85;
// //     const armRadius = 0.07;
// //     const legRadius = 0.08;
    
// //     return (
// //       <>
// //         {/* Left Arm - attached at 1st quarter from top */}
// //         <group ref={el => { if (el) bonesRef.current.leftArm = el; }} position={[-0.48, shoulderY, 0]} rotation={[0, 0, 0.3]}>
// //           <Cylinder args={[armRadius, armRadius, armLength, 8]} position={[0, -armLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //           <Sphere args={[armRadius + 0.02, 8, 8]} position={[0, -armLength, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.3} />
// //           </Sphere>
// //         </group>
        
// //         {/* Right Arm - attached at 1st quarter from top */}
// //         <group ref={el => { if (el) bonesRef.current.rightArm = el; }} position={[0.48, shoulderY, 0]} rotation={[0, 0, -0.3]}>
// //           <Cylinder args={[armRadius, armRadius, armLength, 8]} position={[0, -armLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //           <Sphere args={[armRadius + 0.02, 8, 8]} position={[0, -armLength, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.3} />
// //           </Sphere>
// //         </group>
        
// //         {/* Left Leg - attached at bottom */}
// //         <group ref={el => { if (el) bonesRef.current.leftLeg = el; }} position={[-0.38, hipY, 0]} rotation={[0, 0, 0.1]}>
// //           <Cylinder args={[legRadius, legRadius, legLength, 8]} position={[0, -legLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //         </group>
        
// //         {/* Right Leg - attached at bottom */}
// //         <group ref={el => { if (el) bonesRef.current.rightLeg = el; }} position={[0.38, hipY, 0]} rotation={[0, 0, -0.1]}>
// //           <Cylinder args={[legRadius, legRadius, legLength, 8]} position={[0, -legLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //         </group>
// //       </>
// //     );
// //   };
  
// //   // Render Advanced Character
// //   const renderAdvancedCharacter = () => {
// //     // Arms at 1st quarter from TOP
// //     const shoulderY = TORSO_QUARTER_FROM_TOP;
// //     // Legs at BOTTOM of torso
// //     const hipY = TORSO_BOTTOM_ATTACH;
    
// //     // Arm dimensions
// //     const upperArmLength = 0.4;
// //     const lowerArmLength = 0.38;
// //     const armRadius = 0.06;
    
// //     // Leg dimensions
// //     const upperLegLength = 0.42;
// //     const lowerLegLength = 0.4;
// //     const legRadius = 0.07;
// //     const footLength = 0.12;
    
// //     // Arm positions (attached at shoulderY)
// //     const leftShoulderX = -0.48;
// //     const leftElbowX = -0.58;
// //     const leftElbowY = shoulderY - upperArmLength;
// //     const leftWristY = leftElbowY - lowerArmLength;
    
// //     const rightShoulderX = 0.48;
// //     const rightElbowX = 0.58;
// //     const rightElbowY = shoulderY - upperArmLength;
// //     const rightWristY = rightElbowY - lowerArmLength;
    
// //     // Leg positions (attached at hipY)
// //     const leftHipX = -0.38;
// //     const leftKneeX = -0.43;
// //     const leftKneeY = hipY - upperLegLength;
// //     const leftAnkleY = leftKneeY - lowerLegLength;
    
// //     const rightHipX = 0.38;
// //     const rightKneeX = 0.43;
// //     const rightKneeY = hipY - upperLegLength;
// //     const rightAnkleY = rightKneeY - lowerLegLength;
    
// //     return (
// //       <>
// //         {/* LEFT ARM - Upper (attached at shoulderY) */}
// //         <group ref={el => { if (el) bonesRef.current.leftUpperArm = el; }} position={[leftShoulderX, shoulderY, 0]}>
// //           <Cylinder args={[armRadius, armRadius, upperArmLength, 8]} position={[0, -upperArmLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //           <Sphere args={[armRadius + 0.02, 8, 8]} position={[0, -upperArmLength, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.3} />
// //           </Sphere>
// //         </group>
        
// //         {/* LEFT ARM - Lower */}
// //         <group ref={el => { if (el) bonesRef.current.leftLowerArm = el; }} position={[leftElbowX, leftElbowY, 0]}>
// //           <Cylinder args={[armRadius - 0.01, armRadius - 0.01, lowerArmLength, 8]} position={[0, -lowerArmLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //           <Sphere args={[armRadius, 8, 8]} position={[0, -lowerArmLength, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.3} />
// //           </Sphere>
// //         </group>
        
// //         {/* RIGHT ARM - Upper (attached at shoulderY) */}
// //         <group ref={el => { if (el) bonesRef.current.rightUpperArm = el; }} position={[rightShoulderX, shoulderY, 0]}>
// //           <Cylinder args={[armRadius, armRadius, upperArmLength, 8]} position={[0, -upperArmLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //           <Sphere args={[armRadius + 0.02, 8, 8]} position={[0, -upperArmLength, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.3} />
// //           </Sphere>
// //         </group>
        
// //         {/* RIGHT ARM - Lower */}
// //         <group ref={el => { if (el) bonesRef.current.rightLowerArm = el; }} position={[rightElbowX, rightElbowY, 0]}>
// //           <Cylinder args={[armRadius - 0.01, armRadius - 0.01, lowerArmLength, 8]} position={[0, -lowerArmLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //           <Sphere args={[armRadius, 8, 8]} position={[0, -lowerArmLength, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.3} />
// //           </Sphere>
// //         </group>
        
// //         {/* LEFT LEG - Upper (attached at hipY) */}
// //         <group ref={el => { if (el) bonesRef.current.leftUpperLeg = el; }} position={[leftHipX, hipY, 0]}>
// //           <Cylinder args={[legRadius, legRadius, upperLegLength, 8]} position={[0, -upperLegLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //           <Sphere args={[legRadius + 0.02, 8, 8]} position={[0, -upperLegLength, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.3} />
// //           </Sphere>
// //         </group>
        
// //         {/* LEFT LEG - Lower */}
// //         <group ref={el => { if (el) bonesRef.current.leftLowerLeg = el; }} position={[leftKneeX, leftKneeY, 0]}>
// //           <Cylinder args={[legRadius - 0.01, legRadius - 0.01, lowerLegLength, 8]} position={[0, -lowerLegLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //         </group>
        
// //         {/* LEFT FOOT */}
// //         <group ref={el => { if (el) bonesRef.current.leftFoot = el; }} position={[leftKneeX, leftAnkleY, 0]}>
// //           <Cylinder args={[0.05, 0.05, footLength, 6]} position={[0, -footLength / 2, 0]} rotation={[0, 0, 0.2]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //         </group>
        
// //         {/* RIGHT LEG - Upper (attached at hipY) */}
// //         <group ref={el => { if (el) bonesRef.current.rightUpperLeg = el; }} position={[rightHipX, hipY, 0]}>
// //           <Cylinder args={[legRadius, legRadius, upperLegLength, 8]} position={[0, -upperLegLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //           <Sphere args={[legRadius + 0.02, 8, 8]} position={[0, -upperLegLength, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.3} />
// //           </Sphere>
// //         </group>
        
// //         {/* RIGHT LEG - Lower */}
// //         <group ref={el => { if (el) bonesRef.current.rightLowerLeg = el; }} position={[rightKneeX, rightKneeY, 0]}>
// //           <Cylinder args={[legRadius - 0.01, legRadius - 0.01, lowerLegLength, 8]} position={[0, -lowerLegLength / 2, 0]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //         </group>
        
// //         {/* RIGHT FOOT */}
// //         <group ref={el => { if (el) bonesRef.current.rightFoot = el; }} position={[rightKneeX, rightAnkleY, 0]}>
// //           <Cylinder args={[0.05, 0.05, footLength, 6]} position={[0, -footLength / 2, 0]} rotation={[0, 0, -0.2]}>
// //             <meshStandardMaterial color={color} roughness={0.4} metalness={0.1} />
// //           </Cylinder>
// //         </group>
// //       </>
// //     );
// //   };
  
// //   return (
// //     <group ref={groupRef} position={[0, 0, 0]}>
// //       {renderTorso()}
// //       {renderHead()}
// //       {characterType === CHARACTER_TYPES.CLASSIC ? renderClassicCharacter() : renderAdvancedCharacter()}
// //     </group>
// //   );
// // }



// // // import React, { useRef, useEffect } from 'react';
// // // import { useFrame } from '@react-three/fiber';
// // // import { Sphere, Cylinder } from '@react-three/drei';
// // // import * as THREE from 'three';
// // // import { CHARACTER_TYPES, CHARACTER_DEFINITIONS } from '../constants/characterTypes';

// // // export function StickFigure({ motion, isPlaying, blendFactor = 0, color = '#ffaa44', scale = 1, characterType = CHARACTER_TYPES.ADVANCED }) {
// // //   const groupRef = useRef();
// // //   const timeRef = useRef(0);
// // //   const bonesRef = useRef({});
  
// // //   const boneDefinitions = CHARACTER_DEFINITIONS[characterType].bones;
  
// // //   // Helper to get bone visual length
// // //   const getBoneLength = (boneName) => {
// // //     const lengths = {
// // //       leftUpperArm: 0.6, rightUpperArm: 0.6,
// // //       leftLowerArm: 0.5, rightLowerArm: 0.5,
// // //       leftUpperLeg: 0.5, rightUpperLeg: 0.5,
// // //       leftLowerLeg: 0.45, rightLowerLeg: 0.45,
// // //       leftFoot: 0.15, rightFoot: 0.15,
// // //       torso: 1.0, head: 0.4,
// // //       leftArm: 0.8, rightArm: 0.8,
// // //       leftLeg: 0.9, rightLeg: 0.9
// // //     };
// // //     return lengths[boneName] || 0.4;
// // //   };
  
// // //   // Get bone direction vector (from parent to child)
// // //   const getBoneDirection = (boneName) => {
// // //     const def = boneDefinitions[boneName];
// // //     if (!def || !def.parent) return [0, -getBoneLength(boneName), 0];
    
// // //     const parentDef = boneDefinitions[def.parent];
// // //     if (!parentDef) return [0, -getBoneLength(boneName), 0];
    
// // //     // Calculate direction from parent to child
// // //     const dx = def.position[0] - parentDef.position[0];
// // //     const dy = def.position[1] - parentDef.position[1];
// // //     const dz = def.position[2] - parentDef.position[2];
    
// // //     return [dx, dy, dz];
// // //   };
  
// // //   const sampleKeyframes = (keyframes, time, duration, loop) => {
// // //     if (!keyframes || keyframes.length === 0) return 0;
// // //     if (keyframes.length === 1) return keyframes[0][1];
    
// // //     let animTime = time;
// // //     if (loop && duration > 0) {
// // //       animTime = time % duration;
// // //     } else if (animTime > duration) {
// // //       animTime = duration;
// // //     }
    
// // //     let prevFrame = keyframes[0];
// // //     let nextFrame = keyframes[keyframes.length - 1];
    
// // //     for (let i = 0; i < keyframes.length - 1; i++) {
// // //       if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// // //         prevFrame = keyframes[i];
// // //         nextFrame = keyframes[i + 1];
// // //         break;
// // //       }
// // //     }
    
// // //     if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
// // //     const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// // //     return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// // //   };
  
// // //   const evaluateAnimation = (boneName, time, motionData) => {
// // //     if (!motionData || !motionData.bones) {
// // //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // //     }
    
// // //     let boneData = motionData.bones[boneName];
    
// // //     // Compatibility mapping for classic motions
// // //     if (!boneData && characterType === CHARACTER_TYPES.ADVANCED) {
// // //       if (boneName === 'leftUpperArm') boneData = motionData.bones['leftArm'];
// // //       if (boneName === 'rightUpperArm') boneData = motionData.bones['rightArm'];
// // //       if (boneName === 'leftUpperLeg') boneData = motionData.bones['leftLeg'];
// // //       if (boneName === 'rightUpperLeg') boneData = motionData.bones['rightLeg'];
// // //     }
    
// // //     if (!boneData) {
// // //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // //     }
    
// // //     const duration = motionData.duration || 2.0;
// // //     const loop = motionData.loop !== false;
    
// // //     return {
// // //       rotation: {
// // //         x: sampleKeyframes(boneData.rotation_x, time, duration, loop),
// // //         y: sampleKeyframes(boneData.rotation_y, time, duration, loop),
// // //         z: sampleKeyframes(boneData.rotation_z, time, duration, loop)
// // //       },
// // //       position: {
// // //         x: sampleKeyframes(boneData.position_x, time, duration, loop),
// // //         y: sampleKeyframes(boneData.position_y, time, duration, loop),
// // //         z: sampleKeyframes(boneData.position_z, time, duration, loop)
// // //       }
// // //     };
// // //   };
  
// // //   const getAnimationData = (motionProp) => {
// // //     if (!motionProp) return null;
// // //     if (motionProp.bones) return motionProp;
// // //     if (motionProp.animation_data && motionProp.animation_data.bones) return motionProp.animation_data;
// // //     return null;
// // //   };
  
// // //   useFrame((state, delta) => {
// // //     if (!groupRef.current) return;
    
// // //     if (isPlaying) {
// // //       timeRef.current += delta;
// // //     }
    
// // //     const animData = getAnimationData(motion);
// // //     if (!animData) return;
    
// // //     const currentTimeValue = timeRef.current;
    
// // //     Object.keys(bonesRef.current).forEach(boneName => {
// // //       const boneObj = bonesRef.current[boneName];
// // //       if (!boneObj) return;
      
// // //       const evalData = evaluateAnimation(boneName, currentTimeValue, animData);
      
// // //       boneObj.rotation.x = evalData.rotation.x || 0;
// // //       boneObj.rotation.y = evalData.rotation.y || 0;
// // //       boneObj.rotation.z = evalData.rotation.z || 0;
// // //     });
// // //   });
  
// // //   useEffect(() => {
// // //     timeRef.current = 0;
// // //   }, [motion, characterType]);
  
// // //   useEffect(() => {
// // //     if (groupRef.current) {
// // //       groupRef.current.scale.set(scale, scale, scale);
// // //     }
// // //   }, [scale]);
  
// // //   // Render a connected bone (cylinder between two points)
// // //   const renderConnectedBone = (boneName) => {
// // //     const def = boneDefinitions[boneName];
// // //     if (!def || !def.parent) return null;
    
// // //     const parentDef = boneDefinitions[def.parent];
// // //     if (!parentDef) return null;
    
// // //     const start = new THREE.Vector3(parentDef.position[0], parentDef.position[1], parentDef.position[2]);
// // //     const end = new THREE.Vector3(def.position[0], def.position[1], def.position[2]);
// // //     const direction = new THREE.Vector3().subVectors(end, start);
// // //     const length = direction.length();
    
// // //     // Calculate midpoint for cylinder position
// // //     const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    
// // //     // Calculate rotation to align cylinder with direction
// // //     const quaternion = new THREE.Quaternion().setFromUnitVectors(
// // //       new THREE.Vector3(0, 1, 0),
// // //       direction.clone().normalize()
// // //     );
    
// // //     const boneColor = def.color || color;
// // //     const boneRadius = boneName.includes('Foot') ? 0.05 : (boneName.includes('Lower') ? 0.06 : 0.07);
    
// // //     return (
// // //       <group key={boneName} ref={el => { if (el) bonesRef.current[boneName] = el; }} position={center} rotation={quaternion}>
// // //         <Cylinder args={[boneRadius, boneRadius, length, 6]}>
// // //           <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} />
// // //         </Cylinder>
// // //         {/* Joint sphere at the connection point */}
// // //         <Sphere args={[boneRadius + 0.02, 8, 8]} position={[0, -length/2, 0]}>
// // //           <meshStandardMaterial color={boneColor} roughness={0.3} metalness={0.1} />
// // //         </Sphere>
// // //       </group>
// // //     );
// // //   };
  
// // //   // Render torso as a central body
// // //   const renderTorso = () => {
// // //     return (
// // //       <group ref={el => { if (el) bonesRef.current.torso = el; }} position={[0, 0.6, 0]}>
// // //         <Cylinder args={[0.12, 0.1, 1.0, 8]}>
// // //           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // //         </Cylinder>
// // //       </group>
// // //     );
// // //   };
  
// // //   // Render head connected to torso
// // //   const renderHead = () => {
// // //     const torsoPos = [0, 0.6, 0];
// // //     const headPos = [0, 1.1, 0];
// // //     const direction = new THREE.Vector3(headPos[0] - torsoPos[0], headPos[1] - torsoPos[1], headPos[2] - torsoPos[2]);
// // //     const length = direction.length();
// // //     const center = new THREE.Vector3(torsoPos[0], torsoPos[1], torsoPos[2]).add(direction.clone().multiplyScalar(0.5));
// // //     const quaternion = new THREE.Quaternion().setFromUnitVectors(
// // //       new THREE.Vector3(0, 1, 0),
// // //       direction.clone().normalize()
// // //     );
    
// // //     return (
// // //       <group key="head" ref={el => { if (el) bonesRef.current.head = el; }} position={center} rotation={quaternion}>
// // //         <Cylinder args={[0.1, 0.1, length, 6]}>
// // //           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // //         </Cylinder>
// // //         <Sphere args={[0.32, 32, 32]} position={[0, length/2 + 0.05, 0]}>
// // //           <meshStandardMaterial color={color} roughness={0.2} />
// // //         </Sphere>
// // //         {/* Eyes */}
// // //         <Sphere args={[0.07, 16, 16]} position={[-0.12, length/2 + 0.12, 0.32]}>
// // //           <meshStandardMaterial color="white" />
// // //         </Sphere>
// // //         <Sphere args={[0.07, 16, 16]} position={[0.12, length/2 + 0.12, 0.32]}>
// // //           <meshStandardMaterial color="white" />
// // //         </Sphere>
// // //         <Sphere args={[0.04, 16, 16]} position={[-0.12, length/2 + 0.12, 0.38]}>
// // //           <meshStandardMaterial color="black" />
// // //         </Sphere>
// // //         <Sphere args={[0.04, 16, 16]} position={[0.12, length/2 + 0.12, 0.38]}>
// // //           <meshStandardMaterial color="black" />
// // //         </Sphere>
// // //       </group>
// // //     );
// // //   };
  
// // //   return (
// // //     <group ref={groupRef} position={[0, 0, 0]}>
// // //       {/* Torso - central body */}
// // //       {renderTorso()}
      
// // //       {/* Head - connected to torso */}
// // //       {renderHead()}
      
// // //       {/* All connected bones */}
// // //       {Object.keys(boneDefinitions).map(boneName => {
// // //         if (boneName === 'torso' || boneName === 'head') return null;
// // //         const def = boneDefinitions[boneName];
// // //         if (def && def.parent) {
// // //           return renderConnectedBone(boneName);
// // //         }
// // //         return null;
// // //       })}
// // //     </group>
// // //   );
// // // }





// // // // import React, { useRef, useEffect } from 'react';
// // // // import { useFrame } from '@react-three/fiber';
// // // // import { Line, Sphere, Cylinder } from '@react-three/drei';
// // // // import * as THREE from 'three';
// // // // import { CHARACTER_TYPES, CHARACTER_DEFINITIONS } from '../constants/characterTypes';

// // // // export function StickFigure({ motion, isPlaying, blendFactor = 0, color = '#ffaa44', scale = 1, characterType = CHARACTER_TYPES.ADVANCED }) {
// // // //   const groupRef = useRef();
// // // //   const timeRef = useRef(0);
// // // //   const bonesRef = useRef({});
  
// // // //   const boneDefinitions = CHARACTER_DEFINITIONS[characterType].bones;
  
// // // //   // Helper to get bone visual length
// // // //   const getBoneLength = (boneName) => {
// // // //     const lengths = {
// // // //       leftUpperArm: 0.65, rightUpperArm: 0.65,
// // // //       leftLowerArm: 0.5, rightLowerArm: 0.5,
// // // //       leftUpperLeg: 0.45, rightUpperLeg: 0.45,
// // // //       leftLowerLeg: 0.35, rightLowerLeg: 0.35,
// // // //       leftFoot: 0.15, rightFoot: 0.15,
// // // //       torso: 1.2, head: 0.5,
// // // //       leftArm: 0.8, rightArm: 0.8,
// // // //       leftLeg: 0.9, rightLeg: 0.9
// // // //     };
// // // //     return lengths[boneName] || 0.4;
// // // //   };
  
// // // //   const isClassicBone = (boneName) => {
// // // //     return ['leftArm', 'rightArm', 'leftLeg', 'rightLeg'].includes(boneName);
// // // //   };
  
// // // //   const sampleKeyframes = (keyframes, time, duration, loop) => {
// // // //     if (!keyframes || keyframes.length === 0) return 0;
// // // //     if (keyframes.length === 1) return keyframes[0][1];
    
// // // //     let animTime = time;
// // // //     if (loop && duration > 0) {
// // // //       animTime = time % duration;
// // // //     } else if (animTime > duration) {
// // // //       animTime = duration;
// // // //     }
    
// // // //     let prevFrame = keyframes[0];
// // // //     let nextFrame = keyframes[keyframes.length - 1];
    
// // // //     for (let i = 0; i < keyframes.length - 1; i++) {
// // // //       if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// // // //         prevFrame = keyframes[i];
// // // //         nextFrame = keyframes[i + 1];
// // // //         break;
// // // //       }
// // // //     }
    
// // // //     if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
// // // //     const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// // // //     return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// // // //   };
  
// // // //   const evaluateAnimation1 = (boneName, time, motionData) => {
// // // //     if (!motionData || !motionData.bones) {
// // // //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // // //     }
    
// // // //     let boneData = motionData.bones[boneName];
    
// // // //     // Compatibility: Map classic bones to advanced if needed
// // // //     if (!boneData && characterType === CHARACTER_TYPES.ADVANCED) {
// // // //       if (boneName === 'leftUpperArm') boneData = motionData.bones['leftArm'];
// // // //       if (boneName === 'rightUpperArm') boneData = motionData.bones['rightArm'];
// // // //       if (boneName === 'leftUpperLeg') boneData = motionData.bones['leftLeg'];
// // // //       if (boneName === 'rightUpperLeg') boneData = motionData.bones['rightLeg'];
// // // //     }
    
// // // //     if (!boneData) {
// // // //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // // //     }
    
// // // //     const duration = motionData.duration || 2.0;
// // // //     const loop = motionData.loop !== false;
    
// // // //     const result = {
// // // //       rotation: {
// // // //         x: sampleKeyframes(boneData.rotation_x, time, duration, loop),
// // // //         y: sampleKeyframes(boneData.rotation_y, time, duration, loop),
// // // //         z: sampleKeyframes(boneData.rotation_z, time, duration, loop)
// // // //       },
// // // //       position: {
// // // //         x: sampleKeyframes(boneData.position_x, time, duration, loop),
// // // //         y: sampleKeyframes(boneData.position_y, time, duration, loop),
// // // //         z: sampleKeyframes(boneData.position_z, time, duration, loop)
// // // //       }
// // // //     };
    
// // // //     return result;
// // // //   };
  
// // // //   // Update the evaluateAnimation function to handle position animations properly
// // // // const evaluateAnimation = (boneName, time, motionData) => {
// // // //   if (!motionData || !motionData.bones) {
// // // //     return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // // //   }
  
// // // //   let boneData = motionData.bones[boneName];
  
// // // //   // Compatibility mapping
// // // //   if (!boneData && characterType === CHARACTER_TYPES.ADVANCED) {
// // // //     if (boneName === 'leftUpperArm') boneData = motionData.bones['leftArm'];
// // // //     if (boneName === 'rightUpperArm') boneData = motionData.bones['rightArm'];
// // // //     if (boneName === 'leftUpperLeg') boneData = motionData.bones['leftLeg'];
// // // //     if (boneName === 'rightUpperLeg') boneData = motionData.bones['rightLeg'];
// // // //     // For lower limbs, try to get from parent
// // // //     if (boneName === 'leftLowerArm' && !boneData) boneData = motionData.bones['leftArm'];
// // // //     if (boneName === 'rightLowerArm' && !boneData) boneData = motionData.bones['rightArm'];
// // // //     if (boneName === 'leftLowerLeg' && !boneData) boneData = motionData.bones['leftLeg'];
// // // //     if (boneName === 'rightLowerLeg' && !boneData) boneData = motionData.bones['rightLeg'];
// // // //   }
  
// // // //   if (!boneData) {
// // // //     return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // // //   }
  
// // // //   const duration = motionData.duration || 2.0;
// // // //   const loop = motionData.loop !== false;
  
// // // //   const result = {
// // // //     rotation: {
// // // //       x: sampleKeyframes(boneData.rotation_x, time, duration, loop),
// // // //       y: sampleKeyframes(boneData.rotation_y, time, duration, loop),
// // // //       z: sampleKeyframes(boneData.rotation_z, time, duration, loop)
// // // //     },
// // // //     position: {
// // // //       x: sampleKeyframes(boneData.position_x, time, duration, loop),
// // // //       y: sampleKeyframes(boneData.position_y, time, duration, loop),
// // // //       z: sampleKeyframes(boneData.position_z, time, duration, loop)
// // // //     }
// // // //   };
  
// // // //   // If position has meaningful values, apply them
// // // //   if (Math.abs(result.position.x) > 0.01 || 
// // // //       Math.abs(result.position.y) > 0.01 || 
// // // //       Math.abs(result.position.z) > 0.01) {
// // // //     // Position animation exists
// // // //   }
  
// // // //   return result;
// // // // };

// // // //   const getAnimationData = (motionProp) => {
// // // //     if (!motionProp) return null;
// // // //     if (motionProp.bones) return motionProp;
// // // //     if (motionProp.animation_data && motionProp.animation_data.bones) return motionProp.animation_data;
// // // //     return null;
// // // //   };
  
// // // //   // useFrame((state, delta) => {
// // // //   //   if (!groupRef.current) return;
    
// // // //   //   if (isPlaying) {
// // // //   //     timeRef.current += delta;
// // // //   //   }
    
// // // //   //   const animData = getAnimationData(motion);
// // // //   //   if (!animData) return;
    
// // // //   //   const currentTime = timeRef.current;
    
// // // //   //   Object.keys(bonesRef.current).forEach(boneName => {
// // // //   //     const boneObj = bonesRef.current[boneName];
// // // //   //     if (!boneObj) return;
      
// // // //   //     const evalData = evaluateAnimation(boneName, currentTime, animData);
      
// // // //   //     boneObj.rotation.x = evalData.rotation.x || 0;
// // // //   //     boneObj.rotation.y = evalData.rotation.y || 0;
// // // //   //     boneObj.rotation.z = evalData.rotation.z || 0;
// // // //   //   });
// // // //   // });

// // // // // Update the useFrame to apply position changes
// // // // useFrame((state, delta) => {
// // // //   if (!groupRef.current) return;
  
// // // //   if (isPlaying) {
// // // //     timeRef.current += delta;
// // // //   }
  
// // // //   const animData = getAnimationData(motion);
// // // //   if (!animData) return;
  
// // // //   const currentTimeValue = timeRef.current;
  
// // // //   Object.keys(bonesRef.current).forEach(boneName => {
// // // //     const boneObj = bonesRef.current[boneName];
// // // //     if (!boneObj) return;
    
// // // //     const evalData = evaluateAnimation(boneName, currentTimeValue, animData);
    
// // // //     // Apply rotations
// // // //     boneObj.rotation.x = evalData.rotation.x || 0;
// // // //     boneObj.rotation.y = evalData.rotation.y || 0;
// // // //     boneObj.rotation.z = evalData.rotation.z || 0;
    
// // // //     // Apply position changes (for root bone or if position animation exists)
// // // //     if (boneName === 'torso') {
// // // //       if (evalData.position.y !== undefined && evalData.position.y !== 0) {
// // // //         boneObj.position.y = 0.6 + evalData.position.y;
// // // //       }
// // // //       if (evalData.position.x !== undefined && evalData.position.x !== 0) {
// // // //         boneObj.position.x = evalData.position.x;
// // // //       }
// // // //       if (evalData.position.z !== undefined && evalData.position.z !== 0) {
// // // //         boneObj.position.z = evalData.position.z;
// // // //       }
// // // //     }
    
// // // //     // For other bones, apply relative position changes
// // // //     if (boneName !== 'torso' && boneName !== 'head') {
// // // //       const def = boneDefinitions[boneName];
// // // //       if (def) {
// // // //         if (evalData.position.x !== undefined && evalData.position.x !== 0) {
// // // //           boneObj.position.x = def.position[0] + evalData.position.x;
// // // //         }
// // // //         if (evalData.position.y !== undefined && evalData.position.y !== 0) {
// // // //           boneObj.position.y = def.position[1] + evalData.position.y;
// // // //         }
// // // //         if (evalData.position.z !== undefined && evalData.position.z !== 0) {
// // // //           boneObj.position.z = def.position[2] + evalData.position.z;
// // // //         }
// // // //       }
// // // //     }
// // // //   });
// // // // });
  
// // // //   useEffect(() => {
// // // //     timeRef.current = 0;
// // // //   }, [motion, characterType]);
  
// // // //   useEffect(() => {
// // // //     if (groupRef.current) {
// // // //       groupRef.current.scale.set(scale, scale, scale);
// // // //     }
// // // //   }, [scale]);
  
// // // //   const renderClassicBone = (boneName) => {
// // // //     const def = boneDefinitions[boneName];
// // // //     if (!def) return null;
    
// // // //     const length = getBoneLength(boneName);
    
// // // //     return (
// // // //       <group key={boneName} ref={el => { if (el) bonesRef.current[boneName] = el; }} position={def.position}>
// // // //         <Cylinder args={[0.08, 0.08, length, 6]} position={[0, -length/2, 0]}>
// // // //           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // // //         </Cylinder>
// // // //       </group>
// // // //     );
// // // //   };
  
// // // //   const renderAdvancedBone = (boneName) => {
// // // //     const def = boneDefinitions[boneName];
// // // //     if (!def) return null;
    
// // // //     const length = getBoneLength(boneName);
    
// // // //     return (
// // // //       <group key={boneName} ref={el => { if (el) bonesRef.current[boneName] = el; }} position={def.position}>
// // // //         <Cylinder args={[0.06, 0.06, length, 6]} position={[0, -length/2, 0]}>
// // // //           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // // //         </Cylinder>
// // // //         <Sphere args={[0.08, 16, 16]} position={[0, -length, 0]}>
// // // //           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // // //         </Sphere>
// // // //       </group>
// // // //     );
// // // //   };
  
// // // //   const renderBone = (boneName) => {
// // // //     if (characterType === CHARACTER_TYPES.CLASSIC) {
// // // //       return renderClassicBone(boneName);
// // // //     } else {
// // // //       return renderAdvancedBone(boneName);
// // // //     }
// // // //   };
  
// // // //   return (
// // // //     <group ref={groupRef} position={[0, 0, 0]}>
// // // //       {/* Torso */}
// // // //       <group ref={el => bonesRef.current.torso = el} position={[0, 0.6, 0]}>
// // // //         <Cylinder args={[0.12, 0.1, 1.2, 8]} position={[0, 0, 0]}>
// // // //           <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // // //         </Cylinder>
// // // //       </group>
      
// // // //       {/* Head */}
// // // //       <group ref={el => bonesRef.current.head = el} position={[0, 1.2, 0]}>
// // // //         <Sphere args={[0.35, 32, 32]}>
// // // //           <meshStandardMaterial color={color} roughness={0.2} />
// // // //         </Sphere>
// // // //         <Sphere args={[0.08, 16, 16]} position={[-0.12, 0.15, 0.36]}>
// // // //           <meshStandardMaterial color="white" />
// // // //         </Sphere>
// // // //         <Sphere args={[0.08, 16, 16]} position={[0.12, 0.15, 0.36]}>
// // // //           <meshStandardMaterial color="white" />
// // // //         </Sphere>
// // // //         <Sphere args={[0.05, 16, 16]} position={[-0.12, 0.15, 0.42]}>
// // // //           <meshStandardMaterial color="black" />
// // // //         </Sphere>
// // // //         <Sphere args={[0.05, 16, 16]} position={[0.12, 0.15, 0.42]}>
// // // //           <meshStandardMaterial color="black" />
// // // //         </Sphere>
// // // //       </group>
      
// // // //       {/* Render all bones based on character type */}
// // // //       {Object.keys(boneDefinitions).map(boneName => {
// // // //         if (boneName === 'torso' || boneName === 'head') return null;
// // // //         return renderBone(boneName);
// // // //       })}
// // // //     </group>
// // // //   );
// // // // }



// // // // // import React, { useRef, useEffect } from 'react';
// // // // // import { useFrame } from '@react-three/fiber';
// // // // // import { Line, Sphere, Cylinder } from '@react-three/drei';
// // // // // import * as THREE from 'three';

// // // // // export function StickFigure({ motion, isPlaying, blendFactor = 0, color = '#ffaa44', scale = 1 }) {
// // // // //   const groupRef = useRef();
// // // // //   const timeRef = useRef(0);
// // // // //   const bonesRef = useRef({});
  
// // // // //   // Helper to get animation data from different possible formats
// // // // //   const getAnimationData = (motionProp) => {
// // // // //     if (!motionProp) return null;
// // // // //     // Check if motion has bones directly or nested in animation_data
// // // // //     if (motionProp.bones) {
// // // // //       return motionProp;
// // // // //     }
// // // // //     if (motionProp.animation_data && motionProp.animation_data.bones) {
// // // // //       return motionProp.animation_data;
// // // // //     }
// // // // //     return null;
// // // // //   };
  
// // // // //   // Sample keyframes helper
// // // // //   const sampleKeyframes = (keyframes, time, duration, loop) => {
// // // // //     if (!keyframes || keyframes.length === 0) return 0;
// // // // //     if (keyframes.length === 1) return keyframes[0][1];
    
// // // // //     let animTime = time;
// // // // //     if (loop && duration > 0) {
// // // // //       animTime = time % duration;
// // // // //     } else if (animTime > duration) {
// // // // //       animTime = duration;
// // // // //     }
    
// // // // //     // Find surrounding keyframes
// // // // //     let prevFrame = keyframes[0];
// // // // //     let nextFrame = keyframes[keyframes.length - 1];
    
// // // // //     for (let i = 0; i < keyframes.length - 1; i++) {
// // // // //       if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// // // // //         prevFrame = keyframes[i];
// // // // //         nextFrame = keyframes[i + 1];
// // // // //         break;
// // // // //       }
// // // // //     }
    
// // // // //     if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
// // // // //     const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// // // // //     return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// // // // //   };
  
// // // // //   // Evaluate animation at specific time
// // // // //   const evaluateAnimation = (boneName, time, motionData) => {
// // // // //     if (!motionData || !motionData.bones) {
// // // // //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // // // //     }
    
// // // // //     const boneData = motionData.bones[boneName];
// // // // //     if (!boneData) {
// // // // //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // // // //     }
    
// // // // //     const duration = motionData.duration || 2.0;
// // // // //     const loop = motionData.loop !== false;
    
// // // // //     const result = {
// // // // //       rotation: {
// // // // //         x: sampleKeyframes(boneData.rotation_x, time, duration, loop),
// // // // //         y: sampleKeyframes(boneData.rotation_y, time, duration, loop),
// // // // //         z: sampleKeyframes(boneData.rotation_z, time, duration, loop)
// // // // //       },
// // // // //       position: {
// // // // //         x: sampleKeyframes(boneData.position_x, time, duration, loop),
// // // // //         y: sampleKeyframes(boneData.position_y, time, duration, loop),
// // // // //         z: sampleKeyframes(boneData.position_z, time, duration, loop)
// // // // //       }
// // // // //     };
    
// // // // //     return result;
// // // // //   };
  
// // // // //   useFrame((state, delta) => {
// // // // //     if (!groupRef.current) return;
    
// // // // //     if (isPlaying) {
// // // // //       timeRef.current += delta;
// // // // //     }
    
// // // // //     // Get animation data in the correct format
// // // // //     const animData = getAnimationData(motion);
// // // // //     if (!animData) return;
    
// // // // //     const currentTime = timeRef.current;
    
// // // // //     // Apply animation to each bone
// // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // //       const boneObj = bonesRef.current[boneName];
// // // // //       if (!boneObj) return;
      
// // // // //       const evalData = evaluateAnimation(boneName, currentTime, animData);
      
// // // // //       // Apply rotations (blendFactor for future implementation)
// // // // //       boneObj.rotation.x = evalData.rotation.x || 0;
// // // // //       boneObj.rotation.y = evalData.rotation.y || 0;
// // // // //       boneObj.rotation.z = evalData.rotation.z || 0;
      
// // // // //       // Apply position offsets for torso
// // // // //       if (boneName === 'torso' && evalData.position.y !== undefined) {
// // // // //         boneObj.position.y = evalData.position.y;
// // // // //       }
// // // // //     });
// // // // //   });
  
// // // // //   // Reset time when motion changes
// // // // //   useEffect(() => {
// // // // //     timeRef.current = 0;
// // // // //   }, [motion]);
  
// // // // //   // Apply scale
// // // // //   useEffect(() => {
// // // // //     if (groupRef.current) {
// // // // //       groupRef.current.scale.set(scale, scale, scale);
// // // // //     }
// // // // //   }, [scale]);
  
// // // // //   return (
// // // // //     <group ref={groupRef} position={[0, 0, 0]}>
// // // // //       {/* Torso */}
// // // // //       <group ref={el => bonesRef.current.torso = el}>
// // // // //         <Line points={[[0, 1.2, 0], [0, 0, 0]]} color={color} lineWidth={3} />
        
// // // // //         {/* Head */}
// // // // //         <group ref={el => bonesRef.current.head = el} position={[0, 1.6, 0]}>
// // // // //           <Sphere args={[0.4, 32, 32]}>
// // // // //             <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // // // //           </Sphere>
// // // // //           {/* Eyes */}
// // // // //           <Sphere args={[0.08, 16, 16]} position={[-0.15, 0.15, 0.41]}>
// // // // //             <meshStandardMaterial color="white" />
// // // // //           </Sphere>
// // // // //           <Sphere args={[0.08, 16, 16]} position={[0.15, 0.15, 0.41]}>
// // // // //             <meshStandardMaterial color="white" />
// // // // //           </Sphere>
// // // // //           <Sphere args={[0.05, 16, 16]} position={[-0.15, 0.15, 0.45]}>
// // // // //             <meshStandardMaterial color="black" />
// // // // //           </Sphere>
// // // // //           <Sphere args={[0.05, 16, 16]} position={[0.15, 0.15, 0.45]}>
// // // // //             <meshStandardMaterial color="black" />
// // // // //           </Sphere>
// // // // //         </group>
        
// // // // //         {/* Left Arm */}
// // // // //         <group ref={el => bonesRef.current.leftArm = el} position={[-0.7, 1.1, 0]}>
// // // // //           <Cylinder args={[0.08, 0.08, 0.8, 6]} position={[0, -0.4, 0]}>
// // // // //             <meshStandardMaterial color={color} />
// // // // //           </Cylinder>
// // // // //         </group>
        
// // // // //         {/* Right Arm */}
// // // // //         <group ref={el => bonesRef.current.rightArm = el} position={[0.7, 1.1, 0]}>
// // // // //           <Cylinder args={[0.08, 0.08, 0.8, 6]} position={[0, -0.4, 0]}>
// // // // //             <meshStandardMaterial color={color} />
// // // // //           </Cylinder>
// // // // //         </group>
        
// // // // //         {/* Left Leg */}
// // // // //         <group ref={el => bonesRef.current.leftLeg = el} position={[-0.4, 0, 0]}>
// // // // //           <Cylinder args={[0.1, 0.08, 0.9, 6]} position={[0, -0.45, 0]}>
// // // // //             <meshStandardMaterial color={color} />
// // // // //           </Cylinder>
// // // // //         </group>
        
// // // // //         {/* Right Leg */}
// // // // //         <group ref={el => bonesRef.current.rightLeg = el} position={[0.4, 0, 0]}>
// // // // //           <Cylinder args={[0.1, 0.08, 0.9, 6]} position={[0, -0.45, 0]}>
// // // // //             <meshStandardMaterial color={color} />
// // // // //           </Cylinder>
// // // // //         </group>
// // // // //       </group>
// // // // //     </group>
// // // // //   );
// // // // // }



// // // // // // import React, { useRef, useEffect, useMemo } from 'react';
// // // // // // import { useFrame } from '@react-three/fiber';
// // // // // // import { Line, Sphere, Cylinder } from '@react-three/drei';
// // // // // // import * as THREE from 'three';

// // // // // // export function StickFigure({ motion, isPlaying, blendFactor = 0, color = '#ffaa44' }) {
// // // // // //   const groupRef = useRef();
// // // // // //   const timeRef = useRef(0);
// // // // // //   const bonesRef = useRef({});
  
// // // // // //   // Evaluate animation at specific time
// // // // // //   const evaluateAnimation = (boneName, time, motionData) => {
// // // // // //     if (!motionData || !motionData.bones) return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
    
// // // // // //     const boneData = motionData.bones[boneName];
// // // // // //     if (!boneData) return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
    
// // // // // //     const result = { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // // // // //     const duration = motionData.duration || 2.0;
    
// // // // // //     // Handle looping
// // // // // //     let animTime = time;
// // // // // //     if (motionData.loop) {
// // // // // //       animTime = time % duration;
// // // // // //     } else if (animTime > duration) {
// // // // // //       animTime = duration;
// // // // // //     }
    
// // // // // //     // Helper to sample keyframes
// // // // // //     const sampleKeyframes = (keyframes, time) => {
// // // // // //       if (!keyframes || keyframes.length === 0) return 0;
// // // // // //       if (keyframes.length === 1) return keyframes[0][1];
      
// // // // // //       // Find surrounding keyframes
// // // // // //       let prevFrame = keyframes[0];
// // // // // //       let nextFrame = keyframes[keyframes.length - 1];
      
// // // // // //       for (let i = 0; i < keyframes.length - 1; i++) {
// // // // // //         if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
// // // // // //           prevFrame = keyframes[i];
// // // // // //           nextFrame = keyframes[i + 1];
// // // // // //           break;
// // // // // //         }
// // // // // //       }
      
// // // // // //       // Linear interpolation
// // // // // //       if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
// // // // // //       const t = (time - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// // // // // //       return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// // // // // //     };
    
// // // // // //     // Sample each rotation channel
// // // // // //     if (boneData.rotation_z) {
// // // // // //       result.rotation.z = sampleKeyframes(boneData.rotation_z, animTime);
// // // // // //     }
// // // // // //     if (boneData.rotation_x) {
// // // // // //       result.rotation.x = sampleKeyframes(boneData.rotation_x, animTime);
// // // // // //     }
// // // // // //     if (boneData.rotation_y) {
// // // // // //       result.rotation.y = sampleKeyframes(boneData.rotation_y, animTime);
// // // // // //     }
    
// // // // // //     // Sample position
// // // // // //     if (boneData.position_y) {
// // // // // //       result.position.y = sampleKeyframes(boneData.position_y, animTime);
// // // // // //     }
// // // // // //     if (boneData.position_x) {
// // // // // //       result.position.x = sampleKeyframes(boneData.position_x, animTime);
// // // // // //     }
// // // // // //     if (boneData.position_z) {
// // // // // //       result.position.z = sampleKeyframes(boneData.position_z, animTime);
// // // // // //     }
    
// // // // // //     return result;
// // // // // //   };
  
// // // // // //   useFrame((state, delta) => {
// // // // // //     if (!groupRef.current) return;
    
// // // // // //     if (isPlaying) {
// // // // // //       timeRef.current += delta;
// // // // // //     }
    
// // // // // //     const currentTime = timeRef.current;
    
// // // // // //     // Apply animation to each bone
// // // // // //     Object.keys(bonesRef.current).forEach(boneName => {
// // // // // //       const boneObj = bonesRef.current[boneName];
// // // // // //       if (!boneObj) return;
      
// // // // // //       const animData = evaluateAnimation(boneName, currentTime, motion);
      
// // // // // //       // Apply rotations
// // // // // //       boneObj.rotation.x = animData.rotation.x || 0;
// // // // // //       boneObj.rotation.y = animData.rotation.y || 0;
// // // // // //       boneObj.rotation.z = animData.rotation.z || 0;
      
// // // // // //       // Apply position offsets for torso
// // // // // //       if (boneName === 'torso' && animData.position.y !== undefined) {
// // // // // //         boneObj.position.y = animData.position.y;
// // // // // //       }
// // // // // //     });
// // // // // //   });
  
// // // // // //   // Reset time when motion changes
// // // // // //   useEffect(() => {
// // // // // //     timeRef.current = 0;
// // // // // //   }, [motion]);
  
// // // // // //   return (
// // // // // //     <group ref={groupRef} position={[0, 0, 0]}>
// // // // // //       {/* Torso */}
// // // // // //       <group ref={el => bonesRef.current.torso = el}>
// // // // // //         <Line
// // // // // //           points={[[0, 1.2, 0], [0, 0, 0]]}
// // // // // //           color={color}
// // // // // //           lineWidth={3}
// // // // // //         />
        
// // // // // //         {/* Head */}
// // // // // //         <group ref={el => bonesRef.current.head = el} position={[0, 1.6, 0]}>
// // // // // //           <Sphere args={[0.4, 32, 32]}>
// // // // // //             <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // // // // //           </Sphere>
// // // // // //           {/* Eyes */}
// // // // // //           <Sphere args={[0.08, 16, 16]} position={[-0.15, 0.15, 0.41]}>
// // // // // //             <meshStandardMaterial color="white" />
// // // // // //           </Sphere>
// // // // // //           <Sphere args={[0.08, 16, 16]} position={[0.15, 0.15, 0.41]}>
// // // // // //             <meshStandardMaterial color="white" />
// // // // // //           </Sphere>
// // // // // //           <Sphere args={[0.05, 16, 16]} position={[-0.15, 0.15, 0.45]}>
// // // // // //             <meshStandardMaterial color="black" />
// // // // // //           </Sphere>
// // // // // //           <Sphere args={[0.05, 16, 16]} position={[0.15, 0.15, 0.45]}>
// // // // // //             <meshStandardMaterial color="black" />
// // // // // //           </Sphere>
// // // // // //         </group>
        
// // // // // //         {/* Left Arm */}
// // // // // //         <group ref={el => bonesRef.current.leftArm = el} position={[-0.7, 1.1, 0]}>
// // // // // //           <Cylinder args={[0.08, 0.08, 0.8, 6]} position={[0, -0.4, 0]}>
// // // // // //             <meshStandardMaterial color={color} />
// // // // // //           </Cylinder>
// // // // // //         </group>
        
// // // // // //         {/* Right Arm */}
// // // // // //         <group ref={el => bonesRef.current.rightArm = el} position={[0.7, 1.1, 0]}>
// // // // // //           <Cylinder args={[0.08, 0.08, 0.8, 6]} position={[0, -0.4, 0]}>
// // // // // //             <meshStandardMaterial color={color} />
// // // // // //           </Cylinder>
// // // // // //         </group>
        
// // // // // //         {/* Left Leg */}
// // // // // //         <group ref={el => bonesRef.current.leftLeg = el} position={[-0.4, 0, 0]}>
// // // // // //           <Cylinder args={[0.1, 0.08, 0.9, 6]} position={[0, -0.45, 0]}>
// // // // // //             <meshStandardMaterial color={color} />
// // // // // //           </Cylinder>
// // // // // //         </group>
        
// // // // // //         {/* Right Leg */}
// // // // // //         <group ref={el => bonesRef.current.rightLeg = el} position={[0.4, 0, 0]}>
// // // // // //           <Cylinder args={[0.1, 0.08, 0.9, 6]} position={[0, -0.45, 0]}>
// // // // // //             <meshStandardMaterial color={color} />
// // // // // //           </Cylinder>
// // // // // //         </group>
// // // // // //       </group>
// // // // // //     </group>
// // // // // //   );
// // // // // // }

// // // // // // // import React, { useRef, useEffect, useMemo } from 'react';
// // // // // // // import { useFrame } from '@react-three/fiber';
// // // // // // // import { Line, Sphere, Cylinder } from '@react-three/drei';
// // // // // // // import * as THREE from 'three';

// // // // // // // export function StickFigure({ motion, isPlaying, blendFactor, color = '#ffaa44' }) {
// // // // // // //   const groupRef = useRef();
// // // // // // //   const timeRef = useRef(0);
// // // // // // //   const startTimeRef = useRef(performance.now() / 1000);
  
// // // // // // //   // Bone references
// // // // // // //   const bones = useRef({
// // // // // // //     torso: null,
// // // // // // //     head: null,
// // // // // // //     leftArm: null,
// // // // // // //     rightArm: null,
// // // // // // //     leftLeg: null,
// // // // // // //     rightLeg: null
// // // // // // //   });
  
// // // // // // //   // Evaluate keyframe animation
// // // // // // //   const evaluateAnimation = (boneName, currentTime, motionData) => {
// // // // // // //     if (!motionData || !motionData.bones || !motionData.bones[boneName]) {
// // // // // // //       return { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
// // // // // // //     }
    
// // // // // // //     const boneData = motionData.bones[boneName];
// // // // // // //     const result = { rotation: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: 0 } };
    
// // // // // // //     // Handle looping
// // // // // // //     let animTime = currentTime;
// // // // // // //     if (motionData.loop) {
// // // // // // //       animTime = currentTime % motionData.duration;
// // // // // // //     } else if (animTime > motionData.duration) {
// // // // // // //       animTime = motionData.duration;
// // // // // // //     }
    
// // // // // // //     // Evaluate each rotation component
// // // // // // //     ['rotation_z', 'rotation_x', 'rotation_y'].forEach(rotAxis => {
// // // // // // //       if (boneData[rotAxis]) {
// // // // // // //         const keyframes = boneData[rotAxis];
// // // // // // //         // Find surrounding keyframes
// // // // // // //         let prevFrame = keyframes[0];
// // // // // // //         let nextFrame = keyframes[keyframes.length - 1];
        
// // // // // // //         for (let i = 0; i < keyframes.length - 1; i++) {
// // // // // // //           if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// // // // // // //             prevFrame = keyframes[i];
// // // // // // //             nextFrame = keyframes[i + 1];
// // // // // // //             break;
// // // // // // //           }
// // // // // // //         }
        
// // // // // // //         // Linear interpolation
// // // // // // //         const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// // // // // // //         const value = prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
        
// // // // // // //         const axis = rotAxis.replace('rotation_', '');
// // // // // // //         result.rotation[axis] = value;
// // // // // // //       }
// // // // // // //     });
    
// // // // // // //     // Evaluate position
// // // // // // //     if (boneData.position_y) {
// // // // // // //       const keyframes = boneData.position_y;
// // // // // // //       let prevFrame = keyframes[0];
// // // // // // //       let nextFrame = keyframes[keyframes.length - 1];
      
// // // // // // //       for (let i = 0; i < keyframes.length - 1; i++) {
// // // // // // //         if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// // // // // // //           prevFrame = keyframes[i];
// // // // // // //           nextFrame = keyframes[i + 1];
// // // // // // //           break;
// // // // // // //         }
// // // // // // //       }
      
// // // // // // //       const t = (animTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
// // // // // // //       result.position.y = prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
// // // // // // //     }
    
// // // // // // //     return result;
// // // // // // //   };
  
// // // // // // //   useFrame((state, delta) => {
// // // // // // //     if (!groupRef.current) return;
    
// // // // // // //     if (isPlaying) {
// // // // // // //       timeRef.current += delta;
// // // // // // //     }
    
// // // // // // //     // Apply animation to bones
// // // // // // //     const currentTime = timeRef.current;
    
// // // // // // //     Object.keys(bones.current).forEach(boneName => {
// // // // // // //       const boneObj = bones.current[boneName];
// // // // // // //       if (!boneObj) return;
      
// // // // // // //       const animData = evaluateAnimation(boneName, currentTime, motion);
      
// // // // // // //       // Apply rotations
// // // // // // //       boneObj.rotation.x = animData.rotation.x || 0;
// // // // // // //       boneObj.rotation.y = animData.rotation.y || 0;
// // // // // // //       boneObj.rotation.z = animData.rotation.z || 0;
      
// // // // // // //       // Apply position offsets
// // // // // // //       if (animData.position.y !== undefined && boneName === 'torso') {
// // // // // // //         boneObj.position.y = animData.position.y;
// // // // // // //       }
// // // // // // //     });
// // // // // // //   });
  
// // // // // // //   // Reset time when motion changes
// // // // // // //   useEffect(() => {
// // // // // // //     timeRef.current = 0;
// // // // // // //     startTimeRef.current = performance.now() / 1000;
// // // // // // //   }, [motion]);
  
// // // // // // //   return (
// // // // // // //     <group ref={groupRef} position={[0, 0, 0]}>
// // // // // // //       {/* Torso */}
// // // // // // //       <group ref={el => bones.current.torso = el}>
// // // // // // //         <Line
// // // // // // //           points={[[0, 1.2, 0], [0, 0, 0]]}
// // // // // // //           color={color}
// // // // // // //           lineWidth={4}
// // // // // // //         />
        
// // // // // // //         {/* Head */}
// // // // // // //         <group ref={el => bones.current.head = el} position={[0, 1.6, 0]}>
// // // // // // //           <Sphere args={[0.4, 32, 32]}>
// // // // // // //             <meshStandardMaterial color={color} roughness={0.3} metalness={0.1} />
// // // // // // //           </Sphere>
// // // // // // //           {/* Eyes */}
// // // // // // //           <Sphere args={[0.08, 16, 16]} position={[-0.15, 0.15, 0.41]}>
// // // // // // //             <meshStandardMaterial color="white" />
// // // // // // //           </Sphere>
// // // // // // //           <Sphere args={[0.08, 16, 16]} position={[0.15, 0.15, 0.41]}>
// // // // // // //             <meshStandardMaterial color="white" />
// // // // // // //           </Sphere>
// // // // // // //           <Sphere args={[0.05, 16, 16]} position={[-0.15, 0.15, 0.45]}>
// // // // // // //             <meshStandardMaterial color="black" />
// // // // // // //           </Sphere>
// // // // // // //           <Sphere args={[0.05, 16, 16]} position={[0.15, 0.15, 0.45]}>
// // // // // // //             <meshStandardMaterial color="black" />
// // // // // // //           </Sphere>
// // // // // // //         </group>
        
// // // // // // //         {/* Left Arm */}
// // // // // // //         <group ref={el => bones.current.leftArm = el} position={[-0.7, 1.1, 0]}>
// // // // // // //           <Cylinder args={[0.08, 0.08, 0.8, 6]} position={[0, -0.4, 0]}>
// // // // // // //             <meshStandardMaterial color={color} />
// // // // // // //           </Cylinder>
// // // // // // //         </group>
        
// // // // // // //         {/* Right Arm */}
// // // // // // //         <group ref={el => bones.current.rightArm = el} position={[0.7, 1.1, 0]}>
// // // // // // //           <Cylinder args={[0.08, 0.08, 0.8, 6]} position={[0, -0.4, 0]}>
// // // // // // //             <meshStandardMaterial color={color} />
// // // // // // //           </Cylinder>
// // // // // // //         </group>
        
// // // // // // //         {/* Left Leg */}
// // // // // // //         <group ref={el => bones.current.leftLeg = el} position={[-0.4, 0, 0]}>
// // // // // // //           <Cylinder args={[0.1, 0.08, 0.9, 6]} position={[0, -0.45, 0]}>
// // // // // // //             <meshStandardMaterial color={color} />
// // // // // // //           </Cylinder>
// // // // // // //         </group>
        
// // // // // // //         {/* Right Leg */}
// // // // // // //         <group ref={el => bones.current.rightLeg = el} position={[0.4, 0, 0]}>
// // // // // // //           <Cylinder args={[0.1, 0.08, 0.9, 6]} position={[0, -0.45, 0]}>
// // // // // // //             <meshStandardMaterial color={color} />
// // // // // // //           </Cylinder>
// // // // // // //         </group>
// // // // // // //       </group>
// // // // // // //     </group>
// // // // // // //   );
// // // // // // // }