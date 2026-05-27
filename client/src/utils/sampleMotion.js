// Helper function to sample keyframes at a given time
export function sampleKeyframes(keyframes, time, duration, loop) {
  if (!keyframes || keyframes.length === 0) return 0;
  if (keyframes.length === 1) return keyframes[0][1];
  
  let animTime = time;
  if (loop && duration > 0) animTime = time % duration;
  else if (animTime > duration) animTime = duration;
  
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
}

// Load animation data into rotations
export function loadAnimationToRotations(animData, time, rotationsRef) {
  if (!animData || !animData.joints) return;
  
  const duration = animData.duration || 2.0;
  const loop = animData.loop !== false;
  
  // Also load root position if present
  if (animData.rootPosition) {
    // Root position loading would go here
  }
  
  const jointMap = {
    torso: 'torso',
    head: 'head',
    leftShoulder: 'leftShoulder',
    leftElbow: 'leftElbow',
    rightShoulder: 'rightShoulder',
    rightElbow: 'rightElbow',
    leftHip: 'leftHip',
    leftKnee: 'leftKnee',
    rightHip: 'rightHip',
    rightKnee: 'rightKnee',
  };
  
  Object.entries(jointMap).forEach(([savedName, targetName]) => {
    const jointData = animData.joints[savedName];
    if (jointData && rotationsRef.current) {
      rotationsRef.current[targetName] = {
        x: sampleKeyframes(jointData.x, time, duration, loop),
        y: sampleKeyframes(jointData.y, time, duration, loop),
        z: sampleKeyframes(jointData.z, time, duration, loop),
      };
    }
  });
}