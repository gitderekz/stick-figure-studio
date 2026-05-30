import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import { useAnimationStore } from '../../stores/animationStore';
import { Play, Loader, Check, AlertCircle } from 'lucide-react';
import { apiCache } from '../../services/apiCache';

export function MotionLibrary() {
  const [motions, setMotions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const { setCurrentMotion, currentMotion } = useAnimationStore();
  const isMountedRef = useRef(true);
  
  // Stable fetch function - no dependencies that change
  const fetchMotions = useCallback(async () => {
    // Check cache first
    const cached = apiCache.get('motions');
    if (cached && isMountedRef.current) {
      setMotions(cached);
      setLoading(false);
      return;
    }
    
    try {
      if (isMountedRef.current) setLoading(true);
      if (isMountedRef.current) setError(null);
      
      const prebuiltRes = await axios.get('/motions/prebuilt');
      let userMotions = [];
      
      try {
        const userRes = await axios.get('/motions');
        userMotions = userRes.data;
      } catch (authError) {
        // Not authenticated - that's fine
      }
      
      const allMotions = [...prebuiltRes.data, ...userMotions];
      const uniqueMotions = Array.from(new Map(allMotions.map(m => [m.id, m])).values());
      
      // Store in cache
      apiCache.set('motions', uniqueMotions);
      
      if (isMountedRef.current) {
        setMotions(uniqueMotions);
        setLoading(false);
      }
    } catch (error) {
      console.error('Failed to fetch motions:', error);
      if (isMountedRef.current) {
        setError('Failed to load motions. Please refresh the page.');
        setLoading(false);
      }
    }
  }, []);
  
  // Stable applyMotion function - use ref to avoid recreation
  const applyMotion = useCallback((motion) => {
    setSelectedId(motion.id);
    
    // Parse animation_data if it's a string
    let motionData = motion.animation_data;
    if (typeof motionData === 'string') {
      try {
        motionData = JSON.parse(motionData);
      } catch (e) {
        console.error('Failed to parse motion data:', e);
        return;
      }
    }
    console.log('MotionData: ',motionData);
    
    // Validate motion data has either bones OR joints
    if (!motionData || (!motionData.bones && !motionData.joints)) {
      console.error('Invalid motion data: no bones or joints found', motionData);
      return;
    }
    
    // CRITICAL: Preserve rootPosition if it exists
    const rootPos = motionData.rootPosition || null;
    // Set current motion in store - handle both formats
    setCurrentMotion({
      id: motion.id,
      name: motion.name,
      duration: motion.duration || 2.0,
      loop: motion.is_looping === 1 || motion.is_looping === true,
      animation_data: motionData,
      bones: motionData.bones || null,
      joints: motionData.joints || null,
      rootPosition: rootPos  // Make sure rootPosition is passed
    });
  }, [setCurrentMotion]);
  
  // Fetch on mount only
  useEffect(() => {
    isMountedRef.current = true;
    fetchMotions();
    
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchMotions]);
  
  // Memoize motion list - only depends on motions and selectedId
  const motionList = useMemo(() => {
    return motions.map(motion => {
      const isSelected = currentMotion?.id === motion.id;
      const isCustom = motion.type === 'custom';
      const isPrebuilt = motion.type === 'prebuilt';
      
      return (
        <div
          key={motion.id}
          className={`rounded-lg p-3 cursor-pointer transition-all ${
            isSelected 
              ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-900/20' 
              : 'bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-650'
          }`}
          onClick={() => applyMotion(motion)}
        >
          <div className="flex justify-between items-start">
            <div className="flex-1 min-w-0">
              <div className="flex items-center space-x-2 flex-wrap gap-1">
                <h3 className="font-semibold text-sm truncate">{motion.name}</h3>
                {isPrebuilt && (
                  <span className="text-xs px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded-full">Official</span>
                )}
                {isCustom && (
                  <span className="text-xs px-1.5 py-0.5 bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded-full">Custom</span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                {motion.description || 'No description'}
              </p>
              <div className="flex items-center space-x-3 mt-2 text-xs text-gray-500 dark:text-gray-400">
                <span>⏱️ {motion.duration}s</span>
                <span>{motion.is_looping ? '🔄 Looping' : '🔷 Once'}</span>
                {motion.usage_count > 0 && <span>📊 Used {motion.usage_count} times</span>}
              </div>
            </div>
            
            <button
              onClick={(e) => { 
                e.stopPropagation(); 
                applyMotion(motion);
              }}
              className={`ml-2 p-2 rounded-lg transition-colors ${
                isSelected 
                  ? 'bg-blue-500 text-white' 
                  : 'bg-gray-200 dark:bg-gray-600 hover:bg-blue-500 hover:text-white'
              }`}
              title="Apply motion"
            >
              {isSelected ? <Check size={14} /> : <Play size={14} />}
            </button>
          </div>
        </div>
      );
    });
  }, [motions, currentMotion?.id, applyMotion]); // Remove currentMotion object dependency, only use id
  
  // Handle refresh
  const handleRefresh = useCallback(() => {
    apiCache.remove('motions');
    fetchMotions();
  }, [fetchMotions]);
  
  if (loading && motions.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader className="animate-spin" size={32} />
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 text-center">
        <AlertCircle className="mx-auto mb-2 text-red-500" size={24} />
        <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>
        <button
          onClick={handleRefresh}
          className="mt-2 px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600"
        >
          Retry
        </button>
      </div>
    );
  }
  
  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-bold">Motion Library</h2>
        <button
          onClick={handleRefresh}
          className="text-xs text-blue-500 dark:text-blue-400 hover:text-blue-600"
          disabled={loading}
        >
          {loading ? <Loader size={12} className="animate-spin" /> : 'Refresh'}
        </button>
      </div>
      
      <div className="space-y-2">
        {motionList.length === 0 ? (
          <div className="text-center text-gray-500 dark:text-gray-400 py-8">
            <p>No motions found</p>
            <p className="text-sm mt-2">Create your first motion in the editor!</p>
          </div>
        ) : (
          motionList
        )}
      </div>
      
      <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
        <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
          {motions.filter(m => m.type === 'prebuilt').length} pre-built • 
          {motions.filter(m => m.type === 'custom').length} custom motions
        </p>
      </div>
    </div>
  );
}







// import React, { useState, useEffect, useCallback, useMemo } from 'react';
// import axios from 'axios';
// import { useAnimationStore } from '../../stores/animationStore';
// import { Play, Save, Heart, Loader, Check, AlertCircle } from 'lucide-react';
// import { apiCache } from '../../services/apiCache';

// export function MotionLibrary() {
//   const [motions, setMotions] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState(null);
//   const [selectedId, setSelectedId] = useState(null);
//   const { setCurrentMotion, currentMotion } = useAnimationStore();
  
//   // Use useCallback to prevent re-creation of fetch function
//   const fetchMotions1 = useCallback(async () => {
//     try {
//       setLoading(true);
//       setError(null);
      
//       // Fetch pre-built motions
//       const prebuiltRes = await axios.get('/motions/prebuilt');
      
//       // Fetch user motions if authenticated
//       let userMotions = [];
//       try {
//         const userRes = await axios.get('/motions');
//         userMotions = userRes.data;
//       } catch (authError) {
//         console.log('Not authenticated or no custom motions');
//       }
      
//       // Combine and deduplicate by id
//       const allMotions = [...prebuiltRes.data, ...userMotions];
//       const uniqueMotions = Array.from(new Map(allMotions.map(m => [m.id, m])).values());
      
//       setMotions(uniqueMotions);
//     } catch (error) {
//       console.error('Failed to fetch motions:', error);
//       setError('Failed to load motions. Please refresh the page.');
//     } finally {
//       setLoading(false);
//     }
//   }, []);

//   const fetchMotions = useCallback(async () => {
//   // Check cache first
//   const cached = apiCache.get('motions');
//   if (cached) {
//     setMotions(cached);
//     setLoading(false);
//     return;
//   }
  
//   try {
//     setLoading(true);
//     setError(null);
    
//     const prebuiltRes = await axios.get('/motions/prebuilt');
//     let userMotions = [];
    
//     try {
//       const userRes = await axios.get('/motions');
//       userMotions = userRes.data;
//     } catch (authError) {
//       console.log('Not authenticated or no custom motions');
//     }
    
//     const allMotions = [...prebuiltRes.data, ...userMotions];
//     const uniqueMotions = Array.from(new Map(allMotions.map(m => [m.id, m])).values());
    
//     // Store in cache
//     apiCache.set('motions', uniqueMotions);
//     setMotions(uniqueMotions);
//   } catch (error) {
//     console.error('Failed to fetch motions:', error);
//     setError('Failed to load motions. Please refresh the page.');
//   } finally {
//     setLoading(false);
//   }
// }, []);
  
//   useEffect(() => {
//     fetchMotions();
//   }, [fetchMotions]);
  
//   // Apply motion with proper parsing - use useCallback
//   const applyMotion1 = useCallback((motion) => {
//     setSelectedId(motion.id);
    
//     // Parse animation_data if it's a string
//     let motionData = motion.animation_data;
//     if (typeof motionData === 'string') {
//       try {
//         motionData = JSON.parse(motionData);
//       } catch (e) {
//         console.error('Failed to parse motion data:', e);
//         return;
//       }
//     }
    
//     // Validate motion data has bones
//     if (!motionData || !motionData.bones) {
//       console.error('Invalid motion data: no bones found', motionData);
//       return;
//     }
    
//     // Set current motion in store
//     setCurrentMotion({
//       id: motion.id,
//       name: motion.name,
//       duration: motion.duration || 2.0,
//       loop: motion.is_looping === 1 || motion.is_looping === true,
//       bones: motionData.bones,
//       ...motionData
//     });
//   }, [setCurrentMotion]);

//   // Apply motion with proper parsing - use useCallback
//   const applyMotion = useCallback((motion) => {
//     setSelectedId(motion.id);
    
//     // Parse animation_data if it's a string
//     let motionData = motion.animation_data;
//     if (typeof motionData === 'string') {
//       try {
//         motionData = JSON.parse(motionData);
//       } catch (e) {
//         console.error('Failed to parse motion data:', e);
//         return;
//       }
//     }
    
//     // Validate motion data has either bones OR joints
//     if (!motionData || (!motionData.bones && !motionData.joints)) {
//       console.error('Invalid motion data: no bones or joints found', motionData);
//       return;
//     }
    
//     // Set current motion in store - handle both formats
//     setCurrentMotion({
//       id: motion.id,
//       name: motion.name,
//       duration: motion.duration || 2.0,
//       loop: motion.is_looping === 1 || motion.is_looping === true,
//       // Store the original data format
//       animation_data: motionData,
//       // Also provide bones for backward compatibility
//       bones: motionData.bones || null,
//       joints: motionData.joints || null
//     });
//   }, [setCurrentMotion]);
  
//   // Memoize motion list to prevent unnecessary re-renders
//   const motionList = useMemo(() => {
//     return motions.map(motion => {
//       const isSelected = currentMotion?.id === motion.id;
//       const isCustom = motion.type === 'custom';
//       const isPrebuilt = motion.type === 'prebuilt';
      
//       return (
//         <div
//           key={motion.id}
//           className={`rounded-lg p-3 cursor-pointer transition-all ${
//             isSelected 
//               ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-900/20' 
//               : 'bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-650'
//           }`}
//           onClick={() => applyMotion(motion)}
//         >
//           <div className="flex justify-between items-start">
//             <div className="flex-1 min-w-0">
//               <div className="flex items-center space-x-2 flex-wrap gap-1">
//                 <h3 className="font-semibold text-sm truncate">{motion.name}</h3>
//                 {isPrebuilt && (
//                   <span className="text-xs px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded-full">Official</span>
//                 )}
//                 {isCustom && (
//                   <span className="text-xs px-1.5 py-0.5 bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 rounded-full">Custom</span>
//                 )}
//               </div>
//               <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
//                 {motion.description || 'No description'}
//               </p>
//               <div className="flex items-center space-x-3 mt-2 text-xs text-gray-500 dark:text-gray-400">
//                 <span>⏱️ {motion.duration}s</span>
//                 <span>{motion.is_looping ? '🔄 Looping' : '🔷 Once'}</span>
//                 {motion.usage_count > 0 && <span>📊 Used {motion.usage_count} times</span>}
//               </div>
//             </div>
            
//             <button
//               onClick={(e) => { 
//                 e.stopPropagation(); 
//                 applyMotion(motion);
//               }}
//               className={`ml-2 p-2 rounded-lg transition-colors ${
//                 isSelected 
//                   ? 'bg-blue-500 text-white' 
//                   : 'bg-gray-200 dark:bg-gray-600 hover:bg-blue-500 hover:text-white'
//               }`}
//               title="Apply motion"
//             >
//               {isSelected ? <Check size={14} /> : <Play size={14} />}
//             </button>
//           </div>
//         </div>
//       );
//     });
//   }, [motions, currentMotion?.id, applyMotion]);
  
//   if (loading && motions.length === 0) {
//     return (
//       <div className="flex items-center justify-center h-64">
//         <Loader className="animate-spin" size={32} />
//       </div>
//     );
//   }
  
//   if (error) {
//     return (
//       <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 text-center">
//         <AlertCircle className="mx-auto mb-2 text-red-500" size={24} />
//         <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>
//         <button
//           onClick={fetchMotions}
//           className="mt-2 px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600"
//         >
//           Retry
//         </button>
//       </div>
//     );
//   }
  
//   return (
//     <div>
//       <div className="flex justify-between items-center mb-4">
//         <h2 className="text-lg font-bold">Motion Library</h2>
//         <button
//           onClick={fetchMotions}
//           className="text-xs text-blue-500 dark:text-blue-400 hover:text-blue-600"
//           disabled={loading}
//         >
//           {loading ? <Loader size={12} className="animate-spin" /> : 'Refresh'}
//         </button>
//       </div>
      
//       <div className="space-y-2">
//         {motionList.length === 0 ? (
//           <div className="text-center text-gray-500 dark:text-gray-400 py-8">
//             <p>No motions found</p>
//             <p className="text-sm mt-2">Create your first motion in the editor!</p>
//           </div>
//         ) : (
//           motionList
//         )}
//       </div>
      
//       <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
//         <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
//           {motions.filter(m => m.type === 'prebuilt').length} pre-built • 
//           {motions.filter(m => m.type === 'custom').length} custom motions
//         </p>
//       </div>
//     </div>
//   );
// }



// // import React, { useState, useEffect } from 'react';
// // import axios from 'axios';
// // import { useAnimationStore } from '../../stores/animationStore';
// // import { Play, Save, Heart, Copy, MoreVertical, Loader } from 'lucide-react';

// // export function MotionLibrary() {
// //   const [motions, setMotions] = useState([]);
// //   const [loading, setLoading] = useState(true);
// //   const [error, setError] = useState(null);
// //   const { setCurrentMotion, currentMotion } = useAnimationStore();
  
// //   useEffect(() => {
// //     fetchMotions();
// //   }, []);
  
// //   const fetchMotions = async () => {
// //     try {
// //       setLoading(true);
// //       // Fetch pre-built motions (public, no auth needed)
// //       const prebuiltRes = await axios.get('/motions/prebuilt');
      
// //       // Try to fetch user motions if authenticated
// //       let userMotions = [];
// //       try {
// //         const userRes = await axios.get('/motions');
// //         userMotions = userRes.data;
// //       } catch (authError) {
// //         console.log('Not authenticated or no custom motions');
// //       }
      
// //       // Combine and deduplicate
// //       const allMotions = [...prebuiltRes.data, ...userMotions];
// //       const uniqueMotions = Array.from(new Map(allMotions.map(m => [m.id, m])).values());
      
// //       setMotions(uniqueMotions);
// //       setError(null);
// //     } catch (error) {
// //       console.error('Failed to fetch motions:', error);
// //       setError('Failed to load motions. Please check your connection.');
// //     } finally {
// //       setLoading(false);
// //     }
// //   };
  
// //   const applyMotion = (motion) => {
// //     // Parse animation_data if it's a string
// //     let motionData = motion.animation_data;
// //     if (typeof motionData === 'string') {
// //       try {
// //         motionData = JSON.parse(motionData);
// //       } catch (e) {
// //         console.error('Failed to parse motion data:', e);
// //         return;
// //       }
// //     }
    
// //     setCurrentMotion({
// //       ...motionData,
// //       id: motion.id,
// //       name: motion.name,
// //       duration: motion.duration,
// //       loop: motion.is_looping === 1 || motion.is_looping === true
// //     });
// //   };
  
// //   const handleDelete = async (motionId, e) => {
// //     e.stopPropagation();
// //     if (!confirm('Are you sure you want to delete this motion?')) return;
    
// //     try {
// //       await axios.delete(`/motions/${motionId}`);
// //       setMotions(motions.filter(m => m.id !== motionId));
// //       alert('Motion deleted successfully');
// //     } catch (error) {
// //       console.error('Failed to delete motion:', error);
// //       alert('Failed to delete motion');
// //     }
// //   };
  
// //   if (loading) {
// //     return (
// //       <div className="flex items-center justify-center h-64">
// //         <Loader className="animate-spin" size={32} />
// //       </div>
// //     );
// //   }
  
// //   if (error) {
// //     return (
// //       <div className="bg-red-600 bg-opacity-20 border border-red-600 rounded-lg p-4 text-center">
// //         <p className="text-red-400 text-sm">{error}</p>
// //         <button
// //           onClick={fetchMotions}
// //           className="mt-2 px-3 py-1 bg-red-600 rounded text-sm"
// //         >
// //           Retry
// //         </button>
// //       </div>
// //     );
// //   }
  
// //   return (
// //     <div>
// //       <div className="flex justify-between items-center mb-4">
// //         <h2 className="text-lg font-bold">Motion Library</h2>
// //         <button
// //           onClick={fetchMotions}
// //           className="text-xs text-blue-400 hover:text-blue-300"
// //         >
// //           Refresh
// //         </button>
// //       </div>
      
// //       <div className="space-y-3">
// //         {motions.length === 0 ? (
// //           <div className="text-center text-gray-400 py-8">
// //             <p>No motions found</p>
// //             <p className="text-sm mt-2">Create your first motion!</p>
// //           </div>
// //         ) : (
// //           motions.map(motion => (
// //             <div
// //               key={motion.id}
// //               className={`bg-gray-700 rounded-lg p-3 cursor-pointer transition-all ${
// //                 currentMotion?.id === motion.id ? 'ring-2 ring-blue-500 bg-gray-650' : 'hover:bg-gray-650'
// //               }`}
// //               onClick={() => applyMotion(motion)}
// //             >
// //               <div className="flex justify-between items-start">
// //                 <div className="flex-1">
// //                   <div className="flex items-center space-x-2">
// //                     <h3 className="font-semibold">{motion.name}</h3>
// //                     {motion.type === 'prebuilt' && (
// //                       <span className="text-xs px-2 py-0.5 bg-blue-600 rounded-full">Official</span>
// //                     )}
// //                     {motion.type === 'custom' && (
// //                       <span className="text-xs px-2 py-0.5 bg-green-600 rounded-full">Custom</span>
// //                     )}
// //                   </div>
// //                   <p className="text-xs text-gray-400 mt-1">{motion.description || 'No description'}</p>
// //                   <div className="flex items-center space-x-3 mt-2 text-xs text-gray-400">
// //                     <span>⏱️ {motion.duration}s</span>
// //                     <span>{motion.is_looping ? '🔄 Looping' : '🔷 Once'}</span>
// //                     <span>👤 {motion.author?.username || 'System'}</span>
// //                     {motion.usage_count > 0 && (
// //                       <span>📊 Used {motion.usage_count} times</span>
// //                     )}
// //                   </div>
// //                 </div>
                
// //                 <div className="flex space-x-1">
// //                   <button
// //                     onClick={(e) => { e.stopPropagation(); applyMotion(motion); }}
// //                     className="p-1 hover:bg-gray-600 rounded transition-colors"
// //                     title="Apply motion"
// //                   >
// //                     <Play size={16} />
// //                   </button>
                  
// //                   {motion.type === 'custom' && (
// //                     <button
// //                       onClick={(e) => handleDelete(motion.id, e)}
// //                       className="p-1 hover:bg-red-600 rounded transition-colors"
// //                       title="Delete motion"
// //                     >
// //                       <MoreVertical size={16} />
// //                     </button>
// //                   )}
// //                 </div>
// //               </div>
// //             </div>
// //           ))
// //         )}
// //       </div>
      
// //       <div className="mt-4 pt-4 border-t border-gray-700">
// //         <p className="text-xs text-gray-400 text-center">
// //           {motions.filter(m => m.type === 'prebuilt').length} pre-built • 
// //           {motions.filter(m => m.type === 'custom').length} custom motions
// //         </p>
// //       </div>
// //     </div>
// //   );
// // }

// // // import React, { useState, useEffect } from 'react';
// // // import axios from 'axios';
// // // import { useAnimationStore } from '../stores/animationStore';
// // // import { Play, Save, Heart, Copy, MoreVertical } from 'lucide-react';

// // // const API_URL = 'http://localhost:5000/api';

// // // export function MotionLibrary() {
// // //   const [motions, setMotions] = useState([]);
// // //   const [loading, setLoading] = useState(true);
// // //   const { setCurrentMotion, currentMotion } = useAnimationStore();
  
// // //   useEffect(() => {
// // //     fetchMotions();
// // //   }, []);
  
// // //   const fetchMotions = async () => {
// // //     try {
// // //       // Get pre-built motions (public)
// // //       const prebuiltRes = await axios.get(`${API_URL}/prebuilt-motions`);
      
// // //       // Get user motions (requires auth - simplified for demo)
// // //       // For demo, we'll just use prebuilt
// // //       setMotions(prebuiltRes.data);
// // //       setLoading(false);
// // //     } catch (error) {
// // //       console.error('Failed to fetch motions:', error);
// // //       setLoading(false);
// // //     }
// // //   };
  
// // //   const applyMotion = (motion) => {
// // //     // Parse animation_data if it's a string
// // //     let motionData = motion.animation_data;
// // //     if (typeof motionData === 'string') {
// // //       motionData = JSON.parse(motionData);
// // //     }
    
// // //     setCurrentMotion({
// // //       ...motionData,
// // //       name: motion.name,
// // //       duration: motion.duration,
// // //       loop: motion.is_looping === 1 || motion.is_looping === true
// // //     });
// // //   };
  
// // //   if (loading) {
// // //     return (
// // //       <div className="flex items-center justify-center h-64">
// // //         <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
// // //       </div>
// // //     );
// // //   }
  
// // //   return (
// // //     <div>
// // //       <h2 className="text-lg font-bold mb-4">Motion Library</h2>
      
// // //       <div className="space-y-3">
// // //         {motions.map(motion => (
// // //           <div
// // //             key={motion.id}
// // //             className={`bg-gray-700 rounded-lg p-3 cursor-pointer transition-all ${
// // //               currentMotion?.name === motion.name ? 'ring-2 ring-blue-500 bg-gray-650' : 'hover:bg-gray-650'
// // //             }`}
// // //             onClick={() => applyMotion(motion)}
// // //           >
// // //             <div className="flex justify-between items-start">
// // //               <div className="flex-1">
// // //                 <h3 className="font-semibold">{motion.name}</h3>
// // //                 <p className="text-xs text-gray-400 mt-1">{motion.description || 'No description'}</p>
// // //                 <div className="flex items-center space-x-3 mt-2 text-xs text-gray-400">
// // //                   <span>⏱️ {motion.duration}s</span>
// // //                   <span>{motion.is_looping ? '🔄 Looping' : '🔷 Once'}</span>
// // //                   <span>👤 {motion.author_name || 'System'}</span>
// // //                 </div>
// // //               </div>
              
// // //               <div className="flex space-x-1">
// // //                 <button
// // //                   onClick={(e) => { e.stopPropagation(); applyMotion(motion); }}
// // //                   className="p-1 hover:bg-gray-600 rounded"
// // //                 >
// // //                   <Play size={16} />
// // //                 </button>
// // //                 <button className="p-1 hover:bg-gray-600 rounded">
// // //                   <Heart size={16} />
// // //                 </button>
// // //               </div>
// // //             </div>
// // //           </div>
// // //         ))}
// // //       </div>
      
// // //       {/* Create new motion button */}
// // //       <button className="w-full mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center justify-center space-x-2">
// // //         <Save size={16} />
// // //         <span>Save Current Motion</span>
// // //       </button>
// // //     </div>
// // //   );
// // // }