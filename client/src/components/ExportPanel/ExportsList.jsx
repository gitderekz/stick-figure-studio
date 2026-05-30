import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Download, Video, Trash2, ExternalLink } from 'lucide-react';

export function ExportsList() {
  const [exports, setExports] = useState([]);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    fetchExports();
  }, []);
  
  const fetchExports = async () => {
    try {
      const response = await axios.get('/export/list');
      setExports(response.data);
    } catch (error) {
      console.error('Failed to fetch exports:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const handleDownload = async (output_url) => {
    try {
      const backendUrl = 'http://localhost:5000';
      window.open(`${backendUrl}${output_url}`, '_blank');
    } catch (error) {
      console.error('Download failed:', error);
      alert('Failed to download file');
    }
  };
  
  const formatDate = (date) => {
    return new Date(date).toLocaleString();
  };
  
  const getStatusBadge = (status) => {
    switch(status) {
      case 'completed':
        return <span className="px-2 py-1 bg-green-600 rounded-full text-xs">✅ Completed</span>;
      case 'processing':
        return <span className="px-2 py-1 bg-yellow-600 rounded-full text-xs">⏳ Processing</span>;
      case 'failed':
        return <span className="px-2 py-1 bg-red-600 rounded-full text-xs">❌ Failed</span>;
      default:
        return <span className="px-2 py-1 bg-gray-600 rounded-full text-xs">⏸ Pending</span>;
    }
  };
  
  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }
  
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold mb-4">Your Exports</h3>
      
      {exports.length === 0 ? (
        <div className="text-center text-gray-400 py-8">
          <Video size={48} className="mx-auto mb-2 opacity-50" />
          <p>No exports yet</p>
          <p className="text-sm">Create your first export from the Export tab</p>
        </div>
      ) : (
        <div className="space-y-3">
          {exports.map(exp => (
            <div key={exp.id} className="bg-gray-700 rounded-lg p-3">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center space-x-2 mb-2">
                    <h4 className="font-semibold">{exp.Motion?.name || 'Unknown Motion'}</h4>
                    {getStatusBadge(exp.status)}
                  </div>
                  <div className="text-xs text-gray-400 space-y-1">
                    <p>Format: {exp.format.toUpperCase()}</p>
                    <p>Created: {formatDate(exp.created_at)}</p>
                    {exp.completed_at && <p>Completed: {formatDate(exp.completed_at)}</p>}
                  </div>
                </div>
                
                <div className="flex space-x-2">
                  {exp.status === 'completed' && (
                    <button
                      onClick={() => handleDownload(exp.output_url)}
                      className="p-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                      title="Download"
                    >
                      <Download size={16} />
                    </button>
                  )}
                  {exp.output_url && exp.status === 'completed' && (
                    <a
                      href={exp.output_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 bg-green-600 hover:bg-green-700 rounded-lg transition-colors"
                      title="View"
                    >
                      <ExternalLink size={16} />
                    </a>
                  )}
                </div>
              </div>
              
              {exp.status === 'processing' && (
                <div className="mt-2">
                  <div className="w-full bg-gray-600 rounded-full h-1 overflow-hidden">
                    <div className="bg-blue-500 h-full animate-pulse" style={{ width: '50%' }}></div>
                  </div>
                </div>
              )}
              
              {exp.error_message && (
                <p className="text-xs text-red-400 mt-2">{exp.error_message}</p>
              )}
            </div>
          ))}
        </div>
      )}
      
      <button
        onClick={fetchExports}
        className="w-full mt-4 px-3 py-2 bg-gray-700 rounded-lg text-sm hover:bg-gray-600 transition-colors"
      >
        Refresh
      </button>
    </div>
  );
}