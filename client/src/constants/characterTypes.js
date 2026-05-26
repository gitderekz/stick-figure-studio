export const CHARACTER_TYPES = {
  CLASSIC: 'classic',
  ADVANCED: 'advanced'
};

export const CHARACTER_DEFINITIONS = {
  [CHARACTER_TYPES.CLASSIC]: {
    name: 'Classic Stick Figure',
    description: 'Simple 6-bone figure (Head, Torso, 2 arms, 2 legs)',
    bones: {
      torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: null, color: '#ffaa44' },
      head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
      leftArm: { position: [-0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
      rightArm: { position: [0.5, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
      leftLeg: { position: [-0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
      rightLeg: { position: [0.35, -0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' }
    },
    boneCount: 6
  },
  [CHARACTER_TYPES.ADVANCED]: {
    name: 'Advanced Pivot Character',
    description: '11-segment figure (Head, Torso, 2-segment arms, 3-segment legs)',
    bones: {
      torso: { position: [0, 1, 0], rotation: [0, 0, 0], parent: null, color: '#ffaa44' },
      head: { position: [0, 0.5, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffcc88' },
      leftUpperArm: { position: [-0.45, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
      leftLowerArm: { position: [-0.45, -0.35, 0], rotation: [0, 0, 0], parent: 'leftUpperArm', color: '#ff9944' },
      rightUpperArm: { position: [0.45, 0.3, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
      rightLowerArm: { position: [0.45, -0.35, 0], rotation: [0, 0, 0], parent: 'rightUpperArm', color: '#ff9944' },
      leftUpperLeg: { position: [-0.35, -0.2, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
      leftLowerLeg: { position: [-0.35, -0.65, 0], rotation: [0, 0, 0], parent: 'leftUpperLeg', color: '#ff9944' },
      leftFoot: { position: [-0.35, -1.0, 0], rotation: [0, 0, 0], parent: 'leftLowerLeg', color: '#ff8844' },
      rightUpperLeg: { position: [0.35, -0.2, 0], rotation: [0, 0, 0], parent: 'torso', color: '#ffaa44' },
      rightLowerLeg: { position: [0.35, -0.65, 0], rotation: [0, 0, 0], parent: 'rightUpperLeg', color: '#ff9944' },
      rightFoot: { position: [0.35, -1.0, 0], rotation: [0, 0, 0], parent: 'rightLowerLeg', color: '#ff8844' }
    },
    boneCount: 11
  }
};