import { useEffect, useRef, useState } from 'react';

export function useAnimationWorker() {
  const [worker, setWorker] = useState(null);
  const [isReady, setIsReady] = useState(false);
  
  useEffect(() => {
    // Create worker
    const animationWorker = new Worker(new URL('../workers/animationWorker.js', import.meta.url));
    
    animationWorker.onmessage = (e) => {
      // Handle worker messages
      console.log('Worker message:', e.data);
    };
    
    setWorker(animationWorker);
    setIsReady(true);
    
    return () => {
      animationWorker.terminate();
    };
  }, []);
  
  const blendAnimationsAsync = (animA, animB, factor) => {
    return new Promise((resolve) => {
      if (!worker) {
        console.warn('Worker not ready');
        resolve(null);
        return;
      }
      
      worker.onmessage = (e) => {
        if (e.data.type === 'BLEND_RESULT') {
          resolve(e.data.data);
        }
      };
      
      worker.postMessage({
        type: 'BLEND_ANIMATIONS',
        data: { animA, animB, factor }
      });
    });
  };
  
  return { blendAnimationsAsync, isReady };
}