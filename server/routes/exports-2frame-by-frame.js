// server/routes/exports.js - Updated for shared skeleton system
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
ffmpeg.setFfmpegPath('/usr/bin/ffmpeg');

const exportsDir = path.join(__dirname, '../public/exports');
const framesDir = path.join(__dirname, 'temp_frames');

// Ensure directories exist
if (!fs.existsSync(exportsDir)) {
  fs.mkdirSync(exportsDir, { recursive: true });
}
if (!fs.existsSync(framesDir)) {
  fs.mkdirSync(framesDir, { recursive: true });
}

// ============================================================
// Helper: Generate Render HTML with FULL stick figure using shared skeleton
// ============================================================
function generateRenderHTML(motionData, duration, format) {
  // Ensure joints object exists
  const joints = motionData.joints || {};
  
  return `<!DOCTYPE html>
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
        // PROPORTIONS (Matches MotionEditor sharedSkeleton.js)
        // ============================================================
        const H = 0.5;
        const PROPORTIONS = {
        headRadius: 0.5 * H,
        neckLength: 0.25 * H,
        pelvisToWaist: 0.25 * H,
        waistToChest: 0.75 * H,
        chestWidth: 0.25 * H,
        pelvisWidth: 0.28 * H,
        pelvisHeight: 0.15 * H,
        upperArmLength: 0.65 * H,
        lowerArmLength: 0.60 * H,
        armThickness: 0.07 * H,
        upperLegLength: 1.25 * H,
        lowerLegLength: 1.25 * H,
        legThickness: 0.08 * H,
        footLength: 0.25 * H,
        jointRadius: 0.05 * H,
        bindPoseRootY: 1.25,
        };
        
        // ============================================================
        // SETUP SCENE
        // ============================================================
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x1a1a2e);
        
        const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
        camera.position.set(3, 2, 5);
        camera.lookAt(0, 1.25, 0);
        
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
        
        // Grid helper at ground level
        const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
        gridHelper.position.y = 0;
        scene.add(gridHelper);
        
        // Ground plane
        const groundPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 20),
        new THREE.MeshStandardMaterial({ color: 0x1a1a2e, side: THREE.DoubleSide, transparent: true, opacity: 0.3 })
        );
        groundPlane.rotation.x = -Math.PI / 2;
        groundPlane.position.y = -0.01;
        scene.add(groundPlane);
        
        // ============================================================
        // MOTION DATA
        // ============================================================
        const motionData = ${JSON.stringify(motionData)};
        const duration = ${duration};
        const jointsData = motionData.joints || {};
        
        // ============================================================
        // HELPER: Sample keyframes (linear interpolation)
        // ============================================================
        function sampleKeyframes(keyframes, time) {
        if (!keyframes || !Array.isArray(keyframes) || keyframes.length === 0) return 0;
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
        const joint = jointsData[jointName];
        if (!joint || !joint[axis] || joint[axis].length === 0) return 0;
        return sampleKeyframes(joint[axis], time);
        }
        
        // ============================================================
        // HELPER: Get root position
        // ============================================================
        function getRootPosition(time) {
        if (!motionData.rootPosition) return { x: 0, y: PROPORTIONS.bindPoseRootY, z: 0 };
        return {
            x: sampleKeyframes(motionData.rootPosition.x, time),
            y: sampleKeyframes(motionData.rootPosition.y, time),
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
        // MAIN RENDER FUNCTION - Matches shared skeleton hierarchy
        // ============================================================
        function renderStickFigure(time) {
        clearMeshes();
        
        // Get root position (pelvis)
        const rootPos = getRootPosition(time);
        const pelvisPos = { x: rootPos.x, y: rootPos.y, z: rootPos.z };
        
        // Get joint rotations
        const waistRotZ = getJointRotation('waist', 'z', time);
        const chestRotZ = getJointRotation('chest', 'z', time);
        const neckRotZ = getJointRotation('neck', 'z', time);
        const headRotZ = getJointRotation('head', 'z', time);
        
        const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
        const leftElbowZ = getJointRotation('leftElbow', 'z', time);
        const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
        const rightElbowZ = getJointRotation('rightElbow', 'z', time);
        const leftHipZ = getJointRotation('leftHip', 'z', time);
        const leftKneeZ = getJointRotation('leftKnee', 'z', time);
        const rightHipZ = getJointRotation('rightHip', 'z', time);
        const rightKneeZ = getJointRotation('rightKnee', 'z', time);
        
        // Accumulated angles
        const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
        const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
        const leftKneeAccumulated = leftHipZ + leftKneeZ;
        const rightKneeAccumulated = rightHipZ + rightKneeZ;
        const chestAccumulated = waistRotZ + chestRotZ;
        const neckAccumulated = chestAccumulated + neckRotZ;
        const headAccumulated = neckAccumulated + headRotZ;
        
        // ===== PELVIS =====
        const pelvisBox = new THREE.Mesh(
            new THREE.BoxGeometry(PROPORTIONS.pelvisWidth, PROPORTIONS.pelvisHeight, PROPORTIONS.pelvisWidth * 0.8),
            new THREE.MeshStandardMaterial({ color: 0xff8866 })
        );
        pelvisBox.position.set(pelvisPos.x, pelvisPos.y, pelvisPos.z);
        scene.add(pelvisBox);
        currentMeshes.push(pelvisBox);
        
        // ===== WAIST (between pelvis and chest) =====
        const waistOffset = PROPORTIONS.pelvisToWaist;
        const waistPos = { x: pelvisPos.x, y: pelvisPos.y + waistOffset, z: pelvisPos.z };
        
        // ===== CHEST =====
        const chestOffset = PROPORTIONS.waistToChest;
        const chestPos = { x: pelvisPos.x, y: waistPos.y + chestOffset, z: pelvisPos.z };
        
        // Waist to Chest connection
        const chestBone = createCylinderBetween(waistPos, chestPos, PROPORTIONS.armThickness, 0xffcc88);
        if (chestBone) { scene.add(chestBone); currentMeshes.push(chestBone); }
        
        // ===== NECK =====
        const neckOffset = PROPORTIONS.waistToChest * 0.5;
        const neckPos = { x: pelvisPos.x, y: chestPos.y + neckOffset, z: pelvisPos.z };
        const neckBone = createCylinderBetween(chestPos, neckPos, PROPORTIONS.neckRadius, 0xffdd99);
        if (neckBone) { scene.add(neckBone); currentMeshes.push(neckBone); }
        
        // ===== HEAD =====
        const headOffset = PROPORTIONS.neckLength;
        const headCenter = { x: pelvisPos.x, y: neckPos.y + headOffset, z: pelvisPos.z };
        const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
        const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.set(headCenter.x, headCenter.y, headCenter.z);
        scene.add(head);
        currentMeshes.push(head);
        
        // Eyes
        const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
        const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
        leftEye.position.set(pelvisPos.x - 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
        scene.add(leftEye);
        currentMeshes.push(leftEye);
        
        const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), eyeMat);
        rightEye.position.set(pelvisPos.x + 0.12, headCenter.y + 0.05, headCenter.z + PROPORTIONS.headRadius - 0.02);
        scene.add(rightEye);
        currentMeshes.push(rightEye);
        
        const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
        const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
        leftPupil.position.set(pelvisPos.x - 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
        scene.add(leftPupil);
        currentMeshes.push(leftPupil);
        
        const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 16), pupilMat);
        rightPupil.position.set(pelvisPos.x + 0.12, headCenter.y + 0.04, headCenter.z + PROPORTIONS.headRadius + 0.02);
        scene.add(rightPupil);
        currentMeshes.push(rightPupil);
        
        // ===== LEFT ARM =====
        const leftShoulderPos = { x: pelvisPos.x - PROPORTIONS.chestWidth, y: chestPos.y - 0.1, z: pelvisPos.z };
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
        
        const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.8, 0xff9944);
        if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
        
        // ===== RIGHT ARM =====
        const rightShoulderPos = { x: pelvisPos.x + PROPORTIONS.chestWidth, y: chestPos.y - 0.1, z: pelvisPos.z };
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
        
        const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.8, 0xff9944);
        if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
        
        // ===== LEFT LEG =====
        const leftHipPos = { x: pelvisPos.x - PROPORTIONS.pelvisWidth, y: pelvisPos.y, z: pelvisPos.z };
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
        
        const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.8, 0xff9944);
        if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
        
        const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
        if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
        
        // ===== RIGHT LEG =====
        const rightHipPos = { x: pelvisPos.x + PROPORTIONS.pelvisWidth, y: pelvisPos.y, z: pelvisPos.z };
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
        
        const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.8, 0xff9944);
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
            leftAnklePos, rightAnklePos,
            chestPos, neckPos
        ];
        
        jointPositions.forEach(pos => {
            const sphere = new THREE.Mesh(jointGeo, jointMat);
            sphere.position.set(pos.x, pos.y, pos.z);
            scene.add(sphere);
            currentMeshes.push(sphere);
        });
        }
        
        // ============================================================
        // FRAME RENDERING
        // ============================================================
        let currentTime = 0;
        let animationFrameId = null;
        
        function renderFrame() {
        renderStickFigure(currentTime);
        renderer.render(scene, camera);
        window.frameRendered = true;
        }
        
        // Expose control for Puppeteer
        Object.defineProperty(window, 'currentTime', {
        set(value) {
            currentTime = Math.min(Math.max(0, value), duration);
            renderFrame();
        },
        get() { return currentTime; }
        });
        
        // Initial render
        renderStickFigure(0);
        renderer.render(scene, camera);
        
        window.rendererReady = true;
        window.frameRendered = true;
        
        console.log('Renderer ready, duration:', duration);
    </script>
    </body>
    </html>`;
}

// ============================================================
// Process Export Job with FFmpeg
// ============================================================
async function processExportJob(jobId) {
  let browser = null;
  
  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });
    
    if (!job) return;
    
    await job.update({ status: 'processing' });
    
    const motionData = typeof job.Motion.animation_data === 'string' 
      ? JSON.parse(job.Motion.animation_data) 
      : job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);
    
    console.log(`📹 Starting export for job ${jobId}`);
    console.log(`   Duration: ${duration}s, FPS: ${fps}, Total frames: ${totalFrames}`);
    
    // Generate HTML for frame-by-frame rendering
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
    await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    
    // Wait for Three.js to initialize
    await page.waitForFunction('window.rendererReady === true', { timeout: 30000 });
    
    const frames = [];
    
    // Render each frame individually
    for (let frameIndex = 0; frameIndex <= totalFrames; frameIndex++) {
      const time = (frameIndex / totalFrames) * duration;
      
      console.log(`   Rendering frame ${frameIndex}/${totalFrames} at time ${time.toFixed(3)}s`);
      
      // Set the time (this triggers renderFrame via the setter)
      await page.evaluate((t) => {
        window.frameRendered = false;
        window.currentTime = t;
      }, time);
      
      // Wait for render to complete
      await page.waitForFunction('window.frameRendered === true', { timeout: 10000 });
      
      // Capture screenshot
      const screenshot = await page.screenshot({ type: 'png' });
      const framePath = path.join(framesDir, `frame_${jobId}_${frameIndex.toString().padStart(4, '0')}.png`);
      fs.writeFileSync(framePath, screenshot);
      frames.push(framePath);
      
      // Update progress
      const progressPercent = Math.round((frameIndex / totalFrames) * 100);
      await job.update({ 
        error_message: `Rendering frame ${frameIndex}/${totalFrames} (${progressPercent}%)` 
      });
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
    
    // Cleanup frames
    frames.forEach(frame => {
      try { fs.unlinkSync(frame); } catch(e) {}
    });
    try { fs.unlinkSync(htmlPath); } catch(e) {}
    
    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date(),
      error_message: null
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