// Advanced animation blending utility
export class AnimationBlender {
  constructor() {
    this.crossFadeDuration = 0.3; // seconds
    this.blendModes = ['linear', 'ease-in-out', 'additive'];
  }
  
  // Blend two animations
  blend(animA, animB, factor, mode = 'linear') {
    if (!animA || !animB) return animA || animB;
    
    const blended = {
      name: `${animA.name}_blend_${animB.name}`,
      duration: Math.max(animA.duration, animB.duration),
      loop: animA.loop && animB.loop,
      bones: {}
    };
    
    // Get all bones from both animations
    const allBones = new Set([
      ...Object.keys(animA.bones || {}),
      ...Object.keys(animB.bones || {})
    ]);
    
    allBones.forEach(boneName => {
      blended.bones[boneName] = {};
      
      const boneA = animA.bones?.[boneName] || {};
      const boneB = animB.bones?.[boneName] || {};
      
      // Blend rotation channels
      ['rotation_z', 'rotation_x', 'rotation_y', 'position_y'].forEach(channel => {
        const keyframesA = boneA[channel] || [[0, 0], [animA.duration, 0]];
        const keyframesB = boneB[channel] || [[0, 0], [animB.duration, 0]];
        
        // Interpolate keyframes
        const blendedKeyframes = this.interpolateKeyframes(keyframesA, keyframesB, factor, mode);
        
        if (blendedKeyframes.length > 0) {
          blended.bones[boneName][channel] = blendedKeyframes;
        }
      });
    });
    
    return blended;
  }
  
  // Interpolate between two keyframe sets
  interpolateKeyframes(keyframesA, keyframesB, factor, mode) {
    // Apply easing to factor
    let easedFactor = factor;
    if (mode === 'ease-in-out') {
      easedFactor = factor < 0.5 
        ? 4 * factor * factor * factor 
        : 1 - Math.pow(-2 * factor + 2, 3) / 2;
    }
    
    // Get the maximum duration
    const maxDuration = Math.max(
      keyframesA[keyframesA.length - 1][0],
      keyframesB[keyframesB.length - 1][0]
    );
    
    // Sample both animations at regular intervals
    const samples = 30; // samples per second
    const result = [];
    
    for (let i = 0; i <= samples; i++) {
      const time = (i / samples) * maxDuration;
      
      // Get values at this time from both animations
      const valueA = this.sampleKeyframes(keyframesA, time);
      const valueB = this.sampleKeyframes(keyframesB, time);
      
      // Linear interpolation
      const blendedValue = valueA * (1 - easedFactor) + valueB * easedFactor;
      
      result.push([time, blendedValue]);
    }
    
    return result;
  }
  
  // Sample keyframes at specific time
  sampleKeyframes(keyframes, time) {
    if (!keyframes || keyframes.length === 0) return 0;
    if (time <= keyframes[0][0]) return keyframes[0][1];
    if (time >= keyframes[keyframes.length - 1][0]) return keyframes[keyframes.length - 1][1];
    
    // Find surrounding keyframes
    for (let i = 0; i < keyframes.length - 1; i++) {
      if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
        const t = (time - keyframes[i][0]) / (keyframes[i + 1][0] - keyframes[i][0]);
        return keyframes[i][1] + t * (keyframes[i + 1][1] - keyframes[i][1]);
      }
    }
    
    return 0;
  }
  
  // Create a smooth transition between two animations over time
  createTransition(animFrom, animTo, duration) {
    const startTime = performance.now() / 1000;
    
    return (currentTime) => {
      const elapsed = currentTime - startTime;
      const factor = Math.min(1, elapsed / duration);
      
      return this.blend(animFrom, animTo, factor, 'ease-in-out');
    };
  }
  
  // Additive blending (useful for facial expressions or secondary motions)
  additiveBlend(baseAnim, additiveAnim, intensity = 0.5) {
    const result = JSON.parse(JSON.stringify(baseAnim));
    
    Object.keys(additiveAnim.bones || {}).forEach(boneName => {
      if (!result.bones[boneName]) {
        result.bones[boneName] = {};
      }
      
      Object.keys(additiveAnim.bones[boneName] || {}).forEach(channel => {
        if (!result.bones[boneName][channel]) {
          result.bones[boneName][channel] = [];
        }
        
        // Add the additive animation's values to the base
        const additiveKeyframes = additiveAnim.bones[boneName][channel];
        additiveKeyframes.forEach(([time, value]) => {
          // Find existing keyframe at this time or create one
          const existingIndex = result.bones[boneName][channel]
            .findIndex(kf => Math.abs(kf[0] - time) < 0.01);
          
          if (existingIndex !== -1) {
            result.bones[boneName][channel][existingIndex][1] += value * intensity;
          } else {
            result.bones[boneName][channel].push([time, value * intensity]);
          }
        });
        
        // Sort keyframes by time
        result.bones[boneName][channel].sort((a, b) => a[0] - b[0]);
      });
    });
    
    return result;
  }
}

export const animationBlender = new AnimationBlender();