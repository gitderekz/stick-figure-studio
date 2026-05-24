const express = require('express');
const { Op } = require('sequelize');
const Motion = require('../models/Motion');
const ExportJob = require('../models/ExportJob');
const User = require('../models/User');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const exportsDir = path.join(__dirname, '../exports');

if (!fs.existsSync(exportsDir)) {
  fs.mkdirSync(exportsDir, { recursive: true });
}

module.exports = router;


// Create export job
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { motion_id, format, options } = req.body;
    console.log('motion_id,format,options => ',motion_id,format,options);
    
    
    // Verify motion exists and user has access
    const motion = await Motion.findOne({
      where: {
        id: motion_id,
        [Op.or]: [
          { is_public: true },
          { user_id: req.user.id }
        ]
      }
    });
    
    if (!motion) {
      return res.status(404).json({ error: 'Motion not found' });
    }
    
    const job = await ExportJob.create({
      user_id: req.user.id,
      motion_id: motion_id,
      format: format,
      status: 'pending',
      export_options: options || {}
    });
    
    // Start async processing
    processExportJob(job.id);
    
    res.json({ job_id: job.id, message: 'Export started' });
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get all user exports
router.get('/list', authenticateToken, async (req, res) => {
  try {
    const exports = await ExportJob.findAll({
      where: { user_id: req.user.id },
      include: [{
        model: Motion,
        as: 'Motion',
        attributes: ['name']
      }],
      order: [['created_at', 'DESC']]
    });
    
    res.json(exports);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch exports' });
  }
});

// Download export file
router.get('/download/:job_id', authenticateToken, async (req, res) => {
  try {
    const job = await ExportJob.findOne({
      where: {
        id: req.params.job_id,
        user_id: req.user.id,
        status: 'completed'
      }
    });
    
    if (!job || !job.output_url) {
      return res.status(404).json({ error: 'Export not found' });
    }
    
    const filePath = path.join(__dirname, 'public', job.output_url);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    res.download(filePath);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to download file' });
  }
});

// Get job status
router.get('/:job_id', authenticateToken, async (req, res) => {
  try {
    const job = await ExportJob.findOne({
      where: {
        id: req.params.job_id,
        user_id: req.user.id
      }
    });
    
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    res.json(job);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch job status' });
  }
});

async function processExportJob1(jobId) {
  // Simulate export processing
  setTimeout(async () => {
    try {
      await ExportJob.update(
        { 
          status: 'completed',
          output_url: `/exports/job_${jobId}.mp4`,
          completed_at: new Date()
        },
        { where: { id: jobId } }
      );
    } catch (error) {
      await ExportJob.update(
        { 
          status: 'failed',
          error_message: error.message
        },
        { where: { id: jobId } }
      );
    }
  }, 5000);
}

async function processExportJob(jobId) {
  try {
    // Get job details
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });
    
    if (!job) return;
    
    // Update status to processing
    await job.update({ status: 'processing' });
    
    // Generate unique filename
    const filename = `export_${jobId}_${Date.now()}.${job.format}`;
    const filePath = path.join(exportsDir, filename);
    const relativePath = `exports/${filename}`;
    
    // Simulate video generation (replace with actual rendering)
    // In production, you'd use FFmpeg or headless browser to render the animation
    await generateMockVideo(filePath, job.format);
    
    // Update job with file path
    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date()
    });
    
    console.log(`✅ Export job ${jobId} completed: ${relativePath}`);
  } catch (error) {
    console.error(`❌ Export job ${jobId} failed:`, error);
    await ExportJob.update(
      { 
        status: 'failed',
        error_message: error.message
      },
      { where: { id: jobId } }
    );
  }
}

async function generateMockVideo(filePath, format) {
  // For demo, create a simple text file
  // In production, replace with actual video generation
  const content = `Mock video file for demo purposes.\nFormat: ${format}\nCreated: ${new Date().toISOString()}`;
  fs.writeFileSync(filePath, content);
  
  // Simulate processing time
  await new Promise(resolve => setTimeout(resolve, 2000));
}


module.exports = router;
