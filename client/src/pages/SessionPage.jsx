import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../services/api';
import ClaimResult from '../components/ClaimResult';

/* ── Upload Zone ── */
function UploadZone({ onUploadComplete, sessionId, isInline }) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleDrop = (e) => {
    e.preventDefault(); setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) { setFile(f); setError(''); }
  };
  const handleBrowse = (e) => { const f = e.target.files[0]; if (f) { setFile(f); setError(''); } };
  const inputId = isInline ? 'addDocInput' : 'fileInput';

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true); setError('');
    try {
      const fd = new FormData();
      fd.append('policyDocument', file);
      if (sessionId) fd.append('sessionId', sessionId);
      try {
        const u = JSON.parse(localStorage.getItem('user') || '{}');
        if (u._id) fd.append('userId', u._id);
      } catch { /* */ }
      const res = await api.post('/upload-policy', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      onUploadComplete(res.data.data);
      setFile(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={`${isInline ? 'p-4' : 'flex flex-col items-center justify-center py-16 px-4'}`}>
      {!isInline && (
        <div className="text-center mb-8">
          <div className="text-5xl mb-4">📄</div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">Upload Policy Document</h2>
          <p className="text-slate-500 dark:text-slate-400">Upload your insurance policy to start a new claim evaluation session.</p>
        </div>
      )}
      <div
        className={`relative w-full max-w-lg rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20'
            : file
            ? 'border-success-500 bg-success-500/5'
            : 'border-slate-300 dark:border-slate-600 hover:border-brand-400 dark:hover:border-brand-500 hover:bg-slate-50 dark:hover:bg-slate-800/50'
        }`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !file && document.getElementById(inputId)?.click()}
      >
        {file ? (
          <div className="flex items-center gap-3">
            <span className="text-2xl">📄</span>
            <div className="flex-1 text-left">
              <p className="font-medium text-slate-700 dark:text-slate-200 text-sm truncate">{file.name}</p>
              <p className="text-xs text-slate-400">{(file.size / 1024).toFixed(1)} KB</p>
            </div>
            <button
              className="text-slate-400 hover:text-red-500 transition-colors"
              onClick={(e) => { e.stopPropagation(); setFile(null); }}
            >✕</button>
          </div>
        ) : (
          <div>
            <span className="text-3xl">{isInline ? '📎' : '📁'}</span>
            <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
              {isInline ? 'Drop file or click to add' : 'Drag & drop your policy PDF here'}
            </p>
            <p className="text-xs text-slate-400 mt-1">PDF, DOCX, TXT supported</p>
          </div>
        )}
        <input id={inputId} type="file" accept=".pdf,.doc,.docx,.txt" onChange={handleBrowse} hidden />
      </div>
      {error && <p className="mt-3 text-sm text-red-500 flex items-center gap-1">⚠️ {error}</p>}
      {file && (
        <button
          className="btn-primary mt-4"
          onClick={handleUpload}
          disabled={uploading}
        >
          {uploading ? (
            <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Processing...</>
          ) : isInline ? '📎 Add Document' : '🚀 Upload & Start Session'}
        </button>
      )}
    </div>
  );
}

/* ── Main Session Page ── */
export default function SessionPage() {
  const { sessionId: urlSessionId } = useParams();
  const navigate = useNavigate();

  const [phase, setPhase] = useState('upload');
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [policyId, setPolicyId] = useState('');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ruleEvaluation, setRuleEvaluation] = useState(null);
  const [sessions, setSessions] = useState([]);
  const bottomRef = useRef(null);
  const prevCount = useRef(0);

  const getUserId = () => {
    try { return JSON.parse(localStorage.getItem('user') || '{}')._id || '000000000000000000000000'; }
    catch { return '000000000000000000000000'; }
  };

  useEffect(() => {
    if (messages.length > prevCount.current) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    prevCount.current = messages.length;
  }, [messages]);

  useEffect(() => {
    api.get(`/session/user/${getUserId()}`).then((r) => setSessions(r.data.data || [])).catch(() => {});
  }, [sessionId]);

  useEffect(() => { if (urlSessionId) loadSession(urlSessionId); }, [urlSessionId]);

  const loadSession = async (sid) => {
    try {
      const res = await api.get(`/session/${sid}`);
      const data = res.data.data;
      setSessionId(sid);
      setPolicyId(data.policyId?._id || data.policyId || '');
      setRuleEvaluation(data.ruleEvaluation?.status ? data.ruleEvaluation : null);
      const chatRes = await api.get(`/chat/${sid}`);
      const chatMsgs = (chatRes.data.data?.messages || []).map((m, i) => ({
        id: i, sender: m.sender, content: m.content,
        timestamp: new Date(m.timestamp || m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }));
      setMessages(chatMsgs.length > 0 ? chatMsgs : [{
        id: 1, sender: 'agent', content: 'Welcome back! Continue describing your claim.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
      setPhase('chat');
    } catch { setPhase('upload'); }
  };

  const handleUploadComplete = (data) => {
    setSessionId(data.sessionId); setPolicyId(data.policyId);
    localStorage.setItem('policyId', data.policyId);
    localStorage.setItem('sessionId', data.sessionId);
    const meta = data.structuredMetadata;
    setMessages([{
      id: 1, sender: 'agent',
      content: `✅ Policy uploaded successfully!\n\n📋 Detected: **${meta?.insuranceType || 'your'}** insurance${meta?.coverageItems?.length ? `\n📌 Coverage: ${meta.coverageItems.join(', ')}` : ''}${meta?.waitingPeriodDays ? `\n⏳ Waiting period: ${meta.waitingPeriodDays} days` : ''}\n\nDescribe your claim — include the type, amount, and incident date.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);
    setPhase('chat');
    navigate(`/session/${data.sessionId}`, { replace: true });
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || loading) return;
    if (!policyId) { setError('No policy uploaded. Please upload a policy document first.'); return; }
    const userMsg = { id: Date.now(), sender: 'user', content: text, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
    setMessages((p) => [...p, userMsg]);
    setInput(''); setLoading(true); setError('');
    try {
      const res = await api.post('/chat', { message: text, policyId, sessionId: sessionId || undefined, userId: getUserId() });
      const data = res.data.data;
      if (data.sessionId && data.sessionId !== sessionId) { setSessionId(data.sessionId); localStorage.setItem('sessionId', data.sessionId); }
      if (data.ruleEvaluation) setRuleEvaluation(data.ruleEvaluation);
      setMessages((p) => [...p, { id: Date.now() + 1, sender: 'agent', content: data.response, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
    } catch (err) {
      setError(err.message);
      setMessages((p) => [...p, { id: Date.now() + 2, sender: 'agent', content: `⚠️ ${err.message}`, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), isError: true }]);
    } finally { setLoading(false); }
  };

  const handleNewSession = () => {
    setSessionId(''); setPolicyId(''); setMessages([]); setRuleEvaluation(null); setError(''); setPhase('upload');
    navigate('/session', { replace: true });
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">
      {/* Sessions Sidebar */}
      <aside className="hidden md:flex flex-col w-56 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Sessions</h3>
          <button onClick={handleNewSession} className="btn-primary text-xs px-3 py-1.5">+ New</button>
        </div>
        <div className="flex-1 overflow-y-auto py-2 px-2">
          {sessions.map((s) => {
            const active = s._id === sessionId;
            const evalStatus = s.ruleEvaluation?.status;
            return (
              <div
                key={s._id}
                onClick={() => !active && navigate(`/session/${s._id}`)}
                className={`flex items-start gap-2.5 p-2.5 rounded-xl cursor-pointer transition-colors mb-1 ${active ? 'bg-brand-50 dark:bg-brand-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              >
                <span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${evalStatus === 'Eligible' ? 'bg-success-500' : evalStatus === 'Not Eligible' ? 'bg-danger-500' : 'bg-slate-300'}`} />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 capitalize">{s.policy?.structuredMetadata?.insuranceType || 'Policy'}</p>
                  <p className="text-[10px] text-slate-400 truncate">{new Date(s.createdAt).toLocaleDateString()}</p>
                </div>
              </div>
            );
          })}
          {sessions.length === 0 && <p className="text-xs text-slate-400 px-2 py-4 text-center">No sessions yet</p>}
        </div>
      </aside>

      {/* Main Chat Area */}
      <div className={`flex-1 flex ${phase === 'chat' ? 'flex-row' : 'flex-col'} overflow-hidden`}>
        {/* Upload phase */}
        {phase === 'upload' && (
          <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-slate-950">
            <div className="glass w-full max-w-lg mx-4">
              <UploadZone onUploadComplete={handleUploadComplete} />
            </div>
          </div>
        )}

        {/* Chat phase */}
        {phase === 'chat' && (
          <>
            <div className="flex-1 flex flex-col min-w-0 border-r border-slate-200 dark:border-slate-800">
              {/* Chat Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-accent-600 flex items-center justify-center text-white font-bold text-sm">AI</div>
                  <div>
                    <p className="font-semibold text-sm text-slate-800 dark:text-slate-100">AI Claim Assistant</p>
                    <p className="text-xs flex items-center gap-1 text-slate-400">
                      <span className={`w-1.5 h-1.5 rounded-full ${loading ? 'bg-warning-500 animate-pulse' : 'bg-success-500'}`} />
                      {loading ? 'Thinking...' : 'Online'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAddDoc(!showAddDoc)}
                  className="btn-secondary text-xs px-3 py-1.5"
                >
                  📎 {showAddDoc ? 'Cancel' : 'Add Doc'}
                </button>
              </div>

              {/* Inline upload overlay */}
              <AnimatePresence>
                {showAddDoc && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"
                  >
                    <UploadZone
                      onUploadComplete={(data) => {
                        setShowAddDoc(false);
                        setMessages((p) => [...p, { id: Date.now(), sender: 'agent', content: '📎 Additional document uploaded and indexed.', timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
                      }}
                      sessionId={sessionId}
                      isInline
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-slate-50 dark:bg-slate-950">
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex gap-3 ${msg.sender === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-sm ${msg.sender === 'user' ? 'bg-brand-500 text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'}`}>
                      {msg.sender === 'user' ? '👤' : '🤖'}
                    </div>
                    <div className={`max-w-[75%] ${msg.sender === 'user' ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
                      <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-brand-600 text-white rounded-tr-sm'
                          : msg.isError
                          ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-tl-sm'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-tl-sm'
                      }`}>
                        <ReactMarkdown>{msg.content}</ReactMarkdown>
                      </div>
                      <span className="text-[10px] text-slate-400 px-1">{msg.timestamp}</span>
                    </div>
                  </motion.div>
                ))}

                {/* Typing indicator */}
                {loading && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
                    <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-sm shrink-0">🤖</div>
                    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3 rounded-2xl rounded-tl-sm">
                      <div className="flex items-center gap-1">
                        <span className="typing-dot w-2 h-2 rounded-full bg-brand-400" />
                        <span className="typing-dot w-2 h-2 rounded-full bg-brand-400" />
                        <span className="typing-dot w-2 h-2 rounded-full bg-brand-400" />
                      </div>
                    </div>
                  </motion.div>
                )}
                <div ref={bottomRef} />
              </div>

              {error && (
                <div className="px-4 py-2 bg-red-50 dark:bg-red-900/10 border-t border-red-200 dark:border-red-800">
                  <p className="text-xs text-red-500">⚠️ {error}</p>
                </div>
              )}

              {/* Input Area */}
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-2.5">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                    placeholder="Describe your claim (type, amount, date, diagnosis…)"
                    disabled={loading}
                    className="flex-1 bg-transparent text-sm text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none"
                  />
                  <button
                    onClick={handleSend}
                    disabled={!input.trim() || loading}
                    className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1.5 text-center">Responses are AI-generated based on your uploaded policy document.</p>
              </div>
            </div>

            {/* Right: Claim Result Panel */}
            <div className="hidden lg:flex flex-col w-80 shrink-0 bg-white dark:bg-slate-900 overflow-y-auto">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-semibold text-sm text-slate-700 dark:text-slate-200">📋 Claim Evaluation</h3>
              </div>
              <div className="flex-1 p-4">
                {ruleEvaluation ? (
                  <ClaimResult evaluation={ruleEvaluation} />
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-slate-400 text-center py-12">
                    <span className="text-4xl mb-3">🔍</span>
                    <p className="text-sm">Submit claim details to see eligibility evaluation here.</p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
