import React, { useState, useRef, useEffect } from 'react';
import { Plus, Trash2, ZoomIn, ZoomOut } from 'lucide-react';

export function Timeline({ 
  duration, 
  currentTime, 
  keyframes = [], 
  onTimeChange, 
  onKeyframeAdd, 
    onKeyframeDelete,
  onDurationChange 
}) {
  const [zoom, setZoom] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const timelineRef = useRef();
  const scrollRef = useRef();
  
  const handleTimelineClick = (e) => {
    const rect = timelineRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    // Calculate position based on zoomed width
    const totalWidth = rect.width;
    const newTime = Math.max(0, Math.min(duration, (x / totalWidth) * duration));
    onTimeChange(newTime);
  };
  
  const handleTimelineDrag = (e) => {
    if (isDragging) {
      const rect = timelineRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const newTime = (x / rect.width) * duration;
      onTimeChange(newTime);
    }
  };
  
  useEffect(() => {
    const handleMouseMove = (e) => handleTimelineDrag(e);
    const handleMouseUp = () => setIsDragging(false);
    
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, duration]);
  
  // Calculate visible time range based on zoom
  const visibleStartTime = 0;
  const visibleEndTime = duration;
  const visibleDuration = visibleEndTime - visibleStartTime;
  
  const timeMarkers = [];
  // Adjust marker interval based on zoom level
  let markerInterval = 0.5;
  if (zoom > 1.5) markerInterval = 0.25;
  if (zoom > 2.5) markerInterval = 0.1;
  if (zoom < 0.8) markerInterval = 1;
  if (zoom < 0.5) markerInterval = 2;
  
  for (let t = 0; t <= duration; t += markerInterval) {
    timeMarkers.push(t);
  }
  
  // Calculate zoomed width percentage
  const zoomedWidthPercent = zoom * 100;
  
  return (
    <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 p-4 transition-colors duration-300">
      <div className="flex justify-between items-center mb-3">
        <div className="flex space-x-2">
          <button
            onClick={() => onDurationChange(Math.max(1, duration - 0.5))}
            className="px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded text-sm text-gray-700 dark:text-gray-300"
          >
            -0.5s
          </button>
          <span className="text-sm px-2 py-1 text-gray-700 dark:text-gray-300">Duration: {duration.toFixed(1)}s</span>
          <button
            onClick={() => onDurationChange(Math.min(10, duration + 0.5))}
            className="px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded text-sm text-gray-700 dark:text-gray-300"
          >
            +0.5s
          </button>
        </div>
        
        <div className="flex space-x-2">
          <button
            onClick={() => setZoom(z => Math.max(0.25, z - 0.25))}
            className="p-1 bg-gray-200 dark:bg-gray-700 rounded text-gray-700 dark:text-gray-300"
            title="Zoom Out"
          >
            <ZoomOut size={16} />
          </button>
          <span className="text-sm px-2 py-1 text-gray-700 dark:text-gray-300">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom(z => Math.min(4, z + 0.25))}
            className="p-1 bg-gray-200 dark:bg-gray-700 rounded text-gray-700 dark:text-gray-300"
            title="Zoom In"
          >
            <ZoomIn size={16} />
          </button>
        </div>
      </div>
      
      <div 
        ref={timelineRef}
        className="relative bg-gray-200 dark:bg-gray-700 rounded-lg cursor-pointer overflow-x-auto"
        style={{ height: '100px' }}
        onClick={handleTimelineClick}
        onMouseDown={() => setIsDragging(true)}
      >
        <div 
          className="relative h-full transition-all duration-200"
          style={{ width: `${zoomedWidthPercent}%`, minWidth: '100%' }}
        >
          {/* Time markers */}
          <div className="absolute top-0 left-0 right-0 h-6 border-b border-gray-300 dark:border-gray-600">
            {timeMarkers.map(t => (
              <div
                key={t}
                className="absolute text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap"
                style={{ left: `${(t / visibleDuration) * 100}%`, top: '4px' }}
              >
                {t.toFixed(1)}s
              </div>
            ))}
          </div>
          
          {/* Keyframes */}
          {keyframes.map((kf, idx) => (
            <div
              key={idx}
              className="absolute group"
              style={{ left: `${((kf.time - visibleStartTime) / visibleDuration) * 100}%`, top: '50%' }}
            >
              <div 
                className="w-4 h-4 bg-yellow-500 rounded-full -ml-2 -mt-2 cursor-pointer hover:scale-125 transition-transform"
                title={`Keyframe at ${kf.time.toFixed(2)}s`}
              />
              <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-1 hidden group-hover:block bg-gray-800 text-white rounded px-1 py-0.5 text-xs whitespace-nowrap z-20">
                {kf.time.toFixed(2)}s
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (onKeyframeDelete) onKeyframeDelete(kf.time);
                }}
                className="absolute -top-6 left-1/2 transform -translate-x-1/2 hidden group-hover:block bg-red-500 hover:bg-red-600 rounded p-0.5 text-white transition-colors"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          
          {/* Current time indicator */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10 cursor-ew-resize"
            style={{ left: `${((currentTime - visibleStartTime) / visibleDuration) * 100}%` }}
          >
            <div className="w-3 h-3 bg-red-500 rounded-full -ml-1 -mt-1" />
          </div>
        </div>
      </div>
      
      <div className="flex justify-center mt-3">
        <button
          onClick={onKeyframeAdd}
          className="px-3 py-1 bg-yellow-500 hover:bg-yellow-600 text-white rounded-lg text-sm flex items-center space-x-1 transition-colors"
        >
          <Plus size={14} />
          <span>Add Keyframe at {currentTime.toFixed(2)}s</span>
        </button>
      </div>
    </div>
  );
}









// import React, { useState, useRef, useEffect } from 'react';
// import { Plus, Trash2, ZoomIn, ZoomOut } from 'lucide-react';

// export function Timeline({ 
//   duration, 
//   currentTime, 
//   keyframes = [], 
//   onTimeChange, 
//   onKeyframeAdd, 
//   onKeyframeDelete,
//   onDurationChange 
// }) {
//   const [zoom, setZoom] = useState(1);
//   const [isDragging, setIsDragging] = useState(false);
//   const timelineRef = useRef();
  
//   const handleTimelineClick = (e) => {
//     const rect = timelineRef.current.getBoundingClientRect();
//     const x = e.clientX - rect.left;
//     const newTime = Math.max(0, Math.min(duration, (x / rect.width) * duration));
//     onTimeChange(newTime);
//   };
  
//   const handleTimelineDrag = (e) => {
//     if (isDragging) {
//       const rect = timelineRef.current.getBoundingClientRect();
//       const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
//       const newTime = (x / rect.width) * duration;
//       onTimeChange(newTime);
//     }
//   };
  
//   useEffect(() => {
//     const handleMouseMove = (e) => handleTimelineDrag(e);
//     const handleMouseUp = () => setIsDragging(false);
    
//     if (isDragging) {
//       window.addEventListener('mousemove', handleMouseMove);
//       window.addEventListener('mouseup', handleMouseUp);
//     }
    
//     return () => {
//       window.removeEventListener('mousemove', handleMouseMove);
//       window.removeEventListener('mouseup', handleMouseUp);
//     };
//   }, [isDragging, duration]);
  
//   const timeMarkers = [];
//   const markerInterval = Math.max(0.5, Math.floor(duration / 10));
//   for (let t = 0; t <= duration; t += markerInterval) {
//     timeMarkers.push(t);
//   }
  
//   return (
//     <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 p-4 transition-colors duration-300">
//       <div className="flex justify-between items-center mb-3">
//         <div className="flex space-x-2">
//           <button
//             onClick={() => onDurationChange(Math.max(1, duration - 0.5))}
//             className="px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded text-sm text-gray-700 dark:text-gray-300"
//           >
//             -0.5s
//           </button>
//           <span className="text-sm px-2 py-1 text-gray-700 dark:text-gray-300">Duration: {duration.toFixed(1)}s</span>
//           <button
//             onClick={() => onDurationChange(Math.min(10, duration + 0.5))}
//             className="px-2 py-1 bg-gray-200 dark:bg-gray-700 rounded text-sm text-gray-700 dark:text-gray-300"
//           >
//             +0.5s
//           </button>
//         </div>
        
//         <div className="flex space-x-2">
//           <button
//             onClick={() => setZoom(z => Math.max(0.5, z - 0.25))}
//             className="p-1 bg-gray-200 dark:bg-gray-700 rounded text-gray-700 dark:text-gray-300"
//           >
//             <ZoomOut size={16} />
//           </button>
//           <span className="text-sm px-2 py-1 text-gray-700 dark:text-gray-300">{Math.round(zoom * 100)}%</span>
//           <button
//             onClick={() => setZoom(z => Math.min(3, z + 0.25))}
//             className="p-1 bg-gray-200 dark:bg-gray-700 rounded text-gray-700 dark:text-gray-300"
//           >
//             <ZoomIn size={16} />
//           </button>
//         </div>
//       </div>
      
//       <div 
//         ref={timelineRef}
//         className="relative bg-gray-200 dark:bg-gray-700 rounded-lg cursor-pointer"
//         style={{ height: '100px' }}
//         onClick={handleTimelineClick}
//         onMouseDown={() => setIsDragging(true)}
//       >
//         <div 
//           className="relative h-full"
//           style={{ width: `${zoom * 100}%`, minWidth: '100%' }}
//         >
//           {/* Time markers */}
//           <div className="absolute top-0 left-0 right-0 h-6 border-b border-gray-300 dark:border-gray-600">
//             {timeMarkers.map(t => (
//               <div
//                 key={t}
//                 className="absolute text-xs text-gray-500 dark:text-gray-400"
//                 style={{ left: `${(t / duration) * 100}%`, top: '4px' }}
//               >
//                 {t.toFixed(1)}s
//               </div>
//             ))}
//           </div>
          
//           {/* Keyframes */}
//           {keyframes.map((kf, idx) => (
//             <div
//               key={idx}
//               className="absolute group"
//               style={{ left: `${(kf.time / duration) * 100}%`, top: '50%' }}
//             >
//               <div className="w-4 h-4 bg-yellow-500 rounded-full -ml-2 -mt-2 cursor-pointer hover:scale-125 transition-transform" />
//               <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-1 hidden group-hover:block bg-gray-800 text-white rounded px-1 py-0.5 text-xs whitespace-nowrap">
//                 {kf.time.toFixed(2)}s
//               </div>
//               <button
//                 onClick={(e) => {
//                   e.stopPropagation();
//                   onKeyframeDelete(kf.time);
//                 }}
//                 className="absolute -top-6 left-1/2 transform -translate-x-1/2 hidden group-hover:block bg-red-500 rounded p-0.5 text-white"
//               >
//                 <Trash2 size={12} />
//               </button>
//             </div>
//           ))}
          
//           {/* Current time indicator */}
//           <div
//             className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10 cursor-ew-resize"
//             style={{ left: `${(currentTime / duration) * 100}%` }}
//           >
//             <div className="w-3 h-3 bg-red-500 rounded-full -ml-1 -mt-1" />
//           </div>
//         </div>
//       </div>
      
//       <div className="flex justify-center mt-3">
//         <button
//           onClick={onKeyframeAdd}
//           className="px-3 py-1 bg-yellow-500 hover:bg-yellow-600 text-white rounded-lg text-sm flex items-center space-x-1"
//         >
//           <Plus size={14} />
//           <span>Add Keyframe at {currentTime.toFixed(2)}s</span>
//         </button>
//       </div>
//     </div>
//   );
// }




// // import React, { useState, useRef } from 'react';
// // import { Plus, Trash2, ZoomIn, ZoomOut, ChevronLeft, ChevronRight } from 'lucide-react';

// // export function Timeline({ 
// //   duration, 
// //   currentTime, 
// //   keyframes = [], 
// //   onTimeChange, 
// //   onKeyframeAdd, 
// //   onKeyframeDelete,
// //   onDurationChange 
// // }) {
// //   const [zoom, setZoom] = useState(1);
// //   const [scrollX, setScrollX] = useState(0);
// //   const timelineRef = useRef();
  
// //   const handleTimelineClick = (e) => {
// //     const rect = timelineRef.current.getBoundingClientRect();
// //     const x = e.clientX - rect.left;
// //     const newTime = (x / rect.width) * duration;
// //     onTimeChange(Math.min(duration, Math.max(0, newTime)));
// //   };
  
// //   const handleKeyframeDrag = (kfTime, e) => {
// //     const rect = timelineRef.current.getBoundingClientRect();
// //     const x = e.clientX - rect.left;
// //     const newTime = (x / rect.width) * duration;
// //     // Update keyframe time (would need to implement in parent)
// //     console.log('Move keyframe to:', newTime);
// //   };
  
// //   // Generate time markers
// //   const timeMarkers = [];
// //   const markerInterval = Math.max(0.5, Math.floor(duration / 10));
// //   for (let t = 0; t <= duration; t += markerInterval) {
// //     timeMarkers.push(t);
// //   }
  
// //   return (
// //     <div className="bg-gray-800 border-t border-gray-700 p-4">
// //       {/* Timeline controls */}
// //       <div className="flex justify-between items-center mb-3">
// //         <div className="flex space-x-2">
// //           <button
// //             onClick={() => onDurationChange(Math.max(1, duration - 0.5))}
// //             className="px-2 py-1 bg-gray-700 rounded text-sm"
// //           >
// //             -0.5s
// //           </button>
// //           <span className="text-sm px-2 py-1">Duration: {duration.toFixed(1)}s</span>
// //           <button
// //             onClick={() => onDurationChange(Math.min(10, duration + 0.5))}
// //             className="px-2 py-1 bg-gray-700 rounded text-sm"
// //           >
// //             +0.5s
// //           </button>
// //         </div>
        
// //         <div className="flex space-x-2">
// //           <button
// //             onClick={() => setZoom(z => Math.max(0.5, z - 0.25))}
// //             className="p-1 bg-gray-700 rounded"
// //           >
// //             <ZoomOut size={16} />
// //           </button>
// //           <span className="text-sm px-2 py-1">{Math.round(zoom * 100)}%</span>
// //           <button
// //             onClick={() => setZoom(z => Math.min(3, z + 0.25))}
// //             className="p-1 bg-gray-700 rounded"
// //           >
// //             <ZoomIn size={16} />
// //           </button>
// //         </div>
// //       </div>
      
// //       {/* Timeline ruler and track */}
// //       <div 
// //         ref={timelineRef}
// //         className="relative bg-gray-900 rounded-lg cursor-pointer"
// //         style={{ height: '120px', overflowX: 'auto' }}
// //         onClick={handleTimelineClick}
// //       >
// //         <div 
// //           className="relative h-full"
// //           style={{ width: `${zoom * 100}%`, minWidth: '100%' }}
// //         >
// //           {/* Time markers */}
// //           <div className="absolute top-0 left-0 right-0 h-6 border-b border-gray-700">
// //             {timeMarkers.map(t => (
// //               <div
// //                 key={t}
// //                 className="absolute text-xs text-gray-500"
// //                 style={{ left: `${(t / duration) * 100}%`, top: '4px' }}
// //               >
// //                 {t.toFixed(1)}s
// //               </div>
// //             ))}
// //           </div>
          
// //           {/* Keyframes */}
// //           {keyframes.map((kf, idx) => (
// //             <div
// //               key={idx}
// //               className="absolute group"
// //               style={{ left: `${(kf.time / duration) * 100}%`, top: '50%' }}
// //               draggable
// //               onDragEnd={(e) => handleKeyframeDrag(kf.time, e)}
// //             >
// //               <div className="relative">
// //                 <div className="w-4 h-4 bg-yellow-500 rounded-full -ml-2 -mt-2 cursor-move hover:scale-125 transition-transform" />
// //                 <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-1 hidden group-hover:block bg-gray-700 rounded px-1 py-0.5 text-xs whitespace-nowrap">
// //                   {kf.time.toFixed(2)}s
// //                 </div>
// //                 <button
// //                   onClick={(e) => {
// //                     e.stopPropagation();
// //                     onKeyframeDelete(kf.time);
// //                   }}
// //                   className="absolute -top-6 left-1/2 transform -translate-x-1/2 hidden group-hover:block bg-red-600 rounded p-0.5"
// //                 >
// //                   <Trash2 size={12} />
// //                 </button>
// //               </div>
// //             </div>
// //           ))}
          
// //           {/* Current time indicator */}
// //           <div
// //             className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10"
// //             style={{ left: `${(currentTime / duration) * 100}%` }}
// //           >
// //             <div className="w-3 h-3 bg-red-500 rounded-full -ml-1 -mt-1" />
// //           </div>
// //         </div>
// //       </div>
      
// //       {/* Timeline action buttons */}
// //       <div className="flex justify-center space-x-4 mt-3">
// //         <button
// //           onClick={onKeyframeAdd}
// //           className="px-3 py-1 bg-yellow-600 rounded-lg text-sm flex items-center space-x-1"
// //         >
// //           <Plus size={14} />
// //           <span>Add Keyframe at {currentTime.toFixed(2)}s</span>
// //         </button>
// //       </div>
// //     </div>
// //   );
// // }