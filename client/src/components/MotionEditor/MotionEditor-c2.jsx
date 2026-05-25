// client/src/components/MotionEditor/MotionEditor.jsx

import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo
} from 'react';

import { Canvas, useThree } from '@react-three/fiber';

import {
  OrbitControls,
  TransformControls,
  PerspectiveCamera,
  Line,
  Html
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
  List,
  Move,
  Rotate3D,
  Scaling,
  Undo2,
  Redo2,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Layers3,
  Globe,
  Box
} from 'lucide-react';



/* =========================================================
   CONSTANTS
========================================================= */

const TRANSFORM_MODES = {
  MOVE: 'translate',
  ROTATE: 'rotate',
  SCALE: 'scale'
};

const SPACES = {
  LOCAL: 'local',
  WORLD: 'world'
};

const INTERPOLATIONS = {
  LINEAR: 'linear',
  CONSTANT: 'constant',
  SMOOTH: 'smooth'
};



/* =========================================================
   CAMERA CONTROLLER
========================================================= */

function CameraController({
  orbitRef,
  transforming,
  horizontalLock,
  verticalLock
}) {
  const { camera } = useThree();

  useEffect(() => {
    if (!orbitRef.current) return;

    const controls = orbitRef.current;

    // disable orbit while dragging bones
    controls.enabled = !transforming;

    // lock horizontal rotation
    if (horizontalLock) {
      controls.enableRotate = true;

      controls.minAzimuthAngle = 0;
      controls.maxAzimuthAngle = 0;
    } else {
      controls.minAzimuthAngle = -Infinity;
      controls.maxAzimuthAngle = Infinity;
    }

    // lock vertical rotation
    if (verticalLock) {
      const currentPolar = controls.getPolarAngle();

      controls.minPolarAngle = currentPolar;
      controls.maxPolarAngle = currentPolar;
    } else {
      controls.minPolarAngle = 0;
      controls.maxPolarAngle = Math.PI;
    }

    // reduce accidental movement
    controls.enablePan = !transforming;
    controls.enableZoom = !transforming;

    controls.update();
  }, [
    orbitRef,
    transforming,
    horizontalLock,
    verticalLock
  ]);

  return null;
}



/* =========================================================
   ONION SKIN GHOST
========================================================= */

function GhostBone({
  position,
  color = '#ffffff',
  opacity = 0.15
}) {
  return (
    <mesh position={position}>
      <sphereGeometry args={[0.09, 12, 12]} />

      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
      />
    </mesh>
  );
}



/* =========================================================
   TRANSFORMABLE BONE
========================================================= */

function TransformableBone({
  bone,
  position,
  rotation,
  scale,
  onUpdate,
  selected,
  onSelect,
  color,
  boneRef,
  transformMode,
  transformSpace,
  axisLock,
  autoKeyframe,
  onAutoKeyframe,
  locked,
  hidden,
  soloMode,
  transforming,
  setTransforming,
  interpolation,
  snapEnabled
}) {
  const groupRef = useRef();
  const controlsRef = useRef();

  const lastPosition = useRef(new THREE.Vector3());
  const lastRotation = useRef(new THREE.Euler());
  const lastScale = useRef(new THREE.Vector3(1, 1, 1));



  /* =========================================================
     INIT
  ========================================================= */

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

    groupRef.current.scale.set(
      scale[0],
      scale[1],
      scale[2]
    );

    lastPosition.current.copy(
      groupRef.current.position
    );

    lastRotation.current.copy(
      groupRef.current.rotation
    );

    lastScale.current.copy(
      groupRef.current.scale
    );

    boneRef?.(groupRef.current);
  }, []);




  /* =========================================================
     TRANSFORM EVENTS
  ========================================================= */

  useEffect(() => {
    const controls = controlsRef.current;

    if (!controls || !groupRef.current) return;

    const object = groupRef.current;

    const handleMouseDown = () => {
      setTransforming(true);
    };

    const handleMouseUp = () => {
      setTransforming(false);

      if (autoKeyframe) {
        onAutoKeyframe?.();
      }
    };

    const handleObjectChange = () => {
      if (locked) return;

      applyAxisLock(object);

      if (snapEnabled) {
        applySnap(object);
      }

      onUpdate?.(
        object.position.clone(),
        object.rotation.clone(),
        object.scale.clone()
      );
    };

    controls.addEventListener(
      'mouseDown',
      handleMouseDown
    );

    controls.addEventListener(
      'mouseUp',
      handleMouseUp
    );

    controls.addEventListener(
      'objectChange',
      handleObjectChange
    );

    return () => {
      controls.removeEventListener(
        'mouseDown',
        handleMouseDown
      );

      controls.removeEventListener(
        'mouseUp',
        handleMouseUp
      );

      controls.removeEventListener(
        'objectChange',
        handleObjectChange
      );
    };
  }, [
    axisLock,
    locked,
    autoKeyframe,
    snapEnabled
  ]);



  /* =========================================================
     AXIS LOCK
  ========================================================= */

  const applyAxisLock = (object) => {
    const p = object.position;

    switch (axisLock) {
      case 'x':
        p.y = lastPosition.current.y;
        p.z = lastPosition.current.z;
        break;

      case 'y':
        p.x = lastPosition.current.x;
        p.z = lastPosition.current.z;
        break;

      case 'z':
        p.x = lastPosition.current.x;
        p.y = lastPosition.current.y;
        break;

      case 'xy':
        p.z = lastPosition.current.z;
        break;

      case 'xz':
        p.y = lastPosition.current.y;
        break;

      case 'yz':
        p.x = lastPosition.current.x;
        break;

      default:
        break;
    }

    lastPosition.current.copy(p);
  };



  /* =========================================================
     SNAP
  ========================================================= */

  const applySnap = (object) => {
    object.position.x =
      Math.round(object.position.x * 10) / 10;

    object.position.y =
      Math.round(object.position.y * 10) / 10;

    object.position.z =
      Math.round(object.position.z * 10) / 10;
  };



  if (hidden) return null;

  if (soloMode && !selected) return null;



  return (
    <>
      <group
        ref={groupRef}
        onClick={(e) => {
          e.stopPropagation();

          if (!locked) {
            onSelect(bone);
          }
        }}
      >
        <mesh castShadow receiveShadow>

          {/* BIGGER HITBOX */}
          <sphereGeometry args={[0.16, 20, 20]} />

          <meshStandardMaterial
            color={
              locked
                ? '#666666'
                : selected
                ? '#ff5555'
                : color
            }
            emissive={
              selected
                ? '#550000'
                : '#000000'
            }
            emissiveIntensity={0.8}
          />
        </mesh>

        {/* BONE LABEL */}
        <Html distanceFactor={8}>
          <div
            className={`text-xs px-2 py-1 rounded ${
              selected
                ? 'bg-red-600'
                : 'bg-black/60'
            }`}
          >
            {bone}
          </div>
        </Html>
      </group>



      {selected &&
        !locked &&
        groupRef.current && (
          <TransformControls
            ref={controlsRef}
            object={groupRef.current}
            mode={transformMode}
            space={transformSpace}
            size={1.2}
            showX={
              axisLock === null ||
              axisLock.includes('x')
            }
            showY={
              axisLock === null ||
              axisLock.includes('y')
            }
            showZ={
              axisLock === null ||
              axisLock.includes('z')
            }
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

  /* =========================================================
     STATES
  ========================================================= */

  const [selectedBone, setSelectedBone] =
    useState(null);

  const [keyframes, setKeyframes] = useState([]);

  const [currentTime, setCurrentTime] =
    useState(0);

  const [isPlaying, setIsPlaying] =
    useState(false);

  const [duration, setDuration] =
    useState(3);

  const [motionName, setMotionName] =
    useState(
      motion?.name || 'New Motion'
    );

  const [transformMode, setTransformMode] =
    useState(
      TRANSFORM_MODES.MOVE
    );

  const [transformSpace, setTransformSpace] =
    useState(
      SPACES.LOCAL
    );

  const [axisLock, setAxisLock] =
    useState(null);

  const [autoKeyframe, setAutoKeyframe] =
    useState(true);

  const [snapEnabled, setSnapEnabled] =
    useState(false);

  const [transforming, setTransforming] =
    useState(false);

  const [horizontalLock, setHorizontalLock] =
    useState(true);

  const [verticalLock, setVerticalLock] =
    useState(true);

  const [interpolation, setInterpolation] =
    useState(
      INTERPOLATIONS.LINEAR
    );

  const [showKeyframeList, setShowKeyframeList] =
    useState(false);

  const [boneLocks, setBoneLocks] =
    useState({});

  const [boneHidden, setBoneHidden] =
    useState({});

  const [soloMode, setSoloMode] =
    useState(false);



  /* =========================================================
     REFS
  ========================================================= */

  const bonesRef = useRef({});
  const orbitRef = useRef();
  const animationRef = useRef();

  const undoStack = useRef([]);
  const redoStack = useRef([]);



  /* =========================================================
     BONE DEFINITIONS
  ========================================================= */

  const boneDefinitions = useMemo(
    () => ({
      torso: {
        position: [0, 1, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#ffaa44'
      },

      head: {
        position: [0, 1.8, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#ffcc88'
      },

      leftArm: {
        position: [-0.7, 1.2, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#44aaff'
      },

      rightArm: {
        position: [0.7, 1.2, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#44ffaa'
      },

      leftLeg: {
        position: [-0.3, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#ff44aa'
      },

      rightLeg: {
        position: [0.3, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        color: '#ffaa00'
      }
    }),
    []
  );



  /* =========================================================
     SERIALIZE BONES
  ========================================================= */

  const serializeBones = useCallback(() => {
    const output = {};

    Object.keys(bonesRef.current).forEach(
      (boneName) => {
        const bone =
          bonesRef.current[boneName];

        if (!bone) return;

        output[boneName] = {
          position: {
            x: bone.position.x,
            y: bone.position.y,
            z: bone.position.z
          },

          rotation: {
            x: bone.rotation.x,
            y: bone.rotation.y,
            z: bone.rotation.z
          },

          scale: {
            x: bone.scale.x,
            y: bone.scale.y,
            z: bone.scale.z
          },

          interpolation
        };
      }
    );

    return output;
  }, [interpolation]);



  /* =========================================================
     HISTORY
  ========================================================= */

  const pushHistory = () => {
    undoStack.current.push(
      JSON.stringify(keyframes)
    );

    if (undoStack.current.length > 100) {
      undoStack.current.shift();
    }

    redoStack.current = [];
  };

  const undo = () => {
    if (undoStack.current.length === 0) return;

    redoStack.current.push(
      JSON.stringify(keyframes)
    );

    const prev =
      undoStack.current.pop();

    setKeyframes(JSON.parse(prev));
  };

  const redo = () => {
    if (redoStack.current.length === 0) return;

    undoStack.current.push(
      JSON.stringify(keyframes)
    );

    const next =
      redoStack.current.pop();

    setKeyframes(JSON.parse(next));
  };



  /* =========================================================
     KEYFRAME
  ========================================================= */

  const captureKeyframe = useCallback(() => {

    // IMPORTANT FIX:
    // always serialize REAL bone data
    const bones = serializeBones();

    // prevent empty keyframes
    if (
      !bones ||
      Object.keys(bones).length === 0
    ) {
      console.warn(
        'No bones available to keyframe.'
      );

      return;
    }

    pushHistory();

    const newKeyframe = {
      time: currentTime,
      bones
    };

    setKeyframes((prev) => {
      const existingIndex =
        prev.findIndex(
          (kf) =>
            Math.abs(
              kf.time - currentTime
            ) < 0.01
        );

      const updated = [...prev];

      if (existingIndex >= 0) {
        updated[existingIndex] =
          newKeyframe;
      } else {
        updated.push(newKeyframe);
      }

      updated.sort(
        (a, b) => a.time - b.time
      );

      return updated;
    });
  }, [
    currentTime,
    serializeBones
  ]);



  /* =========================================================
     ENSURE AT LEAST ONE KEYFRAME EXISTS
  ========================================================= */

  useEffect(() => {
    const timeout = setTimeout(() => {

      // auto-create first keyframe
      if (
        keyframes.length === 0 &&
        Object.keys(
          bonesRef.current
        ).length > 0
      ) {
        const bones = serializeBones();

        if (
          bones &&
          Object.keys(bones).length > 0
        ) {
          setKeyframes([
            {
              time: 0,
              bones
            }
          ]);
        }
      }
    }, 500);

    return () => clearTimeout(timeout);
  }, []);




  /* =========================================================
     APPLY KEYFRAME
  ========================================================= */

  const applyKeyframePose =
    useCallback(
      (time) => {
        if (keyframes.length === 0)
          return;

        let prev = keyframes[0];
        let next =
          keyframes[
            keyframes.length - 1
          ];

        for (
          let i = 0;
          i < keyframes.length;
          i++
        ) {
          if (
            keyframes[i].time <= time
          ) {
            prev = keyframes[i];
          }

          if (
            keyframes[i].time >= time
          ) {
            next = keyframes[i];
            break;
          }
        }

        const span =
          next.time - prev.time;

        let t =
          span === 0
            ? 0
            : (time - prev.time) /
              span;

        if (
          interpolation ===
          INTERPOLATIONS.SMOOTH
        ) {
          t = t * t * (3 - 2 * t);
        }

        Object.keys(
          bonesRef.current
        ).forEach((boneName) => {
          const bone =
            bonesRef.current[
              boneName
            ];

          if (!bone) return;

          const a =
            prev.bones[
              boneName
            ];

          const b =
            next.bones[
              boneName
            ];

          if (!a || !b) return;

          if (
            interpolation ===
            INTERPOLATIONS.CONSTANT
          ) {
            bone.position.set(
              a.position.x,
              a.position.y,
              a.position.z
            );
          } else {
            bone.position.lerpVectors(
              new THREE.Vector3(
                a.position.x,
                a.position.y,
                a.position.z
              ),

              new THREE.Vector3(
                b.position.x,
                b.position.y,
                b.position.z
              ),

              t
            );
          }

          bone.rotation.x =
            THREE.MathUtils.lerp(
              a.rotation.x,
              b.rotation.x,
              t
            );

          bone.rotation.y =
            THREE.MathUtils.lerp(
              a.rotation.y,
              b.rotation.y,
              t
            );

          bone.rotation.z =
            THREE.MathUtils.lerp(
              a.rotation.z,
              b.rotation.z,
              t
            );
        });
      },
      [
        keyframes,
        interpolation
      ]
    );



  /* =========================================================
     UPDATE BONE
  ========================================================= */

  const updateBone =
    useCallback(
      (
        boneName,
        position,
        rotation,
        scale
      ) => {
        const bone =
          bonesRef.current[
            boneName
          ];

        if (!bone) return;

        bone.position.copy(
          position
        );

        bone.rotation.copy(
          rotation
        );

        bone.scale.copy(scale);

        if (autoKeyframe) {
          captureKeyframe();
        }
      },
      [
        autoKeyframe,
        captureKeyframe
      ]
    );



  /* =========================================================
     PLAYBACK
  ========================================================= */

  useEffect(() => {
    if (
      !isPlaying ||
      keyframes.length < 1
    )
      return;

    const start =
      performance.now() / 1000;

    const animate = () => {
      const now =
        performance.now() / 1000;

      const elapsed =
        now - start;

      const animTime =
        elapsed % duration;

      setCurrentTime(animTime);

      applyKeyframePose(animTime);

      animationRef.current =
        requestAnimationFrame(
          animate
        );
    };

    animate();

    return () => {
      cancelAnimationFrame(
        animationRef.current
      );
    };
  }, [
    isPlaying,
    duration,
    keyframes
  ]);



  /* =========================================================
     SAVE
  ========================================================= */

  const convertToAnimationData =
    () => {

      // IMPORTANT FIX:
      // force at least one valid keyframe

      let finalKeyframes =
        keyframes;

      if (
        finalKeyframes.length === 0
      ) {
        finalKeyframes = [
          {
            time: 0,
            bones:
              serializeBones()
          }
        ];
      }

      const hasBoneData =
        finalKeyframes.some(
          (kf) =>
            kf.bones &&
            Object.keys(
              kf.bones
            ).length > 0
        );

      if (!hasBoneData) {
        alert(
          'No valid bone animation data found.'
        );

        return null;
      }

      const animationData = {
        name: motionName,
        duration,
        loop: false,
        bones: {}
      };

      Object.keys(
        boneDefinitions
      ).forEach((boneName) => {

        animationData.bones[
          boneName
        ] = {
          rotation_x: [],
          rotation_y: [],
          rotation_z: [],
          position_x: [],
          position_y: [],
          position_z: [],
          scale_x: [],
          scale_y: [],
          scale_z: []
        };

        finalKeyframes.forEach(
          (kf) => {

            const bone =
              kf.bones[
                boneName
              ];

            if (!bone) return;

            animationData.bones[
              boneName
            ].rotation_x.push([
              kf.time,
              bone.rotation.x
            ]);

            animationData.bones[
              boneName
            ].rotation_y.push([
              kf.time,
              bone.rotation.y
            ]);

            animationData.bones[
              boneName
            ].rotation_z.push([
              kf.time,
              bone.rotation.z
            ]);

            animationData.bones[
              boneName
            ].position_x.push([
              kf.time,
              bone.position.x
            ]);

            animationData.bones[
              boneName
            ].position_y.push([
              kf.time,
              bone.position.y
            ]);

            animationData.bones[
              boneName
            ].position_z.push([
              kf.time,
              bone.position.z
            ]);

            animationData.bones[
              boneName
            ].scale_x.push([
              kf.time,
              bone.scale.x
            ]);

            animationData.bones[
              boneName
            ].scale_y.push([
              kf.time,
              bone.scale.y
            ]);

            animationData.bones[
              boneName
            ].scale_z.push([
              kf.time,
              bone.scale.z
            ]);
          }
        );
      });

      return animationData;
    };



  const handleSave = () => {
    const animationData =
      convertToAnimationData();

    if (!animationData) return;

    onSave({
      name: motionName,
      duration,
      loop: false,
      animation_data:
        animationData
    });
  };



  /* =========================================================
     RENDER BONE
  ========================================================= */

  const renderBone = (
    boneName
  ) => {
    const def =
      boneDefinitions[
        boneName
      ];

    return (
      <TransformableBone
        key={boneName}
        bone={boneName}
        position={def.position}
        rotation={def.rotation}
        scale={def.scale}
        selected={
          selectedBone ===
          boneName
        }
        onSelect={
          setSelectedBone
        }
        color={def.color}
        transformMode={
          transformMode
        }
        transformSpace={
          transformSpace
        }
        axisLock={axisLock}
        autoKeyframe={
          autoKeyframe
        }
        onAutoKeyframe={
          captureKeyframe
        }
        snapEnabled={
          snapEnabled
        }
        interpolation={
          interpolation
        }
        locked={
          boneLocks[
            boneName
          ]
        }
        hidden={
          boneHidden[
            boneName
          ]
        }
        soloMode={soloMode}
        transforming={
          transforming
        }
        setTransforming={
          setTransforming
        }
        onUpdate={(
          pos,
          rot,
          scale
        ) =>
          updateBone(
            boneName,
            pos,
            rot,
            scale
          )
        }
        boneRef={(obj) => {
          bonesRef.current[
            boneName
          ] = obj;
        }}
      />
    );
  };



  /* =========================================================
     UI
  ========================================================= */

  return (
    <div className="fixed inset-0 bg-gray-900 text-white z-50 flex flex-col">

      {/* HEADER */}

      <div className="bg-gray-800 border-b border-gray-700 px-4 py-3">

        <div className="flex flex-wrap gap-2 items-center justify-between">

          <div className="flex items-center gap-3">

            <h2 className="font-bold text-xl">
              Motion Editor
            </h2>

            <input
              value={motionName}
              onChange={(e) =>
                setMotionName(
                  e.target.value
                )
              }
              className="bg-gray-700 px-3 py-1 rounded"
            />
          </div>



          <div className="flex flex-wrap gap-2">

            {/* TRANSFORM MODE */}

            <button
              onClick={() =>
                setTransformMode(
                  TRANSFORM_MODES.MOVE
                )
              }
              className={`px-3 py-1 rounded ${
                transformMode ===
                TRANSFORM_MODES.MOVE
                  ? 'bg-blue-600'
                  : 'bg-gray-700'
              }`}
            >
              <Move size={16} />
            </button>

            <button
              onClick={() =>
                setTransformMode(
                  TRANSFORM_MODES.ROTATE
                )
              }
              className={`px-3 py-1 rounded ${
                transformMode ===
                TRANSFORM_MODES.ROTATE
                  ? 'bg-blue-600'
                  : 'bg-gray-700'
              }`}
            >
              <Rotate3D size={16} />
            </button>

            <button
              onClick={() =>
                setTransformMode(
                  TRANSFORM_MODES.SCALE
                )
              }
              className={`px-3 py-1 rounded ${
                transformMode ===
                TRANSFORM_MODES.SCALE
                  ? 'bg-blue-600'
                  : 'bg-gray-700'
              }`}
            >
              <Scaling size={16} />
            </button>



            {/* SPACE */}

            <button
              onClick={() =>
                setTransformSpace(
                  transformSpace ===
                    SPACES.LOCAL
                    ? SPACES.WORLD
                    : SPACES.LOCAL
                )
              }
              className="px-3 py-1 bg-gray-700 rounded"
            >
              {transformSpace ===
              SPACES.LOCAL ? (
                <Box size={16} />
              ) : (
                <Globe size={16} />
              )}
            </button>



            {/* CAMERA LOCKS */}

            <button
              onClick={() =>
                setHorizontalLock(
                  !horizontalLock
                )
              }
              className={`px-3 py-1 rounded ${
                horizontalLock
                  ? 'bg-red-600'
                  : 'bg-gray-700'
              }`}
            >
              H-Lock
            </button>

            <button
              onClick={() =>
                setVerticalLock(
                  !verticalLock
                )
              }
              className={`px-3 py-1 rounded ${
                verticalLock
                  ? 'bg-red-600'
                  : 'bg-gray-700'
              }`}
            >
              V-Lock
            </button>



            {/* AUTO KEY */}

            <button
              onClick={() =>
                setAutoKeyframe(
                  !autoKeyframe
                )
              }
              className={`px-3 py-1 rounded ${
                autoKeyframe
                  ? 'bg-green-600'
                  : 'bg-gray-700'
              }`}
            >
              <Camera size={16} />
            </button>



            {/* SNAP */}

            <button
              onClick={() =>
                setSnapEnabled(
                  !snapEnabled
                )
              }
              className={`px-3 py-1 rounded ${
                snapEnabled
                  ? 'bg-yellow-600'
                  : 'bg-gray-700'
              }`}
            >
              Snap
            </button>



            {/* UNDO REDO */}

            <button
              onClick={undo}
              className="px-3 py-1 bg-gray-700 rounded"
            >
              <Undo2 size={16} />
            </button>

            <button
              onClick={redo}
              className="px-3 py-1 bg-gray-700 rounded"
            >
              <Redo2 size={16} />
            </button>



            {/* PLAY */}

            <button
              onClick={() =>
                setIsPlaying(
                  !isPlaying
                )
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



            {/* ADD KEYFRAME */}

            <button
              onClick={
                captureKeyframe
              }
              className="px-3 py-1 bg-yellow-600 rounded flex items-center gap-2"
            >
              <Bone size={16} />
              Keyframe
            </button>



            {/* SAVE */}

            <button
              onClick={handleSave}
              className="px-3 py-1 bg-green-600 rounded flex items-center gap-2"
            >
              <Save size={16} />
              Save
            </button>

          </div>
        </div>
      </div>



      {/* VIEWPORT */}

      <div className="flex-1 relative">

        <Canvas shadows>

          <PerspectiveCamera
            makeDefault
            position={[4, 3, 6]}
          />

          <OrbitControls
            ref={orbitRef}
          />

          <CameraController
            orbitRef={orbitRef}
            transforming={
              transforming
            }
            horizontalLock={
              horizontalLock
            }
            verticalLock={
              verticalLock
            }
          />

          <ambientLight
            intensity={0.7}
          />

          <directionalLight
            position={[5, 10, 7]}
            intensity={1}
            castShadow
          />

          <gridHelper
            args={[20, 20]}
          />



          {/* CONNECTIONS */}

          {Object.keys(
            boneDefinitions
          ).map((boneName) => {

            if (
              boneName === 'torso'
            )
              return null;

            const torso =
              bonesRef.current
                .torso;

            const bone =
              bonesRef.current[
                boneName
              ];

            if (
              !torso ||
              !bone
            )
              return null;

            return (
              <Line
                key={boneName}
                points={[
                  torso.position.clone(),
                  bone.position.clone()
                ]}
                color="#666"
                lineWidth={2}
              />
            );
          })}



          {/* BONES */}

          {Object.keys(
            boneDefinitions
          ).map(renderBone)}

        </Canvas>
      </div>



      {/* TIMELINE */}

      <Timeline
        duration={duration}
        currentTime={
          currentTime
        }
        keyframes={keyframes}
        onTimeChange={(time) => {
          setCurrentTime(time);

          if (!isPlaying) {
            applyKeyframePose(
              time
            );
          }
        }}
        onKeyframeAdd={
          captureKeyframe
        }
        onDurationChange={
          setDuration
        }
      />
    </div>
  );
}




// // client/src/components/MotionEditor/MotionEditor.jsx

// import React, {
//   useState,
//   useRef,
//   useEffect,
//   useCallback,
//   useMemo
// } from 'react';

// import { Canvas } from '@react-three/fiber';

// import {
//   OrbitControls,
//   TransformControls,
//   PerspectiveCamera,
//   Line,
//   Html
// } from '@react-three/drei';

// import * as THREE from 'three';

// import { Timeline } from '../AnimationTimeline/Timeline';

// import {
//   Save,
//   Camera,
//   Play,
//   Square,
//   RotateCcw,
//   Bone,
//   Trash2,
//   List,
//   Move3D,
//   Rotate3D,
//   Scaling,
//   Undo2,
//   Redo2,
//   Eye,
//   EyeOff,
//   Lock,
//   Unlock,
//   Globe,
//   Box
// } from 'lucide-react';



// /* =========================================================
//    HELPERS
// ========================================================= */

// const AXIS_LOCKS = {
//   NONE: 'none',
//   X: 'x',
//   Y: 'y',
//   Z: 'z',
//   XY: 'xy',
//   XZ: 'xz',
//   YZ: 'yz'
// };

// const INTERPOLATION = {
//   LINEAR: 'linear',
//   CONSTANT: 'constant',
//   SMOOTH: 'smoothstep'
// };

// function smoothstep(t) {
//   return t * t * (3 - 2 * t);
// }

// function interpolate(a, b, t, type) {
//   switch (type) {
//     case INTERPOLATION.CONSTANT:
//       return t < 1 ? a : b;

//     case INTERPOLATION.SMOOTH:
//       return a + (b - a) * smoothstep(t);

//     default:
//       return a + (b - a) * t;
//   }
// }



// /* =========================================================
//    GHOST BONE
// ========================================================= */

// function GhostBone({
//   position,
//   color = '#ffffff',
//   opacity = 0.2
// }) {
//   return (
//     <mesh position={position}>
//       <sphereGeometry args={[0.08, 12, 12]} />

//       <meshBasicMaterial
//         color={color}
//         transparent
//         opacity={opacity}
//       />
//     </mesh>
//   );
// }



// /* =========================================================
//    TRANSFORMABLE BONE
// ========================================================= */

// function TransformableBone({
//   bone,
//   position,
//   rotation,
//   selected,
//   onSelect,
//   onUpdate,
//   boneRef,
//   color,
//   transformMode,
//   transformSpace,
//   axisLock,
//   autoKeyframe,
//   orbitControlsRef,
//   hidden,
//   locked,
//   sceneLockHorizontal,
//   sceneLockVertical
// }) {
//   const groupRef = useRef();
//   const controlsRef = useRef();

//   const initialTransformRef = useRef({
//     position: null,
//     rotation: null
//   });

//   /* =========================================================
//      INIT
//   ========================================================= */

//   useEffect(() => {
//     if (!groupRef.current) return;

//     groupRef.current.position.set(
//       position[0],
//       position[1],
//       position[2]
//     );

//     groupRef.current.rotation.set(
//       rotation[0],
//       rotation[1],
//       rotation[2]
//     );

//     if (boneRef) {
//       boneRef(groupRef.current);
//     }
//   }, []);




//   /* =========================================================
//      AXIS LOCKING
//   ========================================================= */

//   const applyAxisConstraint = useCallback(() => {
//     if (
//       !groupRef.current ||
//       !initialTransformRef.current.position
//     ) {
//       return;
//     }

//     const obj = groupRef.current;

//     const start =
//       initialTransformRef.current.position;

//     switch (axisLock) {
//       case AXIS_LOCKS.X:
//         obj.position.y = start.y;
//         obj.position.z = start.z;
//         break;

//       case AXIS_LOCKS.Y:
//         obj.position.x = start.x;
//         obj.position.z = start.z;
//         break;

//       case AXIS_LOCKS.Z:
//         obj.position.x = start.x;
//         obj.position.y = start.y;
//         break;

//       case AXIS_LOCKS.XY:
//         obj.position.z = start.z;
//         break;

//       case AXIS_LOCKS.XZ:
//         obj.position.y = start.y;
//         break;

//       case AXIS_LOCKS.YZ:
//         obj.position.x = start.x;
//         break;

//       default:
//         break;
//     }
//   }, [axisLock]);




//   /* =========================================================
//      TRANSFORM EVENTS
//   ========================================================= */

//   useEffect(() => {
//     const controls = controlsRef.current;

//     if (!controls || !groupRef.current) return;

//     const onMouseDown = () => {
//       initialTransformRef.current.position =
//         groupRef.current.position.clone();

//       initialTransformRef.current.rotation =
//         groupRef.current.rotation.clone();

//       // Disable orbit while transforming
//       if (orbitControlsRef?.current) {
//         orbitControlsRef.current.enabled = false;
//       }
//     };

//     const onMouseUp = () => {
//       // Re-enable orbit
//       if (orbitControlsRef?.current) {
//         orbitControlsRef.current.enabled = true;
//       }
//     };

//     const onObjectChange = () => {
//       applyAxisConstraint();

//       onUpdate?.(
//         groupRef.current.position.clone(),
//         groupRef.current.rotation.clone(),
//         autoKeyframe
//       );
//     };

//     controls.addEventListener(
//       'mouseDown',
//       onMouseDown
//     );

//     controls.addEventListener(
//       'mouseUp',
//       onMouseUp
//     );

//     controls.addEventListener(
//       'objectChange',
//       onObjectChange
//     );

//     return () => {
//       controls.removeEventListener(
//         'mouseDown',
//         onMouseDown
//       );

//       controls.removeEventListener(
//         'mouseUp',
//         onMouseUp
//       );

//       controls.removeEventListener(
//         'objectChange',
//         onObjectChange
//       );
//     };
//   }, [
//     applyAxisConstraint,
//     onUpdate,
//     autoKeyframe
//   ]);




//   if (hidden) return null;

//   return (
//     <>
//       <group
//         ref={groupRef}
//         onClick={(e) => {
//           e.stopPropagation();

//           if (!locked) {
//             onSelect(bone);
//           }
//         }}
//       >
//         {/* selection glow */}

//         {selected && (
//           <mesh scale={1.8}>
//             <sphereGeometry args={[0.12, 16, 16]} />

//             <meshBasicMaterial
//               color="#ffffff"
//               transparent
//               opacity={0.15}
//             />
//           </mesh>
//         )}

//         {/* main bone */}

//         <mesh castShadow receiveShadow>
//           <sphereGeometry args={[0.12, 18, 18]} />

//           <meshStandardMaterial
//             color={
//               locked
//                 ? '#555'
//                 : selected
//                 ? '#ff6666'
//                 : color
//             }
//             emissive={
//               selected
//                 ? '#660000'
//                 : '#000000'
//             }
//             emissiveIntensity={0.6}
//           />
//         </mesh>

//         {/* hover label */}

//         {selected && (
//           <Html distanceFactor={10}>
//             <div className="bg-black/80 text-white px-2 py-1 rounded text-xs whitespace-nowrap">
//               {bone}
//             </div>
//           </Html>
//         )}
//       </group>

//       {/* TRANSFORM CONTROLS */}

//       {selected &&
//         !locked &&
//         groupRef.current && (
//           <TransformControls
//             ref={controlsRef}
//             object={groupRef.current}
//             mode={transformMode}
//             space={transformSpace}
//             size={1.1}

//             showX={
//               axisLock !== AXIS_LOCKS.Y &&
//               axisLock !== AXIS_LOCKS.Z &&
//               axisLock !== AXIS_LOCKS.YZ
//             }

//             showY={
//               axisLock !== AXIS_LOCKS.X &&
//               axisLock !== AXIS_LOCKS.Z &&
//               axisLock !== AXIS_LOCKS.XZ
//             }

//             showZ={
//               axisLock !== AXIS_LOCKS.X &&
//               axisLock !== AXIS_LOCKS.Y &&
//               axisLock !== AXIS_LOCKS.XY
//             }
//           />
//         )}
//     </>
//   );
// }



// /* =========================================================
//    MAIN EDITOR
// ========================================================= */

// export function MotionEditor({
//   motion,
//   onSave,
//   onClose
// }) {
//   const orbitControlsRef = useRef();

//   const animationRef = useRef();

//   const bonesRef = useRef({});

//   const undoStackRef = useRef([]);

//   const redoStackRef = useRef([]);

//   const lastAutoKeyRef = useRef(0);




//   /* =========================================================
//      STATE
//   ========================================================= */

//   const [selectedBone, setSelectedBone] =
//     useState('torso');

//   const [keyframes, setKeyframes] = useState([]);

//   const [currentTime, setCurrentTime] =
//     useState(0);

//   const [isPlaying, setIsPlaying] =
//     useState(false);

//   const [duration, setDuration] =
//     useState(3);

//   const [motionName, setMotionName] =
//     useState(
//       motion?.name || 'New Motion'
//     );

//   const [transformMode, setTransformMode] =
//     useState('translate');

//   const [transformSpace, setTransformSpace] =
//     useState('local');

//   const [axisLock, setAxisLock] =
//     useState(AXIS_LOCKS.NONE);

//   const [autoKeyframe, setAutoKeyframe] =
//     useState(true);

//   const [showGhosts, setShowGhosts] =
//     useState(true);

//   const [interpolationType, setInterpolationType] =
//     useState(INTERPOLATION.LINEAR);

//   const [showKeyframeList, setShowKeyframeList] =
//     useState(false);

//   const [sceneLockHorizontal, setSceneLockHorizontal] =
//     useState(true);

//   const [sceneLockVertical, setSceneLockVertical] =
//     useState(true);

//   const [hiddenBones, setHiddenBones] =
//     useState({});

//   const [lockedBones, setLockedBones] =
//     useState({});




//   /* =========================================================
//      BONE DEFINITIONS
//   ========================================================= */

//   const boneDefinitions = useMemo(() => ({
//     torso: {
//       position: [0, 1, 0],
//       rotation: [0, 0, 0],
//       color: '#ffaa44'
//     },

//     head: {
//       position: [0, 1.8, 0],
//       rotation: [0, 0, 0],
//       color: '#ffcc88'
//     },

//     leftArm: {
//       position: [-0.8, 1.2, 0],
//       rotation: [0, 0, 0],
//       color: '#44aaff'
//     },

//     rightArm: {
//       position: [0.8, 1.2, 0],
//       rotation: [0, 0, 0],
//       color: '#44ffaa'
//     },

//     leftLeg: {
//       position: [-0.3, 0, 0],
//       rotation: [0, 0, 0],
//       color: '#ff44aa'
//     },

//     rightLeg: {
//       position: [0.3, 0, 0],
//       rotation: [0, 0, 0],
//       color: '#ffaa00'
//     }
//   }), []);




//   /* =========================================================
//      ORBIT CONTROL LOCKS
//   ========================================================= */

//   useEffect(() => {
//     const controls =
//       orbitControlsRef.current;

//     if (!controls) return;

//     // horizontal spin lock
//     controls.enableRotate =
//       !sceneLockHorizontal &&
//       !sceneLockVertical;

//     // vertical lock
//     controls.maxPolarAngle =
//       sceneLockVertical
//         ? Math.PI / 2
//         : Math.PI;

//     controls.minPolarAngle =
//       sceneLockVertical
//         ? Math.PI / 2
//         : 0;

//     // usability improvements
//     controls.enableDamping = true;
//     controls.dampingFactor = 0.08;

//     controls.screenSpacePanning = false;
//   }, [
//     sceneLockHorizontal,
//     sceneLockVertical
//   ]);




//   /* =========================================================
//      SERIALIZE
//   ========================================================= */

//   const serializeBones = useCallback(() => {
//     const out = {};

//     Object.keys(bonesRef.current).forEach(
//       (boneName) => {
//         const bone =
//           bonesRef.current[boneName];

//         if (!bone) return;

//         out[boneName] = {
//           position: {
//             x: bone.position.x,
//             y: bone.position.y,
//             z: bone.position.z
//           },

//           rotation: {
//             x: bone.rotation.x,
//             y: bone.rotation.y,
//             z: bone.rotation.z
//           }
//         };
//       }
//     );

//     return out;
//   }, []);




//   /* =========================================================
//      UNDO REDO
//   ========================================================= */

//   const pushUndoState = () => {
//     undoStackRef.current.push({
//       keyframes:
//         JSON.parse(JSON.stringify(keyframes)),
//       time: currentTime
//     });

//     if (
//       undoStackRef.current.length > 50
//     ) {
//       undoStackRef.current.shift();
//     }
//   };

//   const undo = () => {
//     if (
//       undoStackRef.current.length === 0
//     ) {
//       return;
//     }

//     redoStackRef.current.push({
//       keyframes,
//       time: currentTime
//     });

//     const state =
//       undoStackRef.current.pop();

//     setKeyframes(state.keyframes);
//     setCurrentTime(state.time);
//   };

//   const redo = () => {
//     if (
//       redoStackRef.current.length === 0
//     ) {
//       return;
//     }

//     undoStackRef.current.push({
//       keyframes,
//       time: currentTime
//     });

//     const state =
//       redoStackRef.current.pop();

//     setKeyframes(state.keyframes);
//     setCurrentTime(state.time);
//   };




//   /* =========================================================
//      CAPTURE KEYFRAME
//   ========================================================= */

//   const captureKeyframe =
//     useCallback(() => {
//       pushUndoState();

//       const newKeyframe = {
//         time: currentTime,
//         interpolation:
//           interpolationType,
//         bones: serializeBones()
//       };

//       setKeyframes((prev) => {
//         const existing =
//           prev.findIndex(
//             (kf) =>
//               Math.abs(
//                 kf.time - currentTime
//               ) < 0.03
//           );

//         const updated = [...prev];

//         if (existing !== -1) {
//           updated[existing] =
//             newKeyframe;
//         } else {
//           updated.push(newKeyframe);
//         }

//         updated.sort(
//           (a, b) => a.time - b.time
//         );

//         return updated;
//       });
//     }, [
//       currentTime,
//       serializeBones,
//       interpolationType,
//       keyframes
//     ]);




//   /* =========================================================
//      APPLY POSE
//   ========================================================= */

//   const applyKeyframePose =
//     useCallback(
//       (time) => {
//         if (keyframes.length === 0)
//           return;

//         let prev =
//           keyframes[0];

//         let next =
//           keyframes[
//             keyframes.length - 1
//           ];

//         for (
//           let i = 0;
//           i < keyframes.length;
//           i++
//         ) {
//           if (
//             keyframes[i].time <= time
//           ) {
//             prev = keyframes[i];
//           }

//           if (
//             keyframes[i].time >=
//             time
//           ) {
//             next = keyframes[i];
//             break;
//           }
//         }

//         let t = 0;

//         if (
//           prev.time !== next.time
//         ) {
//           t =
//             (time - prev.time) /
//             (next.time -
//               prev.time);
//         }

//         Object.keys(
//           bonesRef.current
//         ).forEach((boneName) => {
//           const bone =
//             bonesRef.current[
//               boneName
//             ];

//           const a =
//             prev.bones[
//               boneName
//             ];

//           const b =
//             next.bones[
//               boneName
//             ];

//           if (
//             !bone ||
//             !a ||
//             !b
//           )
//             return;

//           bone.position.x =
//             interpolate(
//               a.position.x,
//               b.position.x,
//               t,
//               next.interpolation
//             );

//           bone.position.y =
//             interpolate(
//               a.position.y,
//               b.position.y,
//               t,
//               next.interpolation
//             );

//           bone.position.z =
//             interpolate(
//               a.position.z,
//               b.position.z,
//               t,
//               next.interpolation
//             );

//           bone.rotation.x =
//             interpolate(
//               a.rotation.x,
//               b.rotation.x,
//               t,
//               next.interpolation
//             );

//           bone.rotation.y =
//             interpolate(
//               a.rotation.y,
//               b.rotation.y,
//               t,
//               next.interpolation
//             );

//           bone.rotation.z =
//             interpolate(
//               a.rotation.z,
//               b.rotation.z,
//               t,
//               next.interpolation
//             );
//         });
//       },
//       [keyframes]
//     );




//   /* =========================================================
//      UPDATE BONE
//   ========================================================= */

//   const updateBone =
//     useCallback(
//       (
//         boneName,
//         position,
//         rotation,
//         shouldAutoKey
//       ) => {
//         const bone =
//           bonesRef.current[
//             boneName
//           ];

//         if (!bone) return;

//         bone.position.copy(
//           position
//         );

//         bone.rotation.copy(
//           rotation
//         );

//         if (
//           shouldAutoKey &&
//           autoKeyframe
//         ) {
//           const now =
//             Date.now();

//           if (
//             now -
//               lastAutoKeyRef.current >
//             80
//           ) {
//             lastAutoKeyRef.current =
//               now;

//             captureKeyframe();
//           }
//         }
//       },
//       [
//         autoKeyframe,
//         captureKeyframe
//       ]
//     );




//   /* =========================================================
//      PLAYBACK
//   ========================================================= */

//   useEffect(() => {
//     if (
//       !isPlaying ||
//       keyframes.length < 2
//     ) {
//       return;
//     }

//     const start =
//       performance.now() / 1000;

//     const animate = () => {
//       const now =
//         performance.now() / 1000;

//       const elapsed =
//         now - start;

//       const t =
//         elapsed % duration;

//       setCurrentTime(t);

//       applyKeyframePose(t);

//       animationRef.current =
//         requestAnimationFrame(
//           animate
//         );
//     };

//     animate();

//     return () =>
//       cancelAnimationFrame(
//         animationRef.current
//       );
//   }, [
//     isPlaying,
//     duration,
//     keyframes,
//     applyKeyframePose
//   ]);




//   /* =========================================================
//      SAVE
//   ========================================================= */

//   const handleSave = () => {
//     onSave({
//       name: motionName,
//       duration,
//       keyframes
//     });
//   };




//   /* =========================================================
//      GHOST FRAMES
//   ========================================================= */

//   const previousKeyframe =
//     keyframes
//       .filter(
//         (k) =>
//           k.time < currentTime
//       )
//       .slice(-1)[0];

//   const nextKeyframe =
//     keyframes.find(
//       (k) =>
//         k.time > currentTime
//     );




//   /* =========================================================
//      RENDER
//   ========================================================= */

//   return (
//     <div className="fixed inset-0 bg-gray-900 text-white z-50 flex flex-col">

//       {/* HEADER */}

//       <div className="bg-gray-800 border-b border-gray-700 px-4 py-3">

//         <div className="flex flex-wrap gap-2 items-center justify-between">

//           <div className="flex items-center gap-3">

//             <h2 className="font-bold text-xl">
//               Motion Editor Pro
//             </h2>

//             <input
//               value={motionName}
//               onChange={(e) =>
//                 setMotionName(
//                   e.target.value
//                 )
//               }
//               className="bg-gray-700 px-3 py-1 rounded"
//             />
//           </div>

//           <div className="flex flex-wrap gap-2">

//             {/* transform modes */}

//             <button
//               onClick={() =>
//                 setTransformMode(
//                   'translate'
//                 )
//               }
//               className={`px-3 py-1 rounded flex gap-2 items-center ${
//                 transformMode ===
//                 'translate'
//                   ? 'bg-blue-600'
//                   : 'bg-gray-700'
//               }`}
//             >
//               <Move3D size={16} />
//               Move
//             </button>

//             <button
//               onClick={() =>
//                 setTransformMode(
//                   'rotate'
//                 )
//               }
//               className={`px-3 py-1 rounded flex gap-2 items-center ${
//                 transformMode ===
//                 'rotate'
//                   ? 'bg-blue-600'
//                   : 'bg-gray-700'
//               }`}
//             >
//               <Rotate3D size={16} />
//               Rotate
//             </button>

//             <button
//               onClick={() =>
//                 setTransformMode(
//                   'scale'
//                 )
//               }
//               className={`px-3 py-1 rounded flex gap-2 items-center ${
//                 transformMode ===
//                 'scale'
//                   ? 'bg-blue-600'
//                   : 'bg-gray-700'
//               }`}
//             >
//               <Scaling size={16} />
//               Scale
//             </button>

//             {/* local/world */}

//             <button
//               onClick={() =>
//                 setTransformSpace(
//                   transformSpace ===
//                     'local'
//                     ? 'world'
//                     : 'local'
//                 )
//               }
//               className="px-3 py-1 bg-indigo-600 rounded flex gap-2 items-center"
//             >
//               <Globe size={16} />
//               {transformSpace}
//             </button>

//             {/* orbit locks */}

//             <button
//               onClick={() =>
//                 setSceneLockHorizontal(
//                   !sceneLockHorizontal
//                 )
//               }
//               className={`px-3 py-1 rounded ${
//                 sceneLockHorizontal
//                   ? 'bg-green-600'
//                   : 'bg-gray-700'
//               }`}
//             >
//               Horizontal Lock
//             </button>

//             <button
//               onClick={() =>
//                 setSceneLockVertical(
//                   !sceneLockVertical
//                 )
//               }
//               className={`px-3 py-1 rounded ${
//                 sceneLockVertical
//                   ? 'bg-green-600'
//                   : 'bg-gray-700'
//               }`}
//             >
//               Vertical Lock
//             </button>

//             {/* auto key */}

//             <button
//               onClick={() =>
//                 setAutoKeyframe(
//                   !autoKeyframe
//                 )
//               }
//               className={`px-3 py-1 rounded ${
//                 autoKeyframe
//                   ? 'bg-red-600'
//                   : 'bg-gray-700'
//               }`}
//             >
//               Auto Key
//             </button>

//             {/* onion skin */}

//             <button
//               onClick={() =>
//                 setShowGhosts(
//                   !showGhosts
//                 )
//               }
//               className={`px-3 py-1 rounded ${
//                 showGhosts
//                   ? 'bg-cyan-600'
//                   : 'bg-gray-700'
//               }`}
//             >
//               Ghosts
//             </button>

//             {/* undo redo */}

//             <button
//               onClick={undo}
//               className="px-3 py-1 bg-gray-700 rounded"
//             >
//               <Undo2 size={16} />
//             </button>

//             <button
//               onClick={redo}
//               className="px-3 py-1 bg-gray-700 rounded"
//             >
//               <Redo2 size={16} />
//             </button>

//             {/* playback */}

//             <button
//               onClick={() =>
//                 setIsPlaying(
//                   !isPlaying
//                 )
//               }
//               className={`px-3 py-1 rounded ${
//                 isPlaying
//                   ? 'bg-orange-600'
//                   : 'bg-blue-600'
//               }`}
//             >
//               {isPlaying ? (
//                 <Square size={16} />
//               ) : (
//                 <Play size={16} />
//               )}
//             </button>

//             {/* capture */}

//             <button
//               onClick={
//                 captureKeyframe
//               }
//               className="px-3 py-1 bg-yellow-600 rounded flex gap-2 items-center"
//             >
//               <Bone size={16} />
//               Keyframe
//             </button>

//             {/* save */}

//             <button
//               onClick={handleSave}
//               className="px-3 py-1 bg-green-600 rounded flex gap-2 items-center"
//             >
//               <Save size={16} />
//               Save
//             </button>

//             <button
//               onClick={onClose}
//               className="px-3 py-1 bg-gray-700 rounded"
//             >
//               Close
//             </button>
//           </div>
//         </div>

//         {/* AXIS LOCKS */}

//         <div className="flex gap-2 mt-3 flex-wrap">

//           {Object.values(
//             AXIS_LOCKS
//           ).map((lock) => (
//             <button
//               key={lock}
//               onClick={() =>
//                 setAxisLock(lock)
//               }
//               className={`px-3 py-1 rounded uppercase ${
//                 axisLock === lock
//                   ? 'bg-pink-600'
//                   : 'bg-gray-700'
//               }`}
//             >
//               {lock}
//             </button>
//           ))}

//           <select
//             value={
//               interpolationType
//             }
//             onChange={(e) =>
//               setInterpolationType(
//                 e.target.value
//               )
//             }
//             className="bg-gray-700 px-2 rounded"
//           >
//             <option value="linear">
//               Linear
//             </option>

//             <option value="smoothstep">
//               Smoothstep
//             </option>

//             <option value="constant">
//               Constant
//             </option>
//           </select>
//         </div>
//       </div>



//       {/* MAIN */}

//       <div className="flex flex-1 overflow-hidden">

//         {/* LEFT PANEL */}

//         <div className="w-64 bg-gray-800 border-r border-gray-700 overflow-auto p-3">

//           <h3 className="font-bold mb-3">
//             Bones
//           </h3>

//           <div className="space-y-2">

//             {Object.keys(
//               boneDefinitions
//             ).map((bone) => (
//               <div
//                 key={bone}
//                 className={`p-2 rounded flex items-center justify-between cursor-pointer ${
//                   selectedBone ===
//                   bone
//                     ? 'bg-blue-600'
//                     : 'bg-gray-700'
//                 }`}
//                 onClick={() =>
//                   setSelectedBone(
//                     bone
//                   )
//                 }
//               >
//                 <span>
//                   {bone}
//                 </span>

//                 <div className="flex gap-1">

//                   <button
//                     onClick={(e) => {
//                       e.stopPropagation();

//                       setHiddenBones(
//                         (
//                           prev
//                         ) => ({
//                           ...prev,
//                           [bone]:
//                             !prev[
//                               bone
//                             ]
//                         })
//                       );
//                     }}
//                   >
//                     {hiddenBones[
//                       bone
//                     ] ? (
//                       <EyeOff
//                         size={
//                           14
//                         }
//                       />
//                     ) : (
//                       <Eye
//                         size={
//                           14
//                         }
//                       />
//                     )}
//                   </button>

//                   <button
//                     onClick={(e) => {
//                       e.stopPropagation();

//                       setLockedBones(
//                         (
//                           prev
//                         ) => ({
//                           ...prev,
//                           [bone]:
//                             !prev[
//                               bone
//                             ]
//                         })
//                       );
//                     }}
//                   >
//                     {lockedBones[
//                       bone
//                     ] ? (
//                       <Lock
//                         size={
//                           14
//                         }
//                       />
//                     ) : (
//                       <Unlock
//                         size={
//                           14
//                         }
//                       />
//                     )}
//                   </button>
//                 </div>
//               </div>
//             ))}
//           </div>
//         </div>



//         {/* 3D VIEW */}

//         <div className="flex-1 relative">

//           <Canvas shadows>

//             <PerspectiveCamera
//               makeDefault
//               position={[
//                 4,
//                 3,
//                 6
//               ]}
//             />

//             <OrbitControls
//               ref={
//                 orbitControlsRef
//               }
//             />

//             <ambientLight
//               intensity={0.7}
//             />

//             <directionalLight
//               position={[
//                 5,
//                 10,
//                 5
//               ]}
//               intensity={1}
//               castShadow
//             />

//             <gridHelper
//               args={[20, 40]}
//             />

//             {/* ghost frames */}

//             {showGhosts &&
//               previousKeyframe &&
//               Object.keys(
//                 previousKeyframe.bones
//               ).map((bone) => (
//                 <GhostBone
//                   key={`prev-${bone}`}
//                   position={[
//                     previousKeyframe
//                       .bones[
//                       bone
//                     ].position.x,
//                     previousKeyframe
//                       .bones[
//                       bone
//                     ].position.y,
//                     previousKeyframe
//                       .bones[
//                       bone
//                     ].position.z
//                   ]}
//                   color="#00ffff"
//                   opacity={0.15}
//                 />
//               ))}

//             {showGhosts &&
//               nextKeyframe &&
//               Object.keys(
//                 nextKeyframe.bones
//               ).map((bone) => (
//                 <GhostBone
//                   key={`next-${bone}`}
//                   position={[
//                     nextKeyframe
//                       .bones[
//                       bone
//                     ].position.x,
//                     nextKeyframe
//                       .bones[
//                       bone
//                     ].position.y,
//                     nextKeyframe
//                       .bones[
//                       bone
//                     ].position.z
//                   ]}
//                   color="#ff00ff"
//                   opacity={0.15}
//                 />
//               ))}

//             {/* connection lines */}

//             {Object.keys(
//               boneDefinitions
//             ).map((bone) => {
//               if (
//                 bone ===
//                 'torso'
//               )
//                 return null;

//               const torso =
//                 bonesRef.current
//                   .torso;

//               const b =
//                 bonesRef.current[
//                   bone
//                 ];

//               if (
//                 !torso ||
//                 !b
//               )
//                 return null;

//               return (
//                 <Line
//                   key={bone}
//                   points={[
//                     torso.position.clone(),
//                     b.position.clone()
//                   ]}
//                   color="#888"
//                   lineWidth={2}
//                 />
//               );
//             })}

//             {/* bones */}

//             {Object.keys(
//               boneDefinitions
//             ).map((boneName) => {
//               const def =
//                 boneDefinitions[
//                   boneName
//                 ];

//               return (
//                 <TransformableBone
//                   key={
//                     boneName
//                   }
//                   bone={
//                     boneName
//                   }
//                   position={
//                     def.position
//                   }
//                   rotation={
//                     def.rotation
//                   }
//                   selected={
//                     selectedBone ===
//                     boneName
//                   }
//                   onSelect={
//                     setSelectedBone
//                   }
//                   onUpdate={(
//                     pos,
//                     rot,
//                     auto
//                   ) =>
//                     updateBone(
//                       boneName,
//                       pos,
//                       rot,
//                       auto
//                     )
//                   }
//                   color={
//                     def.color
//                   }
//                   transformMode={
//                     transformMode
//                   }
//                   transformSpace={
//                     transformSpace
//                   }
//                   axisLock={
//                     axisLock
//                   }
//                   autoKeyframe={
//                     autoKeyframe
//                   }
//                   orbitControlsRef={
//                     orbitControlsRef
//                   }
//                   hidden={
//                     hiddenBones[
//                       boneName
//                     ]
//                   }
//                   locked={
//                     lockedBones[
//                       boneName
//                     ]
//                   }
//                   sceneLockHorizontal={
//                     sceneLockHorizontal
//                   }
//                   sceneLockVertical={
//                     sceneLockVertical
//                   }
//                   boneRef={(
//                     obj
//                   ) => {
//                     bonesRef.current[
//                       boneName
//                     ] = obj;
//                   }}
//                 />
//               );
//             })}
//           </Canvas>

//           {/* STATUS */}

//           <div className="absolute bottom-4 left-4 bg-black/70 px-3 py-2 rounded text-sm">

//             <div>
//               Time:{' '}
//               {currentTime.toFixed(
//                 2
//               )}
//               s
//             </div>

//             <div>
//               Selected:{' '}
//               {selectedBone}
//             </div>

//             <div>
//               Keys:{' '}
//               {keyframes.length}
//             </div>

//           </div>
//         </div>
//       </div>



//       {/* TIMELINE */}

//       <Timeline
//         duration={duration}
//         currentTime={currentTime}
//         keyframes={keyframes}
//         onTimeChange={(time) => {
//           setCurrentTime(time);

//           if (!isPlaying) {
//             applyKeyframePose(
//               time
//             );
//           }
//         }}
//         onKeyframeAdd={
//           captureKeyframe
//         }
//         onKeyframeDelete={(
//           time
//         ) => {
//           setKeyframes(
//             (prev) =>
//               prev.filter(
//                 (k) =>
//                   Math.abs(
//                     k.time -
//                       time
//                   ) > 0.02
//               )
//           );
//         }}
//         onDurationChange={
//           setDuration
//         }
//       />
//     </div>
//   );
// }




// // // client/src/components/MotionEditor/MotionEditor.jsx

// // import React, {
// //   useState,
// //   useRef,
// //   useEffect,
// //   useCallback,
// //   useMemo
// // } from 'react';

// // import { Canvas } from '@react-three/fiber';

// // import {
// //   OrbitControls,
// //   TransformControls,
// //   PerspectiveCamera,
// //   Line
// // } from '@react-three/drei';

// // import * as THREE from 'three';

// // import { Timeline } from '../AnimationTimeline/Timeline';

// // import {
// //   Save,
// //   Camera,
// //   Play,
// //   Square,
// //   RotateCcw,
// //   Bone,
// //   Move3D,
// //   Rotate3D,
// //   Scaling,
// //   Undo2,
// //   Redo2,
// //   Eye,
// //   EyeOff,
// //   Lock,
// //   Unlock
// // } from 'lucide-react';



// // /* =========================================================
// //    INTERPOLATION
// // ========================================================= */

// // function interpolate(a, b, t, type = 'linear') {
// //   switch (type) {
// //     case 'constant':
// //       return t < 1 ? a : b;

// //     case 'smoothstep':
// //       t = t * t * (3 - 2 * t);
// //       return a + (b - a) * t;

// //     case 'bezier':
// //       t = t * t * (3 - 2 * t);
// //       return a + (b - a) * t;

// //     default:
// //       return a + (b - a) * t;
// //   }
// // }



// // /* =========================================================
// //    GHOST BONE
// // ========================================================= */

// // function GhostBone({ position, color }) {
// //   return (
// //     <mesh position={position}>
// //       <sphereGeometry args={[0.12, 16, 16]} />

// //       <meshStandardMaterial
// //         color={color}
// //         transparent
// //         opacity={0.2}
// //       />
// //     </mesh>
// //   );
// // }



// // /* =========================================================
// //    TRANSFORMABLE BONE
// // ========================================================= */

// // function TransformableBone({
// //   bone,
// //   position,
// //   rotation,
// //   selected,
// //   onSelect,
// //   onUpdate,
// //   color,
// //   boneRef,

// //   mode,
// //   space,
// //   axisLock,
// //   locked,
// //   autoKeyframe,
// //   captureKeyframe,
// //   isPlaying
// // }) {
// //   const groupRef = useRef();

// //   const controlsRef = useRef();

// //   const [hovered, setHovered] =
// //     useState(false);

// //   /* =========================================================
// //      INIT
// //   ========================================================= */

// //   useEffect(() => {
// //     if (!groupRef.current) return;

// //     groupRef.current.position.set(
// //       position[0],
// //       position[1],
// //       position[2]
// //     );

// //     groupRef.current.rotation.set(
// //       rotation[0],
// //       rotation[1],
// //       rotation[2]
// //     );

// //     boneRef?.(groupRef.current);
// //   }, []);




// //   /* =========================================================
// //      TRANSFORM EVENTS
// //   ========================================================= */

// //   useEffect(() => {
// //     const controls = controlsRef.current;

// //     if (!controls) return;

// //     const handleChange = () => {
// //       if (!groupRef.current) return;

// //       onUpdate?.(
// //         groupRef.current.position.clone(),
// //         groupRef.current.rotation.clone()
// //       );

// //       if (autoKeyframe) {
// //         captureKeyframe?.();
// //       }
// //     };

// //     controls.addEventListener(
// //       'objectChange',
// //       handleChange
// //     );

// //     return () => {
// //       controls.removeEventListener(
// //         'objectChange',
// //         handleChange
// //       );
// //     };
// //   }, [
// //     onUpdate,
// //     autoKeyframe,
// //     captureKeyframe
// //   ]);




// //   return (
// //     <>
// //       <group
// //         ref={groupRef}
// //         onClick={(e) => {
// //           e.stopPropagation();

// //           onSelect?.(bone);
// //         }}
// //       >
// //         <mesh
// //           castShadow
// //           receiveShadow
// //           onPointerOver={() =>
// //             setHovered(true)
// //           }
// //           onPointerOut={() =>
// //             setHovered(false)
// //           }
// //         >
// //           <sphereGeometry
// //             args={[0.2, 32, 32]}
// //           />

// //           <meshStandardMaterial
// //             color={
// //               selected
// //                 ? '#ff6666'
// //                 : hovered
// //                 ? '#ffff66'
// //                 : color
// //             }
// //             emissive={
// //               selected
// //                 ? '#550000'
// //                 : '#000000'
// //             }
// //             emissiveIntensity={0.5}
// //           />
// //         </mesh>
// //       </group>



// //       {selected &&
// //         groupRef.current && (
// //           <TransformControls
// //             ref={controlsRef}
// //             object={groupRef.current}
// //             mode={mode}
// //             space={space}
// //             enabled={
// //               !locked && !isPlaying
// //             }
// //             showX={axisLock.includes('X')}
// //             showY={axisLock.includes('Y')}
// //             showZ={axisLock.includes('Z')}
// //           />
// //         )}
// //     </>
// //   );
// // }



// // /* =========================================================
// //    MAIN EDITOR
// // ========================================================= */

// // export function MotionEditor({
// //   motion,
// //   onSave,
// //   onClose
// // }) {
// //   const [selectedBone, setSelectedBone] =
// //     useState(null);

// //   const [keyframes, setKeyframes] =
// //     useState([]);

// //   const [currentTime, setCurrentTime] =
// //     useState(0);

// //   const [isPlaying, setIsPlaying] =
// //     useState(false);

// //   const [duration, setDuration] =
// //     useState(3);

// //   const [motionName, setMotionName] =
// //     useState(
// //       motion?.name || 'New Motion'
// //     );



// //   /* =========================================================
// //      NEW EDITOR STATES
// //   ========================================================= */

// //   const [transformMode, setTransformMode] =
// //     useState('translate');

// //   const [transformSpace, setTransformSpace] =
// //     useState('local');

// //   const [axisLock, setAxisLock] =
// //     useState('XYZ');

// //   const [autoKeyframe, setAutoKeyframe] =
// //     useState(true);

// //   const [interpolationType,
// //     setInterpolationType] =
// //     useState('linear');

// //   const [hiddenBones, setHiddenBones] =
// //     useState({});

// //   const [lockedBones, setLockedBones] =
// //     useState({});

// //   const [soloBone, setSoloBone] =
// //     useState(null);

// //   const [undoStack, setUndoStack] =
// //     useState([]);

// //   const [redoStack, setRedoStack] =
// //     useState([]);

// //   const [showHierarchy,
// //     setShowHierarchy] =
// //     useState(true);



// //   const animationRef = useRef();

// //   const bonesRef = useRef({});



// //   /* =========================================================
// //      BONE DEFINITIONS
// //   ========================================================= */

// //   const boneDefinitions = useMemo(
// //     () => ({
// //       torso: {
// //         position: [0, 1, 0],
// //         rotation: [0, 0, 0],
// //         color: '#ffaa44'
// //       },

// //       head: {
// //         position: [0, 1.6, 0],
// //         rotation: [0, 0, 0],
// //         color: '#ffcc88'
// //       },

// //       leftArm: {
// //         position: [-0.7, 1.2, 0],
// //         rotation: [0, 0, 0],
// //         color: '#44aaff'
// //       },

// //       rightArm: {
// //         position: [0.7, 1.2, 0],
// //         rotation: [0, 0, 0],
// //         color: '#44ffaa'
// //       },

// //       leftLeg: {
// //         position: [-0.3, 0, 0],
// //         rotation: [0, 0, 0],
// //         color: '#ff44aa'
// //       },

// //       rightLeg: {
// //         position: [0.3, 0, 0],
// //         rotation: [0, 0, 0],
// //         color: '#ffaa00'
// //       }
// //     }),
// //     []
// //   );



// //   /* =========================================================
// //      SERIALIZE
// //   ========================================================= */

// //   const serializeBones =
// //     useCallback(() => {
// //       const out = {};

// //       Object.keys(
// //         bonesRef.current
// //       ).forEach((boneName) => {
// //         const bone =
// //           bonesRef.current[boneName];

// //         if (!bone) return;

// //         out[boneName] = {
// //           position: {
// //             x: bone.position.x,
// //             y: bone.position.y,
// //             z: bone.position.z
// //           },

// //           rotation: {
// //             x: bone.rotation.x,
// //             y: bone.rotation.y,
// //             z: bone.rotation.z
// //           }
// //         };
// //       });

// //       return out;
// //     }, []);




// //   /* =========================================================
// //      HISTORY
// //   ========================================================= */

// //   const pushHistory =
// //     useCallback(() => {
// //       const snapshot =
// //         serializeBones();

// //       setUndoStack((prev) => [
// //         ...prev,
// //         JSON.stringify(snapshot)
// //       ]);

// //       setRedoStack([]);
// //     }, [serializeBones]);



// //   const restoreSnapshot =
// //     useCallback((snapshot) => {
// //       Object.entries(snapshot).forEach(
// //         ([boneName, data]) => {
// //           const bone =
// //             bonesRef.current[boneName];

// //           if (!bone) return;

// //           bone.position.set(
// //             data.position.x,
// //             data.position.y,
// //             data.position.z
// //           );

// //           bone.rotation.set(
// //             data.rotation.x,
// //             data.rotation.y,
// //             data.rotation.z
// //           );
// //         }
// //       );
// //     }, []);




// //   const undo = () => {
// //     if (undoStack.length === 0)
// //       return;

// //     const latest =
// //       undoStack[
// //         undoStack.length - 1
// //       ];

// //     const current = serializeBones();

// //     setRedoStack((r) => [
// //       ...r,
// //       JSON.stringify(current)
// //     ]);

// //     restoreSnapshot(
// //       JSON.parse(latest)
// //     );

// //     setUndoStack((u) =>
// //       u.slice(0, -1)
// //     );
// //   };



// //   const redo = () => {
// //     if (redoStack.length === 0)
// //       return;

// //     const latest =
// //       redoStack[
// //         redoStack.length - 1
// //       ];

// //     pushHistory();

// //     restoreSnapshot(
// //       JSON.parse(latest)
// //     );

// //     setRedoStack((r) =>
// //       r.slice(0, -1)
// //     );
// //   };




// //   /* =========================================================
// //      CAPTURE KEYFRAME
// //   ========================================================= */

// //   const captureKeyframe =
// //     useCallback(() => {
// //       const newKeyframe = {
// //         time: currentTime,
// //         interpolation:
// //           interpolationType,
// //         bones: serializeBones()
// //       };

// //       setKeyframes((prev) => {
// //         const existing =
// //           prev.findIndex(
// //             (kf) =>
// //               Math.abs(
// //                 kf.time -
// //                   currentTime
// //               ) < 0.05
// //           );

// //         let updated = [...prev];

// //         if (existing !== -1) {
// //           updated[existing] =
// //             newKeyframe;
// //         } else {
// //           updated.push(newKeyframe);
// //         }

// //         updated.sort(
// //           (a, b) =>
// //             a.time - b.time
// //         );

// //         return updated;
// //       });
// //     }, [
// //       currentTime,
// //       interpolationType,
// //       serializeBones
// //     ]);




// //   /* =========================================================
// //      APPLY KEYFRAME
// //   ========================================================= */

// //   const applyKeyframePose =
// //     useCallback(
// //       (time) => {
// //         if (
// //           keyframes.length === 0
// //         )
// //           return;

// //         let prevKf =
// //           keyframes[0];

// //         let nextKf =
// //           keyframes[
// //             keyframes.length - 1
// //           ];

// //         for (
// //           let i = 0;
// //           i < keyframes.length;
// //           i++
// //         ) {
// //           if (
// //             keyframes[i].time <=
// //             time
// //           ) {
// //             prevKf =
// //               keyframes[i];
// //           }

// //           if (
// //             keyframes[i].time >=
// //             time
// //           ) {
// //             nextKf =
// //               keyframes[i];

// //             break;
// //           }
// //         }

// //         let t = 0;

// //         if (
// //           prevKf.time !==
// //           nextKf.time
// //         ) {
// //           t =
// //             (time -
// //               prevKf.time) /
// //             (nextKf.time -
// //               prevKf.time);
// //         }

// //         Object.keys(
// //           bonesRef.current
// //         ).forEach((boneName) => {
// //           const bone =
// //             bonesRef.current[
// //               boneName
// //             ];

// //           if (!bone) return;

// //           const prevBone =
// //             prevKf.bones[
// //               boneName
// //             ];

// //           const nextBone =
// //             nextKf.bones[
// //               boneName
// //             ];

// //           if (
// //             !prevBone ||
// //             !nextBone
// //           )
// //             return;

// //           bone.position.x =
// //             interpolate(
// //               prevBone.position.x,
// //               nextBone.position.x,
// //               t,
// //               interpolationType
// //             );

// //           bone.position.y =
// //             interpolate(
// //               prevBone.position.y,
// //               nextBone.position.y,
// //               t,
// //               interpolationType
// //             );

// //           bone.position.z =
// //             interpolate(
// //               prevBone.position.z,
// //               nextBone.position.z,
// //               t,
// //               interpolationType
// //             );

// //           bone.rotation.x =
// //             interpolate(
// //               prevBone.rotation.x,
// //               nextBone.rotation.x,
// //               t,
// //               interpolationType
// //             );

// //           bone.rotation.y =
// //             interpolate(
// //               prevBone.rotation.y,
// //               nextBone.rotation.y,
// //               t,
// //               interpolationType
// //             );

// //           bone.rotation.z =
// //             interpolate(
// //               prevBone.rotation.z,
// //               nextBone.rotation.z,
// //               t,
// //               interpolationType
// //             );
// //         });
// //       },
// //       [
// //         keyframes,
// //         interpolationType
// //       ]
// //     );




// //   /* =========================================================
// //      UPDATE BONE
// //   ========================================================= */

// //   const updateBone =
// //     useCallback(
// //       (
// //         boneName,
// //         position,
// //         rotation
// //       ) => {
// //         const bone =
// //           bonesRef.current[
// //             boneName
// //           ];

// //         if (!bone) return;

// //         pushHistory();

// //         bone.position.copy(
// //           position
// //         );

// //         bone.rotation.copy(
// //           rotation
// //         );
// //       },
// //       [pushHistory]
// //     );




// //   /* =========================================================
// //      PLAYBACK
// //   ========================================================= */

// //   useEffect(() => {
// //     if (
// //       !isPlaying ||
// //       keyframes.length < 2
// //     )
// //       return;

// //     const start =
// //       performance.now() / 1000;

// //     const animate = () => {
// //       const now =
// //         performance.now() /
// //         1000;

// //       const elapsed =
// //         now - start;

// //       const animTime =
// //         elapsed % duration;

// //       setCurrentTime(animTime);

// //       applyKeyframePose(
// //         animTime
// //       );

// //       animationRef.current =
// //         requestAnimationFrame(
// //           animate
// //         );
// //     };

// //     animate();

// //     return () =>
// //       cancelAnimationFrame(
// //         animationRef.current
// //       );
// //   }, [
// //     isPlaying,
// //     duration,
// //     keyframes,
// //     applyKeyframePose
// //   ]);




// //   /* =========================================================
// //      RESET
// //   ========================================================= */

// //   const resetPose = () => {
// //     Object.keys(
// //       boneDefinitions
// //     ).forEach((boneName) => {
// //       const bone =
// //         bonesRef.current[
// //           boneName
// //         ];

// //       const def =
// //         boneDefinitions[
// //           boneName
// //         ];

// //       if (!bone || !def)
// //         return;

// //       bone.position.set(
// //         def.position[0],
// //         def.position[1],
// //         def.position[2]
// //       );

// //       bone.rotation.set(
// //         def.rotation[0],
// //         def.rotation[1],
// //         def.rotation[2]
// //       );
// //     });
// //   };




// //   /* =========================================================
// //      SAVE
// //   ========================================================= */

// //   const handleSave = () => {
// //     onSave({
// //       name: motionName,
// //       duration,
// //       keyframes
// //     });
// //   };




// //   /* =========================================================
// //      RENDER BONE
// //   ========================================================= */

// //   const renderBone = (
// //     boneName
// //   ) => {
// //     if (
// //       hiddenBones[boneName]
// //     )
// //       return null;

// //     if (
// //       soloBone &&
// //       soloBone !== boneName
// //     )
// //       return null;

// //     const def =
// //       boneDefinitions[
// //         boneName
// //       ];

// //     return (
// //       <TransformableBone
// //         key={boneName}
// //         bone={boneName}
// //         position={def.position}
// //         rotation={def.rotation}
// //         selected={
// //           selectedBone ===
// //           boneName
// //         }
// //         onSelect={
// //           setSelectedBone
// //         }
// //         color={def.color}
// //         onUpdate={(
// //           pos,
// //           rot
// //         ) =>
// //           updateBone(
// //             boneName,
// //             pos,
// //             rot
// //           )
// //         }
// //         boneRef={(obj) => {
// //           bonesRef.current[
// //             boneName
// //           ] = obj;
// //         }}

// //         mode={
// //           transformMode
// //         }

// //         space={
// //           transformSpace
// //         }

// //         axisLock={axisLock}

// //         locked={
// //           lockedBones[
// //             boneName
// //           ]
// //         }

// //         autoKeyframe={
// //           autoKeyframe
// //         }

// //         captureKeyframe={
// //           captureKeyframe
// //         }

// //         isPlaying={
// //           isPlaying
// //         }
// //       />
// //     );
// //   };



// //   /* =========================================================
// //      GHOST FRAMES
// //   ========================================================= */

// //   const prevKf = keyframes.find(
// //     (kf) =>
// //       kf.time <
// //       currentTime
// //   );

// //   const nextKf = keyframes.find(
// //     (kf) =>
// //       kf.time >
// //       currentTime
// //   );



// //   /* =========================================================
// //      UI
// //   ========================================================= */

// //   return (
// //     <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col text-white">

// //       {/* =====================================================
// //           HEADER
// //       ===================================================== */}

// //       <div className="bg-gray-800 border-b border-gray-700 p-3 flex flex-wrap gap-2 items-center">

// //         <input
// //           value={motionName}
// //           onChange={(e) =>
// //             setMotionName(
// //               e.target.value
// //             )
// //           }
// //           className="bg-gray-700 px-3 py-1 rounded"
// //         />



// //         {/* TRANSFORM MODES */}

// //         <button
// //           onClick={() =>
// //             setTransformMode(
// //               'translate'
// //             )
// //           }
// //           className={`px-2 py-1 rounded ${
// //             transformMode ===
// //             'translate'
// //               ? 'bg-blue-600'
// //               : 'bg-gray-700'
// //           }`}
// //         >
// //           <Move3D size={16} />
// //         </button>

// //         <button
// //           onClick={() =>
// //             setTransformMode(
// //               'rotate'
// //             )
// //           }
// //           className={`px-2 py-1 rounded ${
// //             transformMode ===
// //             'rotate'
// //               ? 'bg-blue-600'
// //               : 'bg-gray-700'
// //           }`}
// //         >
// //           <Rotate3D size={16} />
// //         </button>

// //         <button
// //           onClick={() =>
// //             setTransformMode(
// //               'scale'
// //             )
// //           }
// //           className={`px-2 py-1 rounded ${
// //             transformMode ===
// //             'scale'
// //               ? 'bg-blue-600'
// //               : 'bg-gray-700'
// //           }`}
// //         >
// //           <Scaling size={16} />
// //         </button>



// //         {/* SPACE */}

// //         <button
// //           onClick={() =>
// //             setTransformSpace(
// //               'local'
// //             )
// //           }
// //           className={`px-2 py-1 rounded ${
// //             transformSpace ===
// //             'local'
// //               ? 'bg-green-600'
// //               : 'bg-gray-700'
// //           }`}
// //         >
// //           Local
// //         </button>

// //         <button
// //           onClick={() =>
// //             setTransformSpace(
// //               'world'
// //             )
// //           }
// //           className={`px-2 py-1 rounded ${
// //             transformSpace ===
// //             'world'
// //               ? 'bg-green-600'
// //               : 'bg-gray-700'
// //           }`}
// //         >
// //           World
// //         </button>



// //         {/* AXIS LOCK */}

// //         {[
// //           'X',
// //           'Y',
// //           'Z',
// //           'XY',
// //           'XZ',
// //           'YZ',
// //           'XYZ'
// //         ].map((axis) => (
// //           <button
// //             key={axis}
// //             onClick={() =>
// //               setAxisLock(axis)
// //             }
// //             className={`px-2 py-1 rounded ${
// //               axisLock === axis
// //                 ? 'bg-orange-600'
// //                 : 'bg-gray-700'
// //             }`}
// //           >
// //             {axis}
// //           </button>
// //         ))}



// //         {/* AUTOKEY */}

// //         <button
// //           onClick={() =>
// //             setAutoKeyframe(
// //               !autoKeyframe
// //             )
// //           }
// //           className={`px-2 py-1 rounded ${
// //             autoKeyframe
// //               ? 'bg-red-600'
// //               : 'bg-gray-700'
// //           }`}
// //         >
// //           <Camera size={16} />
// //         </button>



// //         {/* INTERPOLATION */}

// //         <select
// //           value={
// //             interpolationType
// //           }
// //           onChange={(e) =>
// //             setInterpolationType(
// //               e.target.value
// //             )
// //           }
// //           className="bg-gray-700 px-2 py-1 rounded"
// //         >
// //           <option value="linear">
// //             Linear
// //           </option>

// //           <option value="smoothstep">
// //             Smooth
// //           </option>

// //           <option value="bezier">
// //             Bezier
// //           </option>

// //           <option value="constant">
// //             Constant
// //           </option>
// //         </select>



// //         {/* UNDO REDO */}

// //         <button
// //           onClick={undo}
// //           className="px-2 py-1 bg-gray-700 rounded"
// //         >
// //           <Undo2 size={16} />
// //         </button>

// //         <button
// //           onClick={redo}
// //           className="px-2 py-1 bg-gray-700 rounded"
// //         >
// //           <Redo2 size={16} />
// //         </button>



// //         {/* PLAY */}

// //         <button
// //           onClick={() =>
// //             setIsPlaying(
// //               !isPlaying
// //             )
// //           }
// //           className={`px-3 py-1 rounded ${
// //             isPlaying
// //               ? 'bg-orange-600'
// //               : 'bg-blue-600'
// //           }`}
// //         >
// //           {isPlaying ? (
// //             <Square size={16} />
// //           ) : (
// //             <Play size={16} />
// //           )}
// //         </button>



// //         {/* CAPTURE */}

// //         <button
// //           onClick={
// //             captureKeyframe
// //           }
// //           className="px-3 py-1 bg-yellow-600 rounded"
// //         >
// //           <Bone size={16} />
// //         </button>



// //         {/* RESET */}

// //         <button
// //           onClick={resetPose}
// //           className="px-3 py-1 bg-purple-600 rounded"
// //         >
// //           <RotateCcw size={16} />
// //         </button>



// //         {/* SAVE */}

// //         <button
// //           onClick={handleSave}
// //           className="px-3 py-1 bg-green-600 rounded flex items-center gap-2"
// //         >
// //           <Save size={16} />
// //           Save
// //         </button>



// //         {/* CLOSE */}

// //         <button
// //           onClick={onClose}
// //           className="px-3 py-1 bg-gray-700 rounded"
// //         >
// //           Close
// //         </button>
// //       </div>



// //       {/* =====================================================
// //           BODY
// //       ===================================================== */}

// //       <div className="flex flex-1 overflow-hidden">

// //         {/* =====================================================
// //             HIERARCHY PANEL
// //         ===================================================== */}

// //         {showHierarchy && (
// //           <div className="w-64 bg-gray-800 border-r border-gray-700 p-3 overflow-auto">

// //             <h2 className="font-bold mb-3">
// //               Bones
// //             </h2>

// //             {Object.keys(
// //               boneDefinitions
// //             ).map((boneName) => (
// //               <div
// //                 key={boneName}
// //                 className={`flex items-center justify-between px-2 py-1 rounded mb-1 cursor-pointer ${
// //                   selectedBone ===
// //                   boneName
// //                     ? 'bg-blue-700'
// //                     : 'bg-gray-700'
// //                 }`}
// //                 onClick={() =>
// //                   setSelectedBone(
// //                     boneName
// //                   )
// //                 }
// //               >
// //                 <span>
// //                   {boneName}
// //                 </span>

// //                 <div className="flex gap-1">

// //                   <button
// //                     onClick={(e) => {
// //                       e.stopPropagation();

// //                       setHiddenBones(
// //                         (
// //                           prev
// //                         ) => ({
// //                           ...prev,
// //                           [boneName]:
// //                             !prev[
// //                               boneName
// //                             ]
// //                         })
// //                       );
// //                     }}
// //                   >
// //                     {hiddenBones[
// //                       boneName
// //                     ] ? (
// //                       <EyeOff
// //                         size={14}
// //                       />
// //                     ) : (
// //                       <Eye
// //                         size={14}
// //                       />
// //                     )}
// //                   </button>

// //                   <button
// //                     onClick={(e) => {
// //                       e.stopPropagation();

// //                       setLockedBones(
// //                         (
// //                           prev
// //                         ) => ({
// //                           ...prev,
// //                           [boneName]:
// //                             !prev[
// //                               boneName
// //                             ]
// //                         })
// //                       );
// //                     }}
// //                   >
// //                     {lockedBones[
// //                       boneName
// //                     ] ? (
// //                       <Lock
// //                         size={14}
// //                       />
// //                     ) : (
// //                       <Unlock
// //                         size={14}
// //                       />
// //                     )}
// //                   </button>

// //                 </div>
// //               </div>
// //             ))}
// //           </div>
// //         )}



// //         {/* =====================================================
// //             VIEWPORT
// //         ===================================================== */}

// //         <div className="flex-1 relative">

// //           <Canvas shadows>

// //             <PerspectiveCamera
// //               makeDefault
// //               position={[4, 3, 6]}
// //             />

// //             <OrbitControls />

// //             <ambientLight
// //               intensity={0.7}
// //             />

// //             <directionalLight
// //               position={[5, 10, 7]}
// //               intensity={1}
// //               castShadow
// //             />

// //             <gridHelper
// //               args={[10, 20]}
// //             />



// //             {/* CONNECTIONS */}

// //             {Object.keys(
// //               boneDefinitions
// //             ).map((boneName) => {
// //               if (
// //                 boneName ===
// //                 'torso'
// //               )
// //                 return null;

// //               const torso =
// //                 bonesRef.current
// //                   .torso;

// //               const bone =
// //                 bonesRef.current[
// //                   boneName
// //                 ];

// //               if (
// //                 !torso ||
// //                 !bone
// //               )
// //                 return null;

// //               return (
// //                 <Line
// //                   key={`line-${boneName}`}
// //                   points={[
// //                     torso.position.clone(),
// //                     bone.position.clone()
// //                   ]}
// //                   color="#888"
// //                   lineWidth={2}
// //                 />
// //               );
// //             })}



// //             {/* GHOSTS */}

// //             {prevKf &&
// //               Object.entries(
// //                 prevKf.bones
// //               ).map(
// //                 ([
// //                   boneName,
// //                   data
// //                 ]) => (
// //                   <GhostBone
// //                     key={`prev-${boneName}`}
// //                     position={[
// //                       data.position.x,
// //                       data.position.y,
// //                       data.position.z
// //                     ]}
// //                     color="#00ffff"
// //                   />
// //                 )
// //               )}

// //             {nextKf &&
// //               Object.entries(
// //                 nextKf.bones
// //               ).map(
// //                 ([
// //                   boneName,
// //                   data
// //                 ]) => (
// //                   <GhostBone
// //                     key={`next-${boneName}`}
// //                     position={[
// //                       data.position.x,
// //                       data.position.y,
// //                       data.position.z
// //                     ]}
// //                     color="#ff00ff"
// //                   />
// //                 )
// //               )}



// //             {/* BONES */}

// //             {Object.keys(
// //               boneDefinitions
// //             ).map(renderBone)}

// //           </Canvas>
// //         </div>
// //       </div>



// //       {/* =====================================================
// //           TIMELINE
// //       ===================================================== */}

// //       <Timeline
// //         duration={duration}
// //         currentTime={
// //           currentTime
// //         }
// //         keyframes={keyframes}
// //         onTimeChange={(time) => {
// //           setCurrentTime(time);

// //           if (!isPlaying) {
// //             applyKeyframePose(
// //               time
// //             );
// //           }
// //         }}
// //         onKeyframeAdd={
// //           captureKeyframe
// //         }
// //         onDurationChange={
// //           setDuration
// //         }
// //       />
// //     </div>
// //   );
// // }