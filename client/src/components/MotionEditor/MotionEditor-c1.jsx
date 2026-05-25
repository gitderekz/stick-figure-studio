// client/src/components/MotionEditor/MotionEditor.jsx

import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo
} from 'react';

import { Canvas } from '@react-three/fiber';

import {
  OrbitControls,
  TransformControls,
  PerspectiveCamera,
  Line
} from '@react-three/drei';

import * as THREE from 'three';

import { Timeline } from '../AnimationTimeline/Timeline';

import {
  Save,
  Camera,
  Play,
  Square,
  RotateCcw,
  Bone,
  Trash2,
  List
} from 'lucide-react';



/* =========================================================
   TRANSFORMABLE BONE
========================================================= */

function TransformableBone({
  bone,
  position,
  rotation,
  onUpdate,
  selected,
  onSelect,
  color,
  boneRef
}) {
  const groupRef = useRef();
  const controlsRef = useRef();

  // initialize transform ONCE
  useEffect(() => {
    if (!groupRef.current) return;

    groupRef.current.position.set(
      position[0],
      position[1],
      position[2]
    );

    groupRef.current.rotation.set(
      rotation[0],
      rotation[1],
      rotation[2]
    );

    // expose ref to parent
    if (boneRef) {
      boneRef(groupRef.current);
    }
  }, []);

  // listen for transform changes
  useEffect(() => {
    const controls = controlsRef.current;

    if (!controls || !groupRef.current) return;

    const handleObjectChange = () => {
      if (!groupRef.current) return;

      onUpdate?.(
        groupRef.current.position.clone(),
        groupRef.current.rotation.clone()
      );
    };

    controls.addEventListener('objectChange', handleObjectChange);

    return () => {
      controls.removeEventListener(
        'objectChange',
        handleObjectChange
      );
    };
  }, [onUpdate]);

  return (
    <>
      {/* REAL TRANSFORM OBJECT */}
      <group
        ref={groupRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(bone);
        }}
      >
        <mesh castShadow receiveShadow>
          <sphereGeometry args={[0.12, 16, 16]} />

          <meshStandardMaterial
            color={selected ? '#ff6666' : color}
            emissive={selected ? '#550000' : '#000000'}
            emissiveIntensity={0.5}
          />
        </mesh>
      </group>

      {/* TRANSFORM GIZMO */}
      {selected && groupRef.current && (
        <TransformControls
          ref={controlsRef}
          object={groupRef.current}
          mode="translate"
        />
      )}
    </>
  );
}



/* =========================================================
   MAIN EDITOR
========================================================= */

export function MotionEditor({
  motion,
  onSave,
  onClose
}) {
  const [selectedBone, setSelectedBone] = useState(null);

  const [keyframes, setKeyframes] = useState([]);

  const [currentTime, setCurrentTime] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);

  const [recording, setRecording] = useState(false);

  const [duration, setDuration] = useState(3);

  const [motionName, setMotionName] = useState(
    motion?.name || 'New Motion'
  );

  const [showKeyframeList, setShowKeyframeList] =
    useState(false);

  const animationRef = useRef();

  const bonesRef = useRef({});

  const lastRecordTimeRef = useRef(0);



  /* =========================================================
     BONE DEFINITIONS
  ========================================================= */

  const boneDefinitions = useMemo(() => ({
    torso: {
      position: [0, 1, 0],
      rotation: [0, 0, 0],
      color: '#ffaa44'
    },

    head: {
      position: [0, 1.6, 0],
      rotation: [0, 0, 0],
      color: '#ffcc88'
    },

    leftArm: {
      position: [-0.7, 1.2, 0],
      rotation: [0, 0, 0],
      color: '#44aaff'
    },

    rightArm: {
      position: [0.7, 1.2, 0],
      rotation: [0, 0, 0],
      color: '#44ffaa'
    },

    leftLeg: {
      position: [-0.3, 0, 0],
      rotation: [0, 0, 0],
      color: '#ff44aa'
    },

    rightLeg: {
      position: [0.3, 0, 0],
      rotation: [0, 0, 0],
      color: '#ffaa00'
    }
  }), []);




  /* =========================================================
     CAPTURE KEYFRAME
  ========================================================= */

  const captureKeyframe = useCallback(() => {
    const newKeyframe = {
      time: currentTime,
      bones: {}
    };

    Object.keys(bonesRef.current).forEach((boneName) => {
      const bone = bonesRef.current[boneName];

      if (!bone) return;

      newKeyframe.bones[boneName] = {
        position: {
          x: bone.position.x,
          y: bone.position.y,
          z: bone.position.z
        },

        rotation: {
          x: bone.rotation.x,
          y: bone.rotation.y,
          z: bone.rotation.z
        }
      };
    });

    console.log(
      'Captured keyframe:',
      JSON.stringify(newKeyframe, null, 2)
    );

    setKeyframes((prev) => {
      const existing = prev.findIndex(
        (kf) => Math.abs(kf.time - currentTime) < 0.05
      );

      let updated = [...prev];

      if (existing !== -1) {
        updated[existing] = newKeyframe;
      } else {
        updated.push(newKeyframe);
      }

      updated.sort((a, b) => a.time - b.time);

      return updated;
    });

    // button feedback
    const btn = document.getElementById('captureBtn');

    if (btn) {
      btn.classList.add('bg-green-600');

      setTimeout(() => {
        btn.classList.remove('bg-green-600');
      }, 200);
    }
  }, [currentTime]);




  /* =========================================================
     APPLY KEYFRAME POSE
  ========================================================= */

  const applyKeyframePose = useCallback((time) => {
    if (keyframes.length === 0) return;

    let prevKf = keyframes[0];
    let nextKf = keyframes[keyframes.length - 1];

    for (let i = 0; i < keyframes.length; i++) {
      if (keyframes[i].time <= time) {
        prevKf = keyframes[i];
      }

      if (
        keyframes[i].time >= time &&
        nextKf === keyframes[keyframes.length - 1]
      ) {
        nextKf = keyframes[i];
        break;
      }
    }

    let t = 0;

    if (prevKf.time !== nextKf.time) {
      t =
        (time - prevKf.time) /
        (nextKf.time - prevKf.time);
    }

    Object.keys(bonesRef.current).forEach((boneName) => {
      const bone = bonesRef.current[boneName];

      if (!bone) return;

      const prevBone = prevKf.bones[boneName];
      const nextBone = nextKf.bones[boneName];

      if (!prevBone || !nextBone) return;

      // position
      bone.position.x =
        prevBone.position.x +
        (nextBone.position.x - prevBone.position.x) * t;

      bone.position.y =
        prevBone.position.y +
        (nextBone.position.y - prevBone.position.y) * t;

      bone.position.z =
        prevBone.position.z +
        (nextBone.position.z - prevBone.position.z) * t;

      // rotation
      bone.rotation.x =
        prevBone.rotation.x +
        (nextBone.rotation.x - prevBone.rotation.x) * t;

      bone.rotation.y =
        prevBone.rotation.y +
        (nextBone.rotation.y - prevBone.rotation.y) * t;

      bone.rotation.z =
        prevBone.rotation.z +
        (nextBone.rotation.z - prevBone.rotation.z) * t;
    });
  }, [keyframes]);




  /* =========================================================
     UPDATE BONE
  ========================================================= */

  const updateBone = useCallback(
    (boneName, position, rotation) => {
      const bone = bonesRef.current[boneName];

      if (!bone) return;

      bone.position.copy(position);

      bone.rotation.copy(rotation);

      if (recording) {
        const now = Date.now();

        if (now - lastRecordTimeRef.current > 100) {
          lastRecordTimeRef.current = now;

          captureKeyframe();
        }
      }
    },
    [recording, captureKeyframe]
  );




  /* =========================================================
     DELETE KEYFRAME
  ========================================================= */

  const deleteKeyframe = (time) => {
    setKeyframes((prev) =>
      prev.filter(
        (kf) => Math.abs(kf.time - time) >= 0.05
      )
    );
  };




  /* =========================================================
     CONVERT TO SAVE FORMAT
  ========================================================= */

  const convertToAnimationData = () => {
    const animationData = {
      name: motionName,
      duration,
      loop: false,
      bones: {}
    };

    Object.keys(boneDefinitions).forEach((boneName) => {
      animationData.bones[boneName] = {
        rotation_z: [],
        rotation_x: [],
        rotation_y: [],
        position_x: [],
        position_y: [],
        position_z: []
      };

      keyframes.forEach((kf) => {
        const b = kf.bones[boneName];

        if (!b) return;

        animationData.bones[boneName].rotation_z.push([
          kf.time,
          b.rotation.z
        ]);

        animationData.bones[boneName].rotation_x.push([
          kf.time,
          b.rotation.x
        ]);

        animationData.bones[boneName].rotation_y.push([
          kf.time,
          b.rotation.y
        ]);

        animationData.bones[boneName].position_x.push([
          kf.time,
          b.position.x
        ]);

        animationData.bones[boneName].position_y.push([
          kf.time,
          b.position.y
        ]);

        animationData.bones[boneName].position_z.push([
          kf.time,
          b.position.z
        ]);
      });

      // fallback
      if (
        animationData.bones[boneName].rotation_z.length === 0
      ) {
        animationData.bones[boneName].rotation_z = [
          [0, 0],
          [duration, 0]
        ];

        animationData.bones[boneName].rotation_x = [
          [0, 0],
          [duration, 0]
        ];

        animationData.bones[boneName].rotation_y = [
          [0, 0],
          [duration, 0]
        ];

        animationData.bones[boneName].position_x = [
          [0, 0],
          [duration, 0]
        ];

        animationData.bones[boneName].position_y = [
          [0, 0],
          [duration, 0]
        ];

        animationData.bones[boneName].position_z = [
          [0, 0],
          [duration, 0]
        ];
      }
    });

    console.log(
      'FINAL SAVE:',
      JSON.stringify(animationData, null, 2)
    );

    return animationData;
  };




  /* =========================================================
     SAVE
  ========================================================= */

  const handleSave = () => {
    if (keyframes.length === 0) {
      alert('Add at least one keyframe');

      return;
    }

    const animationData = convertToAnimationData();

    onSave({
      name: motionName,
      duration,
      loop: false,
      animation_data: animationData
    });
  };




  /* =========================================================
     PLAYBACK
  ========================================================= */

  useEffect(() => {
    if (!isPlaying || keyframes.length < 2) return;

    const start = performance.now() / 1000;

    const animate = () => {
      const now = performance.now() / 1000;

      const elapsed = now - start;

      const animTime = elapsed % duration;

      setCurrentTime(animTime);

      applyKeyframePose(animTime);

      animationRef.current =
        requestAnimationFrame(animate);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationRef.current);
    };
  }, [
    isPlaying,
    duration,
    keyframes,
    applyKeyframePose
  ]);




  /* =========================================================
     RESET POSE
  ========================================================= */

  const resetPose = () => {
    Object.keys(bonesRef.current).forEach((boneName) => {
      const bone = bonesRef.current[boneName];

      const def = boneDefinitions[boneName];

      if (!bone || !def) return;

      bone.position.set(
        def.position[0],
        def.position[1],
        def.position[2]
      );

      bone.rotation.set(
        def.rotation[0],
        def.rotation[1],
        def.rotation[2]
      );
    });
  };




  /* =========================================================
     TEST ANIMATION
  ========================================================= */

  const createTestAnimation = () => {
    resetPose();

    setTimeout(() => {
      const generated = [];

      // frame 0
      generated.push({
        time: 0,
        bones: serializeBones()
      });

      // wave
      bonesRef.current.rightArm.rotation.z = -1;

      generated.push({
        time: 0.5,
        bones: serializeBones()
      });

      // back
      bonesRef.current.rightArm.rotation.z = 0;

      generated.push({
        time: 1,
        bones: serializeBones()
      });

      setKeyframes(generated);

      setDuration(1);
    }, 50);
  };




  /* =========================================================
     SERIALIZE BONES
  ========================================================= */

  const serializeBones = () => {
    const out = {};

    Object.keys(bonesRef.current).forEach((boneName) => {
      const bone = bonesRef.current[boneName];

      out[boneName] = {
        position: {
          x: bone.position.x,
          y: bone.position.y,
          z: bone.position.z
        },

        rotation: {
          x: bone.rotation.x,
          y: bone.rotation.y,
          z: bone.rotation.z
        }
      };
    });

    return out;
  };




  /* =========================================================
     RENDER BONE
  ========================================================= */

  const renderBone = (boneName) => {
    const def = boneDefinitions[boneName];

    return (
      <TransformableBone
        key={boneName}
        bone={boneName}
        position={def.position}
        rotation={def.rotation}
        selected={selectedBone === boneName}
        onSelect={setSelectedBone}
        color={def.color}
        onUpdate={(pos, rot) =>
          updateBone(boneName, pos, rot)
        }
        boneRef={(obj) => {
          bonesRef.current[boneName] = obj;
        }}
      />
    );
  };




  /* =========================================================
     UI
  ========================================================= */

  return (
    <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col">

      {/* HEADER */}

      <div className="bg-gray-800 border-b border-gray-700 px-6 py-3">

        <div className="flex justify-between items-center flex-wrap gap-2">

          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold">
              Motion Editor
            </h2>

            <input
              value={motionName}
              onChange={(e) =>
                setMotionName(e.target.value)
              }
              className="bg-gray-700 px-3 py-1 rounded"
            />
          </div>

          <div className="flex gap-2 flex-wrap">

            <button
              onClick={() =>
                setRecording(!recording)
              }
              className={`px-3 py-1 rounded flex items-center gap-2 ${
                recording
                  ? 'bg-red-600 animate-pulse'
                  : 'bg-gray-700'
              }`}
            >
              <Camera size={16} />
              {recording ? 'Recording' : 'Record'}
            </button>

            <button
              id="captureBtn"
              onClick={captureKeyframe}
              className="px-3 py-1 bg-yellow-600 rounded flex items-center gap-2"
            >
              <Bone size={16} />
              Add Keyframe
            </button>

            <button
              onClick={resetPose}
              className="px-3 py-1 bg-purple-600 rounded"
            >
              <RotateCcw size={16} />
            </button>

            <button
              onClick={createTestAnimation}
              className="px-3 py-1 bg-cyan-600 rounded"
            >
              Test Wave
            </button>

            <button
              onClick={() =>
                setShowKeyframeList(
                  !showKeyframeList
                )
              }
              className="px-3 py-1 bg-indigo-600 rounded"
            >
              Keyframes ({keyframes.length})
            </button>

            <button
              onClick={() =>
                setIsPlaying(!isPlaying)
              }
              className={`px-3 py-1 rounded ${
                isPlaying
                  ? 'bg-orange-600'
                  : 'bg-blue-600'
              }`}
            >
              {isPlaying ? (
                <Square size={16} />
              ) : (
                <Play size={16} />
              )}
            </button>

            <button
              onClick={handleSave}
              className="px-3 py-1 bg-green-600 rounded flex items-center gap-2"
            >
              <Save size={16} />
              Save
            </button>

            <button
              onClick={onClose}
              className="px-3 py-1 bg-gray-700 rounded"
            >
              Close
            </button>
          </div>
        </div>
      </div>



      {/* 3D VIEW */}

      <div className="flex-1 relative">

        <Canvas shadows>

          <PerspectiveCamera
            makeDefault
            position={[4, 3, 6]}
          />

          <OrbitControls />

          <ambientLight intensity={0.7} />

          <directionalLight
            position={[5, 10, 7]}
            intensity={1}
            castShadow
          />

          <gridHelper
            args={[10, 20]}
            position={[0, 0, 0]}
          />



          {/* connection lines */}

          {Object.keys(boneDefinitions).map(
            (boneName) => {
              if (boneName === 'torso') return null;

              const torso =
                bonesRef.current.torso;

              const bone =
                bonesRef.current[boneName];

              if (!torso || !bone) return null;

              return (
                <Line
                  key={`line-${boneName}`}
                  points={[
                    torso.position.clone(),
                    bone.position.clone()
                  ]}
                  color="#888"
                  lineWidth={2}
                />
              );
            }
          )}



          {/* bones */}

          {Object.keys(boneDefinitions).map(
            renderBone
          )}

        </Canvas>



        {/* keyframe list */}

        {showKeyframeList && (
          <div className="absolute right-4 bottom-20 bg-gray-800 p-3 rounded w-64">

            <h3 className="font-bold mb-2">
              Keyframes
            </h3>

            <div className="space-y-2 max-h-60 overflow-auto">

              {keyframes.map((kf, idx) => (
                <div
                  key={idx}
                  className="flex justify-between items-center bg-gray-700 px-2 py-1 rounded"
                >
                  <span>
                    {kf.time.toFixed(2)}s
                  </span>

                  <div className="flex gap-1">

                    <button
                      onClick={() => {
                        setCurrentTime(kf.time);

                        applyKeyframePose(
                          kf.time
                        );
                      }}
                      className="bg-blue-600 px-2 rounded text-xs"
                    >
                      Go
                    </button>

                    <button
                      onClick={() =>
                        deleteKeyframe(kf.time)
                      }
                      className="bg-red-600 px-2 rounded text-xs"
                    >
                      X
                    </button>

                  </div>
                </div>
              ))}

            </div>
          </div>
        )}
      </div>



      {/* TIMELINE */}

      <Timeline
        duration={duration}
        currentTime={currentTime}
        keyframes={keyframes}
        onTimeChange={(time) => {
          setCurrentTime(time);

          if (!isPlaying) {
            applyKeyframePose(time);
          }
        }}
        onKeyframeAdd={captureKeyframe}
        onKeyframeDelete={deleteKeyframe}
        onDurationChange={setDuration}
      />
    </div>
  );
}
