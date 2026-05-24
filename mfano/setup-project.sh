#!/bin/bash

# Complete Project Structure Setup Script
# Run this once to create all missing files and folders

echo "🚀 Setting up Stick Figure Studio complete structure..."

# Create backend missing directories
mkdir -p server/routes
mkdir -p server/models
mkdir -p server/utils
mkdir -p server/middleware
mkdir -p server/seeders
mkdir -p server/config
mkdir -p server/migrations

# Create frontend missing directories
mkdir -p client/src/components/Canvas3D
mkdir -p client/src/components/AnimationTimeline
mkdir -p client/src/components/MotionLibrary
mkdir -p client/src/components/ExportPanel
mkdir -p client/src/components/Auth
mkdir -p client/src/components/MotionEditor
mkdir -p client/src/stores
mkdir -p client/src/utils/exporters
mkdir -p client/src/hooks
mkdir -p client/src/services
mkdir -p client/public/ffmpeg

echo "✅ Directory structure created!"

# Create configuration files
cat > server/config/database.js << 'EOF'
const { Sequelize } = require('sequelize');
require('dotenv').config();

const sequelize = new Sequelize(
  process.env.DB_NAME || 'stick_figure_studio',
  process.env.DB_USER || 'root',
  process.env.DB_PASSWORD || 'yourpassword',
  {
    host: process.env.DB_HOST || 'localhost',
    dialect: 'mysql',
    logging: false,
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
);

module.exports = sequelize;
EOF

# Create User Model
cat > server/models/User.js << 'EOF'
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const bcrypt = require('bcryptjs');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  username: {
    type: DataTypes.STRING(50),
    unique: true,
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(100),
    unique: true,
    allowNull: false,
    validate: {
      isEmail: true
    }
  },
  password_hash: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  created_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  updated_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'users',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  hooks: {
    beforeCreate: async (user) => {
      if (user.password_hash) {
        user.password_hash = await bcrypt.hash(user.password_hash, 10);
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password_hash')) {
        user.password_hash = await bcrypt.hash(user.password_hash, 10);
      }
    }
  }
});

User.prototype.validatePassword = async function(password) {
  return bcrypt.compare(password, this.password_hash);
};

module.exports = User;
EOF

# Create Motion Model
cat > server/models/Motion.js << 'EOF'
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');

const Motion = sequelize.define('Motion', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  type: {
    type: DataTypes.ENUM('prebuilt', 'custom', 'forked'),
    defaultValue: 'custom'
  },
  duration: {
    type: DataTypes.FLOAT,
    allowNull: false
  },
  is_looping: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  animation_data: {
    type: DataTypes.JSON,
    allowNull: false
  },
  thumbnail_url: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  tags: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  usage_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  is_public: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  parent_motion_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'motions',
      key: 'id'
    }
  },
  created_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  updated_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'motions',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

// Associations
Motion.belongsTo(User, { foreignKey: 'user_id', as: 'author' });
User.hasMany(Motion, { foreignKey: 'user_id' });
Motion.belongsTo(Motion, { foreignKey: 'parent_motion_id', as: 'parent' });

module.exports = Motion;
EOF

# Create ExportJob Model
cat > server/models/ExportJob.js << 'EOF'
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Motion = require('./Motion');

const ExportJob = sequelize.define('ExportJob', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  motion_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'motions',
      key: 'id'
    }
  },
  status: {
    type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed'),
    defaultValue: 'pending'
  },
  format: {
    type: DataTypes.ENUM('mp4', 'webm', 'gif'),
    allowNull: false
  },
  output_url: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  error_message: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  export_options: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  created_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  completed_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'export_jobs',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: false
});

ExportJob.belongsTo(User, { foreignKey: 'user_id' });
ExportJob.belongsTo(Motion, { foreignKey: 'motion_id' });

module.exports = ExportJob;
EOF

# Create Seeder with proper user first
cat > server/seeders/seed.js << 'EOF'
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
    
    // Sync database
    await sequelize.sync({ force: true });
    console.log('✅ Database synced');
    
    // Create system user (ID 1)
    const systemUser = await User.create({
      username: 'system',
      email: 'system@stickfigure.studio',
      password_hash: await bcrypt.hash('system123', 10)
    });
    console.log('✅ System user created');
    
    // Create demo user (ID 2)
    const demoUser = await User.create({
      username: 'demo',
      email: 'demo@example.com',
      password_hash: await bcrypt.hash('demo123', 10)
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
EOF

# Create Auth Middleware
cat > server/middleware/auth.js << 'EOF'
const jwt = require('jsonwebtoken');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }
  
  jwt.verify(token, process.env.JWT_SECRET || 'your_secret_key', (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
};

module.exports = { authenticateToken };
EOF

# Create Auth Routes
cat > server/routes/auth.js << 'EOF'
const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    
    const existingUser = await User.findOne({
      where: {
        [require('sequelize').Op.or]: [{ email }, { username }]
      }
    });
    
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }
    
    const user = await User.create({
      username,
      email,
      password_hash: password
    });
    
    const token = jwt.sign(
      { id: user.id, username: user.username, email: user.email },
      process.env.JWT_SECRET || 'your_secret_key',
      { expiresIn: '7d' }
    );
    
    res.json({
      token,
      user: { id: user.id, username: user.username, email: user.email }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const user = await User.findOne({ where: { email } });
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const isValid = await user.validatePassword(password);
    
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const token = jwt.sign(
      { id: user.id, username: user.username, email: user.email },
      process.env.JWT_SECRET || 'your_secret_key',
      { expiresIn: '7d' }
    );
    
    res.json({
      token,
      user: { id: user.id, username: user.username, email: user.email }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
EOF

# Create Motions Routes
cat > server/routes/motions.js << 'EOF'
const express = require('express');
const { Op } = require('sequelize');
const Motion = require('../models/Motion');
const User = require('../models/User');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();

// Get all motions (public + user's private)
router.get('/', authenticateToken, async (req, res) => {
  try {
    const motions = await Motion.findAll({
      where: {
        [Op.or]: [
          { is_public: true },
          { user_id: req.user.id }
        ]
      },
      include: [{
        model: User,
        as: 'author',
        attributes: ['id', 'username']
      }],
      order: [['created_at', 'DESC']]
    });
    
    res.json(motions);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch motions' });
  }
});

// Get pre-built motions only
router.get('/prebuilt', async (req, res) => {
  try {
    const motions = await Motion.findAll({
      where: { type: 'prebuilt', is_public: true },
      include: [{
        model: User,
        as: 'author',
        attributes: ['username']
      }],
      order: [['id', 'ASC']]
    });
    
    res.json(motions);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch pre-built motions' });
  }
});

// Get single motion
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const motion = await Motion.findOne({
      where: {
        id: req.params.id,
        [Op.or]: [
          { is_public: true },
          { user_id: req.user.id }
        ]
      },
      include: [{
        model: User,
        as: 'author',
        attributes: ['username']
      }]
    });
    
    if (!motion) {
      return res.status(404).json({ error: 'Motion not found' });
    }
    
    // Increment usage count
    await motion.increment('usage_count');
    
    res.json(motion);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch motion' });
  }
});

// Create custom motion
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { name, description, duration, is_looping, animation_data, tags, is_public } = req.body;
    
    const motion = await Motion.create({
      user_id: req.user.id,
      name,
      description,
      type: 'custom',
      duration,
      is_looping,
      animation_data,
      tags: tags || [],
      is_public: is_public || false
    });
    
    res.json({ id: motion.id, message: 'Motion saved successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to save motion' });
  }
});

// Update motion
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const motion = await Motion.findOne({
      where: { id: req.params.id, user_id: req.user.id }
    });
    
    if (!motion) {
      return res.status(403).json({ error: 'Not authorized' });
    }
    
    await motion.update(req.body);
    
    res.json({ message: 'Motion updated successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to update motion' });
  }
});

// Delete motion
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const result = await Motion.destroy({
      where: { id: req.params.id, user_id: req.user.id }
    });
    
    if (result === 0) {
      return res.status(404).json({ error: 'Motion not found or not authorized' });
    }
    
    res.json({ message: 'Motion deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete motion' });
  }
});

module.exports = router;
EOF

# Create updated server.js with Sequelize
cat > server/server.js << 'EOF'
const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');
const sequelize = require('./config/database');
const authRoutes = require('./routes/auth');
const motionRoutes = require('./routes/motions');

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/motions', motionRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

const PORT = process.env.PORT || 5000;

// Database connection and server start
async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connection established');
    
    // Sync models (but don't force - we'll run seed separately)
    await sequelize.sync({ alter: true });
    console.log('✅ Models synchronized');
    
    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📍 http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('❌ Unable to start server:', error);
    process.exit(1);
  }
}

startServer();
EOF

# Create frontend auth components
cat > client/src/components/Auth/LoginForm.jsx << 'EOF'
import React, { useState } from 'react';
import axios from 'axios';

export function LoginForm({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const endpoint = isLogin ? '/auth/login' : '/auth/register';
      const payload = isLogin ? { email, password } : { username, email, password };
      
      const response = await axios.post(`http://localhost:5000/api${endpoint}`, payload);
      
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      
      onLogin(response.data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-8 w-96">
        <h2 className="text-2xl font-bold mb-6">{isLogin ? 'Login' : 'Register'}</h2>
        
        {error && (
          <div className="bg-red-600 text-white p-3 rounded-lg mb-4 text-sm">
            {error}
          </div>
        )}
        
        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          )}
          
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
          
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
          
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-semibold disabled:opacity-50"
          >
            {loading ? 'Processing...' : (isLogin ? 'Login' : 'Register')}
          </button>
        </form>
        
        <p className="mt-4 text-center text-sm text-gray-400">
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-blue-400 hover:underline"
          >
            {isLogin ? 'Register' : 'Login'}
          </button>
        </p>
        
        {!isLogin && (
          <p className="mt-2 text-center text-xs text-gray-500">
            Demo credentials: demo@example.com / demo123
          </p>
        )}
      </div>
    </div>
  );
}
EOF

# Create package.json scripts update
cat > server/package.json << 'EOF'
{
  "name": "stick-figure-studio-server",
  "version": "1.0.0",
  "description": "Backend for Stick Figure Animation Studio",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js",
    "seed": "node seeders/seed.js",
    "seed:reset": "node seeders/seed.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "mysql2": "^3.6.0",
    "sequelize": "^6.32.1",
    "dotenv": "^16.3.1",
    "bcryptjs": "^2.4.3",
    "jsonwebtoken": "^9.0.2",
    "multer": "^1.4.5-lts.1"
  },
  "devDependencies": {
    "nodemon": "^3.0.1"
  }
}
EOF

# Create docker-compose for MySQL
cat > docker-compose.yml << 'EOF'
version: '3.8'

services:
  mysql:
    image: mysql:8
    container_name: stick-figure-mysql
    restart: unless-stopped
    environment:
      MYSQL_ROOT_PASSWORD: yourpassword
      MYSQL_DATABASE: stick_figure_studio
      MYSQL_USER: stickuser
      MYSQL_PASSWORD: stickpass123
    ports:
      - "3306:3306"
    volumes:
      - mysql_data:/var/lib/mysql
    command: --default-authentication-plugin=mysql_native_password

  phpmyadmin:
    image: phpmyadmin/phpmyadmin
    container_name: stick-figure-phpmyadmin
    restart: unless-stopped
    environment:
      PMA_HOST: mysql
      PMA_PORT: 3306
      PMA_ARBITRARY: 1
    ports:
      - "8080:80"
    depends_on:
      - mysql

volumes:
  mysql_data:
EOF

# Create environment example
cat > .env.example << 'EOF'
# Database
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=yourpassword
DB_NAME=stick_figure_studio

# Server
PORT=5000

# Security
JWT_SECRET=your_super_secret_key_change_this_in_production
EOF

# Create setup instructions
cat > SETUP.md << 'EOF'
# Stick Figure Studio - Setup Instructions

## Quick Start

### 1. Run the setup script
```bash
chmod +x setup-project.sh
./setup-project.sh