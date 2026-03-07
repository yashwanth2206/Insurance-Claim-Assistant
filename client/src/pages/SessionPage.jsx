import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import api from '../services/api';
import './SessionPage.css';

/* ── Status Config ── */
const STATUS_CONFIG = {
  Eligible: { color: 'status-green', icon: '✅' },
  'Not Eligible': { color: 'status-red', icon: '❌' },
  'Needs Review': { color: 'status-orange', icon: '⚠️' },
  'Insufficient Data': { color: 'status-gray', icon: '🔍' },
};

/* ── Rule Evaluation Block ── */
function RuleEvaluationBlock({ evaluation }) {
  if (!evaluation || !evaluation.status) return null;
  const cfg = STATUS_CONFIG[evaluation.status] || STATUS_CONFIG['Insufficient Data'];
  return (
    <div className={`rule-block glass-card ${cfg.color}`}>
      <div className="rule-header">
        <span className="rule-icon">{cfg.icon}</span>
        <div>
          <p className="rule-status">{evaluation.status}</p>
          <p className="rule-confidence">
            Confidence: <strong>{(evaluation.confidenceScore * 100).toFixed(0)}%</strong>
          </p>
        </div>
        <div className="rule-score-bar">
          <div className="rule-score-fill" style={{ width: `${evaluation.confidenceScore * 100}%` }} />
        </div>
      </div>
      {evaluation.reasons?.length > 0 && (
        <div className="rule-section">
          <p className="rule-label issue-label">❌ Issues</p>
          <ul className="rule-list">{evaluation.reasons.map((r, i) => <li key={i}>• {r}</li>)}</ul>
        </div>
      )}
      {evaluation.satisfiedCriteria?.length > 0 && (
        <div className="rule-section">
          <p className="rule-label satisfied-label">✅ Criteria Met</p>
          <ul className="rule-list">{evaluation.satisfiedCriteria.map((s, i) => <li key={i}>• {s}</li>)}</ul>
        </div>
      )}
      {evaluation.warnings?.length > 0 && (
        <div className="rule-section">
          <p className="rule-label warning-label">⚠️ Warnings</p>
          <ul className="rule-list">{evaluation.warnings.map((w, i) => <li key={i}>• {w}</li>)}</ul>
        </div>
      )}
      {evaluation.missingInputs?.length > 0 && (
        <div className="rule-section">
          <p className="rule-label missing-label">📋 Missing Info Needed</p>
          <ul className="rule-list">{evaluation.missingInputs.map((m, i) => <li key={i}>• {m}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

/* ── Upload Zone ── */
function UploadZone({ onUploadComplete, sessionId, isInline }) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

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

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('policyDocument', file);
      if (sessionId) formData.append('sessionId', sessionId);

      // Attach userId so the session is linked to the logged-in user
      try {
        const u = JSON.parse(localStorage.getItem('user') || '{}');
        if (u._id) formData.append('userId', u._id);
      } catch { /* ignore */ }

      const res = await api.post('/upload-policy', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const data = res.data.data;
      onUploadComplete(data);
      setFile(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={`upload-zone ${isInline ? 'upload-inline' : 'upload-full'}`}>
      {!isInline && (
        <div className="upload-header">
          <h2>Upload Policy Document</h2>
          <p>Upload your insurance policy to start a new claim evaluation session.</p>
        </div>
      )}

      <div
        className={`drop-area ${isDragging ? 'dragging' : ''} ${file ? 'has-file' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !file && document.getElementById(isInline ? 'addDocInput' : 'fileInput')?.click()}
      >
        {file ? (
          <div className="file-preview">
            <span className="file-icon">📄</span>
            <div className="file-info">
              <p className="file-name">{file.name}</p>
              <p className="file-size">{(file.size / 1024).toFixed(1)} KB</p>
            </div>
            <button className="remove-btn" onClick={(e) => { e.stopPropagation(); setFile(null); }}>✕</button>
          </div>
        ) : (
          <div className="drop-content">
            <span className="drop-icon">{isInline ? '📎' : '📁'}</span>
            <p>{isInline ? 'Drop file or click to add' : 'Drag & drop your policy PDF here'}</p>
            <p className="drop-hint">or click to browse • PDF, DOCX, TXT</p>
          </div>
        )}
        <input
          id={isInline ? 'addDocInput' : 'fileInput'}
          type="file"
          accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
          onChange={handleFileChange}
          hidden
        />
      </div>

      {error && <p className="upload-error">⚠️ {error}</p>}

      {file && (
        <button className="btn btn-primary upload-btn" onClick={handleUpload} disabled={uploading}>
          {uploading ? (
            <><span className="spinner" /> Processing...</>
          ) : (
            isInline ? '📎 Add Document' : '🚀 Upload & Start Session'
          )}
        </button>
      )}
    </div>
  );
}

/* ── Main Session Page ── */
function SessionPage() {
  const { sessionId: urlSessionId } = useParams();
  const navigate = useNavigate();

  // Phase: 'upload' or 'chat'
  const [phase, setPhase] = useState('upload');
  const [showAddDoc, setShowAddDoc] = useState(false);

  // Session + policy state
  const [sessionId, setSessionId] = useState('');
  const [policyId, setPolicyId] = useState('');

  // Chat state
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ruleEvaluation, setRuleEvaluation] = useState(null);
  const bottomRef = useRef(null);
  const prevMsgCount = useRef(0);

  // Session list for sidebar
  const [sessions, setSessions] = useState([]);

  // Get user ID from localStorage
  const getUserId = () => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return u._id || '000000000000000000000000';
    } catch { return '000000000000000000000000'; }
  };

  // Auto-scroll only when new messages arrive
  useEffect(() => {
    if (messages.length > prevMsgCount.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevMsgCount.current = messages.length;
  }, [messages]);

  // Load sessions for sidebar
  useEffect(() => {
    api.get(`/session/user/${getUserId()}`)
      .then((res) => setSessions(res.data.data || []))
      .catch(() => {});
  }, [sessionId]); // refresh when session changes

  // Resume existing session from URL params
  useEffect(() => {
    if (urlSessionId) {
      loadSession(urlSessionId);
    }
  }, [urlSessionId]);

  const loadSession = async (sid) => {
    try {
      const res = await api.get(`/session/${sid}`);
      const data = res.data.data;
      setSessionId(sid);
      setPolicyId(data.policyId?._id || data.policyId || '');
      setRuleEvaluation(data.ruleEvaluation?.status ? data.ruleEvaluation : null);

      // Load chat history
      const chatRes = await api.get(`/chat/${sid}`);
      const chatMsgs = (chatRes.data.data?.messages || []).map((m, i) => ({
        id: i,
        sender: m.sender,
        content: m.content,
        timestamp: new Date(m.timestamp || m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }));

      if (chatMsgs.length > 0) {
        setMessages(chatMsgs);
      } else {
        setMessages([{
          id: 1,
          sender: 'agent',
          content: "Welcome back! Continue describing your claim — include details like the type, amount, and incident date.",
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }]);
      }

      setPhase('chat');
    } catch {
      // Session not found, stay in upload phase
      setPhase('upload');
    }
  };

  // Handle initial upload complete
  const handleUploadComplete = (data) => {
    const newSessionId = data.sessionId;
    const newPolicyId = data.policyId;
    const meta = data.structuredMetadata;

    setSessionId(newSessionId);
    setPolicyId(newPolicyId);
    localStorage.setItem('policyId', newPolicyId);
    localStorage.setItem('sessionId', newSessionId);

    const insuranceType = meta?.insuranceType || 'your';

    setMessages([{
      id: 1,
      sender: 'agent',
      content: `✅ Policy uploaded and analyzed successfully!\n\n📋 Detected: **${insuranceType}** insurance\n${meta?.coverageItems?.length ? `📌 Coverage: ${meta.coverageItems.join(', ')}` : ''}\n${meta?.waitingPeriodDays ? `⏳ Waiting period: ${meta.waitingPeriodDays} days` : ''}\n\nDescribe your claim — include the type, amount, and incident date.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);

    setPhase('chat');
    navigate(`/session/${newSessionId}`, { replace: true });
  };

  // Handle add-doc complete (inline upload during chat)
  const handleAddDocComplete = (data) => {
    setShowAddDoc(false);
    setMessages((prev) => [...prev, {
      id: Date.now(),
      sender: 'agent',
      content: `📎 Additional document uploaded and indexed. I can now reference this document in our conversation.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);
  };

  // Send chat message
  const handleSend = async () => {
    const text = input.trim();
    if (!text || loading) return;

    if (!policyId) {
      setError('No policy uploaded. Please upload a policy document first.');
      return;
    }

    const userMsg = {
      id: Date.now(),
      sender: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setError('');

    try {
      const res = await api.post('/chat', {
        message: text,
        policyId,
        sessionId: sessionId || undefined,
        userId: getUserId(),
      });

      const data = res.data.data;

      if (data.sessionId && data.sessionId !== sessionId) {
        setSessionId(data.sessionId);
        localStorage.setItem('sessionId', data.sessionId);
      }

      if (data.ruleEvaluation) setRuleEvaluation(data.ruleEvaluation);

      setMessages((prev) => [...prev, {
        id: Date.now() + 1,
        sender: 'agent',
        content: data.response,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
    } catch (err) {
      setError(err.message);
      setMessages((prev) => [...prev, {
        id: Date.now() + 2,
        sender: 'agent',
        content: `⚠️ ${err.message}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleNewSession = () => {
    setSessionId('');
    setPolicyId('');
    setMessages([]);
    setRuleEvaluation(null);
    setError('');
    setPhase('upload');
    navigate('/session', { replace: true });
  };

  return (
    <div className="page session-page">
      <div className={`container session-container ${phase === 'chat' ? 'has-eval' : ''}`}>

        {/* ── Session Sidebar ── */}
        <div className="session-sidebar glass-card animate-in">
          <div className="sidebar-top">
            <h3 className="sidebar-heading">Sessions</h3>
            <button className="btn btn-primary new-session-btn" onClick={handleNewSession}>
              + New
            </button>
          </div>

          <div className="session-list">
            {sessions.map((s) => {
              const isActive = s._id === sessionId;
              const evalStatus = s.ruleEvaluation?.status;
              const type = s.policy?.structuredMetadata?.insuranceType;
              return (
                <div
                  key={s._id}
                  className={`session-item ${isActive ? 'active' : ''}`}
                  onClick={() => !isActive && navigate(`/session/${s._id}`)}
                >
                  <span className="session-dot" />
                  <div className="session-item-info">
                    <p className="session-type">{type || 'Policy'}</p>
                    <p className="session-meta">
                      {evalStatus ? (
                        <span className={`mini-badge ${evalStatus === 'Eligible' ? 'badge-green' : evalStatus === 'Not Eligible' ? 'badge-red' : 'badge-gray'}`}>
                          {evalStatus}
                        </span>
                      ) : (
                        <span className="mini-badge badge-gray">Pending</span>
                      )}
                      <span className="session-date">{new Date(s.createdAt).toLocaleDateString()}</span>
                    </p>
                  </div>
                </div>
              );
            })}
            {sessions.length === 0 && (
              <p className="no-sessions">No sessions yet</p>
            )}
          </div>
        </div>

        {/* ── Main Content ── */}
        <div className="session-main glass-card animate-in" style={{ animationDelay: '0.1s' }}>

          {/* Upload Phase */}
          {phase === 'upload' && (
            <div className="upload-phase">
              <UploadZone onUploadComplete={handleUploadComplete} />
            </div>
          )}

          {/* Chat Phase */}
          {phase === 'chat' && (
            <>
              {/* Header */}
              <div className="chat-header">
                <div className="chat-header-info">
                  <h2 className="chat-title">AI Claim Assistant</h2>
                  <span className="chat-status">
                    <span className={`status-dot ${loading ? 'thinking' : 'online'}`} />
                    {loading ? 'Thinking...' : 'Online'}
                  </span>
                </div>
                <button
                  className="btn btn-outline add-doc-btn"
                  onClick={() => setShowAddDoc(!showAddDoc)}
                >
                  📎 {showAddDoc ? 'Cancel' : 'Add Document'}
                </button>
              </div>

              {/* Inline Upload Overlay */}
              {showAddDoc && (
                <div className="add-doc-overlay animate-in">
                  <UploadZone
                    onUploadComplete={handleAddDocComplete}
                    sessionId={sessionId}
                    isInline
                  />
                </div>
              )}

              {/* Messages */}
              <div className="chat-messages">
                {messages.map((msg) => (
                  <div key={msg.id} className={`message ${msg.sender}${msg.isError ? ' error-msg' : ''}`}>
                    <div className="message-avatar">
                      {msg.sender === 'agent' ? '🤖' : '👤'}
                    </div>
                    <div className="message-body">
                      <div className="message-content"><ReactMarkdown>{msg.content}</ReactMarkdown></div>
                      <span className="message-time">{msg.timestamp}</span>
                    </div>
                  </div>
                ))}

                {loading && (
                  <div className="message agent">
                    <div className="message-avatar">🤖</div>
                    <div className="message-body">
                      <div className="typing-indicator"><span /><span /><span /></div>
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {error && <p className="chat-error">⚠️ {error}</p>}

              {/* Input */}
              <div className="chat-input-area">
                <div className="chat-input-wrapper">
                  <input
                    type="text"
                    className="chat-input"
                    placeholder="Describe your claim (type, amount, date, diagnosis…)"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={loading}
                  />
                  <button
                    className="send-btn"
                    onClick={handleSend}
                    disabled={!input.trim() || loading}
                  >
                    ➤
                  </button>
                </div>
                <p className="chat-disclaimer">
                  Responses are AI-generated based on your uploaded policy document.
                </p>
              </div>
            </>
          )}
        </div>

        {/* ── Right Eval Panel ── */}
        {phase === 'chat' && (
          <div className="eval-panel glass-card animate-in" style={{ animationDelay: '0.2s' }}>
            <h3 className="eval-panel-title">📋 Claim Evaluation</h3>
            {ruleEvaluation ? (
              <RuleEvaluationBlock evaluation={ruleEvaluation} />
            ) : (
              <div className="eval-placeholder">
                <span className="eval-placeholder-icon">🔍</span>
                <p>Submit claim details to see eligibility evaluation here.</p>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

export default SessionPage;
