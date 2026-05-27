import { create } from 'zustand';

// export const useAnimationStore1 = create((set) => ({
//   currentMotion: {
//     name: 'idle',
//     duration: 2.0,
//     loop: true,
//     bones: {
//       torso: {
//         rotation_z: [[0, 0], [1, 0.02], [2, 0]],
//         position_y: [[0, 0], [1, 0.01], [2, 0]]
//       },
//       left_arm: {
//         rotation_z: [[0, 0.1], [1, -0.1], [2, 0.1]]
//       },
//       right_arm: {
//         rotation_z: [[0, -0.1], [1, 0.1], [2, -0.1]]
//       }
//     }
//   },
//   isPlaying: true,
//   blendFactor: 0,
//   setCurrentMotion: (motion) => set({ currentMotion: motion }),
//   setPlaying: (playing) => set({ isPlaying: playing }),
//   setBlendFactor: (factor) => set({ blendFactor: factor })
// }));


// export const useAnimationStore2 = create((set) => ({
//   currentMotion: {
//     name: 'idle',
//     duration: 2.0,
//     loop: true,
//     joints: {},  // Use joints instead of bones
//     animation_data: {
//       joints: {}
//     }
//   },
//   isPlaying: true,
//   blendFactor: 0,
//   setCurrentMotion: (motion) => set({ currentMotion: motion }),
//   setPlaying: (playing) => set({ isPlaying: playing }),
//   setBlendFactor: (factor) => set({ blendFactor: factor })
// }));


export const useAnimationStore = create((set, get) => ({
  currentMotion: {
    id: 'default-idle',
    name: 'idle',
    duration: 2.0,
    loop: true,
    animation_data: { joints: {} },
    bones: null,
    joints: null
  },
  isPlaying: true,
  blendFactor: 0,
  
  setCurrentMotion: (motion) => {
    const current = get().currentMotion;
    // Only update if motion actually changed
    if (current?.id === motion?.id) return;
    set({ currentMotion: motion });
  },
  
  setPlaying: (playing) => set({ isPlaying: playing }),
  setBlendFactor: (factor) => set({ blendFactor: factor })
}));