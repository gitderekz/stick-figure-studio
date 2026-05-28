const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');
const sequelize = require('./config/database');
const authRoutes = require('./routes/auth');
const motionRoutes = require('./routes/motions');
const exportRoutes = require('./routes/exports');

const multer = require('multer');
const fs = require('fs');
const { authenticateToken } = require('./middleware/auth');
const Motion = require('./models/Motion');
const ExportJob = require('./models/ExportJob');
const { Op } = require('sequelize');

dotenv.config();

const app = express();

// Ensure exports directory exists
const exportsDir = path.join(__dirname, 'public', 'exports');
if (!fs.existsSync(exportsDir)) {
  fs.mkdirSync(exportsDir, { recursive: true });
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static('public'));

// Serve exports directory statically
app.use('/exports', express.static(path.join(__dirname, 'public', 'exports')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/motions', motionRoutes);
app.use('/api/export', exportRoutes);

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
    await sequelize.sync({ /*alter: true*/ });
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



// ------------------------------------------------
// const express = require('express');
// const cors = require('cors');
// const mysql = require('mysql2/promise');
// const dotenv = require('dotenv');
// const bcrypt = require('bcryptjs');
// const jwt = require('jsonwebtoken');
// const path = require('path');

// dotenv.config();

// const app = express();

// // Middleware
// app.use(cors());
// app.use(express.json({ limit: '50mb' }));
// app.use(express.static('public'));

// // Database connection pool
// const pool = mysql.createPool({
//     host: process.env.DB_HOST,
//     user: process.env.DB_USER,
//     password: process.env.DB_PASSWORD,
//     database: process.env.DB_NAME,
//     waitForConnections: true,
//     connectionLimit: 10,
//     queueLimit: 0
// });

// // Test database connection
// async function testConnection() {
//     try {
//         const connection = await pool.getConnection();
//         console.log('✅ MySQL connected successfully');
//         connection.release();
//     } catch (err) {
//         console.error('❌ MySQL connection failed:', err.message);
//         process.exit(1);
//     }
// }
// testConnection();

// // ============ AUTH MIDDLEWARE ============
// const authenticateToken = (req, res, next) => {
//     const authHeader = req.headers['authorization'];
//     const token = authHeader && authHeader.split(' ')[1];
    
//     if (!token) {
//         return res.status(401).json({ error: 'Access token required' });
//     }
    
//     jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
//         if (err) return res.status(403).json({ error: 'Invalid or expired token' });
//         req.user = user;
//         next();
//     });
// };

// // ============ AUTH ROUTES ============
// app.post('/api/auth/register', async (req, res) => {
//     try {
//         const { username, email, password } = req.body;
        
//         // Check if user exists
//         const [existing] = await pool.query(
//             'SELECT id FROM users WHERE email = ? OR username = ?',
//             [email, username]
//         );
        
//         if (existing.length > 0) {
//             return res.status(400).json({ error: 'User already exists' });
//         }
        
//         // Hash password
//         const hashedPassword = await bcrypt.hash(password, 10);
        
//         // Create user
//         const [result] = await pool.query(
//             'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
//             [username, email, hashedPassword]
//         );
        
//         // Generate token
//         const token = jwt.sign(
//             { id: result.insertId, username, email },
//             process.env.JWT_SECRET,
//             { expiresIn: '7d' }
//         );
        
//         res.json({ token, user: { id: result.insertId, username, email } });
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Server error' });
//     }
// });

// app.post('/api/auth/login', async (req, res) => {
//     try {
//         const { email, password } = req.body;
        
//         const [users] = await pool.query(
//             'SELECT id, username, email, password_hash FROM users WHERE email = ?',
//             [email]
//         );
        
//         if (users.length === 0) {
//             return res.status(401).json({ error: 'Invalid credentials' });
//         }
        
//         const user = users[0];
//         const validPassword = await bcrypt.compare(password, user.password_hash);
        
//         if (!validPassword) {
//             return res.status(401).json({ error: 'Invalid credentials' });
//         }
        
//         const token = jwt.sign(
//             { id: user.id, username: user.username, email: user.email },
//             process.env.JWT_SECRET,
//             { expiresIn: '7d' }
//         );
        
//         res.json({
//             token,
//             user: { id: user.id, username: user.username, email: user.email }
//         });
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Server error' });
//     }
// });

// // ============ MOTIONS CRUD ============
// // Get all motions (public + user's private)
// app.get('/api/motions', authenticateToken, async (req, res) => {
//     try {
//         const [motions] = await pool.query(
//             `SELECT m.*, u.username as author_name 
//              FROM motions m
//              JOIN users u ON m.user_id = u.id
//              WHERE m.is_public = TRUE OR m.user_id = ?
//              ORDER BY m.created_at DESC`,
//             [req.user.id]
//         );
        
//         res.json(motions);
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Failed to fetch motions' });
//     }
// });

// // Get single motion
// app.get('/api/motions/:id', authenticateToken, async (req, res) => {
//     try {
//         const [motions] = await pool.query(
//             `SELECT m.*, u.username as author_name 
//              FROM motions m
//              JOIN users u ON m.user_id = u.id
//              WHERE m.id = ? AND (m.is_public = TRUE OR m.user_id = ?)`,
//             [req.params.id, req.user.id]
//         );
        
//         if (motions.length === 0) {
//             return res.status(404).json({ error: 'Motion not found' });
//         }
        
//         // Increment usage count
//         await pool.query(
//             'UPDATE motions SET usage_count = usage_count + 1 WHERE id = ?',
//             [req.params.id]
//         );
        
//         res.json(motions[0]);
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Failed to fetch motion' });
//     }
// });

// // Create custom motion
// app.post('/api/motions', authenticateToken, async (req, res) => {
//     try {
//         const { name, description, duration, is_looping, animation_data, tags, is_public } = req.body;
        
//         const [result] = await pool.query(
//             `INSERT INTO motions 
//              (user_id, name, description, type, duration, is_looping, animation_data, tags, is_public)
//              VALUES (?, ?, ?, 'custom', ?, ?, ?, ?, ?)`,
//             [req.user.id, name, description || null, duration, is_looping, 
//              JSON.stringify(animation_data), JSON.stringify(tags || []), is_public || false]
//         );
        
//         res.json({ id: result.insertId, message: 'Motion saved successfully' });
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Failed to save motion' });
//     }
// });

// // Update motion
// app.put('/api/motions/:id', authenticateToken, async (req, res) => {
//     try {
//         const { name, description, animation_data, tags, is_public } = req.body;
        
//         // Verify ownership
//         const [motions] = await pool.query(
//             'SELECT id FROM motions WHERE id = ? AND user_id = ?',
//             [req.params.id, req.user.id]
//         );
        
//         if (motions.length === 0) {
//             return res.status(403).json({ error: 'Not authorized' });
//         }
        
//         await pool.query(
//             `UPDATE motions 
//              SET name = ?, description = ?, animation_data = ?, tags = ?, is_public = ?, updated_at = NOW()
//              WHERE id = ?`,
//             [name, description, JSON.stringify(animation_data), JSON.stringify(tags || []), is_public, req.params.id]
//         );
        
//         res.json({ message: 'Motion updated successfully' });
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Failed to update motion' });
//     }
// });

// // Delete motion
// app.delete('/api/motions/:id', authenticateToken, async (req, res) => {
//     try {
//         const [result] = await pool.query(
//             'DELETE FROM motions WHERE id = ? AND user_id = ?',
//             [req.params.id, req.user.id]
//         );
        
//         if (result.affectedRows === 0) {
//             return res.status(404).json({ error: 'Motion not found or not authorized' });
//         }
        
//         res.json({ message: 'Motion deleted successfully' });
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Failed to delete motion' });
//     }
// });

// // ============ EXPORT JOB ROUTES (Server-side) ============
// app.post('/api/export', authenticateToken, async (req, res) => {
//     try {
//         const { motion_id, format, options } = req.body;
        
//         const [result] = await pool.query(
//             `INSERT INTO export_jobs (user_id, motion_id, format, status, export_options)
//              VALUES (?, ?, ?, 'pending', ?)`,
//             [req.user.id, motion_id, format, JSON.stringify(options || {})]
//         );
        
//         // Start async export process (simplified - you'd implement actual rendering)
//         processExportJob(result.insertId);
        
//         res.json({ job_id: result.insertId, message: 'Export started' });
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Failed to create export job' });
//     }
// });

// app.get('/api/export/:job_id', authenticateToken, async (req, res) => {
//     try {
//         const [jobs] = await pool.query(
//             'SELECT * FROM export_jobs WHERE id = ? AND user_id = ?',
//             [req.params.job_id, req.user.id]
//         );
        
//         if (jobs.length === 0) {
//             return res.status(404).json({ error: 'Job not found' });
//         }
        
//         res.json(jobs[0]);
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Failed to fetch job status' });
//     }
// });

// async function processExportJob(jobId) {
//     // This is a placeholder - actual implementation would:
//     // 1. Get motion data
//     // 2. Launch headless browser
//     // 3. Render animation frames
//     // 4. Use FFmpeg to encode video
//     // 5. Save file and update database
    
//     console.log(`Processing export job ${jobId}...`);
    
//     // Simulate processing
//     setTimeout(async () => {
//         await pool.query(
//             'UPDATE export_jobs SET status = ? WHERE id = ?',
//             ['completed', jobId]
//         );
//         console.log(`Export job ${jobId} completed`);
//     }, 5000);
// }

// // ============ PRE-BUILT MOTIONS ============
// app.get('/api/prebuilt-motions', async (req, res) => {
//     try {
//         const [motions] = await pool.query(
//             'SELECT * FROM motions WHERE type = "prebuilt" ORDER BY id'
//         );
//         res.json(motions);
//     } catch (error) {
//         console.error(error);
//         res.status(500).json({ error: 'Failed to fetch pre-built motions' });
//     }
// });

// const PORT = process.env.PORT || 5000;
// app.listen(PORT, () => {
//     console.log(`🚀 Server running on port ${PORT}`);
// });