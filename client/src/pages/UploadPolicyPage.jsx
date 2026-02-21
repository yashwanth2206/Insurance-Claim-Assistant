import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import './UploadPolicyPage.css';

function UploadPolicyPage() {
  const navigate = useNavigate();

  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [uploadedMeta, setUploadedMeta] = useState(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = () => setIsDragging(false);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) { setFile(dropped); setError(''); }
  };

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (selected) { setFile(selected); setError(''); }
  };

  const removeFile = () => { setFile(null); setUploadedMeta(null); };

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('policyDocument', file);

      const res = await api.post('/upload-policy', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const { policyId, sessionId, structuredMetadata } = res.data.data;

      // Persist policyId and sessionId for the chat page
      localStorage.setItem('policyId', policyId);
      localStorage.setItem('sessionId', sessionId);

      setUploadedMeta({ policyId, structuredMetadata });

      // Short delay to show success, then navigate
      setTimeout(() => navigate('/chat'), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const insuranceTypeLabel = uploadedMeta?.structuredMetadata?.insuranceType;

  return (
    <div className="page upload-page">
      <div className="container">
        <div className="upload-header animate-in">
          <h1 className="section-title">Upload Policy Document</h1>
          <p className="section-subtitle">
            Upload your insurance policy to get AI-powered claim assistance.
          </p>
        </div>

        <div className="upload-area-wrapper animate-in" style={{ animationDelay: '0.15s' }}>
          <div
            className={`upload-dropzone glass-card ${isDragging ? 'dragging' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            {!file ? (
              <>
                <div className="upload-icon">📁</div>
                <h3 className="upload-title">Drag &amp; drop your file here</h3>
                <p className="upload-hint">or click to browse</p>
                <input
                  type="file"
                  id="fileInput"
                  className="file-input"
                  accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
                  onChange={handleFileChange}
                />
                <label htmlFor="fileInput" className="btn btn-outline upload-btn">
                  Browse Files
                </label>
                <p className="upload-formats">Supported: PDF, DOCX, TXT, PNG, JPG (max 10MB)</p>
              </>
            ) : (
              <div className="file-preview">
                <div className="file-icon">📄</div>
                <div className="file-info">
                  <h4 className="file-name">{file.name}</h4>
                  <p className="file-size">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <button className="remove-file" onClick={removeFile}>✕</button>
              </div>
            )}
          </div>

          {/* Error */}
          {error && <p className="upload-error">⚠️ {error}</p>}

          {/* Success confirmation */}
          {uploadedMeta && (
            <div className="upload-success glass-card">
              <p className="success-title">✅ Policy processed successfully!</p>
              {insuranceTypeLabel && (
                <p className="success-type">
                  Detected insurance type: <strong>{insuranceTypeLabel}</strong>
                </p>
              )}
              <p className="success-redirect">Redirecting to chat...</p>
            </div>
          )}

          {/* Upload button */}
          {file && !uploadedMeta && (
            <button
              className="btn btn-primary upload-submit"
              onClick={handleUpload}
              disabled={loading}
            >
              {loading ? (
                <span className="btn-spinner">
                  <span className="spinner" /> Processing...
                </span>
              ) : (
                'Upload & Process →'
              )}
            </button>
          )}
        </div>

        <div className="upload-info animate-in" style={{ animationDelay: '0.3s' }}>
          <div className="info-card glass-card">
            <h4>🔒 Secure Processing</h4>
            <p>Your documents are encrypted and processed securely.</p>
          </div>
          <div className="info-card glass-card">
            <h4>⚡ Instant Analysis</h4>
            <p>Our AI extracts key policy info and prepares it for claim evaluation.</p>
          </div>
          <div className="info-card glass-card">
            <h4>🗂️ Smart Organisation</h4>
            <p>Policies are automatically linked to your sessions.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default UploadPolicyPage;
