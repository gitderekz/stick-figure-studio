// server/routes/exports.js - COMPLETELY FIXED with proper escaping
const express = require('express');
const { Op } = require('sequelize');
const Motion = require('../models/Motion');
const ExportJob = require('../models/ExportJob');
const { authenticateToken } = require('../middleware/auth');
const router = express.Router();
const puppeteer = require('puppeteer');
const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');

ffmpeg.setFfmpegPath('/usr/bin/ffmpeg');

const exportsDir = path.join(__dirname, '../public/exports');
const framesDir = path.join(__dirname, 'temp_frames');

if (!fs.existsSync(exportsDir)) fs.mkdirSync(exportsDir, { recursive: true });
if (!fs.existsSync(framesDir)) fs.mkdirSync(framesDir, { recursive: true });

// ============================================================
// SHARED RENDERER - ESCAPED FOR TEMPLATE LITERAL SAFETY
// ============================================================

function generateRenderHTML(motionData, duration, format, width = 1920, height = 1080) {
  // Escape any backticks in motion data
  const motionDataStr = JSON.stringify(motionData).replace(/`/g, '\\`');
  
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { margin: 0; overflow: hidden; background: #1a1a2e; font-family: monospace; }
    canvas { display: block; }
    .info {
      position: absolute;
      bottom: 10px;
      left: 10px;
      color: white;
      font-size: 12px;
      background: rgba(0,0,0,0.6);
      padding: 6px 12px;
      border-radius: 8px;
      pointer-events: none;
      z-index: 100;
      font-family: monospace;
    }
    .progress {
      position: absolute;
      bottom: 10px;
      right: 10px;
      color: #4ade80;
      font-size: 12px;
      background: rgba(0,0,0,0.6);
      padding: 6px 12px;
      border-radius: 8px;
      font-family: monospace;
    }
  </style>
</head>
<body>
  <div class="info">🎬 Exporting: ${motionData.name || 'Animation'} | ${duration}s | ${format.toUpperCase()}</div>
  <div class="progress" id="progress">Initializing...</div>

  <script type="importmap">
    {
      "imports": {
        "three": "https://unpkg.com/three@0.128.0/build/three.module.js"
      }
    }
  </script>

  <script type="module">
    import * as THREE from 'three';
    
    // ============================================================
    // PROPORTIONS - IDENTICAL to MotionEditor's sharedSkeleton.js
    // ============================================================
    const H = 0.5;
    const PROPORTIONS = {
      headRadius: 0.5 * H,
      neckLength: 0.25 * H,
      neckRadius: 0.08 * H,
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
      pelvisColor: '#ff8866',
      waistColor: '#ffaa77',
      chestColor: '#ffcc88',
      neckColor: '#ffdd99',
      headColor: '#ffeeaa',
      bindPoseRootY: 1.25,
    };
    
    // ============================================================
    // JOINT DEFINITIONS - IDENTICAL to MotionEditor
    // ============================================================
    const JOINTS = [
      { name: 'pelvis', parent: null, offset: { x: 0, y: 0, z: 0 } },
      { name: 'waist', parent: 'pelvis', offset: { x: 0, y: PROPORTIONS.pelvisToWaist, z: 0 } },
      { name: 'chest', parent: 'waist', offset: { x: 0, y: PROPORTIONS.waistToChest, z: 0 } },
      { name: 'neck', parent: 'chest', offset: { x: 0, y: PROPORTIONS.waistToChest * 0.5, z: 0 } },
      { name: 'head', parent: 'neck', offset: { x: 0, y: PROPORTIONS.neckLength, z: 0 } },
      { name: 'leftShoulder', parent: 'chest', offset: { x: -PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
      { name: 'leftElbow', parent: 'leftShoulder', offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
      { name: 'leftWrist', parent: 'leftElbow', offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
      { name: 'rightShoulder', parent: 'chest', offset: { x: PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
      { name: 'rightElbow', parent: 'rightShoulder', offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
      { name: 'rightWrist', parent: 'rightElbow', offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
      { name: 'leftHip', parent: 'pelvis', offset: { x: -PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
      { name: 'leftKnee', parent: 'leftHip', offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
      { name: 'leftAnkle', parent: 'leftKnee', offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
      { name: 'leftFoot', parent: 'leftAnkle', offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
      { name: 'rightHip', parent: 'pelvis', offset: { x: PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
      { name: 'rightKnee', parent: 'rightHip', offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
      { name: 'rightAnkle', parent: 'rightKnee', offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
      { name: 'rightFoot', parent: 'rightAnkle', offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
    ];
    
    // ============================================================
    // SETUP SCENE
    // ============================================================
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    
    const camera = new THREE.PerspectiveCamera(45, ${width / height}, 0.1, 1000);
    camera.position.set(3, 2.5, 4);
    camera.lookAt(0, 1.25, 0);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(${width}, ${height});
    renderer.setPixelRatio(2);
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060, 0.6);
    scene.add(ambientLight);
    
    const mainLight = new THREE.DirectionalLight(0xffffff, 1);
    mainLight.position.set(5, 10, 7);
    mainLight.castShadow = true;
    scene.add(mainLight);
    
    const fillLight = new THREE.PointLight(0x4466cc, 0.4);
    fillLight.position.set(-2, 3, 4);
    scene.add(fillLight);
    
    const backLight = new THREE.PointLight(0xffaa66, 0.3);
    backLight.position.set(0, 2, -3);
    scene.add(backLight);
    
    // Grid helper
    const gridHelper = new THREE.GridHelper(15, 20, 0x3f51b5, 0x2a2a4e);
    gridHelper.position.y = 0;
    scene.add(gridHelper);
    
    // Ground plane
    const groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 15),
      new THREE.MeshStandardMaterial({ color: 0x1a1a2e, side: THREE.DoubleSide, transparent: true, opacity: 0.3 })
    );
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = -0.01;
    scene.add(groundPlane);
    
    // ============================================================
    // MOTION DATA
    // ============================================================
    const motionData = ${motionDataStr};
    const duration = ${duration};
    const jointsData = motionData.joints || {};
    
    // ============================================================
    // HELPER FUNCTIONS
    // ============================================================
    function sampleKeyframes(keyframes, time) {
      if (!keyframes || !Array.isArray(keyframes) || keyframes.length === 0) return 0;
      if (keyframes.length === 1) return keyframes[0][1];
      
      let animTime = time;
      if (animTime > duration) animTime = duration;
      
      let prev = keyframes[0];
      let next = keyframes[keyframes.length - 1];
      
      for (let i = 0; i < keyframes.length - 1; i++) {
        if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
          prev = keyframes[i];
          next = keyframes[i + 1];
          break;
        }
      }
      
      if (prev[0] === next[0]) return prev[1];
      const t = (animTime - prev[0]) / (next[0] - prev[0]);
      return prev[1] + t * (next[1] - prev[1]);
    }
    
    function getJointRotation(jointName, axis, time) {
      const joint = jointsData[jointName];
      if (!joint || !joint[axis] || joint[axis].length === 0) return 0;
      return sampleKeyframes(joint[axis], time);
    }
    
    function getRootPosition(time) {
      if (!motionData.rootPosition) return { x: 0, y: PROPORTIONS.bindPoseRootY, z: 0 };
      return {
        x: sampleKeyframes(motionData.rootPosition.x, time),
        y: sampleKeyframes(motionData.rootPosition.y, time),
        z: sampleKeyframes(motionData.rootPosition.z, time)
      };
    }
    
    function createCylinderBetween(p1, p2, radius, color) {
      if (!p1 || !p2) return null;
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
      const material = new THREE.MeshStandardMaterial({ color: color, roughness: 0.4, metalness: 0.1 });
      const cylinder = new THREE.Mesh(geometry, material);
      cylinder.position.copy(center);
      cylinder.quaternion.copy(quaternion);
      return cylinder;
    }
    
    // ============================================================
    // FK COMPUTATION
    // ============================================================
    function computeWorldPositions(rotations, rootPos) {
      const positions = new Map();
      const worldRots = new Map();
      
      JOINTS.forEach(joint => {
        const rot = rotations[joint.name] || { x: 0, y: 0, z: 0 };
        const offset = joint.offset;
        
        if (joint.parent === null) {
          positions.set(joint.name, { x: rootPos.x, y: rootPos.y, z: rootPos.z });
          worldRots.set(joint.name, rot);
        } else {
          const parentPos = positions.get(joint.parent);
          const parentRot = worldRots.get(joint.parent);
          
          if (parentPos && parentRot) {
            const cosZ = Math.cos(parentRot.z);
            const sinZ = Math.sin(parentRot.z);
            const rotatedOffset = {
              x: offset.x * cosZ - offset.y * sinZ,
              y: offset.x * sinZ + offset.y * cosZ,
              z: offset.z
            };
            
            positions.set(joint.name, {
              x: parentPos.x + rotatedOffset.x,
              y: parentPos.y + rotatedOffset.y,
              z: parentPos.z + rotatedOffset.z
            });
            
            worldRots.set(joint.name, {
              x: parentRot.x + rot.x,
              y: parentRot.y + rot.y,
              z: parentRot.z + rot.z
            });
          }
        }
      });
      
      return { positions, worldRots };
    }
    
    // ============================================================
    // RENDER FUNCTION
    // ============================================================
    let currentMeshes = [];
    let lastRenderedTime = -1;
    
    function clearMeshes() {
      currentMeshes.forEach(mesh => {
        if (mesh.parent) scene.remove(mesh);
      });
      currentMeshes = [];
    }
    
    function renderStickFigure(time) {
      if (Math.abs(time - lastRenderedTime) < 0.001 && lastRenderedTime !== -1) return;
      lastRenderedTime = time;
      clearMeshes();
      
      const rootPos = getRootPosition(time);
      
      const rotations = {};
      JOINTS.forEach(joint => {
        rotations[joint.name] = {
          x: getJointRotation(joint.name, 'x', time),
          y: getJointRotation(joint.name, 'y', time),
          z: getJointRotation(joint.name, 'z', time)
        };
      });
      
      const { positions, worldRots } = computeWorldPositions(rotations, rootPos);
      const getPos = (name) => positions.get(name) || { x: 0, y: 0, z: 0 };
      
      // Pelvis
      const pelvisPos = getPos('pelvis');
      const pelvisGeo = new THREE.BoxGeometry(PROPORTIONS.pelvisWidth, PROPORTIONS.pelvisHeight, PROPORTIONS.pelvisWidth * 0.8);
      const pelvisMat = new THREE.MeshStandardMaterial({ color: PROPORTIONS.pelvisColor, roughness: 0.3 });
      const pelvis = new THREE.Mesh(pelvisGeo, pelvisMat);
      pelvis.position.set(pelvisPos.x, pelvisPos.y, pelvisPos.z);
      scene.add(pelvis);
      currentMeshes.push(pelvis);
      
      // Waist to Chest
      const waistPos = getPos('waist');
      const chestPos = getPos('chest');
      const chestBone = createCylinderBetween(waistPos, chestPos, PROPORTIONS.armThickness, PROPORTIONS.chestColor);
      if (chestBone) { scene.add(chestBone); currentMeshes.push(chestBone); }
      
      // Neck
      const neckPos = getPos('neck');
      const neckBone = createCylinderBetween(chestPos, neckPos, PROPORTIONS.neckRadius, PROPORTIONS.neckColor);
      if (neckBone) { scene.add(neckBone); currentMeshes.push(neckBone); }
      
      // Head
      const headPos = getPos('head');
      const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
      const headMat = new THREE.MeshStandardMaterial({ color: PROPORTIONS.headColor, roughness: 0.2 });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(headPos.x, headPos.y + PROPORTIONS.headRadius, headPos.z);
      scene.add(head);
      currentMeshes.push(head);
      
      // Eyes
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
      const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 24), eyeMat);
      leftEye.position.set(headPos.x - 0.12, headPos.y + PROPORTIONS.headRadius + 0.08, headPos.z + PROPORTIONS.headRadius - 0.02);
      scene.add(leftEye);
      currentMeshes.push(leftEye);
      
      const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 24), eyeMat);
      rightEye.position.set(headPos.x + 0.12, headPos.y + PROPORTIONS.headRadius + 0.08, headPos.z + PROPORTIONS.headRadius - 0.02);
      scene.add(rightEye);
      currentMeshes.push(rightEye);
      
      const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
      const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 24), pupilMat);
      leftPupil.position.set(headPos.x - 0.12, headPos.y + PROPORTIONS.headRadius + 0.07, headPos.z + PROPORTIONS.headRadius + 0.02);
      scene.add(leftPupil);
      currentMeshes.push(leftPupil);
      
      const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 24), pupilMat);
      rightPupil.position.set(headPos.x + 0.12, headPos.y + PROPORTIONS.headRadius + 0.07, headPos.z + PROPORTIONS.headRadius + 0.02);
      scene.add(rightPupil);
      currentMeshes.push(rightPupil);
      
      // Left Arm
      const leftShoulderPos = getPos('leftShoulder');
      const leftElbowPos = getPos('leftElbow');
      const leftWristPos = getPos('leftWrist');
      
      const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0x88ffaa);
      if (leftUpperArm) { scene.add(leftUpperArm); currentMeshes.push(leftUpperArm); }
      
      const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.8, 0x66ffcc);
      if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
      
      // Right Arm
      const rightShoulderPos = getPos('rightShoulder');
      const rightElbowPos = getPos('rightElbow');
      const rightWristPos = getPos('rightWrist');
      
      const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0x88ffaa);
      if (rightUpperArm) { scene.add(rightUpperArm); currentMeshes.push(rightUpperArm); }
      
      const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.8, 0x66ffcc);
      if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
      
      // Left Leg
      const leftHipPos = getPos('leftHip');
      const leftKneePos = getPos('leftKnee');
      const leftAnklePos = getPos('leftAnkle');
      const leftFootPos = getPos('leftFoot');
      
      const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0x8866ff);
      if (leftUpperLeg) { scene.add(leftUpperLeg); currentMeshes.push(leftUpperLeg); }
      
      const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.8, 0xaa88ff);
      if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
      
      const leftFoot = createCylinderBetween(leftAnklePos, leftFootPos, 0.05, 0xccaaFF);
      if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
      
      // Right Leg
      const rightHipPos = getPos('rightHip');
      const rightKneePos = getPos('rightKnee');
      const rightAnklePos = getPos('rightAnkle');
      const rightFootPos = getPos('rightFoot');
      
      const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0x8866ff);
      if (rightUpperLeg) { scene.add(rightUpperLeg); currentMeshes.push(rightUpperLeg); }
      
      const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.8, 0xaa88ff);
      if (rightLowerLeg) { scene.add(rightLowerLeg); currentMeshes.push(rightLowerLeg); }
      
      const rightFoot = createCylinderBetween(rightAnklePos, rightFootPos, 0.05, 0xccaaFF);
      if (rightFoot) { scene.add(rightFoot); currentMeshes.push(rightFoot); }
      
      // Joint spheres
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xffaa66, roughness: 0.3 });
      const jointGeo = new THREE.SphereGeometry(PROPORTIONS.jointRadius * 0.8, 12, 12);
      
      const jointNames = ['pelvis', 'waist', 'chest', 'neck', 'head', 
        'leftShoulder', 'leftElbow', 'leftWrist', 'rightShoulder', 'rightElbow', 'rightWrist',
        'leftHip', 'leftKnee', 'leftAnkle', 'rightHip', 'rightKnee', 'rightAnkle'];
      
      jointNames.forEach(name => {
        const pos = getPos(name);
        const sphere = new THREE.Mesh(jointGeo, jointMat);
        sphere.position.set(pos.x, pos.y, pos.z);
        scene.add(sphere);
        currentMeshes.push(sphere);
      });
    }
    
    // ============================================================
    // ANIMATION CONTROL - ALL VARIABLES DEFINED BEFORE USE
    // ============================================================
    let currentTimeValue = 0;
    let currentFrameValue = 0;
    const totalFramesCount = Math.ceil(duration * 30);
    
    function updateProgressDisplay() {
      const progressDiv = document.getElementById('progress');
      if (progressDiv) {
        const percent = Math.round((currentFrameValue / totalFramesCount) * 100);
        progressDiv.textContent = "Frame: " + currentFrameValue + "/" + totalFramesCount + " (" + percent + "%)";
      }
    }
    
    function renderFrame() {
      renderStickFigure(currentTimeValue);
      renderer.render(scene, camera);
      window.frameRendered = true;
    }
    
    // External control for Puppeteer
    Object.defineProperty(window, 'currentTime', {
      set(value) {
        currentTimeValue = Math.min(Math.max(0, value), duration);
        currentFrameValue = Math.round((currentTimeValue / duration) * totalFramesCount);
        updateProgressDisplay();
        renderFrame();
      },
      get() { return currentTimeValue; }
    });
    
    Object.defineProperty(window, 'currentFrame', {
      set(value) {
        currentFrameValue = Math.min(Math.max(0, value), totalFramesCount);
        currentTimeValue = (currentFrameValue / totalFramesCount) * duration;
        updateProgressDisplay();
        renderFrame();
      },
      get() { return currentFrameValue; }
    });
    
    // Initial render
    renderStickFigure(0);
    renderer.render(scene, camera);
    
    window.rendererReady = true;
    window.frameRendered = true;
    window.duration = duration;
    window.totalFrames = totalFramesCount;
    
    console.log("Renderer ready - matches MotionEditor exactly");
  </script>
</body>
</html>`;
}

// ============================================================
// UNIFIED EXPORT PROCESSOR
// ============================================================

async function processExport(jobId, algorithm = 'external') {
  let browser = null;
  const startTime = Date.now();
  
  try {
    const job = await ExportJob.findByPk(jobId, {
      include: [{ model: Motion, as: 'Motion' }]
    });
    if (!job) return;
    
    await job.update({ status: 'processing', error_message: `Starting ${algorithm} export...` });
    
    const motionData = typeof job.Motion.animation_data === 'string' 
      ? JSON.parse(job.Motion.animation_data) 
      : job.Motion.animation_data;
    const duration = motionData.duration || 2.0;
    const format = job.format;
    const fps = 30;
    const totalFrames = Math.ceil(duration * fps);
    
    // Generate HTML using the shared renderer
    const htmlContent = generateRenderHTML(motionData, duration, format);
    const htmlPath = path.join(framesDir, `render_${algorithm}_${jobId}.html`);
    fs.writeFileSync(htmlPath, htmlContent);
    
    browser = await puppeteer.launch({
      executablePath: '/usr/bin/chromium-browser',
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-web-security']
    });
    
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction('window.rendererReady === true', { timeout: 30000 });
    
    const frames = [];
    
    if (algorithm === 'continuous') {
      // Continuous mode - capture at frame intervals
      for (let frame = 0; frame <= totalFrames; frame++) {
        const frameStart = Date.now();
        await page.evaluate((f) => { window.currentFrame = f; }, frame);
        await new Promise(resolve => setTimeout(resolve, 50));
        
        const screenshot = await page.screenshot({ type: 'png' });
        const framePath = path.join(framesDir, `frame_${algorithm}_${jobId}_${frame.toString().padStart(4, '0')}.png`);
        fs.writeFileSync(framePath, screenshot);
        frames.push(framePath);
        
        const frameTime = Date.now() - frameStart;
        await job.update({ error_message: `[${algorithm}] Frame ${frame}/${totalFrames} (${Math.round((frame/totalFrames)*100)}%) - ${frameTime}ms` });
        if (frame % 30 === 0) console.log(`[${algorithm}] Frame ${frame}/${totalFrames} (${frameTime}ms)`);
      }
    } else {
      // Single-frame or External-trigger: seek to exact times
      for (let i = 0; i <= totalFrames; i++) {
        const time = (i / totalFrames) * duration;
        const frameStart = Date.now();
        
        await page.evaluate((t) => {
          window.frameRendered = false;
          window.currentTime = t;
        }, time);
        
        await page.waitForFunction('window.frameRendered === true', { timeout: 10000 });
        
        const screenshot = await page.screenshot({ type: 'png' });
        const framePath = path.join(framesDir, `frame_${algorithm}_${jobId}_${i.toString().padStart(4, '0')}.png`);
        fs.writeFileSync(framePath, screenshot);
        frames.push(framePath);
        
        const frameTime = Date.now() - frameStart;
        await job.update({ error_message: `[${algorithm}] Frame ${i}/${totalFrames} (${Math.round((i/totalFrames)*100)}%) - ${frameTime}ms` });
        if (i % 30 === 0) console.log(`[${algorithm}] Frame ${i}/${totalFrames} at ${time.toFixed(2)}s (${frameTime}ms)`);
      }
    }
    
    // Generate video with FFmpeg
    const outputFilename = `export_${algorithm}_${jobId}_${Date.now()}.${format}`;
    const outputPath = path.join(exportsDir, outputFilename);
    const relativePath = `/exports/${outputFilename}`;
    
    await new Promise((resolve, reject) => {
      const command = ffmpeg()
        .input(path.join(framesDir, `frame_${algorithm}_${jobId}_%04d.png`))
        .inputFPS(fps);
      
      if (format === 'mp4') {
        command.outputOptions(['-c:v libx264', '-pix_fmt yuv420p', '-preset fast', '-crf 23', '-movflags +faststart']);
      } else if (format === 'webm') {
        command.outputOptions(['-c:v libvpx-vp9', '-pix_fmt yuv420p', '-crf 30', '-b:v 0']);
      } else if (format === 'gif') {
        command.inputFPS(15).outputOptions(['-vf fps=15,scale=854:-1:flags=lanczos', '-c:v gif', '-loop 0']);
      }
      command.output(outputPath).on('end', resolve).on('error', reject).run();
    });
    
    // Cleanup
    frames.forEach(f => { try { fs.unlinkSync(f); } catch(e) {} });
    try { fs.unlinkSync(htmlPath); } catch(e) {}
    
    const totalTime = (Date.now() - startTime) / 1000;
    await job.update({
      status: 'completed',
      output_url: relativePath,
      completed_at: new Date(),
      error_message: `${algorithm.toUpperCase()} completed in ${totalTime}s (${Math.round(totalTime/totalFrames*1000)}ms/frame avg)`
    });
    
    console.log(`✅ ${algorithm.toUpperCase()}: ${totalTime}s for ${totalFrames} frames`);
    
  } catch (error) {
    console.error(`❌ Export failed (${algorithm}):`, error);
    await ExportJob.update({ status: 'failed', error_message: `${algorithm}: ${error.message}` }, { where: { id: jobId } });
  } finally {
    if (browser) await browser.close();
  }
}

// ============================================================
// ROUTES
// ============================================================

router.post('/', authenticateToken, async (req, res) => {
  try {
    const { motion_id, format, options } = req.body;
    const algorithm = req.query.algorithm || 'external';
    
    const motion = await Motion.findOne({
      where: {
        id: motion_id,
        [Op.or]: [{ is_public: true }, { user_id: req.user.id }]
      }
    });
    
    if (!motion) return res.status(404).json({ error: 'Motion not found' });
    
    const job = await ExportJob.create({
      user_id: req.user.id,
      motion_id: motion_id,
      format: format,
      status: 'pending',
      export_options: { ...(options || {}), algorithm }
    });
    
    processExport(job.id, algorithm);
    res.json({ job_id: job.id, message: `Export started with ${algorithm} algorithm` });
    
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.get('/list', authenticateToken, async (req, res) => {
  try {
    const exports = await ExportJob.findAll({
      where: { user_id: req.user.id },
      include: [{ model: Motion, as: 'Motion', attributes: ['name'] }],
      order: [['created_at', 'DESC']]
    });
    res.json(exports);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch exports' });
  }
});

router.get('/download/:job_id', authenticateToken, async (req, res) => {
  try {
    const job = await ExportJob.findOne({
      where: { id: req.params.job_id, user_id: req.user.id, status: 'completed' }
    });
    if (!job || !job.output_url) return res.status(404).json({ error: 'Export not found' });
    
    const filePath = path.join(exportsDir, path.basename(job.output_url));
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' });
    res.download(filePath);
  } catch (error) {
    res.status(500).json({ error: 'Failed to download file' });
  }
});

router.get('/:job_id', authenticateToken, async (req, res) => {
  try {
    const job = await ExportJob.findOne({
      where: { id: req.params.job_id, user_id: req.user.id }
    });
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json(job);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch job status' });
  }
});

// Delete export file and database record
router.delete('/:job_id', authenticateToken, async (req, res) => {
  try {
    const job = await ExportJob.findOne({
      where: {
        id: req.params.job_id,
        user_id: req.user.id
      }
    });
    
    if (!job) {
      return res.status(404).json({ error: 'Export not found' });
    }
    
    // Delete the actual file if it exists
    if (job.output_url) {
      const fileName = path.basename(job.output_url);
      const filePath = path.join(exportsDir, fileName);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    
    // Delete database record
    await job.destroy();
    
    res.json({ message: 'Export deleted successfully' });
  } catch (error) {
    console.error('Delete export error:', error);
    res.status(500).json({ error: 'Failed to delete export' });
  }
});

module.exports = router;








// // server/routes/exports.js - COMPLETELY REWRITTEN to match MotionEditor

// const express = require('express');
// const { Op } = require('sequelize');
// const Motion = require('../models/Motion');
// const ExportJob = require('../models/ExportJob');
// const { authenticateToken } = require('../middleware/auth');
// const router = express.Router();
// const puppeteer = require('puppeteer');
// const ffmpeg = require('fluent-ffmpeg');
// const path = require('path');
// const fs = require('fs');

// ffmpeg.setFfmpegPath('/usr/bin/ffmpeg');

// const exportsDir = path.join(__dirname, '../public/exports');
// const framesDir = path.join(__dirname, 'temp_frames');

// if (!fs.existsSync(exportsDir)) fs.mkdirSync(exportsDir, { recursive: true });
// if (!fs.existsSync(framesDir)) fs.mkdirSync(framesDir, { recursive: true });

// // ============================================================
// // SHARED RENDERER - EXACTLY MATCHES MotionEditor's CharacterPreview
// // ============================================================

// function generateRenderHTML(motionData, duration, format, width = 1920, height = 1080) {
//   return `<!DOCTYPE html>
// <html>
// <head>
//   <meta charset="utf-8">
//   <style>
//     body { margin: 0; overflow: hidden; background: #1a1a2e; font-family: monospace; }
//     canvas { display: block; }
//     .info {
//       position: absolute;
//       bottom: 10px;
//       left: 10px;
//       color: white;
//       font-size: 12px;
//       background: rgba(0,0,0,0.6);
//       padding: 6px 12px;
//       border-radius: 8px;
//       pointer-events: none;
//       z-index: 100;
//       font-family: monospace;
//     }
//     .progress {
//       position: absolute;
//       bottom: 10px;
//       right: 10px;
//       color: #4ade80;
//       font-size: 12px;
//       background: rgba(0,0,0,0.6);
//       padding: 6px 12px;
//       border-radius: 8px;
//       font-family: monospace;
//     }
//   </style>
// </head>
// <body>
//   <div class="info">🎬 Exporting: ${motionData.name || 'Animation'} | ${duration}s | ${format.toUpperCase()}</div>
//   <div class="progress" id="progress">Frame: 0 / 0</div>

//   <script type="importmap">
//     {
//       "imports": {
//         "three": "https://unpkg.com/three@0.128.0/build/three.module.js"
//       }
//     }
//   </script>

//   <script type="module">
//     import * as THREE from 'three';
    
//     // ============================================================
//     // PROPORTIONS - IDENTICAL to MotionEditor's sharedSkeleton.js
//     // ============================================================
//     const H = 0.5;
//     const PROPORTIONS = {
//       headRadius: 0.5 * H,
//       neckLength: 0.25 * H,
//       pelvisToWaist: 0.25 * H,
//       waistToChest: 0.75 * H,
//       chestWidth: 0.25 * H,
//       pelvisWidth: 0.28 * H,
//       pelvisHeight: 0.15 * H,
//       upperArmLength: 0.65 * H,
//       lowerArmLength: 0.60 * H,
//       armThickness: 0.07 * H,
//       upperLegLength: 1.25 * H,
//       lowerLegLength: 1.25 * H,
//       legThickness: 0.08 * H,
//       footLength: 0.25 * H,
//       jointRadius: 0.05 * H,
//       pelvisColor: '#ff8866',
//       waistColor: '#ffaa77',
//       chestColor: '#ffcc88',
//       neckColor: '#ffdd99',
//       headColor: '#ffeeaa',
//       bindPoseRootY: 1.25,
//     };
    
//     // ============================================================
//     // JOINT DEFINITIONS - IDENTICAL to MotionEditor
//     // ============================================================
//     const JOINTS = [
//       { name: 'pelvis', parent: null, offset: { x: 0, y: 0, z: 0 } },
//       { name: 'waist', parent: 'pelvis', offset: { x: 0, y: PROPORTIONS.pelvisToWaist, z: 0 } },
//       { name: 'chest', parent: 'waist', offset: { x: 0, y: PROPORTIONS.waistToChest, z: 0 } },
//       { name: 'neck', parent: 'chest', offset: { x: 0, y: PROPORTIONS.waistToChest * 0.5, z: 0 } },
//       { name: 'head', parent: 'neck', offset: { x: 0, y: PROPORTIONS.neckLength, z: 0 } },
//       { name: 'leftShoulder', parent: 'chest', offset: { x: -PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
//       { name: 'leftElbow', parent: 'leftShoulder', offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
//       { name: 'leftWrist', parent: 'leftElbow', offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
//       { name: 'rightShoulder', parent: 'chest', offset: { x: PROPORTIONS.chestWidth, y: PROPORTIONS.waistToChest * 0.3, z: 0 } },
//       { name: 'rightElbow', parent: 'rightShoulder', offset: { x: 0, y: -PROPORTIONS.upperArmLength, z: 0 } },
//       { name: 'rightWrist', parent: 'rightElbow', offset: { x: 0, y: -PROPORTIONS.lowerArmLength, z: 0 } },
//       { name: 'leftHip', parent: 'pelvis', offset: { x: -PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
//       { name: 'leftKnee', parent: 'leftHip', offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
//       { name: 'leftAnkle', parent: 'leftKnee', offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
//       { name: 'leftFoot', parent: 'leftAnkle', offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
//       { name: 'rightHip', parent: 'pelvis', offset: { x: PROPORTIONS.pelvisWidth, y: 0, z: 0 } },
//       { name: 'rightKnee', parent: 'rightHip', offset: { x: 0, y: -PROPORTIONS.upperLegLength, z: 0 } },
//       { name: 'rightAnkle', parent: 'rightKnee', offset: { x: 0, y: -PROPORTIONS.lowerLegLength, z: 0 } },
//       { name: 'rightFoot', parent: 'rightAnkle', offset: { x: 0, y: 0, z: PROPORTIONS.footLength } },
//     ];
    
//     // ============================================================
//     // SETUP SCENE - IDENTICAL CAMERA POSITION to MotionEditor
//     // ============================================================
//     const scene = new THREE.Scene();
//     scene.background = new THREE.Color(0x1a1a2e);
//     scene.fog = new THREE.FogExp2(0x1a1a2e, 0.008);
    
//     // Camera position matches MotionEditor (position [3, 2.5, 4])
//     const camera = new THREE.PerspectiveCamera(45, ${width / height}, 0.1, 1000);
//     camera.position.set(3, 2.5, 4);
//     camera.lookAt(0, 1.25, 0);
    
//     const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
//     renderer.setSize(${width}, ${height});
//     renderer.setPixelRatio(2);
//     renderer.shadowMap.enabled = true;
//     document.body.appendChild(renderer.domElement);
    
//     // Lighting - matches MotionEditor
//     const ambientLight = new THREE.AmbientLight(0x404060, 0.6);
//     scene.add(ambientLight);
    
//     const mainLight = new THREE.DirectionalLight(0xffffff, 1);
//     mainLight.position.set(5, 10, 7);
//     mainLight.castShadow = true;
//     mainLight.receiveShadow = false;
//     scene.add(mainLight);
    
//     const fillLight = new THREE.PointLight(0x4466cc, 0.4);
//     fillLight.position.set(-2, 3, 4);
//     scene.add(fillLight);
    
//     const backLight = new THREE.PointLight(0xffaa66, 0.3);
//     backLight.position.set(0, 2, -3);
//     scene.add(backLight);
    
//     // Grid helper at Y=0 (ground)
//     const gridHelper = new THREE.GridHelper(15, 20, 0x3f51b5, 0x2a2a4e);
//     gridHelper.position.y = 0;
//     scene.add(gridHelper);
    
//     // Ground plane (semi-transparent)
//     const groundPlane = new THREE.Mesh(
//       new THREE.PlaneGeometry(15, 15),
//       new THREE.MeshStandardMaterial({ color: 0x1a1a2e, side: THREE.DoubleSide, transparent: true, opacity: 0.3 })
//     );
//     groundPlane.rotation.x = -Math.PI / 2;
//     groundPlane.position.y = -0.01;
//     scene.add(groundPlane);
    
//     // ============================================================
//     // MOTION DATA
//     // ============================================================
//     const motionData = ${JSON.stringify(motionData)};
//     const duration = ${duration};
//     const jointsData = motionData.joints || {};
    
//     // ============================================================
//     // HELPER: Sample keyframes (linear interpolation)
//     // ============================================================
//     function sampleKeyframes(keyframes, time) {
//       if (!keyframes || !Array.isArray(keyframes) || keyframes.length === 0) return 0;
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
//       const joint = jointsData[jointName];
//       if (!joint || !joint[axis] || joint[axis].length === 0) return 0;
//       return sampleKeyframes(joint[axis], time);
//     }
    
//     // ============================================================
//     // HELPER: Get root position (pelvis position)
//     // ============================================================
//     function getRootPosition(time) {
//       if (!motionData.rootPosition) return { x: 0, y: PROPORTIONS.bindPoseRootY, z: 0 };
//       return {
//         x: sampleKeyframes(motionData.rootPosition.x, time),
//         y: sampleKeyframes(motionData.rootPosition.y, time),
//         z: sampleKeyframes(motionData.rootPosition.z, time)
//       };
//     }
    
//     // ============================================================
//     // FK COMPUTATION - IDENTICAL to MotionEditor's computeHierarchicalPose
//     // ============================================================
//     function computeWorldPositions(rotations, rootPos) {
//       const positions = new Map();
//       const worldRots = new Map();
      
//       JOINTS.forEach(joint => {
//         const rot = rotations[joint.name] || { x: 0, y: 0, z: 0 };
//         const offset = joint.offset;
        
//         if (joint.parent === null) {
//           // Root joint (pelvis)
//           positions.set(joint.name, { x: rootPos.x, y: rootPos.y, z: rootPos.z });
//           worldRots.set(joint.name, rot);
//         } else {
//           const parentPos = positions.get(joint.parent);
//           const parentRot = worldRots.get(joint.parent);
          
//           if (parentPos && parentRot) {
//             // Apply parent rotation to offset
//             const cosZ = Math.cos(parentRot.z);
//             const sinZ = Math.sin(parentRot.z);
//             const rotatedOffset = {
//               x: offset.x * cosZ - offset.y * sinZ,
//               y: offset.x * sinZ + offset.y * cosZ,
//               z: offset.z
//             };
            
//             positions.set(joint.name, {
//               x: parentPos.x + rotatedOffset.x,
//               y: parentPos.y + rotatedOffset.y,
//               z: parentPos.z + rotatedOffset.z
//             });
            
//             worldRots.set(joint.name, {
//               x: parentRot.x + rot.x,
//               y: parentRot.y + rot.y,
//               z: parentRot.z + rot.z
//             });
//           }
//         }
//       });
      
//       return { positions, worldRots };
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
//       const material = new THREE.MeshStandardMaterial({ color: color, roughness: 0.4, metalness: 0.1 });
//       const cylinder = new THREE.Mesh(geometry, material);
//       cylinder.position.copy(center);
//       cylinder.quaternion.copy(quaternion);
//       return cylinder;
//     }
    
//     // ============================================================
//     // MAIN RENDER FUNCTION - IDENTICAL to MotionEditor's CharacterPreview
//     // ============================================================
//     let currentMeshes = [];
//     let lastRenderedTime = -1;
    
//     function clearMeshes() {
//       currentMeshes.forEach(mesh => {
//         if (mesh.parent) scene.remove(mesh);
//       });
//       currentMeshes = [];
//     }
    
//     function renderStickFigure(time) {
//       if (Math.abs(time - lastRenderedTime) < 0.001 && lastRenderedTime !== -1) return;
//       lastRenderedTime = time;
//       clearMeshes();
      
//       // Get root position
//       const rootPos = getRootPosition(time);
      
//       // Build rotations object
//       const rotations = {};
//       JOINTS.forEach(joint => {
//         rotations[joint.name] = {
//           x: getJointRotation(joint.name, 'x', time),
//           y: getJointRotation(joint.name, 'y', time),
//           z: getJointRotation(joint.name, 'z', time)
//         };
//       });
      
//       // Compute world positions using FK
//       const { positions, worldRots } = computeWorldPositions(rotations, rootPos);
      
//       const getPos = (name) => positions.get(name) || { x: 0, y: 0, z: 0 };
      
//       // ===== PELVIS BOX =====
//       const pelvisPos = getPos('pelvis');
//       const pelvisGeo = new THREE.BoxGeometry(PROPORTIONS.pelvisWidth, PROPORTIONS.pelvisHeight, PROPORTIONS.pelvisWidth * 0.8);
//       const pelvisMat = new THREE.MeshStandardMaterial({ color: PROPORTIONS.pelvisColor, roughness: 0.3 });
//       const pelvis = new THREE.Mesh(pelvisGeo, pelvisMat);
//       pelvis.position.set(pelvisPos.x, pelvisPos.y, pelvisPos.z);
//       scene.add(pelvis);
//       currentMeshes.push(pelvis);
      
//       // ===== WAIST TO CHEST =====
//       const waistPos = getPos('waist');
//       const chestPos = getPos('chest');
//       const chestBone = createCylinderBetween(waistPos, chestPos, PROPORTIONS.armThickness, PROPORTIONS.chestColor);
//       if (chestBone) { scene.add(chestBone); currentMeshes.push(chestBone); }
      
//       // ===== NECK =====
//       const neckPos = getPos('neck');
//       const neckBone = createCylinderBetween(chestPos, neckPos, PROPORTIONS.neckRadius, PROPORTIONS.neckColor);
//       if (neckBone) { scene.add(neckBone); currentMeshes.push(neckBone); }
      
//       // ===== HEAD =====
//       const headPos = getPos('head');
//       const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
//       const headMat = new THREE.MeshStandardMaterial({ color: PROPORTIONS.headColor, roughness: 0.2 });
//       const head = new THREE.Mesh(headGeo, headMat);
//       head.position.set(headPos.x, headPos.y + PROPORTIONS.headRadius, headPos.z);
//       scene.add(head);
//       currentMeshes.push(head);
      
//       // Eyes
//       const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
//       const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 24), eyeMat);
//       leftEye.position.set(headPos.x - 0.12, headPos.y + PROPORTIONS.headRadius + 0.08, headPos.z + PROPORTIONS.headRadius - 0.02);
//       scene.add(leftEye);
//       currentMeshes.push(leftEye);
      
//       const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 24), eyeMat);
//       rightEye.position.set(headPos.x + 0.12, headPos.y + PROPORTIONS.headRadius + 0.08, headPos.z + PROPORTIONS.headRadius - 0.02);
//       scene.add(rightEye);
//       currentMeshes.push(rightEye);
      
//       const pupilMat = new THREE.MeshStandardMaterial({ color: 0x000000 });
//       const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 24), pupilMat);
//       leftPupil.position.set(headPos.x - 0.12, headPos.y + PROPORTIONS.headRadius + 0.07, headPos.z + PROPORTIONS.headRadius + 0.02);
//       scene.add(leftPupil);
//       currentMeshes.push(leftPupil);
      
//       const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 24), pupilMat);
//       rightPupil.position.set(headPos.x + 0.12, headPos.y + PROPORTIONS.headRadius + 0.07, headPos.z + PROPORTIONS.headRadius + 0.02);
//       scene.add(rightPupil);
//       currentMeshes.push(rightPupil);
      
//       // ===== LEFT ARM =====
//       const leftShoulderPos = getPos('leftShoulder');
//       const leftElbowPos = getPos('leftElbow');
//       const leftWristPos = getPos('leftWrist');
      
//       const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0x88ffaa);
//       if (leftUpperArm) { scene.add(leftUpperArm); currentMeshes.push(leftUpperArm); }
      
//       const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.8, 0x66ffcc);
//       if (leftLowerArm) { scene.add(leftLowerArm); currentMeshes.push(leftLowerArm); }
      
//       // ===== RIGHT ARM =====
//       const rightShoulderPos = getPos('rightShoulder');
//       const rightElbowPos = getPos('rightElbow');
//       const rightWristPos = getPos('rightWrist');
      
//       const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0x88ffaa);
//       if (rightUpperArm) { scene.add(rightUpperArm); currentMeshes.push(rightUpperArm); }
      
//       const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.8, 0x66ffcc);
//       if (rightLowerArm) { scene.add(rightLowerArm); currentMeshes.push(rightLowerArm); }
      
//       // ===== LEFT LEG =====
//       const leftHipPos = getPos('leftHip');
//       const leftKneePos = getPos('leftKnee');
//       const leftAnklePos = getPos('leftAnkle');
//       const leftFootPos = getPos('leftFoot');
      
//       const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0x8866ff);
//       if (leftUpperLeg) { scene.add(leftUpperLeg); currentMeshes.push(leftUpperLeg); }
      
//       const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.8, 0xaa88ff);
//       if (leftLowerLeg) { scene.add(leftLowerLeg); currentMeshes.push(leftLowerLeg); }
      
//       const leftFoot = createCylinderBetween(leftAnklePos, leftFootPos, 0.05, 0xccaaFF);
//       if (leftFoot) { scene.add(leftFoot); currentMeshes.push(leftFoot); }
      
//       // ===== RIGHT LEG =====
//       const rightHipPos = getPos('rightHip');
//       const rightKneePos = getPos('rightKnee');
//       const rightAnklePos = getPos('rightAnkle');
//       const rightFootPos = getPos('rightFoot');
      
//       const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0x8866ff);
//       if (rightUpperLeg) { scene.add(rightUpperLeg); currentMeshes.push(rightUpperLeg); }
      
//       const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.8, 0xaa88ff);
//       if (rightLowerLeg) { scene.add(rightLowerLeg); currentMeshes.push(rightLowerLeg); }
      
//       const rightFoot = createCylinderBetween(rightAnklePos, rightFootPos, 0.05, 0xccaaFF);
//       if (rightFoot) { scene.add(rightFoot); currentMeshes.push(rightFoot); }
      
//       // Joint spheres for visual feedback
//       const jointMat = new THREE.MeshStandardMaterial({ color: 0xffaa66, roughness: 0.3 });
//       const jointGeo = new THREE.SphereGeometry(PROPORTIONS.jointRadius * 0.8, 12, 12);
      
//       const jointNames = ['pelvis', 'waist', 'chest', 'neck', 'head', 
//         'leftShoulder', 'leftElbow', 'leftWrist', 'rightShoulder', 'rightElbow', 'rightWrist',
//         'leftHip', 'leftKnee', 'leftAnkle', 'rightHip', 'rightKnee', 'rightAnkle'];
      
//       jointNames.forEach(name => {
//         const pos = getPos(name);
//         const sphere = new THREE.Mesh(jointGeo, jointMat);
//         sphere.position.set(pos.x, pos.y, pos.z);
//         scene.add(sphere);
//         currentMeshes.push(sphere);
//       });
//     }
    
//     // ============================================================
//     // ANIMATION CONTROL
//     // ============================================================
//     let currentTime = 0;
//     let totalFrames = Math.ceil(duration * 30);
//     let currentFrame = 0;
//     let animationId = null;
//     let startTime = null;
    
//     function updateProgress() {
//       const progressDiv = document.getElementById('progress');
//       if (progressDiv) {
//         const percent = Math.round((currentFrame / totalFrames) * 100);
//         progressDiv.textContent = 'Frame: '+${currentFrame}+'/'+${totalFrames}+' ('+${percent}+'%)';
//       }
//     }
    
//     function renderFrame() {
//       renderStickFigure(currentTime);
//       renderer.render(scene, camera);
//       window.frameRendered = true;
//     }
    
//     // External control for frame-by-frame capture
//     Object.defineProperty(window, 'currentTime', {
//       set(value) {
//         currentTime = Math.min(Math.max(0, value), duration);
//         currentFrame = Math.round((currentTime / duration) * totalFrames);
//         updateProgress();
//         renderFrame();
//       },
//       get() { return currentTime; }
//     });
    
//     Object.defineProperty(window, 'currentFrame', {
//       set(value) {
//         currentFrame = Math.min(Math.max(0, value), totalFrames);
//         currentTime = (currentFrame / totalFrames) * duration;
//         updateProgress();
//         renderFrame();
//       },
//       get() { return currentFrame; }
//     });
    
//     // Initial render
//     renderStickFigure(0);
//     renderer.render(scene, camera);
    
//     window.rendererReady = true;
//     window.frameRendered = true;
//     window.duration = duration;
//     window.totalFrames = totalFrames;
    
//     console.log('Renderer ready - matches MotionEditor exactly');
//   </script>
// </body>
// </html>`;
// }

// // ============================================================
// // UNIFIED EXPORT PROCESSOR - Uses the same renderer for all algorithms
// // ============================================================

// async function processExport(jobId, algorithm = 'external') {
//   let browser = null;
//   const startTime = Date.now();
  
//   try {
//     const job = await ExportJob.findByPk(jobId, {
//       include: [{ model: Motion, as: 'Motion' }]
//     });
//     if (!job) return;
    
//     await job.update({ status: 'processing', error_message: `Starting ${algorithm} export...` });
    
//     const motionData = typeof job.Motion.animation_data === 'string' 
//       ? JSON.parse(job.Motion.animation_data) 
//       : job.Motion.animation_data;
//     const duration = motionData.duration || 2.0;
//     const format = job.format;
//     const fps = 30;
//     const totalFrames = Math.ceil(duration * fps);
    
//     // Generate HTML using the shared renderer
//     const htmlContent = generateRenderHTML(motionData, duration, format);
//     const htmlPath = path.join(framesDir, `render_${algorithm}_${jobId}.html`);
//     fs.writeFileSync(htmlPath, htmlContent);
    
//     browser = await puppeteer.launch({
//       executablePath: '/usr/bin/chromium-browser',
//       headless: true,
//       args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-web-security']
//     });
    
//     const page = await browser.newPage();
//     await page.setViewport({ width: 1920, height: 1080 });
//     await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
//     await page.waitForFunction('window.rendererReady === true', { timeout: 30000 });
    
//     const frames = [];
    
//     if (algorithm === 'continuous') {
//       // Continuous mode: let animation run and capture at intervals
//       await page.evaluate(() => {
//         let lastFrame = 0;
//         const checkFrame = setInterval(() => {
//           if (window.currentFrame !== lastFrame) {
//             lastFrame = window.currentFrame;
//             window.frameRendered = true;
//           }
//         }, 16);
//       });
      
//       for (let frame = 0; frame <= totalFrames; frame++) {
//         const frameStart = Date.now();
//         await page.evaluate((f) => { window.currentFrame = f; }, frame);
//         await page.waitForFunction('window.frameRendered === true', { timeout: 5000 });
//         await new Promise(resolve => setTimeout(resolve, 30));
        
//         const screenshot = await page.screenshot({ type: 'png' });
//         const framePath = path.join(framesDir, `frame_${algorithm}_${jobId}_${frame.toString().padStart(4, '0')}.png`);
//         fs.writeFileSync(framePath, screenshot);
//         frames.push(framePath);
        
//         const frameTime = Date.now() - frameStart;
//         await job.update({ error_message: `[${algorithm}] Frame ${frame}/${totalFrames} (${Math.round((frame/totalFrames)*100)}%) - ${frameTime}ms` });
//         if (frame % 30 === 0) console.log(`[${algorithm}] Frame ${frame}/${totalFrames} (${frameTime}ms)`);
//       }
//     } else {
//       // Single-frame or External-trigger: seek to exact times
//       for (let i = 0; i <= totalFrames; i++) {
//         const time = (i / totalFrames) * duration;
//         const frameStart = Date.now();
        
//         await page.evaluate((t) => {
//           window.frameRendered = false;
//           window.currentTime = t;
//         }, time);
        
//         await page.waitForFunction('window.frameRendered === true', { timeout: 10000 });
        
//         const screenshot = await page.screenshot({ type: 'png' });
//         const framePath = path.join(framesDir, `frame_${algorithm}_${jobId}_${i.toString().padStart(4, '0')}.png`);
//         fs.writeFileSync(framePath, screenshot);
//         frames.push(framePath);
        
//         const frameTime = Date.now() - frameStart;
//         await job.update({ error_message: `[${algorithm}] Frame ${i}/${totalFrames} (${Math.round((i/totalFrames)*100)}%) - ${frameTime}ms` });
//         if (i % 30 === 0) console.log(`[${algorithm}] Frame ${i}/${totalFrames} at ${time.toFixed(2)}s (${frameTime}ms)`);
//       }
//     }
    
//     // Generate video with FFmpeg
//     const outputFilename = `export_${algorithm}_${jobId}_${Date.now()}.${format}`;
//     const outputPath = path.join(exportsDir, outputFilename);
//     const relativePath = `/exports/${outputFilename}`;
    
//     await new Promise((resolve, reject) => {
//       const command = ffmpeg()
//         .input(path.join(framesDir, `frame_${algorithm}_${jobId}_%04d.png`))
//         .inputFPS(fps);
      
//       if (format === 'mp4') {
//         command.outputOptions(['-c:v libx264', '-pix_fmt yuv420p', '-preset fast', '-crf 23', '-movflags +faststart']);
//       } else if (format === 'webm') {
//         command.outputOptions(['-c:v libvpx-vp9', '-pix_fmt yuv420p', '-crf 30', '-b:v 0']);
//       } else if (format === 'gif') {
//         command.inputFPS(15).outputOptions(['-vf fps=15,scale=854:-1:flags=lanczos', '-c:v gif', '-loop 0']);
//       }
//       command.output(outputPath).on('end', resolve).on('error', reject).run();
//     });
    
//     // Cleanup
//     frames.forEach(f => { try { fs.unlinkSync(f); } catch(e) {} });
//     try { fs.unlinkSync(htmlPath); } catch(e) {}
    
//     const totalTime = (Date.now() - startTime) / 1000;
//     await job.update({
//       status: 'completed',
//       output_url: relativePath,
//       completed_at: new Date(),
//       error_message: `${algorithm.toUpperCase()} completed in ${totalTime}s (${Math.round(totalTime/totalFrames*1000)}ms/frame avg)`
//     });
    
//     console.log(`✅ ${algorithm.toUpperCase()}: ${totalTime}s for ${totalFrames} frames`);
    
//   } catch (error) {
//     console.error(`❌ Export failed (${algorithm}):`, error);
//     await ExportJob.update({ status: 'failed', error_message: `${algorithm}: ${error.message}` }, { where: { id: jobId } });
//   } finally {
//     if (browser) await browser.close();
//   }
// }

// // ============================================================
// // ROUTES
// // ============================================================

// router.post('/', authenticateToken, async (req, res) => {
//   try {
//     const { motion_id, format, options } = req.body;
//     const algorithm = req.query.algorithm || 'external';
    
//     const motion = await Motion.findOne({
//       where: {
//         id: motion_id,
//         [Op.or]: [{ is_public: true }, { user_id: req.user.id }]
//       }
//     });
    
//     if (!motion) return res.status(404).json({ error: 'Motion not found' });
    
//     const job = await ExportJob.create({
//       user_id: req.user.id,
//       motion_id: motion_id,
//       format: format,
//       status: 'pending',
//       export_options: { ...(options || {}), algorithm }
//     });
    
//     processExport(job.id, algorithm);
//     res.json({ job_id: job.id, message: `Export started with ${algorithm} algorithm` });
    
//   } catch (error) {
//     console.error('Export error:', error);
//     res.status(500).json({ error: error.message });
//   }
// });

// router.get('/list', authenticateToken, async (req, res) => {
//   try {
//     const exports = await ExportJob.findAll({
//       where: { user_id: req.user.id },
//       include: [{ model: Motion, as: 'Motion', attributes: ['name'] }],
//       order: [['created_at', 'DESC']]
//     });
//     res.json(exports);
//   } catch (error) {
//     res.status(500).json({ error: 'Failed to fetch exports' });
//   }
// });

// router.get('/download/:job_id', authenticateToken, async (req, res) => {
//   try {
//     const job = await ExportJob.findOne({
//       where: { id: req.params.job_id, user_id: req.user.id, status: 'completed' }
//     });
//     if (!job || !job.output_url) return res.status(404).json({ error: 'Export not found' });
    
//     const filePath = path.join(exportsDir, path.basename(job.output_url));
//     if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' });
//     res.download(filePath);
//   } catch (error) {
//     res.status(500).json({ error: 'Failed to download file' });
//   }
// });

// router.get('/:job_id', authenticateToken, async (req, res) => {
//   try {
//     const job = await ExportJob.findOne({
//       where: { id: req.params.job_id, user_id: req.user.id }
//     });
//     if (!job) return res.status(404).json({ error: 'Job not found' });
//     res.json(job);
//   } catch (error) {
//     res.status(500).json({ error: 'Failed to fetch job status' });
//   }
// });

// module.exports = router;








// // // server/routes/exports.js - COMPLETE with 3 algorithms for testing

// // const express = require('express');
// // const { Op } = require('sequelize');
// // const Motion = require('../models/Motion');
// // const ExportJob = require('../models/ExportJob');
// // const { authenticateToken } = require('../middleware/auth');
// // const router = express.Router();
// // const puppeteer = require('puppeteer');
// // const ffmpeg = require('fluent-ffmpeg');
// // const path = require('path');
// // const fs = require('fs');

// // // Set FFmpeg path (adjust based on your system)
// // ffmpeg.setFfmpegPath('/usr/bin/ffmpeg');

// // const exportsDir = path.join(__dirname, '../public/exports');
// // const framesDir = path.join(__dirname, 'temp_frames');

// // // Ensure directories exist
// // if (!fs.existsSync(exportsDir)) {
// //   fs.mkdirSync(exportsDir, { recursive: true });
// // }
// // if (!fs.existsSync(framesDir)) {
// //   fs.mkdirSync(framesDir, { recursive: true });
// // }

// // // ============================================================
// // // ALGORITHM 1: SINGLE FRAME RENDERING (Most Accurate, Slower)
// // // Characteristics:
// // // - Seeks to exact time for each frame
// // // - Waits for render confirmation
// // // - Most accurate frame timing
// // // - Slower due to per-frame seeking overhead
// // // - Best quality output
// // // ============================================================

// // function generateHTML_SingleFrame(motionData, duration, format) {
// //   return `<!DOCTYPE html>
// // <html>
// // <head>
// //   <style>
// //     body { margin: 0; overflow: hidden; background: #1a1a2e; }
// //     canvas { display: block; }
// //     .info {
// //       position: absolute;
// //       bottom: 10px;
// //       left: 10px;
// //       color: white;
// //       font-family: monospace;
// //       font-size: 12px;
// //       background: rgba(0,0,0,0.5);
// //       padding: 5px;
// //       border-radius: 5px;
// //     }
// //   </style>
// // </head>
// // <body>
// //   <div class="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
// //   <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
// //   <script>
// //     // Shared skeleton proportions
// //     const H = 0.5;
// //     const PROPORTIONS = {
// //       headRadius: 0.5 * H,
// //       neckLength: 0.25 * H,
// //       pelvisToWaist: 0.25 * H,
// //       waistToChest: 0.75 * H,
// //       chestWidth: 0.25 * H,
// //       pelvisWidth: 0.28 * H,
// //       pelvisHeight: 0.15 * H,
// //       upperArmLength: 0.65 * H,
// //       lowerArmLength: 0.60 * H,
// //       armThickness: 0.07 * H,
// //       upperLegLength: 1.25 * H,
// //       lowerLegLength: 1.25 * H,
// //       legThickness: 0.08 * H,
// //       footLength: 0.25 * H,
// //       jointRadius: 0.05 * H,
// //       bindPoseRootY: 1.25,
// //     };
    
// //     // Scene setup
// //     const scene = new THREE.Scene();
// //     scene.background = new THREE.Color(0x1a1a2e);
    
// //     const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
// //     camera.position.set(3, 2, 5);
// //     camera.lookAt(0, 1.25, 0);
    
// //     const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
// //     renderer.setSize(1920, 1080);
// //     renderer.setPixelRatio(1);
// //     document.body.appendChild(renderer.domElement);
    
// //     // Lighting
// //     const ambientLight = new THREE.AmbientLight(0x404060);
// //     scene.add(ambientLight);
// //     const mainLight = new THREE.DirectionalLight(0xffffff, 1);
// //     mainLight.position.set(5, 10, 7);
// //     scene.add(mainLight);
// //     const fillLight = new THREE.PointLight(0x4466cc, 0.3);
// //     fillLight.position.set(-2, 3, 4);
// //     scene.add(fillLight);
    
// //     // Grid and ground
// //     const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
// //     gridHelper.position.y = 0;
// //     scene.add(gridHelper);
    
// //     const groundPlane = new THREE.Mesh(
// //       new THREE.PlaneGeometry(20, 20),
// //       new THREE.MeshStandardMaterial({ color: 0x1a1a2e, side: THREE.DoubleSide, transparent: true, opacity: 0.3 })
// //     );
// //     groundPlane.rotation.x = -Math.PI / 2;
// //     groundPlane.position.y = -0.01;
// //     scene.add(groundPlane);
    
// //     // Motion data
// //     const motionData = ${JSON.stringify(motionData)};
// //     const duration = ${duration};
// //     const jointsData = motionData.joints || {};
    
// //     function sampleKeyframes(keyframes, time) {
// //       if (!keyframes || !Array.isArray(keyframes) || keyframes.length === 0) return 0;
// //       if (keyframes.length === 1) return keyframes[0][1];
      
// //       let prev = keyframes[0];
// //       let next = keyframes[keyframes.length - 1];
      
// //       for (let i = 0; i < keyframes.length - 1; i++) {
// //         if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
// //           prev = keyframes[i];
// //           next = keyframes[i + 1];
// //           break;
// //         }
// //       }
      
// //       if (prev[0] === next[0]) return prev[1];
// //       const t = (time - prev[0]) / (next[0] - prev[0]);
// //       return prev[1] + t * (next[1] - prev[1]);
// //     }
    
// //     function getJointRotation(jointName, axis, time) {
// //       const joint = jointsData[jointName];
// //       if (!joint || !joint[axis] || joint[axis].length === 0) return 0;
// //       return sampleKeyframes(joint[axis], time);
// //     }
    
// //     function getRootPosition(time) {
// //       if (!motionData.rootPosition) return { x: 0, y: PROPORTIONS.bindPoseRootY, z: 0 };
// //       return {
// //         x: sampleKeyframes(motionData.rootPosition.x, time),
// //         y: sampleKeyframes(motionData.rootPosition.y, time),
// //         z: sampleKeyframes(motionData.rootPosition.z, time)
// //       };
// //     }
    
// //     let currentMeshes = [];
    
// //     function clearMeshes() {
// //       currentMeshes.forEach(mesh => {
// //         if (mesh.parent) scene.remove(mesh);
// //       });
// //       currentMeshes = [];
// //     }
    
// //     function createCylinderBetween(p1, p2, radius, color) {
// //       const start = new THREE.Vector3(p1.x, p1.y, p1.z);
// //       const end = new THREE.Vector3(p2.x, p2.y, p2.z);
// //       const direction = new THREE.Vector3().subVectors(end, start);
// //       const length = direction.length();
// //       if (length < 0.01) return null;
      
// //       const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
// //       const quaternion = new THREE.Quaternion().setFromUnitVectors(
// //         new THREE.Vector3(0, 1, 0),
// //         direction.clone().normalize()
// //       );
      
// //       const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
// //       const material = new THREE.MeshStandardMaterial({ color: color });
// //       const cylinder = new THREE.Mesh(geometry, material);
// //       cylinder.position.copy(center);
// //       cylinder.quaternion.copy(quaternion);
// //       return cylinder;
// //     }
    
// //     function renderStickFigure(time) {
// //       clearMeshes();
      
// //       const rootPos = getRootPosition(time);
// //       const pelvisPos = { x: rootPos.x, y: rootPos.y, z: rootPos.z };
      
// //       const waistRotZ = getJointRotation('waist', 'z', time);
// //       const chestRotZ = getJointRotation('chest', 'z', time);
// //       const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
// //       const leftElbowZ = getJointRotation('leftElbow', 'z', time);
// //       const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
// //       const rightElbowZ = getJointRotation('rightElbow', 'z', time);
// //       const leftHipZ = getJointRotation('leftHip', 'z', time);
// //       const leftKneeZ = getJointRotation('leftKnee', 'z', time);
// //       const rightHipZ = getJointRotation('rightHip', 'z', time);
// //       const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
// //       const leftElbowAccumulated = leftShoulderZ + leftElbowZ;
// //       const rightElbowAccumulated = rightShoulderZ + rightElbowZ;
// //       const leftKneeAccumulated = leftHipZ + leftKneeZ;
// //       const rightKneeAccumulated = rightHipZ + rightKneeZ;
// //       const chestAccumulated = waistRotZ + chestRotZ;
      
// //       const waistPos = { x: pelvisPos.x, y: pelvisPos.y + PROPORTIONS.pelvisToWaist, z: pelvisPos.z };
// //       const chestPos = { x: pelvisPos.x, y: waistPos.y + PROPORTIONS.waistToChest, z: pelvisPos.z };
// //       const neckPos = { x: pelvisPos.x, y: chestPos.y + PROPORTIONS.waistToChest * 0.5, z: pelvisPos.z };
// //       const headCenter = { x: pelvisPos.x, y: neckPos.y + PROPORTIONS.neckLength, z: pelvisPos.z };
      
// //       // Render body parts...
// //       const chestBone = createCylinderBetween(waistPos, chestPos, PROPORTIONS.armThickness, 0xffcc88);
// //       if (chestBone) { scene.add(chestBone); currentMeshes.push(chestBone); }
      
// //       const neckBone = createCylinderBetween(chestPos, neckPos, 0.08, 0xffdd99);
// //       if (neckBone) { scene.add(neckBone); currentMeshes.push(neckBone); }
      
// //       const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
// //       const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
// //       const head = new THREE.Mesh(headGeo, headMat);
// //       head.position.set(headCenter.x, headCenter.y, headCenter.z);
// //       scene.add(head);
// //       currentMeshes.push(head);
      
// //       // Arms
// //       const leftShoulderPos = { x: pelvisPos.x - PROPORTIONS.chestWidth, y: chestPos.y - 0.1, z: pelvisPos.z };
// //       const leftElbowPos = {
// //         x: leftShoulderPos.x - Math.sin(leftShoulderZ) * PROPORTIONS.upperArmLength,
// //         y: leftShoulderPos.y - Math.cos(leftShoulderZ) * PROPORTIONS.upperArmLength,
// //         z: leftShoulderPos.z
// //       };
// //       const leftWristPos = {
// //         x: leftElbowPos.x - Math.sin(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
// //         y: leftElbowPos.y - Math.cos(leftElbowAccumulated) * PROPORTIONS.lowerArmLength,
// //         z: leftElbowPos.z
// //       };
      
// //       const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, PROPORTIONS.armThickness, 0xffaa44);
// //       if (leftUpperArm) scene.add(leftUpperArm);
// //       const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, PROPORTIONS.armThickness * 0.8, 0xff9944);
// //       if (leftLowerArm) scene.add(leftLowerArm);
      
// //       const rightShoulderPos = { x: pelvisPos.x + PROPORTIONS.chestWidth, y: chestPos.y - 0.1, z: pelvisPos.z };
// //       const rightElbowPos = {
// //         x: rightShoulderPos.x + Math.sin(rightShoulderZ) * PROPORTIONS.upperArmLength,
// //         y: rightShoulderPos.y - Math.cos(rightShoulderZ) * PROPORTIONS.upperArmLength,
// //         z: rightShoulderPos.z
// //       };
// //       const rightWristPos = {
// //         x: rightElbowPos.x + Math.sin(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
// //         y: rightElbowPos.y - Math.cos(rightElbowAccumulated) * PROPORTIONS.lowerArmLength,
// //         z: rightElbowPos.z
// //       };
      
// //       const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, PROPORTIONS.armThickness, 0xffaa44);
// //       if (rightUpperArm) scene.add(rightUpperArm);
// //       const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, PROPORTIONS.armThickness * 0.8, 0xff9944);
// //       if (rightLowerArm) scene.add(rightLowerArm);
      
// //       // Legs
// //       const leftHipPos = { x: pelvisPos.x - PROPORTIONS.pelvisWidth, y: pelvisPos.y, z: pelvisPos.z };
// //       const leftKneePos = {
// //         x: leftHipPos.x - Math.sin(leftHipZ) * PROPORTIONS.upperLegLength,
// //         y: leftHipPos.y - Math.cos(leftHipZ) * PROPORTIONS.upperLegLength,
// //         z: leftHipPos.z
// //       };
// //       const leftAnklePos = {
// //         x: leftKneePos.x - Math.sin(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
// //         y: leftKneePos.y - Math.cos(leftKneeAccumulated) * PROPORTIONS.lowerLegLength,
// //         z: leftKneePos.z
// //       };
// //       const leftToePos = { x: leftAnklePos.x, y: leftAnklePos.y - PROPORTIONS.footLength, z: leftAnklePos.z + 0.05 };
      
// //       const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, PROPORTIONS.legThickness, 0xffaa44);
// //       if (leftUpperLeg) scene.add(leftUpperLeg);
// //       const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, PROPORTIONS.legThickness * 0.8, 0xff9944);
// //       if (leftLowerLeg) scene.add(leftLowerLeg);
// //       const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
// //       if (leftFoot) scene.add(leftFoot);
      
// //       const rightHipPos = { x: pelvisPos.x + PROPORTIONS.pelvisWidth, y: pelvisPos.y, z: pelvisPos.z };
// //       const rightKneePos = {
// //         x: rightHipPos.x + Math.sin(rightHipZ) * PROPORTIONS.upperLegLength,
// //         y: rightHipPos.y - Math.cos(rightHipZ) * PROPORTIONS.upperLegLength,
// //         z: rightHipPos.z
// //       };
// //       const rightAnklePos = {
// //         x: rightKneePos.x + Math.sin(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
// //         y: rightKneePos.y - Math.cos(rightKneeAccumulated) * PROPORTIONS.lowerLegLength,
// //         z: rightKneePos.z
// //       };
// //       const rightToePos = { x: rightAnklePos.x, y: rightAnklePos.y - PROPORTIONS.footLength, z: rightAnklePos.z + 0.05 };
      
// //       const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, PROPORTIONS.legThickness, 0xffaa44);
// //       if (rightUpperLeg) scene.add(rightUpperLeg);
// //       const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, PROPORTIONS.legThickness * 0.8, 0xff9944);
// //       if (rightLowerLeg) scene.add(rightLowerLeg);
// //       const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
// //       if (rightFoot) scene.add(rightFoot);
// //     }
    
// //     // Frame rendering with external control
// //     let currentTime = 0;
    
// //     function renderFrame() {
// //       renderStickFigure(currentTime);
// //       renderer.render(scene, camera);
// //       window.frameRendered = true;
// //     }
    
// //     Object.defineProperty(window, 'currentTime', {
// //       set(value) {
// //         currentTime = value;
// //         renderFrame();
// //       },
// //       get() { return currentTime; }
// //     });
    
// //     renderStickFigure(0);
// //     renderer.render(scene, camera);
// //     window.rendererReady = true;
// //     window.frameRendered = true;
// //   </script>
// // </body>
// // </html>`;
// // }

// // // ============================================================
// // // ALGORITHM 2: EXTERNAL TRIGGER RENDERING (Balanced)
// // // Characteristics:
// // // - Uses property setter to trigger renders
// // // - More reliable timing
// // // - Moderate speed
// // // - Good quality
// // // - Currently your default method
// // // ============================================================

// // function generateHTML_ExternalTrigger(motionData, duration, format) {
// //   return `<!DOCTYPE html>
// // <html>
// // <head>
// //   <style>
// //     body { margin: 0; overflow: hidden; background: #1a1a2e; }
// //     canvas { display: block; }
// //     .info {
// //       position: absolute;
// //       bottom: 10px;
// //       left: 10px;
// //       color: white;
// //       font-family: monospace;
// //       font-size: 12px;
// //       background: rgba(0,0,0,0.5);
// //       padding: 5px;
// //       border-radius: 5px;
// //     }
// //   </style>
// // </head>
// // <body>
// //   <div class="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
// //   <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
// //   <script>
// //     const H = 0.5;
// //     const PROPORTIONS = {
// //       headRadius: 0.5 * H, neckLength: 0.25 * H, pelvisToWaist: 0.25 * H,
// //       waistToChest: 0.75 * H, chestWidth: 0.25 * H, pelvisWidth: 0.28 * H,
// //       pelvisHeight: 0.15 * H, upperArmLength: 0.65 * H, lowerArmLength: 0.60 * H,
// //       armThickness: 0.07 * H, upperLegLength: 1.25 * H, lowerLegLength: 1.25 * H,
// //       legThickness: 0.08 * H, footLength: 0.25 * H, jointRadius: 0.05 * H,
// //       bindPoseRootY: 1.25,
// //     };
    
// //     const scene = new THREE.Scene();
// //     scene.background = new THREE.Color(0x1a1a2e);
// //     const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
// //     camera.position.set(3, 2, 5);
// //     camera.lookAt(0, 1.25, 0);
// //     const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
// //     renderer.setSize(1920, 1080);
// //     renderer.setPixelRatio(1);
// //     document.body.appendChild(renderer.domElement);
    
// //     const ambientLight = new THREE.AmbientLight(0x404060);
// //     scene.add(ambientLight);
// //     const mainLight = new THREE.DirectionalLight(0xffffff, 1);
// //     mainLight.position.set(5, 10, 7);
// //     scene.add(mainLight);
// //     const fillLight = new THREE.PointLight(0x4466cc, 0.3);
// //     fillLight.position.set(-2, 3, 4);
// //     scene.add(fillLight);
    
// //     const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
// //     gridHelper.position.y = 0;
// //     scene.add(gridHelper);
    
// //     const motionData = ${JSON.stringify(motionData)};
// //     const duration = ${duration};
// //     const jointsData = motionData.joints || {};
    
// //     function sampleKeyframes(keyframes, time) {
// //       if (!keyframes || !Array.isArray(keyframes) || keyframes.length === 0) return 0;
// //       if (keyframes.length === 1) return keyframes[0][1];
// //       let prev = keyframes[0], next = keyframes[keyframes.length - 1];
// //       for (let i = 0; i < keyframes.length - 1; i++) {
// //         if (time >= keyframes[i][0] && time <= keyframes[i + 1][0]) {
// //           prev = keyframes[i];
// //           next = keyframes[i + 1];
// //           break;
// //         }
// //       }
// //       if (prev[0] === next[0]) return prev[1];
// //       const t = (time - prev[0]) / (next[0] - prev[0]);
// //       return prev[1] + t * (next[1] - prev[1]);
// //     }
    
// //     function getJointRotation(jointName, axis, time) {
// //       const joint = jointsData[jointName];
// //       if (!joint || !joint[axis] || joint[axis].length === 0) return 0;
// //       return sampleKeyframes(joint[axis], time);
// //     }
    
// //     function getRootPosition(time) {
// //       if (!motionData.rootPosition) return { x: 0, y: PROPORTIONS.bindPoseRootY, z: 0 };
// //       return {
// //         x: sampleKeyframes(motionData.rootPosition.x, time),
// //         y: sampleKeyframes(motionData.rootPosition.y, time),
// //         z: sampleKeyframes(motionData.rootPosition.z, time)
// //       };
// //     }
    
// //     let currentMeshes = [];
// //     function clearMeshes() { currentMeshes.forEach(m => { if (m.parent) scene.remove(m); }); currentMeshes = []; }
    
// //     function createCylinderBetween(p1, p2, radius, color) {
// //       const start = new THREE.Vector3(p1.x, p1.y, p1.z);
// //       const end = new THREE.Vector3(p2.x, p2.y, p2.z);
// //       const direction = new THREE.Vector3().subVectors(end, start);
// //       const length = direction.length();
// //       if (length < 0.01) return null;
// //       const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
// //       const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
// //       const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
// //       const material = new THREE.MeshStandardMaterial({ color: color });
// //       const cylinder = new THREE.Mesh(geometry, material);
// //       cylinder.position.copy(center);
// //       cylinder.quaternion.copy(quaternion);
// //       return cylinder;
// //     }
    
// //     let lastTime = -1;
// //     function renderStickFigure(time) {
// //       if (Math.abs(time - lastTime) < 0.001 && lastTime !== -1) return;
// //       lastTime = time;
// //       clearMeshes();
      
// //       const rootPos = getRootPosition(time);
// //       const pelvisPos = { x: rootPos.x, y: rootPos.y, z: rootPos.z };
      
// //       const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
// //       const leftElbowZ = getJointRotation('leftElbow', 'z', time);
// //       const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
// //       const rightElbowZ = getJointRotation('rightElbow', 'z', time);
// //       const leftHipZ = getJointRotation('leftHip', 'z', time);
// //       const leftKneeZ = getJointRotation('leftKnee', 'z', time);
// //       const rightHipZ = getJointRotation('rightHip', 'z', time);
// //       const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
// //       const leftElbowAcc = leftShoulderZ + leftElbowZ;
// //       const rightElbowAcc = rightShoulderZ + rightElbowZ;
// //       const leftKneeAcc = leftHipZ + leftKneeZ;
// //       const rightKneeAcc = rightHipZ + rightKneeZ;
      
// //       const torsoBottom = { x: pelvisPos.x, y: PROPORTIONS.bindPoseRootY, z: pelvisPos.z };
// //       const torsoTop = { x: pelvisPos.x, y: torsoBottom.y + 1.25 * H, z: pelvisPos.z };
// //       const torso = createCylinderBetween(torsoTop, torsoBottom, 0.06, 0xffaa44);
// //       if (torso) { scene.add(torso); currentMeshes.push(torso); }
      
// //       const headCenter = { x: pelvisPos.x, y: torsoTop.y + PROPORTIONS.headRadius, z: pelvisPos.z };
// //       const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
// //       const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
// //       const head = new THREE.Mesh(headGeo, headMat);
// //       head.position.set(headCenter.x, headCenter.y, headCenter.z);
// //       scene.add(head);
// //       currentMeshes.push(head);
      
// //       // Arms
// //       const leftShoulderPos = { x: pelvisPos.x - 0.1, y: torsoTop.y - 0.15, z: pelvisPos.z };
// //       const leftElbowPos = { x: leftShoulderPos.x - Math.sin(leftShoulderZ) * 0.65 * H, y: leftShoulderPos.y - Math.cos(leftShoulderZ) * 0.65 * H, z: leftShoulderPos.z };
// //       const leftWristPos = { x: leftElbowPos.x - Math.sin(leftElbowAcc) * 0.6 * H, y: leftElbowPos.y - Math.cos(leftElbowAcc) * 0.6 * H, z: leftElbowPos.z };
// //       const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, 0.07, 0xffaa44);
// //       if (leftUpperArm) scene.add(leftUpperArm);
// //       const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, 0.05, 0xff9944);
// //       if (leftLowerArm) scene.add(leftLowerArm);
      
// //       const rightShoulderPos = { x: pelvisPos.x + 0.1, y: torsoTop.y - 0.15, z: pelvisPos.z };
// //       const rightElbowPos = { x: rightShoulderPos.x + Math.sin(rightShoulderZ) * 0.65 * H, y: rightShoulderPos.y - Math.cos(rightShoulderZ) * 0.65 * H, z: rightShoulderPos.z };
// //       const rightWristPos = { x: rightElbowPos.x + Math.sin(rightElbowAcc) * 0.6 * H, y: rightElbowPos.y - Math.cos(rightElbowAcc) * 0.6 * H, z: rightElbowPos.z };
// //       const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, 0.07, 0xffaa44);
// //       if (rightUpperArm) scene.add(rightUpperArm);
// //       const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, 0.05, 0xff9944);
// //       if (rightLowerArm) scene.add(rightLowerArm);
      
// //       // Legs
// //       const leftHipPos = { x: pelvisPos.x - 0.2, y: torsoBottom.y, z: pelvisPos.z };
// //       const leftKneePos = { x: leftHipPos.x - Math.sin(leftHipZ) * 0.65 * H, y: leftHipPos.y - Math.cos(leftHipZ) * 0.65 * H, z: leftHipPos.z };
// //       const leftAnklePos = { x: leftKneePos.x - Math.sin(leftKneeAcc) * 0.65 * H, y: leftKneePos.y - Math.cos(leftKneeAcc) * 0.65 * H, z: leftKneePos.z };
// //       const leftToePos = { x: leftAnklePos.x, y: leftAnklePos.y - 0.125 * H, z: leftAnklePos.z + 0.05 };
// //       const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, 0.08, 0xffaa44);
// //       if (leftUpperLeg) scene.add(leftUpperLeg);
// //       const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, 0.06, 0xff9944);
// //       if (leftLowerLeg) scene.add(leftLowerLeg);
// //       const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
// //       if (leftFoot) scene.add(leftFoot);
      
// //       const rightHipPos = { x: pelvisPos.x + 0.2, y: torsoBottom.y, z: pelvisPos.z };
// //       const rightKneePos = { x: rightHipPos.x + Math.sin(rightHipZ) * 0.65 * H, y: rightHipPos.y - Math.cos(rightHipZ) * 0.65 * H, z: rightHipPos.z };
// //       const rightAnklePos = { x: rightKneePos.x + Math.sin(rightKneeAcc) * 0.65 * H, y: rightKneePos.y - Math.cos(rightKneeAcc) * 0.65 * H, z: rightKneePos.z };
// //       const rightToePos = { x: rightAnklePos.x, y: rightAnklePos.y - 0.125 * H, z: rightAnklePos.z + 0.05 };
// //       const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, 0.08, 0xffaa44);
// //       if (rightUpperLeg) scene.add(rightUpperLeg);
// //       const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, 0.06, 0xff9944);
// //       if (rightLowerLeg) scene.add(rightLowerLeg);
// //       const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
// //       if (rightFoot) scene.add(rightFoot);
// //     }
    
// //     let currentTime = 0;
// //     function renderFrame() {
// //       renderStickFigure(currentTime);
// //       renderer.render(scene, camera);
// //       window.frameRendered = true;
// //     }
    
// //     Object.defineProperty(window, 'currentTime', {
// //       set(value) { currentTime = value; renderFrame(); },
// //       get() { return currentTime; }
// //     });
    
// //     renderStickFigure(0);
// //     renderer.render(scene, camera);
// //     window.rendererReady = true;
// //     window.frameRendered = true;
// //   </script>
// // </body>
// // </html>`;
// // }

// // // ============================================================
// // // ALGORITHM 3: CONTINUOUS ANIMATION RENDERING (Fastest, Less Accurate)
// // // Characteristics:
// // // - Animation runs continuously in browser
// // // - Screenshots captured at fixed intervals
// // // - Fastest processing
// // // - May miss frames or have slight timing issues
// // // - Best for preview/quick exports
// // // ============================================================

// // function generateHTML_Continuous(motionData, duration, format) {
// //   return `<!DOCTYPE html>
// // <html>
// // <head>
// //   <style>
// //     body { margin: 0; overflow: hidden; background: #1a1a2e; }
// //     canvas { display: block; }
// //     .info {
// //       position: absolute;
// //       bottom: 10px;
// //       left: 10px;
// //       color: white;
// //       font-family: monospace;
// //       font-size: 12px;
// //       background: rgba(0,0,0,0.5);
// //       padding: 5px;
// //       border-radius: 5px;
// //     }
// //   </style>
// // </head>
// // <body>
// //   <div class="info" id="info">Rendering: ${motionData.name || 'Animation'} | ${duration}s | ${format}</div>
  
// //   <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
// //   <script>
// //     const H = 0.5;
// //     const PROPORTIONS = {
// //       headRadius: 0.5 * H, neckLength: 0.25 * H, pelvisToWaist: 0.25 * H,
// //       waistToChest: 0.75 * H, chestWidth: 0.25 * H, pelvisWidth: 0.28 * H,
// //       pelvisHeight: 0.15 * H, upperArmLength: 0.65 * H, lowerArmLength: 0.60 * H,
// //       armThickness: 0.07 * H, upperLegLength: 1.25 * H, lowerLegLength: 1.25 * H,
// //       legThickness: 0.08 * H, footLength: 0.25 * H, jointRadius: 0.05 * H,
// //       bindPoseRootY: 1.25,
// //     };
    
// //     const scene = new THREE.Scene();
// //     scene.background = new THREE.Color(0x1a1a2e);
// //     const camera = new THREE.PerspectiveCamera(45, 1920/1080, 0.1, 1000);
// //     camera.position.set(3, 2, 5);
// //     camera.lookAt(0, 1.25, 0);
// //     const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
// //     renderer.setSize(1920, 1080);
// //     renderer.setPixelRatio(1);
// //     document.body.appendChild(renderer.domElement);
    
// //     const ambientLight = new THREE.AmbientLight(0x404060);
// //     scene.add(ambientLight);
// //     const mainLight = new THREE.DirectionalLight(0xffffff, 1);
// //     mainLight.position.set(5, 10, 7);
// //     scene.add(mainLight);
// //     const fillLight = new THREE.PointLight(0x4466cc, 0.3);
// //     fillLight.position.set(-2, 3, 4);
// //     scene.add(fillLight);
    
// //     const gridHelper = new THREE.GridHelper(20, 20, 0x888888, 0x444444);
// //     gridHelper.position.y = 0;
// //     scene.add(gridHelper);
    
// //     const motionData = ${JSON.stringify(motionData)};
// //     const duration = ${duration};
// //     const jointsData = motionData.joints || {};
    
// //     function sampleKeyframes(keyframes, time) {
// //       if (!keyframes || !Array.isArray(keyframes) || keyframes.length === 0) return 0;
// //       if (keyframes.length === 1) return keyframes[0][1];
// //       let animTime = time % duration;
// //       let prev = keyframes[0], next = keyframes[keyframes.length - 1];
// //       for (let i = 0; i < keyframes.length - 1; i++) {
// //         if (animTime >= keyframes[i][0] && animTime <= keyframes[i + 1][0]) {
// //           prev = keyframes[i];
// //           next = keyframes[i + 1];
// //           break;
// //         }
// //       }
// //       if (prev[0] === next[0]) return prev[1];
// //       const t = (animTime - prev[0]) / (next[0] - prev[0]);
// //       return prev[1] + t * (next[1] - prev[1]);
// //     }
    
// //     function getJointRotation(jointName, axis, time) {
// //       const joint = jointsData[jointName];
// //       if (!joint || !joint[axis] || joint[axis].length === 0) return 0;
// //       return sampleKeyframes(joint[axis], time);
// //     }
    
// //     function getRootPosition(time) {
// //       if (!motionData.rootPosition) return { x: 0, y: PROPORTIONS.bindPoseRootY, z: 0 };
// //       return {
// //         x: sampleKeyframes(motionData.rootPosition.x, time),
// //         y: sampleKeyframes(motionData.rootPosition.y, time),
// //         z: sampleKeyframes(motionData.rootPosition.z, time)
// //       };
// //     }
    
// //     let currentMeshes = [];
// //     function clearMeshes() { currentMeshes.forEach(m => { if (m.parent) scene.remove(m); }); currentMeshes = []; }
    
// //     function createCylinderBetween(p1, p2, radius, color) {
// //       const start = new THREE.Vector3(p1.x, p1.y, p1.z);
// //       const end = new THREE.Vector3(p2.x, p2.y, p2.z);
// //       const direction = new THREE.Vector3().subVectors(end, start);
// //       const length = direction.length();
// //       if (length < 0.01) return null;
// //       const center = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
// //       const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
// //       const geometry = new THREE.CylinderGeometry(radius, radius, length, 8);
// //       const material = new THREE.MeshStandardMaterial({ color: color });
// //       const cylinder = new THREE.Mesh(geometry, material);
// //       cylinder.position.copy(center);
// //       cylinder.quaternion.copy(quaternion);
// //       return cylinder;
// //     }
    
// //     function renderStickFigure(time) {
// //       clearMeshes();
      
// //       const rootPos = getRootPosition(time);
// //       const pelvisPos = { x: rootPos.x, y: rootPos.y, z: rootPos.z };
      
// //       const leftShoulderZ = getJointRotation('leftShoulder', 'z', time);
// //       const leftElbowZ = getJointRotation('leftElbow', 'z', time);
// //       const rightShoulderZ = getJointRotation('rightShoulder', 'z', time);
// //       const rightElbowZ = getJointRotation('rightElbow', 'z', time);
// //       const leftHipZ = getJointRotation('leftHip', 'z', time);
// //       const leftKneeZ = getJointRotation('leftKnee', 'z', time);
// //       const rightHipZ = getJointRotation('rightHip', 'z', time);
// //       const rightKneeZ = getJointRotation('rightKnee', 'z', time);
      
// //       const leftElbowAcc = leftShoulderZ + leftElbowZ;
// //       const rightElbowAcc = rightShoulderZ + rightElbowZ;
// //       const leftKneeAcc = leftHipZ + leftKneeZ;
// //       const rightKneeAcc = rightHipZ + rightKneeZ;
      
// //       const torsoBottom = { x: pelvisPos.x, y: PROPORTIONS.bindPoseRootY, z: pelvisPos.z };
// //       const torsoTop = { x: pelvisPos.x, y: torsoBottom.y + 1.25 * H, z: pelvisPos.z };
// //       const torso = createCylinderBetween(torsoTop, torsoBottom, 0.06, 0xffaa44);
// //       if (torso) { scene.add(torso); currentMeshes.push(torso); }
      
// //       const headCenter = { x: pelvisPos.x, y: torsoTop.y + PROPORTIONS.headRadius, z: pelvisPos.z };
// //       const headGeo = new THREE.SphereGeometry(PROPORTIONS.headRadius, 32, 32);
// //       const headMat = new THREE.MeshStandardMaterial({ color: 0xffaa44 });
// //       const head = new THREE.Mesh(headGeo, headMat);
// //       head.position.set(headCenter.x, headCenter.y, headCenter.z);
// //       scene.add(head);
// //       currentMeshes.push(head);
      
// //       const leftShoulderPos = { x: pelvisPos.x - 0.1, y: torsoTop.y - 0.15, z: pelvisPos.z };
// //       const leftElbowPos = { x: leftShoulderPos.x - Math.sin(leftShoulderZ) * 0.65 * H, y: leftShoulderPos.y - Math.cos(leftShoulderZ) * 0.65 * H, z: leftShoulderPos.z };
// //       const leftWristPos = { x: leftElbowPos.x - Math.sin(leftElbowAcc) * 0.6 * H, y: leftElbowPos.y - Math.cos(leftElbowAcc) * 0.6 * H, z: leftElbowPos.z };
// //       const leftUpperArm = createCylinderBetween(leftShoulderPos, leftElbowPos, 0.07, 0xffaa44);
// //       if (leftUpperArm) scene.add(leftUpperArm);
// //       const leftLowerArm = createCylinderBetween(leftElbowPos, leftWristPos, 0.05, 0xff9944);
// //       if (leftLowerArm) scene.add(leftLowerArm);
      
// //       const rightShoulderPos = { x: pelvisPos.x + 0.1, y: torsoTop.y - 0.15, z: pelvisPos.z };
// //       const rightElbowPos = { x: rightShoulderPos.x + Math.sin(rightShoulderZ) * 0.65 * H, y: rightShoulderPos.y - Math.cos(rightShoulderZ) * 0.65 * H, z: rightShoulderPos.z };
// //       const rightWristPos = { x: rightElbowPos.x + Math.sin(rightElbowAcc) * 0.6 * H, y: rightElbowPos.y - Math.cos(rightElbowAcc) * 0.6 * H, z: rightElbowPos.z };
// //       const rightUpperArm = createCylinderBetween(rightShoulderPos, rightElbowPos, 0.07, 0xffaa44);
// //       if (rightUpperArm) scene.add(rightUpperArm);
// //       const rightLowerArm = createCylinderBetween(rightElbowPos, rightWristPos, 0.05, 0xff9944);
// //       if (rightLowerArm) scene.add(rightLowerArm);
      
// //       const leftHipPos = { x: pelvisPos.x - 0.2, y: torsoBottom.y, z: pelvisPos.z };
// //       const leftKneePos = { x: leftHipPos.x - Math.sin(leftHipZ) * 0.65 * H, y: leftHipPos.y - Math.cos(leftHipZ) * 0.65 * H, z: leftHipPos.z };
// //       const leftAnklePos = { x: leftKneePos.x - Math.sin(leftKneeAcc) * 0.65 * H, y: leftKneePos.y - Math.cos(leftKneeAcc) * 0.65 * H, z: leftKneePos.z };
// //       const leftToePos = { x: leftAnklePos.x, y: leftAnklePos.y - 0.125 * H, z: leftAnklePos.z + 0.05 };
// //       const leftUpperLeg = createCylinderBetween(leftHipPos, leftKneePos, 0.08, 0xffaa44);
// //       if (leftUpperLeg) scene.add(leftUpperLeg);
// //       const leftLowerLeg = createCylinderBetween(leftKneePos, leftAnklePos, 0.06, 0xff9944);
// //       if (leftLowerLeg) scene.add(leftLowerLeg);
// //       const leftFoot = createCylinderBetween(leftAnklePos, leftToePos, 0.05, 0xff8844);
// //       if (leftFoot) scene.add(leftFoot);
      
// //       const rightHipPos = { x: pelvisPos.x + 0.2, y: torsoBottom.y, z: pelvisPos.z };
// //       const rightKneePos = { x: rightHipPos.x + Math.sin(rightHipZ) * 0.65 * H, y: rightHipPos.y - Math.cos(rightHipZ) * 0.65 * H, z: rightHipPos.z };
// //       const rightAnklePos = { x: rightKneePos.x + Math.sin(rightKneeAcc) * 0.65 * H, y: rightKneePos.y - Math.cos(rightKneeAcc) * 0.65 * H, z: rightKneePos.z };
// //       const rightToePos = { x: rightAnklePos.x, y: rightAnklePos.y - 0.125 * H, z: rightAnklePos.z + 0.05 };
// //       const rightUpperLeg = createCylinderBetween(rightHipPos, rightKneePos, 0.08, 0xffaa44);
// //       if (rightUpperLeg) scene.add(rightUpperLeg);
// //       const rightLowerLeg = createCylinderBetween(rightKneePos, rightAnklePos, 0.06, 0xff9944);
// //       if (rightLowerLeg) scene.add(rightLowerLeg);
// //       const rightFoot = createCylinderBetween(rightAnklePos, rightToePos, 0.05, 0xff8844);
// //       if (rightFoot) scene.add(rightFoot);
// //     }
    
// //     let startTime = performance.now() / 1000;
// //     let currentTime = 0;
// //     let animationId = null;
    
// //     function animate() {
// //       const now = performance.now() / 1000;
// //       const elapsed = now - startTime;
// //       currentTime = elapsed % duration;
      
// //       const info = document.getElementById('info');
// //       if (info) info.textContent = 'Rendering: '+${currentTime.toFixed(2)}+'s' / ${duration}+'s | Continuous Mode';
      
// //       renderStickFigure(currentTime);
// //       renderer.render(scene, camera);
      
// //       animationId = requestAnimationFrame(animate);
// //     }
    
// //     // Expose manual control for frame capture
// //     window.useManualTime = false;
// //     window.manualTime = 0;
    
// //     Object.defineProperty(window, 'useManualTime', {
// //       set(value) { window._useManualTime = value; },
// //       get() { return window._useManualTime || false; }
// //     });
    
// //     Object.defineProperty(window, 'manualTime', {
// //       set(value) { 
// //         window._manualTime = Math.min(Math.max(0, value), duration);
// //         if (window.useManualTime) {
// //           renderStickFigure(window._manualTime);
// //           renderer.render(scene, camera);
// //         }
// //       },
// //       get() { return window._manualTime || 0; }
// //     });
    
// //     animate();
// //     window.rendererReady = true;
// //   </script>
// // </body>
// // </html>`;
// // }

// // // ============================================================
// // // ALGORITHM 1 PROCESSOR: Single Frame Rendering
// // // Characteristics: Most accurate, slower, waits for each frame
// // // ============================================================
// // async function processExport_SingleFrame(jobId) {
// //   let browser = null;
// //   const startTime = Date.now();
  
// //   try {
// //     const job = await ExportJob.findByPk(jobId, {
// //       include: [{ model: Motion, as: 'Motion' }]
// //     });
// //     if (!job) return;
    
// //     await job.update({ status: 'processing', error_message: 'Starting single-frame export...' });
    
// //     const motionData = typeof job.Motion.animation_data === 'string' 
// //       ? JSON.parse(job.Motion.animation_data) 
// //       : job.Motion.animation_data;
// //     const duration = motionData.duration || 2.0;
// //     const format = job.format;
// //     const fps = 30;
// //     const totalFrames = Math.ceil(duration * fps);
    
// //     const htmlContent = generateHTML_SingleFrame(motionData, duration, format);
// //     const htmlPath = path.join(framesDir, `render_single_${jobId}.html`);
// //     fs.writeFileSync(htmlPath, htmlContent);
    
// //     browser = await puppeteer.launch({
// //       executablePath: '/usr/bin/chromium-browser',
// //       headless: true,
// //       args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
// //     });
    
// //     const page = await browser.newPage();
// //     await page.setViewport({ width: 1920, height: 1080 });
// //     await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
// //     await page.waitForFunction('window.rendererReady === true', { timeout: 30000 });
    
// //     const frames = [];
    
// //     for (let i = 0; i <= totalFrames; i++) {
// //       const time = (i / totalFrames) * duration;
// //       const frameStart = Date.now();
      
// //       await page.evaluate((t) => {
// //         window.frameRendered = false;
// //         window.currentTime = t;
// //       }, time);
      
// //       await page.waitForFunction('window.frameRendered === true', { timeout: 10000 });
      
// //       const screenshot = await page.screenshot({ type: 'png' });
// //       const framePath = path.join(framesDir, `frame_single_${jobId}_${i.toString().padStart(4, '0')}.png`);
// //       fs.writeFileSync(framePath, screenshot);
// //       frames.push(framePath);
      
// //       const frameTime = Date.now() - frameStart;
// //       await job.update({ 
// //         error_message: `[Single-Frame] Frame ${i}/${totalFrames} (${Math.round((i/totalFrames)*100)}%) - ${frameTime}ms/frame`
// //       });
      
// //       if (i % 30 === 0) {
// //         console.log(`[Single-Frame] Frame ${i}/${totalFrames} at ${time.toFixed(2)}s (${frameTime}ms)`);
// //       }
// //     }
    
// //     const outputFilename = `export_single_${jobId}_${Date.now()}.${format}`;
// //     const outputPath = path.join(exportsDir, outputFilename);
// //     const relativePath = `/exports/${outputFilename}`;
    
// //     await new Promise((resolve, reject) => {
// //       const command = ffmpeg()
// //         .input(path.join(framesDir, `frame_single_${jobId}_%04d.png`))
// //         .inputFPS(fps);
      
// //       if (format === 'mp4') {
// //         command.outputOptions(['-c:v libx264', '-pix_fmt yuv420p', '-preset medium', '-crf 23', '-movflags +faststart']);
// //       } else if (format === 'webm') {
// //         command.outputOptions(['-c:v libvpx-vp9', '-pix_fmt yuv420p', '-crf 30', '-b:v 0', '-deadline realtime']);
// //       } else if (format === 'gif') {
// //         command.inputFPS(15).outputOptions(['-vf fps=15,scale=854:-1:flags=lanczos', '-c:v gif', '-loop 0']);
// //       }
// //       command.output(outputPath).on('end', resolve).on('error', reject).run();
// //     });
    
// //     frames.forEach(f => { try { fs.unlinkSync(f); } catch(e) {} });
// //     try { fs.unlinkSync(htmlPath); } catch(e) {}
    
// //     const totalTime = (Date.now() - startTime) / 1000;
// //     await job.update({
// //       status: 'completed',
// //       output_url: relativePath,
// //       completed_at: new Date(),
// //       error_message: `Single-Frame completed in ${totalTime}s (${Math.round(totalTime/totalFrames*1000)}ms/frame avg)`
// //     });
    
// //     console.log(`✅ Single-Frame: ${totalTime}s for ${totalFrames} frames (${Math.round(totalTime/totalFrames*1000)}ms/frame)`);
    
// //   } catch (error) {
// //     console.error(`❌ Single-Frame failed:`, error);
// //     await ExportJob.update({ status: 'failed', error_message: `Single-Frame: ${error.message}` }, { where: { id: jobId } });
// //   } finally {
// //     if (browser) await browser.close();
// //   }
// // }

// // // ============================================================
// // // ALGORITHM 2 PROCESSOR: External Trigger Rendering (Balanced)
// // // Characteristics: Balanced speed/accuracy, reliable timing
// // // ============================================================
// // async function processExport_ExternalTrigger(jobId) {
// //   let browser = null;
// //   const startTime = Date.now();
  
// //   try {
// //     const job = await ExportJob.findByPk(jobId, {
// //       include: [{ model: Motion, as: 'Motion' }]
// //     });
// //     if (!job) return;
    
// //     await job.update({ status: 'processing', error_message: 'Starting external-trigger export...' });
    
// //     const motionData = typeof job.Motion.animation_data === 'string' 
// //       ? JSON.parse(job.Motion.animation_data) 
// //       : job.Motion.animation_data;
// //     const duration = motionData.duration || 2.0;
// //     const format = job.format;
// //     const fps = 30;
// //     const totalFrames = Math.ceil(duration * fps);
    
// //     const htmlContent = generateHTML_ExternalTrigger(motionData, duration, format);
// //     const htmlPath = path.join(framesDir, `render_ext_${jobId}.html`);
// //     fs.writeFileSync(htmlPath, htmlContent);
    
// //     browser = await puppeteer.launch({
// //       executablePath: '/usr/bin/chromium-browser',
// //       headless: true,
// //       args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
// //     });
    
// //     const page = await browser.newPage();
// //     await page.setViewport({ width: 1920, height: 1080 });
// //     await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
// //     await page.waitForFunction('window.rendererReady === true', { timeout: 30000 });
    
// //     const frames = [];
    
// //     for (let i = 0; i <= totalFrames; i++) {
// //       const time = (i / totalFrames) * duration;
// //       const frameStart = Date.now();
      
// //       await page.evaluate((t) => {
// //         window.frameRendered = false;
// //         window.currentTime = t;
// //       }, time);
      
// //       await page.waitForFunction('window.frameRendered === true', { timeout: 10000 });
      
// //       const screenshot = await page.screenshot({ type: 'png' });
// //       const framePath = path.join(framesDir, `frame_ext_${jobId}_${i.toString().padStart(4, '0')}.png`);
// //       fs.writeFileSync(framePath, screenshot);
// //       frames.push(framePath);
      
// //       const frameTime = Date.now() - frameStart;
// //       await job.update({ 
// //         error_message: `[External-Trigger] Frame ${i}/${totalFrames} (${Math.round((i/totalFrames)*100)}%) - ${frameTime}ms/frame`
// //       });
      
// //       if (i % 30 === 0) {
// //         console.log(`[External-Trigger] Frame ${i}/${totalFrames} at ${time.toFixed(2)}s (${frameTime}ms)`);
// //       }
// //     }
    
// //     const outputFilename = `export_ext_${jobId}_${Date.now()}.${format}`;
// //     const outputPath = path.join(exportsDir, outputFilename);
// //     const relativePath = `/exports/${outputFilename}`;
    
// //     await new Promise((resolve, reject) => {
// //       const command = ffmpeg()
// //         .input(path.join(framesDir, `frame_ext_${jobId}_%04d.png`))
// //         .inputFPS(fps);
      
// //       if (format === 'mp4') {
// //         command.outputOptions(['-c:v libx264', '-pix_fmt yuv420p', '-preset medium', '-crf 23', '-movflags +faststart']);
// //       } else if (format === 'webm') {
// //         command.outputOptions(['-c:v libvpx-vp9', '-pix_fmt yuv420p', '-crf 30', '-b:v 0', '-deadline realtime']);
// //       } else if (format === 'gif') {
// //         command.inputFPS(15).outputOptions(['-vf fps=15,scale=854:-1:flags=lanczos', '-c:v gif', '-loop 0']);
// //       }
// //       command.output(outputPath).on('end', resolve).on('error', reject).run();
// //     });
    
// //     frames.forEach(f => { try { fs.unlinkSync(f); } catch(e) {} });
// //     try { fs.unlinkSync(htmlPath); } catch(e) {}
    
// //     const totalTime = (Date.now() - startTime) / 1000;
// //     await job.update({
// //       status: 'completed',
// //       output_url: relativePath,
// //       completed_at: new Date(),
// //       error_message: `External-Trigger completed in ${totalTime}s (${Math.round(totalTime/totalFrames*1000)}ms/frame avg)`
// //     });
    
// //     console.log(`✅ External-Trigger: ${totalTime}s for ${totalFrames} frames (${Math.round(totalTime/totalFrames*1000)}ms/frame)`);
    
// //   } catch (error) {
// //     console.error(`❌ External-Trigger failed:`, error);
// //     await ExportJob.update({ status: 'failed', error_message: `External-Trigger: ${error.message}` }, { where: { id: jobId } });
// //   } finally {
// //     if (browser) await browser.close();
// //   }
// // }

// // // ============================================================
// // // ALGORITHM 3 PROCESSOR: Continuous Animation Rendering (Fastest)
// // // Characteristics: Fastest, continuous animation, screenshot at intervals
// // // ============================================================
// // async function processExport_Continuous(jobId) {
// //   let browser = null;
// //   const startTime = Date.now();
  
// //   try {
// //     const job = await ExportJob.findByPk(jobId, {
// //       include: [{ model: Motion, as: 'Motion' }]
// //     });
// //     if (!job) return;
    
// //     await job.update({ status: 'processing', error_message: 'Starting continuous export...' });
    
// //     const motionData = typeof job.Motion.animation_data === 'string' 
// //       ? JSON.parse(job.Motion.animation_data) 
// //       : job.Motion.animation_data;
// //     const duration = motionData.duration || 2.0;
// //     const format = job.format;
// //     const fps = 30;
// //     const totalFrames = Math.ceil(duration * fps);
// //     const frameInterval = 1000 / fps; // milliseconds per frame
    
// //     const htmlContent = generateHTML_Continuous(motionData, duration, format);
// //     const htmlPath = path.join(framesDir, `render_cont_${jobId}.html`);
// //     fs.writeFileSync(htmlPath, htmlContent);
    
// //     browser = await puppeteer.launch({
// //       executablePath: '/usr/bin/chromium-browser',
// //       headless: true,
// //       args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
// //     });
    
// //     const page = await browser.newPage();
// //     await page.setViewport({ width: 1920, height: 1080 });
// //     await page.goto(`file://${htmlPath}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
// //     await page.waitForFunction('window.rendererReady === true', { timeout: 30000 });
    
// //     const frames = [];
    
// //     // Switch to manual time control for consistent frame capture
// //     await page.evaluate(() => {
// //       window.useManualTime = true;
// //     });
    
// //     for (let i = 0; i <= totalFrames; i++) {
// //       const targetTime = (i / totalFrames) * duration;
// //       const frameStart = Date.now();
      
// //       await page.evaluate((t) => {
// //         window.manualTime = t;
// //       }, targetTime);
      
// //       // Allow time for render
// //       await new Promise(resolve => setTimeout(resolve, 50));
      
// //       const screenshot = await page.screenshot({ type: 'png' });
// //       const framePath = path.join(framesDir, `frame_cont_${jobId}_${i.toString().padStart(4, '0')}.png`);
// //       fs.writeFileSync(framePath, screenshot);
// //       frames.push(framePath);
      
// //       const frameTime = Date.now() - frameStart;
// //       await job.update({ 
// //         error_message: `[Continuous] Frame ${i}/${totalFrames} (${Math.round((i/totalFrames)*100)}%) - ${frameTime}ms/frame`
// //       });
      
// //       if (i % 30 === 0) {
// //         console.log(`[Continuous] Frame ${i}/${totalFrames} at ${targetTime.toFixed(2)}s (${frameTime}ms)`);
// //       }
// //     }
    
// //     const outputFilename = `export_cont_${jobId}_${Date.now()}.${format}`;
// //     const outputPath = path.join(exportsDir, outputFilename);
// //     const relativePath = `/exports/${outputFilename}`;
    
// //     await new Promise((resolve, reject) => {
// //       const command = ffmpeg()
// //         .input(path.join(framesDir, `frame_cont_${jobId}_%04d.png`))
// //         .inputFPS(fps);
      
// //       if (format === 'mp4') {
// //         command.outputOptions(['-c:v libx264', '-pix_fmt yuv420p', '-preset medium', '-crf 23', '-movflags +faststart']);
// //       } else if (format === 'webm') {
// //         command.outputOptions(['-c:v libvpx-vp9', '-pix_fmt yuv420p', '-crf 30', '-b:v 0', '-deadline realtime']);
// //       } else if (format === 'gif') {
// //         command.inputFPS(15).outputOptions(['-vf fps=15,scale=854:-1:flags=lanczos', '-c:v gif', '-loop 0']);
// //       }
// //       command.output(outputPath).on('end', resolve).on('error', reject).run();
// //     });
    
// //     frames.forEach(f => { try { fs.unlinkSync(f); } catch(e) {} });
// //     try { fs.unlinkSync(htmlPath); } catch(e) {}
    
// //     const totalTime = (Date.now() - startTime) / 1000;
// //     await job.update({
// //       status: 'completed',
// //       output_url: relativePath,
// //       completed_at: new Date(),
// //       error_message: `Continuous completed in ${totalTime}s (${Math.round(totalTime/totalFrames*1000)}ms/frame avg)`
// //     });
    
// //     console.log(`✅ Continuous: ${totalTime}s for ${totalFrames} frames (${Math.round(totalTime/totalFrames*1000)}ms/frame)`);
    
// //   } catch (error) {
// //     console.error(`❌ Continuous failed:`, error);
// //     await ExportJob.update({ status: 'failed', error_message: `Continuous: ${error.message}` }, { where: { id: jobId } });
// //   } finally {
// //     if (browser) await browser.close();
// //   }
// // }

// // // ============================================================
// // // EXPORT ROUTE - Choose algorithm via query parameter
// // // Use: POST /export?algorithm=single|external|continuous
// // // ============================================================
// // router.post('/', authenticateToken, async (req, res) => {
// //   try {
// //     const { motion_id, format, options } = req.body;
// //     const algorithm = req.query.algorithm || 'single'; // 'single', 'external', 'continuous'
    
// //     const motion = await Motion.findOne({
// //       where: {
// //         id: motion_id,
// //         [Op.or]: [
// //           { is_public: true },
// //           { user_id: req.user.id }
// //         ]
// //       }
// //     });
    
// //     if (!motion) {
// //       return res.status(404).json({ error: 'Motion not found' });
// //     }
    
// //     const job = await ExportJob.create({
// //       user_id: req.user.id,
// //       motion_id: motion_id,
// //       format: format,
// //       status: 'pending',
// //       export_options: { ...(options || {}), algorithm }
// //     });
    
// //     // Start async processing with selected algorithm
// //     if (algorithm === 'single') {
// //       processExport_SingleFrame(job.id);
// //     } else if (algorithm === 'external') {
// //       processExport_ExternalTrigger(job.id);
// //     } else if (algorithm === 'continuous') {
// //       processExport_Continuous(job.id);
// //     } else {
// //       processExport_ExternalTrigger(job.id); // default
// //     }
    
// //     res.json({ job_id: job.id, message: `Export started with ${algorithm} algorithm` });
// //   } catch (error) {
// //     console.error('Export error:', error);
// //     res.status(500).json({ error: error.message });
// //   }
// // });

// // // Get all user exports
// // router.get('/list', authenticateToken, async (req, res) => {
// //   try {
// //     const exports = await ExportJob.findAll({
// //       where: { user_id: req.user.id },
// //       include: [{ model: Motion, as: 'Motion', attributes: ['name'] }],
// //       order: [['created_at', 'DESC']]
// //     });
// //     res.json(exports);
// //   } catch (error) {
// //     console.error(error);
// //     res.status(500).json({ error: 'Failed to fetch exports' });
// //   }
// // });

// // // Download export file
// // router.get('/download/:job_id', authenticateToken, async (req, res) => {
// //   try {
// //     const job = await ExportJob.findOne({
// //       where: { id: req.params.job_id, user_id: req.user.id, status: 'completed' }
// //     });
    
// //     if (!job || !job.output_url) {
// //       return res.status(404).json({ error: 'Export not found' });
// //     }
    
// //     const filePath = path.join(exportsDir, path.basename(job.output_url));
// //     if (!fs.existsSync(filePath)) {
// //       return res.status(404).json({ error: 'File not found' });
// //     }
    
// //     res.download(filePath);
// //   } catch (error) {
// //     console.error(error);
// //     res.status(500).json({ error: 'Failed to download file' });
// //   }
// // });

// // // Get job status (includes algorithm and timing info)
// // router.get('/:job_id', authenticateToken, async (req, res) => {
// //   try {
// //     const job = await ExportJob.findOne({
// //       where: { id: req.params.job_id, user_id: req.user.id }
// //     });
    
// //     if (!job) {
// //       return res.status(404).json({ error: 'Job not found' });
// //     }
    
// //     res.json(job);
// //   } catch (error) {
// //     console.error(error);
// //     res.status(500).json({ error: 'Failed to fetch job status' });
// //   }
// // });

// // module.exports = router;