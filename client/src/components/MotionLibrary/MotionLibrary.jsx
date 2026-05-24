import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAnimationStore } from '../../stores/animationStore';
import { Play, Save, Heart, Copy, MoreVertical, Loader } from 'lucide-react';

export function MotionLibrary() {
  const [motions, setMotions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { setCurrentMotion, currentMotion } = useAnimationStore();
  
  useEffect(() => {
    fetchMotions();
  }, []);
  
  const fetchMotions = async () => {
    try {
      setLoading(true);
      // Fetch pre-built motions (public, no auth needed)
      const prebuiltRes = await axios.get('/motions/prebuilt');
      
      // Try to fetch user motions if authenticated
      let userMotions = [];
      try {
        const userRes = await axios.get('/motions');
        userMotions = userRes.data;
      } catch (authError) {
        console.log('Not authenticated or no custom motions');
      }
      
      // Combine and deduplicate
      const allMotions = [...prebuiltRes.data, ...userMotions];
      const uniqueMotions = Array.from(new Map(allMotions.map(m => [m.id, m])).values());
      
      setMotions(uniqueMotions);
      setError(null);
    } catch (error) {
      console.error('Failed to fetch motions:', error);
      setError('Failed to load motions. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };
  
  const applyMotion = (motion) => {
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
    
    setCurrentMotion({
      ...motionData,
      id: motion.id,
      name: motion.name,
      duration: motion.duration,
      loop: motion.is_looping === 1 || motion.is_looping === true
    });
  };
  
  const handleDelete = async (motionId, e) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this motion?')) return;
    
    try {
      await axios.delete(`/motions/${motionId}`);
      setMotions(motions.filter(m => m.id !== motionId));
      alert('Motion deleted successfully');
    } catch (error) {
      console.error('Failed to delete motion:', error);
      alert('Failed to delete motion');
    }
  };
  
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader className="animate-spin" size={32} />
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="bg-red-600 bg-opacity-20 border border-red-600 rounded-lg p-4 text-center">
        <p className="text-red-400 text-sm">{error}</p>
        <button
          onClick={fetchMotions}
          className="mt-2 px-3 py-1 bg-red-600 rounded text-sm"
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
          onClick={fetchMotions}
          className="text-xs text-blue-400 hover:text-blue-300"
        >
          Refresh
        </button>
      </div>
      
      <div className="space-y-3">
        {motions.length === 0 ? (
          <div className="text-center text-gray-400 py-8">
            <p>No motions found</p>
            <p className="text-sm mt-2">Create your first motion!</p>
          </div>
        ) : (
          motions.map(motion => (
            <div
              key={motion.id}
              className={`bg-gray-700 rounded-lg p-3 cursor-pointer transition-all ${
                currentMotion?.id === motion.id ? 'ring-2 ring-blue-500 bg-gray-650' : 'hover:bg-gray-650'
              }`}
              onClick={() => applyMotion(motion)}
            >
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center space-x-2">
                    <h3 className="font-semibold">{motion.name}</h3>
                    {motion.type === 'prebuilt' && (
                      <span className="text-xs px-2 py-0.5 bg-blue-600 rounded-full">Official</span>
                    )}
                    {motion.type === 'custom' && (
                      <span className="text-xs px-2 py-0.5 bg-green-600 rounded-full">Custom</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">{motion.description || 'No description'}</p>
                  <div className="flex items-center space-x-3 mt-2 text-xs text-gray-400">
                    <span>⏱️ {motion.duration}s</span>
                    <span>{motion.is_looping ? '🔄 Looping' : '🔷 Once'}</span>
                    <span>👤 {motion.author?.username || 'System'}</span>
                    {motion.usage_count > 0 && (
                      <span>📊 Used {motion.usage_count} times</span>
                    )}
                  </div>
                </div>
                
                <div className="flex space-x-1">
                  <button
                    onClick={(e) => { e.stopPropagation(); applyMotion(motion); }}
                    className="p-1 hover:bg-gray-600 rounded transition-colors"
                    title="Apply motion"
                  >
                    <Play size={16} />
                  </button>
                  
                  {motion.type === 'custom' && (
                    <button
                      onClick={(e) => handleDelete(motion.id, e)}
                      className="p-1 hover:bg-red-600 rounded transition-colors"
                      title="Delete motion"
                    >
                      <MoreVertical size={16} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      
      <div className="mt-4 pt-4 border-t border-gray-700">
        <p className="text-xs text-gray-400 text-center">
          {motions.filter(m => m.type === 'prebuilt').length} pre-built • 
          {motions.filter(m => m.type === 'custom').length} custom motions
        </p>
      </div>
    </div>
  );
}

// import React, { useState, useEffect } from 'react';
// import axios from 'axios';
// import { useAnimationStore } from '../stores/animationStore';
// import { Play, Save, Heart, Copy, MoreVertical } from 'lucide-react';

// const API_URL = 'http://localhost:5000/api';

// export function MotionLibrary() {
//   const [motions, setMotions] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const { setCurrentMotion, currentMotion } = useAnimationStore();
  
//   useEffect(() => {
//     fetchMotions();
//   }, []);
  
//   const fetchMotions = async () => {
//     try {
//       // Get pre-built motions (public)
//       const prebuiltRes = await axios.get(`${API_URL}/prebuilt-motions`);
      
//       // Get user motions (requires auth - simplified for demo)
//       // For demo, we'll just use prebuilt
//       setMotions(prebuiltRes.data);
//       setLoading(false);
//     } catch (error) {
//       console.error('Failed to fetch motions:', error);
//       setLoading(false);
//     }
//   };
  
//   const applyMotion = (motion) => {
//     // Parse animation_data if it's a string
//     let motionData = motion.animation_data;
//     if (typeof motionData === 'string') {
//       motionData = JSON.parse(motionData);
//     }
    
//     setCurrentMotion({
//       ...motionData,
//       name: motion.name,
//       duration: motion.duration,
//       loop: motion.is_looping === 1 || motion.is_looping === true
//     });
//   };
  
//   if (loading) {
//     return (
//       <div className="flex items-center justify-center h-64">
//         <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
//       </div>
//     );
//   }
  
//   return (
//     <div>
//       <h2 className="text-lg font-bold mb-4">Motion Library</h2>
      
//       <div className="space-y-3">
//         {motions.map(motion => (
//           <div
//             key={motion.id}
//             className={`bg-gray-700 rounded-lg p-3 cursor-pointer transition-all ${
//               currentMotion?.name === motion.name ? 'ring-2 ring-blue-500 bg-gray-650' : 'hover:bg-gray-650'
//             }`}
//             onClick={() => applyMotion(motion)}
//           >
//             <div className="flex justify-between items-start">
//               <div className="flex-1">
//                 <h3 className="font-semibold">{motion.name}</h3>
//                 <p className="text-xs text-gray-400 mt-1">{motion.description || 'No description'}</p>
//                 <div className="flex items-center space-x-3 mt-2 text-xs text-gray-400">
//                   <span>⏱️ {motion.duration}s</span>
//                   <span>{motion.is_looping ? '🔄 Looping' : '🔷 Once'}</span>
//                   <span>👤 {motion.author_name || 'System'}</span>
//                 </div>
//               </div>
              
//               <div className="flex space-x-1">
//                 <button
//                   onClick={(e) => { e.stopPropagation(); applyMotion(motion); }}
//                   className="p-1 hover:bg-gray-600 rounded"
//                 >
//                   <Play size={16} />
//                 </button>
//                 <button className="p-1 hover:bg-gray-600 rounded">
//                   <Heart size={16} />
//                 </button>
//               </div>
//             </div>
//           </div>
//         ))}
//       </div>
      
//       {/* Create new motion button */}
//       <button className="w-full mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center justify-center space-x-2">
//         <Save size={16} />
//         <span>Save Current Motion</span>
//       </button>
//     </div>
//   );
// }