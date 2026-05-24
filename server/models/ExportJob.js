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
