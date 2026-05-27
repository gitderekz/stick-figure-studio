import React, { useState, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { StickFigureAdvanced } from './StickFigureAdvanced';
import { useAnimationStore } from '../stores/animationStore';
import { Play, Square, Plus, Trash2, Copy, Move, RotateCw, Maximize, Save, Download } from 'lucide-react';
import axios from 'axios';
import { CHARACTER_TYPES } from '../constants/characterTypes';
import { StickFigure } from './StickFigure';

function CharacterInstance({ character, onSelect, isSelected, onUpdate, onRemove, characterType }) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, z: 0 });
  
  const handleDragStart = (e) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX, z: e.clientY });
  };
  
  const handleDragMove = (e) => {
    if (!isDragging) return;
    const deltaX = (e.clientX - dragStart.x) * 0.01;
    const deltaZ = (e.clientY - dragStart.z) * 0.01;
    onUpdate({
      ...character,
      position: [character.position[0] + deltaX, character.position[1], character.position[2] + deltaZ]
    });
    setDragStart({ x: e.clientX, z: e.clientY });
  };
  
  const handleDragEnd = () => {
    setIsDragging(false);
  };
  
  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleDragMove);
      window.addEventListener('mouseup', handleDragEnd);
      return () => {
        window.removeEventListener('mousemove', handleDragMove);
        window.removeEventListener('mouseup', handleDragEnd);
      };
    }
  }, [isDragging, dragStart]);
  
  return (
    <group position={character.position}>
      {/* Selection ring */}
      <mesh onClick={() => onSelect(character.id)} position={[0, -0.8, 0]}>
        <ringGeometry args={[0.6, 0.8, 32]} />
        <meshStandardMaterial color={isSelected ? '#ff4444' : '#44ff44'} transparent opacity={0.5} side={2} />
      </mesh>
      
      {/* <StickFigureAdvanced
        motion={character.motion}
        isPlaying={character.isPlaying}
        color={character.color}
        scale={character.scale}
      /> */}
      <StickFigure
        motion={character.motion}
        isPlaying={character.isPlaying}
        color={character.color}
        scale={character.scale}
        characterType={characterType}
      />
      
      {/* Name tag */}
      <group position={[0, 1.5, 0]}>
        <mesh>
          <planeGeometry args={[1.2, 0.3]} />
          <meshStandardMaterial color="#000000" transparent opacity={0.6} />
        </mesh>
        <Text position={[0, 0, 0.01]} fontSize={0.15} color="#ffffff" anchorX="center" anchorY="middle">
          {character.name}
        </Text>
      </group>
    </group>
  );
}

// Simple text component for name tags
function Text({ children, fontSize, color = '#ffffff', anchorX, anchorY, position }) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  canvas.width = 512;
  canvas.height = 128;
  context.fillStyle = color;
  context.font = `${fontSize * 450}px Arial`;
  context.fillText(children, 10, 50);
  
  const texture = new THREE.CanvasTexture(canvas);
  
  return (
    <mesh position={position}>
      <planeGeometry args={[1, 0.3]} />
      <meshBasicMaterial map={texture} transparent />
    </mesh>
  );
}

export function SceneManager() {
  const [characters, setCharacters] = useState([
    {
      id: 1,
      name: 'Yellow',
      position: [-2, 0, 0],
      motion: null,
      isPlaying: true,
      color: '#ffaa44',
      scale: 1
    },
    {
      id: 2,
      name: 'Red',
      position: [2, 0, 0],
      motion: null,
      isPlaying: true,
      color: '#ff4444',
      scale: 1
    }
  ]);
  const [selectedCharacter, setSelectedCharacter] = useState(null);
  const [availableMotions, setAvailableMotions] = useState([]);
  const [loading, setLoading] = useState(true);
  const { currentMotion } = useAnimationStore();
  // In SceneManager component, add characterType state and pass it
    const [characterType, setCharacterType] = useState(() => {
        const saved = localStorage.getItem('preferredCharacterType');
        return saved || CHARACTER_TYPES.ADVANCED;
    });

  useEffect(() => {
    fetchMotions();
  }, []);
  
  const fetchMotions = async () => {
    try {
      const response = await axios.get('/motions/prebuilt');
      setAvailableMotions(response.data);
      setLoading(false);
    } catch (error) {
      console.error('Failed to fetch motions:', error);
      setLoading(false);
    }
  };
  
  const addCharacter = () => {
    const newId = Math.max(...characters.map(c => c.id), 0) + 1;
    const colors = ['#ffaa44', '#44ffaa', '#aa44ff', '#ff44aa', '#44aaff', '#aaff44'];
    setCharacters([...characters, {
      id: newId,
      name: `Character ${newId}`,
      position: [0, 0, characters.length * 1.5],
      motion: currentMotion,
      isPlaying: true,
      color: colors[characters.length % colors.length],
      scale: 1
    }]);
    setSelectedCharacter(newId);
  };
  
  const removeCharacter = (id) => {
    if (characters.length <= 1) {
      alert('Cannot remove the last character');
      return;
    }
    setCharacters(characters.filter(c => c.id !== id));
    if (selectedCharacter === id) setSelectedCharacter(null);
  };
  
  const duplicateCharacter = (id) => {
    const character = characters.find(c => c.id === id);
    if (character) {
      const newId = Math.max(...characters.map(c => c.id), 0) + 1;
      setCharacters([...characters, {
        ...character,
        id: newId,
        name: `${character.name} Copy`,
        position: [character.position[0] + 1, character.position[1], character.position[2] + 1]
      }]);
    }
  };
  
  const updateCharacter = (updatedChar) => {
    setCharacters(characters.map(c => c.id === updatedChar.id ? updatedChar : c));
  };
  
  const applyMotionToSelected = (motion) => {
    if (selectedCharacter) {
      updateCharacter({
        ...characters.find(c => c.id === selectedCharacter),
        motion: motion
      });
    }
  };
  
  const toggleAllPlayback = () => {
    const allPlaying = characters.every(c => c.isPlaying);
    setCharacters(characters.map(c => ({ ...c, isPlaying: !allPlaying })));
  };
  
  const exportScene = async () => {
    alert('Scene export feature coming soon!');
  };
  
  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }
  
  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-3 flex justify-between items-center">
        <div className="flex bg-gray-200 dark:bg-gray-700 rounded-lg p-1">
        <button
            onClick={() => setCharacterType(CHARACTER_TYPES.CLASSIC)}
            className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-500 text-white' : ''}`}
        >
            Classic
        </button>
        <button
            onClick={() => setCharacterType(CHARACTER_TYPES.ADVANCED)}
            className={`px-2 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-500 text-white' : ''}`}
        >
            Advanced
        </button>
        </div>
        <div className="flex space-x-2">
          <button
            onClick={addCharacter}
            className="px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg flex items-center space-x-2"
          >
            <Plus size={16} />
            <span>Add Character</span>
          </button>
          <button
            onClick={toggleAllPlayback}
            className="px-3 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg flex items-center space-x-2"
          >
            {characters.every(c => c.isPlaying) ? <Square size={16} /> : <Play size={16} />}
            <span>{characters.every(c => c.isPlaying) ? 'Stop All' : 'Play All'}</span>
          </button>
          <button
            onClick={exportScene}
            className="px-3 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-lg flex items-center space-x-2"
          >
            <Download size={16} />
            <span>Export Scene</span>
          </button>
        </div>
        <div className="text-sm text-gray-600 dark:text-gray-400">
          {characters.length} Characters | Selected: {selectedCharacter ? characters.find(c => c.id === selectedCharacter)?.name : 'None'}
        </div>
      </div>
      
      {/* 3D Viewport */}
      <div className="flex-1 relative">
        <Canvas shadows>
          <PerspectiveCamera makeDefault position={[0, 3, 8]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          
          {characters.map(char => (
            <CharacterInstance
              key={char.id}
              character={char}
              onSelect={setSelectedCharacter}
              isSelected={selectedCharacter === char.id}
              onUpdate={updateCharacter}
              onRemove={removeCharacter}
            characterType={characterType}
            />
          ))}
        </Canvas>
      </div>
      
      {/* Character Properties Panel */}
      {selectedCharacter && (
        <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 p-3">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-semibold">Character Properties</h3>
            <div className="flex space-x-2">
              <button
                onClick={() => duplicateCharacter(selectedCharacter)}
                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                title="Duplicate"
              >
                <Copy size={16} />
              </button>
              <button
                onClick={() => removeCharacter(selectedCharacter)}
                className="p-1 hover:bg-red-100 dark:hover:bg-red-900 rounded text-red-500"
                title="Remove"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
          
          <div className="grid grid-cols-4 gap-4">
            <div>
              <label className="text-xs text-gray-600 dark:text-gray-400 block mb-1">Name</label>
              <input
                type="text"
                value={characters.find(c => c.id === selectedCharacter)?.name || ''}
                onChange={(e) => {
                  const char = characters.find(c => c.id === selectedCharacter);
                  if (char) updateCharacter({ ...char, name: e.target.value });
                }}
                className="w-full px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm"
              />
            </div>
            
            <div>
              <label className="text-xs text-gray-600 dark:text-gray-400 block mb-1">Position X</label>
              <input
                type="number"
                step="0.1"
                value={characters.find(c => c.id === selectedCharacter)?.position[0] || 0}
                onChange={(e) => {
                  const char = characters.find(c => c.id === selectedCharacter);
                  if (char) updateCharacter({ 
                    ...char, 
                    position: [parseFloat(e.target.value), char.position[1], char.position[2]] 
                  });
                }}
                className="w-full px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm"
              />
            </div>
            
            <div>
              <label className="text-xs text-gray-600 dark:text-gray-400 block mb-1">Position Z</label>
              <input
                type="number"
                step="0.1"
                value={characters.find(c => c.id === selectedCharacter)?.position[2] || 0}
                onChange={(e) => {
                  const char = characters.find(c => c.id === selectedCharacter);
                  if (char) updateCharacter({ 
                    ...char, 
                    position: [char.position[0], char.position[1], parseFloat(e.target.value)] 
                  });
                }}
                className="w-full px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm"
              />
            </div>
            
            <div>
              <label className="text-xs text-gray-600 dark:text-gray-400 block mb-1">Scale</label>
              <input
                type="range"
                min="0.5"
                max="2"
                step="0.05"
                value={characters.find(c => c.id === selectedCharacter)?.scale || 1}
                onChange={(e) => {
                  const char = characters.find(c => c.id === selectedCharacter);
                  if (char) updateCharacter({ ...char, scale: parseFloat(e.target.value) });
                }}
                className="w-full"
              />
            </div>
          </div>
          
          <div className="mt-3">
            <label className="text-xs text-gray-600 dark:text-gray-400 block mb-1">Motion</label>
            <select
              value={characters.find(c => c.id === selectedCharacter)?.motion?.id || ''}
              onChange={(e) => {
                const motion = availableMotions.find(m => m.id === parseInt(e.target.value));
                if (motion) {
                  let motionData = motion.animation_data;
                  if (typeof motionData === 'string') motionData = JSON.parse(motionData);
                  applyMotionToSelected({
                    ...motionData,
                    id: motion.id,
                    name: motion.name,
                    duration: motion.duration,
                    loop: motion.is_looping
                  });
                }
              }}
              className="w-full px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-sm"
            >
              <option value="">None</option>
              {availableMotions.map(motion => (
                <option key={motion.id} value={motion.id}>{motion.name}</option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}




// import React, { useState, useMemo } from 'react';
// import { Canvas } from '@react-three/fiber';
// import { DoubleSide } from 'three';
// import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
// import { StickFigure } from './StickFigure';

// // Character instance with its own animation
// function CharacterInstance({ character, onSelect, isSelected }) {
//   return (
//     <group position={character.position}>
//       <mesh onClick={() => onSelect(character.id)}>
//         <circleGeometry args={[0.5, 8]} />
//         <meshStandardMaterial color={isSelected ? '#ff4444' : '#44ff44'} transparent opacity={0.3} side={DoubleSide} />
//       </mesh>
//       <StickFigure
//         motion={character.motion}
//         isPlaying={character.isPlaying}
//         color={character.color}
//         scale={character.scale}
//       />
//     </group>
//   );
// }

// export function SceneManager() {
//   const [characters, setCharacters] = useState([
//     {
//       id: 1,
//       name: 'Hero',
//       position: [-2, 0, 0],
//       motion: null,
//       isPlaying: true,
//       color: '#ffaa44',
//       scale: 1
//     },
//     {
//       id: 2,
//       name: 'Villain',
//       position: [2, 0, 0],
//       motion: null,
//       isPlaying: true,
//       color: '#ff4444',
//       scale: 1
//     }
//   ]);
//   const [selectedCharacter, setSelectedCharacter] = useState(null);
  
//   const addCharacter = () => {
//     const newId = Math.max(...characters.map(c => c.id), 0) + 1;
//     setCharacters([...characters, {
//       id: newId,
//       name: `Character ${newId}`,
//       position: [0, 0, characters.length * 1.5],
//       motion: null,
//       isPlaying: true,
//       color: `#${Math.floor(Math.random()*16777215).toString(16)}`,
//       scale: 1
//     }]);
//   };
  
//   const removeCharacter = (id) => {
//     setCharacters(characters.filter(c => c.id !== id));
//     if (selectedCharacter === id) setSelectedCharacter(null);
//   };
  
//   const updateCharacterMotion = (id, motion) => {
//     setCharacters(characters.map(c => 
//       c.id === id ? { ...c, motion } : c
//     ));
//   };
  
//   return (
//     <div className="flex h-full">
//       {/* 3D Viewport */}
//       <div className="flex-1 relative">
//         <Canvas shadows>
//           <PerspectiveCamera makeDefault position={[0, 3, 8]} />
//           <OrbitControls enablePan enableZoom enableRotate />
//           <ambientLight intensity={0.5} />
//           <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
//           <gridHelper args={[20, 20]} position={[0, -1.5, 0]} />
          
//           {characters.map(char => (
//             <CharacterInstance
//               key={char.id}
//               character={char}
//               onSelect={setSelectedCharacter}
//               isSelected={selectedCharacter === char.id}
//             />
//           ))}
//         </Canvas>
//       </div>
      
//       {/* Character Panel */}
//       <div className="w-80 bg-gray-800 border-l border-gray-700 p-4 overflow-y-auto">
//         <h3 className="text-lg font-bold mb-4">Scene Characters</h3>
        
//         <button
//           onClick={addCharacter}
//           className="w-full mb-4 px-3 py-2 bg-blue-600 rounded-lg"
//         >
//           + Add Character
//         </button>
        
//         <div className="space-y-3">
//           {characters.map(char => (
//             <div
//               key={char.id}
//               className={`bg-gray-700 rounded-lg p-3 cursor-pointer ${
//                 selectedCharacter === char.id ? 'ring-2 ring-blue-500' : ''
//               }`}
//               onClick={() => setSelectedCharacter(char.id)}
//             >
//               <div className="flex justify-between items-start">
//                 <div>
//                   <h4 className="font-semibold">{char.name}</h4>
//                   <div className="text-xs text-gray-400 mt-1">
//                     Position: ({char.position[0]}, {char.position[1]}, {char.position[2]})
//                   </div>
//                 </div>
//                 <button
//                   onClick={(e) => {
//                     e.stopPropagation();
//                     removeCharacter(char.id);
//                   }}
//                   className="text-red-400 hover:text-red-300"
//                 >
//                   ✕
//                 </button>
//               </div>
              
//               {selectedCharacter === char.id && (
//                 <div className="mt-3 space-y-2">
//                   <input
//                     type="text"
//                     value={char.name}
//                     onChange={(e) => updateCharacter(char.id, { name: e.target.value })}
//                     className="w-full px-2 py-1 bg-gray-600 rounded text-sm"
//                   />
//                   <div className="grid grid-cols-3 gap-1 text-xs">
//                     <input
//                       type="number"
//                       placeholder="X"
//                       value={char.position[0]}
//                       onChange={(e) => updateCharacter(char.id, { 
//                         position: [parseFloat(e.target.value), char.position[1], char.position[2]] 
//                       })}
//                       className="px-1 py-0.5 bg-gray-600 rounded"
//                     />
//                     <input
//                       type="number"
//                       placeholder="Y"
//                       value={char.position[1]}
//                       onChange={(e) => updateCharacter(char.id, { 
//                         position: [char.position[0], parseFloat(e.target.value), char.position[2]] 
//                       })}
//                       className="px-1 py-0.5 bg-gray-600 rounded"
//                     />
//                     <input
//                       type="number"
//                       placeholder="Z"
//                       value={char.position[2]}
//                       onChange={(e) => updateCharacter(char.id, { 
//                         position: [char.position[0], char.position[1], parseFloat(e.target.value)] 
//                       })}
//                       className="px-1 py-0.5 bg-gray-600 rounded"
//                     />
//                   </div>
//                 </div>
//               )}
//             </div>
//           ))}
//         </div>
//       </div>
//     </div>
//   );
// }