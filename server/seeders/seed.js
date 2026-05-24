const sequelize = require('../config/database');
const User = require('../models/User');
const Motion = require('../models/Motion');
const bcrypt = require('bcryptjs');

const PREBUILT_MOTIONS = [
  {
    name: 'idle',
    description: 'Standing idle animation with subtle breathing',
    duration: 2.0,
    is_looping: true,
    animation_data: {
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
        },
        left_leg: {
          rotation_z: [[0, 0], [1, 0.02], [2, 0]]
        },
        right_leg: {
          rotation_z: [[0, 0], [1, -0.02], [2, 0]]
        }
      }
    }
  },
  {
    name: 'walking',
    description: 'Casual walking cycle',
    duration: 1.2,
    is_looping: true,
    animation_data: {
      bones: {
        left_arm: {
          rotation_z: [[0, 0.3], [0.3, -0.4], [0.6, 0.3], [0.9, 0.6], [1.2, 0.3]]
        },
        right_arm: {
          rotation_z: [[0, -0.3], [0.3, 0.4], [0.6, -0.3], [0.9, -0.6], [1.2, -0.3]]
        },
        left_leg: {
          rotation_z: [[0, -0.2], [0.3, 0.5], [0.6, -0.2], [0.9, -0.5], [1.2, -0.2]]
        },
        right_leg: {
          rotation_z: [[0, 0.2], [0.3, -0.5], [0.6, 0.2], [0.9, 0.5], [1.2, 0.2]]
        },
        torso: {
          position_y: [[0, 0], [0.3, -0.03], [0.6, 0], [0.9, 0.03], [1.2, 0]]
        }
      }
    }
  },
  {
    name: 'running',
    description: 'Fast running cycle',
    duration: 0.8,
    is_looping: true,
    animation_data: {
      bones: {
        left_arm: {
          rotation_z: [[0, 0.6], [0.2, -0.8], [0.4, 0.6], [0.6, 0.9], [0.8, 0.6]]
        },
        right_arm: {
          rotation_z: [[0, -0.6], [0.2, 0.8], [0.4, -0.6], [0.6, -0.9], [0.8, -0.6]]
        },
        left_leg: {
          rotation_z: [[0, -0.5], [0.2, 0.9], [0.4, -0.5], [0.6, -0.8], [0.8, -0.5]]
        },
        right_leg: {
          rotation_z: [[0, 0.5], [0.2, -0.9], [0.4, 0.5], [0.6, 0.8], [0.8, 0.5]]
        },
        torso: {
          position_y: [[0, 0], [0.2, -0.05], [0.4, 0], [0.6, 0.06], [0.8, 0]]
        }
      }
    }
  },
  {
    name: 'jumping',
    description: 'Single jump animation',
    duration: 0.8,
    is_looping: false,
    animation_data: {
      bones: {
        left_arm: {
          rotation_z: [[0, 0.2], [0.2, 0.8], [0.4, 0.2], [0.6, -0.3], [0.8, 0.2]]
        },
        right_arm: {
          rotation_z: [[0, -0.2], [0.2, -0.8], [0.4, -0.2], [0.6, 0.3], [0.8, -0.2]]
        },
        left_leg: {
          rotation_z: [[0, -0.1], [0.2, -0.6], [0.4, -0.1], [0.6, 0.4], [0.8, -0.1]]
        },
        right_leg: {
          rotation_z: [[0, 0.1], [0.2, 0.6], [0.4, 0.1], [0.6, -0.4], [0.8, 0.1]]
        },
        torso: {
          position_y: [[0, 0], [0.2, 0.4], [0.4, 0], [0.6, -0.2], [0.8, 0]]
        }
      }
    }
  },
  {
    name: 'waving',
    description: 'Waving hand gesture',
    duration: 1.0,
    is_looping: false,
    animation_data: {
      bones: {
        right_arm: {
          rotation_z: [[0, -0.3], [0.15, -0.8], [0.3, -0.3], [0.45, -0.8], [0.6, -0.3], [0.75, -0.8], [1.0, -0.3]]
        },
        left_arm: {
          rotation_z: [[0, 0.1], [1.0, 0.1]]
        }
      }
    }
  },
  {
    name: 'dancing',
    description: 'Happy dance moves',
    duration: 2.0,
    is_looping: true,
    animation_data: {
      bones: {
        left_arm: {
          rotation_z: [[0, 0.2], [0.25, 0.8], [0.5, 0.2], [0.75, -0.5], [1.0, 0.2], [1.25, 0.8], [1.5, 0.2], [1.75, -0.3], [2.0, 0.2]]
        },
        right_arm: {
          rotation_z: [[0, -0.2], [0.25, -0.8], [0.5, -0.2], [0.75, 0.5], [1.0, -0.2], [1.25, -0.8], [1.5, -0.2], [1.75, 0.3], [2.0, -0.2]]
        },
        left_leg: {
          rotation_z: [[0, -0.1], [0.5, 0.3], [1.0, -0.2], [1.5, 0.4], [2.0, -0.1]]
        },
        right_leg: {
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
    name: 'punching',
    description: 'Quick punch attack',
    duration: 0.5,
    is_looping: false,
    animation_data: {
      bones: {
        right_arm: {
          rotation_z: [[0, -0.2], [0.1, -1.2], [0.2, -0.8], [0.3, 0.1], [0.5, -0.2]],
          position_x: [[0, 0.7], [0.15, 1.2], [0.3, 0.7], [0.5, 0.7]]
        },
        torso: {
          rotation_z: [[0, 0], [0.1, 0.1], [0.2, 0], [0.5, 0]]
        }
      }
    }
  },
  {
    name: 'sitting',
    description: 'Sit down on ground',
    duration: 1.5,
    is_looping: false,
    animation_data: {
      bones: {
        left_leg: {
          rotation_z: [[0, -0.1], [0.5, 0.8], [1.0, 0.9], [1.5, 0.9]]
        },
        right_leg: {
          rotation_z: [[0, 0.1], [0.5, -0.8], [1.0, -0.9], [1.5, -0.9]]
        },
        torso: {
          position_y: [[0, 0], [0.5, -0.5], [1.0, -0.8], [1.5, -0.8]]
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
    console.log('✅ Demo user created');
    
    // Insert pre-built motions
    for (const motion of PREBUILT_MOTIONS) {
      await Motion.create({
        user_id: systemUser.id,
        name: motion.name,
        description: motion.description,
        type: 'prebuilt',
        duration: motion.duration,
        is_looping: motion.is_looping,
        animation_data: motion.animation_data,
        is_public: true,
        tags: [motion.name, 'prebuilt']
      });
      console.log(`  ✅ Added motion: ${motion.name}`);
    }
    
    console.log(`\n✨ Seeding complete!`);
    console.log(`📊 Statistics:`);
    console.log(`   - Users: 2 (system, demo)`);
    console.log(`   - Pre-built motions: ${PREBUILT_MOTIONS.length}`);
    console.log(`\n🔐 Demo credentials:`);
    console.log(`   Email: demo@example.com`);
    console.log(`   Password: demo123`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
}

seed();
