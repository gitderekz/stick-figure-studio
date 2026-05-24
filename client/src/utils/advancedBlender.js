// Advanced animation blending with multiple modes
export class AdvancedAnimationBlender {
  constructor() {
    this.blendModes = {
      LINEAR: 'linear',
      EASE_IN_OUT: 'easeInOut',
      ADDITIVE: 'additive',
      CROSSFADE: 'crossfade'
    };
  }

  // Main blend function
  blend(animA, animB, factor, mode = 'linear', blendDuration = 0.3) {
    if (!animA || !animB) return animA || animB;
    
    let blendFactor = factor;
    
    // Apply easing based on mode
    switch(mode) {
      case 'easeInOut':
        blendFactor = factor < 0.5 
          ? 4 * factor * factor * factor 
          : 1 - Math.pow(-2 * factor + 2, 3) / 2;
        break;
      case 'crossfade':
        // Used for transitioning between different animations
        blendFactor = Math.sin(factor * Math.PI / 2);
        break;
      case 'additive':
        // For additive blending (like facial expressions)
        return this.additiveBlend(animA, animB, factor);
      default:
        blendFactor = factor;
    }
    
    const blended = {
      name: `${animA.name}_blend_${animB.name}`,
      duration: Math.max(animA.duration, animB.duration),
      loop: animA.loop && animB.loop,
      bones: {}
    };
    
    // Get all unique bone names
    const allBones = new Set([
      ...Object.keys(animA.bones || {}),
      ...Object.keys(animB.bones || {})
    ]);
    
    allBones.forEach(boneName => {
      blended.bones[boneName] = {};
      
      const boneA = animA.bones?.[boneName] || {};
      const boneB = animB.bones?.[boneName] || {};
      
      // Blend rotation channels
      ['rotation_x', 'rotation_y', 'rotation_z', 'position_x', 'position_y', 'position_z'].forEach(channel => {
        const keyframesA = boneA[channel] || [[0, 0], [animA.duration, 0]];
        const keyframesB = boneB[channel] || [[0, 0], [animB.duration, 0]];
        
        // Interpolate between keyframe sets
        const blendedKeyframes = this.interpolateKeyframeSets(
          keyframesA, 
          keyframesB, 
          blendFactor,
          animA.duration,
          animB.duration
        );
        
        if (blendedKeyframes.length > 0) {
          blended.bones[boneName][channel] = blendedKeyframes;
        }
      });
    });
    
    return blended;
  }
  
  // Smooth transition over time
  createSmoothTransition(animFrom, animTo, transitionDuration = 0.5) {
    let startTime = null;
    let currentBlend = animFrom;
    
    return (currentTime) => {
      if (startTime === null) {
        startTime = currentTime;
      }
      
      const elapsed = currentTime - startTime;
      const factor = Math.min(1, elapsed / transitionDuration);
      
      if (factor >= 1) {
        return animTo;
      }
      
      return this.blend(animFrom, animTo, factor, 'crossfade');
    };
  }
  
  // Additive blending (add secondary motion on top of base)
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
        
        const additiveKeyframes = additiveAnim.bones[boneName][channel];
        additiveKeyframes.forEach(([time, value]) => {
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
  
  // Interpolate between two keyframe sets
  interpolateKeyframeSets(keyframesA, keyframesB, factor, durationA, durationB) {
    const maxDuration = Math.max(durationA, durationB);
    const samples = 60; // samples per second
    const result = [];
    
    for (let i = 0; i <= samples; i++) {
      const time = (i / samples) * maxDuration;
      
      let valueA = this.sampleKeyframes(keyframesA, time, durationA);
      let valueB = this.sampleKeyframes(keyframesB, time, durationB);
      
      // Handle special cases
      if (isNaN(valueA)) valueA = 0;
      if (isNaN(valueB)) valueB = 0;
      
      const blendedValue = valueA * (1 - factor) + valueB * factor;
      result.push([time, blendedValue]);
    }
    
    return result;
  }
  
  // Sample keyframes at specific time
  sampleKeyframes(keyframes, time, duration) {
    if (!keyframes || keyframes.length === 0) return 0;
    
    // Handle looping
    let sampleTime = time;
    if (sampleTime > duration && duration > 0) {
      sampleTime = sampleTime % duration;
    }
    
    // Find surrounding keyframes
    let prevFrame = keyframes[0];
    let nextFrame = keyframes[keyframes.length - 1];
    
    for (let i = 0; i < keyframes.length - 1; i++) {
      if (sampleTime >= keyframes[i][0] && sampleTime <= keyframes[i + 1][0]) {
        prevFrame = keyframes[i];
        nextFrame = keyframes[i + 1];
        break;
      }
    }
    
    // Linear interpolation
    if (prevFrame[0] === nextFrame[0]) return prevFrame[1];
    
    const t = (sampleTime - prevFrame[0]) / (nextFrame[0] - prevFrame[0]);
    return prevFrame[1] + t * (nextFrame[1] - prevFrame[1]);
  }
  
  // Weighted blend for multiple animations
  weightedBlend(animations, weights) {
    // Normalize weights
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const normalizedWeights = weights.map(w => w / totalWeight);
    
    const result = JSON.parse(JSON.stringify(animations[0]));
    
    for (let i = 1; i < animations.length; i++) {
      const blendFactor = normalizedWeights[i];
      const blended = this.blend(result, animations[i], blendFactor);
      Object.assign(result.bones, blended.bones);
    }
    
    return result;
  }
}

export const advancedBlender = new AdvancedAnimationBlender();