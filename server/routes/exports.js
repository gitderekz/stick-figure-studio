// const express = require('express');
// const { Op } = require('sequelize');
// const Motion = require('../models/Motion');
// const ExportJob = require('../models/ExportJob');
// const User = require('../models/User');
// const { authenticateToken } = require('../middleware/auth');
// const router = express.Router();
// const puppeteer = require('puppeteer');
// const ffmpeg = require('fluent-ffmpeg');
// const path = require('path');
// const fs = require('fs');

// // Set FFmpeg path (adjust based on your system)
// ffmpeg.setFfmpegPath('/usr/bin/ffmpeg');

// const exportsDir = path.join(__dirname, '../exports');
// const framesDir = path.join(__dirname, 'temp_frames');

// // Ensure directories exist
// if (!fs.existsSync(exportsDir)) {
//   fs.mkdirSync(exportsDir, { recursive: true });
// }
// if (!fs.existsSync(framesDir)) {
//   fs.mkdirSync(framesDir, { recursive: true });
// }

// // ============================================================
// // Generate HTML with deterministic frame rendering
// // ============================================================
// function generateRenderHTML(motionData, duration, format) {
//   return `
// <!DOCTYPE html>
// <html>
// <head>
//   <style>
//     body { margin: 0; overflow: hidden; background: #1a1a2e; }
//     canvas { display: block; }
//     .info {
//       position: absolute;
//       bottom: 10px;
//       left: 10px;
//       color: white;
//       font-family: monospace;
//       font-size: 12px;
//       background: rgba(0,0,0,0.5);
//       padding: 5px;
//       border-radius: 5px;
//     }
//   </style>
// </head>
// <body>
//   <div class="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
//   <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
//   <script>
//     // ============================================================
//     // PROPORTIONS (Matches MotionEditor exactly)
//     // ============================================================
//     const H = 0.5;
//     const PROPORTIONS = {
//       hipsY: 1.25 * H,
//       shouldersY: 1.25 * H + 1.25 * H * 0.7,
//       torsoLength: 1.25 * H,
//       upperArmLength: 0.625 * H,
//       lowerArmLength: 0.625 * H,
//       upperLegLength: 0.625 * H,
//       lowerLegLength: 0.625 * H,
//       footLength: 0.125 * H,
//       shoulderWidth: 0.1 * H,
//       hipWidth: 0.2 * H,
//       armThickness: 0.05 * H,
//       legThickness: 0.06 * H,
//       torsoThickness: 0.06 * H,
//       headRadius: 0.25 * H,
//       jointRadius: 0.05 * H,
//     };
    
//     // ============================================================
//     // SETUP SCENE
//     // ============================================================
//     const scene = new THREE.Scene();
//     scene.background = new THREE.Color(0x1a1a2e);
    
//     const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
//     camera.position.set(3, 2, 5);
//     camera.lookAt(0, 1, 0);
    
//     const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
//     renderer.setSize(1920, 1080);
//     renderer.setPixelRatio(1);
//     document.body.appendChild(renderer.domElement);
    
//     // Lighting
//     const ambientLight = new THREE.AmbientLight(0x404060);
//     scene.add(ambientLight);
//     const mainLight = new THREE.DirectionalLight(0xffffff, 1);
//     mainLight.position.set(5, 10, 7);
//     scene.add(mainLight);
//     const fillLight = new THREE.PointLight(0x4466cc, 0.3);
//     fillLight.position.set(-2, 3, 4);
//     scene.add(fillLight);
    
//     // Grid helper
//     const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
//     gridHelper.position.y = -0.5;
//     scene.add(gridHelper);
    
//     // ============================================================
//     // MOTION DATA
//     // ============================================================
//     const motionData = ${JSON.stringify(motionData)};
//     const duration = ${duration};
    
//     // ============================================================
//     // HELPER: Sample keyframes (linear interpolation)
//     // ============================================================
//     function sampleKeyframes(keyframes, time) {
//       if (!keyframes || keyframes.length === 0) return 0;
//       if (keyframes.length === 1) return keyframes[0][1];
      
//       let prev = keyframes[0];
//       let next = keyframes[keyframes.length - 1];
      
//       for (let i = 0; i < keyframes.length - 1; i++) {
//         if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
//           prev = keyframes[i];
//           next = keyframes[i + 1];
//           break;
//         }
//       }
      
//       if (prev[0] === next[0]) return prev[1];
//       const t = (time - prev[0]) / (next[0] - prev[0]);
//       return prev[1] + t * (next[1] - prev[1]);
//     }
    
//     // ============================================================
//     // HELPER: Get joint rotation at specific time
//     // ============================================================
//     function getJointRotation(jointName, axis, time) {
//       const joint = motionData.joints?.[jointName];
//       if (!joint || !joint[axis]) return 0;
//       return sampleKeyframes(joint[axis], time);
//     }
    
//     // ============================================================
//     // HELPER: Get root position
//     // ============================================================
//     function getRootPosition(time) {
//       if (!motionData.rootPosition) return { x: 0, z: 0 };
//       return {
//         x: sampleKeyframes(motionData.rootPosition.x, time),
//         z: sampleKeyframes(motionData.rootPosition.z, time)
//       };
//     }
    
//     // ============================================================
//     // STORE OBJECTS FOR CLEANUP
//     // ============================================================
//     let currentMeshes = [];
    
//     function clearMeshes() {
//       currentMeshes.forEach(mesh => {
//         if (mesh.parent) scene.remove(mesh);
//       });
//       currentMeshes = [];
//     }
    
//     // ============================================================
//     // HELPER: Create cylinder between two points
//     // ============================================================
//     function createCylinderBetween(p1, p2, radius, color) {
//       const start = new THREE.Vector3(p1.x, p1.y, p1.z);
//       const end = new THREE.Vector3(p2.x, p2.y, p2.z);
//       const direction = new THREE.Vector3().subVectors(end, start);
//       const length = direction.length();
      
//       if (length < 0.01) return null;
      
//       const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
//       const quaternion = new THREE.Quaternion().setFromUnitVectors(
//         new THREE.Vector3(0, 1, 0),
//         direction.clone().normalize()
//       );
      
//       const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
//       const material = new THREE.MeshStandardMaterial({ color: color });
//       const cylinder = new THREE.Mesh(geometry, material);
//       cylinder.position.copy(center);
//       cylinder.quaternion.copy(quaternion);
      
//       return cylinder;
//     }
    
//     // ============================================================
//     // MAIN RENDER FUNCTION
//     // ============================================================
//     let lastRenderedTime = -1;
    
//     function renderStickFigure(time) {
//       // Skip if time hasn't changed significantly
//       if (Math.abs(time - lastRenderedTime) < 0.0001 && lastRenderedTime !== -1) return;
//       lastRenderedTime = time;
      
//       clearMeshes();
      
//       // Get root position
//       const rootPos = getRootPosition(time);
//       const rootX = rootPos.x;
//       const rootZ = rootPos.z;
      
//       // Get all joint rotations at this time
//       const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
//       const leftElbowZ = getJointRotation('leftElbow', 'z', time);
//       const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
//       const rightElbowZ = getJointRotation('rightElbow', 'z', time);
//       const leftHipZ = getJointRotation('leftHip', 'z', time);
//       const leftKneeZ = getJointRotation('leftKnee', 'z', time);
//       const rightHipZ = getJointRotation('rightHip', 'z', time);
//       const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
//       // Accumulated angles (parent + child)
//       const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
//       const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
//       const leftKneeAccumulated = leftHipZ + leftKneeZ;
//       const rightKneeAccumulated = rightHipZ + rightKneeZ;
      
//       // TORSO
//       const torsoBottom = { x: rootX, y: PROPORTIONS.hipsY, z: rootZ };
//       const torsoTop = { x: rootX, y: torsoBottom.y + PROPORTIONS.torsoLength, z: rootZ };
//       const torso = createCylinderBetween(torsoTop, torsoBottom, PROPORTIONS.torsoThickness, 0xffaa44);
//       if (torso) { scene.add(torso); currentMeshes.push(torso); }
      
//       // HEAD
//       const headCenter = { x: rootX, y: torsoTop.y + PROPORTIONS.headRadius, z: rootZ };
//       const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
//       const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
//       const head = new THREE.Mesh(headGeo, headMat);
//       head.position.set(headCenter.x, headCenter.y, headCenter.z);
//       scene.add(head);
//       currentMeshes.push(head);
      
//       // Eyes
//       const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
//       const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
//       leftEye.position.set(rootX - 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
//       scene.add(leftEye);
//       currentMeshes.push(leftEye);
      
//       const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
//       rightEye.position.set(rootX + 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
//       scene.add(rightEye);
//       currentMeshes.push(rightEye);
      
//       const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
//       const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
//       leftPupil.position.set(rootX - 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
//       scene.add(leftPupil);
//       currentMeshes.push(leftPupil);
      
//       const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
//       rightPupil.position.set(rootX + 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
//       scene.add(rightPupil);
//       currentMeshes.push(rightPupil);
      
//       // LEFT ARM
//       const leftShoulderPos = { x: rootX - PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
//       const leftElbowPos = {
//         x: leftShoulderPos.x - Math.sin(leftShoulderZ) * PROPORTIONS.upperArmLength,
//         y: leftShoulderPos.y - Math.cos(leftShoulderZ) * PROPORTIONS.upperArmLength,
//         z: leftShoulderPos.z
//       };
//       const leftWristPos = {
//         x: leftElbowPos.x - Math.sin(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
//         y: leftElbowPos.y - Math.cos(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
//         z: leftElbowPos.z
//       };
      
//       const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0xffaa44);
//       if (leftUpperArm) { scene.add(leftUpperArm); currentMeshes.push(leftUpperArm); }
      
//       const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
//       if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
      
//       // RIGHT ARM
//       const rightShoulderPos = { x: rootX + PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
//       const rightElbowPos = {
//         x: rightShoulderPos.x + Math.sin(rightShoulderZ) * PROPORTIONS.upperArmLength,
//         y: rightShoulderPos.y - Math.cos(rightShoulderZ) * PROPORTIONS.upperArmLength,
//         z: rightShoulderPos.z
//       };
//       const rightWristPos = {
//         x: rightElbowPos.x + Math.sin(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
//         y: rightElbowPos.y - Math.cos(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
//         z: rightElbowPos.z
//       };
      
//       const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0xffaa44);
//       if (rightUpperArm) { scene.add(rightUpperArm); currentMeshes.push(rightUpperArm); }
      
//       const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
//       if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
      
//       // LEFT LEG
//       const leftHipPos = { x: rootX - PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
//       const leftKneePos = {
//         x: leftHipPos.x - Math.sin(leftHipZ) * PROPORTIONS.upperLegLength,
//         y: leftHipPos.y - Math.cos(leftHipZ) * PROPORTIONS.upperLegLength,
//         z: leftHipPos.z
//       };
//       const leftAnklePos = {
//         x: leftKneePos.x - Math.sin(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
//         y: leftKneePos.y - Math.cos(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
//         z: leftKneePos.z
//       };
//       const leftToePos = {
//         x: leftAnklePos.x,
//         y: leftAnklePos.y - PROPORTIONS.footLength,
//         z: leftAnklePos.z + 0.05
//       };
      
//       const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0xffaa44);
//       if (leftUpperLeg) { scene.add(leftUpperLeg); currentMeshes.push(leftUpperLeg); }
      
//       const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
//       if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
      
//       const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
//       if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
      
//       // RIGHT LEG
//       const rightHipPos = { x: rootX + PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
//       const rightKneePos = {
//         x: rightHipPos.x + Math.sin(rightHipZ) * PROPORTIONS.upperLegLength,
//         y: rightHipPos.y - Math.cos(rightHipZ) * PROPORTIONS.upperLegLength,
//         z: rightHipPos.z
//       };
//       const rightAnklePos = {
//         x: rightKneePos.x + Math.sin(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
//         y: rightKneePos.y - Math.cos(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
//         z: rightKneePos.z
//       };
//       const rightToePos = {
//         x: rightAnklePos.x,
//         y: rightAnklePos.y - PROPORTIONS.footLength,
//         z: rightAnklePos.z + 0.05
//       };
      
//       const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0xffaa44);
//       if (rightUpperLeg) { scene.add(rightUpperLeg); currentMeshes.push(rightUpperLeg); }
      
//       const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
//       if (rightLowerLeg) { scene.add(rightLowerLeg); currentMeshes.push(rightLowerLeg); }
      
//       const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
//       if (rightFoot) { scene.add(rightFoot); currentMeshes.push(rightFoot); }
      
//       // Joint spheres
//       const jointMat = new THREE.MeshStandardMaterial({ color: 0xff8888 });
//       const jointGeo = new THREE.SphereGeometry(PROPORTIONS.jointRadius, 16, 16);
      
//       const jointPositions = [
//         leftShoulderPos, rightShoulderPos,
//         leftElbowPos, rightElbowPos,
//         leftHipPos, rightHipPos,
//         leftKneePos, rightKneePos,
//         leftAnklePos, rightAnklePos
//       ];
      
//       jointPositions.forEach(pos => {
//         const sphere = new THREE.Mesh(jointGeo, jointMat);
//         sphere.position.set(pos.x, pos.y, pos.z);
//         scene.add(sphere);
//         currentMeshes.push(sphere);
//       });
//     }
    
//     // ============================================================
//     // DETERMINISTIC FRAME RENDERING (NO animation loop)
//     // ============================================================
//     let currentTime = 0;
    
//     function renderFrame() {
//       // Reset flag BEFORE rendering to ensure proper waiting
//       window.frameRendered = false;
      
//       renderStickFigure(currentTime);
//       renderer.render(scene, camera);
      
//       // Set flag AFTER render completes
//       window.frameRendered = true;
//     }
    
//     // Single function to render at specific time
//     window.renderAtTime = (t) => {
//       currentTime = t;
//       renderFrame();
//     };
    
//     // Initial render
//     window.renderAtTime(0);
    
//     // Signal that renderer is ready
//     window.rendererReady = true;
    
//     console.log('Renderer ready, waiting for frame requests...');
//   </script>
// </body>
// </html>
//   `;
// }

// // ============================================================
// // Process Export Job with Proper Frame Sync
// // ============================================================
// async function processExportJob(jobId) {
//   let browser = null;
  
//   try {
//     const job = await ExportJob.findByPk(jobId, {
//       include: [{ model: Motion, as: 'Motion' }]
//     });

//     if (!job) return;

//     await job.update({ status: 'processing' });

//     const motionData = job.Motion.animation_data;
//     const duration = motionData.duration || 2.0;
//     const format = job.format;
//     const fps = 30;
//     const totalFrames = Math.ceil(duration * fps);

//     // Generate HTML
//     const htmlContent = generateRenderHTML(motionData, duration, format);
//     const htmlPath = path.join(framesDir, `render_${jobId}.html`);
//     fs.writeFileSync(htmlPath, htmlContent);

//     // Launch Puppeteer
//     browser = await puppeteer.launch({
//       executablePath: '/usr/bin/chromium-browser',
//       headless: true,
//       args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
//     });

//     const page = await browser.newPage();
//     await page.setViewport({ width: 1920, height: 1080 });
//     await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0' });

//     // Wait for renderer to be ready
//     await page.waitForFunction('window.rendererReady === true', { timeout: 10000 });

//     // Capture frames with proper synchronization
//     const frames = [];
    
//     for (let i = 0; i <= totalFrames; i++) {
//       const time = (i / totalFrames) * duration;
      
//       // CRITICAL FIX: Reset flag BEFORE rendering, then wait for it
//       await page.evaluate((t) => {
//         window.frameRendered = false;
//         window.renderAtTime(t);
//       }, time);
      
//       // Wait for this specific frame to complete rendering
//       await page.waitForFunction('window.frameRendered === true', { timeout: 5000 });
      
//       // Capture screenshot
//       const screenshot = await page.screenshot({ type: 'png' });
//       const framePath = path.join(framesDir, `frame_${jobId}_${i.toString().padStart(4, '0')}.png`);
//       fs.writeFileSync(framePath, screenshot);
//       frames.push(framePath);
      
//       // Log progress
//       if (i % 30 === 0 || i === totalFrames) {
//         console.log(`📸 Captured frame ${i}/${totalFrames} at time ${time.toFixed(3)}s`);
//       }
//     }

//     // Generate video using FFmpeg
//     const outputFilename = `export_${jobId}_${Date.now()}.${format}`;
//     const outputPath = path.join(exportsDir, outputFilename);
//     const relativePath = `/exports/${outputFilename}`;

//     await new Promise((resolve, reject) => {
//       const command = ffmpeg()
//         .input(path.join(framesDir, `frame_${jobId}_%04d.png`))
//         .inputFPS(fps);
      
//       if (format === 'mp4') {
//         command.outputOptions([
//           '-c:v libx264',
//           '-pix_fmt yuv420p',
//           '-preset medium',
//           '-crf 23',
//           '-movflags +faststart'
//         ]);
//       } else if (format === 'webm') {
//         command.outputOptions([
//           '-c:v libvpx-vp9',
//           '-pix_fmt yuv420p',
//           '-crf 30',
//           '-b:v 0',
//           '-deadline realtime'
//         ]);
//       } else if (format === 'gif') {
//         command
//           .inputFPS(15)
//           .outputOptions([
//             '-vf fps=15,scale=854:-1:flags=lanczos',
//             '-c:v gif',
//             '-loop 0'
//           ]);
//       }
      
//       command
//         .output(outputPath)
//         .on('end', resolve)
//         .on('error', reject)
//         .run();
//     });

//     // Cleanup frames
//     frames.forEach(frame => {
//       try { fs.unlinkSync(frame); } catch(e) {}
//     });
//     try { fs.unlinkSync(htmlPath); } catch(e) {}

//     await job.update({
//       status: 'completed',
//       output_url: relativePath,
//       completed_at: new Date()
//     });

//     console.log(`✅ Export job ${jobId} completed: ${relativePath}`);

//   } catch (error) {
//     console.error(`❌ Export job ${jobId} failed:`, error);
//     await ExportJob.update(
//       { status: 'failed', error_message: error.message },
//       { where: { id: jobId } }
//     );
//   } finally {
//     if (browser) await browser.close();
//   }
// }

// // ============================================================
// // Routes
// // ============================================================

// // Create export job
// router.post('/', authenticateToken, async (req, res) => {
//   try {
//     const { motion_id, format, options } = req.body;
    
//     const motion = await Motion.findOne({
//       where: {
//         id: motion_id,
//         [Op.or]: [
//           { is_public: true },
//           { user_id: req.user.id }
//         ]
//       }
//     });
    
//     if (!motion) {
//       return res.status(404).json({ error: 'Motion not found' });
//     }
    
//     const job = await ExportJob.create({
//       user_id: req.user.id,
//       motion_id: motion_id,
//       format: format,
//       status: 'pending',
//       export_options: options || {}
//     });
    
//     // Start async processing
//     processExportJob(job.id);
    
//     res.json({ job_id: job.id, message: 'Export started' });
//   } catch (error) {
//     console.error('Export error:', error);
//     res.status(500).json({ error: error.message });
//   }
// });

// // Get all user exports
// router.get('/list', authenticateToken, async (req, res) => {
//   try {
//     const exports = await ExportJob.findAll({
//       where: { user_id: req.user.id },
//       include: [{
//         model: Motion,
//         as: 'Motion',
//         attributes: ['name']
//       }],
//       order: [['created_at', 'DESC']]
//     });
    
//     res.json(exports);
//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ error: 'Failed to fetch exports' });
//   }
// });

// // Download export file
// router.get('/download/:job_id', authenticateToken, async (req, res) => {
//   try {
//     const job = await ExportJob.findOne({
//       where: {
//         id: req.params.job_id,
//         user_id: req.user.id,
//         status: 'completed'
//       }
//     });
    
//     if (!job || !job.output_url) {
//       return res.status(404).json({ error: 'Export not found' });
//     }
    
//     const filePath = path.join(exportsDir, path.basename(job.output_url));
//     if (!fs.existsSync(filePath)) {
//       return res.status(404).json({ error: 'File not found' });
//     }
    
//     res.download(filePath);
//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ error: 'Failed to download file' });
//   }
// });

// // Get job status
// router.get('/:job_id', authenticateToken, async (req, res) => {
//   try {
//     const job = await ExportJob.findOne({
//       where: {
//         id: req.params.job_id,
//         user_id: req.user.id
//       }
//     });
    
//     if (!job) {
//       return res.status(404).json({ error: 'Job not found' });
//     }
    
//     res.json(job);
//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ error: 'Failed to fetch job status' });
//   }
// });

// module.exports = router;








const express = require('express');
const { Op } = require('sequelize');
const Motion = require('../models/Motion');
const ExportJob = require('../models/ExportJob');
const User = require('../models/User');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();
const puppeteer = require('puppeteer');
const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');

// Set FFmpeg path (adjust based on your system)
// For Ubuntu: /usr/bin/ffmpeg
// For Mac: /usr/local/bin/ffmpeg
ffmpeg.setFfmpegPath('/usr/bin/ffmpeg');

const exportsDir = path.join(__dirname, '../exports');
const framesDir = path.join(__dirname, 'temp_frames');

// Ensure directories exist
if (!fs.existsSync(exportsDir)) {
  fs.mkdirSync(exportsDir, { recursive: true });
}
if (!fs.existsSync(framesDir)) {
  fs.mkdirSync(framesDir, { recursive: true });
}

// ============================================================
// Helper: Generate Render HTML with FULL stick figure
// ============================================================
function generateRenderHTML1(motionData, duration, format) {
  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; overflow: hidden; background: #1a1a2e; }
    canvas { display: block; }
    .info {
      position: absolute;
      bottom: 10px;
      left: 10px;
      color: white;
      font-family: monospace;
      font-size: 12px;
      background: rgba(0,0,0,0.5);
      padding: 5px;
      border-radius: 5px;
    }
  </style>
</head>
<body>
  <div class="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    // Setup scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    scene.background = new THREE.Color(0x1a1a2e);
    
    const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
    camera.position.set(3, 2, 5);
    camera.lookAt(0, 1, 0);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1920, 1080);
    renderer.setPixelRatio(1);
    document.body.appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 7);
    scene.add(mainLight);
    const fillLight = new THREE.PointLight(0x4466cc, 0.3);
    fillLight.position.set(-2, 3, 4);
    scene.add(fillLight);
    const backLight = new THREE.PointLight(0xffaa66, 0.2);
    backLight.position.set(0, 2, -3);
    scene.add(backLight);
    
    // Grid helper
    const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
    gridHelper.position.y = -1.5;
    scene.add(gridHelper);
    
    // Motion data
    const motionData = ${JSON.stringify(motionData)};
    const duration = ${duration};
    const fps = 30;
    let frameCount = 0;
    const totalFrames = Math.ceil(duration * fps);
    
    // Helper: sample keyframes
    function sampleKeyframes(keyframes, time) {
      if (!keyframes || keyframes.length === 0) return 0;
      if (keyframes.length === 1) return keyframes[0][1];
      
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
          prev = keyframes[i];
          next = keyframes[i + 1];
          break;
        }
      }
      
      if (prev[0] === next[0]) return prev[1];
      const t = (time - prev[0]) / (next[0] - prev[0]);
      return prev[1] + t * (next[1] - prev[1]);
    }
    
    // Get joint angle
    function getJointAngle(jointName, axis, time) {
      const joint = motionData.joints?.[jointName];
      if (!joint || !joint[axis]) return 0;
      return sampleKeyframes(joint[axis], time);
    }
    
    // Render full stick figure
    function renderStickFigure(time) {
      // Clear previous meshes (keep lights and grid)
      const toRemove = scene.children.filter(child => 
        !child.isLight && child !== gridHelper && !child.isGridHelper
      );
      toRemove.forEach(child => scene.remove(child));
      
      // Get root position
      let rootX = 0, rootZ = 0;
      if (motionData.rootPosition) {
        rootX = sampleKeyframes(motionData.rootPosition.x, time);
        rootZ = sampleKeyframes(motionData.rootPosition.z, time);
      }
      
      // ===== TORSO =====
      const torsoGroup = new THREE.Group();
      const torsoGeo = new THREE.CylinderGeometry(0.13, 0.11, 1.0, 8);
      const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
      const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
      torsoMesh.position.y = 0.5;
      torsoGroup.add(torsoMesh);
      torsoGroup.position.set(rootX, 0.3, rootZ);
      scene.add(torsoGroup);
      
      // ===== HEAD =====
      const headGroup = new THREE.Group();
      const headGeo = new THREE.SphereGeometry(0.32, 32, 32);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
      const headMesh = new THREE.Mesh(headGeo, headMat);
      headMesh.position.y = 0.5;
      headGroup.add(headMesh);
      headGroup.position.set(rootX, 1.3, rootZ);
      scene.add(headGroup);
      
      // ===== LEFT ARM =====
      const leftShoulderAngle = getJointAngle('leftShoulder', 'z', time);
      const leftElbowAngle = getJointAngle('leftElbow', 'z', time);
      
      const leftShoulderPos = { x: rootX - 0.48, y: 1.05, z: rootZ };
      const leftElbowPos = {
        x: leftShoulderPos.x - Math.sin(leftShoulderAngle) * 0.45,
        y: leftShoulderPos.y - Math.cos(leftShoulderAngle) * 0.45,
        z: leftShoulderPos.z
      };
      const leftWristPos = {
        x: leftElbowPos.x - Math.sin(leftShoulderAngle + leftElbowAngle) * 0.4,
        y: leftElbowPos.y - Math.cos(leftShoulderAngle + leftElbowAngle) * 0.4,
        z: leftElbowPos.z
      };
      
      // Left upper arm
      const leftUpperDir = new THREE.Vector3().subVectors(
        new THREE.Vector3(leftElbowPos.x, leftElbowPos.y, leftElbowPos.z),
        new THREE.Vector3(leftShoulderPos.x, leftShoulderPos.y, leftShoulderPos.z)
      );
      const leftUpperLen = leftUpperDir.length();
      if (leftUpperLen > 0.01) {
        const leftUpperCenter = new THREE.Vector3().addVectors(
          new THREE.Vector3(leftShoulderPos.x, leftShoulderPos.y, leftShoulderPos.z),
          new THREE.Vector3(leftElbowPos.x, leftElbowPos.y, leftElbowPos.z)
        ).multiplyScalar(0.5);
        const leftUpperQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          leftUpperDir.clone().normalize()
        );
        const leftUpperCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, leftUpperLen, 8),
          new THREE.MeshStandardMaterial({ color: 0xffaa44 })
        );
        leftUpperCyl.position.copy(leftUpperCenter);
        leftUpperCyl.quaternion.copy(leftUpperQuat);
        scene.add(leftUpperCyl);
      }
      
      // Left lower arm
      const leftLowerDir = new THREE.Vector3().subVectors(
        new THREE.Vector3(leftWristPos.x, leftWristPos.y, leftWristPos.z),
        new THREE.Vector3(leftElbowPos.x, leftElbowPos.y, leftElbowPos.z)
      );
      const leftLowerLen = leftLowerDir.length();
      if (leftLowerLen > 0.01) {
        const leftLowerCenter = new THREE.Vector3().addVectors(
          new THREE.Vector3(leftElbowPos.x, leftElbowPos.y, leftElbowPos.z),
          new THREE.Vector3(leftWristPos.x, leftWristPos.y, leftWristPos.z)
        ).multiplyScalar(0.5);
        const leftLowerQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          leftLowerDir.clone().normalize()
        );
        const leftLowerCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, leftLowerLen, 8),
          new THREE.MeshStandardMaterial({ color: 0xff9944 })
        );
        leftLowerCyl.position.copy(leftLowerCenter);
        leftLowerCyl.quaternion.copy(leftLowerQuat);
        scene.add(leftLowerCyl);
      }
      
      // ===== RIGHT ARM =====
      const rightShoulderAngle = getJointAngle('rightShoulder', 'z', time);
      const rightElbowAngle = getJointAngle('rightElbow', 'z', time);
      
      const rightShoulderPos = { x: rootX + 0.48, y: 1.05, z: rootZ };
      const rightElbowPos = {
        x: rightShoulderPos.x + Math.sin(rightShoulderAngle) * 0.45,
        y: rightShoulderPos.y - Math.cos(rightShoulderAngle) * 0.45,
        z: rightShoulderPos.z
      };
      const rightWristPos = {
        x: rightElbowPos.x + Math.sin(rightShoulderAngle + rightElbowAngle) * 0.4,
        y: rightElbowPos.y - Math.cos(rightShoulderAngle + rightElbowAngle) * 0.4,
        z: rightElbowPos.z
      };
      
      // Right upper arm
      const rightUpperDir = new THREE.Vector3().subVectors(
        new THREE.Vector3(rightElbowPos.x, rightElbowPos.y, rightElbowPos.z),
        new THREE.Vector3(rightShoulderPos.x, rightShoulderPos.y, rightShoulderPos.z)
      );
      const rightUpperLen = rightUpperDir.length();
      if (rightUpperLen > 0.01) {
        const rightUpperCenter = new THREE.Vector3().addVectors(
          new THREE.Vector3(rightShoulderPos.x, rightShoulderPos.y, rightShoulderPos.z),
          new THREE.Vector3(rightElbowPos.x, rightElbowPos.y, rightElbowPos.z)
        ).multiplyScalar(0.5);
        const rightUpperQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          rightUpperDir.clone().normalize()
        );
        const rightUpperCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, rightUpperLen, 8),
          new THREE.MeshStandardMaterial({ color: 0xffaa44 })
        );
        rightUpperCyl.position.copy(rightUpperCenter);
        rightUpperCyl.quaternion.copy(rightUpperQuat);
        scene.add(rightUpperCyl);
      }
      
      // Right lower arm
      const rightLowerDir = new THREE.Vector3().subVectors(
        new THREE.Vector3(rightWristPos.x, rightWristPos.y, rightWristPos.z),
        new THREE.Vector3(rightElbowPos.x, rightElbowPos.y, rightElbowPos.z)
      );
      const rightLowerLen = rightLowerDir.length();
      if (rightLowerLen > 0.01) {
        const rightLowerCenter = new THREE.Vector3().addVectors(
          new THREE.Vector3(rightElbowPos.x, rightElbowPos.y, rightElbowPos.z),
          new THREE.Vector3(rightWristPos.x, rightWristPos.y, rightWristPos.z)
        ).multiplyScalar(0.5);
        const rightLowerQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          rightLowerDir.clone().normalize()
        );
        const rightLowerCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, rightLowerLen, 8),
          new THREE.MeshStandardMaterial({ color: 0xff9944 })
        );
        rightLowerCyl.position.copy(rightLowerCenter);
        rightLowerCyl.quaternion.copy(rightLowerQuat);
        scene.add(rightLowerCyl);
      }
      
      // ===== LEFT LEG =====
      const leftHipAngle = getJointAngle('leftHip', 'z', time);
      const leftKneeAngle = getJointAngle('leftKnee', 'z', time);
      
      const leftHipPos = { x: rootX - 0.38, y: 0.3, z: rootZ };
      const leftKneePos = {
        x: leftHipPos.x - Math.sin(leftHipAngle) * 0.45,
        y: leftHipPos.y - Math.cos(leftHipAngle) * 0.45,
        z: leftHipPos.z
      };
      const leftAnklePos = {
        x: leftKneePos.x - Math.sin(leftHipAngle + leftKneeAngle) * 0.4,
        y: leftKneePos.y - Math.cos(leftHipAngle + leftKneeAngle) * 0.4,
        z: leftKneePos.z
      };
      
      // Left upper leg
      const leftUpperLegDir = new THREE.Vector3().subVectors(
        new THREE.Vector3(leftKneePos.x, leftKneePos.y, leftKneePos.z),
        new THREE.Vector3(leftHipPos.x, leftHipPos.y, leftHipPos.z)
      );
      const leftUpperLegLen = leftUpperLegDir.length();
      if (leftUpperLegLen > 0.01) {
        const leftUpperLegCenter = new THREE.Vector3().addVectors(
          new THREE.Vector3(leftHipPos.x, leftHipPos.y, leftHipPos.z),
          new THREE.Vector3(leftKneePos.x, leftKneePos.y, leftKneePos.z)
        ).multiplyScalar(0.5);
        const leftUpperLegQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          leftUpperLegDir.clone().normalize()
        );
        const leftUpperLegCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, leftUpperLegLen, 8),
          new THREE.MeshStandardMaterial({ color: 0xffaa44 })
        );
        leftUpperLegCyl.position.copy(leftUpperLegCenter);
        leftUpperLegCyl.quaternion.copy(leftUpperLegQuat);
        scene.add(leftUpperLegCyl);
      }
      
      // Left lower leg
      const leftLowerLegDir = new THREE.Vector3().subVectors(
        new THREE.Vector3(leftAnklePos.x, leftAnklePos.y, leftAnklePos.z),
        new THREE.Vector3(leftKneePos.x, leftKneePos.y, leftKneePos.z)
      );
      const leftLowerLegLen = leftLowerLegDir.length();
      if (leftLowerLegLen > 0.01) {
        const leftLowerLegCenter = new THREE.Vector3().addVectors(
          new THREE.Vector3(leftKneePos.x, leftKneePos.y, leftKneePos.z),
          new THREE.Vector3(leftAnklePos.x, leftAnklePos.y, leftAnklePos.z)
        ).multiplyScalar(0.5);
        const leftLowerLegQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          leftLowerLegDir.clone().normalize()
        );
        const leftLowerLegCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, leftLowerLegLen, 8),
          new THREE.MeshStandardMaterial({ color: 0xff9944 })
        );
        leftLowerLegCyl.position.copy(leftLowerLegCenter);
        leftLowerLegCyl.quaternion.copy(leftLowerLegQuat);
        scene.add(leftLowerLegCyl);
      }
      
      // ===== RIGHT LEG =====
      const rightHipAngle = getJointAngle('rightHip', 'z', time);
      const rightKneeAngle = getJointAngle('rightKnee', 'z', time);
      
      const rightHipPos = { x: rootX + 0.38, y: 0.3, z: rootZ };
      const rightKneePos = {
        x: rightHipPos.x + Math.sin(rightHipAngle) * 0.45,
        y: rightHipPos.y - Math.cos(rightHipAngle) * 0.45,
        z: rightHipPos.z
      };
      const rightAnklePos = {
        x: rightKneePos.x + Math.sin(rightHipAngle + rightKneeAngle) * 0.4,
        y: rightKneePos.y - Math.cos(rightHipAngle + rightKneeAngle) * 0.4,
        z: rightKneePos.z
      };
      
      // Right upper leg
      const rightUpperLegDir = new THREE.Vector3().subVectors(
        new THREE.Vector3(rightKneePos.x, rightKneePos.y, rightKneePos.z),
        new THREE.Vector3(rightHipPos.x, rightHipPos.y, rightHipPos.z)
      );
      const rightUpperLegLen = rightUpperLegDir.length();
      if (rightUpperLegLen > 0.01) {
        const rightUpperLegCenter = new THREE.Vector3().addVectors(
          new THREE.Vector3(rightHipPos.x, rightHipPos.y, rightHipPos.z),
          new THREE.Vector3(rightKneePos.x, rightKneePos.y, rightKneePos.z)
        ).multiplyScalar(0.5);
        const rightUpperLegQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          rightUpperLegDir.clone().normalize()
        );
        const rightUpperLegCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, rightUpperLegLen, 8),
          new THREE.MeshStandardMaterial({ color: 0xffaa44 })
        );
        rightUpperLegCyl.position.copy(rightUpperLegCenter);
        rightUpperLegCyl.quaternion.copy(rightUpperLegQuat);
        scene.add(rightUpperLegCyl);
      }
      
      // Right lower leg
      const rightLowerLegDir = new THREE.Vector3().subVectors(
        new THREE.Vector3(rightAnklePos.x, rightAnklePos.y, rightAnklePos.z),
        new THREE.Vector3(rightKneePos.x, rightKneePos.y, rightKneePos.z)
      );
      const rightLowerLegLen = rightLowerLegDir.length();
      if (rightLowerLegLen > 0.01) {
        const rightLowerLegCenter = new THREE.Vector3().addVectors(
          new THREE.Vector3(rightKneePos.x, rightKneePos.y, rightKneePos.z),
          new THREE.Vector3(rightAnklePos.x, rightAnklePos.y, rightAnklePos.z)
        ).multiplyScalar(0.5);
        const rightLowerLegQuat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          rightLowerLegDir.clone().normalize()
        );
        const rightLowerLegCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, rightLowerLegLen, 8),
          new THREE.MeshStandardMaterial({ color: 0xff9944 })
        );
        rightLowerLegCyl.position.copy(rightLowerLegCenter);
        rightLowerLegCyl.quaternion.copy(rightLowerLegQuat);
        scene.add(rightLowerLegCyl);
      }
      
      // Joint spheres
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xff8888 });
      const sphereGeo = new THREE.SphereGeometry(0.08, 16, 16);
      
      const leftShoulderSphere = new THREE.Mesh(sphereGeo, jointMat);
      leftShoulderSphere.position.set(leftShoulderPos.x, leftShoulderPos.y, leftShoulderPos.z);
      scene.add(leftShoulderSphere);
      
      const rightShoulderSphere = new THREE.Mesh(sphereGeo, jointMat);
      rightShoulderSphere.position.set(rightShoulderPos.x, rightShoulderPos.y, rightShoulderPos.z);
      scene.add(rightShoulderSphere);
      
      const leftElbowSphere = new THREE.Mesh(sphereGeo, jointMat);
      leftElbowSphere.position.set(leftElbowPos.x, leftElbowPos.y, leftElbowPos.z);
      scene.add(leftElbowSphere);
      
      const rightElbowSphere = new THREE.Mesh(sphereGeo, jointMat);
      rightElbowSphere.position.set(rightElbowPos.x, rightElbowPos.y, rightElbowPos.z);
      scene.add(rightElbowSphere);
      
      const leftHipSphere = new THREE.Mesh(sphereGeo, jointMat);
      leftHipSphere.position.set(leftHipPos.x, leftHipPos.y, leftHipPos.z);
      scene.add(leftHipSphere);
      
      const rightHipSphere = new THREE.Mesh(sphereGeo, jointMat);
      rightHipSphere.position.set(rightHipPos.x, rightHipPos.y, rightHipPos.z);
      scene.add(rightHipSphere);
      
      const leftKneeSphere = new THREE.Mesh(sphereGeo, jointMat);
      leftKneeSphere.position.set(leftKneePos.x, leftKneePos.y, leftKneePos.z);
      scene.add(leftKneeSphere);
      
      const rightKneeSphere = new THREE.Mesh(sphereGeo, jointMat);
      rightKneeSphere.position.set(rightKneePos.x, rightKneePos.y, rightKneePos.z);
      scene.add(rightKneeSphere);
    }
    
    // Animation loop
    let startTime = performance.now() / 1000;
    let frame = 0;
    
    function animate() {
      const now = performance.now() / 1000;
      const elapsed = (now - startTime) % duration;
      renderStickFigure(elapsed);
      renderer.render(scene, camera);
      
      frame++;
      if (frame <= totalFrames) {
        requestAnimationFrame(animate);
      } else {
        window.complete = true;
      }
    }
    
    animate();
  </script>
</body>
</html>
  `;
}
// Generate HTML for rendering animation - FIXED with proper animation
function generateRenderHTML2(motionData, duration, format) {
  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; overflow: hidden; background: #1a1a2e; }
    canvas { display: block; }
    .info {
      position: absolute;
      bottom: 10px;
      left: 10px;
      color: white;
      font-family: monospace;
      font-size: 12px;
      background: rgba(0,0,0,0.5);
      padding: 5px;
      border-radius: 5px;
    }
  </style>
</head>
<body>
  <div class="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    // ============================================================
    // SETUP SCENE
    // ============================================================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    
    const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
    camera.position.set(3, 2, 5);
    camera.lookAt(0, 1, 0);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1920, 1080);
    renderer.setPixelRatio(1);
    document.body.appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 7);
    scene.add(mainLight);
    const fillLight = new THREE.PointLight(0x4466cc, 0.3);
    fillLight.position.set(-2, 3, 4);
    scene.add(fillLight);
    
    // Grid helper
    const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
    gridHelper.position.y = -1.5;
    scene.add(gridHelper);
    
    // ============================================================
    // MOTION DATA
    // ============================================================
    const motionData = ${JSON.stringify(motionData)};
    const duration = ${duration};
    const fps = 30;
    let frameCount = 0;
    const totalFrames = Math.ceil(duration * fps);
    
    // ============================================================
    // HELPER: Sample keyframes at given time
    // ============================================================
    function sampleKeyframes(keyframes, time) {
      if (!keyframes || keyframes.length === 0) return 0;
      if (keyframes.length === 1) return keyframes[0][1];
      
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
          prev = keyframes[i];
          next = keyframes[i + 1];
          break;
        }
      }
      
      if (prev[0] === next[0]) return prev[1];
      const t = (time - prev[0]) / (next[0] - prev[0]);
      return prev[1] + t * (next[1] - prev[1]);
    }
    
    // ============================================================
    // HELPER: Get joint rotation at specific time
    // ============================================================
    function getJointRotation(jointName, axis, time) {
      const joint = motionData.joints?.[jointName];
      if (!joint || !joint[axis]) return 0;
      return sampleKeyframes(joint[axis], time);
    }
    
    // ============================================================
    // HELPER: Get root position at specific time
    // ============================================================
    function getRootPosition(time) {
      if (!motionData.rootPosition) return { x: 0, z: 0 };
      return {
        x: sampleKeyframes(motionData.rootPosition.x, time),
        z: sampleKeyframes(motionData.rootPosition.z, time)
      };
    }
    
    // ============================================================
    // STORE OBJECTS FOR CLEANUP
    // ============================================================
    let currentMeshes = [];
    
    function clearMeshes() {
      currentMeshes.forEach(mesh => {
        if (mesh.parent) scene.remove(mesh);
      });
      currentMeshes = [];
    }
    
    // ============================================================
    // HELPER: Create cylinder between two points
    // ============================================================
    function createCylinderBetween(p1, p2, radius, color) {
      const start = new THREE.Vector3(p1.x, p1.y, p1.z);
      const end = new THREE.Vector3(p2.x, p2.y, p2.z);
      const direction = new THREE.Vector3().subVectors(end, start);
      const length = direction.length();
      
      if (length < 0.01) return null;
      
      const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize()
      );
      
      const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
      const material = new THREE.MeshStandardMaterial({ color: color });
      const cylinder = new THREE.Mesh(geometry, material);
      cylinder.position.copy(center);
      cylinder.quaternion.copy(quaternion);
      
      return cylinder;
    }
    
    // ============================================================
    // MAIN RENDER FUNCTION
    // ============================================================
    function renderStickFigure(time) {
      clearMeshes();
      
      // Get root position
      const rootPos = getRootPosition(time);
      const rootX = rootPos.x;
      const rootZ = rootPos.z;
      
      // ===== Get all joint rotations at this time =====
      const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
      const leftElbowZ = getJointRotation('leftElbow', 'z', time);
      const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
      const rightElbowZ = getJointRotation('rightElbow', 'z', time);
      const leftHipZ = getJointRotation('leftHip', 'z', time);
      const leftKneeZ = getJointRotation('leftKnee', 'z', time);
      const rightHipZ = getJointRotation('rightHip', 'z', time);
      const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
      // Accumulated angles for lower limbs
      const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
      const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
      const leftKneeAccumulated = leftHipZ + leftKneeZ;
      const rightKneeAccumulated = rightHipZ + rightKneeZ;
      
      // ===== TORSO =====
      const torsoTop = { x: rootX, y: 0.9, z: rootZ };
      const torsoBottom = { x: rootX, y: 0.3, z: rootZ };
      const torso = createCylinderBetween(torsoTop, torsoBottom, 0.13, 0xffaa44);
      if (torso) {
        scene.add(torso);
        currentMeshes.push(torso);
      }
      
      // ===== HEAD =====
      const headGeo = new THREE.SphereGeometry(0.32, 32, 32);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(rootX, 1.25, rootZ);
      scene.add(head);
      currentMeshes.push(head);
      
      // Eyes
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      leftEye.position.set(rootX - 0.12, 1.32, rootZ + 0.33);
      scene.add(leftEye);
      currentMeshes.push(leftEye);
      
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      rightEye.position.set(rootX + 0.12, 1.32, rootZ + 0.33);
      scene.add(rightEye);
      currentMeshes.push(rightEye);
      
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
      const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      leftPupil.position.set(rootX - 0.12, 1.31, rootZ + 0.38);
      scene.add(leftPupil);
      currentMeshes.push(leftPupil);
      
      const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      rightPupil.position.set(rootX + 0.12, 1.31, rootZ + 0.38);
      scene.add(rightPupil);
      currentMeshes.push(rightPupil);
      
      // ===== LEFT ARM =====
      const leftShoulder = { x: rootX - 0.48, y: 1.05, z: rootZ };
      const leftElbow = {
        x: leftShoulder.x - Math.sin(leftShoulderZ) * 0.45,
        y: leftShoulder.y - Math.cos(leftShoulderZ) * 0.45,
        z: leftShoulder.z
      };
      const leftWrist = {
        x: leftElbow.x - Math.sin(leftElbowAccumulated) * 0.4,
        y: leftElbow.y - Math.cos(leftElbowAccumulated) * 0.4,
        z: leftElbow.z
      };
      
      const leftUpperArm = createCylinderBetween(leftShoulder, leftElbow, 0.07, 0xffaa44);
      if (leftUpperArm) {
        scene.add(leftUpperArm);
        currentMeshes.push(leftUpperArm);
      }
      
      const leftLowerArm = createCylinderBetween(leftElbow, leftWrist, 0.06, 0xff9944);
      if (leftLowerArm) {
        scene.add(leftLowerArm);
        currentMeshes.push(leftLowerArm);
      }
      
      // ===== RIGHT ARM =====
      const rightShoulder = { x: rootX + 0.48, y: 1.05, z: rootZ };
      const rightElbow = {
        x: rightShoulder.x + Math.sin(rightShoulderZ) * 0.45,
        y: rightShoulder.y - Math.cos(rightShoulderZ) * 0.45,
        z: rightShoulder.z
      };
      const rightWrist = {
        x: rightElbow.x + Math.sin(rightElbowAccumulated) * 0.4,
        y: rightElbow.y - Math.cos(rightElbowAccumulated) * 0.4,
        z: rightElbow.z
      };
      
      const rightUpperArm = createCylinderBetween(rightShoulder, rightElbow, 0.07, 0xffaa44);
      if (rightUpperArm) {
        scene.add(rightUpperArm);
        currentMeshes.push(rightUpperArm);
      }
      
      const rightLowerArm = createCylinderBetween(rightElbow, rightWrist, 0.06, 0xff9944);
      if (rightLowerArm) {
        scene.add(rightLowerArm);
        currentMeshes.push(rightLowerArm);
      }
      
      // ===== LEFT LEG =====
      const leftHip = { x: rootX - 0.38, y: 0.3, z: rootZ };
      const leftKnee = {
        x: leftHip.x - Math.sin(leftHipZ) * 0.45,
        y: leftHip.y - Math.cos(leftHipZ) * 0.45,
        z: leftHip.z
      };
      const leftAnkle = {
        x: leftKnee.x - Math.sin(leftKneeAccumulated) * 0.4,
        y: leftKnee.y - Math.cos(leftKneeAccumulated) * 0.4,
        z: leftKnee.z
      };
      const leftToe = {
        x: leftAnkle.x,
        y: leftAnkle.y - 0.1,
        z: leftAnkle.z + 0.05
      };
      
      const leftUpperLeg = createCylinderBetween(leftHip, leftKnee, 0.08, 0xffaa44);
      if (leftUpperLeg) {
        scene.add(leftUpperLeg);
        currentMeshes.push(leftUpperLeg);
      }
      
      const leftLowerLeg = createCylinderBetween(leftKnee, leftAnkle, 0.07, 0xff9944);
      if (leftLowerLeg) {
        scene.add(leftLowerLeg);
        currentMeshes.push(leftLowerLeg);
      }
      
      const leftFoot = createCylinderBetween(leftAnkle, leftToe, 0.05, 0xff8844);
      if (leftFoot) {
        scene.add(leftFoot);
        currentMeshes.push(leftFoot);
      }
      
      // ===== RIGHT LEG =====
      const rightHip = { x: rootX + 0.38, y: 0.3, z: rootZ };
      const rightKnee = {
        x: rightHip.x + Math.sin(rightHipZ) * 0.45,
        y: rightHip.y - Math.cos(rightHipZ) * 0.45,
        z: rightHip.z
      };
      const rightAnkle = {
        x: rightKnee.x + Math.sin(rightKneeAccumulated) * 0.4,
        y: rightKnee.y - Math.cos(rightKneeAccumulated) * 0.4,
        z: rightKnee.z
      };
      const rightToe = {
        x: rightAnkle.x,
        y: rightAnkle.y - 0.1,
        z: rightAnkle.z + 0.05
      };
      
      const rightUpperLeg = createCylinderBetween(rightHip, rightKnee, 0.08, 0xffaa44);
      if (rightUpperLeg) {
        scene.add(rightUpperLeg);
        currentMeshes.push(rightUpperLeg);
      }
      
      const rightLowerLeg = createCylinderBetween(rightKnee, rightAnkle, 0.07, 0xff9944);
      if (rightLowerLeg) {
        scene.add(rightLowerLeg);
        currentMeshes.push(rightLowerLeg);
      }
      
      const rightFoot = createCylinderBetween(rightAnkle, rightToe, 0.05, 0xff8844);
      if (rightFoot) {
        scene.add(rightFoot);
        currentMeshes.push(rightFoot);
      }
      
      // ===== JOINT SPHERES =====
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xff8888 });
      const smallSphere = new THREE.SphereGeometry(0.08, 16, 16);
      
      const joints = [
        leftShoulder, rightShoulder, leftElbow, rightElbow,
        leftHip, rightHip, leftKnee, rightKnee, leftAnkle, rightAnkle
      ];
      
      joints.forEach(pos => {
        const sphere = new THREE.Mesh(smallSphere, jointMat);
        sphere.position.set(pos.x, pos.y, pos.z);
        scene.add(sphere);
        currentMeshes.push(sphere);
      });
    }
    
    // ============================================================
    // ANIMATION LOOP
    // ============================================================
    let startTime = performance.now() / 1000;
    let frame = 0;
    
    function animate() {
      const now = performance.now() / 1000;
      const elapsed = (now - startTime);
      let animTime = elapsed % duration;
      
      renderStickFigure(animTime);
      renderer.render(scene, camera);
      
      frame++;
      if (frame <= totalFrames) {
        requestAnimationFrame(animate);
      } else {
        window.complete = true;
      }
    }
    
    animate();
  </script>
</body>
</html>
  `;
}
// Generate HTML for rendering animation - MATCHES MOTIONEDITOR EXACTLY
function generateRenderHTML3(motionData, duration, format) {
  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; overflow: hidden; background: #1a1a2e; }
    canvas { display: block; }
    .info {
      position: absolute;
      bottom: 10px;
      left: 10px;
      color: white;
      font-family: monospace;
      font-size: 12px;
      background: rgba(0,0,0,0.5);
      padding: 5px;
      border-radius: 5px;
    }
  </style>
</head>
<body>
  <div class="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    // ============================================================
    // PROPORTIONS (Matches MotionEditor exactly)
    // ============================================================
    const H = 0.5;
    const PROPORTIONS = {
      hipsY: 1.25 * H,
      shouldersY: 1.25 * H + 1.25 * H * 0.7,
      torsoLength: 1.25 * H,
      upperArmLength: 0.625 * H,
      lowerArmLength: 0.625 * H,
      upperLegLength: 0.625 * H,
      lowerLegLength: 0.625 * H,
      footLength: 0.125 * H,
      shoulderWidth: 0.1 * H,
      hipWidth: 0.2 * H,
      armThickness: 0.05 * H,
      legThickness: 0.06 * H,
      torsoThickness: 0.06 * H,
      headRadius: 0.25 * H,
      jointRadius: 0.05 * H,
    };
    
    // ============================================================
    // SETUP SCENE
    // ============================================================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    
    const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
    camera.position.set(3, 2, 5);
    camera.lookAt(0, 1, 0);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1920, 1080);
    renderer.setPixelRatio(1);
    document.body.appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 7);
    scene.add(mainLight);
    const fillLight = new THREE.PointLight(0x4466cc, 0.3);
    fillLight.position.set(-2, 3, 4);
    scene.add(fillLight);
    
    // Grid helper
    const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
    gridHelper.position.y = -0.5;
    scene.add(gridHelper);
    
    // ============================================================
    // MOTION DATA
    // ============================================================
    const motionData = ${JSON.stringify(motionData)};
    const duration = ${duration};
    const fps = 30;
    let frameCount = 0;
    const totalFrames = Math.ceil(duration * fps);
    
    // ============================================================
    // HELPER: Sample keyframes (linear interpolation)
    // ============================================================
    function sampleKeyframes(keyframes, time) {
      if (!keyframes || keyframes.length === 0) return 0;
      if (keyframes.length === 1) return keyframes[0][1];
      
      // Find surrounding keyframes
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
          prev = keyframes[i];
          next = keyframes[i + 1];
          break;
        }
      }
      
      if (prev[0] === next[0]) return prev[1];
      const t = (time - prev[0]) / (next[0] - prev[0]);
      return prev[1] + t * (next[1] - prev[1]);
    }
    
    // ============================================================
    // HELPER: Get joint rotation at specific time
    // ============================================================
    function getJointRotation(jointName, axis, time) {
      const joint = motionData.joints?.[jointName];
      if (!joint || !joint[axis]) return 0;
      return sampleKeyframes(joint[axis], time);
    }
    
    // ============================================================
    // HELPER: Get root position
    // ============================================================
    function getRootPosition(time) {
      if (!motionData.rootPosition) return { x: 0, z: 0 };
      return {
        x: sampleKeyframes(motionData.rootPosition.x, time),
        z: sampleKeyframes(motionData.rootPosition.z, time)
      };
    }
    
    // ============================================================
    // STORE OBJECTS FOR CLEANUP
    // ============================================================
    let currentMeshes = [];
    
    function clearMeshes() {
      currentMeshes.forEach(mesh => {
        if (mesh.parent) scene.remove(mesh);
      });
      currentMeshes = [];
    }
    
    // ============================================================
    // HELPER: Create cylinder between two points
    // ============================================================
    function createCylinderBetween(p1, p2, radius, color) {
      const start = new THREE.Vector3(p1.x, p1.y, p1.z);
      const end = new THREE.Vector3(p2.x, p2.y, p2.z);
      const direction = new THREE.Vector3().subVectors(end, start);
      const length = direction.length();
      
      if (length < 0.01) return null;
      
      const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize()
      );
      
      const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
      const material = new THREE.MeshStandardMaterial({ color: color });
      const cylinder = new THREE.Mesh(geometry, material);
      cylinder.position.copy(center);
      cylinder.quaternion.copy(quaternion);
      
      return cylinder;
    }
    
    // ============================================================
    // MAIN RENDER FUNCTION (Matches MotionEditor exactly)
    // ============================================================
    function renderStickFigure(time) {
      clearMeshes();
      
      // Get root position
      const rootPos = getRootPosition(time);
      const rootX = rootPos.x;
      const rootZ = rootPos.z;
      
      // ===== Get all joint rotations at this time (in radians) =====
      const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
      const leftElbowZ = getJointRotation('leftElbow', 'z', time);
      const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
      const rightElbowZ = getJointRotation('rightElbow', 'z', time);
      const leftHipZ = getJointRotation('leftHip', 'z', time);
      const leftKneeZ = getJointRotation('leftKnee', 'z', time);
      const rightHipZ = getJointRotation('rightHip', 'z', time);
      const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
      // Accumulated angles (parent + child) - CRITICAL for proper animation
      const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
      const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
      const leftKneeAccumulated = leftHipZ + leftKneeZ;
      const rightKneeAccumulated = rightHipZ + rightKneeZ;
      
      // Debug logging (visible in browser console)
      if (Math.floor(time * 10) % 30 === 0) {
        console.log(\`Time: \${time.toFixed(2)}s | LeftShoulder: \${leftShoulderZ.toFixed(3)} | LeftElbow: \${leftElbowZ.toFixed(3)}\`);
      }
      
      // ===== TORSO =====
      const torsoBottom = { x: rootX, y: PROPORTIONS.hipsY, z: rootZ };
      const torsoTop = { x: rootX, y: torsoBottom.y + PROPORTIONS.torsoLength, z: rootZ };
      const torso = createCylinderBetween(torsoTop, torsoBottom, PROPORTIONS.torsoThickness, 0xffaa44);
      if (torso) { scene.add(torso); currentMeshes.push(torso); }
      
      // ===== HEAD =====
      const headCenter = { x: rootX, y: torsoTop.y + PROPORTIONS.headRadius, z: rootZ };
      const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(headCenter.x, headCenter.y, headCenter.z);
      scene.add(head);
      currentMeshes.push(head);
      
      // Eyes
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      leftEye.position.set(rootX - 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(leftEye);
      currentMeshes.push(leftEye);
      
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      rightEye.position.set(rootX + 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(rightEye);
      currentMeshes.push(rightEye);
      
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
      const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      leftPupil.position.set(rootX - 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(leftPupil);
      currentMeshes.push(leftPupil);
      
      const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      rightPupil.position.set(rootX + 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(rightPupil);
      currentMeshes.push(rightPupil);
      
      // ===== LEFT ARM =====
      const leftShoulderPos = { x: rootX - PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const leftElbowPos = {
        x: leftShoulderPos.x - Math.sin(leftShoulderZ) * PROPORTIONS.upperArmLength,
        y: leftShoulderPos.y - Math.cos(leftShoulderZ) * PROPORTIONS.upperArmLength,
        z: leftShoulderPos.z
      };
      const leftWristPos = {
        x: leftElbowPos.x - Math.sin(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: leftElbowPos.y - Math.cos(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: leftElbowPos.z
      };
      
      const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (leftUpperArm) { scene.add(leftUpperArm); currentMeshes.push(leftUpperArm); }
      
      const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
      
      // ===== RIGHT ARM =====
      const rightShoulderPos = { x: rootX + PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const rightElbowPos = {
        x: rightShoulderPos.x + Math.sin(rightShoulderZ) * PROPORTIONS.upperArmLength,
        y: rightShoulderPos.y - Math.cos(rightShoulderZ) * PROPORTIONS.upperArmLength,
        z: rightShoulderPos.z
      };
      const rightWristPos = {
        x: rightElbowPos.x + Math.sin(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: rightElbowPos.y - Math.cos(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: rightElbowPos.z
      };
      
      const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (rightUpperArm) { scene.add(rightUpperArm); currentMeshes.push(rightUpperArm); }
      
      const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
      
      // ===== LEFT LEG =====
      const leftHipPos = { x: rootX - PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const leftKneePos = {
        x: leftHipPos.x - Math.sin(leftHipZ) * PROPORTIONS.upperLegLength,
        y: leftHipPos.y - Math.cos(leftHipZ) * PROPORTIONS.upperLegLength,
        z: leftHipPos.z
      };
      const leftAnklePos = {
        x: leftKneePos.x - Math.sin(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: leftKneePos.y - Math.cos(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: leftKneePos.z
      };
      const leftToePos = {
        x: leftAnklePos.x,
        y: leftAnklePos.y - PROPORTIONS.footLength,
        z: leftAnklePos.z + 0.05
      };
      
      const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (leftUpperLeg) { scene.add(leftUpperLeg); currentMeshes.push(leftUpperLeg); }
      
      const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
      
      const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
      if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
      
      // ===== RIGHT LEG =====
      const rightHipPos = { x: rootX + PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const rightKneePos = {
        x: rightHipPos.x + Math.sin(rightHipZ) * PROPORTIONS.upperLegLength,
        y: rightHipPos.y - Math.cos(rightHipZ) * PROPORTIONS.upperLegLength,
        z: rightHipPos.z
      };
      const rightAnklePos = {
        x: rightKneePos.x + Math.sin(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: rightKneePos.y - Math.cos(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: rightKneePos.z
      };
      const rightToePos = {
        x: rightAnklePos.x,
        y: rightAnklePos.y - PROPORTIONS.footLength,
        z: rightAnklePos.z + 0.05
      };
      
      const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (rightUpperLeg) { scene.add(rightUpperLeg); currentMeshes.push(rightUpperLeg); }
      
      const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (rightLowerLeg) { scene.add(rightLowerLeg); currentMeshes.push(rightLowerLeg); }
      
      const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
      if (rightFoot) { scene.add(rightFoot); currentMeshes.push(rightFoot); }
      
      // ===== JOINT SPHERES =====
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xff8888 });
      const jointGeo = new THREE.SphereGeometry(PROPORTIONS.jointRadius, 16, 16);
      
      const jointPositions = [
        leftShoulderPos, rightShoulderPos,
        leftElbowPos, rightElbowPos,
        leftHipPos, rightHipPos,
        leftKneePos, rightKneePos,
        leftAnklePos, rightAnklePos
      ];
      
      jointPositions.forEach(pos => {
        const sphere = new THREE.Mesh(jointGeo, jointMat);
        sphere.position.set(pos.x, pos.y, pos.z);
        scene.add(sphere);
        currentMeshes.push(sphere);
      });
    }
    
    // ============================================================
    // ANIMATION LOOP
    // ============================================================
    let startTime = performance.now() / 1000;
    let frame = 0;
    
    function animate() {
      const now = performance.now() / 1000;
      const elapsed = now - startTime;
      let animTime = elapsed % duration;
      
      renderStickFigure(animTime);
      renderer.render(scene, camera);
      
      frame++;
      if (frame <= totalFrames) {
        requestAnimationFrame(animate);
      } else {
        console.log('Animation complete, rendering done');
        window.complete = true;
      }
    }
    
    console.log('Starting animation render...');
    animate();
  </script>
</body>
</html>
  `;
}
function generateRenderHTML(motionData, duration, format) {
  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; overflow: hidden; background: #1a1a2e; }
    canvas { display: block; }
    .info {
      position: absolute;
      bottom: 10px;
      left: 10px;
      color: white;
      font-family: monospace;
      font-size: 12px;
      background: rgba(0,0,0,0.5);
      padding: 5px;
      border-radius: 5px;
    }
  </style>
</head>
<body>
  <div class="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    // ============================================================
    // PROPORTIONS (Matches MotionEditor exactly)
    // ============================================================
    const H = 0.5;
    const PROPORTIONS = {
      hipsY: 1.25 * H,
      shouldersY: 1.25 * H + 1.25 * H * 0.7,
      torsoLength: 1.25 * H,
      upperArmLength: 0.625 * H,
      lowerArmLength: 0.625 * H,
      upperLegLength: 0.625 * H,
      lowerLegLength: 0.625 * H,
      footLength: 0.125 * H,
      shoulderWidth: 0.1 * H,
      hipWidth: 0.2 * H,
      armThickness: 0.05 * H,
      legThickness: 0.06 * H,
      torsoThickness: 0.06 * H,
      headRadius: 0.25 * H,
      jointRadius: 0.05 * H,
    };
    
    // ============================================================
    // SETUP SCENE
    // ============================================================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    
    const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
    camera.position.set(3, 2, 5);
    camera.lookAt(0, 1, 0);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1920, 1080);
    renderer.setPixelRatio(1);
    document.body.appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 7);
    scene.add(mainLight);
    const fillLight = new THREE.PointLight(0x4466cc, 0.3);
    fillLight.position.set(-2, 3, 4);
    scene.add(fillLight);
    
    // Grid helper
    const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
    gridHelper.position.y = -0.5;
    scene.add(gridHelper);
    
    // ============================================================
    // MOTION DATA
    // ============================================================
    const motionData = ${JSON.stringify(motionData)};
    const duration = ${duration};
    
    // ============================================================
    // HELPER: Sample keyframes (linear interpolation)
    // ============================================================
    function sampleKeyframes(keyframes, time) {
      if (!keyframes || keyframes.length === 0) return 0;
      if (keyframes.length === 1) return keyframes[0][1];
      
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
          prev = keyframes[i];
          next = keyframes[i + 1];
          break;
        }
      }
      
      if (prev[0] === next[0]) return prev[1];
      const t = (time - prev[0]) / (next[0] - prev[0]);
      return prev[1] + t * (next[1] - prev[1]);
    }
    
    // ============================================================
    // HELPER: Get joint rotation at specific time
    // ============================================================
    function getJointRotation(jointName, axis, time) {
      const joint = motionData.joints?.[jointName];
      if (!joint || !joint[axis]) return 0;
      return sampleKeyframes(joint[axis], time);
    }
    
    // ============================================================
    // HELPER: Get root position
    // ============================================================
    function getRootPosition(time) {
      if (!motionData.rootPosition) return { x: 0, z: 0 };
      return {
        x: sampleKeyframes(motionData.rootPosition.x, time),
        z: sampleKeyframes(motionData.rootPosition.z, time)
      };
    }
    
    // ============================================================
    // STORE OBJECTS FOR CLEANUP
    // ============================================================
    let currentMeshes = [];
    
    function clearMeshes() {
      currentMeshes.forEach(mesh => {
        if (mesh.parent) scene.remove(mesh);
      });
      currentMeshes = [];
    }
    
    // ============================================================
    // HELPER: Create cylinder between two points
    // ============================================================
    function createCylinderBetween(p1, p2, radius, color) {
      const start = new THREE.Vector3(p1.x, p1.y, p1.z);
      const end = new THREE.Vector3(p2.x, p2.y, p2.z);
      const direction = new THREE.Vector3().subVectors(end, start);
      const length = direction.length();
      
      if (length < 0.01) return null;
      
      const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize()
      );
      
      const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
      const material = new THREE.MeshStandardMaterial({ color: color });
      const cylinder = new THREE.Mesh(geometry, material);
      cylinder.position.copy(center);
      cylinder.quaternion.copy(quaternion);
      
      return cylinder;
    }
    
    // ============================================================
    // MAIN RENDER FUNCTION
    // ============================================================
    let lastRenderedTime = -1;
    
    function renderStickFigure(time) {
      // Skip if time hasn't changed significantly
      if (Math.abs(time - lastRenderedTime) < 0.001 && lastRenderedTime !== -1) return;
      lastRenderedTime = time;
      
      clearMeshes();
      
      // Get root position
      const rootPos = getRootPosition(time);
      const rootX = rootPos.x;
      const rootZ = rootPos.z;
      
      // Get all joint rotations at this time
      const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
      const leftElbowZ = getJointRotation('leftElbow', 'z', time);
      const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
      const rightElbowZ = getJointRotation('rightElbow', 'z', time);
      const leftHipZ = getJointRotation('leftHip', 'z', time);
      const leftKneeZ = getJointRotation('leftKnee', 'z', time);
      const rightHipZ = getJointRotation('rightHip', 'z', time);
      const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
      // Accumulated angles (parent + child)
      const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
      const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
      const leftKneeAccumulated = leftHipZ + leftKneeZ;
      const rightKneeAccumulated = rightHipZ + rightKneeZ;
      
      // TORSO
      const torsoBottom = { x: rootX, y: PROPORTIONS.hipsY, z: rootZ };
      const torsoTop = { x: rootX, y: torsoBottom.y + PROPORTIONS.torsoLength, z: rootZ };
      const torso = createCylinderBetween(torsoTop, torsoBottom, PROPORTIONS.torsoThickness, 0xffaa44);
      if (torso) { scene.add(torso); currentMeshes.push(torso); }
      
      // HEAD
      const headCenter = { x: rootX, y: torsoTop.y + PROPORTIONS.headRadius, z: rootZ };
      const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(headCenter.x, headCenter.y, headCenter.z);
      scene.add(head);
      currentMeshes.push(head);
      
      // Eyes
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      leftEye.position.set(rootX - 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(leftEye);
      currentMeshes.push(leftEye);
      
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      rightEye.position.set(rootX + 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(rightEye);
      currentMeshes.push(rightEye);
      
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
      const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      leftPupil.position.set(rootX - 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(leftPupil);
      currentMeshes.push(leftPupil);
      
      const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      rightPupil.position.set(rootX + 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(rightPupil);
      currentMeshes.push(rightPupil);
      
      // LEFT ARM
      const leftShoulderPos = { x: rootX - PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const leftElbowPos = {
        x: leftShoulderPos.x - Math.sin(leftShoulderZ) * PROPORTIONS.upperArmLength,
        y: leftShoulderPos.y - Math.cos(leftShoulderZ) * PROPORTIONS.upperArmLength,
        z: leftShoulderPos.z
      };
      const leftWristPos = {
        x: leftElbowPos.x - Math.sin(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: leftElbowPos.y - Math.cos(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: leftElbowPos.z
      };
      
      const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (leftUpperArm) { scene.add(leftUpperArm); currentMeshes.push(leftUpperArm); }
      
      const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
      
      // RIGHT ARM
      const rightShoulderPos = { x: rootX + PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const rightElbowPos = {
        x: rightShoulderPos.x + Math.sin(rightShoulderZ) * PROPORTIONS.upperArmLength,
        y: rightShoulderPos.y - Math.cos(rightShoulderZ) * PROPORTIONS.upperArmLength,
        z: rightShoulderPos.z
      };
      const rightWristPos = {
        x: rightElbowPos.x + Math.sin(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: rightElbowPos.y - Math.cos(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: rightElbowPos.z
      };
      
      const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (rightUpperArm) { scene.add(rightUpperArm); currentMeshes.push(rightUpperArm); }
      
      const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
      
      // LEFT LEG
      const leftHipPos = { x: rootX - PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const leftKneePos = {
        x: leftHipPos.x - Math.sin(leftHipZ) * PROPORTIONS.upperLegLength,
        y: leftHipPos.y - Math.cos(leftHipZ) * PROPORTIONS.upperLegLength,
        z: leftHipPos.z
      };
      const leftAnklePos = {
        x: leftKneePos.x - Math.sin(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: leftKneePos.y - Math.cos(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: leftKneePos.z
      };
      const leftToePos = {
        x: leftAnklePos.x,
        y: leftAnklePos.y - PROPORTIONS.footLength,
        z: leftAnklePos.z + 0.05
      };
      
      const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (leftUpperLeg) { scene.add(leftUpperLeg); currentMeshes.push(leftUpperLeg); }
      
      const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
      
      const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
      if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
      
      // RIGHT LEG
      const rightHipPos = { x: rootX + PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const rightKneePos = {
        x: rightHipPos.x + Math.sin(rightHipZ) * PROPORTIONS.upperLegLength,
        y: rightHipPos.y - Math.cos(rightHipZ) * PROPORTIONS.upperLegLength,
        z: rightHipPos.z
      };
      const rightAnklePos = {
        x: rightKneePos.x + Math.sin(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: rightKneePos.y - Math.cos(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: rightKneePos.z
      };
      const rightToePos = {
        x: rightAnklePos.x,
        y: rightAnklePos.y - PROPORTIONS.footLength,
        z: rightAnklePos.z + 0.05
      };
      
      const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (rightUpperLeg) { scene.add(rightUpperLeg); currentMeshes.push(rightUpperLeg); }
      
      const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (rightLowerLeg) { scene.add(rightLowerLeg); currentMeshes.push(rightLowerLeg); }
      
      const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
      if (rightFoot) { scene.add(rightFoot); currentMeshes.push(rightFoot); }
      
      // Joint spheres
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xff8888 });
      const jointGeo = new THREE.SphereGeometry(PROPORTIONS.jointRadius, 16, 16);
      
      const jointPositions = [
        leftShoulderPos, rightShoulderPos,
        leftElbowPos, rightElbowPos,
        leftHipPos, rightHipPos,
        leftKneePos, rightKneePos,
        leftAnklePos, rightAnklePos
      ];
      
      jointPositions.forEach(pos => {
        const sphere = new THREE.Mesh(jointGeo, jointMat);
        sphere.position.set(pos.x, pos.y, pos.z);
        scene.add(sphere);
        currentMeshes.push(sphere);
      });
    }
    
    // ============================================================
    // FRAME RENDERING LOOP (Triggered by external time updates)
    // ============================================================
    let currentTime = 0;
    let frameRequestId = null;
    
    // function renderFrame() {
    //   renderStickFigure(currentTime);
    //   renderer.render(scene, camera);
    //   window.frameRendered = true;
    // }
    function renderFrame() {
      window.frameRendered = false;

      renderStickFigure(currentTime);
      renderer.render(scene, camera);

      window.frameRendered = true;
    }
    
    // Listen for time updates from Puppeteer
    Object.defineProperty(window, 'currentTime', {
      set(value) {
        currentTime = value;
        renderFrame();
      },
      get() {
        return currentTime;
      }
    });
    
    Object.defineProperty(window, 'needsRender', {
      set(value) {
        if (value) {
          renderFrame();
        }
      }
    });
    
    // Initial render
    renderStickFigure(0);
    renderer.render(scene, camera);
    
    // Signal that renderer is ready
    window.rendererReady = true;
    window.frameRendered = true;
    
    console.log('Renderer ready, waiting for frame requests...');
  </script>
</body>
</html>
  `;
}
function generateRenderHTML5(motionData, duration, format) {
  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; overflow: hidden; background: #1a1a2e; }
    canvas { display: block; }
    .info {
      position: absolute;
      bottom: 10px;
      left: 10px;
      color: white;
      font-family: monospace;
      font-size: 12px;
      background: rgba(0,0,0,0.5);
      padding: 5px;
      border-radius: 5px;
    }
  </style>
</head>
<body>
  <div class="info" id="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    // ============================================================
    // PROPORTIONS (Matches MotionEditor exactly)
    // ============================================================
    const H = 0.5;
    const PROPORTIONS = {
      hipsY: 1.25 * H,
      shouldersY: 1.25 * H + 1.25 * H * 0.7,
      torsoLength: 1.25 * H,
      upperArmLength: 0.625 * H,
      lowerArmLength: 0.625 * H,
      upperLegLength: 0.625 * H,
      lowerLegLength: 0.625 * H,
      footLength: 0.125 * H,
      shoulderWidth: 0.1 * H,
      hipWidth: 0.2 * H,
      armThickness: 0.05 * H,
      legThickness: 0.06 * H,
      torsoThickness: 0.06 * H,
      headRadius: 0.25 * H,
      jointRadius: 0.05 * H,
    };
    
    // ============================================================
    // SETUP SCENE
    // ============================================================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    
    const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
    camera.position.set(3, 2, 5);
    camera.lookAt(0, 1, 0);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1920, 1080);
    renderer.setPixelRatio(1);
    document.body.appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 7);
    scene.add(mainLight);
    const fillLight = new THREE.PointLight(0x4466cc, 0.3);
    fillLight.position.set(-2, 3, 4);
    scene.add(fillLight);
    
    // Grid helper
    const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
    gridHelper.position.y = -0.5;
    scene.add(gridHelper);
    
    // ============================================================
    // MOTION DATA
    // ============================================================
    const motionData = ${JSON.stringify(motionData)};
    const duration = ${duration};
    
    // ============================================================
    // HELPER: Sample keyframes (linear interpolation)
    // ============================================================
    function sampleKeyframes(keyframes, time) {
      if (!keyframes || keyframes.length === 0) return 0;
      if (keyframes.length === 1) return keyframes[0][1];
      
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
          prev = keyframes[i];
          next = keyframes[i + 1];
          break;
        }
      }
      
      if (prev[0] === next[0]) return prev[1];
      const t = (time - prev[0]) / (next[0] - prev[0]);
      return prev[1] + t * (next[1] - prev[1]);
    }
    
    // ============================================================
    // HELPER: Get joint rotation at specific time
    // ============================================================
    function getJointRotation(jointName, axis, time) {
      const joint = motionData.joints?.[jointName];
      if (!joint || !joint[axis]) return 0;
      return sampleKeyframes(joint[axis], time);
    }
    
    // ============================================================
    // HELPER: Get root position
    // ============================================================
    function getRootPosition(time) {
      if (!motionData.rootPosition) return { x: 0, z: 0 };
      return {
        x: sampleKeyframes(motionData.rootPosition.x, time),
        z: sampleKeyframes(motionData.rootPosition.z, time)
      };
    }
    
    // ============================================================
    // STORE OBJECTS FOR CLEANUP
    // ============================================================
    let currentMeshes = [];
    
    function clearMeshes() {
      currentMeshes.forEach(mesh => {
        if (mesh.parent) scene.remove(mesh);
      });
      currentMeshes = [];
    }
    
    // ============================================================
    // HELPER: Create cylinder between two points
    // ============================================================
    function createCylinderBetween(p1, p2, radius, color) {
      const start = new THREE.Vector3(p1.x, p1.y, p1.z);
      const end = new THREE.Vector3(p2.x, p2.y, p2.z);
      const direction = new THREE.Vector3().subVectors(end, start);
      const length = direction.length();
      
      if (length < 0.01) return null;
      
      const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize()
      );
      
      const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
      const material = new THREE.MeshStandardMaterial({ color: color });
      const cylinder = new THREE.Mesh(geometry, material);
      cylinder.position.copy(center);
      cylinder.quaternion.copy(quaternion);
      
      return cylinder;
    }
    
    // ============================================================
    // MAIN RENDER FUNCTION
    // ============================================================
    function renderStickFigure(time) {
      clearMeshes();
      
      // Get root position
      const rootPos = getRootPosition(time);
      const rootX = rootPos.x;
      const rootZ = rootPos.z;
      
      // Get all joint rotations at this time
      const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
      const leftElbowZ = getJointRotation('leftElbow', 'z', time);
      const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
      const rightElbowZ = getJointRotation('rightElbow', 'z', time);
      const leftHipZ = getJointRotation('leftHip', 'z', time);
      const leftKneeZ = getJointRotation('leftKnee', 'z', time);
      const rightHipZ = getJointRotation('rightHip', 'z', time);
      const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
      // Accumulated angles (parent + child)
      const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
      const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
      const leftKneeAccumulated = leftHipZ + leftKneeZ;
      const rightKneeAccumulated = rightHipZ + rightKneeZ;
      
      // TORSO
      const torsoBottom = { x: rootX, y: PROPORTIONS.hipsY, z: rootZ };
      const torsoTop = { x: rootX, y: torsoBottom.y + PROPORTIONS.torsoLength, z: rootZ };
      const torso = createCylinderBetween(torsoTop, torsoBottom, PROPORTIONS.torsoThickness, 0xffaa44);
      if (torso) { scene.add(torso); currentMeshes.push(torso); }
      
      // HEAD
      const headCenter = { x: rootX, y: torsoTop.y + PROPORTIONS.headRadius, z: rootZ };
      const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(headCenter.x, headCenter.y, headCenter.z);
      scene.add(head);
      currentMeshes.push(head);
      
      // Eyes
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      leftEye.position.set(rootX - 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(leftEye);
      currentMeshes.push(leftEye);
      
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      rightEye.position.set(rootX + 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(rightEye);
      currentMeshes.push(rightEye);
      
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
      const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      leftPupil.position.set(rootX - 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(leftPupil);
      currentMeshes.push(leftPupil);
      
      const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      rightPupil.position.set(rootX + 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(rightPupil);
      currentMeshes.push(rightPupil);
      
      // LEFT ARM
      const leftShoulderPos = { x: rootX - PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const leftElbowPos = {
        x: leftShoulderPos.x - Math.sin(leftShoulderZ) * PROPORTIONS.upperArmLength,
        y: leftShoulderPos.y - Math.cos(leftShoulderZ) * PROPORTIONS.upperArmLength,
        z: leftShoulderPos.z
      };
      const leftWristPos = {
        x: leftElbowPos.x - Math.sin(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: leftElbowPos.y - Math.cos(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: leftElbowPos.z
      };
      
      const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (leftUpperArm) { scene.add(leftUpperArm); currentMeshes.push(leftUpperArm); }
      
      const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
      
      // RIGHT ARM
      const rightShoulderPos = { x: rootX + PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const rightElbowPos = {
        x: rightShoulderPos.x + Math.sin(rightShoulderZ) * PROPORTIONS.upperArmLength,
        y: rightShoulderPos.y - Math.cos(rightShoulderZ) * PROPORTIONS.upperArmLength,
        z: rightShoulderPos.z
      };
      const rightWristPos = {
        x: rightElbowPos.x + Math.sin(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: rightElbowPos.y - Math.cos(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: rightElbowPos.z
      };
      
      const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (rightUpperArm) { scene.add(rightUpperArm); currentMeshes.push(rightUpperArm); }
      
      const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
      
      // LEFT LEG
      const leftHipPos = { x: rootX - PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const leftKneePos = {
        x: leftHipPos.x - Math.sin(leftHipZ) * PROPORTIONS.upperLegLength,
        y: leftHipPos.y - Math.cos(leftHipZ) * PROPORTIONS.upperLegLength,
        z: leftHipPos.z
      };
      const leftAnklePos = {
        x: leftKneePos.x - Math.sin(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: leftKneePos.y - Math.cos(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: leftKneePos.z
      };
      const leftToePos = {
        x: leftAnklePos.x,
        y: leftAnklePos.y - PROPORTIONS.footLength,
        z: leftAnklePos.z + 0.05
      };
      
      const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (leftUpperLeg) { scene.add(leftUpperLeg); currentMeshes.push(leftUpperLeg); }
      
      const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
      
      const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
      if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
      
      // RIGHT LEG
      const rightHipPos = { x: rootX + PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const rightKneePos = {
        x: rightHipPos.x + Math.sin(rightHipZ) * PROPORTIONS.upperLegLength,
        y: rightHipPos.y - Math.cos(rightHipZ) * PROPORTIONS.upperLegLength,
        z: rightHipPos.z
      };
      const rightAnklePos = {
        x: rightKneePos.x + Math.sin(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: rightKneePos.y - Math.cos(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: rightKneePos.z
      };
      const rightToePos = {
        x: rightAnklePos.x,
        y: rightAnklePos.y - PROPORTIONS.footLength,
        z: rightAnklePos.z + 0.05
      };
      
      const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (rightUpperLeg) { scene.add(rightUpperLeg); currentMeshes.push(rightUpperLeg); }
      
      const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (rightLowerLeg) { scene.add(rightLowerLeg); currentMeshes.push(rightLowerLeg); }
      
      const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
      if (rightFoot) { scene.add(rightFoot); currentMeshes.push(rightFoot); }
      
      // Joint spheres
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xff8888 });
      const jointGeo = new THREE.SphereGeometry(PROPORTIONS.jointRadius, 16, 16);
      
      const jointPositions = [
        leftShoulderPos, rightShoulderPos,
        leftElbowPos, rightElbowPos,
        leftHipPos, rightHipPos,
        leftKneePos, rightKneePos,
        leftAnklePos, rightAnklePos
      ];
      
      jointPositions.forEach(pos => {
        const sphere = new THREE.Mesh(jointGeo, jointMat);
        sphere.position.set(pos.x, pos.y, pos.z);
        scene.add(sphere);
        currentMeshes.push(sphere);
      });
    }
    
    // ============================================================
    // ANIMATION LOOP - THIS IS THE CRITICAL FIX!
    // Continuously updates time and re-renders
    // ============================================================
    let startTime = performance.now() / 1000;
    let frameCount = 0;
    let totalFrames = Math.ceil(duration * 30); // ~30fps for capture
    
    function animate() {
      const now = performance.now() / 1000;
      const elapsed = (now - startTime);
      const time = elapsed % duration;
      
      // Update info display
      const info = document.getElementById('info');
      if (info) {
        info.textContent = \`Rendering: \${(time).toFixed(2)}s / \${duration}s | Frame: \${frameCount}/\${totalFrames}\`;
      }
      
      // Render the stick figure at current time
      renderStickFigure(time);
      renderer.render(scene, camera);
      
      frameCount++;
      
      // Continue animation
      requestAnimationFrame(animate);
    }
    
    // Start the animation loop immediately
    console.log('Starting animation loop...');
    animate();
    
    // Signal that renderer is ready
    window.rendererReady = true;
    window.frameRendered = true;
    
    console.log('Renderer ready, animation running continuously...');
  </script>
</body>
</html>
  `;
}
function generateRenderHTML6(motionData, duration, format) {
  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; overflow: hidden; background: #1a1a2e; }
    canvas { display: block; }
    .info {
      position: absolute;
      bottom: 10px;
      left: 10px;
      color: white;
      font-family: monospace;
      font-size: 12px;
      background: rgba(0,0,0,0.5);
      padding: 5px;
      border-radius: 5px;
    }
  </style>
</head>
<body>
  <div class="info" id="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    // ============================================================
    // PROPORTIONS (Matches MotionEditor exactly)
    // ============================================================
    const H = 0.5;
    const PROPORTIONS = {
      hipsY: 1.25 * H,
      shouldersY: 1.25 * H + 1.25 * H * 0.7,
      torsoLength: 1.25 * H,
      upperArmLength: 0.625 * H,
      lowerArmLength: 0.625 * H,
      upperLegLength: 0.625 * H,
      lowerLegLength: 0.625 * H,
      footLength: 0.125 * H,
      shoulderWidth: 0.1 * H,
      hipWidth: 0.2 * H,
      armThickness: 0.05 * H,
      legThickness: 0.06 * H,
      torsoThickness: 0.06 * H,
      headRadius: 0.25 * H,
      jointRadius: 0.05 * H,
    };
    
    // ============================================================
    // SETUP SCENE
    // ============================================================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    
    const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
    camera.position.set(3, 2, 5);
    camera.lookAt(0, 1, 0);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1920, 1080);
    renderer.setPixelRatio(1);
    document.body.appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 7);
    scene.add(mainLight);
    const fillLight = new THREE.PointLight(0x4466cc, 0.3);
    fillLight.position.set(-2, 3, 4);
    scene.add(fillLight);
    
    // Grid helper
    const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
    gridHelper.position.y = -0.5;
    scene.add(gridHelper);
    
    // ============================================================
    // MOTION DATA
    // ============================================================
    const motionData = ${JSON.stringify(motionData)};
    const duration = ${duration};
    
    // Manual time control (for frame capture)
    let useManualTime = false;
    let manualTime = 0;
    let autoStartTime = performance.now() / 1000;
    
    // ============================================================
    // HELPER: Sample keyframes (linear interpolation)
    // ============================================================
    function sampleKeyframes(keyframes, time) {
      if (!keyframes || keyframes.length === 0) return 0;
      if (keyframes.length === 1) return keyframes[0][1];
      
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
          prev = keyframes[i];
          next = keyframes[i + 1];
          break;
        }
      }
      
      if (prev[0] === next[0]) return prev[1];
      const t = (time - prev[0]) / (next[0] - prev[0]);
      return prev[1] + t * (next[1] - prev[1]);
    }
    
    // ============================================================
    // HELPER: Get joint rotation at specific time
    // ============================================================
    function getJointRotation(jointName, axis, time) {
      const joint = motionData.joints?.[jointName];
      if (!joint || !joint[axis]) return 0;
      return sampleKeyframes(joint[axis], time);
    }
    
    // ============================================================
    // HELPER: Get root position
    // ============================================================
    function getRootPosition(time) {
      if (!motionData.rootPosition) return { x: 0, z: 0 };
      return {
        x: sampleKeyframes(motionData.rootPosition.x, time),
        z: sampleKeyframes(motionData.rootPosition.z, time)
      };
    }
    
    // ============================================================
    // STORE OBJECTS FOR CLEANUP
    // ============================================================
    let currentMeshes = [];
    
    function clearMeshes() {
      currentMeshes.forEach(mesh => {
        if (mesh.parent) scene.remove(mesh);
      });
      currentMeshes = [];
    }
    
    // ============================================================
    // HELPER: Create cylinder between two points
    // ============================================================
    function createCylinderBetween(p1, p2, radius, color) {
      const start = new THREE.Vector3(p1.x, p1.y, p1.z);
      const end = new THREE.Vector3(p2.x, p2.y, p2.z);
      const direction = new THREE.Vector3().subVectors(end, start);
      const length = direction.length();
      
      if (length < 0.01) return null;
      
      const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize()
      );
      
      const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
      const material = new THREE.MeshStandardMaterial({ color: color });
      const cylinder = new THREE.Mesh(geometry, material);
      cylinder.position.copy(center);
      cylinder.quaternion.copy(quaternion);
      
      return cylinder;
    }
    
    // ============================================================
    // MAIN RENDER FUNCTION
    // ============================================================
    function renderStickFigure(time) {
      clearMeshes();
      
      // Get root position
      const rootPos = getRootPosition(time);
      const rootX = rootPos.x;
      const rootZ = rootPos.z;
      
      // Get all joint rotations at this time
      const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
      const leftElbowZ = getJointRotation('leftElbow', 'z', time);
      const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
      const rightElbowZ = getJointRotation('rightElbow', 'z', time);
      const leftHipZ = getJointRotation('leftHip', 'z', time);
      const leftKneeZ = getJointRotation('leftKnee', 'z', time);
      const rightHipZ = getJointRotation('rightHip', 'z', time);
      const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
      // Accumulated angles (parent + child)
      const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
      const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
      const leftKneeAccumulated = leftHipZ + leftKneeZ;
      const rightKneeAccumulated = rightHipZ + rightKneeZ;
      
      // TORSO
      const torsoBottom = { x: rootX, y: PROPORTIONS.hipsY, z: rootZ };
      const torsoTop = { x: rootX, y: torsoBottom.y + PROPORTIONS.torsoLength, z: rootZ };
      const torso = createCylinderBetween(torsoTop, torsoBottom, PROPORTIONS.torsoThickness, 0xffaa44);
      if (torso) { scene.add(torso); currentMeshes.push(torso); }
      
      // HEAD
      const headCenter = { x: rootX, y: torsoTop.y + PROPORTIONS.headRadius, z: rootZ };
      const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(headCenter.x, headCenter.y, headCenter.z);
      scene.add(head);
      currentMeshes.push(head);
      
      // Eyes
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      leftEye.position.set(rootX - 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(leftEye);
      currentMeshes.push(leftEye);
      
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      rightEye.position.set(rootX + 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(rightEye);
      currentMeshes.push(rightEye);
      
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
      const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      leftPupil.position.set(rootX - 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(leftPupil);
      currentMeshes.push(leftPupil);
      
      const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      rightPupil.position.set(rootX + 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(rightPupil);
      currentMeshes.push(rightPupil);
      
      // LEFT ARM
      const leftShoulderPos = { x: rootX - PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const leftElbowPos = {
        x: leftShoulderPos.x - Math.sin(leftShoulderZ) * PROPORTIONS.upperArmLength,
        y: leftShoulderPos.y - Math.cos(leftShoulderZ) * PROPORTIONS.upperArmLength,
        z: leftShoulderPos.z
      };
      const leftWristPos = {
        x: leftElbowPos.x - Math.sin(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: leftElbowPos.y - Math.cos(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: leftElbowPos.z
      };
      
      const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (leftUpperArm) { scene.add(leftUpperArm); currentMeshes.push(leftUpperArm); }
      
      const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
      
      // RIGHT ARM
      const rightShoulderPos = { x: rootX + PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const rightElbowPos = {
        x: rightShoulderPos.x + Math.sin(rightShoulderZ) * PROPORTIONS.upperArmLength,
        y: rightShoulderPos.y - Math.cos(rightShoulderZ) * PROPORTIONS.upperArmLength,
        z: rightShoulderPos.z
      };
      const rightWristPos = {
        x: rightElbowPos.x + Math.sin(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: rightElbowPos.y - Math.cos(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: rightElbowPos.z
      };
      
      const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (rightUpperArm) { scene.add(rightUpperArm); currentMeshes.push(rightUpperArm); }
      
      const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
      
      // LEFT LEG
      const leftHipPos = { x: rootX - PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const leftKneePos = {
        x: leftHipPos.x - Math.sin(leftHipZ) * PROPORTIONS.upperLegLength,
        y: leftHipPos.y - Math.cos(leftHipZ) * PROPORTIONS.upperLegLength,
        z: leftHipPos.z
      };
      const leftAnklePos = {
        x: leftKneePos.x - Math.sin(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: leftKneePos.y - Math.cos(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: leftKneePos.z
      };
      const leftToePos = {
        x: leftAnklePos.x,
        y: leftAnklePos.y - PROPORTIONS.footLength,
        z: leftAnklePos.z + 0.05
      };
      
      const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (leftUpperLeg) { scene.add(leftUpperLeg); currentMeshes.push(leftUpperLeg); }
      
      const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
      
      const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
      if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
      
      // RIGHT LEG
      const rightHipPos = { x: rootX + PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const rightKneePos = {
        x: rightHipPos.x + Math.sin(rightHipZ) * PROPORTIONS.upperLegLength,
        y: rightHipPos.y - Math.cos(rightHipZ) * PROPORTIONS.upperLegLength,
        z: rightHipPos.z
      };
      const rightAnklePos = {
        x: rightKneePos.x + Math.sin(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: rightKneePos.y - Math.cos(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: rightKneePos.z
      };
      const rightToePos = {
        x: rightAnklePos.x,
        y: rightAnklePos.y - PROPORTIONS.footLength,
        z: rightAnklePos.z + 0.05
      };
      
      const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (rightUpperLeg) { scene.add(rightUpperLeg); currentMeshes.push(rightUpperLeg); }
      
      const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (rightLowerLeg) { scene.add(rightLowerLeg); currentMeshes.push(rightLowerLeg); }
      
      const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
      if (rightFoot) { scene.add(rightFoot); currentMeshes.push(rightFoot); }
      
      // Joint spheres
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xff8888 });
      const jointGeo = new THREE.SphereGeometry(PROPORTIONS.jointRadius, 16, 16);
      
      const jointPositions = [
        leftShoulderPos, rightShoulderPos,
        leftElbowPos, rightElbowPos,
        leftHipPos, rightHipPos,
        leftKneePos, rightKneePos,
        leftAnklePos, rightAnklePos
      ];
      
      jointPositions.forEach(pos => {
        const sphere = new THREE.Mesh(jointGeo, jointMat);
        sphere.position.set(pos.x, pos.y, pos.z);
        scene.add(sphere);
        currentMeshes.push(sphere);
      });
    }
    
    // ============================================================
    // ANIMATION LOOP - Supports manual time control
    // ============================================================
    function getCurrentTime() {
      if (useManualTime) {
        return manualTime;
      }
      const elapsed = (performance.now() / 1000) - autoStartTime;
      return elapsed % duration;
    }
    
    function animate() {
      const time = getCurrentTime();
      
      // Update info display
      const info = document.getElementById('info');
      if (info) {
        const mode = useManualTime ? 'MANUAL' : 'AUTO';
        info.textContent = \`Rendering: \${time.toFixed(2)}s / \${duration}s | Mode: \${mode}\`;
      }
      
      // Render the stick figure at current time
      renderStickFigure(time);
      renderer.render(scene, camera);
      
      requestAnimationFrame(animate);
    }
    
    // Expose controls for Puppeteer
    window.useManualTime = false;
    window.manualTime = 0;
    
    Object.defineProperty(window, 'useManualTime', {
      set(value) { useManualTime = value; },
      get() { return useManualTime; }
    });
    
    Object.defineProperty(window, 'manualTime', {
      set(value) { manualTime = Math.min(Math.max(0, value), duration); },
      get() { return manualTime; }
    });
    
    // Start animation
    console.log('Starting animation loop...');
    animate();
    
    // Signal that renderer is ready
    window.rendererReady = true;
    console.log('Renderer ready');
  </script>
</body>
</html>
  `;
}
function generateSingleFrameHTML(motionData, duration) {
  return `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; overflow: hidden; background: #1a1a2e; }
    canvas { display: block; }
  </style>
</head>
<body>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script>
    // ============================================================
    // PROPORTIONS
    // ============================================================
    const H = 0.5;
    const PROPORTIONS = {
      hipsY: 1.25 * H,
      shouldersY: 1.25 * H + 1.25 * H * 0.7,
      torsoLength: 1.25 * H,
      upperArmLength: 0.625 * H,
      lowerArmLength: 0.625 * H,
      upperLegLength: 0.625 * H,
      lowerLegLength: 0.625 * H,
      footLength: 0.125 * H,
      shoulderWidth: 0.1 * H,
      hipWidth: 0.2 * H,
      armThickness: 0.05 * H,
      legThickness: 0.06 * H,
      torsoThickness: 0.06 * H,
      headRadius: 0.25 * H,
      jointRadius: 0.05 * H,
    };
    
    // ============================================================
    // SETUP SCENE
    // ============================================================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    
    const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
    camera.position.set(3, 2, 5);
    camera.lookAt(0, 1, 0);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1920, 1080);
    renderer.setPixelRatio(1);
    document.body.appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 7);
    scene.add(mainLight);
    const fillLight = new THREE.PointLight(0x4466cc, 0.3);
    fillLight.position.set(-2, 3, 4);
    scene.add(fillLight);
    
    // Grid helper
    const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
    gridHelper.position.y = -0.5;
    scene.add(gridHelper);
    
    // ============================================================
    // MOTION DATA
    // ============================================================
    const motionData = ${JSON.stringify(motionData)};
    const duration = ${duration};
    
    // ============================================================
    // HELPER: Sample keyframes
    // ============================================================
    function sampleKeyframes(keyframes, time) {
      if (!keyframes || keyframes.length === 0) return 0;
      if (keyframes.length === 1) return keyframes[0][1];
      
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
          prev = keyframes[i];
          next = keyframes[i + 1];
          break;
        }
      }
      
      if (prev[0] === next[0]) return prev[1];
      const t = (time - prev[0]) / (next[0] - prev[0]);
      return prev[1] + t * (next[1] - prev[1]);
    }
    
    function getJointRotation(jointName, axis, time) {
      const joint = motionData.joints?.[jointName];
      if (!joint || !joint[axis]) return 0;
      return sampleKeyframes(joint[axis], time);
    }
    
    function getRootPosition(time) {
      if (!motionData.rootPosition) return { x: 0, z: 0 };
      return {
        x: sampleKeyframes(motionData.rootPosition.x, time),
        z: sampleKeyframes(motionData.rootPosition.z, time)
      };
    }
    
    // ============================================================
    // RENDER FUNCTION
    // ============================================================
    let currentMeshes = [];
    
    function clearMeshes() {
      currentMeshes.forEach(mesh => {
        if (mesh.parent) scene.remove(mesh);
      });
      currentMeshes = [];
    }
    
    function createCylinderBetween(p1, p2, radius, color) {
      const start = new THREE.Vector3(p1.x, p1.y, p1.z);
      const end = new THREE.Vector3(p2.x, p2.y, p2.z);
      const direction = new THREE.Vector3().subVectors(end, start);
      const length = direction.length();
      
      if (length < 0.01) return null;
      
      const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize()
      );
      
      const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
      const material = new THREE.MeshStandardMaterial({ color: color });
      const cylinder = new THREE.Mesh(geometry, material);
      cylinder.position.copy(center);
      cylinder.quaternion.copy(quaternion);
      
      return cylinder;
    }
    
    function renderStickFigure(time) {
      clearMeshes();
      
      const rootPos = getRootPosition(time);
      const rootX = rootPos.x;
      const rootZ = rootPos.z;
      
      const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
      const leftElbowZ = getJointRotation('leftElbow', 'z', time);
      const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
      const rightElbowZ = getJointRotation('rightElbow', 'z', time);
      const leftHipZ = getJointRotation('leftHip', 'z', time);
      const leftKneeZ = getJointRotation('leftKnee', 'z', time);
      const rightHipZ = getJointRotation('rightHip', 'z', time);
      const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
      const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
      const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
      const leftKneeAccumulated = leftHipZ + leftKneeZ;
      const rightKneeAccumulated = rightHipZ + rightKneeZ;
      
      // TORSO
      const torsoBottom = { x: rootX, y: PROPORTIONS.hipsY, z: rootZ };
      const torsoTop = { x: rootX, y: torsoBottom.y + PROPORTIONS.torsoLength, z: rootZ };
      const torso = createCylinderBetween(torsoTop, torsoBottom, PROPORTIONS.torsoThickness, 0xffaa44);
      if (torso) { scene.add(torso); currentMeshes.push(torso); }
      
      // HEAD
      const headCenter = { x: rootX, y: torsoTop.y + PROPORTIONS.headRadius, z: rootZ };
      const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
      const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(headCenter.x, headCenter.y, headCenter.z);
      scene.add(head);
      currentMeshes.push(head);
      
      // Eyes
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      leftEye.position.set(rootX - 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(leftEye);
      currentMeshes.push(leftEye);
      
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
      rightEye.position.set(rootX + 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
      scene.add(rightEye);
      currentMeshes.push(rightEye);
      
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
      const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      leftPupil.position.set(rootX - 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(leftPupil);
      currentMeshes.push(leftPupil);
      
      const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
      rightPupil.position.set(rootX + 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
      scene.add(rightPupil);
      currentMeshes.push(rightPupil);
      
      // LEFT ARM
      const leftShoulderPos = { x: rootX - PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const leftElbowPos = {
        x: leftShoulderPos.x - Math.sin(leftShoulderZ) * PROPORTIONS.upperArmLength,
        y: leftShoulderPos.y - Math.cos(leftShoulderZ) * PROPORTIONS.upperArmLength,
        z: leftShoulderPos.z
      };
      const leftWristPos = {
        x: leftElbowPos.x - Math.sin(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: leftElbowPos.y - Math.cos(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: leftElbowPos.z
      };
      
      const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (leftUpperArm) { scene.add(leftUpperArm); currentMeshes.push(leftUpperArm); }
      
      const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
      
      // RIGHT ARM
      const rightShoulderPos = { x: rootX + PROPORTIONS.shoulderWidth, y: torsoTop.y - 0.15, z: rootZ };
      const rightElbowPos = {
        x: rightShoulderPos.x + Math.sin(rightShoulderZ) * PROPORTIONS.upperArmLength,
        y: rightShoulderPos.y - Math.cos(rightShoulderZ) * PROPORTIONS.upperArmLength,
        z: rightShoulderPos.z
      };
      const rightWristPos = {
        x: rightElbowPos.x + Math.sin(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        y: rightElbowPos.y - Math.cos(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
        z: rightElbowPos.z
      };
      
      const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0xffaa44);
      if (rightUpperArm) { scene.add(rightUpperArm); currentMeshes.push(rightUpperArm); }
      
      const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.9, 0xff9944);
      if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
      
      // LEFT LEG
      const leftHipPos = { x: rootX - PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const leftKneePos = {
        x: leftHipPos.x - Math.sin(leftHipZ) * PROPORTIONS.upperLegLength,
        y: leftHipPos.y - Math.cos(leftHipZ) * PROPORTIONS.upperLegLength,
        z: leftHipPos.z
      };
      const leftAnklePos = {
        x: leftKneePos.x - Math.sin(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: leftKneePos.y - Math.cos(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: leftKneePos.z
      };
      const leftToePos = {
        x: leftAnklePos.x,
        y: leftAnklePos.y - PROPORTIONS.footLength,
        z: leftAnklePos.z + 0.05
      };
      
      const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (leftUpperLeg) { scene.add(leftUpperLeg); currentMeshes.push(leftUpperLeg); }
      
      const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
      
      const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
      if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
      
      // RIGHT LEG
      const rightHipPos = { x: rootX + PROPORTIONS.hipWidth, y: torsoBottom.y, z: rootZ };
      const rightKneePos = {
        x: rightHipPos.x + Math.sin(rightHipZ) * PROPORTIONS.upperLegLength,
        y: rightHipPos.y - Math.cos(rightHipZ) * PROPORTIONS.upperLegLength,
        z: rightHipPos.z
      };
      const rightAnklePos = {
        x: rightKneePos.x + Math.sin(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        y: rightKneePos.y - Math.cos(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
        z: rightKneePos.z
      };
      const rightToePos = {
        x: rightAnklePos.x,
        y: rightAnklePos.y - PROPORTIONS.footLength,
        z: rightAnklePos.z + 0.05
      };
      
      const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0xffaa44);
      if (rightUpperLeg) { scene.add(rightUpperLeg); currentMeshes.push(rightUpperLeg); }
      
      const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.9, 0xff9944);
      if (rightLowerLeg) { scene.add(rightLowerLeg); currentMeshes.push(rightLowerLeg); }
      
      const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
      if (rightFoot) { scene.add(rightFoot); currentMeshes.push(rightFoot); }
      
      // Joint spheres
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xff8888 });
      const jointGeo = new THREE.SphereGeometry(PROPORTIONS.jointRadius, 16, 16);
      
      const jointPositions = [
        leftShoulderPos, rightShoulderPos,
        leftElbowPos, rightElbowPos,
        leftHipPos, rightHipPos,
        leftKneePos, rightKneePos,
        leftAnklePos, rightAnklePos
      ];
      
      jointPositions.forEach(pos => {
        const sphere = new THREE.Mesh(jointGeo, jointMat);
        sphere.position.set(pos.x, pos.y, pos.z);
        scene.add(sphere);
        currentMeshes.push(sphere);
      });
    }
    
    // ============================================================
    // EXPOSED FUNCTION FOR PUPPETEER
    // ============================================================
    window.renderAtTime = function(time) {
      renderStickFigure(time);
      renderer.render(scene, camera);
      window.frameRendered = true;
    };
    
    // Initial render
    renderStickFigure(0);
    renderer.render(scene, camera);
    
    window.rendererReady = true;
    console.log('Renderer ready');
  </script>
</body>
</html>
  `;
}



// ============================================================
// Process Export Job with FFmpeg (FIXED for all formats)
// ============================================================
async function processExportJob1(jobId) {
  let browser = null;

  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });

    if (!job) return;

    await job.update({ status: 'processing' });

    const motionData = job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);

    // Generate HTML
    const htmlContent = generateRenderHTML(motionData, duration, format);
    const htmlPath = path.join(framesDir, `render_${jobId}.html`);
    fs.writeFileSync(htmlPath, htmlContent);

    // Launch Puppeteer
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium-browser',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0' });

    // Wait for animation completion
    await page.waitForFunction('window.complete === true', { timeout: duration * 1000 + 10000 });

    // Capture frames
    for (let i = 0; i <= totalFrames; i++) {
      const framePath = path.join(framesDir, `frame_${jobId}_${i.toString().padStart(4, '0')}.png`);
      const screenshot = await page.screenshot({ type: 'png' });
      fs.writeFileSync(framePath, screenshot);
    }

    // Output file
    const outputFilename = `export_${jobId}_${Date.now()}.${format}`;
    const outputPath = path.join(exportsDir, outputFilename);
    const relativePath = `/exports/${outputFilename}`;

    // FFmpeg command based on format
    await new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(path.join(framesDir, `frame_${jobId}_%04d.png`))
        .inputFPS(fps);
      
      // Format-specific options
      if (format === 'mp4') {
        command
          .outputOptions([
            '-c:v libx264',
            '-pix_fmt yuv420p',
            '-preset medium',
            '-crf 23',
            '-movflags +faststart'
          ]);
      } else if (format === 'webm') {
        command
          .outputOptions([
            '-c:v libvpx-vp9',
            '-pix_fmt yuv420p',
            '-crf 30',
            '-b:v 0',
            '-deadline realtime'
          ]);
      } else if (format === 'gif') {
        // For GIF, we need to use a different approach
        command
          .outputOptions([
            '-vf fps=15,scale=854:-1:flags=lanczos',
            '-c:v gif',
            '-loop 0'
          ]);
      }
      
      command
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });

    // Cleanup frames
    for (let i = 0; i <= totalFrames; i++) {
      const framePath = path.join(framesDir, `frame_${jobId}_${i.toString().padStart(4, '0')}.png`);
      try { fs.unlinkSync(framePath); } catch(e) {}
    }
    try { fs.unlinkSync(htmlPath); } catch(e) {}

    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date()
    });

    console.log(`✅ Export job ${jobId} completed: ${relativePath}`);

  } catch (error) {
    console.error(`❌ Export job ${jobId} failed:`, error);
    await ExportJob.update(
      { status: 'failed', error_message: error.message },
      { where: { id: jobId } }
    );
  } finally {
    if (browser) await browser.close();
  }
}
async function processExportJob2(jobId) {
  let browser = null;
  
  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });

    if (!job) return;

    await job.update({ status: 'processing' });

    const motionData = job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);

    // Generate HTML with frame capture capability
    const htmlContent = generateRenderHTML(motionData, duration, format);
    const htmlPath = path.join(framesDir, `render_${jobId}.html`);
    fs.writeFileSync(htmlPath, htmlContent);

    // Launch Puppeteer
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium-browser',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0' });

    // Wait for page to be ready
    await page.waitForFunction('window.rendererReady === true', { timeout: 10000 });

    // Capture frames sequentially with proper timing
    const frames = [];
    const frameInterval = 1000 / fps; // milliseconds per frame
    
    for (let i = 0; i <= totalFrames; i++) {
      const time = (i / totalFrames) * duration;
      
      // Send time to page and wait for render
      await page.evaluate((t) => {
        window.currentTime = t;
        window.needsRender = true;
      }, time);
      
      // Wait for the frame to be rendered
      await page.waitForFunction('window.frameRendered === true', { timeout: 5000 });
      await page.evaluate(() => { window.frameRendered = false; });
      
      // Capture screenshot
      const screenshot = await page.screenshot({ type: 'png' });
      const framePath = path.join(framesDir, `frame_${jobId}_${i.toString().padStart(4, '0')}.png`);
      fs.writeFileSync(framePath, screenshot);
      frames.push(framePath);
      
      // Log progress
      if (i % 30 === 0) {
        console.log(`Captured frame ${i}/${totalFrames} at time ${time.toFixed(2)}s`);
      }
    }

    // Generate video using FFmpeg
    const outputFilename = `export_${jobId}_${Date.now()}.${format}`;
    const outputPath = path.join(exportsDir, outputFilename);
    const relativePath = `/exports/${outputFilename}`;

    await new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(path.join(framesDir, `frame_${jobId}_%04d.png`))
        .inputFPS(fps);
      
      if (format === 'mp4') {
        command.outputOptions([
          '-c:v libx264',
          '-pix_fmt yuv420p',
          '-preset medium',
          '-crf 23',
          '-movflags +faststart'
        ]);
      } else if (format === 'webm') {
        command.outputOptions([
          '-c:v libvpx-vp9',
          '-pix_fmt yuv420p',
          '-crf 30',
          '-b:v 0',
          '-deadline realtime'
        ]);
      } else if (format === 'gif') {
        command
          .inputFPS(15)
          .outputOptions([
            '-vf fps=15,scale=854:-1:flags=lanczos',
            '-c:v gif',
            '-loop 0'
          ]);
      }
      
      command
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });

    // Cleanup frames
    frames.forEach(frame => {
      try { fs.unlinkSync(frame); } catch(e) {}
    });
    try { fs.unlinkSync(htmlPath); } catch(e) {}

    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date()
    });

    console.log(`✅ Export job ${jobId} completed: ${relativePath}`);

  } catch (error) {
    console.error(`❌ Export job ${jobId} failed:`, error);
    await ExportJob.update(
      { status: 'failed', error_message: error.message },
      { where: { id: jobId } }
    );
  } finally {
    if (browser) await browser.close();
  }
}
async function processExportJob3(jobId) {
  let browser = null;
  
  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });
    
    if (!job) return;
    
    await job.update({ status: 'processing' });
    
    const motionData = job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);
    
    // Generate HTML with frame capture capability
    const htmlContent = generateRenderHTML(motionData, duration, format);
    const htmlPath = path.join(framesDir, `render_${jobId}.html`);
    fs.writeFileSync(htmlPath, htmlContent);
    
    // Launch Puppeteer
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium-browser',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
    
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    page.setDefaultNavigationTimeout(120000);
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0' });
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded' });
    await page.goto(`file://${htmlPath}`, {
      waitUntil: 'domcontentloaded',
      timeout: 120000
    });
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });

    
    // Wait for page to be ready
    await page.waitForFunction('window.rendererReady === true', { timeout: 10000 });
    
    // Capture frames sequentially with proper timing
    const frames = [];
    
    for (let i = 0; i <= totalFrames; i++) {
      const time = (i / totalFrames) * duration;
      
      // FIXED: Use a dedicated function to set time and wait for render
      await page.evaluate((t) => {
        // Reset frameRendered BEFORE setting new time
        window.frameRendered = false;
        // Set the time (this will trigger renderFrame via the setter)
        window.currentTime = t;
      }, time);
      
      // Wait for the frame to be fully rendered
      await page.waitForFunction('window.frameRendered === true', { timeout: 30000 });
      
      // Small extra delay to ensure WebGL has completed
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // Capture screenshot
      const screenshot = await page.screenshot({ type: 'png' });
      const framePath = path.join(framesDir, `frame_${jobId}_${i.toString().padStart(4, '0')}.png`);
      fs.writeFileSync(framePath, screenshot);
      frames.push(framePath);
      
      // Log progress
      if (i % 30 === 0) {
        console.log(`Captured frame ${i}/${totalFrames} at time ${time.toFixed(2)}s`);
      }
    }
    
    // Generate video using FFmpeg
    const outputFilename = `export_${jobId}_${Date.now()}.${format}`;
    const outputPath = path.join(exportsDir, outputFilename);
    const relativePath = `/exports/${outputFilename}`;
    
    await new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(path.join(framesDir, `frame_${jobId}_%04d.png`))
        .inputFPS(fps);
      
      if (format === 'mp4') {
        command.outputOptions([
          '-c:v libx264',
          '-pix_fmt yuv420p',
          '-preset medium',
          '-crf 23',
          '-movflags +faststart'
        ]);
      } else if (format === 'webm') {
        command.outputOptions([
          '-c:v libvpx-vp9',
          '-pix_fmt yuv420p',
          '-crf 30',
          '-b:v 0',
          '-deadline realtime'
        ]);
      } else if (format === 'gif') {
        command
          .inputFPS(15)
          .outputOptions([
            '-vf fps=15,scale=854:-1:flags=lanczos',
            '-c:v gif',
            '-loop 0'
          ]);
      }
      
      command
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
    
    // Cleanup frames
    frames.forEach(frame => {
      try { fs.unlinkSync(frame); } catch(e) {}
    });
    try { fs.unlinkSync(htmlPath); } catch(e) {}
    
    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date()
    });
    
    console.log(`✅ Export job ${jobId} completed: ${relativePath}`);
    
  } catch (error) {
    console.error(`❌ Export job ${jobId} failed:`, error);
    await ExportJob.update(
      { status: 'failed', error_message: error.message },
      { where: { id: jobId } }
    );
  } finally {
    if (browser) await browser.close();
  }
}
async function processExportJob(jobId) {
  let browser = null;
  
  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });
    
    if (!job) return;
    
    await job.update({ status: 'processing' });
    
    // const motionData = job.Motion.animation_data;
    const motionData = typeof job.Motion.animation_data === 'string' 
    ? JSON.parse(job.Motion.animation_data) 
    : job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);
    
    // Generate HTML with frame capture capability
    const htmlContent = generateRenderHTML(motionData, duration, format);
    const htmlPath = path.join(framesDir, `render_${jobId}.html`);
    fs.writeFileSync(htmlPath, htmlContent);
    
    // Launch Puppeteer
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium-browser',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
    
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    page.setDefaultNavigationTimeout(120000);
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0' });
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded' });
    await page.goto(`file://${htmlPath}`, {
      waitUntil: 'domcontentloaded',
      timeout: 120000
    });
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });

    
    // Wait for page to be ready
    await page.waitForFunction('window.rendererReady === true', { timeout: 10000 });
    
    // Capture frames sequentially with proper timing
    const frames = [];
    
    for (let i = 0; i <= totalFrames; i++) {
      const time = (i / totalFrames) * duration;
      
      // FIXED: Use a dedicated function to set time and wait for render
      await page.evaluate((t) => {
        // Reset frameRendered BEFORE setting new time
        window.frameRendered = false;
        // Set the time (this will trigger renderFrame via the setter)
        window.currentTime = t;
      }, time);
      
      // Wait for the frame to be fully rendered
      await page.waitForFunction('window.frameRendered === true', { timeout: 30000 });
      
      // Small extra delay to ensure WebGL has completed
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // Capture screenshot
      const screenshot = await page.screenshot({ type: 'png' });
      const framePath = path.join(framesDir, `frame_${jobId}_${i.toString().padStart(4, '0')}.png`);
      fs.writeFileSync(framePath, screenshot);
      frames.push(framePath);
      
      // Log progress
      if (i % 30 === 0) {
        console.log(`Captured frame ${i}/${totalFrames} at time ${time.toFixed(2)}s`);
      }
    }
    
    // Generate video using FFmpeg
    const outputFilename = `export_${jobId}_${Date.now()}.${format}`;
    const outputPath = path.join(exportsDir, outputFilename);
    const relativePath = `/exports/${outputFilename}`;
    
    await new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(path.join(framesDir, `frame_${jobId}_%04d.png`))
        .inputFPS(fps);
      
      if (format === 'mp4') {
        command.outputOptions([
          '-c:v libx264',
          '-pix_fmt yuv420p',
          '-preset medium',
          '-crf 23',
          '-movflags +faststart'
        ]);
      } else if (format === 'webm') {
        command.outputOptions([
          '-c:v libvpx-vp9',
          '-pix_fmt yuv420p',
          '-crf 30',
          '-b:v 0',
          '-deadline realtime'
        ]);
      } else if (format === 'gif') {
        command
          .inputFPS(15)
          .outputOptions([
            '-vf fps=15,scale=854:-1:flags=lanczos',
            '-c:v gif',
            '-loop 0'
          ]);
      }
      
      command
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
    
    // Cleanup frames
    frames.forEach(frame => {
      try { fs.unlinkSync(frame); } catch(e) {}
    });
    try { fs.unlinkSync(htmlPath); } catch(e) {}
    
    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date()
    });
    
    console.log(`✅ Export job ${jobId} completed: ${relativePath}`);
    
  } catch (error) {
    console.error(`❌ Export job ${jobId} failed:`, error);
    await ExportJob.update(
      { status: 'failed', error_message: error.message },
      { where: { id: jobId } }
    );
  } finally {
    if (browser) await browser.close();
  }
}
async function processExportJob5(jobId) {
  let browser = null;
  
  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });
    
    if (!job) return;
    
    await job.update({ status: 'processing' });
    
    const motionData = job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);
    
    // Generate HTML with frame capture capability
    const htmlContent = generateRenderHTML(motionData, duration, format);
    const htmlPath = path.join(framesDir, `render_${jobId}.html`);
    fs.writeFileSync(htmlPath, htmlContent);
    
    // Launch Puppeteer
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium-browser',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
    
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    page.setDefaultNavigationTimeout(120000);
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0' });
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded' });
    await page.goto(`file://${htmlPath}`, {
      waitUntil: 'domcontentloaded',
      timeout: 120000
    });
    // await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });

    
    // Wait for page to be ready
    await page.waitForFunction('window.rendererReady === true', { timeout: 10000 });
    
    // Capture frames sequentially with proper timing
    const frames = [];
    
    for (let i = 0; i <= totalFrames; i++) {
      const time = (i / totalFrames) * duration;
      
      // FIXED: Use a dedicated function to set time and wait for render
      await page.evaluate((t) => {
        // Reset frameRendered BEFORE setting new time
        window.frameRendered = false;
        // Set the time (this will trigger renderFrame via the setter)
        window.currentTime = t;
      }, time);
      
      // Wait for the frame to be fully rendered
      await page.waitForFunction('window.frameRendered === true', { timeout: 30000 });
      
      // Small extra delay to ensure WebGL has completed
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // Capture screenshot
      const screenshot = await page.screenshot({ type: 'png' });
      const framePath = path.join(framesDir, `frame_${jobId}_${i.toString().padStart(4, '0')}.png`);
      fs.writeFileSync(framePath, screenshot);
      frames.push(framePath);
      
      // Log progress
      if (i % 30 === 0) {
        console.log(`Captured frame ${i}/${totalFrames} at time ${time.toFixed(2)}s`);
      }
    }
    
    // Generate video using FFmpeg
    const outputFilename = `export_${jobId}_${Date.now()}.${format}`;
    const outputPath = path.join(exportsDir, outputFilename);
    const relativePath = `/exports/${outputFilename}`;
    
    await new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(path.join(framesDir, `frame_${jobId}_%04d.png`))
        .inputFPS(fps);
      
      if (format === 'mp4') {
        command.outputOptions([
          '-c:v libx264',
          '-pix_fmt yuv420p',
          '-preset medium',
          '-crf 23',
          '-movflags +faststart'
        ]);
      } else if (format === 'webm') {
        command.outputOptions([
          '-c:v libvpx-vp9',
          '-pix_fmt yuv420p',
          '-crf 30',
          '-b:v 0',
          '-deadline realtime'
        ]);
      } else if (format === 'gif') {
        command
          .inputFPS(15)
          .outputOptions([
            '-vf fps=15,scale=854:-1:flags=lanczos',
            '-c:v gif',
            '-loop 0'
          ]);
      }
      
      command
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
    
    // Cleanup frames
    frames.forEach(frame => {
      try { fs.unlinkSync(frame); } catch(e) {}
    });
    try { fs.unlinkSync(htmlPath); } catch(e) {}
    
    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date()
    });
    
    console.log(`✅ Export job ${jobId} completed: ${relativePath}`);
    
  } catch (error) {
    console.error(`❌ Export job ${jobId} failed:`, error);
    await ExportJob.update(
      { status: 'failed', error_message: error.message },
      { where: { id: jobId } }
    );
  } finally {
    if (browser) await browser.close();
  }
}
async function processExportJob6(jobId) {
  let browser = null;
  
  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });
    
    if (!job) return;
    
    await job.update({ status: 'processing' });
    
    // const motionData = job.Motion.animation_data;
    // const motionData = JSON.parse(job.Motion.animation_data);
    const motionData = typeof job.Motion.animation_data === 'string' 
    ? JSON.parse(job.Motion.animation_data) 
    : job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);
    
    // Generate HTML with continuous animation
    const htmlContent = generateRenderHTML6(motionData, duration, format);
    const htmlPath = path.join(framesDir, `render_${jobId}.html`);
    fs.writeFileSync(htmlPath, htmlContent);
    
    // Launch Puppeteer
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium-browser',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
    
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    
    // Wait a bit for Three.js to initialize
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Capture frames at specific time intervals
    const frames = [];
    const frameInterval = 1000 / fps; // milliseconds per frame
    
    for (let i = 0; i <= totalFrames; i++) {
      const targetTime = (i / totalFrames) * duration;
      
      // Use evaluate to set the current time in the page
      await page.evaluate((targetTime) => {
        // The animation loop uses this variable
        window.manualTime = targetTime;
        window.useManualTime = true;
      }, targetTime);
      
      // Wait for the frame to render
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // Capture screenshot
      const screenshot = await page.screenshot({ type: 'png' });
      const framePath = path.join(framesDir, `frame_${jobId}_${i.toString().padStart(4, '0')}.png`);
      fs.writeFileSync(framePath, screenshot);
      frames.push(framePath);
      
      // Log progress
      if (i % 30 === 0) {
        console.log(`Captured frame ${i}/${totalFrames} at time ${targetTime.toFixed(2)}s`);
      }
    }
    
    // Generate video using FFmpeg
    const outputFilename = `export_${jobId}_${Date.now()}.${format}`;
    const outputPath = path.join(exportsDir, outputFilename);
    const relativePath = `/exports/${outputFilename}`;
    
    await new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(path.join(framesDir, `frame_${jobId}_%04d.png`))
        .inputFPS(fps);
      
      if (format === 'mp4') {
        command.outputOptions([
          '-c:v libx264',
          '-pix_fmt yuv420p',
          '-preset medium',
          '-crf 23',
          '-movflags +faststart'
        ]);
      } else if (format === 'webm') {
        command.outputOptions([
          '-c:v libvpx-vp9',
          '-pix_fmt yuv420p',
          '-crf 30',
          '-b:v 0',
          '-deadline realtime'
        ]);
      } else if (format === 'gif') {
        command
          .inputFPS(15)
          .outputOptions([
            '-vf fps=15,scale=854:-1:flags=lanczos',
            '-c:v gif',
            '-loop 0'
          ]);
      }
      
      command
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
    
    // Cleanup frames
    frames.forEach(frame => {
      try { fs.unlinkSync(frame); } catch(e) {}
    });
    try { fs.unlinkSync(htmlPath); } catch(e) {}
    
    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date()
    });
    
    console.log(`✅ Export job ${jobId} completed: ${relativePath}`);
    
  } catch (error) {
    console.error(`❌ Export job ${jobId} failed:`, error);
    await ExportJob.update(
      { status: 'failed', error_message: error.message },
      { where: { id: jobId } }
    );
  } finally {
    if (browser) await browser.close();
  }
}
async function processExportJob7(jobId) {
  let browser = null;
  
  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });
    
    if (!job) return;
    
    await job.update({ status: 'processing' });
    
    // const motionData = JSON.parse(job.Motion.animation_data);
    const motionData = typeof job.Motion.animation_data === 'string' 
    ? JSON.parse(job.Motion.animation_data) 
    : job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);
    
    console.log(`📹 Starting export for job ${jobId}`);
    console.log(`   Duration: ${duration}s, FPS: ${fps}, Total frames: ${totalFrames}`);
    
    // Generate HTML for SINGLE FRAME rendering (not continuous animation)
    const htmlContent = generateSingleFrameHTML(motionData, duration);
    const htmlPath = path.join(framesDir, `render_${jobId}.html`);
    fs.writeFileSync(htmlPath, htmlContent);
    
    // Launch Puppeteer
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium-browser',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
    
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle0', timeout: 30000 });
    
    // Wait for Three.js to initialize
    await page.waitForFunction('window.rendererReady === true', { timeout: 50000 });
    
    const frames = [];
    
    // Render each frame individually
    for (let frameIndex = 0; frameIndex <= totalFrames; frameIndex++) {
      const time = (frameIndex / totalFrames) * duration;
      
      console.log(`   Rendering frame ${frameIndex}/${totalFrames} at time ${time.toFixed(3)}s`);
      
      // Set the time and render
      await page.evaluate((t) => {
        window.renderAtTime(t);
      }, time);
      
      // Wait for render to complete
      await page.waitForFunction('window.frameRendered === true', { timeout: 5000 });
      
      // Reset flag
      await page.evaluate(() => {
        window.frameRendered = false;
      });
      
      // Small delay to ensure WebGL has finished
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Capture screenshot
      const screenshot = await page.screenshot({ type: 'png' });
      const framePath = path.join(framesDir, `frame_${jobId}_${frameIndex.toString().padStart(4, '0')}.png`);
      fs.writeFileSync(framePath, screenshot);
      frames.push(framePath);
    }
    
    console.log(`   Generating ${format} video...`);
    
    // Generate video using FFmpeg
    const outputFilename = `export_${jobId}_${Date.now()}.${format}`;
    const outputPath = path.join(exportsDir, outputFilename);
    const relativePath = `/exports/${outputFilename}`;
    
    await new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(path.join(framesDir, `frame_${jobId}_%04d.png`))
        .inputFPS(fps);
      
      if (format === 'mp4') {
        command.outputOptions([
          '-c:v libx264',
          '-pix_fmt yuv420p',
          '-preset medium',
          '-crf 23',
          '-movflags +faststart'
        ]);
      } else if (format === 'webm') {
        command.outputOptions([
          '-c:v libvpx-vp9',
          '-pix_fmt yuv420p',
          '-crf 30',
          '-b:v 0',
          '-deadline realtime'
        ]);
      } else if (format === 'gif') {
        command
          .inputFPS(15)
          .outputOptions([
            '-vf fps=15,scale=854:-1:flags=lanczos',
            '-c:v gif',
            '-loop 0'
          ]);
      }
      
      command
        .output(outputPath)
        .on('end', resolve)
        .on('error', reject)
        .run();
    });
    
    // Cleanup
    frames.forEach(frame => {
      try { fs.unlinkSync(frame); } catch(e) {}
    });
    try { fs.unlinkSync(htmlPath); } catch(e) {}
    
    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date()
    });
    
    console.log(`✅ Export job ${jobId} completed: ${relativePath} (${frames.length} frames)`);
    
  } catch (error) {
    console.error(`❌ Export job ${jobId} failed:`, error);
    await ExportJob.update(
      { status: 'failed', error_message: error.message },
      { where: { id: jobId } }
    );
  } finally {
    if (browser) await browser.close();
  }
}


// ============================================================
// Routes
// ============================================================

// Create export job
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { motion_id, format, options } = req.body;
    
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
    // processExportJob(job.id);
    // processExportJob6(job.id);
    processExportJob7(job.id);
    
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
    
    const filePath = path.join(exportsDir, path.basename(job.output_url));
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

module.exports = router;