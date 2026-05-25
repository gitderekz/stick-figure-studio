import React, { useState, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { DoubleSide } from 'three';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { StickFigure } from './StickFigure';

// Character instance with its own animation
function CharacterInstance({ character, onSelect, isSelected }) {
  return (
    <group position={character.position}>
      <mesh onClick={() => onSelect(character.id)}>
        <circleGeometry args={[0.5, 8]} />
        <meshStandardMaterial color={isSelected ? '#ff4444' : '#44ff44'} transparent opacity={0.3} side={DoubleSide} />
      </mesh>
      <StickFigure
        motion={character.motion}
        isPlaying={character.isPlaying}
        color={character.color}
        scale={character.scale}
      />
    </group>
  );
}

export function SceneManager() {
  const [characters, setCharacters] = useState([
    {
      id: 1,
      name: 'Hero',
      position: [-2, 0, 0],
      motion: null,
      isPlaying: true,
      color: '#ffaa44',
      scale: 1
    },
    {
      id: 2,
      name: 'Villain',
      position: [2, 0, 0],
      motion: null,
      isPlaying: true,
      color: '#ff4444',
      scale: 1
    }
  ]);
  const [selectedCharacter, setSelectedCharacter] = useState(null);
  
  const addCharacter = () => {
    const newId = Math.max(...characters.map(c => c.id), 0) + 1;
    setCharacters([...characters, {
      id: newId,
      name: `Character ${newId}`,
      position: [0, 0, characters.length * 1.5],
      motion: null,
      isPlaying: true,
      color: `#${Math.floor(Math.random()*16777215).toString(16)}`,
      scale: 1
    }]);
  };
  
  const removeCharacter = (id) => {
    setCharacters(characters.filter(c => c.id !== id));
    if (selectedCharacter === id) setSelectedCharacter(null);
  };
  
  const updateCharacterMotion = (id, motion) => {
    setCharacters(characters.map(c => 
      c.id === id ? { ...c, motion } : c
    ));
  };
  
  return (
    <div className="flex h-full">
      {/* 3D Viewport */}
      <div className="flex-1 relative">
        <Canvas shadows>
          <PerspectiveCamera makeDefault position={[0, 3, 8]} />
          <OrbitControls enablePan enableZoom enableRotate />
          <ambientLight intensity={0.5} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <gridHelper args={[20, 20]} position={[0, -1.5, 0]} />
          
          {characters.map(char => (
            <CharacterInstance
              key={char.id}
              character={char}
              onSelect={setSelectedCharacter}
              isSelected={selectedCharacter === char.id}
            />
          ))}
        </Canvas>
      </div>
      
      {/* Character Panel */}
      <div className="w-80 bg-gray-800 border-l border-gray-700 p-4 overflow-y-auto">
        <h3 className="text-lg font-bold mb-4">Scene Characters</h3>
        
        <button
          onClick={addCharacter}
          className="w-full mb-4 px-3 py-2 bg-blue-600 rounded-lg"
        >
          + Add Character
        </button>
        
        <div className="space-y-3">
          {characters.map(char => (
            <div
              key={char.id}
              className={`bg-gray-700 rounded-lg p-3 cursor-pointer ${
                selectedCharacter === char.id ? 'ring-2 ring-blue-500' : ''
              }`}
              onClick={() => setSelectedCharacter(char.id)}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-semibold">{char.name}</h4>
                  <div className="text-xs text-gray-400 mt-1">
                    Position: ({char.position[0]}, {char.position[1]}, {char.position[2]})
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    removeCharacter(char.id);
                  }}
                  className="text-red-400 hover:text-red-300"
                >
                  ✕
                </button>
              </div>
              
              {selectedCharacter === char.id && (
                <div className="mt-3 space-y-2">
                  <input
                    type="text"
                    value={char.name}
                    onChange={(e) => updateCharacter(char.id, { name: e.target.value })}
                    className="w-full px-2 py-1 bg-gray-600 rounded text-sm"
                  />
                  <div className="grid grid-cols-3 gap-1 text-xs">
                    <input
                      type="number"
                      placeholder="X"
                      value={char.position[0]}
                      onChange={(e) => updateCharacter(char.id, { 
                        position: [parseFloat(e.target.value), char.position[1], char.position[2]] 
                      })}
                      className="px-1 py-0.5 bg-gray-600 rounded"
                    />
                    <input
                      type="number"
                      placeholder="Y"
                      value={char.position[1]}
                      onChange={(e) => updateCharacter(char.id, { 
                        position: [char.position[0], parseFloat(e.target.value), char.position[2]] 
                      })}
                      className="px-1 py-0.5 bg-gray-600 rounded"
                    />
                    <input
                      type="number"
                      placeholder="Z"
                      value={char.position[2]}
                      onChange={(e) => updateCharacter(char.id, { 
                        position: [char.position[0], char.position[1], parseFloat(e.target.value)] 
                      })}
                      className="px-1 py-0.5 bg-gray-600 rounded"
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}