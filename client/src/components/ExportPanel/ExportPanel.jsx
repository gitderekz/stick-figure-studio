// client/src/components/ExportPanel/ExportPanel.jsx
import React, { useState, useRef, useEffect } from 'react';
import { useAnimationStore } from '../../stores/animationStore';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import axios from 'axios';
import { StickFigure } from '../StickFigure';
import { Canvas } from '@react-three/fiber';
import { Download, Video, FileVideo, Loader, X, Play, Square, Cpu } from 'lucide-react';
import { ExportsLibrary } from './ExportsLibrary';

export function ExportPanel({ onClose }) {
  const { currentMotion, isPlaying, setPlaying, currentTime, setCurrentTime } = useAnimationStore();
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [format, setFormat] = useState('mp4');
  const [algorithm, setAlgorithm] = useState('external');
  const [exportMethod, setExportMethod] = useState('server');
  const [error, setError] = useState(null);
  const [previewTime, setPreviewTime] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const ffmpegRef = useRef(null);
  const previewIntervalRef = useRef(null);
  const [activeTab, setActiveTab] = useState('export');

  const algorithmOptions = [
    { 
      value: 'single', 
      label: 'Single-Frame (Most Accurate)', 
      description: 'Slowest, seeks to exact time for each frame, best quality',
      icon: '🎯'
    },
    { 
      value: 'external', 
      label: 'External-Trigger (Balanced)', 
      description: 'Medium speed, reliable timing, recommended for general use',
      icon: '⚖️'
    },
    { 
      value: 'continuous', 
      label: 'Continuous (Fastest)', 
      description: 'Fastest, continuous animation capture, good for previews',
      icon: '⚡'
    }
  ];

  const getThreeCanvas = () => {
    const canvas = document.querySelector('canvas');
    if (canvas && canvas.parentElement?.parentElement?.className?.includes('Canvas')) {
      return canvas;
    }
    const threeCanvas = Array.from(document.querySelectorAll('canvas')).find(
      c => c.width > 100 && c.height > 100
    );
    return threeCanvas || canvas;
  };

  useEffect(() => {
    if (isPreviewPlaying) {
      previewIntervalRef.current = setInterval(() => {
        setPreviewTime(prev => {
          const next = prev + 0.033;
          if (next >= (currentMotion?.duration || 2)) {
            if (currentMotion?.loop) {
              return 0;
            } else {
              setIsPreviewPlaying(false);
              return currentMotion?.duration || 2;
            }
          }
          return next;
        });
      }, 33);
    } else {
      if (previewIntervalRef.current) {
        clearInterval(previewIntervalRef.current);
      }
    }
    return () => {
      if (previewIntervalRef.current) clearInterval(previewIntervalRef.current);
    };
  }, [isPreviewPlaying, currentMotion]);

  const exportBrowser = async () => {
    setExporting(true);
    setProgress(0);
    setError(null);
    
    try {
      const canvas = getThreeCanvas();
      if (!canvas) throw new Error('Canvas not found');
      
      const ffmpeg = new FFmpeg();
      ffmpegRef.current = ffmpeg;
      
      ffmpeg.on('log', ({ message }) => console.log('FFmpeg:', message));
      ffmpeg.on('progress', ({ progress: prog }) => setProgress(Math.round(prog * 100)));
      
      await ffmpeg.load({
        coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.js',
        wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.wasm',
      });
      
      const duration = currentMotion?.duration || 2;
      const fps = 30;
      const totalFrames = Math.ceil(duration * fps);
      
      const wasPlaying = isPlaying;
      const originalTime = currentTime;
      if (wasPlaying) setPlaying(false);
      
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = canvas.width;
      tempCanvas.height = canvas.height;
      const tempCtx = tempCanvas.getContext('2d');
      
      for (let i = 0; i <= totalFrames; i++) {
        const time = (i / totalFrames) * duration;
        setCurrentTime(time);
        await new Promise(resolve => setTimeout(resolve, 50));
        
        tempCtx.drawImage(canvas, 0, 0);
        const dataUrl = tempCanvas.toDataURL('image/png');
        const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
        
        await ffmpeg.writeFile(`frame_${i.toString().padStart(4, '0')}.png`, Buffer.from(base64Data, 'base64'));
        setProgress(Math.round((i / totalFrames) * 60));
      }
      
      setCurrentTime(originalTime);
      if (wasPlaying) setPlaying(true);
      setProgress(70);
      
      const outputFile = `output.${format}`;
      await ffmpeg.exec([
        '-framerate', fps.toString(),
        '-pattern_type', 'glob',
        '-i', 'frame_*.png',
        '-c:v', format === 'mp4' ? 'libx264' : format === 'webm' ? 'libvpx-vp9' : 'gif',
        '-pix_fmt', 'yuv420p',
        '-y', outputFile
      ]);
      
      setProgress(90);
      const data = await ffmpeg.readFile(outputFile);
      const blob = new Blob([data], { type: format === 'mp4' ? 'video/mp4' : format === 'webm' ? 'video/webm' : 'image/gif' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `stickman_animation_${Date.now()}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setProgress(100);
      
      const files = await ffmpeg.listDir('/');
      for (const file of files) {
        if (file.name.startsWith('frame_')) await ffmpeg.deleteFile(file.name);
      }
      await ffmpeg.deleteFile(outputFile);
      
      setTimeout(() => setExporting(false), 1000);
      
    } catch (error) {
      console.error('Export failed:', error);
      setError('Export failed: ' + error.message);
      setExporting(false);
    }
  };
  
  const exportServer = async () => {
    setExporting(true);
    setError(null);
    setProgress(0);
    
    try {
      const token = localStorage.getItem('token');
      if (!token) throw new Error('Not authenticated. Please login again.');
      
      const response = await axios.post(`/export?algorithm=${algorithm}`, {
        motion_id: currentMotion?.id,
        format: format,
        options: {
          fps: 30,
          quality: 'high',
          resolution: '1920x1080',
          algorithm: algorithm
        }
      }, {
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      const { job_id } = response.data;
      
      const pollInterval = setInterval(async () => {
        try {
          const statusRes = await axios.get(`/export/${job_id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          
          if (statusRes.data.status === 'completed') {
            clearInterval(pollInterval);
            setProgress(100);
            if (statusRes.data.output_url) {
              const backendUrl = 'http://localhost:5000';
              window.open(`${backendUrl}${statusRes.data.output_url}`, '_blank');
            }
            setTimeout(() => {
              setExporting(false);
              alert(`Export completed using ${algorithm} algorithm!\n${statusRes.data.error_message || ''}`);
            }, 1000);
            
          } else if (statusRes.data.status === 'failed') {
            clearInterval(pollInterval);
            setExporting(false);
            setError('Export failed: ' + (statusRes.data.error_message || 'Unknown error'));
          } else {
            const progressMatch = statusRes.data.error_message?.match(/(\d+)%/);
            if (progressMatch) {
              setProgress(parseInt(progressMatch[1]));
            } else {
              setProgress(prev => Math.min(prev + 5, 90));
            }
          }
        } catch (err) {
          clearInterval(pollInterval);
          setExporting(false);
          setError('Failed to check export status: ' + err.message);
        }
      }, 2000);
      
    } catch (error) {
      console.error('Server export failed:', error);
      setError(error.response?.data?.error || error.message || 'Failed to start server export.');
      setExporting(false);
    }
  };
  
  const handleExport = () => {
    if (!currentMotion) {
      setError('No animation selected. Please select a motion first.');
      return;
    }
    
    if (exportMethod === 'browser') {
      exportBrowser();
    } else {
      exportServer();
    }
  };
  
  const handlePreviewPlayPause = () => {
    if (isPreviewPlaying) {
      setIsPreviewPlaying(false);
    } else {
      setPreviewTime(0);
      setIsPreviewPlaying(true);
    }
  };
  
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-xl p-6 w-[600px] max-w-[90vw] max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold">Export Animation</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
            <X size={20} />
          </button>
        </div>
        
        <div className="flex border-b border-gray-700 mb-4">
          <button
            onClick={() => setActiveTab('export')}
            className={`flex-1 py-2 ${activeTab === 'export' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-400'}`}
          >
            New Export
          </button>
          <button
            onClick={() => setActiveTab('library')}
            className={`flex-1 py-2 ${activeTab === 'library' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-400'}`}
          >
            My Exports
          </button>
        </div>
        
        {activeTab === 'export' ? (
          <>
            {/* Preview Section */}
            <div className="mb-4 p-3 bg-gray-900 rounded-lg">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-semibold">Preview</span>
                <span className="text-xs text-gray-400">
                  {previewTime.toFixed(2)}s / {(currentMotion?.duration || 2).toFixed(2)}s
                </span>
              </div>
              
              <div className="bg-gray-950 rounded-lg overflow-hidden" style={{ height: '200px', position: 'relative' }}>
                {currentMotion && (
                  <Canvas 
                    camera={{ position: [3, 2.5, 4], fov: 45 }}
                    style={{ background: '#1a1a2e', height: '200px' }}
                  >
                    <ambientLight intensity={0.6} />
                    <directionalLight position={[5, 10, 7]} intensity={1} />
                    <pointLight position={[-2, 3, 4]} intensity={0.5} />
                    <gridHelper args={[10, 20, '#3f51b5', '#2a2a4e']} position={[0, 0, 0]} />
                    <StickFigure 
                      motion={currentMotion}
                      isPlaying={isPreviewPlaying}
                      color="#ffaa44"
                      opacity={1}
                    />
                  </Canvas>
                )}
              </div>
              
              <div className="flex space-x-2 mt-2">
                <button
                  onClick={handlePreviewPlayPause}
                  className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center space-x-1 text-sm"
                >
                  {isPreviewPlaying ? <Square size={14} /> : <Play size={14} />}
                  <span>{isPreviewPlaying ? 'Stop' : 'Play'}</span>
                </button>
                <input
                  type="range"
                  min="0"
                  max={currentMotion?.duration || 2}
                  step="0.01"
                  value={previewTime}
                  onChange={(e) => {
                    setPreviewTime(parseFloat(e.target.value));
                    if (isPreviewPlaying) setIsPreviewPlaying(false);
                  }}
                  className="flex-1"
                />
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Animation: {currentMotion?.name || 'No motion selected'}
              </p>
            </div>
            
            {error && (
              <div className="bg-red-600 bg-opacity-20 border border-red-600 rounded-lg p-3 mb-4">
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            )}
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm mb-2">Export Method</label>
                <div className="flex space-x-2">
                  <button
                    onClick={() => setExportMethod('browser')}
                    className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
                      exportMethod === 'browser' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
                    }`}
                  >
                    <Video size={16} />
                    <span>Browser (FFmpeg.wasm)</span>
                  </button>
                  <button
                    onClick={() => setExportMethod('server')}
                    className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
                      exportMethod === 'server' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
                    }`}
                  >
                    <FileVideo size={16} />
                    <span>Server (Puppeteer)</span>
                  </button>
                </div>
              </div>
              
              <div>
                <label className="block text-sm mb-2">Format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="mp4">MP4 (H.264) - Best quality</option>
                  <option value="webm">WebM (VP9) - Smaller size</option>
                  <option value="gif">GIF - Animated image</option>
                </select>
              </div>
              
              {exportMethod === 'server' && (
                <div>
                  <label className="block text-sm mb-2 flex items-center space-x-2">
                    <Cpu size={16} />
                    <span>Rendering Algorithm</span>
                  </label>
                  <select
                    value={algorithm}
                    onChange={(e) => setAlgorithm(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {algorithmOptions.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.icon} {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-400 mt-1">
                    {algorithmOptions.find(opt => opt.value === algorithm)?.description}
                  </p>
                </div>
              )}
              
              {exporting && (
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Exporting... ({algorithmOptions.find(opt => opt.value === algorithm)?.icon || '📹'} {algorithm})</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
                    <div className="bg-blue-600 h-full transition-all duration-300" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              )}
              
              <div className="bg-gray-900 rounded-lg p-3 text-sm">
                <p className="text-gray-400">Current Animation:</p>
                <p className="font-semibold">{currentMotion?.name || 'No animation selected'}</p>
                <p className="text-xs text-gray-400 mt-1">
                  Duration: {currentMotion?.duration || 0}s | 
                  Est. frames: {Math.ceil((currentMotion?.duration || 0) * 30)}
                </p>
              </div>
              
              <div className="flex space-x-3">
                <button
                  onClick={handleExport}
                  disabled={exporting || !currentMotion}
                  className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {exporting ? <Loader size={16} className="animate-spin" /> : <Download size={16} />}
                  <span>{exporting ? 'Exporting...' : 'Export'}</span>
                </button>
                <button onClick={onClose} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors">
                  Cancel
                </button>
              </div>
              
              {exportMethod === 'server' && (
                <div className="bg-blue-900 bg-opacity-20 border border-blue-700 rounded-lg p-2 text-xs">
                  <p className="text-blue-300 font-semibold mb-1">📊 Algorithm Comparison:</p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-1 rounded bg-gray-800">
                      <span className="block font-bold">🎯 Single-Frame</span>
                      <span className="text-gray-400">Most Accurate</span>
                      <span className="text-xs text-gray-500">~100ms/frame</span>
                    </div>
                    <div className="p-1 rounded bg-gray-800">
                      <span className="block font-bold">⚖️ External</span>
                      <span className="text-gray-400">Balanced</span>
                      <span className="text-xs text-gray-500">~60ms/frame</span>
                    </div>
                    <div className="p-1 rounded bg-gray-800">
                      <span className="block font-bold">⚡ Continuous</span>
                      <span className="text-gray-400">Fastest</span>
                      <span className="text-xs text-gray-500">~10ms/frame</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <ExportsLibrary />
        )}
      </div>
    </div>
  );
}









// // client/src/components/ExportPanel/ExportPanel.jsx
// import React, { useState, useRef, useEffect } from 'react';
// import { useAnimationStore } from '../../stores/animationStore';
// import { FFmpeg } from '@ffmpeg/ffmpeg';
// import { toBlobURL } from '@ffmpeg/util';
// import axios from 'axios';
// import { StickFigure } from '../StickFigure';
// import { Canvas } from '@react-three/fiber';
// import { Download, Video, FileVideo, Loader, X, Play, Square, Cpu } from 'lucide-react';
// import { ExportsList } from './ExportsList';

// export function ExportPanel({ onClose }) {
//   const { currentMotion, isPlaying, setPlaying, currentTime, setCurrentTime } = useAnimationStore();
//   const [exporting, setExporting] = useState(false);
//   const [progress, setProgress] = useState(0);
//   const [format, setFormat] = useState('mp4');
//   const [algorithm, setAlgorithm] = useState('external'); // 'single', 'external', 'continuous'
//   const [exportMethod, setExportMethod] = useState('browser');
//   const [error, setError] = useState(null);
//   const [previewTime, setPreviewTime] = useState(0);
//   const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
//   const ffmpegRef = useRef(null);
//   const previewIntervalRef = useRef(null);
//   const [activeTab, setActiveTab] = useState('export');

//   // Algorithm options with descriptions
//   const algorithmOptions = [
//     { 
//       value: 'single', 
//       label: 'Single-Frame (Most Accurate)', 
//       description: 'Slowest, seeks to exact time for each frame, best quality',
//       icon: '🎯'
//     },
//     { 
//       value: 'external', 
//       label: 'External-Trigger (Balanced)', 
//       description: 'Medium speed, reliable timing, recommended for general use',
//       icon: '⚖️'
//     },
//     { 
//       value: 'continuous', 
//       label: 'Continuous (Fastest)', 
//       description: 'Fastest, continuous animation capture, good for previews',
//       icon: '⚡'
//     }
//   ];

//   // Find the Three.js canvas from the Studio page
//   const getThreeCanvas = () => {
//     const canvas = document.querySelector('canvas');
//     if (canvas && canvas.parentElement?.parentElement?.className?.includes('Canvas')) {
//       return canvas;
//     }
//     const threeCanvas = Array.from(document.querySelectorAll('canvas')).find(
//       c => c.width > 100 && c.height > 100
//     );
//     return threeCanvas || canvas;
//   };

//   // Preview animation in the export panel
//   useEffect(() => {
//     if (isPreviewPlaying) {
//       previewIntervalRef.current = setInterval(() => {
//         setPreviewTime(prev => {
//           const next = prev + 0.033;
//           if (next >= (currentMotion?.duration || 2)) {
//             if (currentMotion?.loop) {
//               return 0;
//             } else {
//               setIsPreviewPlaying(false);
//               return currentMotion?.duration || 2;
//             }
//           }
//           return next;
//         });
//       }, 33);
//     } else {
//       if (previewIntervalRef.current) {
//         clearInterval(previewIntervalRef.current);
//       }
//     }
//     return () => {
//       if (previewIntervalRef.current) clearInterval(previewIntervalRef.current);
//     };
//   }, [isPreviewPlaying, currentMotion]);

//   // Browser-side export using FFmpeg.wasm
//   const exportBrowser = async () => {
//     setExporting(true);
//     setProgress(0);
//     setError(null);
    
//     try {
//       const canvas = getThreeCanvas();
//       if (!canvas) throw new Error('Canvas not found');
      
//       const ffmpeg = new FFmpeg();
//       ffmpegRef.current = ffmpeg;
      
//       ffmpeg.on('log', ({ message }) => console.log('FFmpeg:', message));
//       ffmpeg.on('progress', ({ progress: prog }) => setProgress(Math.round(prog * 100)));
      
//       await ffmpeg.load({
//         coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.js',
//         wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.wasm',
//       });
      
//       const duration = currentMotion?.duration || 2;
//       const fps = 30;
//       const totalFrames = Math.ceil(duration * fps);
      
//       const wasPlaying = isPlaying;
//       const originalTime = currentTime;
//       if (wasPlaying) setPlaying(false);
      
//       const tempCanvas = document.createElement('canvas');
//       tempCanvas.width = canvas.width;
//       tempCanvas.height = canvas.height;
//       const tempCtx = tempCanvas.getContext('2d');
      
//       for (let i = 0; i <= totalFrames; i++) {
//         const time = (i / totalFrames) * duration;
//         setCurrentTime(time);
//         await new Promise(resolve => setTimeout(resolve, 50));
        
//         tempCtx.drawImage(canvas, 0, 0);
//         const dataUrl = tempCanvas.toDataURL('image/png');
//         const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
        
//         await ffmpeg.writeFile(`frame_${i.toString().padStart(4, '0')}.png`, Buffer.from(base64Data, 'base64'));
//         setProgress(Math.round((i / totalFrames) * 60));
//       }
      
//       setCurrentTime(originalTime);
//       if (wasPlaying) setPlaying(true);
//       setProgress(70);
      
//       const outputFile = `output.${format}`;
//       await ffmpeg.exec([
//         '-framerate', fps.toString(),
//         '-pattern_type', 'glob',
//         '-i', 'frame_*.png',
//         '-c:v', format === 'mp4' ? 'libx264' : format === 'webm' ? 'libvpx-vp9' : 'gif',
//         '-pix_fmt', 'yuv420p',
//         '-y', outputFile
//       ]);
      
//       setProgress(90);
//       const data = await ffmpeg.readFile(outputFile);
//       const blob = new Blob([data], { type: format === 'mp4' ? 'video/mp4' : format === 'webm' ? 'video/webm' : 'image/gif' });
//       const url = URL.createObjectURL(blob);
      
//       const a = document.createElement('a');
//       a.href = url;
//       a.download = `stickman_animation_${Date.now()}.${format}`;
//       document.body.appendChild(a);
//       a.click();
//       document.body.removeChild(a);
//       URL.revokeObjectURL(url);
//       setProgress(100);
      
//       const files = await ffmpeg.listDir('/');
//       for (const file of files) {
//         if (file.name.startsWith('frame_')) await ffmpeg.deleteFile(file.name);
//       }
//       await ffmpeg.deleteFile(outputFile);
      
//       setTimeout(() => setExporting(false), 1000);
      
//     } catch (error) {
//       console.error('Export failed:', error);
//       setError('Export failed: ' + error.message);
//       setExporting(false);
//     }
//   };
  
//   // Server-side export with algorithm selection
//   const exportServer = async () => {
//     setExporting(true);
//     setError(null);
//     setProgress(0);
    
//     try {
//       const token = localStorage.getItem('token');
//       if (!token) throw new Error('Not authenticated. Please login again.');
      
//       // Use algorithm parameter in URL
//       const response = await axios.post(`/export?algorithm=${algorithm}`, {
//         motion_id: currentMotion?.id,
//         format: format,
//         options: {
//           fps: 30,
//           quality: 'high',
//           resolution: '1920x1080',
//           algorithm: algorithm
//         }
//       }, {
//         headers: { 
//           'Authorization': `Bearer ${token}`,
//           'Content-Type': 'application/json'
//         }
//       });
      
//       const { job_id } = response.data;
      
//       const pollInterval = setInterval(async () => {
//         try {
//           const statusRes = await axios.get(`/export/${job_id}`, {
//             headers: { 'Authorization': `Bearer ${token}` }
//           });
          
//           if (statusRes.data.status === 'completed') {
//             clearInterval(pollInterval);
//             setProgress(100);
//             if (statusRes.data.output_url) {
//               // Use the full backend URL instead of relative path
//               const backendUrl = 'http://localhost:5000';
//               window.open(`${backendUrl}${statusRes.data.output_url}`, '_blank');
//             }
//             setTimeout(() => {
//               setExporting(false);
//               alert(`Export completed using ${algorithm} algorithm!\n${statusRes.data.error_message || ''}`);
//             }, 1000);
            
//           } else if (statusRes.data.status === 'failed') {
//             clearInterval(pollInterval);
//             setExporting(false);
//             setError('Export failed: ' + (statusRes.data.error_message || 'Unknown error'));
//           } else {
//             // Show algorithm-specific progress from error_message field
//             const progressMatch = statusRes.data.error_message?.match(/(\d+)%/);
//             if (progressMatch) {
//               setProgress(parseInt(progressMatch[1]));
//             } else {
//               setProgress(prev => Math.min(prev + 5, 90));
//             }
//           }
//         } catch (err) {
//           clearInterval(pollInterval);
//           setExporting(false);
//           setError('Failed to check export status: ' + err.message);
//         }
//       }, 2000);
      
//     } catch (error) {
//       console.error('Server export failed:', error);
//       setError(error.response?.data?.error || error.message || 'Failed to start server export.');
//       setExporting(false);
//     }
//   };
  
//   const handleExport = () => {
//     if (!currentMotion) {
//       setError('No animation selected. Please select a motion first.');
//       return;
//     }
    
//     if (exportMethod === 'browser') {
//       exportBrowser();
//     } else {
//       exportServer();
//     }
//   };
  
//   const handlePreviewPlayPause = () => {
//     if (isPreviewPlaying) {
//       setIsPreviewPlaying(false);
//     } else {
//       setPreviewTime(0);
//       setIsPreviewPlaying(true);
//     }
//   };
  
//   const getAlgorithmIcon = (algoValue) => {
//     const found = algorithmOptions.find(opt => opt.value === algoValue);
//     return found ? found.icon : '🎯';
//   };
  
//   return (
//     <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
//       <div className="bg-gray-800 rounded-xl p-6 w-[550px] max-w-[90vw] max-h-[90vh] overflow-y-auto">
//         <div className="flex justify-between items-center mb-4">
//           <h2 className="text-xl font-bold">Export Animation</h2>
//           <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
//             <X size={20} />
//           </button>
//         </div>
        
//         <div className="flex border-b border-gray-700 mb-4">
//           <button
//             onClick={() => setActiveTab('export')}
//             className={`flex-1 py-2 ${activeTab === 'export' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-400'}`}
//           >
//             New Export
//           </button>
//           <button
//             onClick={() => setActiveTab('library')}
//             className={`flex-1 py-2 ${activeTab === 'library' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-400'}`}
//           >
//             My Exports
//           </button>
//         </div>
        
//         {activeTab === 'export' ? (
//           <>
//             {/* Preview Section */}
//             {/* <div className="mb-4 p-3 bg-gray-900 rounded-lg">
//               <div className="flex justify-between items-center mb-2">
//                 <span className="text-sm font-semibold">Preview</span>
//                 <span className="text-xs text-gray-400">
//                   {previewTime.toFixed(2)}s / {(currentMotion?.duration || 2).toFixed(2)}s
//                 </span>
//               </div>
//               <div className="flex space-x-2">
//                 <button
//                   onClick={handlePreviewPlayPause}
//                   className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center space-x-1 text-sm"
//                 >
//                   {isPreviewPlaying ? <Square size={14} /> : <Play size={14} />}
//                   <span>{isPreviewPlaying ? 'Stop' : 'Play'}</span>
//                 </button>
//                 <input
//                   type="range"
//                   min="0"
//                   max={currentMotion?.duration || 2}
//                   step="0.01"
//                   value={previewTime}
//                   onChange={(e) => {
//                     setPreviewTime(parseFloat(e.target.value));
//                     if (isPreviewPlaying) setIsPreviewPlaying(false);
//                   }}
//                   className="flex-1"
//                 />
//               </div>
//               <p className="text-xs text-gray-500 mt-2">
//                 Animation: {currentMotion?.name || 'No motion selected'}
//               </p>
//             </div> */}

//             {/* Preview Section - Now uses the currentMotion data directly */}
//             <div className="mb-4 p-3 bg-gray-900 rounded-lg">
//               <div className="flex justify-between items-center mb-2">
//                 <span className="text-sm font-semibold">Preview</span>
//                 <span className="text-xs text-gray-400">
//                   {previewTime.toFixed(2)}s / {(currentMotion?.duration || 2).toFixed(2)}s
//                 </span>
//               </div>
              
//               {/* Simple preview that uses the actual StickFigure component */}
//               <div className="bg-gray-950 rounded-lg overflow-hidden" style={{ height: '200px', position: 'relative' }}>
//                 {currentMotion && (
//                   <Canvas 
//                     camera={{ position: [3, 2.5, 4], fov: 45 }}
//                     style={{ background: '#1a1a2e', height: '200px' }}
//                   >
//                     <ambientLight intensity={0.6} />
//                     <directionalLight position={[5, 10, 7]} intensity={1} />
//                     <pointLight position={[-2, 3, 4]} intensity={0.5} />
//                     <gridHelper args={[10, 20, '#3f51b5', '#2a2a4e']} position={[0, 0, 0]} />
//                     <StickFigure 
//                       motion={currentMotion}
//                       isPlaying={isPreviewPlaying}
//                       color="#ffaa44"
//                       opacity={1}
//                     />
//                   </Canvas>
//                 )}
//               </div>
              
//               <div className="flex space-x-2 mt-2">
//                 <button
//                   onClick={handlePreviewPlayPause}
//                   className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center space-x-1 text-sm"
//                 >
//                   {isPreviewPlaying ? <Square size={14} /> : <Play size={14} />}
//                   <span>{isPreviewPlaying ? 'Stop' : 'Play'}</span>
//                 </button>
//                 <input
//                   type="range"
//                   min="0"
//                   max={currentMotion?.duration || 2}
//                   step="0.01"
//                   value={previewTime}
//                   onChange={(e) => {
//                     setPreviewTime(parseFloat(e.target.value));
//                     if (isPreviewPlaying) setIsPreviewPlaying(false);
//                   }}
//                   className="flex-1"
//                 />
//               </div>
//               <p className="text-xs text-gray-500 mt-2">
//                 Animation: {currentMotion?.name || 'No motion selected'}
//               </p>
//             </div>
            
//             {error && (
//               <div className="bg-red-600 bg-opacity-20 border border-red-600 rounded-lg p-3 mb-4">
//                 <p className="text-red-400 text-sm">{error}</p>
//               </div>
//             )}
            
//             <div className="space-y-4">
//               {/* Export Method */}
//               <div>
//                 <label className="block text-sm mb-2">Export Method</label>
//                 <div className="flex space-x-2">
//                   <button
//                     onClick={() => setExportMethod('browser')}
//                     className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
//                       exportMethod === 'browser' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
//                     }`}
//                   >
//                     <Video size={16} />
//                     <span>Browser (FFmpeg.wasm)</span>
//                   </button>
//                   <button
//                     onClick={() => setExportMethod('server')}
//                     className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
//                       exportMethod === 'server' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
//                     }`}
//                   >
//                     <FileVideo size={16} />
//                     <span>Server (Puppeteer)</span>
//                   </button>
//                 </div>
//               </div>
              
//               {/* Format Selection */}
//               <div>
//                 <label className="block text-sm mb-2">Format</label>
//                 <select
//                   value={format}
//                   onChange={(e) => setFormat(e.target.value)}
//                   className="w-full px-3 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
//                 >
//                   <option value="mp4">MP4 (H.264) - Best quality</option>
//                   <option value="webm">WebM (VP9) - Smaller size</option>
//                   <option value="gif">GIF - Animated image</option>
//                 </select>
//               </div>
              
//               {/* Algorithm Selection - Only for Server export */}
//               {exportMethod === 'server' && (
//                 <div>
//                   <label className="block text-sm mb-2 flex items-center space-x-2">
//                     <Cpu size={16} />
//                     <span>Rendering Algorithm</span>
//                   </label>
//                   <select
//                     value={algorithm}
//                     onChange={(e) => setAlgorithm(e.target.value)}
//                     className="w-full px-3 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
//                   >
//                     {algorithmOptions.map(opt => (
//                       <option key={opt.value} value={opt.value}>
//                         {opt.icon} {opt.label}
//                       </option>
//                     ))}
//                   </select>
//                   <p className="text-xs text-gray-400 mt-1">
//                     {algorithmOptions.find(opt => opt.value === algorithm)?.description}
//                   </p>
//                 </div>
//               )}
              
//               {/* Progress Bar */}
//               {exporting && (
//                 <div>
//                   <div className="flex justify-between text-sm mb-1">
//                     <span>Exporting... ({algorithmOptions.find(opt => opt.value === algorithm)?.icon || '📹'} {algorithm})</span>
//                     <span>{progress}%</span>
//                   </div>
//                   <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
//                     <div className="bg-blue-600 h-full transition-all duration-300" style={{ width: `${progress}%` }} />
//                   </div>
//                 </div>
//               )}
              
//               {/* Motion Info */}
//               <div className="bg-gray-900 rounded-lg p-3 text-sm">
//                 <p className="text-gray-400">Current Animation:</p>
//                 <p className="font-semibold">{currentMotion?.name || 'No animation selected'}</p>
//                 <p className="text-xs text-gray-400 mt-1">
//                   Duration: {currentMotion?.duration || 0}s | 
//                   Est. frames: {Math.ceil((currentMotion?.duration || 0) * 30)}
//                 </p>
//               </div>
              
//               {/* Action Buttons */}
//               <div className="flex space-x-3">
//                 <button
//                   onClick={handleExport}
//                   disabled={exporting || !currentMotion}
//                   className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
//                 >
//                   {exporting ? <Loader size={16} className="animate-spin" /> : <Download size={16} />}
//                   <span>{exporting ? 'Exporting...' : 'Export'}</span>
//                 </button>
//                 <button onClick={onClose} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors">
//                   Cancel
//                 </button>
//               </div>
              
//               {/* Algorithm Info Box */}
//               {exportMethod === 'server' && (
//                 <div className="bg-blue-900 bg-opacity-20 border border-blue-700 rounded-lg p-2 text-xs">
//                   <p className="text-blue-300 font-semibold mb-1">📊 Algorithm Comparison:</p>
//                   <div className="grid grid-cols-3 gap-2 text-center">
//                     <div className="p-1 rounded bg-gray-800">
//                       <span className="block font-bold">🎯 Single-Frame</span>
//                       <span className="text-gray-400">Most Accurate</span>
//                       <span className="text-xs text-gray-500">~100ms/frame</span>
//                     </div>
//                     <div className="p-1 rounded bg-gray-800">
//                       <span className="block font-bold">⚖️ External</span>
//                       <span className="text-gray-400">Balanced</span>
//                       <span className="text-xs text-gray-500">~60ms/frame</span>
//                     </div>
//                     <div className="p-1 rounded bg-gray-800">
//                       <span className="block font-bold">⚡ Continuous</span>
//                       <span className="text-gray-400">Fastest</span>
//                       <span className="text-xs text-gray-500">~10ms/frame</span>
//                     </div>
//                   </div>
//                 </div>
//               )}
//             </div>
//           </>
//         ) : (
//           <ExportsList />
//         )}
//       </div>
//     </div>
//   );
// }








// // // client/src/components/ExportPanel/ExportPanel.jsx
// // import React, { useState, useRef, useEffect } from 'react';
// // import { useAnimationStore } from '../../stores/animationStore';
// // import { FFmpeg } from '@ffmpeg/ffmpeg';
// // import { toBlobURL } from '@ffmpeg/util';
// // import axios from 'axios';
// // import { Download, Video, FileVideo, Loader, X, Play, Square } from 'lucide-react';
// // import { ExportsList } from './ExportsList';

// // export function ExportPanel({ onClose }) {
// //   const { currentMotion, isPlaying, setPlaying, currentTime, setCurrentTime } = useAnimationStore();
// //   const [exporting, setExporting] = useState(false);
// //   const [progress, setProgress] = useState(0);
// //   const [format, setFormat] = useState('mp4');
// //   const [exportMethod, setExportMethod] = useState('browser');
// //   const [error, setError] = useState(null);
// //   const [previewTime, setPreviewTime] = useState(0);
// //   const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
// //   const ffmpegRef = useRef(null);
// //   const canvasRef = useRef(null);
// //   const previewIntervalRef = useRef(null);
// //   const [activeTab, setActiveTab] = useState('export');

// //   // Find the Three.js canvas from the Studio page
// //   const getThreeCanvas = () => {
// //     // Try to find the canvas element used by Three.js
// //     const canvas = document.querySelector('canvas');
// //     if (canvas && canvas.parentElement?.parentElement?.className?.includes('Canvas')) {
// //       return canvas;
// //     }
// //     // Fallback: look for any canvas that's likely Three.js
// //     const threeCanvas = Array.from(document.querySelectorAll('canvas')).find(
// //       c => c.width > 100 && c.height > 100
// //     );
// //     return threeCanvas || canvas;
// //   };

// //   // Preview animation in the export panel
// //   useEffect(() => {
// //     if (isPreviewPlaying) {
// //       previewIntervalRef.current = setInterval(() => {
// //         setPreviewTime(prev => {
// //           const next = prev + 0.033; // ~30fps
// //           if (next >= (currentMotion?.duration || 2)) {
// //             if (currentMotion?.loop) {
// //               return 0;
// //             } else {
// //               setIsPreviewPlaying(false);
// //               return currentMotion?.duration || 2;
// //             }
// //           }
// //           return next;
// //         });
// //       }, 33);
// //     } else {
// //       if (previewIntervalRef.current) {
// //         clearInterval(previewIntervalRef.current);
// //       }
// //     }
// //     return () => {
// //       if (previewIntervalRef.current) clearInterval(previewIntervalRef.current);
// //     };
// //   }, [isPreviewPlaying, currentMotion]);

// //   // Browser-side export using FFmpeg.wasm with direct canvas capture
// //   const exportBrowser = async () => {
// //     setExporting(true);
// //     setProgress(0);
// //     setError(null);
    
// //     try {
// //       // Get the Three.js canvas
// //       const canvas = getThreeCanvas();
// //       if (!canvas) {
// //         throw new Error('Canvas not found. Make sure the studio page is visible.');
// //       }
      
// //       const ffmpeg = new FFmpeg();
// //       ffmpegRef.current = ffmpeg;
      
// //       ffmpeg.on('log', ({ message }) => {
// //         console.log('FFmpeg:', message);
// //       });
      
// //       ffmpeg.on('progress', ({ progress: prog }) => {
// //         setProgress(Math.round(prog * 100));
// //       });
      
// //       await ffmpeg.load({
// //         coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.js',
// //         wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.wasm',
// //       });
      
// //       const duration = currentMotion?.duration || 2;
// //       const fps = 30;
// //       const totalFrames = Math.ceil(duration * fps);
      
// //       // Store current animation state
// //       const wasPlaying = isPlaying;
// //       const originalTime = currentTime;
      
// //       // Stop playback during capture
// //       if (wasPlaying) setPlaying(false);
      
// //       // Create a temporary canvas for consistent rendering
// //       const tempCanvas = document.createElement('canvas');
// //       tempCanvas.width = canvas.width;
// //       tempCanvas.height = canvas.height;
// //       const tempCtx = tempCanvas.getContext('2d');
      
// //       // Capture frames by seeking through time
// //       for (let i = 0; i <= totalFrames; i++) {
// //         const time = (i / totalFrames) * duration;
        
// //         // Seek to time (this will trigger the StickFigure to update)
// //         setCurrentTime(time);
        
// //         // Wait for the frame to render
// //         await new Promise(resolve => setTimeout(resolve, 50));
        
// //         // Draw canvas to temp canvas to ensure we have the latest frame
// //         tempCtx.drawImage(canvas, 0, 0);
        
// //         // Get image data and convert to PNG
// //         const dataUrl = tempCanvas.toDataURL('image/png');
// //         const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
        
// //         // Write frame to FFmpeg
// //         await ffmpeg.writeFile(`frame_${i.toString().padStart(4, '0')}.png`, Buffer.from(base64Data, 'base64'));
        
// //         setProgress(Math.round((i / totalFrames) * 60));
// //       }
      
// //       // Restore original state
// //       setCurrentTime(originalTime);
// //       if (wasPlaying) setPlaying(true);
      
// //       setProgress(70);
      
// //       // Create video from frames
// //       const outputFile = `output.${format}`;
// //       await ffmpeg.exec([
// //         '-framerate', fps.toString(),
// //         '-pattern_type', 'glob',
// //         '-i', 'frame_*.png',
// //         '-c:v', format === 'mp4' ? 'libx264' : format === 'webm' ? 'libvpx-vp9' : 'gif',
// //         '-pix_fmt', 'yuv420p',
// //         '-y',
// //         outputFile
// //       ]);
      
// //       setProgress(90);
      
// //       // Read and download the file
// //       const data = await ffmpeg.readFile(outputFile);
// //       const blob = new Blob([data], { 
// //         type: format === 'mp4' ? 'video/mp4' : format === 'webm' ? 'video/webm' : 'image/gif' 
// //       });
// //       const url = URL.createObjectURL(blob);
      
// //       const a = document.createElement('a');
// //       a.href = url;
// //       a.download = `stickman_animation_${Date.now()}.${format}`;
// //       document.body.appendChild(a);
// //       a.click();
// //       document.body.removeChild(a);
      
// //       URL.revokeObjectURL(url);
// //       setProgress(100);
      
// //       // Cleanup
// //       const files = await ffmpeg.listDir('/');
// //       for (const file of files) {
// //         if (file.name.startsWith('frame_')) {
// //           await ffmpeg.deleteFile(file.name);
// //         }
// //       }
// //       await ffmpeg.deleteFile(outputFile);
      
// //       setTimeout(() => {
// //         setExporting(false);
// //       }, 1000);
      
// //     } catch (error) {
// //       console.error('Export failed:', error);
// //       setError('Export failed: ' + error.message);
// //       setExporting(false);
// //     }
// //   };
  
// //   // Server-side export
// //   const exportServer = async () => {
// //     setExporting(true);
// //     setError(null);
// //     setProgress(0);
    
// //     try {
// //       const token = localStorage.getItem('token');
// //       if (!token) {
// //         throw new Error('Not authenticated. Please login again.');
// //       }
      
// //       const response = await axios.post('/export', {
// //         motion_id: currentMotion?.id,
// //         format: format,
// //         options: {
// //           fps: 30,
// //           quality: 'high',
// //           resolution: '1920x1080'
// //         }
// //       }, {
// //         headers: { 
// //           'Authorization': `Bearer ${token}`,
// //           'Content-Type': 'application/json'
// //         }
// //       });
      
// //       const { job_id } = response.data;
      
// //       const pollInterval = setInterval(async () => {
// //         try {
// //           const statusRes = await axios.get(`/export/${job_id}`, {
// //             headers: { 'Authorization': `Bearer ${token}` }
// //           });
          
// //           if (statusRes.data.status === 'completed') {
// //             clearInterval(pollInterval);
// //             setProgress(100);
            
// //             if (statusRes.data.output_url) {
// //               window.open(statusRes.data.output_url, '_blank');
// //             }
            
// //             setTimeout(() => {
// //               setExporting(false);
// //               alert('Export completed! Your video is ready.');
// //             }, 1000);
            
// //           } else if (statusRes.data.status === 'failed') {
// //             clearInterval(pollInterval);
// //             setExporting(false);
// //             setError('Export failed: ' + (statusRes.data.error_message || 'Unknown error'));
// //           } else {
// //             setProgress(prev => Math.min(prev + 10, 90));
// //           }
// //         } catch (err) {
// //           clearInterval(pollInterval);
// //           setExporting(false);
// //           setError('Failed to check export status: ' + err.message);
// //         }
// //       }, 2000);
      
// //     } catch (error) {
// //       console.error('Server export failed:', error);
// //       setError(error.response?.data?.error || error.message || 'Failed to start server export. Make sure you are logged in.');
// //       setExporting(false);
// //     }
// //   };
  
// //   const handleExport = () => {
// //     if (!currentMotion) {
// //       setError('No animation selected. Please select a motion first.');
// //       return;
// //     }
    
// //     if (exportMethod === 'browser') {
// //       exportBrowser();
// //     } else {
// //       exportServer();
// //     }
// //   };
  
// //   const handlePreviewPlayPause = () => {
// //     if (isPreviewPlaying) {
// //       setIsPreviewPlaying(false);
// //     } else {
// //       setPreviewTime(0);
// //       setIsPreviewPlaying(true);
// //     }
// //   };
  
// //   const getPreviewTimeDisplay = () => {
// //     const duration = currentMotion?.duration || 2;
// //     return `${previewTime.toFixed(2)}s / ${duration.toFixed(2)}s`;
// //   };
  
// //   return (
// //     <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
// //       <div className="bg-gray-800 rounded-xl p-6 w-[500px] max-w-[90vw] max-h-[90vh] overflow-y-auto">
// //         <div className="flex justify-between items-center mb-4">
// //           <h2 className="text-xl font-bold">Export Animation</h2>
// //           <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
// //             <X size={20} />
// //           </button>
// //         </div>
        
// //         {/* Tabs */}
// //         <div className="flex border-b border-gray-700 mb-4">
// //           <button
// //             onClick={() => setActiveTab('export')}
// //             className={`flex-1 py-2 ${activeTab === 'export' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-400'}`}
// //           >
// //             New Export
// //           </button>
// //           <button
// //             onClick={() => setActiveTab('library')}
// //             className={`flex-1 py-2 ${activeTab === 'library' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-400'}`}
// //           >
// //             My Exports
// //           </button>
// //         </div>
        
// //         {activeTab === 'export' ? (
// //           <>
// //             {/* Preview Section */}
// //             <div className="mb-4 p-3 bg-gray-900 rounded-lg">
// //               <div className="flex justify-between items-center mb-2">
// //                 <span className="text-sm font-semibold">Preview</span>
// //                 <span className="text-xs text-gray-400">{getPreviewTimeDisplay()}</span>
// //               </div>
// //               <div className="flex space-x-2">
// //                 <button
// //                   onClick={handlePreviewPlayPause}
// //                   className="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center space-x-1 text-sm"
// //                 >
// //                   {isPreviewPlaying ? <Square size={14} /> : <Play size={14} />}
// //                   <span>{isPreviewPlaying ? 'Stop' : 'Play'}</span>
// //                 </button>
// //                 <input
// //                   type="range"
// //                   min="0"
// //                   max={currentMotion?.duration || 2}
// //                   step="0.01"
// //                   value={previewTime}
// //                   onChange={(e) => {
// //                     setPreviewTime(parseFloat(e.target.value));
// //                     if (isPreviewPlaying) setIsPreviewPlaying(false);
// //                   }}
// //                   className="flex-1"
// //                 />
// //               </div>
// //               <p className="text-xs text-gray-500 mt-2">
// //                 Animation: {currentMotion?.name || 'No motion selected'}
// //               </p>
// //             </div>
            
// //             {error && (
// //               <div className="bg-red-600 bg-opacity-20 border border-red-600 rounded-lg p-3 mb-4">
// //                 <p className="text-red-400 text-sm">{error}</p>
// //               </div>
// //             )}
            
// //             <div className="space-y-4">
// //               <div>
// //                 <label className="block text-sm mb-2">Export Method</label>
// //                 <div className="flex space-x-2">
// //                   <button
// //                     onClick={() => setExportMethod('browser')}
// //                     className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
// //                       exportMethod === 'browser' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
// //                     }`}
// //                   >
// //                     <Video size={16} />
// //                     <span>Browser</span>
// //                   </button>
// //                   <button
// //                     onClick={() => setExportMethod('server')}
// //                     className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
// //                       exportMethod === 'server' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
// //                     }`}
// //                   >
// //                     <FileVideo size={16} />
// //                     <span>Server</span>
// //                   </button>
// //                 </div>
// //               </div>
              
// //               <div>
// //                 <label className="block text-sm mb-2">Format</label>
// //                 <select
// //                   value={format}
// //                   onChange={(e) => setFormat(e.target.value)}
// //                   className="w-full px-3 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
// //                 >
// //                   <option value="mp4">MP4 (H.264) - Best quality</option>
// //                   <option value="webm">WebM (VP9) - Smaller size</option>
// //                   <option value="gif">GIF - Animated image</option>
// //                 </select>
// //               </div>
              
// //               {exporting && (
// //                 <div>
// //                   <div className="flex justify-between text-sm mb-1">
// //                     <span>Exporting...</span>
// //                     <span>{progress}%</span>
// //                   </div>
// //                   <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
// //                     <div className="bg-blue-600 h-full transition-all duration-300" style={{ width: `${progress}%` }} />
// //                   </div>
// //                 </div>
// //               )}
              
// //               <div className="bg-gray-900 rounded-lg p-3 text-sm">
// //                 <p className="text-gray-400">Current Animation:</p>
// //                 <p className="font-semibold">{currentMotion?.name || 'No animation selected'}</p>
// //                 <p className="text-xs text-gray-400 mt-1">
// //                   Duration: {currentMotion?.duration || 0}s | 
// //                   Est. frames: {Math.ceil((currentMotion?.duration || 0) * 30)}
// //                 </p>
// //               </div>
              
// //               <div className="flex space-x-3">
// //                 <button
// //                   onClick={handleExport}
// //                   disabled={exporting || !currentMotion}
// //                   className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
// //                 >
// //                   {exporting ? <Loader size={16} className="animate-spin" /> : <Download size={16} />}
// //                   <span>{exporting ? 'Exporting...' : 'Export'}</span>
// //                 </button>
// //                 <button onClick={onClose} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors">
// //                   Cancel
// //                 </button>
// //               </div>
// //             </div>
// //           </>
// //         ) : (
// //           <ExportsList />
// //         )}
// //       </div>
// //     </div>
// //   );
// // }








// // // import React, { useState, useRef } from 'react';
// // // import { useAnimationStore } from '../../stores/animationStore';
// // // import { FFmpeg } from '@ffmpeg/ffmpeg';
// // // import { toBlobURL } from '@ffmpeg/util';
// // // import axios from 'axios';
// // // import { Download, Video, FileVideo, Loader, X } from 'lucide-react';
// // // import { ExportsList } from './ExportsList';

// // // export function ExportPanel({ onClose }) {
// // //   const { currentMotion } = useAnimationStore();
// // //   const [exporting, setExporting] = useState(false);
// // //   const [progress, setProgress] = useState(0);
// // //   const [format, setFormat] = useState('mp4');
// // //   const [exportMethod, setExportMethod] = useState('browser');
// // //   const [error, setError] = useState(null);
// // //   const ffmpegRef = useRef(null);
// // //   const [activeTab, setActiveTab] = useState('export');

// // //   // Browser-side export using FFmpeg.wasm
// // //   const exportBrowser = async () => {
// // //     setExporting(true);
// // //     setProgress(0);
// // //     setError(null);
    
// // //     try {
// // //       const ffmpeg = new FFmpeg();
// // //       ffmpegRef.current = ffmpeg;
      
// // //       ffmpeg.on('log', ({ message }) => {
// // //         console.log('FFmpeg:', message);
// // //       });
      
// // //       ffmpeg.on('progress', ({ progress }) => {
// // //         setProgress(Math.round(progress * 100));
// // //       });
      
// // //       await ffmpeg.load({
// // //         coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.js',
// // //         wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.wasm',
// // //       });
      
// // //       const canvas = document.querySelector('canvas');
// // //       if (!canvas) throw new Error('Canvas not found');
      
// // //       const frames = [];
// // //       const duration = currentMotion?.duration || 2;
// // //       const fps = 30;
// // //       const totalFrames = Math.ceil(duration * fps);
      
// // //       for (let i = 0; i <= totalFrames; i++) {
// // //         const dataUrl = canvas.toDataURL('image/png');
// // //         const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
// // //         frames.push(base64Data);
// // //         setProgress((i / totalFrames) * 50);
// // //         await new Promise(resolve => setTimeout(resolve, 50));
// // //       }
      
// // //       for (let i = 0; i < frames.length; i++) {
// // //         const frameBuffer = Buffer.from(frames[i], 'base64');
// // //         await ffmpeg.writeFile(`frame_${i.toString().padStart(4, '0')}.png`, frameBuffer);
// // //       }
      
// // //       setProgress(70);
      
// // //       const outputFile = `output.${format}`;
// // //       await ffmpeg.exec([
// // //         '-framerate', fps.toString(),
// // //         '-pattern_type', 'glob',
// // //         '-i', 'frame_*.png',
// // //         '-c:v', format === 'mp4' ? 'libx264' : format === 'webm' ? 'libvpx-vp9' : 'gif',
// // //         '-pix_fmt', 'yuv420p',
// // //         '-y',
// // //         outputFile
// // //       ]);
      
// // //       setProgress(90);
      
// // //       const data = await ffmpeg.readFile(outputFile);
// // //       const blob = new Blob([data], { type: format === 'mp4' ? 'video/mp4' : format === 'webm' ? 'video/webm' : 'image/gif' });
// // //       const url = URL.createObjectURL(blob);
      
// // //       const a = document.createElement('a');
// // //       a.href = url;
// // //       a.download = `stickman_animation_${Date.now()}.${format}`;
// // //       document.body.appendChild(a);
// // //       a.click();
// // //       document.body.removeChild(a);
      
// // //       URL.revokeObjectURL(url);
// // //       setProgress(100);
      
// // //       const files = await ffmpeg.listDir('/');
// // //       for (const file of files) {
// // //         if (file.name.startsWith('frame_')) {
// // //           await ffmpeg.deleteFile(file.name);
// // //         }
// // //       }
// // //       await ffmpeg.deleteFile(outputFile);
      
// // //       setTimeout(() => {
// // //         setExporting(false);
// // //       }, 1000);
      
// // //     } catch (error) {
// // //       console.error('Export failed:', error);
// // //       setError('Export failed: ' + error.message);
// // //       setExporting(false);
// // //     }
// // //   };
  
// // //   const exportServer = async () => {
// // //     setExporting(true);
// // //     setError(null);
// // //     setProgress(0);
    
// // //     try {
// // //       const token = localStorage.getItem('token');
// // //       if (!token) {
// // //         throw new Error('Not authenticated. Please login again.');
// // //       }
      
// // //       const response = await axios.post('/export', {
// // //         motion_id: currentMotion?.id,
// // //         format: format,
// // //         options: {
// // //           fps: 30,
// // //           quality: 'high',
// // //           resolution: '1920x1080'
// // //         }
// // //       }, {
// // //         headers: { 
// // //           'Authorization': `Bearer ${token}`,
// // //           'Content-Type': 'application/json'
// // //         }
// // //       });
      
// // //       const { job_id } = response.data;
      
// // //       const pollInterval = setInterval(async () => {
// // //         try {
// // //           const statusRes = await axios.get(`/export/${job_id}`, {
// // //             headers: { 'Authorization': `Bearer ${token}` }
// // //           });
          
// // //           if (statusRes.data.status === 'completed') {
// // //             clearInterval(pollInterval);
// // //             setProgress(100);
            
// // //             if (statusRes.data.output_url) {
// // //               window.open(statusRes.data.output_url, '_blank');
// // //             }
            
// // //             setTimeout(() => {
// // //               setExporting(false);
// // //               alert('Export completed! Your video is ready.');
// // //             }, 1000);
            
// // //           } else if (statusRes.data.status === 'failed') {
// // //             clearInterval(pollInterval);
// // //             setExporting(false);
// // //             setError('Export failed: ' + (statusRes.data.error_message || 'Unknown error'));
// // //           } else {
// // //             setProgress(prev => Math.min(prev + 10, 90));
// // //           }
// // //         } catch (err) {
// // //           clearInterval(pollInterval);
// // //           setExporting(false);
// // //           setError('Failed to check export status: ' + err.message);
// // //         }
// // //       }, 2000);
      
// // //     } catch (error) {
// // //       console.error('Server export failed:', error);
// // //       setError(error.response?.data?.error || error.message || 'Failed to start server export. Make sure you are logged in.');
// // //       setExporting(false);
// // //     }
// // //   };
  
// // //   const handleExport = () => {
// // //     if (!currentMotion) {
// // //       setError('No animation selected. Please select a motion first.');
// // //       return;
// // //     }
    
// // //     if (exportMethod === 'browser') {
// // //       exportBrowser();
// // //     } else {
// // //       exportServer();
// // //     }
// // //   };
  
// // //   return (
// // //     <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
// // //       <div className="bg-gray-800 rounded-xl p-6 w-[500px] max-w-[90vw] max-h-[90vh] overflow-y-auto">
// // //         <div className="flex justify-between items-center mb-4">
// // //           <h2 className="text-xl font-bold">Export Animation</h2>
// // //           <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
// // //             <X size={20} />
// // //           </button>
// // //         </div>
        
// // //         {/* Tabs */}
// // //         <div className="flex border-b border-gray-700 mb-4">
// // //           <button
// // //             onClick={() => setActiveTab('export')}
// // //             className={`flex-1 py-2 ${activeTab === 'export' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-400'}`}
// // //           >
// // //             New Export
// // //           </button>
// // //           <button
// // //             onClick={() => setActiveTab('library')}
// // //             className={`flex-1 py-2 ${activeTab === 'library' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-400'}`}
// // //           >
// // //             My Exports
// // //           </button>
// // //         </div>
        
// // //         {activeTab === 'export' ? (
// // //           <>
// // //             {error && (
// // //               <div className="bg-red-600 bg-opacity-20 border border-red-600 rounded-lg p-3 mb-4">
// // //                 <p className="text-red-400 text-sm">{error}</p>
// // //               </div>
// // //             )}
            
// // //             <div className="space-y-4">
// // //               <div>
// // //                 <label className="block text-sm mb-2">Export Method</label>
// // //                 <div className="flex space-x-2">
// // //                   <button
// // //                     onClick={() => setExportMethod('browser')}
// // //                     className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
// // //                       exportMethod === 'browser' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
// // //                     }`}
// // //                   >
// // //                     <Video size={16} />
// // //                     <span>Browser</span>
// // //                   </button>
// // //                   <button
// // //                     onClick={() => setExportMethod('server')}
// // //                     className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
// // //                       exportMethod === 'server' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
// // //                     }`}
// // //                   >
// // //                     <FileVideo size={16} />
// // //                     <span>Server</span>
// // //                   </button>
// // //                 </div>
// // //               </div>
              
// // //               <div>
// // //                 <label className="block text-sm mb-2">Format</label>
// // //                 <select
// // //                   value={format}
// // //                   onChange={(e) => setFormat(e.target.value)}
// // //                   className="w-full px-3 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
// // //                 >
// // //                   <option value="mp4">MP4 (H.264) - Best quality</option>
// // //                   <option value="webm">WebM (VP9) - Smaller size</option>
// // //                   <option value="gif">GIF - Animated image</option>
// // //                 </select>
// // //               </div>
              
// // //               {exporting && (
// // //                 <div>
// // //                   <div className="flex justify-between text-sm mb-1">
// // //                     <span>Exporting...</span>
// // //                     <span>{progress}%</span>
// // //                   </div>
// // //                   <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
// // //                     <div className="bg-blue-600 h-full transition-all duration-300" style={{ width: `${progress}%` }} />
// // //                   </div>
// // //                 </div>
// // //               )}
              
// // //               <div className="bg-gray-900 rounded-lg p-3 text-sm">
// // //                 <p className="text-gray-400">Current Animation:</p>
// // //                 <p className="font-semibold">{currentMotion?.name || 'No animation selected'}</p>
// // //                 <p className="text-xs text-gray-400 mt-1">
// // //                   Duration: {currentMotion?.duration || 0}s | 
// // //                   Est. frames: {Math.ceil((currentMotion?.duration || 0) * 30)}
// // //                 </p>
// // //               </div>
              
// // //               <div className="flex space-x-3">
// // //                 <button
// // //                   onClick={handleExport}
// // //                   disabled={exporting || !currentMotion}
// // //                   className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
// // //                 >
// // //                   {exporting ? <Loader size={16} className="animate-spin" /> : <Download size={16} />}
// // //                   <span>{exporting ? 'Exporting...' : 'Export'}</span>
// // //                 </button>
// // //                 <button onClick={onClose} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors">
// // //                   Cancel
// // //                 </button>
// // //               </div>
// // //             </div>
// // //           </>
// // //         ) : (
// // //           <ExportsList />
// // //         )}
// // //       </div>
// // //     </div>
// // //   );
// // // }

// // // // import React, { useState, useRef } from 'react';
// // // // import { useAnimationStore } from '../../stores/animationStore';
// // // // import { FFmpeg } from '@ffmpeg/ffmpeg';
// // // // import { toBlobURL } from '@ffmpeg/util';
// // // // import axios from 'axios';
// // // // import { Download, Video, FileVideo, Loader, X } from 'lucide-react';
// // // // import { ExportsList } from './ExportsList';

// // // // export function ExportPanel({ onClose }) {
// // // //   const { currentMotion } = useAnimationStore();
// // // //   const [exporting, setExporting] = useState(false);
// // // //   const [progress, setProgress] = useState(0);
// // // //   const [format, setFormat] = useState('mp4');
// // // //   const [exportMethod, setExportMethod] = useState('browser');
// // // //   const [error, setError] = useState(null);
// // // //   const ffmpegRef = useRef(null);
// // // //   const [activeTab, setActiveTab] = useState('export');

// // // //   // Browser-side export using FFmpeg.wasm
// // // //   const exportBrowser = async () => {
// // // //     setExporting(true);
// // // //     setProgress(0);
// // // //     setError(null);
    
// // // //     try {
// // // //       // Load FFmpeg with CDN (more reliable)
// // // //       const ffmpeg = new FFmpeg();
// // // //       ffmpegRef.current = ffmpeg;
      
// // // //       ffmpeg.on('log', ({ message }) => {
// // // //         console.log('FFmpeg:', message);
// // // //       });
      
// // // //       ffmpeg.on('progress', ({ progress }) => {
// // // //         setProgress(Math.round(progress * 100));
// // // //       });
      
// // // //       // Use CDN for FFmpeg core
// // // //       await ffmpeg.load({
// // // //         coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.js',
// // // //         wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/ffmpeg-core.wasm',
// // // //       });
      
// // // //       // Capture frames from canvas
// // // //       const canvas = document.querySelector('canvas');
// // // //       if (!canvas) throw new Error('Canvas not found');
      
// // // //       const frames = [];
// // // //       const duration = currentMotion?.duration || 2;
// // // //       const fps = 30;
// // // //       const totalFrames = Math.ceil(duration * fps);
      
// // // //       // Capture frames at different times
// // // //       for (let i = 0; i <= totalFrames; i++) {
// // // //         const time = (i / totalFrames) * duration;
// // // //         // Note: In real implementation, you'd need to seek animation to this time
// // // //         const dataUrl = canvas.toDataURL('image/png');
// // // //         const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
// // // //         frames.push(base64Data);
        
// // // //         setProgress((i / totalFrames) * 50);
// // // //         // Small delay to not overwhelm the browser
// // // //         await new Promise(resolve => setTimeout(resolve, 50));
// // // //       }
      
// // // //       // Write frames to FFmpeg
// // // //       for (let i = 0; i < frames.length; i++) {
// // // //         const frameBuffer = Buffer.from(frames[i], 'base64');
// // // //         await ffmpeg.writeFile(`frame_${i.toString().padStart(4, '0')}.png`, frameBuffer);
// // // //       }
      
// // // //       setProgress(70);
      
// // // //       // Encode video
// // // //       const outputFile = `output.${format}`;
// // // //       await ffmpeg.exec([
// // // //         '-framerate', fps.toString(),
// // // //         '-pattern_type', 'glob',
// // // //         '-i', 'frame_*.png',
// // // //         '-c:v', format === 'mp4' ? 'libx264' : format === 'webm' ? 'libvpx-vp9' : 'gif',
// // // //         '-pix_fmt', 'yuv420p',
// // // //         '-y',
// // // //         outputFile
// // // //       ]);
      
// // // //       setProgress(90);
      
// // // //       // Read output
// // // //       const data = await ffmpeg.readFile(outputFile);
// // // //       const blob = new Blob([data], { type: format === 'mp4' ? 'video/mp4' : format === 'webm' ? 'video/webm' : 'image/gif' });
// // // //       const url = URL.createObjectURL(blob);
      
// // // //       // Download
// // // //       const a = document.createElement('a');
// // // //       a.href = url;
// // // //       a.download = `stickman_animation_${Date.now()}.${format}`;
// // // //       document.body.appendChild(a);
// // // //       a.click();
// // // //       document.body.removeChild(a);
      
// // // //       URL.revokeObjectURL(url);
// // // //       setProgress(100);
      
// // // //       // Cleanup
// // // //       const files = await ffmpeg.listDir('/');
// // // //       for (const file of files) {
// // // //         if (file.name.startsWith('frame_')) {
// // // //           await ffmpeg.deleteFile(file.name);
// // // //         }
// // // //       }
// // // //       await ffmpeg.deleteFile(outputFile);
      
// // // //       setTimeout(() => {
// // // //         setExporting(false);
// // // //         if (onClose) onClose();
// // // //       }, 1000);
      
// // // //     } catch (error) {
// // // //       console.error('Export failed:', error);
// // // //       setError('Export failed: ' + error.message);
// // // //       setExporting(false);
// // // //     }
// // // //   };
  
// // // //   // Server-side export
// // // //   const exportServer = async () => {
// // // //     setExporting(true);
// // // //     setError(null);
// // // //     setProgress(0);
    
// // // //     try {
// // // //       const token = localStorage.getItem('token');
// // // //       if (!token) {
// // // //         throw new Error('Not authenticated. Please login again.');
// // // //       }
      
// // // //       const response = await axios.post('/export', {
// // // //         motion_id: currentMotion?.id,
// // // //         format: format,
// // // //         options: {
// // // //           fps: 30,
// // // //           quality: 'high',
// // // //           resolution: '1920x1080'
// // // //         }
// // // //       }, {
// // // //         headers: { 
// // // //           'Authorization': `Bearer ${token}`,
// // // //           'Content-Type': 'application/json'
// // // //         }
// // // //       });
      
// // // //       const { job_id } = response.data;
      
// // // //       // Poll for completion
// // // //       const pollInterval = setInterval(async () => {
// // // //         try {
// // // //           const statusRes = await axios.get(`/export/${job_id}`, {
// // // //             headers: { 'Authorization': `Bearer ${token}` }
// // // //           });
          
// // // //           if (statusRes.data.status === 'completed') {
// // // //             clearInterval(pollInterval);
// // // //             setProgress(100);
            
// // // //             if (statusRes.data.output_url) {
// // // //               // Download the file
// // // //               window.open(statusRes.data.output_url, '_blank');
// // // //             }
            
// // // //             setTimeout(() => {
// // // //               setExporting(false);
// // // //               alert('Export completed! Your video is ready.');
// // // //               if (onClose) onClose();
// // // //             }, 1000);
            
// // // //           } else if (statusRes.data.status === 'failed') {
// // // //             clearInterval(pollInterval);
// // // //             setExporting(false);
// // // //             setError('Export failed: ' + (statusRes.data.error_message || 'Unknown error'));
// // // //           } else {
// // // //             setProgress(prev => Math.min(prev + 10, 90));
// // // //           }
// // // //         } catch (err) {
// // // //           clearInterval(pollInterval);
// // // //           setExporting(false);
// // // //           setError('Failed to check export status: ' + err.message);
// // // //         }
// // // //       }, 2000);
      
// // // //     } catch (error) {
// // // //       console.error('Server export failed:', error);
// // // //       setError(error.response?.data?.error || error.message || 'Failed to start server export. Make sure you are logged in.');
// // // //       setExporting(false);
// // // //     }
// // // //   };
  
// // // //   const handleExport = () => {
// // // //     if (!currentMotion) {
// // // //       setError('No animation selected. Please select a motion first.');
// // // //       return;
// // // //     }
    
// // // //     if (exportMethod === 'browser') {
// // // //       exportBrowser();
// // // //     } else {
// // // //       exportServer();
// // // //     }
// // // //   };
  
// // // //   return (
// // // //     <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
// // // //       <div className="bg-gray-800 rounded-xl p-6 w-96 max-w-md">
// // // //         <div className="flex justify-between items-center mb-4">
// // // //           <h2 className="text-xl font-bold">Export Animation</h2>
// // // //           <button
// // // //             onClick={onClose || (() => window.history.back())}
// // // //             className="p-1 hover:bg-gray-700 rounded"
// // // //           >
// // // //             <X size={20} />
// // // //           </button>
// // // //         </div>
        
// // // //         {error && (
// // // //           <div className="bg-red-600 bg-opacity-20 border border-red-600 rounded-lg p-3 mb-4">
// // // //             <p className="text-red-400 text-sm">{error}</p>
// // // //           </div>
// // // //         )}
        
// // // //         <div className="space-y-4">
// // // //           {/* Export Method */}
// // // //           <div>
// // // //             <label className="block text-sm mb-2">Export Method</label>
// // // //             <div className="flex space-x-2">
// // // //               <button
// // // //                 onClick={() => setExportMethod('browser')}
// // // //                 className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
// // // //                   exportMethod === 'browser' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
// // // //                 }`}
// // // //               >
// // // //                 <Video size={16} />
// // // //                 <span>Browser</span>
// // // //               </button>
// // // //               <button
// // // //                 onClick={() => setExportMethod('server')}
// // // //                 className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 transition-colors ${
// // // //                   exportMethod === 'server' ? 'bg-blue-600' : 'bg-gray-700 hover:bg-gray-650'
// // // //                 }`}
// // // //               >
// // // //                 <FileVideo size={16} />
// // // //                 <span>Server</span>
// // // //               </button>
// // // //             </div>
// // // //           </div>
          
// // // //           {/* Format Selection */}
// // // //           <div>
// // // //             <label className="block text-sm mb-2">Format</label>
// // // //             <select
// // // //               value={format}
// // // //               onChange={(e) => setFormat(e.target.value)}
// // // //               className="w-full px-3 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
// // // //             >
// // // //               <option value="mp4">MP4 (H.264) - Best quality</option>
// // // //               <option value="webm">WebM (VP9) - Smaller size</option>
// // // //               <option value="gif">GIF - Animated image</option>
// // // //             </select>
// // // //           </div>
          
// // // //           {/* Progress Bar */}
// // // //           {exporting && (
// // // //             <div>
// // // //               <div className="flex justify-between text-sm mb-1">
// // // //                 <span>Exporting...</span>
// // // //                 <span>{progress}%</span>
// // // //               </div>
// // // //               <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
// // // //                 <div
// // // //                   className="bg-blue-600 h-full transition-all duration-300"
// // // //                   style={{ width: `${progress}%` }}
// // // //                 />
// // // //               </div>
// // // //             </div>
// // // //           )}
          
// // // //           {/* Export Info */}
// // // //           <div className="bg-gray-900 rounded-lg p-3 text-sm">
// // // //             <p className="text-gray-400">Current Animation:</p>
// // // //             <p className="font-semibold">{currentMotion?.name || 'No animation selected'}</p>
// // // //             <p className="text-xs text-gray-400 mt-1">
// // // //               Duration: {currentMotion?.duration || 0}s | 
// // // //               Est. frames: {Math.ceil((currentMotion?.duration || 0) * 30)}
// // // //             </p>
// // // //             {exportMethod === 'browser' && (
// // // //               <p className="text-xs text-blue-400 mt-2">
// // // //                 ⚡ Browser export works offline but requires FFmpeg download
// // // //               </p>
// // // //             )}
// // // //             {exportMethod === 'server' && (
// // // //               <p className="text-xs text-green-400 mt-2">
// // // //                 ☁️ Server export is faster but requires backend setup
// // // //               </p>
// // // //             )}
// // // //           </div>
          
// // // //           {/* Buttons */}
// // // //           <div className="flex space-x-3">
// // // //             <button
// // // //               onClick={handleExport}
// // // //               disabled={exporting || !currentMotion}
// // // //               className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
// // // //             >
// // // //               {exporting ? (
// // // //                 <Loader size={16} className="animate-spin" />
// // // //               ) : (
// // // //                 <Download size={16} />
// // // //               )}
// // // //               <span>{exporting ? 'Exporting...' : 'Export'}</span>
// // // //             </button>
            
// // // //             <button
// // // //               onClick={onClose || (() => window.history.back())}
// // // //               className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors"
// // // //             >
// // // //               Cancel
// // // //             </button>
// // // //           </div>
// // // //         </div>
// // // //       </div>
// // // //     </div>
// // // //   );
// // // // }


// // // // // import React, { useState, useRef } from 'react';
// // // // // import { useAnimationStore } from '../stores/animationStore';
// // // // // import { FFmpeg } from '@ffmpeg/ffmpeg';
// // // // // import { fetchFile, toBlobURL } from '@ffmpeg/util';
// // // // // import axios from 'axios';
// // // // // import { Download, Video, Image, FileVideo, Loader } from 'lucide-react';

// // // // // const API_URL = 'http://localhost:5000/api';

// // // // // export function ExportPanel() {
// // // // //   const { currentMotion, isPlaying } = useAnimationStore();
// // // // //   const [exporting, setExporting] = useState(false);
// // // // //   const [progress, setProgress] = useState(0);
// // // // //   const [format, setFormat] = useState('mp4');
// // // // //   const [exportMethod, setExportMethod] = useState('browser'); // 'browser' or 'server'
// // // // //   const canvasRef = useRef(null);
// // // // //   const ffmpegRef = useRef(null);
  
// // // // //   // Browser-side export using FFmpeg.wasm
// // // // //   const exportBrowser = async () => {
// // // // //     setExporting(true);
// // // // //     setProgress(0);
    
// // // // //     try {
// // // // //       // Load FFmpeg
// // // // //       const ffmpeg = new FFmpeg();
// // // // //       ffmpegRef.current = ffmpeg;
      
// // // // //       ffmpeg.on('progress', ({ progress }) => {
// // // // //         setProgress(Math.round(progress * 100));
// // // // //       });
      
// // // // //       await ffmpeg.load({
// // // // //         coreURL: await toBlobURL('/ffmpeg-core.js', 'text/javascript'),
// // // // //         wasmURL: await toBlobURL('/ffmpeg-core.wasm', 'application/wasm'),
// // // // //       });
      
// // // // //       // Capture frames from canvas
// // // // //       const canvas = document.querySelector('canvas');
// // // // //       if (!canvas) throw new Error('Canvas not found');
      
// // // // //       const frames = [];
// // // // //       const duration = currentMotion?.duration || 2;
// // // // //       const fps = 30;
// // // // //       const totalFrames = Math.ceil(duration * fps);
      
// // // // //       for (let i = 0; i <= totalFrames; i++) {
// // // // //         // In real implementation, you'd render each frame at specific time
// // // // //         // For demo, we'll capture current frame multiple times
// // // // //         const dataUrl = canvas.toDataURL('image/png');
// // // // //         const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
// // // // //         frames.push(base64Data);
        
// // // // //         setProgress((i / totalFrames) * 50);
// // // // //         await new Promise(resolve => setTimeout(resolve, 50)); // Simulate render time
// // // // //       }
      
// // // // //       // Write frames to FFmpeg
// // // // //       for (let i = 0; i < frames.length; i++) {
// // // // //         await ffmpeg.writeFile(`frame_${i.toString().padStart(4, '0')}.png`, 
// // // // //                                Buffer.from(frames[i], 'base64'));
// // // // //       }
      
// // // // //       setProgress(70);
      
// // // // //       // Encode video
// // // // //       await ffmpeg.exec([
// // // // //         '-framerate', fps.toString(),
// // // // //         '-pattern_type', 'glob',
// // // // //         '-i', 'frame_*.png',
// // // // //         '-c:v', format === 'mp4' ? 'libx264' : 'libvpx-vp9',
// // // // //         '-pix_fmt', 'yuv420p',
// // // // //         '-y',
// // // // //         `output.${format}`
// // // // //       ]);
      
// // // // //       setProgress(90);
      
// // // // //       // Read output
// // // // //       const data = await ffmpeg.readFile(`output.${format}`);
// // // // //       const blob = new Blob([data], { type: `video/${format}` });
// // // // //       const url = URL.createObjectURL(blob);
      
// // // // //       // Download
// // // // //       const a = document.createElement('a');
// // // // //       a.href = url;
// // // // //       a.download = `stickman_animation_${Date.now()}.${format}`;
// // // // //       a.click();
      
// // // // //       URL.revokeObjectURL(url);
// // // // //       setProgress(100);
      
// // // // //       // Cleanup
// // // // //       for (let i = 0; i < frames.length; i++) {
// // // // //         await ffmpeg.deleteFile(`frame_${i.toString().padStart(4, '0')}.png`);
// // // // //       }
      
// // // // //     } catch (error) {
// // // // //       console.error('Export failed:', error);
// // // // //       alert('Export failed: ' + error.message);
// // // // //     } finally {
// // // // //       setExporting(false);
// // // // //       setTimeout(() => setProgress(0), 2000);
// // // // //     }
// // // // //   };
  
// // // // //   // Server-side export
// // // // //   const exportServer = async () => {
// // // // //     setExporting(true);
    
// // // // //     try {
// // // // //       const token = localStorage.getItem('token'); // You'd store this on login
      
// // // // //       const response = await axios.post(`${API_URL}/export`, {
// // // // //         motion_id: currentMotion?.id,
// // // // //         format: format,
// // // // //         options: {
// // // // //           fps: 30,
// // // // //           quality: 'high',
// // // // //           resolution: '1920x1080'
// // // // //         }
// // // // //       }, {
// // // // //         headers: { Authorization: `Bearer ${token}` }
// // // // //       });
      
// // // // //       const { job_id } = response.data;
      
// // // // //       // Poll for completion
// // // // //       const pollInterval = setInterval(async () => {
// // // // //         const statusRes = await axios.get(`${API_URL}/export/${job_id}`, {
// // // // //           headers: { Authorization: `Bearer ${token}` }
// // // // //         });
        
// // // // //         if (statusRes.data.status === 'completed') {
// // // // //           clearInterval(pollInterval);
// // // // //           setExporting(false);
          
// // // // //           // Download the file
// // // // //           if (statusRes.data.output_url) {
// // // // //             window.open(statusRes.data.output_url, '_blank');
// // // // //           }
          
// // // // //           alert('Export completed! Your video is ready.');
// // // // //         } else if (statusRes.data.status === 'failed') {
// // // // //           clearInterval(pollInterval);
// // // // //           setExporting(false);
// // // // //           alert('Export failed: ' + statusRes.data.error_message);
// // // // //         } else {
// // // // //           setProgress(prev => Math.min(prev + 10, 90));
// // // // //         }
// // // // //       }, 2000);
      
// // // // //     } catch (error) {
// // // // //       console.error('Server export failed:', error);
// // // // //       alert('Failed to start server export');
// // // // //       setExporting(false);
// // // // //     }
// // // // //   };
  
// // // // //   const handleExport = () => {
// // // // //     if (exportMethod === 'browser') {
// // // // //       exportBrowser();
// // // // //     } else {
// // // // //       exportServer();
// // // // //     }
// // // // //   };
  
// // // // //   return (
// // // // //     <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
// // // // //       <div className="bg-gray-800 rounded-xl p-6 w-96 max-w-md">
// // // // //         <h2 className="text-xl font-bold mb-4">Export Animation</h2>
        
// // // // //         <div className="space-y-4">
// // // // //           {/* Export Method */}
// // // // //           <div>
// // // // //             <label className="block text-sm mb-2">Export Method</label>
// // // // //             <div className="flex space-x-2">
// // // // //               <button
// // // // //                 onClick={() => setExportMethod('browser')}
// // // // //                 className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 ${
// // // // //                   exportMethod === 'browser' ? 'bg-blue-600' : 'bg-gray-700'
// // // // //                 }`}
// // // // //               >
// // // // //                 <Video size={16} />
// // // // //                 <span>Browser (FFmpeg.wasm)</span>
// // // // //               </button>
// // // // //               <button
// // // // //                 onClick={() => setExportMethod('server')}
// // // // //                 className={`flex-1 px-3 py-2 rounded-lg flex items-center justify-center space-x-2 ${
// // // // //                   exportMethod === 'server' ? 'bg-blue-600' : 'bg-gray-700'
// // // // //                 }`}
// // // // //               >
// // // // //                 <FileVideo size={16} />
// // // // //                 <span>Server (Cloud)</span>
// // // // //               </button>
// // // // //             </div>
// // // // //           </div>
          
// // // // //           {/* Format Selection */}
// // // // //           <div>
// // // // //             <label className="block text-sm mb-2">Format</label>
// // // // //             <select
// // // // //               value={format}
// // // // //               onChange={(e) => setFormat(e.target.value)}
// // // // //               className="w-full px-3 py-2 bg-gray-700 rounded-lg"
// // // // //             >
// // // // //               <option value="mp4">MP4 (H.264)</option>
// // // // //               <option value="webm">WebM (VP9)</option>
// // // // //               <option value="gif">GIF</option>
// // // // //             </select>
// // // // //           </div>
          
// // // // //           {/* Progress Bar */}
// // // // //           {exporting && (
// // // // //             <div>
// // // // //               <div className="flex justify-between text-sm mb-1">
// // // // //                 <span>Exporting...</span>
// // // // //                 <span>{progress}%</span>
// // // // //               </div>
// // // // //               <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
// // // // //                 <div
// // // // //                   className="bg-blue-600 h-full transition-all duration-300"
// // // // //                   style={{ width: `${progress}%` }}
// // // // //                 />
// // // // //               </div>
// // // // //             </div>
// // // // //           )}
          
// // // // //           {/* Export Info */}
// // // // //           <div className="bg-gray-900 rounded-lg p-3 text-sm">
// // // // //             <p className="text-gray-400">Current Animation:</p>
// // // // //             <p className="font-semibold">{currentMotion?.name || 'No animation selected'}</p>
// // // // //             <p className="text-xs text-gray-400 mt-1">
// // // // //               Duration: {currentMotion?.duration || 0}s | 
// // // // //               Frames: {Math.ceil((currentMotion?.duration || 0) * 30)}
// // // // //             </p>
// // // // //           </div>
          
// // // // //           {/* Buttons */}
// // // // //           <div className="flex space-x-3">
// // // // //             <button
// // // // //               onClick={handleExport}
// // // // //               disabled={exporting || !currentMotion}
// // // // //               className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 rounded-lg flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
// // // // //             >
// // // // //               {exporting ? (
// // // // //                 <Loader size={16} className="animate-spin" />
// // // // //               ) : (
// // // // //                 <Download size={16} />
// // // // //               )}
// // // // //               <span>{exporting ? 'Exporting...' : 'Export'}</span>
// // // // //             </button>
            
// // // // //             <button
// // // // //               onClick={() => window.history.back()}
// // // // //               className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
// // // // //             >
// // // // //               Cancel
// // // // //             </button>
// // // // //           </div>
          
// // // // //           <p className="text-xs text-gray-400 text-center mt-4">
// // // // //             {exportMethod === 'browser' 
// // // // //               ? 'Browser export uses FFmpeg.wasm - works offline but may be slower' 
// // // // //               : 'Server export is faster but requires internet connection'}
// // // // //           </p>
// // // // //         </div>
// // // // //       </div>
// // // // //     </div>
// // // // //   );
// // // // // }