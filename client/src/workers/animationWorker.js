// Web Worker for heavy animation calculations
self.onmessage = function(e) {
  const { type, data } = e.data;
  
  switch(type) {
    case 'BLEND_ANIMATIONS':
      const result = blendAnimations(data.animA, data.animB, data.factor);
      self.postMessage({ type: 'BLEND_RESULT', data: result });
      break;
      
    case 'INTERPOLATE_KEYFRAMES':
      const interpolated = interpolateKeyframes(data.keyframes, data.time);
      self.postMessage({ type: 'INTERPOLATION_RESULT', data: interpolated });
      break;
      
    case 'OPTIMIZE_MOTION':
      const optimized = optimizeKeyframes(data.keyframes, data.tolerance);
      self.postMessage({ type: 'OPTIMIZE_RESULT', data: optimized });
      break;
  }
};

function blendAnimations(animA, animB, factor) {
  // Heavy calculation moved to worker
  const blended = {};
  
  Object.keys(animA.bones || {}).forEach(boneName => {
    blended[boneName] = {};
    
    ['rotation_x', 'rotation_y', 'rotation_z'].forEach(axis => {
      const keyframesA = animA.bones[boneName]?.[axis] || [];
      const keyframesB = animB.bones[boneName]?.[axis] || [];
      
      blended[boneName][axis] = keyframesA.map((kf, i) => {
        const valueB = keyframesB[i]?.[1] || 0;
        return [kf[0], kf[1] * (1 - factor) + valueB * factor];
      });
    });
  });
  
  return blended;
}

function interpolateKeyframes(keyframes, time) {
  // Find surrounding keyframes and interpolate
  if (keyframes.length === 0) return null;
  if (time <= keyframes[0].time) return keyframes[0];
  if (time >= keyframes[keyframes.length - 1].time) return keyframes[keyframes.length - 1];
  
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (time >= keyframes[i].time && time <= keyframes[i + 1].time) {
      const t = (time - keyframes[i].time) / (keyframes[i + 1].time - keyframes[i].time);
      return interpolatePose(keyframes[i], keyframes[i + 1], t);
    }
  }
  
  return null;
}

function interpolatePose(poseA, poseB, t) {
  const result = {};
  
  Object.keys(poseA.bones || {}).forEach(boneName => {
    result[boneName] = {
      position: {
        x: poseA.bones[boneName].position.x * (1 - t) + poseB.bones[boneName].position.x * t,
        y: poseA.bones[boneName].position.y * (1 - t) + poseB.bones[boneName].position.y * t,
        z: poseA.bones[boneName].position.z * (1 - t) + poseB.bones[boneName].position.z * t
      },
      rotation: {
        x: poseA.bones[boneName].rotation.x * (1 - t) + poseB.bones[boneName].rotation.x * t,
        y: poseA.bones[boneName].rotation.y * (1 - t) + poseB.bones[boneName].rotation.y * t,
        z: poseA.bones[boneName].rotation.z * (1 - t) + poseB.bones[boneName].rotation.z * t
      }
    };
  });
  
  return result;
}

function optimizeKeyframes(keyframes, tolerance = 0.01) {
  // Remove redundant keyframes (Douglas-Peucker algorithm)
  if (keyframes.length < 3) return keyframes;
  
  const optimized = [keyframes[0]];
  
  for (let i = 1; i < keyframes.length - 1; i++) {
    const prev = keyframes[i - 1];
    const curr = keyframes[i];
    const next = keyframes[i + 1];
    
    // Check if this keyframe is necessary
    const prevToCurr = distance(prev, curr);
    const currToNext = distance(curr, next);
    const prevToNext = distance(prev, next);
    
    if (Math.abs(prevToCurr + currToNext - prevToNext) > tolerance) {
      optimized.push(curr);
    }
  }
  
  optimized.push(keyframes[keyframes.length - 1]);
  return optimized;
}

function distance(poseA, poseB) {
  let dist = 0;
  Object.keys(poseA.bones || {}).forEach(boneName => {
    const a = poseA.bones[boneName];
    const b = poseB.bones[boneName];
    if (a && b) {
      dist += Math.pow(a.position.x - b.position.x, 2);
      dist += Math.pow(a.position.y - b.position.y, 2);
      dist += Math.pow(a.position.z - b.position.z, 2);
    }
  });
  return Math.sqrt(dist);
}