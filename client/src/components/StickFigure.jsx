import React, { useRef, useEffect, useCallback, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sphere, Cylinder, Box } from '@react-three/drei';
import * as THREE from 'three';
import { 
  PROPORTIONS, 
  JOINTS, 
  BIND_POSE_ROOT_Y,
  computeHierarchicalPose,
  sampleKeyframes
} from '../utils/sharedSkeleton';

// ==================== Helper to render a cylinder between two points ====================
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

// ==================== StickFigure Component ====================
export function StickFigure({ motion, isPlaying, color = '#ffaa44', scale = 1, characterType = 'advanced', opacity = 1 }) {
  const groupRef = useRef();
  const timeRef = useRef(0);
  const [currentPose, setCurrentPose] = useState(null);
  const [currentRotations, setCurrentRotations] = useState({});
  const [currentRootPos, setCurrentRootPos] = useState({ x: 0, y: BIND_POSE_ROOT_Y, z: 0 });
  
  // Helper to get animation data
  const getAnimationData = useCallback((motionProp) => {
    if (!motionProp) return null;
    if (motionProp.animation_data) return motionProp.animation_data;
    if (motionProp.joints) return motionProp;
    return null;
  }, []);
  
  // Load animation at current time
  const updatePose = useCallback((animData, time) => {
    if (!animData) return;
    
    const data = getAnimationData(animData) || animData;
    if (!data.joints) return;
    
    const duration = data.duration || 2.0;
    const loop = data.loop !== false;
    
    // Build rotations object for ALL joints
    const newRotations = {};
    JOINTS.forEach(joint => {
      const jointData = data.joints[joint.name];
      if (jointData && jointData.x && jointData.x.length > 0) {
        newRotations[joint.name] = {
          x: sampleKeyframes(jointData.x, time, duration, loop),
          y: sampleKeyframes(jointData.y, time, duration, loop),
          z: sampleKeyframes(jointData.z, time, duration, loop),
        };
      } else {
        // Default to zero rotation if no keyframes
        newRotations[joint.name] = { x: 0, y: 0, z: 0 };
      }
    });
    
    setCurrentRotations(newRotations);
    
    // Load root position
    let rootX = 0, rootY = BIND_POSE_ROOT_Y, rootZ = 0;
    
    if (data.rootPosition) {
      if (data.rootPosition.x && Array.isArray(data.rootPosition.x) && data.rootPosition.x.length > 0) {
        rootX = sampleKeyframes(data.rootPosition.x, time, duration, loop);
        rootY = sampleKeyframes(data.rootPosition.y, time, duration, loop);
        rootZ = sampleKeyframes(data.rootPosition.z, time, duration, loop);
      } else {
        rootX = data.rootPosition.x || 0;
        rootY = data.rootPosition.y ?? BIND_POSE_ROOT_Y;
        rootZ = data.rootPosition.z || 0;
      }
    }
    
    setCurrentRootPos({ x: rootX, y: rootY, z: rootZ });
    
    // Compute and store pose for rendering
    const pose = computeHierarchicalPose(newRotations, { x: rootX, y: rootY, z: rootZ });
    setCurrentPose(pose);
  }, [getAnimationData]);
  
  // Animation loop
  useFrame((state, delta) => {
    if (!groupRef.current) return;
    
    let time = timeRef.current;
    if (isPlaying) {
      time += delta;
      timeRef.current = time;
    }
    
    const animData = motion;
    if (animData) {
      updatePose(animData, time);
    }
  });
  
  // Initial load
  useEffect(() => { 
    timeRef.current = 0; 
    if (motion) {
      updatePose(motion, 0);
    }
  }, [motion, updatePose]);
  
  useEffect(() => { 
    if (groupRef.current) groupRef.current.scale.set(scale, scale, scale); 
  }, [scale]);
  
  const pose = currentPose;
  if (!pose || Object.keys(pose).length === 0) return null;
  
  const getPos = (name) => pose[name]?.position || { x: 0, y: 0, z: 0 };
  const getRot = (name) => pose[name]?.rotation || { x: 0, y: 0, z: 0 };
  
  return (
    <group ref={groupRef}>
      {/* Pelvis Box */}
      {pose.pelvis && (
        <group position={[pose.pelvis.position.x, pose.pelvis.position.y, pose.pelvis.position.z]}>
          <Box args={[PROPORTIONS.pelvisWidth, PROPORTIONS.pelvisHeight, PROPORTIONS.pelvisWidth * 0.8]}>
            <meshStandardMaterial color={PROPORTIONS.pelvisColor} roughness={0.3} transparent={opacity < 1} opacity={opacity} />
          </Box>
        </group>
      )}
      
      {/* Waist to Pelvis */}
      {pose.waist && pose.pelvis && renderBoneBetweenPoints(pose.pelvis.position, pose.waist.position, PROPORTIONS.legThickness * 0.8, PROPORTIONS.waistColor, 'waistBone', opacity)}
      
      {/* Chest to Waist */}
      {pose.chest && pose.waist && renderBoneBetweenPoints(pose.waist.position, pose.chest.position, PROPORTIONS.armThickness, PROPORTIONS.chestColor, 'chestBone', opacity)}
      
      {/* Neck */}
      {pose.neck && pose.chest && renderBoneBetweenPoints(pose.chest.position, pose.neck.position, PROPORTIONS.neckRadius, PROPORTIONS.neckColor, 'neckBone', opacity)}
      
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
    </group>
  );
}








// // ============================================================
// // STICK FIGURE STUDIO - FIXED StickFigure.jsx
// // Directly uses shared skeleton system - NO CONVERSION LAYER
// // ============================================================
// import React, { useRef, useEffect, useCallback, useState } from 'react';
// import { useFrame } from '@react-three/fiber';
// import { Sphere, Cylinder, Box } from '@react-three/drei';
// import * as THREE from 'three';
// import { 
//   PROPORTIONS, 
//   JOINTS, 
//   DEFAULT_BIND_POSE,
//   BIND_POSE_ROOT_Y,
//   computeHierarchicalPose,
//   sampleKeyframes
// } from '../utils/sharedSkeleton';

// // ==================== Helper to render a cylinder between two points ====================
// function renderBoneBetweenPoints(start, end, radius, boneColor, key, opacity = 1) {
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
//         <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} transparent={opacity < 1} opacity={opacity} />
//       </Cylinder>
//     </group>
//   );
// }

// // ==================== StickFigure Component ====================
// export function StickFigure({ motion, isPlaying, color = '#ffaa44', scale = 1, characterType = 'advanced', opacity = 1 }) {
//   const groupRef = useRef();
//   const timeRef = useRef(0);
//   const rootPositionRef = useRef({ x: 0, y: BIND_POSE_ROOT_Y, z: 0 });
//   const rotationsRef = useRef({});
//   const [currentPose, setCurrentPose] = useState(null);
//   const poseRef = useRef(null);
  
//   // Initialize rotations with default values
//   useEffect(() => {
//     const defaultRots = {};
//     JOINTS.forEach(joint => {
//       defaultRots[joint.name] = { x: 0, y: 0, z: 0 };
//     });
//     rotationsRef.current = defaultRots;
//   }, []);
  
//   // Helper to get animation data
//   const getAnimationData = useCallback((motionProp) => {
//     if (!motionProp) return null;
//     if (motionProp.animation_data) return motionProp.animation_data;
//     if (motionProp.joints) return motionProp;
//     return null;
//   }, []);
  
//   // Load animation data into refs - DIRECT LOADING, NO CONVERSION
//   const loadAnimation = useCallback((animData, time) => {
//     if (!animData) return;
    
//     const data = getAnimationData(animData) || animData;
//     if (!data.joints) return;
    
//     const duration = data.duration || 2.0;
//     const loop = data.loop !== false;
    
//     // DIRECTLY load joint rotations for ALL joints in JOINTS array
//     // This matches exactly what MotionEditor saves
//     const newRotations = { ...rotationsRef.current };
    
//     JOINTS.forEach(joint => {
//       const jointData = data.joints[joint.name];
//       if (jointData && jointData.x && jointData.x.length > 0) {
//         newRotations[joint.name] = {
//           x: sampleKeyframes(jointData.x, time, duration, loop),
//           y: sampleKeyframes(jointData.y, time, duration, loop),
//           z: sampleKeyframes(jointData.z, time, duration, loop),
//         };
//       } else {
//         // Keep existing rotation or set to zero
//         if (!newRotations[joint.name]) {
//           newRotations[joint.name] = { x: 0, y: 0, z: 0 };
//         }
//       }
//     });
    
//     rotationsRef.current = newRotations;
    
//     // Load root position
//     let rootX = 0, rootY = BIND_POSE_ROOT_Y, rootZ = 0;
    
//     if (data.rootPosition) {
//       if (data.rootPosition.x && Array.isArray(data.rootPosition.x) && data.rootPosition.x.length > 0) {
//         rootX = sampleKeyframes(data.rootPosition.x, time, duration, loop);
//         rootY = sampleKeyframes(data.rootPosition.y, time, duration, loop);
//         rootZ = sampleKeyframes(data.rootPosition.z, time, duration, loop);
//       } else {
//         rootX = data.rootPosition.x || 0;
//         rootY = data.rootPosition.y !== undefined ? data.rootPosition.y : BIND_POSE_ROOT_Y;
//         rootZ = data.rootPosition.z || 0;
//       }
//     }
    
//     rootPositionRef.current = { x: rootX, y: rootY, z: rootZ };
//   }, [getAnimationData]);
  
//   // Update pose in animation loop
//   useFrame((state, delta) => {
//     if (!groupRef.current) return;
//     if (isPlaying) timeRef.current += delta;
    
//     const animData = motion;
//     if (animData) loadAnimation(animData, timeRef.current);
    
//     // Compute poses using the shared FK system
//     if (rotationsRef.current && Object.keys(rotationsRef.current).length > 0) {
//       const pose = computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
//       setCurrentPose(pose);
//       // poseRef.current = computeHierarchicalPose(
//       //   rotationsRef.current,
//       //   rootPositionRef.current
//       // );
//     }
//   });
  
//   // Initial load
//   useEffect(() => { 
//     timeRef.current = 0; 
//     if (motion) {
//       loadAnimation(motion, 0);
//       const pose = computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
//       setCurrentPose(pose);
//       // poseRef.current = computeHierarchicalPose(
//       //   rotationsRef.current,
//       //   rootPositionRef.current
//       // );
//     }
//   }, [motion, loadAnimation]);
  
//   useEffect(() => { 
//     if (groupRef.current) groupRef.current.scale.set(scale, scale, scale); 
//   }, [scale]);
  
//   const pose = currentPose || computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
//   // const pose =
//   // poseRef.current ||
//   // computeHierarchicalPose(
//   //   rotationsRef.current,
//   //   rootPositionRef.current
//   // );

//   const getPos = (name) => pose[name]?.position || { x: 0, y: 0, z: 0 };
//   const getRot = (name) => pose[name]?.rotation || { x: 0, y: 0, z: 0 };
  
//   if (!pose || Object.keys(pose).length === 0) {
//     return null;
//   }
  
//   return (
//     <group ref={groupRef}>
//       {/* Debug marker at pelvis position */}
//       <mesh position={[getPos('pelvis').x, getPos('pelvis').y, getPos('pelvis').z]}>
//         <sphereGeometry args={[0.08, 8, 8]} />
//         <meshStandardMaterial color="red" emissive="red" emissiveIntensity={0.3} />
//       </mesh>
      
//       {/* Pelvis Box */}
//       {pose.pelvis && (
//         <group position={[pose.pelvis.position.x, pose.pelvis.position.y, pose.pelvis.position.z]}>
//           <Box args={[PROPORTIONS.pelvisWidth, PROPORTIONS.pelvisHeight, PROPORTIONS.pelvisWidth * 0.8]}>
//             <meshStandardMaterial color={PROPORTIONS.pelvisColor} roughness={0.3} transparent={opacity < 1} opacity={opacity} />
//           </Box>
//         </group>
//       )}
      
//       {/* Waist to Pelvis */}
//       {pose.waist && pose.pelvis && renderBoneBetweenPoints(pose.pelvis.position, pose.waist.position, PROPORTIONS.legThickness * 0.8, PROPORTIONS.waistColor, 'waistBone', opacity)}
      
//       {/* Chest to Waist */}
//       {pose.chest && pose.waist && renderBoneBetweenPoints(pose.waist.position, pose.chest.position, PROPORTIONS.armThickness, PROPORTIONS.chestColor, 'chestBone', opacity)}
      
//       {/* Neck */}
//       {pose.neck && pose.chest && renderBoneBetweenPoints(pose.chest.position, pose.neck.position, PROPORTIONS.neckRadius, PROPORTIONS.neckColor, 'neckBone', opacity)}
      
//       {/* Head - with rotation */}
//       {pose.head && (
//         <group position={[pose.head.position.x, pose.head.position.y + PROPORTIONS.headRadius, pose.head.position.z]} rotation={[getRot('head').x, getRot('head').y, getRot('head').z]}>
//           <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
//             <meshStandardMaterial color={PROPORTIONS.headColor} roughness={0.2} transparent={opacity < 1} opacity={opacity} />
//           </Sphere>
//           {/* Eyes */}
//           <Sphere args={[0.05, 24, 24]} position={[-0.12, 0.1, PROPORTIONS.headRadius]}>
//             <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
//           </Sphere>
//           <Sphere args={[0.05, 24, 24]} position={[0.12, 0.1, PROPORTIONS.headRadius]}>
//             <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
//           </Sphere>
//           <Sphere args={[0.03, 24, 24]} position={[-0.12, 0.1, PROPORTIONS.headRadius + 0.02]}>
//             <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
//           </Sphere>
//           <Sphere args={[0.03, 24, 24]} position={[0.12, 0.1, PROPORTIONS.headRadius + 0.02]}>
//             <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
//           </Sphere>
//         </group>
//       )}
      
//       {/* Left Arm */}
//       {pose.leftShoulder && pose.leftElbow && renderBoneBetweenPoints(pose.leftShoulder.position, pose.leftElbow.position, PROPORTIONS.armThickness, '#88ffaa', 'leftUpperArm', opacity)}
//       {pose.leftElbow && pose.leftWrist && renderBoneBetweenPoints(pose.leftElbow.position, pose.leftWrist.position, PROPORTIONS.armThickness * 0.8, '#66ffcc', 'leftLowerArm', opacity)}
      
//       {/* Right Arm */}
//       {pose.rightShoulder && pose.rightElbow && renderBoneBetweenPoints(pose.rightShoulder.position, pose.rightElbow.position, PROPORTIONS.armThickness, '#88ffaa', 'rightUpperArm', opacity)}
//       {pose.rightElbow && pose.rightWrist && renderBoneBetweenPoints(pose.rightElbow.position, pose.rightWrist.position, PROPORTIONS.armThickness * 0.8, '#66ffcc', 'rightLowerArm', opacity)}
      
//       {/* Left Leg */}
//       {pose.leftHip && pose.leftKnee && renderBoneBetweenPoints(pose.leftHip.position, pose.leftKnee.position, PROPORTIONS.legThickness, '#8866ff', 'leftUpperLeg', opacity)}
//       {pose.leftKnee && pose.leftAnkle && renderBoneBetweenPoints(pose.leftKnee.position, pose.leftAnkle.position, PROPORTIONS.legThickness * 0.8, '#aa88ff', 'leftLowerLeg', opacity)}
//       {pose.leftAnkle && pose.leftFoot && renderBoneBetweenPoints(pose.leftAnkle.position, pose.leftFoot.position, 0.05, '#ccaaFF', 'leftFoot', opacity)}
      
//       {/* Right Leg */}
//       {pose.rightHip && pose.rightKnee && renderBoneBetweenPoints(pose.rightHip.position, pose.rightKnee.position, PROPORTIONS.legThickness, '#8866ff', 'rightUpperLeg', opacity)}
//       {pose.rightKnee && pose.rightAnkle && renderBoneBetweenPoints(pose.rightKnee.position, pose.rightAnkle.position, PROPORTIONS.legThickness * 0.8, '#aa88ff', 'rightLowerLeg', opacity)}
//       {pose.rightAnkle && pose.rightFoot && renderBoneBetweenPoints(pose.rightAnkle.position, pose.rightFoot.position, 0.05, '#ccaaFF', 'rightFoot', opacity)}
//     </group>
//   );
// }








// // import React, { useRef, useEffect, useCallback, useState } from 'react';
// // import { useFrame } from '@react-three/fiber';
// // import { Sphere, Cylinder, Box } from '@react-three/drei';
// // import * as THREE from 'three';
// // import { 
// //   PROPORTIONS, 
// //   FULL_JOINTS,
// //   BIND_POSE_ROOT_Y,
// //   computeHierarchicalPose,
// //   sampleKeyframes
// // } from '../utils/sharedSkeleton';

// // // ==================== Helper to render a cylinder between two points ====================
// // function renderBoneBetweenPoints(start, end, radius, boneColor, key, opacity = 1) {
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
// //         <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} transparent={opacity < 1} opacity={opacity} />
// //       </Cylinder>
// //     </group>
// //   );
// // }

// // // ==================== Render a single joint sphere ====================
// // function JointSphere({ position, color, opacity = 1, radius = PROPORTIONS.jointRadius }) {
// //   return (
// //     <Sphere args={[radius, 16, 16]} position={[position.x, position.y, position.z]}>
// //       <meshStandardMaterial color={color} roughness={0.3} transparent={opacity < 1} opacity={opacity} />
// //     </Sphere>
// //   );
// // }

// // // ==================== StickFigure Component - Uses exact same FK as MotionEditor ====================
// // export function StickFigure({ motion, isPlaying, color = '#ffaa44', scale = 1, characterType = 'advanced', opacity = 1 }) {
// //   const groupRef = useRef();
// //   const timeRef = useRef(0);
// //   const rootPositionRef = useRef({ x: 0, y: BIND_POSE_ROOT_Y, z: 0 });
// //   const rotationsRef = useRef({});
// //   const [currentPose, setCurrentPose] = useState(null);
  
// //   // Initialize rotations for all joints
// //   useEffect(() => {
// //     const initialRotations = {};
// //     FULL_JOINTS.forEach(joint => {
// //       initialRotations[joint.name] = { x: 0, y: 0, z: 0 };
// //     });
// //     rotationsRef.current = initialRotations;
// //   }, []);
  
// //   // Helper to get animation data
// //   const getAnimationData = useCallback((motionProp) => {
// //     if (!motionProp) return null;
// //     if (motionProp.animation_data) return motionProp.animation_data;
// //     if (motionProp.joints) return motionProp;
// //     return null;
// //   }, []);
  
// //   // Load animation data into refs - EXACT same format as MotionEditor saves
// //   const loadAnimation = useCallback((animData, time) => {
// //     if (!animData) return;
    
// //     const data = getAnimationData(animData) || animData;
// //     if (!data.joints) return;
    
// //     const duration = data.duration || 2.0;
// //     const loop = data.loop !== false;
    
// //     // Load joint rotations for ALL FULL_JOINTS
// //     FULL_JOINTS.forEach(joint => {
// //       const jointData = data.joints[joint.name];
// //       if (jointData && jointData.x && jointData.x.length > 0) {
// //         rotationsRef.current[joint.name] = {
// //           x: sampleKeyframes(jointData.x, time, duration, loop),
// //           y: sampleKeyframes(jointData.y, time, duration, loop),
// //           z: sampleKeyframes(jointData.z, time, duration, loop),
// //         };
// //       } else {
// //         // Keep existing rotation or default to 0
// //         if (!rotationsRef.current[joint.name]) {
// //           rotationsRef.current[joint.name] = { x: 0, y: 0, z: 0 };
// //         }
// //       }
// //     });
    
// //     // Load root position (animated or static)
// //     let rootX = 0, rootY = BIND_POSE_ROOT_Y, rootZ = 0;
    
// //     if (data.rootPosition) {
// //       if (data.rootPosition.x && Array.isArray(data.rootPosition.x) && data.rootPosition.x.length > 0) {
// //         rootX = sampleKeyframes(data.rootPosition.x, time, duration, loop);
// //         rootY = sampleKeyframes(data.rootPosition.y, time, duration, loop);
// //         rootZ = sampleKeyframes(data.rootPosition.z, time, duration, loop);
// //       } else {
// //         rootX = data.rootPosition.x || 0;
// //         rootY = data.rootPosition.y !== undefined ? data.rootPosition.y : BIND_POSE_ROOT_Y;
// //         rootZ = data.rootPosition.z || 0;
// //       }
// //     }
    
// //     rootPositionRef.current = { x: rootX, y: rootY, z: rootZ };
// //   }, [getAnimationData]);
  
// //   // Update pose in animation loop
// //   useFrame((state, delta) => {
// //     if (!groupRef.current) return;
// //     if (isPlaying) timeRef.current += delta;
    
// //     const animData = motion;
// //     if (animData) loadAnimation(animData, timeRef.current);
    
// //     // Compute poses using the exact same FK system as MotionEditor
// //     const pose = computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
// //     setCurrentPose(pose);
// //   });
  
// //   // Reset time and load initial pose when motion changes
// //   useEffect(() => { 
// //     timeRef.current = 0; 
// //     if (motion) {
// //       loadAnimation(motion, 0);
// //       const pose = computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
// //       setCurrentPose(pose);
// //     }
// //   }, [motion, loadAnimation]);
  
// //   // Apply scale
// //   useEffect(() => { 
// //     if (groupRef.current) groupRef.current.scale.set(scale, scale, scale); 
// //   }, [scale]);
  
// //   const pose = currentPose || computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
  
// //   const getPos = (name) => pose[name]?.position || { x: 0, y: 0, z: 0 };
// //   const getRot = (name) => pose[name]?.rotation || { x: 0, y: 0, z: 0 };
  
// //   return (
// //     <group ref={groupRef}>
// //       {/* Debug marker at pelvis position */}
// //       <mesh position={[getPos('pelvis').x, getPos('pelvis').y, getPos('pelvis').z]}>
// //         <sphereGeometry args={[0.08, 8, 8]} />
// //         <meshStandardMaterial color="red" emissive="red" emissiveIntensity={0.3} />
// //       </mesh>
      
// //       {/* Pelvis */}
// //       {pose.pelvis && (
// //         <group position={[pose.pelvis.position.x, pose.pelvis.position.y, pose.pelvis.position.z]}>
// //           <Box args={[PROPORTIONS.pelvisWidth, PROPORTIONS.pelvisHeight, PROPORTIONS.pelvisWidth * 0.8]}>
// //             <meshStandardMaterial color={PROPORTIONS.pelvisColor} roughness={0.3} transparent={opacity < 1} opacity={opacity} />
// //           </Box>
// //         </group>
// //       )}
      
// //       {/* Waist to Pelvis */}
// //       {pose.waist && pose.pelvis && renderBoneBetweenPoints(pose.pelvis.position, pose.waist.position, PROPORTIONS.legThickness * 0.8, PROPORTIONS.waistColor, 'waistBone', opacity)}
      
// //       {/* Chest to Waist */}
// //       {pose.chest && pose.waist && renderBoneBetweenPoints(pose.waist.position, pose.chest.position, PROPORTIONS.armThickness, PROPORTIONS.chestColor, 'chestBone', opacity)}
      
// //       {/* Neck */}
// //       {pose.neck && pose.chest && renderBoneBetweenPoints(pose.chest.position, pose.neck.position, PROPORTIONS.neckRadius, PROPORTIONS.neckColor, 'neckBone', opacity)}
      
// //       {/* Head */}
// //       {pose.head && (
// //         <group position={[pose.head.position.x, pose.head.position.y + PROPORTIONS.headRadius, pose.head.position.z]} rotation={[getRot('head').x, getRot('head').y, getRot('head').z]}>
// //           <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
// //             <meshStandardMaterial color={PROPORTIONS.headColor} roughness={0.2} transparent={opacity < 1} opacity={opacity} />
// //           </Sphere>
// //           {/* Eyes */}
// //           <Sphere args={[0.05, 24, 24]} position={[-0.12, 0.1, PROPORTIONS.headRadius]}>
// //             <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
// //           </Sphere>
// //           <Sphere args={[0.05, 24, 24]} position={[0.12, 0.1, PROPORTIONS.headRadius]}>
// //             <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
// //           </Sphere>
// //           <Sphere args={[0.03, 24, 24]} position={[-0.12, 0.1, PROPORTIONS.headRadius + 0.02]}>
// //             <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
// //           </Sphere>
// //           <Sphere args={[0.03, 24, 24]} position={[0.12, 0.1, PROPORTIONS.headRadius + 0.02]}>
// //             <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
// //           </Sphere>
// //         </group>
// //       )}
      
// //       {/* Left Arm Chain */}
// //       {pose.leftShoulder && pose.leftElbow && renderBoneBetweenPoints(pose.leftShoulder.position, pose.leftElbow.position, PROPORTIONS.armThickness, '#88ffaa', 'leftUpperArm', opacity)}
// //       {pose.leftElbow && pose.leftWrist && renderBoneBetweenPoints(pose.leftElbow.position, pose.leftWrist.position, PROPORTIONS.armThickness * 0.8, '#66ffcc', 'leftLowerArm', opacity)}
      
// //       {/* Right Arm Chain */}
// //       {pose.rightShoulder && pose.rightElbow && renderBoneBetweenPoints(pose.rightShoulder.position, pose.rightElbow.position, PROPORTIONS.armThickness, '#88ffaa', 'rightUpperArm', opacity)}
// //       {pose.rightElbow && pose.rightWrist && renderBoneBetweenPoints(pose.rightElbow.position, pose.rightWrist.position, PROPORTIONS.armThickness * 0.8, '#66ffcc', 'rightLowerArm', opacity)}
      
// //       {/* Left Leg Chain */}
// //       {pose.leftHip && pose.leftKnee && renderBoneBetweenPoints(pose.leftHip.position, pose.leftKnee.position, PROPORTIONS.legThickness, '#8866ff', 'leftUpperLeg', opacity)}
// //       {pose.leftKnee && pose.leftAnkle && renderBoneBetweenPoints(pose.leftKnee.position, pose.leftAnkle.position, PROPORTIONS.legThickness * 0.8, '#aa88ff', 'leftLowerLeg', opacity)}
// //       {pose.leftAnkle && pose.leftFoot && renderBoneBetweenPoints(pose.leftAnkle.position, pose.leftFoot.position, 0.05, '#ccaaFF', 'leftFoot', opacity)}
      
// //       {/* Right Leg Chain */}
// //       {pose.rightHip && pose.rightKnee && renderBoneBetweenPoints(pose.rightHip.position, pose.rightKnee.position, PROPORTIONS.legThickness, '#8866ff', 'rightUpperLeg', opacity)}
// //       {pose.rightKnee && pose.rightAnkle && renderBoneBetweenPoints(pose.rightKnee.position, pose.rightAnkle.position, PROPORTIONS.legThickness * 0.8, '#aa88ff', 'rightLowerLeg', opacity)}
// //       {pose.rightAnkle && pose.rightFoot && renderBoneBetweenPoints(pose.rightAnkle.position, pose.rightFoot.position, 0.05, '#ccaaFF', 'rightFoot', opacity)}
      
// //       {/* Joint spheres for visual feedback */}
// //       {Object.entries(pose).map(([name, data]) => (
// //         <JointSphere key={name} position={data.position} color="#ffaa66" opacity={opacity * 0.5} />
// //       ))}
// //     </group>
// //   );
// // }









// // // // ============================================================
// // // // STICK FIGURE STUDIO - FIXED StickFigure.jsx
// // // // Properly applies root position for torso dragging in 3D space
// // // // ============================================================
// // // import React, { useRef, useEffect, useCallback, useState } from 'react';
// // // import { useFrame } from '@react-three/fiber';
// // // import { Sphere, Cylinder } from '@react-three/drei';
// // // import * as THREE from 'three';
// // // import { 
// // //   PROPORTIONS, 
// // //   JOINTS, 
// // //   DEFAULT_BIND_POSE,
// // //   computeHierarchicalPose,
// // //   sampleKeyframes
// // // } from '../utils/sharedSkeleton';

// // // // ==================== Helper to render a cylinder between two points ====================
// // // function renderBoneBetweenPoints(start, end, radius, boneColor, key, opacity = 1) {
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
// // //         <meshStandardMaterial color={boneColor} roughness={0.4} metalness={0.1} transparent={opacity < 1} opacity={opacity} />
// // //       </Cylinder>
// // //     </group>
// // //   );
// // // }

// // // // ==================== Render a single joint sphere ====================
// // // function JointSphere({ position, color, opacity = 1, radius = PROPORTIONS.jointRadius }) {
// // //   return (
// // //     <Sphere args={[radius, 16, 16]} position={[position.x, position.y, position.z]}>
// // //       <meshStandardMaterial color={color} roughness={0.3} transparent={opacity < 1} opacity={opacity} />
// // //     </Sphere>
// // //   );
// // // }

// // // // ==================== StickFigure Component ====================
// // // export function StickFigure({ motion, isPlaying, color = '#ffaa44', scale = 1, characterType = 'advanced', opacity = 1 }) {
// // //   const groupRef = useRef();
// // //   const timeRef = useRef(0);
// // //   const rootPositionRef = useRef({ x: 0, y: DEFAULT_BIND_POSE.rootPosition.y, z: 0 });
// // //   const rotationsRef = useRef({ ...DEFAULT_BIND_POSE.rotations });
// // //   const [currentPose, setCurrentPose] = useState(null);
  
// // //   // Helper to get animation data
// // //   const getAnimationData = useCallback((motionProp) => {
// // //     if (!motionProp) return null;
// // //     if (motionProp.animation_data) return motionProp.animation_data;
// // //     if (motionProp.joints) return motionProp;
// // //     return null;
// // //   }, []);
  
// // //   // Load animation data into refs
// // //   const loadAnimation = useCallback((animData, time) => {
// // //     if (!animData) return;
    
// // //     const data = getAnimationData(animData) || animData;
// // //     if (!data.joints) return;
    
// // //     const duration = data.duration || 2.0;
// // //     const loop = data.loop !== false;
    
// // //     // Load joint rotations
// // //     JOINTS.forEach(joint => {
// // //       const jointData = data.joints[joint.name];
// // //       if (jointData) {
// // //         rotationsRef.current[joint.name] = {
// // //           x: sampleKeyframes(jointData.x, time, duration, loop),
// // //           y: sampleKeyframes(jointData.y, time, duration, loop),
// // //           z: sampleKeyframes(jointData.z, time, duration, loop),
// // //         };
// // //       } else {
// // //         rotationsRef.current[joint.name] = { x: 0, y: 0, z: 0 };
// // //       }
// // //     });
    
// // //     // Load root position
// // //     let rootX = 0, rootY = DEFAULT_BIND_POSE.rootPosition.y, rootZ = 0;
    
// // //     if (data.rootPosition) {
// // //       if (data.rootPosition.x && Array.isArray(data.rootPosition.x) && data.rootPosition.x.length > 0) {
// // //         rootX = sampleKeyframes(data.rootPosition.x, time, duration, loop);
// // //         rootY = sampleKeyframes(data.rootPosition.y, time, duration, loop);
// // //         rootZ = sampleKeyframes(data.rootPosition.z, time, duration, loop);
// // //       } else {
// // //         rootX = data.rootPosition.x || 0;
// // //         rootY = data.rootPosition.y !== undefined ? data.rootPosition.y : DEFAULT_BIND_POSE.rootPosition.y;
// // //         rootZ = data.rootPosition.z || 0;
// // //       }
// // //     }
    
// // //     rootPositionRef.current = { x: rootX, y: rootY, z: rootZ };
// // //   }, [getAnimationData]);
  
// // //   // Update pose in animation loop
// // //   useFrame((state, delta) => {
// // //     if (!groupRef.current) return;
// // //     if (isPlaying) timeRef.current += delta;
    
// // //     const animData = motion;
// // //     if (animData) loadAnimation(animData, timeRef.current);
    
// // //     // Compute poses using the shared FK system
// // //     const pose = computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
// // //     setCurrentPose(pose);
// // //   });
  
// // //   useEffect(() => { 
// // //     timeRef.current = 0; 
// // //     if (motion) {
// // //       loadAnimation(motion, 0);
// // //       const pose = computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
// // //       setCurrentPose(pose);
// // //     }
// // //   }, [motion, loadAnimation]);
  
// // //   useEffect(() => { 
// // //     if (groupRef.current) groupRef.current.scale.set(scale, scale, scale); 
// // //   }, [scale]);
  
// // //   const pose = currentPose || computeHierarchicalPose(rotationsRef.current, rootPositionRef.current);
  
// // //   const getPos = (name) => pose[name]?.position || { x: 0, y: 0, z: 0 };
  
// // //   return (
// // //     <group ref={groupRef}>
// // //       {/* Debug marker at pelvis position */}
// // //       <mesh position={[getPos('pelvis').x, getPos('pelvis').y, getPos('pelvis').z]}>
// // //         <sphereGeometry args={[0.08, 8, 8]} />
// // //         <meshStandardMaterial color="red" emissive="red" emissiveIntensity={0.3} />
// // //       </mesh>
      
// // //       {/* Pelvis Box */}
// // //       {pose.pelvis && (
// // //         <group position={[pose.pelvis.position.x, pose.pelvis.position.y, pose.pelvis.position.z]}>
// // //           <Box args={[PROPORTIONS.pelvisWidth, PROPORTIONS.pelvisHeight, PROPORTIONS.pelvisWidth * 0.8]}>
// // //             <meshStandardMaterial color={PROPORTIONS.pelvisColor} roughness={0.3} transparent={opacity < 1} opacity={opacity} />
// // //           </Box>
// // //         </group>
// // //       )}
      
// // //       {/* Waist to Pelvis */}
// // //       {pose.waist && pose.pelvis && renderBoneBetweenPoints(pose.pelvis.position, pose.waist.position, PROPORTIONS.legThickness * 0.8, PROPORTIONS.waistColor, 'waistBone', opacity)}
      
// // //       {/* Chest to Waist */}
// // //       {pose.chest && pose.waist && renderBoneBetweenPoints(pose.waist.position, pose.chest.position, PROPORTIONS.armThickness, PROPORTIONS.chestColor, 'chestBone', opacity)}
      
// // //       {/* Neck */}
// // //       {pose.neck && pose.chest && renderBoneBetweenPoints(pose.chest.position, pose.neck.position, PROPORTIONS.neckRadius, PROPORTIONS.neckColor, 'neckBone', opacity)}
      
// // //       {/* Head */}
// // //       {pose.head && (
// // //         <group position={[pose.head.position.x, pose.head.position.y + PROPORTIONS.headRadius, pose.head.position.z]}>
// // //           <Sphere args={[PROPORTIONS.headRadius, 32, 32]}>
// // //             <meshStandardMaterial color={PROPORTIONS.headColor} roughness={0.2} transparent={opacity < 1} opacity={opacity} />
// // //           </Sphere>
// // //           <Sphere args={[0.05, 24, 24]} position={[-0.12, 0.1, PROPORTIONS.headRadius]}>
// // //             <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
// // //           </Sphere>
// // //           <Sphere args={[0.05, 24, 24]} position={[0.12, 0.1, PROPORTIONS.headRadius]}>
// // //             <meshStandardMaterial color="white" transparent={opacity < 1} opacity={opacity} />
// // //           </Sphere>
// // //           <Sphere args={[0.03, 24, 24]} position={[-0.12, 0.1, PROPORTIONS.headRadius + 0.02]}>
// // //             <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
// // //           </Sphere>
// // //           <Sphere args={[0.03, 24, 24]} position={[0.12, 0.1, PROPORTIONS.headRadius + 0.02]}>
// // //             <meshStandardMaterial color="black" transparent={opacity < 1} opacity={opacity} />
// // //           </Sphere>
// // //         </group>
// // //       )}
      
// // //       {/* Left Arm */}
// // //       {pose.leftShoulder && pose.leftElbow && renderBoneBetweenPoints(pose.leftShoulder.position, pose.leftElbow.position, PROPORTIONS.armThickness, '#88ffaa', 'leftUpperArm', opacity)}
// // //       {pose.leftElbow && pose.leftWrist && renderBoneBetweenPoints(pose.leftElbow.position, pose.leftWrist.position, PROPORTIONS.armThickness * 0.8, '#66ffcc', 'leftLowerArm', opacity)}
      
// // //       {/* Right Arm */}
// // //       {pose.rightShoulder && pose.rightElbow && renderBoneBetweenPoints(pose.rightShoulder.position, pose.rightElbow.position, PROPORTIONS.armThickness, '#88ffaa', 'rightUpperArm', opacity)}
// // //       {pose.rightElbow && pose.rightWrist && renderBoneBetweenPoints(pose.rightElbow.position, pose.rightWrist.position, PROPORTIONS.armThickness * 0.8, '#66ffcc', 'rightLowerArm', opacity)}
      
// // //       {/* Left Leg */}
// // //       {pose.leftHip && pose.leftKnee && renderBoneBetweenPoints(pose.leftHip.position, pose.leftKnee.position, PROPORTIONS.legThickness, '#8866ff', 'leftUpperLeg', opacity)}
// // //       {pose.leftKnee && pose.leftAnkle && renderBoneBetweenPoints(pose.leftKnee.position, pose.leftAnkle.position, PROPORTIONS.legThickness * 0.8, '#aa88ff', 'leftLowerLeg', opacity)}
// // //       {pose.leftAnkle && pose.leftFoot && renderBoneBetweenPoints(pose.leftAnkle.position, pose.leftFoot.position, 0.05, '#ccaaFF', 'leftFoot', opacity)}
      
// // //       {/* Right Leg */}
// // //       {pose.rightHip && pose.rightKnee && renderBoneBetweenPoints(pose.rightHip.position, pose.rightKnee.position, PROPORTIONS.legThickness, '#8866ff', 'rightUpperLeg', opacity)}
// // //       {pose.rightKnee && pose.rightAnkle && renderBoneBetweenPoints(pose.rightKnee.position, pose.rightAnkle.position, PROPORTIONS.legThickness * 0.8, '#aa88ff', 'rightLowerLeg', opacity)}
// // //       {pose.rightAnkle && pose.rightFoot && renderBoneBetweenPoints(pose.rightAnkle.position, pose.rightFoot.position, 0.05, '#ccaaFF', 'rightFoot', opacity)}
      
// // //       {/* Joint spheres */}
// // //       {Object.entries(pose).map(([name, data]) => (
// // //         <JointSphere key={name} position={data.position} color="#ffaa66" opacity={opacity * 0.5} />
// // //       ))}
// // //     </group>
// // //   );
// // // }

// // // // Import Box for pelvis rendering
// // // import { Box } from '@react-three/drei';