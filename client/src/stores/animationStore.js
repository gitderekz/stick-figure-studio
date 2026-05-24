import { create } from 'zustand';

export const useAnimationStore = create((set) => ({
  currentMotion: {
    name: 'idle',
    duration: 2.0,
    loop: true,
    bones: {
      torso: {
        rotation_z: [[0, 0], [1, 0.02], [2, 0]],
        position_y: [[0, 0], [1, 0.01], [2, 0]]
      },
      left_arm: {
        rotation_z: [[0, 0.1], [1, -0.1], [2, 0.1]]
      },
      right_arm: {
        rotation_z: [[0, -0.1], [1, 0.1], [2, -0.1]]
      }
    }
  },
  isPlaying: true,
  blendFactor: 0,
  setCurrentMotion: (motion) => set({ currentMotion: motion }),
  setPlaying: (playing) => set({ isPlaying: playing }),
  setBlendFactor: (factor) => set({ blendFactor: factor })
}));