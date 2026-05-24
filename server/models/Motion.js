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
    allowNull: false,
    defaultValue: 2.0
  },
  is_looping: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  animation_data: {
    type: DataTypes.JSON,
    allowNull: false,
    defaultValue: {
      bones: {},
      duration: 2.0,
      loop: true
    }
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
