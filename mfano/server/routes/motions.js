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
