


Lets create a project 'stick-figure-studio'

Stick Figure Studio (Alternative names: Stick Figure Animator, Pivot Animation Studio, StickFigure3D)
WHAT IS IT FOR?
Stick Figure Studio is a professional browser-based 3D animation tool that allows users to create, edit, and export stick figure animations using a joint-based skeletal system.


Primary Purpose
Aspect	Description
Create Animations	Users can pose stick figure characters by rotating joints, set keyframes, and create full animation sequences
Edit Motions	Modify existing animations, blend between different motions, and fine-tune timing
Export Videos	Save animations as MP4, WebM, or GIF files for sharing on social media, YouTube, or embedding in websites
Multi-Character Scenes	Animate multiple characters together in the same 3D space
Target Problems Solved
Problem	How Stick Figure Studio Solves It
Expensive software	Free, browser-based, no subscription
Steep learning curve	Intuitive joint-click + drag rotation, auto-keyframing
Complex setup	Zero installation, runs in any modern browser
Time-consuming animation	Auto-keyframe, snapping, axis locking for faster workflow
Limited export options	MP4, WebM, GIF export (browser + server)
No collaboration	Save motions to library, share via database
USE CASES
User Type	Use Case Example
YouTuber	Create animated intro/outro for videos
Teacher	Explain concepts with animated stick figures
Game Developer	Prototype character animations before implementing in Unity/Unreal
Student	Learn animation principles (timing, spacing, easing)
Hobbyist	Create memes, storyboards, or personal projects
Animator	Quick storyboarding and pose testing
KEY CAPABILITIES
Capability	What It Does
Joint-based Animation	Rotate joints (shoulders, elbows, knees) → limbs move naturally
Two Character Types	Classic (6 bones) for simplicity, Advanced (10 joints) for detail
Keyframe Timeline	Visual timeline with draggable keyframes, zoom, and snapping
Auto Keyframing	Automatically captures poses as you rotate joints
Motion Library	Pre-built animations (walk, run, jump, wave) + save custom motions
Multi-Character Scenes	Add/position multiple characters, assign different animations
Video Export	Export to MP4, WebM, or GIF (browser or server-side)
Undo/Redo	50-step history for mistakes
Strict Mode	Anatomical constraints (elbows don't bend backwards)
TECHNICAL HIGHLIGHTS
Feature	Implementation
3D Rendering	Three.js + WebGL
Animation System	Joint rotations only, positions computed via IK
Data Storage	MySQL with Sequelize ORM
Authentication	JWT + bcrypt password hashing
Video Export	FFmpeg.wasm (browser) + FFmpeg (server)
Real-time Preview	requestAnimationFrame at 60fps
UNIQUE SELLING POINTS
#	USP
1	Only browser-based stick figure animator with true 3D joint rotation
2	Free and open-source (no subscription, no watermarks)
3	Professional workflow (same as Blender/Maya but simplified)
4	Zero installation — works on any device with a browser
5	Multi-format export — MP4, WebM, GIF
COMPARISON TO ALTERNATIVES
Tool	Platform	Price	Stick Figure Studio Advantage
Pivot Animator	Windows	Free	3D, browser-based, joint rotation
Adobe Animate	Desktop	$20/month	Free, simpler workflow
Blender	Desktop	Free	Browser-based, no installation
Flipaclip	Mobile	Freemium	3D, professional keyframe timeline
Stick Nodes	Mobile	$4.99	Browser-based, multi-character scenes


CONCLUSION
Stick Figure Studio is a free, browser-based 3D animation tool designed for anyone who wants to create stick figure animations — from beginners learning animation principles to professionals prototyping character movements.

It solves the problem of expensive, complex, or limited animation software by providing a professional workflow (joint rotation, keyframes, timeline) in a simple, accessible package that runs entirely in the browser.

Project Name: Stick Figure Studio
Tagline: "Animate joints, not positions."
Goal: Democratize 3D animation by making it accessible, intuitive, and free.

----------------------------------------------

# 🛠️ STICK FIGURE STUDIO - COMPLETE TECHNOLOGY STACK

## PROJECT TECHNOLOGIES REFERENCE

---

## 1. FRONTEND TECHNOLOGIES

### Core Framework
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **React** | 18.2.0 | UI Framework | Component-based architecture, hooks, large ecosystem |
| **Vite** | 4.x | Build Tool | Fast HMR, quick builds, modern ES modules |
| **React DOM** | 18.2.0 | DOM Rendering | React's rendering layer for web |

### 3D Graphics & Animation
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Three.js** | 0.128.0 | 3D Library | Industry standard for WebGL, comprehensive features |
| **@react-three/fiber** | 8.0.0 | React Renderer | React-friendly Three.js, component-based 3D |
| **@react-three/drei** | 9.0.0 | Helper Components | OrbitControls, TransformControls, primitives |
| **@react-three/rapier** | 0.11.0 | Physics Engine | Realistic collision and constraints (planned) |

### State Management
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Zustand** | 4.3.0 | State Store | Lightweight, minimal boilerplate, no provider wrapper |

### Routing
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **React Router DOM** | 6.x | Navigation | Declarative routing, nested routes, hooks API |

### HTTP Client
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Axios** | 1.x | API Calls | Interceptors, automatic JSON transformation, error handling |

### Video Export
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **@ffmpeg/ffmpeg** | 0.12.6 | WASM FFmpeg | Browser-based video encoding, offline capability |
| **@ffmpeg/util** | 0.12.6 | FFmpeg Helpers | Fetch, toBlobURL utilities |

### Styling
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Tailwind CSS** | 3.x | Utility CSS | Rapid styling, dark mode built-in, small bundle |
| **PostCSS** | 8.x | CSS Processor | Tailwind integration, autoprefixer |
| **Autoprefixer** | 10.x | Browser Prefixing | Cross-browser compatibility |

### Icons & UI
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Lucide React** | 0.x | Icon Library | Consistent design, tree-shakable, MIT license |
| **Framer Motion** | 10.x | Animations | Smooth UI transitions, gesture support (planned) |

### Development Tools
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **ESLint** | 8.x | Code Quality | Enforces coding standards, catches errors |
| **Vite Plugin React** | 4.x | React Support | Fast refresh, JSX transformation |

---

## 2. BACKEND TECHNOLOGIES

### Runtime & Framework
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Node.js** | 18.x | JavaScript Runtime | Event-driven, non-blocking I/O, npm ecosystem |
| **Express** | 4.18.2 | Web Framework | Minimal, flexible, middleware support |

### Database & ORM
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **MySQL** | 8.x | Relational DB | ACID compliance, indexing, widespread use |
| **Sequelize** | 6.32.1 | ORM | Promise-based, migrations, model validation |
| **mysql2** | 3.6.0 | MySQL Driver | Promise support, prepared statements |

### Authentication
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **JSON Web Token (JWT)** | 9.0.2 | Token Auth | Stateless, self-contained, expiration support |
| **bcryptjs** | 2.4.3 | Password Hashing | Salted hashing, timing-safe comparison |

### File Handling
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Multer** | 1.4.5-lts.1 | File Upload | multipart/form-data handling |

### Utilities
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **dotenv** | 16.3.1 | Environment Variables | Configuration management, security |
| **cors** | 2.8.5 | Cross-Origin Support | API access from different domains |

### Development Tools
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Nodemon** | 3.0.1 | Auto-restart | Development convenience |

---

## 3. DEVOPS & DATABASE TOOLS

### Containerization
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **Docker** | 20.x + | Containerization | Consistent environment, easy setup |
| **Docker Compose** | 2.x | Multi-container | MySQL + phpMyAdmin orchestration |

### Database Management
| Technology | Version | Purpose | Why Chosen |
|------------|---------|---------|-------------|
| **phpMyAdmin** | 5.x | DB GUI | Visual database management |

---

## 4. WEB WORKERS & PERFORMANCE

| Technology | Purpose | Why Chosen |
|------------|---------|-------------|
| **Web Workers API** | Background processing | Heavy calculations off main thread |
| **RequestAnimationFrame** | Smooth animations | 60fps rendering, frame-synced updates |

---

## 5. BROWSER APIs USED

| API | Purpose |
|-----|---------|
| **localStorage** | Persistent user preferences (dark mode, character type, JWT) |
| **Canvas API** | Frame capture for video export |
| **WebGL** | Hardware-accelerated 3D rendering |
| **Blob API** | Video file download |
| **URL API** | Object URL creation for downloads |
| **requestAnimationFrame** | Animation loop |
| **Intersection Observer** | Lazy loading (planned) |

---

## 6. EXTERNAL SERVICES & CDNs

| Service | URL | Purpose |
|---------|-----|---------|
| **unpkg CDN** | https://unpkg.com | FFmpeg.wasm core files |
| **Google Fonts** | (optional) | Typography (planned) |

---

## 7. TECHNICAL ARCHITECTURE SUMMARY

### Frontend Architecture
│ REACT COMPONENT TREE │
│ App.jsx (Router, Theme, Auth) │
│ ├── StudioPage (MainStudio) │
│ │ ├── Canvas (Three.js) │
│ │ ├── StickFigure (3D Character) │
│ │ └── MotionLibrary (Sidebar) │
│ ├── MotionEditor (Modal) │
│ │ ├── Canvas + TransformControls │
│ │ ├── SkeletonBone (Hierarchy) │
│ │ ├── Timeline (Keyframes) │
│ │ └── BonePanel (Joint selector) │
│ ├── SceneManager (Multi-Character) │
│ └── ExportPanel (Video export) │

│ STATE MANAGEMENT │
│ Zustand Store: │
│ • currentMotion (playing animation) │
│ • isPlaying (playback state) │
│ • blendFactor (animation blending) │


### Backend Architecture
│ EXPRESS SERVER │
│ server.js: │
│ ├── CORS Middleware │
│ ├── JSON Body Parser │
│ ├── Static Files (public/exports) │
│ │ │
│ ├── Routes: │
│ │ ├── /api/auth/* (Login/Register) │
│ │ ├── /api/motions/* (CRUD) │
│ │ └── /api/export/* (Export jobs) │
│ │ │
│ └── Database: │
│ ├── MySQL (Sequelize ORM) │
│ ├── Users Table │
│ ├── Motions Table (JSON animation data) │
│ └── ExportJobs Table (Queue status) │



## 8. PACKAGE.JSON DEPENDENCIES (Complete)

### Frontend (client/package.json)
```json
{
  "name": "client",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "lint": "eslint ."
  },
  "dependencies": {
    "@ffmpeg/ffmpeg": "^0.12.10",
    "@ffmpeg/util": "^0.12.1",
    "@react-three/drei": "^9.122.0",
    "@react-three/fiber": "^8.18.0",
    "@react-three/rapier": "^1.5.0",
    "axios": "^1.16.1",
    "framer-motion": "^12.40.0",
    "gif.js": "^0.2.0",
    "lucide-react": "^1.16.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^7.6.1",
    "three": "^0.164.1",
    "zustand": "^4.5.2"
  },
  "devDependencies": {
    "@eslint/js": "^9.25.1",
    "@vitejs/plugin-react": "^4.3.4",
    "autoprefixer": "^10.5.0",
    "eslint": "^9.25.1",
    "eslint-plugin-react-hooks": "^5.2.0",
    "eslint-plugin-react-refresh": "^0.4.19",
    "globals": "^16.0.0",
    "postcss": "^8.5.15",
    "tailwindcss": "^3.4.19",
    "vite": "^5.4.19"
  }
}

```
### Frontend (server/package.json)
```json
{
  "name": "server",
  "version": "1.0.0",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js",
    "seed": "node seeders/seed.js",
    "seed:reset": "node seeders/seed.js",
    "test": "echo \"Error: no test specified\" && exit 1"
  },
  "keywords": [],
  "author": "",
  "license": "ISC",
  "description": "",
  "dependencies": {
    "bcryptjs": "^3.0.3",
    "cors": "^2.8.6",
    "dotenv": "^17.4.2",
    "express": "^5.2.1",
    "jsonwebtoken": "^9.0.3",
    "multer": "^2.1.1",
    "mysql2": "^3.22.3",
    "sequelize": "^6.37.8",
    "sharp": "^0.32.6"
  },
  "devDependencies": {
    "nodemon": "^3.1.14"
  }
}

```


--------------------------------------------
THE MASTER PROMPT TO RECREATE THE ENTIRE PROJECT

Create a complete, production-ready web application called "Stick Figure Studio" - a professional 3D stick figure animation tool with the following specifications:

## PROJECT TYPE
Full-stack web application with React frontend, Node.js/Express backend, MySQL database.

## CORE FEATURE: ANIMATION SYSTEM (MOST IMPORTANT)
- Joint-based animation system where ONLY joint rotations are stored (NOT absolute positions)
- Hierarchical skeleton: Torso → Head, Upper Arms → Lower Arms, Upper Legs → Lower Legs → Feet
- Lower limbs automatically compute position from parent joint rotation (elbow follows shoulder, knee follows hip)
- Two character types: Classic (6 bones: head, torso, left/right arm, left/right leg) and Advanced (10 joints: head, torso, left/right upper/lower arms, left/right upper/lower legs)
- Keyframe timeline with interpolation between keyframes
- Animation blending between two motions

## FRONTEND REQUIREMENTS

### Tech Stack
- React 18 with Vite
- Three.js + @react-three/fiber + @react-three/drei (TransformControls, OrbitControls)
- Zustand for state management
- TailwindCSS for styling (dark/light mode support)
- Axios for API calls
- Lucide React for icons
- FFmpeg.wasm for browser video export

### Pages/Components
1. **LoginForm** - Email/password login, registration, demo credentials, JWT storage
2. **App.jsx** - Main router (Studio, Library, Scenes, Export), header with character selector (Classic/Advanced), dark mode toggle
3. **StickFigure.jsx** - Unified character renderer with POSITION_DRIVEN_BONES Set (torso, head, upper limbs only). Lower limbs computed in useFrame using getElbowPosition/getKneePosition functions. Torso-relative positioning.
4. **MotionEditor.jsx** - Joint Animation Editor with:
   - TransformControls in rotate-only mode
   - Joint selection via click or hierarchy panel
   - Axis locking (X,Y,Z,XY,XZ,YZ)
   - Strict mode (anatomical constraints: upper arms ±90°, lower arms ±60°, upper legs ±60°, lower legs ±45°, head ±30°)
   - Snapping (5°,10°,25°,45°)
   - Auto keyframe toggle
   - Undo/Redo (50-step command history)
   - Timeline component (scrubber, keyframe markers, zoom)
   - Camera locks (Horizontal/Vertical)
   - World/Local space toggle
5. **MotionLibrary.jsx** - Fetch motions from /api/motions, display with type badges, apply motion to character
6. **SceneManager.jsx** - Multi-character scenes (add/remove characters, drag to position, assign motions, play/pause all)
7. **ExportPanel.jsx** - Two tabs (New Export, My Exports). Browser export (FFmpeg.wasm) and Server export (API queue). Formats: MP4, WebM, GIF.
8. **Timeline.jsx** - Keyframe timeline component (scrubber, keyframe markers, add/delete keyframes, zoom in/out)
9. **BonePanel.jsx** - Skeleton hierarchy panel showing joints with indentation, visibility toggles, lock buttons

### Keyboard Shortcuts
- R = Rotate mode
- K = Add keyframe
- Space = Play/Pause
- Ctrl+Z = Undo
- Ctrl+Y = Redo
- Delete = Delete keyframe at current time

## BACKEND REQUIREMENTS

### Tech Stack
- Node.js + Express
- Sequelize ORM with MySQL
- JWT authentication with bcrypt password hashing
- Multer for file handling (planned)

### Database Models
1. **User** - id, username, email, password_hash, timestamps
2. **Motion** - id, user_id (FK), name, description, type (prebuilt/custom/forked), duration, is_looping, animation_data (JSON storing {joints: {boneName: {x:[[time,value]], y:[[...]], z:[[...]]}}}), tags (JSON), usage_count, is_public, parent_motion_id, timestamps
3. **ExportJob** - id, user_id (FK), motion_id (FK), status (pending/processing/completed/failed), format (mp4/webm/gif), output_url, error_message, export_options (JSON), timestamps

### API Endpoints
- POST /api/auth/register - {username, email, password} → {token, user}
- POST /api/auth/login - {email, password} → {token, user}
- GET /api/motions - Get all accessible motions (authenticated)
- GET /api/motions/prebuilt - Get pre-built motions only
- GET /api/motions/:id - Get single motion
- POST /api/motions - Create custom motion (authenticated)
- PUT /api/motions/:id - Update motion (owner only)
- DELETE /api/motions/:id - Delete motion (owner only)
- POST /api/export - Create export job {motion_id, format, options} → {job_id}
- GET /api/export/:id - Get job status
- GET /api/exports/list - Get user's exports
- GET /api/exports/download/:id - Download export file

### Seeder Data
Create 8 Classic motions (idle, walking, running, jumping, waving, dancing, punching, sitting) and 8 Advanced motions (idle, walking, running, jumping, waving, dancing, punching, kicking) with proper joint rotation keyframes.

## DATABASE SETUP
- Docker Compose with MySQL 8 and phpMyAdmin
- Sequelize auto-sync on startup
- Foreign key constraints: motions.user_id → users.id, motions.parent_motion_id → motions.id, export_jobs.user_id → users.id, export_jobs.motion_id → motions.id

## PROJECT STRUCTURE
Create this exact folder structure:
stick-figure-studio/
│
├── client/                               # React frontend
│   ├── public/
│   │   ├── favicon.svg
│   │   ├── ffmpeg-core.js               # FFmpeg WASM for browser export
│   │   ├── ffmpeg-core.wasm
│   │   └── icons.svg
│   │
│   ├── src/
│   │   ├── assets/                      # Images (hero.png, react.svg, vite.svg)
│   │   │
│   │   ├── components/
│   │   │   ├── AnimationTimeline/
│   │   │   │   └── Timeline.jsx         # Keyframe timeline editor
│   │   │   │
│   │   │   ├── Auth/
│   │   │   │   └── LoginForm.jsx        # Login/Register
│   │   │   │
│   │   │   ├── Canvas3D/                # (reserved)
│   │   │   │
│   │   │   ├── ExportPanel/
│   │   │   │   ├── ExportPanel.jsx      # Video export UI
│   │   │   │   └── ExportsList.jsx      # User's exports history
│   │   │   │
│   │   │   ├── MotionEditor/
│   │   │   │   └── MotionEditor.jsx     # Joint Animation Editor
│   │   │   │
│   │   │   ├── MotionLibrary/
│   │   │   │   └── MotionLibrary.jsx    # Browse motions
│   │   │   │
│   │   │   ├── SceneManager.jsx         # Multi-character scenes
│   │   │   ├── StickFigure.jsx          # Unified character renderer
│   │   │   └── StickFigureAdvanced.jsx  # (legacy)
│   │   │
│   │   ├── constants/
│   │   │   └── characterTypes.js        # Character definitions
│   │   │
│   │   ├── hooks/
│   │   │   └── useAnimationWorker.js    # Web Worker hook
│   │   │
│   │   ├── services/
│   │   │   └── apiCache.js              # API response caching
│   │   │
│   │   ├── stores/
│   │   │   └── animationStore.js        # Zustand state
│   │   │
│   │   ├── utils/
│   │   │   ├── exporters/               # (reserved)
│   │   │   ├── advancedBlender.js       # Advanced animation blending
│   │   │   └── animationBlender.js      # Basic blending
│   │   │
│   │   ├── workers/
│   │   │   └── animationWorker.js       # Background calculations
│   │   │
│   │   ├── App.css                      # (legacy - not used)
│   │   ├── App.jsx                      # Main App with routing
│   │   ├── index-2.css                  # (legacy)
│   │   ├── index.css                    # Tailwind + global styles
│   │   └── main.jsx                     # Entry point
│   │
│   ├── .gitignore
│   ├── eslint.config.js
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   ├── postcss.config.js
│   ├── README.md
│   ├── tailwind.config.js
│   └── vite.config.js
│
├── server/                               # Node.js backend
│   ├── config/                          # Database configuration
│   ├── exports/                         # Generated video files
│   ├── middleware/
│   │   └── auth.js                      # JWT verification
│   ├── migrations/                      # (reserved)
│   ├── models/
│   │   ├── ExportJob.js                 # Export queue model
│   │   ├── Motion.js                    # Motion data model
│   │   └── User.js                      # User model
│   ├── public/
│   │   └── exports/                     # Static exports directory
│   ├── routes/
│   │   ├── auth.js                      # Login/Register routes
│   │   ├── exports.js                   # Export job routes
│   │   └── motions.js                   # Motion CRUD
│   ├── seeders/
│   │   └── seed.js                      # Database seeder
│   ├── shared/                          # (reserved)
│   ├── utils/                           # (reserved)
│   ├── .env                             # Environment variables
│   ├── .gitignore
│   ├── package-lock.json
│   ├── package.json
│   └── server.js                        # Express server
│
├── .env.example
├── .gitignore
├── docker-compose.yml                   # MySQL + phpMyAdmin
├── setup-project.sh                     # One-click setup script
├── SETUP.md                             # Setup instructions
└── (documentation files...)


## CRITICAL IMPLEMENTATION DETAILS

### StickFigure.jsx - The Most Important File
- Must have POSITION_DRIVEN_BONES Set containing only: 'torso', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg'
- Lower limbs (leftLowerArm, rightLowerArm, leftLowerLeg, rightLowerLeg, leftFoot, rightFoot) MUST NEVER have their position set directly from animation data
- Instead, compute positions in useFrame using getElbowPosition/getKneePosition functions that take parent rotation and length
- All joint positions must be RELATIVE to torso (torso.position is the root)

### MotionEditor.jsx - Data Format
- Keyframes MUST store ONLY joint rotations: {time, joints: {boneName: {x, y, z}}}
- NO position data for lower limbs
- ConvertToAnimationData must output {joints: {boneName: {x:[[time,val]], y:[[...]], z:[[...]]}}}

### Export System
- Browser export: Load FFmpeg.wasm from CDN, capture canvas frames at 30fps, encode with libx264 or libvpx-vp9
- Server export: Create job, process in background (simulate with setTimeout for now), save to public/exports/, serve statically

## RUNNING INSTRUCTIONS
After code generation, user should run:
```bash

cd server && npm install && npm run seed && npm run dev
cd client && npm install && npm run dev

Generate ALL files with complete, working code. No placeholders. No "TODO" comments. Every feature must be fully implemented.


----------------------------------------
# 🎬 STICK FIGURE STUDIO - SIMPLE USER FLOW

## LIST OF EVENTS (User Actions → System Response)

---

## 1. LANDING & AUTHENTICATION

| # | User Action | System Response |
|---|-------------|-----------------|
| 1.1 | User opens website | Shows Login/Register form with demo credentials hint |
| 1.2 | User clicks "Register" | Shows registration form (username, email, password) |
| 1.3 | User submits registration | Validates, hashes password, creates account, auto-login, redirects to Studio |
| 1.4 | User clicks "Login" | Shows login form (email, password) |
| 1.5 | User submits login | Verifies credentials, returns JWT token, redirects to Studio |
| 1.6 | User clicks "Demo credentials" | Auto-fills demo@example.com / demo123 |
| 1.7 | User clicks Logout | Clears token, redirects to login page |

---

## 2. STUDIO MAIN PAGE (First View)

| # | User Action | System Response |
|---|-------------|-----------------|
| 2.1 | User enters Studio | Shows 3D character (Advanced/Classic based on saved preference), Motion Library sidebar, playback controls |
| 2.2 | User clicks Play ▶️ | Character starts playing current motion |
| 2.3 | User clicks Stop ■ | Character freezes at current pose |
| 2.4 | User drags time scrubber | Character pose updates to that time position |
| 2.5 | User clicks Sun/Moon icon | Toggles between Dark/Light mode (saves preference) |
| 2.6 | User clicks Character selector (Classic/Advanced) | Changes character rig, saves preference |

---

## 3. MOTION LIBRARY (Browse & Apply Motions)

| # | User Action | System Response |
|---|-------------|-----------------|
| 3.1 | User opens Motion Library sidebar | Lists all motions (Official badges, Custom badges, durations) |
| 3.2 | User clicks on a motion | Applies motion to character immediately |
| 3.3 | User clicks Refresh button | Refetches motions from server |
| 3.4 | System loads motions | Shows loading spinner, then displays motions grouped by type |
| 3.5 | User hovers over motion | Highlights with hover effect |
| 3.6 | User clicks on Custom motion | Applies user-created animation |

---

## 4. MOTION EDITOR (Create/Edit Animations)

| # | User Action | System Response |
|---|-------------|-----------------|
| 4.1 | User clicks "Motion Editor" in header | Opens Motion Editor modal with default character pose |
| 4.2 | User clicks on a colored sphere (joint) | Selects joint, shows transform gizmo (rings) |
| 4.3 | User presses R key | Switches to Rotate mode |
| 4.4 | User drags colored ring | Rotates joint in that axis (X=red, Y=green, Z=blue) |
| 4.5 | User enables "Auto Key" | Automatically captures keyframe every 100ms while rotating |
| 4.6 | User clicks "Add Key" (or presses K) | Captures current joint rotations as keyframe at current time |
| 4.7 | User drags timeline scrubber | Moves to different time position |
| 4.8 | User clicks "Preview" (or Space) | Plays animation preview between keyframes |
| 4.9 | User clicks "Stop" | Stops preview |
| 4.10 | User clicks "Reset" | Resets all joints to default pose |
| 4.11 | User clicks "Undo" (Ctrl+Z) | Reverts last rotation change |
| 4.12 | User clicks "Redo" (Ctrl+Y) | Re-applies last undone change |
| 4.13 | User enables "Strict Mode" | Limits joint rotations to anatomical ranges (±90° arms, ±60° legs) |
| 4.14 | User selects axis lock (X, Y, Z, XY, XZ, YZ) | Restricts rotation to selected axes only |
| 4.15 | User enables "Snap" | Rotations snap to 5°, 10°, 25°, or 45° increments |
| 4.16 | User clicks "World/Local" toggle | Switches transform gizmo space |
| 4.17 | User clicks H-Lock button | Locks camera horizontal rotation (can't pan left/right) |
| 4.18 | User clicks V-Lock button | Locks camera vertical rotation (can't pan up/down) |
| 4.19 | User enters motion name | Updates motion name for saving |
| 4.20 | User clicks "Save" | Saves motion to database, appears in Motion Library |
| 4.21 | User clicks "Close" | Closes Motion Editor, returns to Studio |

---

## 5. JOINT SELECTION & MANIPULATION

| # | User Action | System Response |
|---|-------------|-----------------|
| 5.1 | User clicks on head sphere | Selects head joint, shows transform gizmo |
| 5.2 | User clicks on shoulder sphere | Selects upper arm joint |
| 5.3 | User clicks on elbow sphere | Selects lower arm joint |
| 5.4 | User clicks on hip sphere | Selects upper leg joint |
| 5.5 | User clicks on knee sphere | Selects lower leg joint |
| 5.6 | User clicks on torso cylinder | Selects torso joint |
| 5.7 | User selects joint from Bone Hierarchy panel | Highlights that joint, shows transform gizmo |
| 5.8 | User rotates upper arm | Lower arm automatically follows (attached at elbow) |
| 5.9 | User rotates upper leg | Lower leg automatically follows (attached at knee) |
| 5.10 | User rotates lower leg | Foot automatically follows (attached at ankle) |
| 5.11 | User rotates torso | Entire body (head, arms, legs) moves together |

---

## 6. KEYFRAME TIMELINE

| # | User Action | System Response |
|---|-------------|-----------------|
| 6.1 | User clicks on timeline ruler | Scrubs to that time position |
| 6.2 | User drags red playhead | Updates current time, character pose updates |
| 6.3 | User clicks Add Keyframe button | Adds yellow marker at current time |
| 6.4 | User clicks on yellow keyframe marker | Shows time info tooltip |
| 6.5 | User clicks Delete on keyframe | Removes that keyframe |
| 6.6 | User clicks Go button on keyframe | Jumps to that keyframe's time |
| 6.7 | User clicks Zoom In | Timeline expands, shows finer time resolution |
| 6.8 | User clicks Zoom Out | Timeline contracts, shows more time range |
| 6.9 | User clicks -0.5s / +0.5s | Decreases/increases animation duration |

---

## 7. MOTION LIBRARY (Applying Saved Motions)

| # | User Action | System Response |
|---|-------------|-----------------|
| 7.1 | User clicks on Official motion (e.g., "walking") | Character plays walking animation |
| 7.2 | User clicks on Custom motion | Character plays user-created animation |
| 7.3 | User clicks Refresh | Reloads motions from server |
| 7.4 | Motion has looping icon | Animation repeats when reaches end |
| 7.5 | Motion has Once icon | Animation plays once, stops at last frame |

---

## 8. MULTI-CHARACTER SCENE

| # | User Action | System Response |
|---|-------------|-----------------|
| 8.1 | User navigates to /scenes | Opens Multi-Character scene manager |
| 8.2 | User clicks "Add Character" | Adds new character to scene with unique color |
| 8.3 | User clicks on character | Selects character, shows properties panel |
| 8.4 | User drags character in 3D view | Moves character position (X and Z axes) |
| 8.5 | User changes character name in properties | Updates name tag above character |
| 8.6 | User adjusts Position X/Z sliders | Character moves precisely |
| 8.7 | User adjusts Scale slider | Character grows/shrinks |
| 8.8 | User selects motion from dropdown | Character plays selected animation |
| 8.9 | User clicks "Play All" | All characters play simultaneously |
| 8.10 | User clicks "Stop All" | All characters freeze |
| 8.11 | User clicks "Duplicate" | Creates copy of selected character |
| 8.12 | User clicks "Remove" | Deletes selected character (must have at least 1) |
| 8.13 | User clicks character type (Classic/Advanced) | Changes all characters to that rig |

---

## 9. EXPORT ANIMATION

| # | User Action | System Response |
|---|-------------|-----------------|
| 9.1 | User navigates to /export | Opens Export panel with two tabs (New Export / My Exports) |
| 9.2 | User selects Browser export | Uses FFmpeg.wasm locally (slower, works offline after first load) |
| 9.3 | User selects Server export | Sends job to backend (faster, requires internet) |
| 9.4 | User selects format (MP4/WebM/GIF) | Updates export settings |
| 9.5 | User clicks Export button | Starts export process, shows progress bar |
| 9.6 | Browser export completes | Downloads video file automatically |
| 9.7 | Server export creates job | Shows "Export started", job appears in "My Exports" |
| 9.8 | Server export completes | Shows "Export completed", enables download button |
| 9.9 | User clicks Download on export | Downloads video file |
| 9.10 | User clicks View on export | Opens video in new tab |
| 9.11 | User clicks Refresh on exports | Reloads export history |
| 9.12 | Export fails | Shows error message with retry option |

---

## 10. ANIMATION BLENDING

| # | User Action | System Response |
|---|-------------|-----------------|
| 10.1 | User drags Blend slider (0 to 1) | Interpolates between Motion A and Motion B |
| 10.2 | Slider at 0 | Shows fully Motion A |
| 10.3 | Slider at 0.5 | Shows 50/50 blend of both motions |
| 10.4 | Slider at 1 | Shows fully Motion B |
| 10.5 | User enables blend mode (Linear/Ease-in-out) | Changes interpolation curve |

---

## 11. CAMERA CONTROLS

| # | User Action | System Response |
|---|-------------|-----------------|
| 11.1 | User drags left mouse button (rotate) | Orbits camera around character |
| 11.2 | User drags right mouse button (pan) | Pans camera left/right/up/down |
| 11.3 | User scrolls wheel (zoom) | Zooms camera in/out |
| 11.4 | User clicks H-Lock button | Locks horizontal rotation (can only move up/down) |
| 11.5 | User clicks V-Lock button | Locks vertical rotation (can only move left/right) |
| 11.6 | Both locks ON | Camera completely fixed |
| 11.7 | Both locks OFF | Free rotation in all axes |

---

## 12. KEYBOARD SHORTCUTS

| # | User Presses | System Response |
|---|--------------|-----------------|
| 12.1 | `G` | Switches to Move/Translate mode |
| 12.2 | `R` | Switches to Rotate mode |
| 12.3 | `S` | Switches to Scale mode |
| 12.4 | `K` | Adds keyframe at current time |
| 12.5 | `Space` | Plays/Pauses animation preview |
| 12.6 | `Delete` | Deletes keyframe at current time |
| 12.7 | `Ctrl + Z` | Undoes last action |
| 12.8 | `Ctrl + Y` | Redoes last undone action |
| 12.9 | `Ctrl + Shift + Z` | Redoes last undone action (alternative) |

---

## 13. DARK/LIGHT MODE

| # | User Action | System Response |
|---|-------------|-----------------|
| 13.1 | User clicks Sun icon (Light mode) | Changes to light theme, saves preference |
| 13.2 | User clicks Moon icon (Dark mode) | Changes to dark theme, saves preference |
| 13.3 | Page reloads | Applies saved theme preference |

---

## 14. ERRORS & FEEDBACK

| # | Event | System Response |
|---|-------|-----------------|
| 14.1 | Invalid login credentials | Shows "Invalid credentials" error |
| 14.2 | Network error during fetch | Shows "Failed to load motions. Please refresh." |
| 14.3 | Export fails | Shows error message with details |
| 14.4 | Token expired (401) | Auto-logout, redirects to login |
| 14.5 | Save motion without keyframes | Alert: "Please add at least one keyframe" |
| 14.6 | Strict mode violation | Shows red warning message for 2 seconds |
| 14.7 | Cannot remove last character | Alert: "Cannot remove the last character" |

---

## 15. SCENE EXPORT (Multi-Character)

| # | User Action | System Response |
|---|-------------|-----------------|
| 15.1 | User clicks "Export Scene" | Shows "Scene export feature coming soon!" (future feature) |

---

## FLOW DIAGRAM (Text Version)
START
  │
  ▼
┌──────────────────────────────┐
│ LOGIN                        │
│ Register → Login → Demo      │
└──────────────┬───────────────┘
               │ Auth
               ▼
┌───────────────────────────────────┐────────────────----┐
│ STUDIO                            │                    │
│ ┌───────────────┐                 │Motion Library      │          
│ │   3D Canvas   │                 │• Official Motions  │          
│ └───────────────┘                 │• Custom Motions    │          
│ Play • Save • Character Select    │                    │
│                                   │                    │
│ Motion Library                    │                    │
│ • Official Motions                │                    │
│ • Custom Motions                                       │
└───────┬─────────┬─────────┬──────┘────────────────-----┘
        │         │         │
   ┌────▼───┐ ┌───▼────┐ ┌──▼─────┐ ┌────────▼─────┐
   │ Editor │ │ Scene  │ │ Export │ │ Browse       │
   │ Keys   │ │ Multi  │ │ MP4    │ │ Select Motion│
   │ Rotate │ │ Char   │ │ GIF    │ │ → Play       │
   │ Save   │ │ Animate│ │ WebM   │ │              │
   └────┬───┘ └───┬────┘ └──┬─────┘ └──────┬──────┘
        └─────────┴─────────┴──────────────┘
                          │
                          ▼
                     ┌────────┐
                     │  END   │
                     │ Logout │
                     └────────┘



-------------------------------------------------------------
# 🎬 STICK FIGURE STUDIO - COMPLETE PROJECT DOCUMENTATION

## 📖 TABLE OF CONTENTS

1. [Project Vision & Goals](#project-vision--goals)
2. [Target Audience](#target-audience)
3. [Core Features](#core-features)
4. [Technical Architecture](#technical-architecture)
5. [User Flow & Application Workflow](#user-flow--application-workflow)
6. [Character Systems](#character-systems)
7. [Animation System Deep Dive](#animation-system-deep-dive)
8. [Motion Editor Guide](#motion-editor-guide)
9. [Export System](#export-system)
10. [Database Schema](#database-schema)
11. [API Reference](#api-reference)
12. [File Structure](#file-structure)
13. [Installation & Setup](#installation--setup)
14. [Troubleshooting Common Issues](#troubleshooting-common-issues)
15. [Future Roadmap](#future-roadmap)

---

## 🎯 PROJECT VISION & GOALS

### What is Stick Figure Studio?

Stick Figure Studio is a **professional-grade, browser-based 3D animation tool** that allows users to create, edit, and export stick figure animations. Think of it as "Blender for stick figures" — simplified enough for beginners but powerful enough for professional animators.

### Core Philosophy

> **"Animate joints, not positions."**

Unlike traditional 2D animation tools that store absolute positions for every limb, Stick Figure Studio uses a **hierarchical skeleton system** where:
- Only joint rotations are stored
- Limbs automatically follow their parent joints
- Positions are computed at runtime using inverse kinematics

This approach ensures:
- **No floating limbs** — Everything stays connected
- **Smooth articulation** — Elbows and knees bend naturally
- **Scalable animations** — Works with any character proportions
- **Professional workflow** — Same as Blender, Maya, or Unity

### Primary Goals

| Goal | Description | Status |
|------|-------------|--------|
| **Zero-install animation** | Run entirely in browser | ✅ Complete |
| **Professional features** | Keyframes, easing, onion skinning | ✅ Complete |
| **Multi-format export** | MP4, WebM, GIF | ✅ Complete |
| **Motion library** | Pre-built and custom animations | ✅ Complete |
| **Multi-character scenes** | Animate multiple figures | ✅ Complete |
| **Intuitive controls** | Click + drag, keyboard shortcuts | ✅ Complete |

---

## 👥 TARGET AUDIENCE

| User Type | Use Case | Value Proposition |
|-----------|----------|-------------------|
| **Animators** | Storyboarding, quick prototyping | Create poses in seconds, not hours |
| **YouTubers / Content Creators** | Explainer videos, intros | Professional quality without complex software |
| **Game Developers** | Character animation prototyping | Test animations before implementing in engine |
| **Educators** | Teaching animation principles | Visual, interactive, no installation |
| **Students** | Learning 3D animation | Free, accessible, professional workflow |
| **Hobbyists** | Creating memes, personal projects | Fun, creative, easy to use |

---

## ⭐ CORE FEATURES

### 1. User Authentication
- Register with email/username/password
- Login with JWT tokens
- Persistent sessions via localStorage
- Password hashing with bcrypt

### 2. Two Character Types

| Feature | Classic (6 bones) | Advanced (10 joints) |
|---------|-------------------|----------------------|
| Segments | Single-segment | Multi-segment |
| Arms | Upper only | Upper + Lower |
| Legs | Upper only | Upper + Lower + Foot |
| Joints | 6 | 12 |
| Best for | Quick sketches | Professional animation |

### 3. Animation System
- **Joint-based animation** — Only rotations are stored
- **Keyframe timeline** — Visual editor with drag/drop
- **Auto keyframing** — Captures poses automatically
- **Onion skinning** — Ghost frames for timing reference
- **Animation blending** — Smooth transitions between motions
- **Strict mode** — Anatomical constraints (e.g., elbows don't bend backwards)

### 4. Motion Library
- **Pre-built animations** — Idle, walk, run, jump, wave, dance, punch, kick
- **Custom motions** — Save your own creations
- **Public/Private** — Share motions or keep private
- **Tagging system** — Organize by type, character, etc.

### 5. Multi-Character Scenes
- Add up to 10+ characters
- Position independently in 3D space
- Apply different animations to each character
- Playback synchronized

### 6. Export Options

| Method | Quality | Speed | Internet | Best for |
|--------|---------|-------|----------|----------|
| Browser (FFmpeg.wasm) | High | Slow | Required (first load) | Offline-capable |
| Server | Very High | Fast | Required | Production use |

**Formats:**
- **MP4 (H.264)** — Universal playback, best quality
- **WebM (VP9)** — Smaller file size, modern browsers
- **GIF** — Simple animations, social media

### 7. Professional Tools
- **Undo/Redo** (50-step history)
- **Axis locking** — X, Y, Z, XY, XZ, YZ
- **Snapping** — 5°, 10°, 25°, 45° increments
- **Camera locks** — Horizontal, Vertical
- **Space toggles** — World/Local transforms
- **Keyboard shortcuts** — G, R, S, K, Space, Ctrl+Z, Ctrl+Y

---

## 🏗️ TECHNICAL ARCHITECTURE

### Technology Stack
───────────┐
│ FRONTEND (React) │
├─────────────────────────────────────────────────────────────────┤
│ • React 18 + Vite - Fast builds & hot reload │
│ • Three.js + @react-three - 3D rendering & transforms │
│ • Zustand - Lightweight state management │
│ • TailwindCSS - Styling (dark/light mode) │
│ • FFmpeg.wasm - Browser-side video encoding │
│ • Axios - API communication │
│ • Lucide React - Icon library │
──┐
│ BACKEND (Node.js) │
├─────────────────────────────────────────────────────────────────┤
│ • Express - REST API server │
│ • Sequelize - ORM for database │
│ • MySQL - Relational database │
│ • JWT + bcrypt - Authentication │
│ • Multer - File handling │



---

## 🔄 USER FLOW & APPLICATION WORKFLOW

### Complete User Journey
LANDING PAGE
│
├─── New User? ──► Register (username, email, password)
│
└─── Existing User? ──► Login (email, password)
│
▼

STUDIO (MAIN VIEW)
│
├─── 3D Canvas shows character
├─── Sidebar shows Motion Library
├─── Header shows controls
│
├─── Option A: Browse & Apply Motions
│ │
│ ├─── Click motion in library
│ └─── Character animates immediately
│
├─── Option B: Create New Motion (Motion Editor)
│ │
│ ├─── Select joints via click or hierarchy
│ ├─── Rotate using transform gizmo
│ ├─── Add keyframes (manual or auto)
│ ├─── Preview animation
│ └─── Save to library
│
├─── Option C: Multi-Character Scene
│ │
│ ├─── Add/remove characters
│ ├─── Position in 3D space (drag to move)
│ ├─── Assign different motions
│ └─── Play all simultaneously
│
└─── Option D: Export Animation
│
├─── Choose format (MP4/WebM/GIF)
├─── Choose method (Browser/Server)
├─── Wait for processing
└─── Download video file

### State Management Flow (Zustand)

```javascript
// animationStore.js
{
  currentMotion: {        // Currently active animation
    name, duration, loop, joints
  },
  isPlaying: boolean,     // Playback state
  blendFactor: number,    // Animation blending (0-1)
  
  setCurrentMotion(),     // Load new animation
  setPlaying(),           // Start/stop playback
  setBlendFactor()        // Blend between animations
}

🧬 CHARACTER SYSTEMS
Classic Character (6 Bones)
text
        ┌──────┐
        │ Head │
        └──┬───┘
           │
     ┌─────┴─────┐
     │   Torso   │
    │             │
┌───┴───      ┌───┴───┐
│Left  │      │Right │
│Arm   │      │Arm   │
└──────┘      └──────┘
        │    │
    ┌───┴───┐┌───┴───┐
    │Left  ││Right  │
    │Leg   ││Leg    │
    └──────┘└───────┘
Bones: torso, head, leftArm, rightArm, leftLeg, rightLeg


Advanced Character (10 Joints)
                    ┌──────┐
                    │ Head │
                    └──┬───┘
                       │
                  ┌────┴────┐
                    Torso   │
        ┌──────── |         |  ─────────┐
        │         |         |           │
    ┌───┴───┐     |         |      ┌───┴───┐
    │Left   │     │         │      │Right  │
    │Upper  │     │         │      │Upper  │
    │Arm    │     │         │      │Arm    │
    └───┬───┘     │         │      └───┬───┘
        │         │         │          │
    ┌───┴───┐     │         │      ┌───┴───┐
    │Left   │     │         │      │Right  │
    │Lower  │     │         │      │Lower  │
    │Arm    │     │         │      │Arm    │
    └───────┘     │         │      └───────┘
              ┌────┴───┐  ┌┴───----┐
              │Left    │  │Right   │
              │Upper   │  │Upper   │
              │Leg     │  │Leg     │
              └────┬───┘  └────┬───┘
                   │           │
              ┌────┴───┐  ┌────┴───┐
              │Left    │  │Right   │
              │Lower   │  │Lower   │
              │Leg     │  │Leg     │
              └────┬───┘  └────┬───┘
                   │           │
              ┌────┴───┐  ┌────┴───┐
              │Left    │  │Right   │
              │Foot    │  │Foot    │
              └────────┘  └────────┘

Joints: torso, head, leftUpperArm, leftLowerArm, rightUpperArm, rightLowerArm, leftUpperLeg, leftLowerLeg, rightUpperLeg, rightLowerLeg

Position-Driven vs Computed Bones
Type	Bones	Behavior
Position-Driven	torso, head, leftUpperArm, rightUpperArm, leftUpperLeg, rightUpperLeg	Can have position animation (e.g., jumping)
Computed	leftLowerArm, rightLowerArm, leftLowerLeg, rightLowerLeg, leftFoot, rightFoot	Position calculated from parent rotation — NEVER animated directly


---------------------------------------------
🎬 ANIMATION SYSTEM DEEP DIVE
The Core Principle: Joint Rotations Only
❌ WRONG APPROACH (What causes floating limbs)

json
{
  "leftLowerArm": {
    "position": { "x": -0.8, "y": 0.2, "z": 0 },
    "rotation": { "x": 0, "y": 0, "z": -0.5 }
  }
}
→ Lower arm thinks it's independent → Detaches from elbow

✅ CORRECT APPROACH (What we use)

json
{
  "leftUpperArm": {
    "rotation": { "z": -0.8 }
  },
  "leftLowerArm": {
    "rotation": { "z": -0.4 }
  }
}
→ Upper arm rotates → Elbow position calculated → Lower arm follows

How Position is Computed at Runtime
javascript
// In StickFigure.jsx - useFrame()
const shoulderPos = { x: torso.x - 0.48, y: torso.y + 0.75, z: torso.z };
const elbowPos = {
  x: shoulderPos.x + sin(upperArm.rotation.z) * 0.45,
  y: shoulderPos.y + cos(upperArm.rotation.z) * 0.45,
  z: shoulderPos.z
};
leftLowerArm.position = elbowPos;  // ← Computed, not animated
Keyframe Interpolation
javascript
// Linear interpolation between keyframes
t = (currentTime - prevKeyframe.time) / (nextKeyframe.time - prevKeyframe.time)
currentRotation = prevRotation + (nextRotation - prevRotation) * t
Animation Data Structure
json
{
  "name": "walking",
  "duration": 1.2,
  "loop": true,
  "joints": {
    "leftUpperArm": {
      "x": [[0, 0], [0.3, 0], [0.6, 0], [0.9, 0], [1.2, 0]],
      "y": [[0, 0], [0.3, 0], [0.6, 0], [0.9, 0], [1.2, 0]],
      "z": [[0, 0.3], [0.3, -0.4], [0.6, 0.3], [0.9, 0.6], [1.2, 0.3]]
    },
    "leftLowerArm": {
      "z": [[0, 0.1], [0.3, 0.2], [0.6, 0.1], [0.9, -0.1], [1.2, 0.1]]
    }
  }
}
🎮 MOTION EDITOR GUIDE
Step-by-Step Animation Workflow
Step 1: Select a Joint
Click on any colored sphere on the character

OR select from Skeleton Hierarchy panel on the right

Selected joint turns red with transform gizmo

Step 2: Rotate the Joint
Ensure Rotate mode is active (R key)

Drag the colored rings of the transform gizmo:

Red ring = X-axis rotation

Green ring = Y-axis rotation

Blue ring = Z-axis rotation

Step 3: Add a Keyframe
Manual: Click "Add Key" button (or press K)

Automatic: Enable "Auto Key" — pose captured every 100ms while rotating

Step 4: Repeat for Each Pose
Move to different time on timeline

Adjust joint rotations

Add keyframes

Step 5: Preview
Click "Preview" (or press Space)

Watch character animate between keyframes

Step 6: Save
Enter motion name

Click "Save"

Motion appears in Motion Library

Transform Gizmo Controls
Mode	Gizmo Appearance	Action
Rotate (R)	Colored rings	Click + drag ring to rotate around that axis
Translate (G)	Colored arrows	Click + drag arrow to move (not used for joints)
Scale (S)	Colored boxes	Click + drag to scale (not used for joints)
Axis Locking
Lock	Effect
X	Only rotate around X-axis
Y	Only rotate around Y-axis
Z	Only rotate around Z-axis
XY	Rotate around X and Y only
XZ	Rotate around X and Z only
YZ	Rotate around Y and Z only
Strict Mode Constraints (Advanced Character)
When Strict Mode is ON, rotations are limited to realistic anatomical ranges:

Joint	Limit (Degrees)
Upper Arm (forward/back)	-103° to +46°
Upper Arm (side)	-29° to +46°
Lower Arm (bend)	-69° to +29°
Upper Leg	-69° to +57°
Lower Leg	-46° to +46°
Head (turn)	-29° to +29°
Head (tilt)	-17° to +17°
Torso (twist)	-17° to +17°
📤 EXPORT SYSTEM
Browser Export (FFmpeg.wasm)
text
┌─────────────────────────────────────────────────────────────────┐
│ 1. Load FFmpeg.wasm from CDN                                    │
│ 2. Capture canvas frames at 30fps for [duration] seconds        │
│ 3. Write frames to virtual filesystem                           │
│ 4. Execute FFmpeg command:                                      │
│    ffmpeg -framerate 30 -i frame_%04d.png -c:v libx264 output.mp4│
│ 5. Read output file as blob                                     │
│ 6. Trigger download                                             │
└─────────────────────────────────────────────────────────────────┘
Server Export (Queue System)
text
┌─────────────────────────────────────────────────────────────────┐
│ 1. POST /api/export → creates job (status: pending)             │
│ 2. Server processes in background:                              │
│    - Launch headless browser (Puppeteer)                        │
│    - Render frames                                              │
│    - Encode with FFmpeg                                         │
│    - Save to /public/exports/                                   │
│    - Update job status → completed                              │
│ 3. Poll /api/export/:id until status: completed                 │
│ 4. Download from output_url                                     │
└─────────────────────────────────────────────────────────────────┘
Export Formats Comparison
Format	Codec	Quality	File Size	Browser Support	Best For
MP4	H.264	Highest	Large	All	Final renders, YouTube
WebM	VP9	High	Medium	Modern browsers	Web embedding
GIF	-	Low	Very Large	All	Quick sharing, memes
🗄️ DATABASE SCHEMA
ER Diagram
text
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   users     │     │   motions   │     │ export_jobs │
├─────────────┤     ├─────────────┤     ├─────────────┤
│ id (PK)     │◄────│ user_id (FK)│     │ id (PK)     │
│ username    │     │ id (PK)     │     │ user_id (FK)│◄───┐
│ email       │     │ name        │     │ motion_id   │    │
│ password    │     │ description │     │ status      │    │
│ created_at  │     │ type        │     │ format      │    │
│ updated_at  │     │ duration    │     │ output_url  │    │
└─────────────┘     │ is_looping  │     │ error_msg   │    │
                    │ animation_  │     │ options     │    │
                    │ data (JSON) │     │ created_at  │    │
                    │ tags (JSON) │     │ completed_at│    │
                    │ is_public   │     └─────────────┘    │
                    │ usage_count │                        │
                    │ created_at  │                        │
                    │ updated_at  │                        │
                    └─────────────┘                        │
                           │                               │
                           └───────────────────────────────┘
Animation Data JSON Structure
sql
-- Stored in motions.animation_data column
{
  "name": "walking",
  "duration": 1.2,
  "loop": true,
  "joints": {
    "leftUpperArm": {
      "x": [[0,0], [0.3,0], [0.6,0], [0.9,0], [1.2,0]],
      "y": [[0,0], [0.3,0], [0.6,0], [0.9,0], [1.2,0]],
      "z": [[0,0.3], [0.3,-0.4], [0.6,0.3], [0.9,0.6], [1.2,0.3]]
    }
  }
}


---------------------------------------------
###server/server.js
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
































































































































































