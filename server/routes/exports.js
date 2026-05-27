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

// ============================================================
// Process Export Job with FFmpeg (FIXED for all formats)
// ============================================================
async function processExportJob(jobId) {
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