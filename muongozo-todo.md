-- Run this in MySQL (phpMyAdmin or command line)
CREATE DATABASE IF NOT EXISTS stick_figure_studio;
USE stick_figure_studio;

-- Users table
CREATE TABLE users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Motions table (stores animations)
CREATE TABLE motions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    type ENUM('prebuilt', 'custom', 'forked') DEFAULT 'custom',
    duration FLOAT NOT NULL, -- in seconds
    is_looping BOOLEAN DEFAULT TRUE,
    
    -- The actual animation data (JSON)
    animation_data JSON NOT NULL,
    
    -- Metadata
    thumbnail_url VARCHAR(500),
    tags JSON, -- ['walking', 'casual']
    usage_count INT DEFAULT 0,
    is_public BOOLEAN DEFAULT FALSE,
    
    parent_motion_id INT NULL, -- for forked motions
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_motion_id) REFERENCES motions(id) ON DELETE SET NULL,
    
    INDEX idx_user_id (user_id),
    INDEX idx_type (type),
    INDEX idx_public (is_public),
    FULLTEXT INDEX idx_name_description (name, description)
);

-- Export jobs table (for server-side rendering)
CREATE TABLE export_jobs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    motion_id INT NOT NULL,
    status ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
    format ENUM('mp4', 'webm', 'gif') NOT NULL,
    output_url VARCHAR(500),
    error_message TEXT,
    
    export_options JSON, -- { fps, quality, resolution }
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP NULL,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (motion_id) REFERENCES motions(id) ON DELETE CASCADE,
    
    INDEX idx_status (status),
    INDEX idx_user_id (user_id)
);

-- Insert pre-built motions
INSERT INTO motions (user_id, name, description, type, duration, is_looping, animation_data, is_public) VALUES
(1, 'idle', 'Standing idle animation with subtle breathing', 'prebuilt', 2.0, TRUE, '{
  "bones": {
    "torso": {
      "rotation_z": [[0, 0], [1, 0.02], [2, 0]],
      "position_y": [[0, 0], [1, 0.01], [2, 0]]
    },
    "left_arm": {
      "rotation_z": [[0, 0.1], [1, -0.1], [2, 0.1]]
    },
    "right_arm": {
      "rotation_z": [[0, -0.1], [1, 0.1], [2, -0.1]]
    }
  }
}', TRUE),

(2, 'walking', 'Casual walking cycle', 'prebuilt', 1.2, TRUE, '{
  "bones": {
    "left_arm": {
      "rotation_z": [[0, 0.3], [0.3, -0.4], [0.6, 0.3], [0.9, 0.6], [1.2, 0.3]]
    },
    "right_arm": {
      "rotation_z": [[0, -0.3], [0.3, 0.4], [0.6, -0.3], [0.9, -0.6], [1.2, -0.3]]
    },
    "left_leg": {
      "rotation_z": [[0, -0.2], [0.3, 0.5], [0.6, -0.2], [0.9, -0.5], [1.2, -0.2]]
    },
    "right_leg": {
      "rotation_z": [[0, 0.2], [0.3, -0.5], [0.6, 0.2], [0.9, 0.5], [1.2, 0.2]]
    },
    "torso": {
      "position_y": [[0, 0], [0.3, -0.03], [0.6, 0], [0.9, 0.03], [1.2, 0]]
    }
  }
}', TRUE),

(3, 'running', 'Fast running cycle', 'prebuilt', 0.8, TRUE, '{
  "bones": {
    "left_arm": {
      "rotation_z": [[0, 0.6], [0.2, -0.8], [0.4, 0.6], [0.6, 0.9], [0.8, 0.6]]
    },
    "right_arm": {
      "rotation_z": [[0, -0.6], [0.2, 0.8], [0.4, -0.6], [0.6, -0.9], [0.8, -0.6]]
    },
    "left_leg": {
      "rotation_z": [[0, -0.5], [0.2, 0.9], [0.4, -0.5], [0.6, -0.8], [0.8, -0.5]]
    },
    "right_leg": {
      "rotation_z": [[0, 0.5], [0.2, -0.9], [0.4, 0.5], [0.6, 0.8], [0.8, 0.5]]
    },
    "torso": {
      "position_y": [[0, 0], [0.2, -0.05], [0.4, 0], [0.6, 0.06], [0.8, 0]]
    }
  }
}', TRUE),

(4, 'jumping', 'Single jump animation', 'prebuilt', 0.8, FALSE, '{
  "bones": {
    "left_arm": {
      "rotation_z": [[0, 0.2], [0.2, 0.8], [0.4, 0.2], [0.6, -0.3], [0.8, 0.2]]
    },
    "right_arm": {
      "rotation_z": [[0, -0.2], [0.2, -0.8], [0.4, -0.2], [0.6, 0.3], [0.8, -0.2]]
    },
    "left_leg": {
      "rotation_z": [[0, -0.1], [0.2, -0.6], [0.4, -0.1], [0.6, 0.4], [0.8, -0.1]]
    },
    "right_leg": {
      "rotation_z": [[0, 0.1], [0.2, 0.6], [0.4, 0.1], [0.6, -0.4], [0.8, 0.1]]
    },
    "torso": {
      "position_y": [[0, 0], [0.2, 0.4], [0.4, 0], [0.6, -0.2], [0.8, 0]]
    }
  }
}', TRUE),

(5, 'waving', 'Waving hand gesture', 'prebuilt', 1.0, FALSE, '{
  "bones": {
    "right_arm": {
      "rotation_z": [[0, -0.3], [0.15, -0.8], [0.3, -0.3], [0.45, -0.8], [0.6, -0.3], [0.75, -0.8], [1.0, -0.3]]
    }
  }
}', TRUE);
`

## 1.3 Backend Code

### `server/.env`
```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=yourpassword
DB_NAME=stick_figure_studio
JWT_SECRET=your_super_secret_key_change_this

cd client
npm create vite@latest . -- --template react
npm install three @react-three/fiber @react-three/drei @react-three/rapier
npm install axios zustand react-router-dom
npm install @ffmpeg/ffmpeg @ffmpeg/util
npm install framer-motion lucide-react
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p

--------------------------------------
TIMEOUT NPM DOWNLOAD SOLUTION
-----------------------------
npm config set fetch-retries 10
npm config set fetch-retry-factor 2
npm config set fetch-retry-mintimeout 20000
npm config set fetch-retry-maxtimeout 120000
npm config set fetch-timeout 600000

npm cache clean --force
rm -rf node_modules package-lock.json
npm install --prefer-offline --no-audit --progress=false

--------------
npm install sharp --build-from-source
----------------

wget https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js

wget https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm
---------------------------------
stick-figure-studio/
├── client/ (React + Vite for speed)
│   ├── src/
│   │   ├── components/
│   │   │   ├── Canvas3D/
│   │   │   │   ├── StickFigure.jsx     # The 3D stick figure
│   │   │   │   ├── Scene.jsx           # Background/lighting
│   │   │   │   └── Controls.jsx        # Orbit, zoom
│   │   │   ├── AnimationTimeline/      # Like video editor
│   │   │   ├── MotionLibrary/          # Pre-built moves
│   │   │   └── ExportPanel/            # Video export UI
│   │   ├── stores/
│   │   │   ├── animationStore.js       # Zustand store
│   │   │   └── userStore.js
│   │   └── utils/
│   │       ├── animationBlender.js     # Smooth transitions
│   │       └── exporters/
│   │           ├── webmExporter.js
│   │           ├── mp4Exporter.js
│   │           └── gifExporter.js
├── server/
│   ├── routes/
│   │   ├── motions.js      # CRUD for custom motions
│   │   └── auth.js
│   ├── models/
│   │   └── Motion.js      
│   └── utils/
│       └── ffmpegWorker.js # Server-side rendering (optional)
│   └── shared/
│       └── 
| e.t.c

Critical Implementation Details
1. Animation Data Structure (This is KEY)
2. Performance Optimization Strategies
3. Pre-built Motion Library (Start with these)
4. Video Export (The Tricky Part)
5. User Motion Storage Schema
6. Animation Blending (For Smooth Transitions)


------------------------------------------------
Lets solve these problems

1. We already designed the filestructure but somehow we didnt follow it
Can you create single the command that i will run once on ubuntu to create any part missing through whole project structure

2. Use sequelize for all database interactions

3. We inserted data partially not in all tables which leads to errors below, So instead we are going to make seeders in backend that will run and insert data in all tables
-- Insert pre-built motions
INSERT INTO motions (user_id, name, description, type, duration, is_looping, animation_data, is_public) VALUES
(1, 'idle', 'Standing idle animation with subtle breathing', 'prebuilt', 2.0, TRUE, '{
  "bones": {
    "torso": {
      "rotation_z": [[0, 0], [1, 0.02], [2, 0]],
      "position_y": [[0, 0], [1, 0.01], [2, 0]]
    },
    "left_arm": {
      "rotation_z": [[0, 0.1], [1, -0.1], [2, 0.1]]
    },
    "right_arm": {
      "rotation_z": [[0, -0.1], [1, 0.1], [2, -0.1]]
    }
  }
}', TRUE),...............
Ответ MySQL: Документация

#1452 - Cannot add or update a child row: a foreign key constraint fails (`stick_figure_studio`.`motions`, CONSTRAINT `motions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE)


we use this now instead[
    wget https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js

    wget https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm
]

-----------------------------------------------
Then  take it further:
- Add user authentication (login/register forms)
- Create motion editor (drag handles to pose the figure)
- Implement keyframe timeline (like video editing software)
- Add more pre-built motions (dance, combat, sports)
- Optimize performance (use instancing, Web Workers)


