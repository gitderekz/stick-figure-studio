const sequelize = require('../config/database');
const User = require('../models/User');
const Motion = require('../models/Motion');
const bcrypt = require('bcryptjs');

// ============================================
// CLASSIC CHARACTER MOTIONS (6 bones)
// These motions work with the Classic stick figure
// Bones: torso, head, leftArm, rightArm, leftLeg, rightLeg
// ============================================

const CLASSIC_MOTIONS = [
  {
    name: 'classic_idle',
    description: 'Standing idle animation with subtle breathing',
    duration: 2.0,
    is_looping: true,
    animation_data: {
      name: 'classic_idle',
      duration: 2.0,
      loop: true,
      bones: {
        torso: {
          rotation_z: [[0, 0], [1, 0.02], [2, 0]],
          position_y: [[0, 0], [1, 0.01], [2, 0]]
        },
        leftArm: {
          rotation_z: [[0, 0.1], [0.5, -0.05], [1.0, 0.1], [1.5, 0.15], [2.0, 0.1]]
        },
        rightArm: {
          rotation_z: [[0, -0.1], [0.5, 0.05], [1.0, -0.1], [1.5, -0.15], [2.0, -0.1]]
        },
        leftLeg: {
          rotation_z: [[0, 0], [1, 0.02], [2, 0]]
        },
        rightLeg: {
          rotation_z: [[0, 0], [1, -0.02], [2, 0]]
        }
      }
    }
  },
  {
    name: 'classic_walking',
    description: 'Casual walking cycle',
    duration: 1.2,
    is_looping: true,
    animation_data: {
      name: 'classic_walking',
      duration: 1.2,
      loop: true,
      bones: {
        leftArm: {
          rotation_z: [[0, 0.3], [0.3, -0.4], [0.6, 0.3], [0.9, 0.6], [1.2, 0.3]]
        },
        rightArm: {
          rotation_z: [[0, -0.3], [0.3, 0.4], [0.6, -0.3], [0.9, -0.6], [1.2, -0.3]]
        },
        leftLeg: {
          rotation_z: [[0, -0.2], [0.3, 0.5], [0.6, -0.2], [0.9, -0.5], [1.2, -0.2]]
        },
        rightLeg: {
          rotation_z: [[0, 0.2], [0.3, -0.5], [0.6, 0.2], [0.9, 0.5], [1.2, 0.2]]
        },
        torso: {
          position_y: [[0, 0], [0.3, -0.03], [0.6, 0], [0.9, 0.03], [1.2, 0]]
        }
      }
    }
  },
  {
    name: 'classic_running',
    description: 'Fast running cycle',
    duration: 0.8,
    is_looping: true,
    animation_data: {
      name: 'classic_running',
      duration: 0.8,
      loop: true,
      bones: {
        leftArm: {
          rotation_z: [[0, 0.6], [0.2, -0.8], [0.4, 0.6], [0.6, 0.9], [0.8, 0.6]]
        },
        rightArm: {
          rotation_z: [[0, -0.6], [0.2, 0.8], [0.4, -0.6], [0.6, -0.9], [0.8, -0.6]]
        },
        leftLeg: {
          rotation_z: [[0, -0.5], [0.2, 0.9], [0.4, -0.5], [0.6, -0.8], [0.8, -0.5]]
        },
        rightLeg: {
          rotation_z: [[0, 0.5], [0.2, -0.9], [0.4, 0.5], [0.6, 0.8], [0.8, 0.5]]
        },
        torso: {
          position_y: [[0, 0], [0.2, -0.05], [0.4, 0], [0.6, 0.06], [0.8, 0]]
        }
      }
    }
  },
  {
    name: 'classic_jumping',
    description: 'Single jump animation',
    duration: 0.8,
    is_looping: false,
    animation_data: {
      name: 'classic_jumping',
      duration: 0.8,
      loop: false,
      bones: {
        leftArm: {
          rotation_z: [[0, 0.2], [0.2, 0.8], [0.4, 0.2], [0.6, -0.3], [0.8, 0.2]]
        },
        rightArm: {
          rotation_z: [[0, -0.2], [0.2, -0.8], [0.4, -0.2], [0.6, 0.3], [0.8, -0.2]]
        },
        leftLeg: {
          rotation_z: [[0, -0.1], [0.2, -0.6], [0.4, -0.1], [0.6, 0.4], [0.8, -0.1]]
        },
        rightLeg: {
          rotation_z: [[0, 0.1], [0.2, 0.6], [0.4, 0.1], [0.6, -0.4], [0.8, 0.1]]
        },
        torso: {
          position_y: [[0, 0], [0.2, 0.4], [0.4, 0], [0.6, -0.2], [0.8, 0]]
        }
      }
    }
  },
  {
    name: 'classic_waving',
    description: 'Waving hand gesture',
    duration: 1.0,
    is_looping: false,
    animation_data: {
      name: 'classic_waving',
      duration: 1.0,
      loop: false,
      bones: {
        rightArm: {
          rotation_z: [[0, -0.3], [0.15, -0.8], [0.3, -0.3], [0.45, -0.8], [0.6, -0.3], [0.75, -0.8], [1.0, -0.3]]
        },
        leftArm: {
          rotation_z: [[0, 0.1], [1.0, 0.1]]
        }
      }
    }
  },
  {
    name: 'classic_dancing',
    description: 'Happy dance moves',
    duration: 2.0,
    is_looping: true,
    animation_data: {
      name: 'classic_dancing',
      duration: 2.0,
      loop: true,
      bones: {
        leftArm: {
          rotation_z: [[0, 0.2], [0.25, 0.8], [0.5, 0.2], [0.75, -0.5], [1.0, 0.2], [1.25, 0.8], [1.5, 0.2], [1.75, -0.3], [2.0, 0.2]]
        },
        rightArm: {
          rotation_z: [[0, -0.2], [0.25, -0.8], [0.5, -0.2], [0.75, 0.5], [1.0, -0.2], [1.25, -0.8], [1.5, -0.2], [1.75, 0.3], [2.0, -0.2]]
        },
        leftLeg: {
          rotation_z: [[0, -0.1], [0.5, 0.3], [1.0, -0.2], [1.5, 0.4], [2.0, -0.1]]
        },
        rightLeg: {
          rotation_z: [[0, 0.1], [0.5, -0.3], [1.0, 0.2], [1.5, -0.4], [2.0, 0.1]]
        },
        torso: {
          position_y: [[0, 0], [0.5, 0.03], [1.0, 0], [1.5, -0.02], [2.0, 0]],
          rotation_z: [[0, 0], [0.5, 0.05], [1.0, 0], [1.5, -0.05], [2.0, 0]]
        }
      }
    }
  },
  {
    name: 'classic_punching',
    description: 'Quick punch attack',
    duration: 0.5,
    is_looping: false,
    animation_data: {
      name: 'classic_punching',
      duration: 0.5,
      loop: false,
      bones: {
        rightArm: {
          rotation_z: [[0, -0.2], [0.1, -1.2], [0.2, -0.8], [0.3, 0.1], [0.5, -0.2]],
          position_x: [[0, 0.48], [0.15, 0.9], [0.3, 0.48], [0.5, 0.48]]
        },
        torso: {
          rotation_z: [[0, 0], [0.1, 0.1], [0.2, 0], [0.5, 0]]
        }
      }
    }
  },
  {
    name: 'classic_sitting',
    description: 'Sit down on ground',
    duration: 1.5,
    is_looping: false,
    animation_data: {
      name: 'classic_sitting',
      duration: 1.5,
      loop: false,
      bones: {
        leftLeg: {
          rotation_z: [[0, -0.1], [0.5, 0.8], [1.0, 0.9], [1.5, 0.9]]
        },
        rightLeg: {
          rotation_z: [[0, 0.1], [0.5, -0.8], [1.0, -0.9], [1.5, -0.9]]
        },
        torso: {
          position_y: [[0, 0], [0.5, -0.5], [1.0, -0.8], [1.5, -0.8]]
        }
      }
    }
  }
];

// ============================================
// ADVANCED CHARACTER MOTIONS (11 bones)
// These motions work with the Advanced stick figure
// Bones: torso, head, leftUpperArm, leftLowerArm, rightUpperArm, rightLowerArm,
//        leftUpperLeg, leftLowerLeg, leftFoot, rightUpperLeg, rightLowerLeg, rightFoot
// ============================================

const ADVANCED_MOTIONS = [
  {
    name: 'advanced_idle',
    description: 'Standing idle with natural breathing (11-segment)',
    duration: 2.0,
    is_looping: true,
    animation_data: {
      name: 'advanced_idle',
      duration: 2.0,
      loop: true,
      bones: {
        torso: {
          rotation_z: [[0, 0], [1, 0.02], [2, 0]],
          position_y: [[0, 0], [1, 0.01], [2, 0]]
        },
        head: {
          rotation_z: [[0, 0], [1, 0.01], [2, 0]]
        },
        leftUpperArm: {
          rotation_z: [[0, 0.1], [0.5, -0.05], [1.0, 0.1], [1.5, 0.15], [2.0, 0.1]]
        },
        leftLowerArm: {
          rotation_z: [[0, 0.05], [0.5, -0.02], [1.0, 0.05], [1.5, 0.08], [2.0, 0.05]]
        },
        rightUpperArm: {
          rotation_z: [[0, -0.1], [0.5, 0.05], [1.0, -0.1], [1.5, -0.15], [2.0, -0.1]]
        },
        rightLowerArm: {
          rotation_z: [[0, -0.05], [0.5, 0.02], [1.0, -0.05], [1.5, -0.08], [2.0, -0.05]]
        },
        leftUpperLeg: {
          rotation_z: [[0, 0], [0.5, 0.02], [1.0, 0], [1.5, -0.02], [2.0, 0]]
        },
        leftLowerLeg: {
          rotation_z: [[0, 0], [0.5, 0.01], [1.0, 0], [1.5, -0.01], [2.0, 0]]
        },
        rightUpperLeg: {
          rotation_z: [[0, 0], [0.5, -0.02], [1.0, 0], [1.5, 0.02], [2.0, 0]]
        },
        rightLowerLeg: {
          rotation_z: [[0, 0], [0.5, -0.01], [1.0, 0], [1.5, 0.01], [2.0, 0]]
        }
      }
    }
  },
  {
    name: 'advanced_walking',
    description: 'Natural walk cycle with bent knees (11-segment)',
    duration: 1.2,
    is_looping: true,
    animation_data: {
      name: 'advanced_walking',
      duration: 1.2,
      loop: true,
      bones: {
        leftUpperArm: {
          rotation_z: [[0, 0.3], [0.3, -0.2], [0.6, 0.3], [0.9, 0.5], [1.2, 0.3]]
        },
        leftLowerArm: {
          rotation_z: [[0, 0.1], [0.3, 0.2], [0.6, 0.1], [0.9, -0.1], [1.2, 0.1]]
        },
        rightUpperArm: {
          rotation_z: [[0, -0.3], [0.3, 0.2], [0.6, -0.3], [0.9, -0.5], [1.2, -0.3]]
        },
        rightLowerArm: {
          rotation_z: [[0, -0.1], [0.3, -0.2], [0.6, -0.1], [0.9, 0.1], [1.2, -0.1]]
        },
        leftUpperLeg: {
          rotation_z: [[0, -0.2], [0.3, 0.4], [0.6, -0.2], [0.9, -0.5], [1.2, -0.2]]
        },
        leftLowerLeg: {
          rotation_z: [[0, 0.1], [0.3, -0.2], [0.6, 0.1], [0.9, 0.2], [1.2, 0.1]]
        },
        rightUpperLeg: {
          rotation_z: [[0, 0.2], [0.3, -0.4], [0.6, 0.2], [0.9, 0.5], [1.2, 0.2]]
        },
        rightLowerLeg: {
          rotation_z: [[0, -0.1], [0.3, 0.2], [0.6, -0.1], [0.9, -0.2], [1.2, -0.1]]
        },
        torso: {
          position_y: [[0, 0], [0.3, -0.03], [0.6, 0], [0.9, 0.03], [1.2, 0]]
        }
      }
    }
  },
  {
    name: 'advanced_running',
    description: 'Fast running with full arm swing (11-segment)',
    duration: 0.8,
    is_looping: true,
    animation_data: {
      name: 'advanced_running',
      duration: 0.8,
      loop: true,
      bones: {
        leftUpperArm: {
          rotation_z: [[0, 0.5], [0.2, -0.6], [0.4, 0.5], [0.6, 0.8], [0.8, 0.5]]
        },
        leftLowerArm: {
          rotation_z: [[0, 0.2], [0.2, 0.3], [0.4, 0.2], [0.6, -0.1], [0.8, 0.2]]
        },
        rightUpperArm: {
          rotation_z: [[0, -0.5], [0.2, 0.6], [0.4, -0.5], [0.6, -0.8], [0.8, -0.5]]
        },
        rightLowerArm: {
          rotation_z: [[0, -0.2], [0.2, -0.3], [0.4, -0.2], [0.6, 0.1], [0.8, -0.2]]
        },
        leftUpperLeg: {
          rotation_z: [[0, -0.4], [0.2, 0.7], [0.4, -0.4], [0.6, -0.6], [0.8, -0.4]]
        },
        leftLowerLeg: {
          rotation_z: [[0, 0.2], [0.2, -0.3], [0.4, 0.2], [0.6, 0.3], [0.8, 0.2]]
        },
        rightUpperLeg: {
          rotation_z: [[0, 0.4], [0.2, -0.7], [0.4, 0.4], [0.6, 0.6], [0.8, 0.4]]
        },
        rightLowerLeg: {
          rotation_z: [[0, -0.2], [0.2, 0.3], [0.4, -0.2], [0.6, -0.3], [0.8, -0.2]]
        },
        torso: {
          position_y: [[0, 0], [0.2, -0.05], [0.4, 0], [0.6, 0.05], [0.8, 0]]
        }
      }
    }
  },
  {
    name: 'advanced_jumping',
    description: 'Jump with arm swing and knee bend (11-segment)',
    duration: 0.8,
    is_looping: false,
    animation_data: {
      name: 'advanced_jumping',
      duration: 0.8,
      loop: false,
      bones: {
        leftUpperArm: {
          rotation_z: [[0, 0.2], [0.2, 0.6], [0.4, 0.2], [0.6, -0.2], [0.8, 0.2]]
        },
        leftLowerArm: {
          rotation_z: [[0, 0], [0.2, -0.2], [0.4, 0], [0.6, 0.1], [0.8, 0]]
        },
        rightUpperArm: {
          rotation_z: [[0, -0.2], [0.2, -0.6], [0.4, -0.2], [0.6, 0.2], [0.8, -0.2]]
        },
        rightLowerArm: {
          rotation_z: [[0, 0], [0.2, 0.2], [0.4, 0], [0.6, -0.1], [0.8, 0]]
        },
        leftUpperLeg: {
          rotation_z: [[0, -0.1], [0.2, -0.5], [0.4, -0.1], [0.6, 0.3], [0.8, -0.1]]
        },
        leftLowerLeg: {
          rotation_z: [[0, 0], [0.2, 0.2], [0.4, 0], [0.6, -0.1], [0.8, 0]]
        },
        rightUpperLeg: {
          rotation_z: [[0, 0.1], [0.2, 0.5], [0.4, 0.1], [0.6, -0.3], [0.8, 0.1]]
        },
        rightLowerLeg: {
          rotation_z: [[0, 0], [0.2, -0.2], [0.4, 0], [0.6, 0.1], [0.8, 0]]
        },
        torso: {
          position_y: [[0, 0], [0.2, 0.4], [0.4, 0], [0.6, -0.2], [0.8, 0]]
        }
      }
    }
  },
  {
    name: 'advanced_waving',
    description: 'Full arm wave with shoulder and elbow movement (11-segment)',
    duration: 1.5,
    is_looping: true,
    animation_data: {
      name: 'advanced_waving',
      duration: 1.5,
      loop: true,
      bones: {
        rightUpperArm: {
          rotation_z: [[0, -0.2], [0.25, -0.8], [0.5, -0.2], [0.75, -0.8], [1.0, -0.2], [1.25, -0.8], [1.5, -0.2]]
        },
        rightLowerArm: {
          rotation_z: [[0, 0], [0.25, -0.3], [0.5, 0], [0.75, -0.3], [1.0, 0], [1.25, -0.3], [1.5, 0]]
        },
        leftUpperArm: {
          rotation_z: [[0, 0.1], [1.5, 0.1]]
        }
      }
    }
  },
  {
    name: 'advanced_dancing',
    description: 'Dynamic dance moves with full body (11-segment)',
    duration: 2.0,
    is_looping: true,
    animation_data: {
      name: 'advanced_dancing',
      duration: 2.0,
      loop: true,
      bones: {
        leftUpperArm: {
          rotation_z: [[0, 0.2], [0.25, 0.8], [0.5, 0.2], [0.75, -0.5], [1.0, 0.2], [1.25, 0.8], [1.5, 0.2], [1.75, -0.3], [2.0, 0.2]]
        },
        leftLowerArm: {
          rotation_z: [[0, 0.1], [0.25, 0.3], [0.5, 0.1], [0.75, -0.2], [1.0, 0.1], [1.25, 0.3], [1.5, 0.1], [1.75, -0.1], [2.0, 0.1]]
        },
        rightUpperArm: {
          rotation_z: [[0, -0.2], [0.25, -0.8], [0.5, -0.2], [0.75, 0.5], [1.0, -0.2], [1.25, -0.8], [1.5, -0.2], [1.75, 0.3], [2.0, -0.2]]
        },
        rightLowerArm: {
          rotation_z: [[0, -0.1], [0.25, -0.3], [0.5, -0.1], [0.75, 0.2], [1.0, -0.1], [1.25, -0.3], [1.5, -0.1], [1.75, 0.1], [2.0, -0.1]]
        },
        leftUpperLeg: {
          rotation_z: [[0, -0.1], [0.5, 0.3], [1.0, -0.2], [1.5, 0.4], [2.0, -0.1]]
        },
        leftLowerLeg: {
          rotation_z: [[0, 0.05], [0.5, -0.1], [1.0, 0.05], [1.5, -0.15], [2.0, 0.05]]
        },
        rightUpperLeg: {
          rotation_z: [[0, 0.1], [0.5, -0.3], [1.0, 0.2], [1.5, -0.4], [2.0, 0.1]]
        },
        rightLowerLeg: {
          rotation_z: [[0, -0.05], [0.5, 0.1], [1.0, -0.05], [1.5, 0.15], [2.0, -0.05]]
        },
        torso: {
          position_y: [[0, 0], [0.5, 0.03], [1.0, 0], [1.5, -0.02], [2.0, 0]],
          rotation_z: [[0, 0], [0.5, 0.05], [1.0, 0], [1.5, -0.05], [2.0, 0]]
        }
      }
    }
  },
  {
    name: 'advanced_punching',
    description: 'Powerful punch with full arm extension (11-segment)',
    duration: 0.5,
    is_looping: false,
    animation_data: {
      name: 'advanced_punching',
      duration: 0.5,
      loop: false,
      bones: {
        rightUpperArm: {
          rotation_z: [[0, -0.2], [0.1, -1.2], [0.2, -0.8], [0.3, 0.1], [0.5, -0.2]],
          position_x: [[0, 0.48], [0.15, 1.0], [0.3, 0.48], [0.5, 0.48]]
        },
        rightLowerArm: {
          rotation_z: [[0, 0], [0.1, -0.5], [0.2, -0.3], [0.3, 0.2], [0.5, 0]]
        },
        torso: {
          rotation_z: [[0, 0], [0.1, 0.15], [0.2, 0], [0.5, 0]]
        }
      }
    }
  },
  {
    name: 'advanced_kicking',
    description: 'Roundhouse kick (11-segment)',
    duration: 0.6,
    is_looping: false,
    animation_data: {
      name: 'advanced_kicking',
      duration: 0.6,
      loop: false,
      bones: {
        rightUpperLeg: {
          rotation_z: [[0, 0.1], [0.2, -0.5], [0.3, -1.2], [0.4, -0.5], [0.6, 0.1]],
          position_x: [[0, 0.38], [0.3, 0.8], [0.4, 0.6], [0.6, 0.38]]
        },
        rightLowerLeg: {
          rotation_z: [[0, 0], [0.2, 0.3], [0.3, 0.6], [0.4, 0.2], [0.6, 0]]
        },
        torso: {
          rotation_z: [[0, 0], [0.2, -0.1], [0.4, -0.2], [0.6, 0]]
        }
      }
    }
  }
];

async function seed() {
  try {
    console.log('🌱 Starting database seeding...');
    
    // Disable FK checks (IMPORTANT)
    await sequelize.query("SET FOREIGN_KEY_CHECKS = 0");

    // Sync database (drops + recreates tables)
    await sequelize.sync({ force: true });

    // Re-enable FK checks
    await sequelize.query("SET FOREIGN_KEY_CHECKS = 1");

    console.log('✅ Database synced');
    
    // Create system user (ID 1)
    const systemUser = await User.create({
      username: 'system',
      email: 'system@stickfigure.studio',
      // password_hash: await bcrypt.hash('system123', 10)
      password_hash: 'system123'
    });
    console.log('✅ System user created');
    
    // Create demo user (ID 2)
    const demoUser = await User.create({
      username: 'demo',
      email: 'demo@example.com',
      // password_hash: await bcrypt.hash('demo123', 10)
      password_hash: 'demo123'
    });
    console.log('✅ Demo user created (ID: 2)');
    console.log('');
    
    console.log('📦 Seeding Classic Motions (6-bone character):');
    console.log('---------------------------------------------');
    
    // Insert Classic motions
    for (const motion of CLASSIC_MOTIONS) {
      await Motion.create({
        user_id: systemUser.id,
        name: motion.name,
        description: motion.description,
        type: 'prebuilt',
        duration: motion.duration,
        is_looping: motion.is_looping,
        animation_data: motion.animation_data,
        is_public: true,
        tags: ['classic', motion.name.split('_')[1], 'prebuilt']
      });
      console.log(`  ✅ ${motion.name} - ${motion.description}`);
    }
    
    console.log('');
    console.log('📦 Seeding Advanced Motions (11-segment character):');
    console.log('--------------------------------------------------');
    
    // Insert Advanced motions
    for (const motion of ADVANCED_MOTIONS) {
      await Motion.create({
        user_id: systemUser.id,
        name: motion.name,
        description: motion.description,
        type: 'prebuilt',
        duration: motion.duration,
        is_looping: motion.is_looping,
        animation_data: motion.animation_data,
        is_public: true,
        tags: ['advanced', motion.name.split('_')[1], 'prebuilt']
      });
      console.log(`  ✅ ${motion.name} - ${motion.description}`);
    }
    
    console.log('');
    console.log('✨ Seeding Complete!');
    console.log('=================================');
    console.log('📊 Statistics:');
    console.log(`   👤 Users: 2 (system, demo)`);
    console.log(`   🎬 Classic Motions: ${CLASSIC_MOTIONS.length}`);
    console.log(`   🎭 Advanced Motions: ${ADVANCED_MOTIONS.length}`);
    console.log(`   📦 Total Motions: ${CLASSIC_MOTIONS.length + ADVANCED_MOTIONS.length}`);
    console.log('');
    console.log('🔐 Demo Credentials:');
    console.log('   Email: demo@example.com');
    console.log('   Password: demo123');
    console.log('');
    console.log('🎯 Motion Types Available:');
    console.log('   CLASSIC (6 bones): idle, walking, running, jumping, waving, dancing, punching, sitting');
    console.log('   ADVANCED (11 bones): idle, walking, running, jumping, waving, dancing, punching, kicking');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
}

seed();
