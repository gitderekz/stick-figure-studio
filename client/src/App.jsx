import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import axios from 'axios';
import { MotionLibrary } from './components/MotionLibrary/MotionLibrary';
import { ExportPanel } from './components/ExportPanel/ExportPanel';
import { SceneManager } from './components/SceneManager';
import { MotionEditor } from './components/MotionEditor/MotionEditor';
import { LoginForm } from './components/Auth/LoginForm';
import { useAnimationStore } from './stores/animationStore';
import { Play, Square, Save, Sun, Moon, LogOut, User, Sparkles, Settings } from 'lucide-react';
import { ExportsLibrary } from './components/ExportPanel/ExportsLibrary';

import { CHARACTER_TYPES } from './constants/characterTypes';
import { StickFigure } from './components/StickFigure';

// Main Studio Component
function MainStudio1({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, currentTime, onTimeChange, duration, characterType }) {
  return (
    <div className="flex-1 flex overflow-hidden">
      {/* 3D Canvas */}
      <div className="flex-1 relative">
        <Canvas shadows className="bg-gradient-to-b from-gray-100 to-gray-300 dark:from-gray-900 dark:to-gray-800 transition-colors duration-300">
          <PerspectiveCamera makeDefault position={[5, 3, 5]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          
          {/* <StickFigureAdvanced 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
          /> */}
          <StickFigure 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
            characterType={characterType}
          />
        </Canvas>
        
        {/* Time display and scrubber */}
        <div className="absolute bottom-4 left-4 right-4 bg-white dark:bg-gray-800 bg-opacity-95 dark:bg-opacity-90 rounded-lg p-3 shadow-lg">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600 dark:text-gray-400">Current Time</span>
            <span className="text-gray-800 dark:text-white font-mono">{currentTime.toFixed(2)}s / {duration.toFixed(2)}s</span>
          </div>
          <input
            type="range"
            min="0"
            max={duration}
            step="0.01"
            value={currentTime}
            onChange={(e) => onTimeChange(parseFloat(e.target.value))}
            className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>
      
      {/* Sidebar */}
      <div className="w-80 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 p-4 overflow-y-auto transition-colors duration-300">
        <MotionLibrary />
      </div>
    </div>
  );
}
// Main Studio Component
function MainStudio2({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, currentTime, onTimeChange, duration, characterType }) {
  const animationRef = useRef(null);
  const startTimeRef = useRef(0);
  
  const currentTimeRef = useRef(0);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  // Auto-increment currentTime when playing
  useEffect(() => {
    if (isPlaying && currentMotion?.duration) {
      const startTime = performance.now() / 1000;
      const startCurrentTime = currentTimeRef.current;
      
      const animate = () => {
        const now = performance.now() / 1000;
        const elapsed = now - startTime;
        let newTime = startCurrentTime + elapsed;
        
        // Loop if needed
        if (currentMotion.loop && newTime >= currentMotion.duration) {
          newTime = newTime % currentMotion.duration;
        }
        // Stop at end if not looping
        else if (!currentMotion.loop && newTime >= currentMotion.duration) {
          newTime = currentMotion.duration;
          setPlaying(false);
        }
        
        onTimeChange(newTime);
        
        if (isPlaying) {
          animationRef.current = requestAnimationFrame(animate);
        }
      };
      
      animationRef.current = requestAnimationFrame(animate);
      
      return () => {
        if (animationRef.current) {
          cancelAnimationFrame(animationRef.current);
        }
      };
    }
  // }, [isPlaying, currentMotion?.duration, currentMotion?.loop, currentTime, onTimeChange, setPlaying]);
  }, [isPlaying, currentMotion?.duration, currentMotion?.loop]);
  // Reset time when motion changes
  useEffect(() => {
    onTimeChange(0);
  }, [currentMotion?.id]);
  
  return (
    <div className="flex-1 flex overflow-hidden">
      {/* 3D Canvas */}
      <div className="flex-1 relative">
        <Canvas shadows className="bg-gradient-to-b from-gray-100 to-gray-300 dark:from-gray-900 dark:to-gray-800 transition-colors duration-300">
          <PerspectiveCamera makeDefault position={[5, 3, 5]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          
          <StickFigure 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
            characterType={characterType}
          />
        </Canvas>
        
        {/* Time display and scrubber */}
        <div className="absolute bottom-4 left-4 right-4 bg-white dark:bg-gray-800 bg-opacity-95 dark:bg-opacity-90 rounded-lg p-3 shadow-lg">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600 dark:text-gray-400">Current Time</span>
            <span className="text-gray-800 dark:text-white font-mono">{currentTime.toFixed(2)}s / {duration.toFixed(2)}s</span>
          </div>
          <input
            type="range"
            min="0"
            max={duration}
            step="0.01"
            value={currentTime}
            onChange={(e) => {
              onTimeChange(parseFloat(e.target.value));
              // Pause when scrubbing manually
              if (isPlaying) setPlaying(false);
            }}
            className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>
      
      {/* Sidebar */}
      <div className="w-80 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 p-4 overflow-y-auto transition-colors duration-300">
        <MotionLibrary />
      </div>
    </div>
  );
}
// Main Studio Component - FIXED (no infinite loop)
function MainStudio3({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, currentTime, onTimeChange, duration, characterType }) {
  const animationRef = useRef(null);
  const startTimeRef = useRef(0);
  const startCurrentTimeRef = useRef(0);
  const isAnimatingRef = useRef(false);
  
  // Animation loop - FIXED: uses refs to avoid re-triggering
  useEffect(() => {
    // Clean up previous animation
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    
    if (!isPlaying || !currentMotion?.duration) {
      isAnimatingRef.current = false;
      return;
    }
    
    isAnimatingRef.current = true;
    startTimeRef.current = performance.now() / 1000;
    startCurrentTimeRef.current = currentTime;
    
    const animate = () => {
      if (!isAnimatingRef.current) return;
      
      const now = performance.now() / 1000;
      const elapsed = now - startTimeRef.current;
      let newTime = startCurrentTimeRef.current + elapsed;
      
      // Handle looping
      if (currentMotion.loop && newTime >= currentMotion.duration) {
        // Loop: subtract duration and reset start time to prevent jump
        newTime = newTime % currentMotion.duration;
        startCurrentTimeRef.current = newTime;
        startTimeRef.current = now;
      }
      // Stop at end if not looping
      else if (!currentMotion.loop && newTime >= currentMotion.duration) {
        newTime = currentMotion.duration;
        onTimeChange(newTime);
        setPlaying(false);
        isAnimatingRef.current = false;
        return;
      }
      
      onTimeChange(newTime);
      animationRef.current = requestAnimationFrame(animate);
    };
    
    animationRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
      isAnimatingRef.current = false;
    };
  }, [isPlaying, currentMotion?.duration, currentMotion?.loop, setPlaying, onTimeChange]);
  // Remove currentTime from dependencies - this was the cause of infinite loop!
  
  // Reset time when motion changes
  useEffect(() => {
    onTimeChange(0);
  }, [currentMotion?.id, onTimeChange]);
  
  return (
    <div className="flex-1 flex overflow-hidden">
      {/* 3D Canvas */}
      <div className="flex-1 relative">
        <Canvas shadows className="bg-gradient-to-b from-gray-100 to-gray-300 dark:from-gray-900 dark:to-gray-800 transition-colors duration-300">
          <PerspectiveCamera makeDefault position={[5, 3, 5]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          
          <StickFigure 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
            characterType={characterType}
          />
        </Canvas>
        
        {/* Time display and scrubber */}
        <div className="absolute bottom-4 left-4 right-4 bg-white dark:bg-gray-800 bg-opacity-95 dark:bg-opacity-90 rounded-lg p-3 shadow-lg">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600 dark:text-gray-400">Current Time</span>
            <span className="text-gray-800 dark:text-white font-mono">{currentTime.toFixed(2)}s / {duration.toFixed(2)}s</span>
          </div>
          <input
            type="range"
            min="0"
            max={duration}
            step="0.01"
            value={currentTime}
            onChange={(e) => {
              onTimeChange(parseFloat(e.target.value));
              // Pause when scrubbing manually
              if (isPlaying) setPlaying(false);
              // Reset animation refs
              if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
                animationRef.current = null;
              }
              isAnimatingRef.current = false;
            }}
            className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>
      
      {/* Sidebar */}
      <div className="w-80 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 p-4 overflow-y-auto transition-colors duration-300">
        <MotionLibrary />
      </div>
    </div>
  );
}
// Main Studio Component - CORRECT (no blinking, smooth animation)
function MainStudio4({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, currentTime, onTimeChange, duration, characterType }) {
  const animationRef = useRef(null);
  const lastTimestampRef = useRef(0);
  const accumulatedTimeRef = useRef(0);
  
  // Clean up animation on unmount or when playing stops
  useEffect(() => {
    if (!isPlaying) {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
      return;
    }
    
    let lastTime = performance.now() / 1000;
    let startTime = currentTime;
    
    const animate = () => {
      const now = performance.now() / 1000;
      const delta = now - lastTime;
      lastTime = now;
      
      let newTime = startTime + (now - (performance.now() / 1000 - delta));
      
      // Handle looping
      if (currentMotion?.loop && newTime >= duration) {
        newTime = newTime % duration;
        startTime = newTime;
        lastTime = now;
      }
      // Stop at end if not looping
      else if (!currentMotion?.loop && newTime >= duration) {
        newTime = duration;
        onTimeChange(newTime);
        setPlaying(false);
        return;
      }
      
      // Only update if time actually changed significantly
      if (Math.abs(newTime - currentTime) > 0.001) {
        onTimeChange(newTime);
      }
      
      animationRef.current = requestAnimationFrame(animate);
    };
    
    lastTime = performance.now() / 1000;
    animationRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [isPlaying, duration, currentMotion?.loop, onTimeChange, setPlaying, currentTime]);
  
  // Reset time when motion changes
  useEffect(() => {
    onTimeChange(0);
  }, [currentMotion?.id, onTimeChange]);
  
  return (
    <div className="flex-1 flex overflow-hidden">
      {/* 3D Canvas */}
      <div className="flex-1 relative">
        <Canvas shadows className="bg-gradient-to-b from-gray-100 to-gray-300 dark:from-gray-900 dark:to-gray-800 transition-colors duration-300">
          <PerspectiveCamera makeDefault position={[5, 3, 5]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          
          <StickFigure 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
            characterType={characterType}
          />
        </Canvas>
        
        {/* Time display and scrubber */}
        <div className="absolute bottom-4 left-4 right-4 bg-white dark:bg-gray-800 bg-opacity-95 dark:bg-opacity-90 rounded-lg p-3 shadow-lg">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600 dark:text-gray-400">Current Time</span>
            <span className="text-gray-800 dark:text-white font-mono">{currentTime.toFixed(2)}s / {duration.toFixed(2)}s</span>
          </div>
          <input
            type="range"
            min="0"
            max={duration}
            step="0.01"
            value={currentTime}
            onChange={(e) => {
              const newTime = parseFloat(e.target.value);
              onTimeChange(newTime);
              // Pause when scrubbing manually
              if (isPlaying) setPlaying(false);
              // Reset animation timer references
              if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
                animationRef.current = null;
              }
            }}
            className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>
      
      {/* Sidebar */}
      <div className="w-80 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 p-4 overflow-y-auto transition-colors duration-300">
        <MotionLibrary />
      </div>
    </div>
  );
}
// Main Studio Component - ULTRA LIGHT (minimal React updates)
function MainStudio5({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, currentTime, onTimeChange, duration, characterType }) {
  const animationRef = useRef(null);
  const timeRef = useRef(currentTime);
  
  // Sync ref with prop when not playing
  useEffect(() => {
    if (!isPlaying) {
      timeRef.current = currentTime;
    }
  }, [currentTime, isPlaying]);
  
  // Animation loop - updates ref instead of state when possible
  useEffect(() => {
    if (!isPlaying || !currentMotion?.duration) return;
    
    let lastTimestamp = performance.now() / 1000;
    let startTime = timeRef.current;
    
    const animate = () => {
      const now = performance.now() / 1000;
      const elapsed = now - lastTimestamp;
      lastTimestamp = now;
      
      let newTime = startTime + elapsed;
      
      // Handle looping
      if (currentMotion.loop && newTime >= duration) {
        newTime = newTime % duration;
        startTime = newTime;
        lastTimestamp = now;
      }
      // Stop at end
      else if (!currentMotion.loop && newTime >= duration) {
        onTimeChange(duration);
        setPlaying(false);
        return;
      }
      
      timeRef.current = newTime;
      
      // Only update React state occasionally (every ~5 frames)
      // This is the key to eliminating blinking!
      if (Math.floor(now * 10) % 5 === 0) {
        onTimeChange(newTime);
      }
      
      animationRef.current = requestAnimationFrame(animate);
    };
    
    lastTimestamp = performance.now() / 1000;
    animationRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [isPlaying, duration, currentMotion?.loop, onTimeChange, setPlaying]);
  
  // Scrubber uses local ref for smooth dragging
  const handleScrub = (e) => {
    const newTime = parseFloat(e.target.value);
    timeRef.current = newTime;
    onTimeChange(newTime);
    if (isPlaying) setPlaying(false);
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
  };
  
  return (
    <div className="flex-1 flex overflow-hidden">
      <div className="flex-1 relative">
        <Canvas shadows className="bg-gradient-to-b from-gray-100 to-gray-300 dark:from-gray-900 dark:to-gray-800 transition-colors duration-300">
          <PerspectiveCamera makeDefault position={[5, 3, 5]} />
          <OrbitControls enablePan enableZoom enableRotate />
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          <StickFigure 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
            characterType={characterType}
          />
        </Canvas>
        
        <div className="absolute bottom-4 left-4 right-4 bg-white dark:bg-gray-800 bg-opacity-95 dark:bg-opacity-90 rounded-lg p-3 shadow-lg">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600 dark:text-gray-400">Current Time</span>
            <span className="text-gray-800 dark:text-white font-mono">{currentTime.toFixed(2)}s / {duration.toFixed(2)}s</span>
          </div>
          <input
            type="range"
            min="0"
            max={duration}
            step="0.01"
            value={currentTime}
            onChange={handleScrub}
            className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>
      
      <div className="w-80 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 p-4 overflow-y-auto transition-colors duration-300">
        <MotionLibrary />
      </div>
    </div>
  );
}
// Main Studio Component - OPTIMIZED (no unnecessary canvas re-renders)
function MainStudio6({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, currentTime, onTimeChange, duration, characterType }) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const timeRef = useRef(currentTime);
  
  // Sync ref with prop
  useEffect(() => {
    timeRef.current = currentTime;
  }, [currentTime]);
  
  // Animation loop - updates time without causing re-renders of canvas
  useEffect(() => {
    if (!isPlaying || !currentMotion?.duration) return;
    
    let lastTimestamp = performance.now() / 1000;
    let startTime = timeRef.current;
    
    const animate = () => {
      const now = performance.now() / 1000;
      const elapsed = now - lastTimestamp;
      lastTimestamp = now;
      
      let newTime = startTime + elapsed;
      
      if (currentMotion.loop && newTime >= duration) {
        newTime = newTime % duration;
        startTime = newTime;
        lastTimestamp = now;
      } else if (!currentMotion.loop && newTime >= duration) {
        onTimeChange(duration);
        setPlaying(false);
        return;
      }
      
      timeRef.current = newTime;
      
      // Only update React state occasionally to avoid excessive re-renders
      // The TimeDisplay component will still update smoothly using its local state
      if (Math.floor(now * 10) % 3 === 0) {  // Update ~20 times per second instead of 60
        onTimeChange(newTime);
      }
      
      animationRef.current = requestAnimationFrame(animate);
    };
    
    lastTimestamp = performance.now() / 1000;
    animationRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [isPlaying, duration, currentMotion?.loop, currentMotion?.duration, onTimeChange, setPlaying]);
  
  // Reset time when motion changes
  useEffect(() => {
    onTimeChange(0);
  }, [currentMotion?.id, onTimeChange]);
  
  return (
    <div className="flex-1 flex overflow-hidden">
      {/* 3D Canvas - This won't re-render when time updates */}
      <div className="flex-1 relative">
        <Canvas 
          shadows 
          className="bg-gradient-to-b from-gray-100 to-gray-300 dark:from-gray-900 dark:to-gray-800 transition-colors duration-300"
          frameloop="always"
        >
          <PerspectiveCamera makeDefault position={[5, 3, 5]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          
          <StickFigure 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
            characterType={characterType}
          />
        </Canvas>
        
        {/* Time display - ONLY this component re-renders */}
        <TimeDisplay 
          currentTime={currentTime}
          duration={duration}
          isPlaying={isPlaying}
          setPlaying={setPlaying}
          onTimeChange={onTimeChange}
        />
      </div>
      
      {/* Sidebar - Only re-renders when needed */}
      <div className="w-80 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 p-4 overflow-y-auto transition-colors duration-300">
        <MotionLibrary />
      </div>
    </div>
  );
}
// Main Studio Component - SIMPLE & STABLE (no blinking at all)
function MainStudio7({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, currentTime, onTimeChange, duration, characterType }) {
  const animationRef = useRef(null);
  const timeRef = useRef(currentTime);
  const scrubberRef = useRef(null);
  const timeDisplayRef = useRef(null);
  
  // Update refs when props change (but don't re-render canvas)
  useEffect(() => {
    timeRef.current = currentTime;
    if (scrubberRef.current) {
      scrubberRef.current.value = currentTime;
    }
    if (timeDisplayRef.current) {
      timeDisplayRef.current.textContent = `${currentTime.toFixed(2)}s / ${duration.toFixed(2)}s`;
    }
  }, [currentTime, duration]);
  
  // Animation loop - updates DOM directly, no React re-renders
  useEffect(() => {
    if (!isPlaying || !currentMotion?.duration) return;
    
    let lastTimestamp = performance.now() / 1000;
    let startTime = timeRef.current;
    let frameId;
    
    const animate = () => {
      const now = performance.now() / 1000;
      const elapsed = now - lastTimestamp;
      lastTimestamp = now;
      
      let newTime = startTime + elapsed;
      
      if (currentMotion.loop && newTime >= duration) {
        newTime = newTime % duration;
        startTime = newTime;
        lastTimestamp = now;
      } else if (!currentMotion.loop && newTime >= duration) {
        newTime = duration;
        // Update DOM directly
        if (scrubberRef.current) scrubberRef.current.value = newTime;
        if (timeDisplayRef.current) timeDisplayRef.current.textContent = `${newTime.toFixed(2)}s / ${duration.toFixed(2)}s`;
        onTimeChange(newTime);
        setPlaying(false);
        return;
      }
      
      timeRef.current = newTime;
      
      // Update DOM directly to avoid React re-renders
      if (scrubberRef.current) scrubberRef.current.value = newTime;
      if (timeDisplayRef.current) timeDisplayRef.current.textContent = `${newTime.toFixed(2)}s / ${duration.toFixed(2)}s`;
      
      // Still need to update parent occasionally for motion playback
      // But we can throttle this
      if (Math.floor(now * 10) % 5 === 0) {
        onTimeChange(newTime);
      }
      
      frameId = requestAnimationFrame(animate);
    };
    
    lastTimestamp = performance.now() / 1000;
    frameId = requestAnimationFrame(animate);
    
    return () => {
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [isPlaying, duration, currentMotion?.loop, currentMotion?.duration, onTimeChange, setPlaying]);
  
  // Reset time when motion changes
  useEffect(() => {
    timeRef.current = 0;
    if (scrubberRef.current) scrubberRef.current.value = 0;
    if (timeDisplayRef.current) timeDisplayRef.current.textContent = `0.00s / ${duration.toFixed(2)}s`;
    onTimeChange(0);
  }, [currentMotion?.id, duration, onTimeChange]);
  
  const handleScrub = (e) => {
    const newTime = parseFloat(e.target.value);
    timeRef.current = newTime;
    if (timeDisplayRef.current) {
      timeDisplayRef.current.textContent = `${newTime.toFixed(2)}s / ${duration.toFixed(2)}s`;
    }
    onTimeChange(newTime);
    if (isPlaying) setPlaying(false);
    // Cancel animation frame
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
  };
  
  return (
    <div className="flex-1 flex overflow-hidden">
      {/* 3D Canvas */}
      <div className="flex-1 relative">
        <Canvas 
          shadows 
          className="bg-gradient-to-b from-gray-100 to-gray-300 dark:from-gray-900 dark:to-gray-800 transition-colors duration-300"
        >
          <PerspectiveCamera makeDefault position={[5, 3, 5]} />
          <OrbitControls enablePan enableZoom enableRotate />
          
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          
          <StickFigure 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
            characterType={characterType}
          />
        </Canvas>
        
        {/* Time display and scrubber - Using refs for direct DOM updates */}
        <div className="absolute bottom-4 left-4 right-4 bg-white dark:bg-gray-800 bg-opacity-95 dark:bg-opacity-90 rounded-lg p-3 shadow-lg z-10">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600 dark:text-gray-400">Current Time</span>
            <span 
              ref={timeDisplayRef}
              className="text-gray-800 dark:text-white font-mono"
            >
              {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
            </span>
          </div>
          <input
            ref={scrubberRef}
            type="range"
            min="0"
            max={duration}
            step="0.01"
            defaultValue={currentTime}
            onChange={handleScrub}
            className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>
      
      {/* Sidebar */}
      <div className="w-80 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 p-4 overflow-y-auto transition-colors duration-300">
        <MotionLibrary />
      </div>
    </div>
  );
}

// Main Studio Component - FINAL WORKING VERSION (NO BLINKING)
function MainStudio({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, currentTime, onTimeChange, duration, characterType }) {
  const animationRef = useRef(null);
  const stickFigureRef = useRef(null);
  const scrubberRef = useRef(null);
  const timeDisplayRef = useRef(null);
  const currentMotionRef = useRef(currentMotion);
  const isPlayingRef = useRef(isPlaying);
  const durationRef = useRef(duration);
  
  // Keep refs in sync
  useEffect(() => {
    currentMotionRef.current = currentMotion;
    isPlayingRef.current = isPlaying;
    durationRef.current = duration;
  }, [currentMotion, isPlaying, duration]);
  
  // Direct animation controller - NO React state updates during animation
  const startAnimation = useCallback(() => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    
    if (!isPlayingRef.current || !currentMotionRef.current?.duration) return;
    
    let startTime = performance.now() / 1000;
    let startValue = parseFloat(scrubberRef.current?.value || 0);
    let lastTimestamp = startTime;
    
    const animate = () => {
      const now = performance.now() / 1000;
      const delta = now - lastTimestamp;
      lastTimestamp = now;
      
      let newTime = startValue + (now - startTime);
      const motionDuration = durationRef.current;
      const looping = currentMotionRef.current?.loop;
      
      if (looping && newTime >= motionDuration) {
        newTime = newTime % motionDuration;
        startTime = now;
        startValue = newTime;
      } else if (!looping && newTime >= motionDuration) {
        newTime = motionDuration;
        // Update DOM one last time
        if (scrubberRef.current) scrubberRef.current.value = newTime;
        if (timeDisplayRef.current) timeDisplayRef.current.textContent = `${newTime.toFixed(2)}s / ${motionDuration.toFixed(2)}s`;
        onTimeChange(newTime);
        setPlaying(false);
        return;
      }
      
      // Direct DOM manipulation - NO React re-renders
      if (scrubberRef.current) scrubberRef.current.value = newTime;
      if (timeDisplayRef.current) timeDisplayRef.current.textContent = `${newTime.toFixed(2)}s / ${motionDuration.toFixed(2)}s`;
      
      animationRef.current = requestAnimationFrame(animate);
    };
    
    animationRef.current = requestAnimationFrame(animate);
  }, [onTimeChange, setPlaying]);
  
  // Start/stop animation based on isPlaying
  useEffect(() => {
    if (isPlaying) {
      startAnimation();
    } else {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    }
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isPlaying, startAnimation]);
  
  // Handle scrubber change
  const handleScrub = (e) => {
    const newTime = parseFloat(e.target.value);
    // Update DOM immediately
    if (timeDisplayRef.current) {
      timeDisplayRef.current.textContent = `${newTime.toFixed(2)}s / ${duration.toFixed(2)}s`;
    }
    // Update React state (only when user interacts)
    onTimeChange(newTime);
    if (isPlaying) setPlaying(false);
    // Cancel current animation
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
  };
  
  // Sync with external time changes (motion selection, etc.)
  useEffect(() => {
    if (!isPlaying && scrubberRef.current) {
      scrubberRef.current.value = currentTime;
    }
    if (!isPlaying && timeDisplayRef.current) {
      timeDisplayRef.current.textContent = `${currentTime.toFixed(2)}s / ${duration.toFixed(2)}s`;
    }
  }, [currentTime, duration, isPlaying]);
  
  return (
    <div className="flex-1 flex overflow-hidden">
      <div className="flex-1 relative">
        <Canvas 
          shadows 
          className="bg-gradient-to-b from-gray-100 to-gray-300 dark:from-gray-900 dark:to-gray-800 transition-colors duration-300"
        >
          <PerspectiveCamera makeDefault position={[5, 3, 5]} />
          <OrbitControls enablePan enableZoom enableRotate />
          <ambientLight intensity={0.6} />
          <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
          <pointLight position={[-2, 3, 4]} intensity={0.5} />
          <gridHelper args={[20, 20, '#888888', '#444444']} position={[0, -1.5, 0]} />
          <StickFigure 
            motion={currentMotion}
            isPlaying={isPlaying}
            blendFactor={blendFactor}
            color="#ffaa44"
            characterType={characterType}
          />
        </Canvas>
        
        {/* Time display - Direct DOM manipulation, no React re-renders during animation */}
        <div className="absolute bottom-4 left-4 right-4 bg-white dark:bg-gray-800 bg-opacity-95 dark:bg-opacity-90 rounded-lg p-3 shadow-lg z-10">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600 dark:text-gray-400">Current Time</span>
            <span 
              ref={timeDisplayRef}
              className="text-gray-800 dark:text-white font-mono"
            >
              {currentTime.toFixed(2)}s / {duration.toFixed(2)}s
            </span>
          </div>
          <input
            ref={scrubberRef}
            type="range"
            min="0"
            max={duration}
            step="0.01"
            defaultValue={currentTime}
            onChange={handleScrub}
            className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>
      
      <div className="w-80 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 p-4 overflow-y-auto transition-colors duration-300">
        <MotionLibrary />
      </div>
    </div>
  );
}
// TimeDisplay component with memo to prevent unnecessary re-renders
const TimeDisplay = React.memo(({ currentTime, duration, isPlaying, setPlaying, onTimeChange }) => {
  const [localTime, setLocalTime] = useState(currentTime);
  const animationRef = useRef(null);
  
  // Smoothly animate the time display independently
  useEffect(() => {
    if (!isPlaying) {
      setLocalTime(currentTime);
      return;
    }
    
    let startTime = performance.now() / 1000;
    let startValue = localTime;
    
    const animate = () => {
      const now = performance.now() / 1000;
      const elapsed = now - startTime;
      let newTime = startValue + elapsed;
      
      if (newTime >= duration) {
        newTime = duration;
        setLocalTime(newTime);
        return;
      }
      
      setLocalTime(newTime);
      animationRef.current = requestAnimationFrame(animate);
    };
    
    animationRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [isPlaying, duration, currentTime]);
  
  // Sync with external time changes (like selecting a motion)
  useEffect(() => {
    if (!isPlaying) {
      setLocalTime(currentTime);
    }
  }, [currentTime, isPlaying]);
  
  const handleScrub = (e) => {
    const newTime = parseFloat(e.target.value);
    setLocalTime(newTime);
    onTimeChange(newTime);
    if (isPlaying) setPlaying(false);
  };
  
  return (
    <div className="absolute bottom-4 left-4 right-4 bg-white dark:bg-gray-800 bg-opacity-95 dark:bg-opacity-90 rounded-lg p-3 shadow-lg z-10">
      <div className="flex justify-between text-sm mb-2">
        <span className="text-gray-600 dark:text-gray-400">Current Time</span>
        <span className="text-gray-800 dark:text-white font-mono">{localTime.toFixed(2)}s / {duration.toFixed(2)}s</span>
      </div>
      <input
        type="range"
        min="0"
        max={duration}
        step="0.01"
        value={localTime}
        onChange={handleScrub}
        className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
      />
    </div>
  );
}, (prevProps, nextProps) => {
  // Only re-render TimeDisplay if these critical values change
  return prevProps.currentTime === nextProps.currentTime && 
         prevProps.duration === nextProps.duration &&
         prevProps.isPlaying === nextProps.isPlaying;
});

function App() {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('darkMode');
    return saved !== null ? JSON.parse(saved) : true;
  });  
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, setCurrentMotion } = useAnimationStore();
  const [showMotionEditor, setShowMotionEditor] = useState(false);
  const [editingMotion, setEditingMotion] = useState(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(2.0);

  const [characterType, setCharacterType] = useState(() => {
    const saved = localStorage.getItem('preferredCharacterType');
    return saved || CHARACTER_TYPES.ADVANCED;
  });

  // Apply dark mode to document
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('darkMode', JSON.stringify(darkMode));
  }, [darkMode]);

  // Check authentication
  useEffect(() => {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    
    if (token && savedUser) {
      setUser(JSON.parse(savedUser));
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      verifyToken();
    } else {
      setLoading(false);
    }
  }, []);

  const verifyToken = async () => {
    try {
      await axios.get('/motions/prebuilt');
      setLoading(false);
    } catch (error) {
      console.error('Token verification failed:', error);
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      delete axios.defaults.headers.common['Authorization'];
      setUser(null);
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
    setCurrentMotion({
      name: 'idle',
      duration: 2.0,
      loop: true,
      bones: {}
    });
  };

  const handleSaveMotion1 = async (motionData = null, customName = null) => {
    if (!user) {
      alert('Please login to save motions');
      return null;
    }

    let motionToSave = motionData || currentMotion;
    
    if (!motionToSave) {
      alert('No motion data to save');
      return null;
    }
    
    let bonesData = null;
    let motionDuration = motionToSave.duration || 2.0;
    let motionLoop = motionToSave.loop !== false;
    let motionNameFromData = motionToSave.name || 'Custom Motion';
    
    if (motionToSave.bones) {
      bonesData = motionToSave.bones;
    } else if (motionToSave.animation_data && motionToSave.animation_data.bones) {
      bonesData = motionToSave.animation_data.bones;
      motionDuration = motionToSave.animation_data.duration || motionDuration;
      motionLoop = motionToSave.animation_data.loop !== false;
      motionNameFromData = motionToSave.animation_data.name || motionNameFromData;
    }
    
    if (!bonesData || Object.keys(bonesData).length === 0) {
      alert('Invalid motion data. The motion has no bone animations.');
      return null;
    }
    
    let motionName = customName;
    if (!motionName) {
      motionName = prompt('Enter a name for this motion:', motionNameFromData);
      if (!motionName) return null;
    }
    
    try {
      const animationData = {
        name: motionName,
        duration: motionDuration,
        loop: motionLoop,
        bones: bonesData
      };
      
      const response = await axios.post('/motions', {
        name: motionName,
        description: 'Saved from editor',
        duration: motionDuration,
        is_looping: motionLoop,
        animation_data: animationData,
        tags: ['custom'],
        is_public: false
      });
      
      alert(`✅ Motion "${motionName}" saved successfully!`);
      return response.data;
    } catch (error) {
      console.error('Failed to save motion:', error);
      alert('Failed to save motion. Please try again.');
      throw error;
    }
  };
  const handleSaveMotion = async (motionData = null, customName = null) => {
    if (!user) {
      alert('Please login to save motions');
      return null;
    }

    let motionToSave = motionData || currentMotion;
    
    if (!motionToSave) {
      alert('No motion data to save');
      return null;
    }
    
    let animationDataToSave = null;
    let motionDuration = motionToSave.duration || 2.0;
    let motionLoop = motionToSave.loop !== false;
    let motionNameFromData = motionToSave.name || 'Custom Motion';
    
    // Check for joints format (new) or bones format (legacy)
    if (motionToSave.animation_data?.joints) {
      animationDataToSave = motionToSave.animation_data;
      motionDuration = animationDataToSave.duration || motionDuration;
      motionLoop = animationDataToSave.loop !== false;
      motionNameFromData = animationDataToSave.name || motionNameFromData;
    } else if (motionToSave.joints) {
      animationDataToSave = {
        name: motionNameFromData,
        duration: motionDuration,
        loop: motionLoop,
        joints: motionToSave.joints
      };
    } else if (motionToSave.animation_data?.bones) {
      // Legacy bones format
      animationDataToSave = motionToSave.animation_data;
    } else if (motionToSave.bones) {
      animationDataToSave = {
        name: motionNameFromData,
        duration: motionDuration,
        loop: motionLoop,
        bones: motionToSave.bones
      };
    }
    
    if (!animationDataToSave) {
      alert('Invalid motion data format');
      return null;
    }
    
    let motionName = customName;
    if (!motionName) {
      motionName = prompt('Enter a name for this motion:', motionNameFromData);
      if (!motionName) return null;
    }
    
    try {
      const response = await axios.post('/motions', {
        name: motionName,
        description: 'Saved from editor',
        duration: motionDuration,
        is_looping: motionLoop,
        animation_data: animationDataToSave,
        tags: ['custom'],
        is_public: false
      });
      
      alert(`✅ Motion "${motionName}" saved successfully!`);
      return response.data;
    } catch (error) {
      console.error('Failed to save motion:', error);
      alert('Failed to save motion. Please try again.');
      throw error;
    }
  };

  if (loading) {
    return (
      <div className="h-screen bg-gray-100 dark:bg-gray-900 flex items-center justify-center transition-colors duration-300">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginForm onLogin={setUser} />;
  }

  // Navigation wrapper component
  const AppContent = () => {
    const location = useLocation();
    
    return (
      <div className="h-screen flex flex-col bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-white overflow-hidden transition-colors duration-300">
        {/* Header */}
        <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-3 flex justify-between items-center transition-colors duration-300 shadow-sm">
          <div className="flex items-center space-x-8">
            <h1 className="text-xl font-bold text-gray-800 dark:text-white">🎬 Stick Figure Studio</h1>
            {/* In the header, add character type selector */}
            <div className="flex bg-gray-200 dark:bg-gray-700 rounded-lg p-1">
              <button
                onClick={() => {
                  setCharacterType(CHARACTER_TYPES.CLASSIC);
                  localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.CLASSIC);
                }}
                className={`px-3 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.CLASSIC ? 'bg-blue-500 text-white' : 'text-gray-700 dark:text-gray-300'}`}
              >
                🟢 Classic
              </button>
              <button
                onClick={() => {
                  setCharacterType(CHARACTER_TYPES.ADVANCED);
                  localStorage.setItem('preferredCharacterType', CHARACTER_TYPES.ADVANCED);
                }}
                className={`px-3 py-1 rounded text-xs ${characterType === CHARACTER_TYPES.ADVANCED ? 'bg-blue-500 text-white' : 'text-gray-700 dark:text-gray-300'}`}
              >
                🔥 Advanced
              </button>
            </div>
            <nav className="flex space-x-4">
              <Link to="/" className={`hover:text-blue-600 dark:hover:text-blue-400 transition-colors ${location.pathname === '/' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-400'}`}>
                Studio
              </Link>
              <Link to="/library" className={`hover:text-blue-600 dark:hover:text-blue-400 transition-colors ${location.pathname === '/library' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-400'}`}>
                Library
              </Link>
              <Link to="/scenes" className={`hover:text-blue-600 dark:hover:text-blue-400 transition-colors ${location.pathname === '/scenes' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-400'}`}>
                Multi-Character
              </Link>
              <Link to="/export" className={`hover:text-blue-600 dark:hover:text-blue-400 transition-colors ${location.pathname === '/export' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-400'}`}>
                Export
              </Link>
              <Link to="/exports" className={`hover:text-blue-600 dark:hover:text-blue-400 transition-colors ${location.pathname === '/exports' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-400'}`}>
                My Exports
              </Link>
              <button
                onClick={() => {
                  setEditingMotion(currentMotion);
                  setShowMotionEditor(true);
                }}
                className="flex items-center space-x-1 text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
              >
                <Sparkles size={16} />
                <span>Motion Editor</span>
              </button>
            </nav>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2 px-3 py-1 bg-gray-100 dark:bg-gray-700 rounded-lg">
              <User size={16} className="text-gray-600 dark:text-gray-400" />
              <span className="text-sm text-gray-700 dark:text-gray-300">{user.username}</span>
            </div>
            
            <button
              onClick={() => setPlaying(!isPlaying)}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg flex items-center space-x-2 transition-colors text-white"
            >
              {isPlaying ? <Square size={16} /> : <Play size={16} />}
              <span>{isPlaying ? 'Stop' : 'Play'}</span>
            </button>
            
            <button
              onClick={() => handleSaveMotion()}
              className="px-4 py-2 bg-green-500 hover:bg-green-600 dark:bg-green-600 dark:hover:bg-green-700 rounded-lg flex items-center space-x-2 transition-colors text-white"
            >
              <Save size={16} />
              <span>Save Motion</span>
            </button>
            
            <button
              onClick={handleLogout}
              className="px-4 py-2 bg-red-500 hover:bg-red-600 dark:bg-red-600 dark:hover:bg-red-700 rounded-lg flex items-center space-x-2 transition-colors text-white"
            >
              <LogOut size={16} />
              <span>Logout</span>
            </button>
            
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 bg-gray-200 dark:bg-gray-700 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
            >
              {darkMode ? <Sun size={20} className="text-yellow-500" /> : <Moon size={20} className="text-gray-700" />}
            </button>
          </div>
        </header>
        
        {/* Routes */}
        <Routes>
          <Route path="/" element={
            <MainStudio 
              user={user}
              onSaveMotion={handleSaveMotion}
              currentMotion={currentMotion}
              isPlaying={isPlaying}
              setPlaying={setPlaying}
              blendFactor={blendFactor}
              setBlendFactor={setBlendFactor}
              currentTime={currentTime}
              onTimeChange={setCurrentTime}
              duration={currentMotion?.duration || 2.0}
              characterType={characterType}
            />
          } />
          <Route path="/library" element={
            <div className="flex-1 p-8 overflow-y-auto">
              <MotionLibrary />
            </div>
          } />
          <Route path="/scenes" element={<SceneManager />} />
          <Route path="/export" element={<ExportPanel onClose={() => window.history.back()} />} />
          <Route path="/exports" element={
            <div className="flex-1 p-8 overflow-y-auto">
              <div className="max-w-4xl mx-auto">
                <h1 className="text-2xl font-bold mb-6">📁 My Exports</h1>
                <ExportsLibrary />
              </div>
            </div>
          } />
        </Routes>
      </div>
    );
  };

  return (
    <Router>
      {showMotionEditor && (
        <MotionEditor
          motion={editingMotion}
          onSave={async (newMotion) => {
            await handleSaveMotion(newMotion);
            setShowMotionEditor(false);
          }}
          onClose={() => setShowMotionEditor(false)}
        />
      )}
      <AppContent />
    </Router>
  );
}

export default App;



// import React, { useState, useEffect } from 'react';
// import { BrowserRouter as Router, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
// import { Canvas } from '@react-three/fiber';
// import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
// import axios from 'axios';
// import { StickFigure } from './components/StickFigure';
// import { MotionLibrary } from './components/MotionLibrary/MotionLibrary';
// import { ExportPanel } from './components/ExportPanel/ExportPanel';
// import { SceneManager } from './components/SceneManager';
// import { MotionEditor } from './components/MotionEditor/MotionEditor-1';
// import { LoginForm } from './components/Auth/LoginForm';
// import { useAnimationStore } from './stores/animationStore';
// import { Play, Square, Save, Sun, Moon, LogOut, User, Sparkles } from 'lucide-react';

// // Main Studio Component
// function MainStudio({ user, onSaveMotion, currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor }) {
//   return (
//     <div className="flex-1 flex overflow-hidden">
//       {/* 3D Canvas */}
//       <div className="flex-1 relative">
//         <Canvas shadows className="bg-gradient-to-b from-gray-900 to-gray-800">
//           <PerspectiveCamera makeDefault position={[5, 3, 5]} />
//           <OrbitControls enablePan enableZoom enableRotate />
          
//           <ambientLight intensity={0.5} />
//           <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
//           <pointLight position={[-2, 3, 4]} intensity={0.5} />
//           <spotLight position={[0, 5, 0]} intensity={0.3} />
          
//           <gridHelper args={[20, 20, '#3f51b5', '#1a1a2e']} position={[0, -1.5, 0]} />
          
//           <StickFigure 
//             motion={currentMotion}
//             isPlaying={isPlaying}
//             blendFactor={blendFactor}
//             color="#ffaa44"
//           />
//         </Canvas>
        
//         {/* Blend control */}
//         <div className="absolute bottom-4 left-4 right-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 backdrop-blur">
//           <label className="text-sm mb-1 block">Animation Blend</label>
//           <input
//             type="range"
//             min="0"
//             max="1"
//             step="0.01"
//             value={blendFactor}
//             onChange={(e) => setBlendFactor(parseFloat(e.target.value))}
//             className="w-full"
//           />
//           <div className="flex justify-between text-xs mt-1">
//             <span>Motion A</span>
//             <span>Blended</span>
//             <span>Motion B</span>
//           </div>
//         </div>
//       </div>
      
//       {/* Sidebar */}
//       <div className="w-80 bg-gray-800 border-l border-gray-700 p-4 overflow-y-auto">
//         <MotionLibrary />
//       </div>
//     </div>
//   );
// }

// function App() {
//   const [darkMode, setDarkMode] = useState(() => {
//     const saved = localStorage.getItem('darkMode');
//     return saved !== null ? JSON.parse(saved) : true;
//   });  
//   const [user, setUser] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const { currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor, setCurrentMotion } = useAnimationStore();
//   const [showMotionEditor, setShowMotionEditor] = useState(false);
//   const [editingMotion, setEditingMotion] = useState(null);

//   // Apply dark mode
//   useEffect(() => {
//     if (darkMode) {
//       document.documentElement.classList.add('dark');
//     } else {
//       document.documentElement.classList.remove('dark');
//     }
//     localStorage.setItem('darkMode', JSON.stringify(darkMode));
//   }, [darkMode]);

//   // Check authentication
//   useEffect(() => {
//     const token = localStorage.getItem('token');
//     const savedUser = localStorage.getItem('user');
    
//     if (token && savedUser) {
//       setUser(JSON.parse(savedUser));
//       axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
//       verifyToken();
//     } else {
//       setLoading(false);
//     }
//   }, []);

//   const verifyToken = async () => {
//     try {
//       await axios.get('/motions/prebuilt');
//       setLoading(false);
//     } catch (error) {
//       console.error('Token verification failed:', error);
//       localStorage.removeItem('token');
//       localStorage.removeItem('user');
//       delete axios.defaults.headers.common['Authorization'];
//       setUser(null);
//       setLoading(false);
//     }
//   };

//   const handleLogout = () => {
//     localStorage.removeItem('token');
//     localStorage.removeItem('user');
//     delete axios.defaults.headers.common['Authorization'];
//     setUser(null);
//     setCurrentMotion({
//       name: 'idle',
//       duration: 2.0,
//       loop: true,
//       bones: {
//         torso: {
//           rotation_z: [[0, 0], [1, 0.02], [2, 0]],
//           position_y: [[0, 0], [1, 0.01], [2, 0]]
//         },
//         left_arm: {
//           rotation_z: [[0, 0.1], [1, -0.1], [2, 0.1]]
//         },
//         right_arm: {
//           rotation_z: [[0, -0.1], [1, 0.1], [2, -0.1]]
//         }
//       }
//     });
//   };

//   const handleSaveMotion1 = async (motionData = null) => {
//     if (!user) {
//       alert('Please login to save motions');
//       return;
//     }

//     const motionToSave = motionData || currentMotion;
    
//     try {
//       const response = await axios.post('/motions', {
//         name: motionToSave.name || 'Custom Motion',
//         description: 'Saved from editor',
//         duration: motionToSave.duration || 2.0,
//         is_looping: motionToSave.loop || true,
//         animation_data: motionToSave,
//         tags: ['custom'],
//         is_public: false
//       });
      
//       alert('Motion saved successfully!');
//       return response.data;
//     } catch (error) {
//       console.error('Failed to save motion:', error);
//       alert('Failed to save motion. Please try again.');
//       throw error;
//     }
//   };

//   const handleSaveMotion2 = async (motionData = null, customName = null) => {
//     if (!user) {
//       alert('Please login to save motions');
//       return null;
//     }

//     const motionToSave = motionData || currentMotion;
//     console.log('Saving motion:', motionToSave);
//     if (!motionToSave || !motionToSave.bones) {
//       alert('Invalid motion data. Please ensure the motion has bone data before saving.');
//       return null;
//     }
    
//     // Prompt for custom name if not provided
//     let motionName = customName;
//     if (!motionName) {
//       motionName = prompt('Enter a name for this motion:', motionToSave.name || 'Custom Motion');
//       if (!motionName) return null; // User cancelled
//     }
    
//     try {
//       // Ensure animation_data has the correct structure
//       const animationData = {
//         name: motionName,
//         duration: motionToSave.duration || 2.0,
//         loop: motionToSave.loop !== false,
//         bones: motionToSave.bones || {}
//       };
      
//       const response = await axios.post('/motions', {
//         name: motionName || 'Custom Motion',
//         description: 'Saved from editor',
//         duration: animationData.duration || 2.0,
//         is_looping: animationData.loop || true,
//         animation_data: animationData,
//         tags: ['custom'],
//         is_public: false
//       });
      
//       alert(`✅ Motion "${motionName}" saved successfully!`);
//       return response.data;
//     } catch (error) {
//       console.error('Failed to save motion:', error);
//       alert('Failed to save motion. Please try again.');
//       throw error;
//     }
//   };
//   const handleSaveMotion = async (motionData = null, customName = null) => {
//     if (!user) {
//       alert('Please login to save motions');
//       return null;
//     }

//     // If motionData is provided (from editor), use it directly
//     let motionToSave = motionData;
    
//     // If no motionData provided, use currentMotion from store
//     if (!motionToSave) {
//       motionToSave = currentMotion;
//     }
    
//     console.log('Saving motion - full data:', motionToSave);
    
//     // Validate the motion data structure
//     if (!motionToSave) {
//       alert('No motion data to save');
//       return null;
//     }
    
//     // Check if bones exist (either in motionToSave directly or in animation_data)
//     let bonesData = null;
//     let motionDuration = motionToSave.duration || 2.0;
//     let motionLoop = motionToSave.loop !== false;
//     let motionNameFromData = motionToSave.name || 'Custom Motion';
    
//     if (motionToSave.bones) {
//       // Direct format
//       bonesData = motionToSave.bones;
//       console.log('Using direct bones format');
//     } else if (motionToSave.animation_data && motionToSave.animation_data.bones) {
//       // Nested format
//       bonesData = motionToSave.animation_data.bones;
//       motionDuration = motionToSave.animation_data.duration || motionDuration;
//       motionLoop = motionToSave.animation_data.loop !== false;
//       motionNameFromData = motionToSave.animation_data.name || motionNameFromData;
//       console.log('Using nested animation_data format');
//     }
    
//     if (!bonesData || Object.keys(bonesData).length === 0) {
//       console.error('No bones data found in:', motionToSave);
//       alert('Invalid motion data. The motion has no bone animations. Please add keyframes first.');
//       return null;
//     }
    
//     // Prompt for custom name if not provided
//     let motionName = customName;
//     if (!motionName) {
//       motionName = prompt('Enter a name for this motion:', motionNameFromData);
//       if (!motionName) return null;
//     }
    
//     try {
//       // Prepare animation data in the correct format for the backend
//       const animationData = {
//         name: motionName,
//         duration: motionDuration,
//         loop: motionLoop,
//         bones: bonesData
//       };
      
//       console.log('Sending to backend:', {
//         name: motionName,
//         duration: motionDuration,
//         is_looping: motionLoop,
//         animation_data: animationData
//       });
      
//       const response = await axios.post('/motions', {
//         name: motionName,
//         description: 'Saved from editor',
//         duration: motionDuration,
//         is_looping: motionLoop,
//         animation_data: animationData,
//         tags: ['custom'],
//         is_public: false
//       });
      
//       alert(`✅ Motion "${motionName}" saved successfully!`);
//       return response.data;
//     } catch (error) {
//       console.error('Failed to save motion:', error);
//       alert('Failed to save motion. Please try again.\n' + (error.response?.data?.error || error.message));
//       throw error;
//     }
//   };

//   if (loading) {
//     return (
//       <div className="h-screen bg-gray-900 flex items-center justify-center">
//         <div className="text-center">
//           <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
//           <p className="text-gray-400">Loading...</p>
//         </div>
//       </div>
//     );
//   }

//   if (!user) {
//     return <LoginForm onLogin={setUser} />;
//   }

//   // Navigation wrapper component
//   const AppContent = () => {
//     const location = useLocation();
    
//     return (
//       <div className="h-screen flex flex-col bg-gray-900 text-white overflow-hidden">
//         {/* Header */}
//         <header className="bg-gray-800 border-b border-gray-700 px-6 py-3 flex justify-between items-center">
//           <div className="flex items-center space-x-8">
//             <h1 className="text-xl font-bold">🎬 Stick Figure Studio</h1>
//             <nav className="flex space-x-4">
//               <Link to="/" className={`hover:text-blue-400 transition-colors ${location.pathname === '/' ? 'text-blue-400' : ''}`}>
//                 Studio
//               </Link>
//               <Link to="/library" className={`hover:text-blue-400 transition-colors ${location.pathname === '/library' ? 'text-blue-400' : ''}`}>
//                 Library
//               </Link>
//               <Link to="/scenes" className={`hover:text-blue-400 transition-colors ${location.pathname === '/scenes' ? 'text-blue-400' : ''}`}>
//                 Multi-Character
//               </Link>
//               <Link to="/export" className={`hover:text-blue-400 transition-colors ${location.pathname === '/export' ? 'text-blue-400' : ''}`}>
//                 Export
//               </Link>
//               <button
//                 onClick={() => {
//                   setEditingMotion(currentMotion);
//                   setShowMotionEditor(true);
//                 }}
//                 className="flex items-center space-x-1 text-purple-400 hover:text-purple-300 transition-colors"
//               >
//                 <Sparkles size={16} />
//                 <span>Motion Editor</span>
//               </button>
//             </nav>
//           </div>
          
//           <div className="flex items-center space-x-4">
//             <div className="flex items-center space-x-2 px-3 py-1 bg-gray-700 rounded-lg">
//               <User size={16} />
//               <span className="text-sm">{user.username}</span>
//             </div>
            
//             <button
//               onClick={() => setPlaying(!isPlaying)}
//               className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center space-x-2 transition-colors"
//             >
//               {isPlaying ? <Square size={16} /> : <Play size={16} />}
//               <span>{isPlaying ? 'Stop' : 'Play'}</span>
//             </button>
            
//             <button
//               onClick={() => handleSaveMotion()}
//               className="px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg flex items-center space-x-2 transition-colors"
//             >
//               <Save size={16} />
//               <span>Save Motion</span>
//             </button>
            
//             <button
//               onClick={handleLogout}
//               className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded-lg flex items-center space-x-2 transition-colors"
//             >
//               <LogOut size={16} />
//               <span>Logout</span>
//             </button>
            
//             <button
//               onClick={() => setDarkMode(!darkMode)}
//               className="p-2 bg-gray-700 rounded-lg hover:bg-gray-600 transition-colors"
//             >
//               {darkMode ? <Sun size={20} /> : <Moon size={20} />}
//             </button>
//           </div>
//         </header>
        
//         {/* Routes */}
//         <Routes>
//           <Route path="/" element={
//             <MainStudio 
//               user={user}
//               onSaveMotion={handleSaveMotion}
//               currentMotion={currentMotion}
//               isPlaying={isPlaying}
//               setPlaying={setPlaying}
//               blendFactor={blendFactor}
//               setBlendFactor={setBlendFactor}
//             />
//           } />
//           <Route path="/library" element={
//             <div className="flex-1 p-8 overflow-y-auto">
//               <MotionLibrary />
//             </div>
//           } />
//           <Route path="/scenes" element={<SceneManager />} />
//           <Route path="/export" element={<ExportPanel onClose={() => window.history.back()} />} />
//         </Routes>
//       </div>
//     );
//   };

//   return (
//     <Router>
//       {showMotionEditor && (
//         <MotionEditor
//           motion={editingMotion}
//           onSave={async (newMotion) => {
//             await handleSaveMotion(newMotion);
//             setShowMotionEditor(false);
//           }}
//           onClose={() => setShowMotionEditor(false)}
//         />
//       )}
//       <AppContent />
//     </Router>
//   );
// }

// export default App;

// // export default function App() {
// //   return (
// //     <div className="h-screen flex items-center justify-center bg-black">
// //       <h1 className="text-5xl text-green-400 font-bold">
// //         TAILWIND v3 WORKING
// //       </h1>
// //     </div>
// //   );
// // }

// // // // import React, { useState, useEffect } from 'react';
// // // // import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
// // // // import { Canvas } from '@react-three/fiber';
// // // // import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
// // // // import { StickFigure } from './components/StickFigure';
// // // // import { MotionLibrary } from './components/MotionLibrary';
// // // // import { ExportPanel } from './components/ExportPanel';
// // // // import { AnimationBlender } from './utils/animationBlender';
// // // // import { useAnimationStore } from './stores/animationStore';
// // // // import { Play, Square, Save, Download, Menu, Sun, Moon } from 'lucide-react';

// // // // function App() {
// // // //   const [darkMode, setDarkMode] = useState(true);
// // // //   const { currentMotion, isPlaying, setPlaying, blendFactor, setBlendFactor } = useAnimationStore();
  
// // // //   return (
// // // //     <Router>
// // // //       <div className={`${darkMode ? 'dark' : ''}`}>
// // // //         <div className="h-screen flex flex-col bg-gray-900 dark:bg-gray-900 text-white">
// // // //           {/* Header */}
// // // //           <header className="h-14 px-6 flex items-center justify-between
// // //   // bg-glass backdrop-blur-md border-b border-stroke
// // //   // shadow-soft">
// // // //             <div className="flex items-center space-x-4">
// // // //               <h1 className="text-xl font-bold">🎬 Stick Figure Studio</h1>
// // // //               <nav className="flex space-x-4">
// // // //                 <Link to="/" className="hover:text-blue-400">Studio</Link>
// // // //                 <Link to="/library" className="hover:text-blue-400">Motion Library</Link>
// // // //                 <Link to="/export" className="hover:text-blue-400">Export</Link>
// // // //               </nav>
// // // //             </div>
            
// // // //             <div className="flex items-center space-x-4">
// // // //               <button
// // // //                 onClick={() => setPlaying(!isPlaying)}
// // // //                 className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center space-x-2"
// // // //               >
// // // //                 {isPlaying ? <Square size={16} /> : <Play size={16} />}
// // // //                 <span>{isPlaying ? 'Stop' : 'Play'}</span>
// // // //               </button>
              
// // // //               <button className="px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg flex items-center space-x-2">
// // // //                 <Save size={16} />
// // // //                 <span>Save Motion</span>
// // // //               </button>
              
// // // //               <button
// // // //                 onClick={() => setDarkMode(!darkMode)}
// // // //                 className="p-2 bg-gray-700 rounded-lg hover:bg-gray-600"
// // // //               >
// // // //                 {darkMode ? <Sun size={20} /> : <Moon size={20} />}
// // // //               </button>
// // // //             </div>
// // // //           </header>
          
// // // //           {/* Main Content */}
// // // //           <div className="flex-1 flex">
// // // //             {/* 3D Canvas */}
// // // //             <div className="flex-1 relative">
// // // //               <Canvas shadows className="bg-gradient-to-b from-gray-900 to-gray-800">
// // // //                 <PerspectiveCamera makeDefault position={[5, 3, 5]} />
// // // //                 <OrbitControls enablePan enableZoom enableRotate />
                
// // // //                 {/* Lighting */}
// // // //                 <ambientLight intensity={0.5} />
// // // //                 <directionalLight position={[5, 10, 7]} intensity={1} castShadow />
// // // //                 <pointLight position={[-2, 3, 4]} intensity={0.5} />
// // // //                 <spotLight position={[0, 5, 0]} intensity={0.3} />
                
// // // //                 {/* Grid floor */}
// // // //                 <gridHelper args={[20, 20, '#3f51b5', '#1a1a2e']} position={[0, -1.5, 0]} />
                
// // // //                 {/* The Stick Figure */}
// // // //                 <StickFigure 
// // // //                   motion={currentMotion}
// // // //                   isPlaying={isPlaying}
// // // //                   blendFactor={blendFactor}
// // // //                   color="#ffaa44"
// // // //                 />
// // // //               </Canvas>
              
// // // //               {/* Blend control */}
// // // //               <div className="absolute bottom-4 left-4 right-4 bg-gray-800 bg-opacity-90 rounded-lg p-3 backdrop-blur">
// // // //                 <label className="text-sm mb-1 block">Animation Blend</label>
// // // //                 <input
// // // //                   type="range"
// // // //                   min="0"
// // // //                   max="1"
// // // //                   step="0.01"
// // // //                   value={blendFactor}
// // // //                   onChange={(e) => setBlendFactor(parseFloat(e.target.value))}
// // // //                   className="w-full"
// // // //                 />
// // // //                 <div className="flex justify-between text-xs mt-1">
// // // //                   <span>Motion A</span>
// // // //                   <span>Blended</span>
// // // //                   <span>Motion B</span>
// // // //                 </div>
// // // //               </div>
// // // //             </div>
            
// // // //             {/* Sidebar */}
// // // //             <div className="w-80 bg-gray-800 border-l border-gray-700 p-4 overflow-y-auto">
// // // //               <MotionLibrary />
// // // //             </div>
// // // //           </div>
// // // //         </div>
        
// // // //         <Routes>
// // // //           <Route path="/export" element={<ExportPanel />} />
// // // //         </Routes>
// // // //       </div>
// // // //     </Router>
// // // //   );
// // // // }

// // // // export default App;