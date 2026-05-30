// client/src/components/ExportPanel/ExportsLibrary.jsx
import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Download, Trash2, ExternalLink, Video, FileVideo, Image, Loader, AlertCircle, Calendar, HardDrive } from 'lucide-react';

export function ExportsLibrary() {
  const [exports, setExports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  const fetchExports = useCallback(async () => {
    try {
      setLoading(true);
      const response = await axios.get('/export/list');
      setExports(response.data);
      setError(null);
    } catch (err) {
      console.error('Failed to fetch exports:', err);
      setError('Failed to load exports. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchExports();
  }, [fetchExports]);

  const handleDownload = async (job) => {
    try {
      setDownloadingId(job.id);
      const response = await axios.get(`/export/download/${job.id}`, {
        responseType: 'blob'
      });
      
      const blob = new Blob([response.data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${job.Motion?.name || 'export'}_${job.id}.${job.format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
    } catch (err) {
      console.error('Download failed:', err);
      alert('Failed to download file');
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePreview = (job) => {
    const backendUrl = 'http://localhost:5000';
    window.open(`${backendUrl}${job.output_url}`, '_blank');
  };

  const handleDelete = async (jobId) => {
    if (!confirm('Are you sure you want to delete this export?')) return;
    
    try {
      setDeletingId(jobId);
      await axios.delete(`/export/${jobId}`);
      await fetchExports();
    } catch (err) {
      console.error('Delete failed:', err);
      alert('Failed to delete export');
    } finally {
      setDeletingId(null);
    }
  };

  const getFormatIcon = (format) => {
    switch(format) {
      case 'mp4': return <Video size={20} className="text-blue-400" />;
      case 'webm': return <FileVideo size={20} className="text-green-400" />;
      case 'gif': return <Image size={20} className="text-purple-400" />;
      default: return <Video size={20} />;
    }
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'completed':
        return <span className="px-2 py-1 bg-green-600 rounded-full text-xs">✅ Ready</span>;
      case 'processing':
        return <span className="px-2 py-1 bg-yellow-600 rounded-full text-xs animate-pulse">⏳ Processing</span>;
      case 'failed':
        return <span className="px-2 py-1 bg-red-600 rounded-full text-xs">❌ Failed</span>;
      default:
        return <span className="px-2 py-1 bg-gray-600 rounded-full text-xs">⏸ Pending</span>;
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return 'Unknown';
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString();
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader className="animate-spin" size={32} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-900/20 border border-red-700 rounded-lg p-4 text-center">
        <AlertCircle className="mx-auto mb-2 text-red-500" size={24} />
        <p className="text-red-400">{error}</p>
        <button
          onClick={fetchExports}
          className="mt-2 px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (exports.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="bg-gray-700 rounded-full p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
          <Video size={32} className="text-gray-400" />
        </div>
        <h3 className="text-lg font-semibold mb-2">No exports yet</h3>
        <p className="text-gray-400 text-sm">Create your first export from the Export tab</p>
      </div>
    );
  }

  const totalSize = exports
    .filter(e => e.status === 'completed')
    .reduce((sum, e) => sum + (e.file_size || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-lg font-semibold">Your Exports</h3>
          <p className="text-xs text-gray-400 mt-1">
            {exports.filter(e => e.status === 'completed').length} completed exports • 
            Total: {formatFileSize(totalSize)}
          </p>
        </div>
        <button
          onClick={fetchExports}
          disabled={loading}
          className="px-3 py-1 bg-gray-700 rounded-lg text-sm hover:bg-gray-600 transition-colors flex items-center space-x-1"
        >
          {loading ? <Loader size={14} className="animate-spin" /> : <span>⟳ Refresh</span>}
        </button>
      </div>
      
      <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
        {exports.map(exp => (
          <div 
            key={exp.id} 
            className={`bg-gray-700 rounded-lg p-4 transition-all hover:bg-gray-650 ${
              exp.status === 'processing' ? 'animate-pulse' : ''
            }`}
          >
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <div className="flex items-center space-x-3 mb-2">
                  {getFormatIcon(exp.format)}
                  <h4 className="font-semibold">{exp.Motion?.name || 'Unknown Motion'}</h4>
                  {getStatusBadge(exp.status)}
                </div>
                
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-400">
                  <div className="flex items-center space-x-1">
                    <HardDrive size={12} />
                    <span>Format: {exp.format.toUpperCase()}</span>
                  </div>
                  <div className="flex items-center space-x-1">
                    <Calendar size={12} />
                    <span>Created: {formatDate(exp.created_at)}</span>
                  </div>
                  {exp.completed_at && (
                    <div className="flex items-center space-x-1 col-span-2">
                      <span>Completed: {formatDate(exp.completed_at)}</span>
                    </div>
                  )}
                  {exp.error_message && exp.status === 'completed' && (
                    <div className="col-span-2 text-green-400 text-xs">
                      {exp.error_message}
                    </div>
                  )}
                  {exp.error_message && exp.status === 'failed' && (
                    <div className="col-span-2 text-red-400 text-xs">
                      Error: {exp.error_message}
                    </div>
                  )}
                </div>
              </div>
              
              <div className="flex space-x-2 ml-4">
                {exp.status === 'completed' && (
                  <>
                    <button
                      onClick={() => handlePreview(exp)}
                      className="p-2 bg-green-600 hover:bg-green-700 rounded-lg transition-colors"
                      title="Preview"
                    >
                      <ExternalLink size={16} />
                    </button>
                    <button
                      onClick={() => handleDownload(exp)}
                      disabled={downloadingId === exp.id}
                      className="p-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50"
                      title="Download"
                    >
                      {downloadingId === exp.id ? 
                        <Loader size={16} className="animate-spin" /> : 
                        <Download size={16} />
                      }
                    </button>
                  </>
                )}
                {exp.status === 'processing' && (
                  <div className="px-3 py-2 bg-gray-600 rounded-lg text-xs">
                    Processing...
                  </div>
                )}
                <button
                  onClick={() => handleDelete(exp.id)}
                  disabled={deletingId === exp.id}
                  className="p-2 bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50"
                  title="Delete"
                >
                  {deletingId === exp.id ? 
                    <Loader size={16} className="animate-spin" /> : 
                    <Trash2 size={16} />
                  }
                </button>
              </div>
            </div>
            
            {exp.status === 'processing' && (
              <div className="mt-3">
                <div className="w-full bg-gray-600 rounded-full h-1 overflow-hidden">
                  <div className="bg-blue-500 h-full animate-pulse" style={{ width: '50%' }}></div>
                </div>
                <p className="text-xs text-gray-400 mt-1">{exp.error_message || 'Processing...'}</p>
              </div>
            )}
          </div>
        ))}
      </div>
      
      <div className="pt-4 border-t border-gray-700 text-center">
        <p className="text-xs text-gray-500">
          Exports are stored on the server • 
          <button onClick={fetchExports} className="text-blue-400 hover:underline ml-1">
            Refresh list
          </button>
        </p>
      </div>
    </div>
  );
}








// import React, { useState, useEffect, useCallback } from 'react';
// import axios from 'axios';
// import { Download, Trash2, ExternalLink, Video, FileVideo, Image, Loader, AlertCircle, Calendar, HardDrive } from 'lucide-react';

// export function ExportsLibrary() {
//   const [exports, setExports] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState(null);
//   const [deletingId, setDeletingId] = useState(null);
//   const [downloadingId, setDownloadingId] = useState(null);

//   const fetchExports = useCallback(async () => {
//     try {
//       setLoading(true);
//       const response = await axios.get('/export/list');
//       setExports(response.data);
//       setError(null);
//     } catch (err) {
//       console.error('Failed to fetch exports:', err);
//       setError('Failed to load exports. Please try again.');
//     } finally {
//       setLoading(false);
//     }
//   }, []);

//   useEffect(() => {
//     fetchExports();
//   }, [fetchExports]);

//   const handleDownload = async (job) => {
//     try {
//       setDownloadingId(job.id);
//       // Use backend URL directly
//       const backendUrl = 'http://localhost:5000';
//       const fileUrl = `${backendUrl}${job.output_url}`;
      
//       // Open in new tab for preview
//       window.open(fileUrl, '_blank');
      
//       // Also trigger download
//       const response = await axios.get(`/export/download/${job.id}`, {
//         responseType: 'blob'
//       });
      
//       const blob = new Blob([response.data]);
//       const url = URL.createObjectURL(blob);
//       const a = document.createElement('a');
//       a.href = url;
//       a.download = `${job.Motion?.name || 'export'}_${job.id}.${job.format}`;
//       document.body.appendChild(a);
//       a.click();
//       document.body.removeChild(a);
//       URL.revokeObjectURL(url);
      
//     } catch (err) {
//       console.error('Download failed:', err);
//       alert('Failed to download file');
//     } finally {
//       setDownloadingId(null);
//     }
//   };

//   const handleDelete = async (jobId) => {
//     if (!confirm('Are you sure you want to delete this export?')) return;
    
//     try {
//       setDeletingId(jobId);
//       await axios.delete(`/export/${jobId}`);
//       await fetchExports();
//     } catch (err) {
//       console.error('Delete failed:', err);
//       alert('Failed to delete export');
//     } finally {
//       setDeletingId(null);
//     }
//   };

//   const getFormatIcon = (format) => {
//     switch(format) {
//       case 'mp4': return <Video size={20} className="text-blue-400" />;
//       case 'webm': return <FileVideo size={20} className="text-green-400" />;
//       case 'gif': return <Image size={20} className="text-purple-400" />;
//       default: return <Video size={20} />;
//     }
//   };

//   const getStatusBadge = (status) => {
//     switch(status) {
//       case 'completed':
//         return <span className="px-2 py-1 bg-green-600 rounded-full text-xs">✅ Ready</span>;
//       case 'processing':
//         return <span className="px-2 py-1 bg-yellow-600 rounded-full text-xs animate-pulse">⏳ Processing</span>;
//       case 'failed':
//         return <span className="px-2 py-1 bg-red-600 rounded-full text-xs">❌ Failed</span>;
//       default:
//         return <span className="px-2 py-1 bg-gray-600 rounded-full text-xs">⏸ Pending</span>;
//     }
//   };

//   const formatFileSize = (bytes) => {
//     if (!bytes) return 'Unknown';
//     const sizes = ['B', 'KB', 'MB', 'GB'];
//     const i = Math.floor(Math.log(bytes) / Math.log(1024));
//     return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
//   };

//   const formatDate = (date) => {
//     return new Date(date).toLocaleString();
//   };

//   if (loading) {
//     return (
//       <div className="flex justify-center items-center h-64">
//         <Loader className="animate-spin" size={32} />
//       </div>
//     );
//   }

//   if (error) {
//     return (
//       <div className="bg-red-900/20 border border-red-700 rounded-lg p-4 text-center">
//         <AlertCircle className="mx-auto mb-2 text-red-500" size={24} />
//         <p className="text-red-400">{error}</p>
//         <button
//           onClick={fetchExports}
//           className="mt-2 px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
//         >
//           Retry
//         </button>
//       </div>
//     );
//   }

//   if (exports.length === 0) {
//     return (
//       <div className="text-center py-12">
//         <div className="bg-gray-700 rounded-full p-4 w-16 h-16 mx-auto mb-4 flex items-center justify-center">
//           <Video size={32} className="text-gray-400" />
//         </div>
//         <h3 className="text-lg font-semibold mb-2">No exports yet</h3>
//         <p className="text-gray-400 text-sm">Create your first export from the Export tab</p>
//       </div>
//     );
//   }

//   // Calculate total size
//   const totalSize = exports
//     .filter(e => e.status === 'completed')
//     .reduce((sum, e) => sum + (e.file_size || 0), 0);

//   return (
//     <div className="space-y-4">
//       <div className="flex justify-between items-center mb-4">
//         <div>
//           <h3 className="text-lg font-semibold">Your Exports</h3>
//           <p className="text-xs text-gray-400 mt-1">
//             {exports.filter(e => e.status === 'completed').length} completed exports • 
//             Total: {formatFileSize(totalSize)}
//           </p>
//         </div>
//         <button
//           onClick={fetchExports}
//           disabled={loading}
//           className="px-3 py-1 bg-gray-700 rounded-lg text-sm hover:bg-gray-600 transition-colors flex items-center space-x-1"
//         >
//           {loading ? <Loader size={14} className="animate-spin" /> : <span>⟳ Refresh</span>}
//         </button>
//       </div>
      
//       <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
//         {exports.map(exp => (
//           <div 
//             key={exp.id} 
//             className={`bg-gray-700 rounded-lg p-4 transition-all hover:bg-gray-650 ${
//               exp.status === 'processing' ? 'animate-pulse' : ''
//             }`}
//           >
//             <div className="flex justify-between items-start">
//               <div className="flex-1">
//                 <div className="flex items-center space-x-3 mb-2">
//                   {getFormatIcon(exp.format)}
//                   <h4 className="font-semibold">{exp.Motion?.name || 'Unknown Motion'}</h4>
//                   {getStatusBadge(exp.status)}
//                 </div>
                
//                 <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-400">
//                   <div className="flex items-center space-x-1">
//                     <HardDrive size={12} />
//                     <span>Format: {exp.format.toUpperCase()}</span>
//                   </div>
//                   <div className="flex items-center space-x-1">
//                     <Calendar size={12} />
//                     <span>Created: {formatDate(exp.created_at)}</span>
//                   </div>
//                   {exp.completed_at && (
//                     <div className="flex items-center space-x-1 col-span-2">
//                       <span>Completed: {formatDate(exp.completed_at)}</span>
//                     </div>
//                   )}
//                   {exp.error_message && exp.status === 'completed' && (
//                     <div className="col-span-2 text-green-400 text-xs">
//                       {exp.error_message}
//                     </div>
//                   )}
//                   {exp.error_message && exp.status === 'failed' && (
//                     <div className="col-span-2 text-red-400 text-xs">
//                       Error: {exp.error_message}
//                     </div>
//                   )}
//                 </div>
//               </div>
              
//               <div className="flex space-x-2 ml-4">
//                 {exp.status === 'completed' && (
//                   <>
//                     <button
//                       onClick={() => handleDownload(exp)}
//                       disabled={downloadingId === exp.id}
//                       className="p-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50"
//                       title="Download"
//                     >
//                       {downloadingId === exp.id ? 
//                         <Loader size={16} className="animate-spin" /> : 
//                         <Download size={16} />
//                       }
//                     </button>
//                     <button
//                       onClick={() => window.open(`http://localhost:5000${exp.output_url}`, '_blank')}
//                       className="p-2 bg-green-600 hover:bg-green-700 rounded-lg transition-colors"
//                       title="Preview"
//                     >
//                       <ExternalLink size={16} />
//                     </button>
//                   </>
//                 )}
//                 {exp.status === 'processing' && (
//                   <div className="px-3 py-2 bg-gray-600 rounded-lg text-xs">
//                     Processing...
//                   </div>
//                 )}
//                 <button
//                   onClick={() => handleDelete(exp.id)}
//                   disabled={deletingId === exp.id}
//                   className="p-2 bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50"
//                   title="Delete"
//                 >
//                   {deletingId === exp.id ? 
//                     <Loader size={16} className="animate-spin" /> : 
//                     <Trash2 size={16} />
//                   }
//                 </button>
//               </div>
//             </div>
            
//             {exp.status === 'processing' && (
//               <div className="mt-3">
//                 <div className="w-full bg-gray-600 rounded-full h-1 overflow-hidden">
//                   <div className="bg-blue-500 h-full animate-pulse" style={{ width: '50%' }}></div>
//                 </div>
//                 <p className="text-xs text-gray-400 mt-1">{exp.error_message || 'Processing...'}</p>
//               </div>
//             )}
//           </div>
//         ))}
//       </div>
      
//       <div className="pt-4 border-t border-gray-700 text-center">
//         <p className="text-xs text-gray-500">
//           Exports are stored for 30 days • 
//           <button onClick={fetchExports} className="text-blue-400 hover:underline ml-1">
//             Refresh list
//           </button>
//         </p>
//       </div>
//     </div>
//   );
// }