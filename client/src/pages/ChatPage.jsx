import { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import './ChatPage.css';

/* ── Helpers ── */
const STATUS_CONFIG = {
  Eligible: { color: 'status-green', icon: '✅' },
  'Not Eligible': { color: 'status-red', icon: '❌' },
  'Needs Review': { color: 'status-orange', icon: '⚠️' },
  'Insufficient Data': { color: 'status-gray', icon: '🔍' },
};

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
          <div
            className="rule-score-fill"
            style={{ width: `${evaluation.confidenceScore * 100}%` }}
          />
        </div>
      </div>

      {evaluation.reasons?.length > 0 && (
        <div className="rule-section">
          <p className="rule-label issue-label">❌ Issues</p>
          <ul className="rule-list">
            {evaluation.reasons.map((r, i) => <li key={i}>• {r}</li>)}
          </ul>
        </div>
      )}

      {evaluation.satisfiedCriteria?.length > 0 && (
        <div className="rule-section">
          <p className="rule-label satisfied-label">✅ Criteria Met</p>
          <ul className="rule-list">
            {evaluation.satisfiedCriteria.map((s, i) => <li key={i}>• {s}</li>)}
          </ul>
        </div>
      )}

      {evaluation.warnings?.length > 0 && (
        <div className="rule-section">
          <p className="rule-label warning-label">⚠️ Warnings</p>
          <ul className="rule-list">
            {evaluation.warnings.map((w, i) => <li key={i}>• {w}</li>)}
          </ul>
        </div>
      )}

      {evaluation.missingInputs?.length > 0 && (
        <div className="rule-section">
          <p className="rule-label missing-label">📋 Missing Info Needed</p>
          <ul className="rule-list">
            {evaluation.missingInputs.map((m, i) => <li key={i}>• {m}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ── Main Component ── */
function ChatPage() {
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: 'agent',
      content: "Hello! I'm your Insurance Claim Assistant. Start by describing your claim — include details like the type of claim, amount, and incident date.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sessionId, setSessionId] = useState(() => localStorage.getItem('sessionId') || '');
  const [ruleEvaluation, setRuleEvaluation] = useState(null);
  const bottomRef = useRef(null);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const policyId = localStorage.getItem('policyId');
    if (!policyId) {
      setError('No policy uploaded. Please upload a policy document first.');
      return;
    }

    // Optimistically add user message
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
      });

      const data = res.data.data;

      // Persist sessionId
      if (data.sessionId && data.sessionId !== sessionId) {
        setSessionId(data.sessionId);
        localStorage.setItem('sessionId', data.sessionId);
      }

      // Update rule evaluation
      if (data.ruleEvaluation) setRuleEvaluation(data.ruleEvaluation);

      // Add agent reply
      const agentMsg = {
        id: Date.now() + 1,
        sender: 'agent',
        content: data.response,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, agentMsg]);
    } catch (err) {
      setError(err.message);
      // Add error message in chat
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 2,
          sender: 'agent',
          content: `⚠️ ${err.message}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: true,
        },
      ]);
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
    localStorage.removeItem('sessionId');
    setSessionId('');
    setRuleEvaluation(null);
    setMessages([{
      id: Date.now(),
      sender: 'agent',
      content: "New session started. How can I help you with your insurance claim?",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);
  };

  return (
    <div className="page chat-page">
      <div className="container chat-container">

        {/* ── Sidebar ── */}
        <div className="chat-sidebar glass-card animate-in">
          <h3 className="chat-sidebar-title">Session</h3>

          <div className="session-list">
            <div className="session-item active">
              <span className="session-dot" />
              <div>
                <p className="session-name">Current Session</p>
                <p className="session-time">
                  {sessionId ? `ID: ${sessionId.slice(-6)}` : 'No session yet'}
                </p>
              </div>
            </div>
          </div>

          {/* Mini rule eval summary in sidebar */}
          {ruleEvaluation && (
            <div className={`sidebar-eval ${STATUS_CONFIG[ruleEvaluation.status]?.color || 'status-gray'}`}>
              <p className="sidebar-eval-label">Eligibility</p>
              <p className="sidebar-eval-status">
                {STATUS_CONFIG[ruleEvaluation.status]?.icon} {ruleEvaluation.status}
              </p>
              <p className="sidebar-eval-score">
                {(ruleEvaluation.confidenceScore * 100).toFixed(0)}% confidence
              </p>
            </div>
          )}

          <button className="btn btn-outline new-session-btn" onClick={handleNewSession}>
            + New Session
          </button>
        </div>

        {/* ── Chat Main ── */}
        <div className="chat-main glass-card animate-in" style={{ animationDelay: '0.1s' }}>

          {/* Header */}
          <div className="chat-header">
            <div className="chat-header-info">
              <h2 className="chat-title">AI Claim Assistant</h2>
              <span className="chat-status">
                <span className={`status-dot ${loading ? 'thinking' : 'online'}`} />
                {loading ? 'Thinking...' : 'Online'}
              </span>
            </div>
          </div>

          {/* Rule Evaluation Block */}
          {ruleEvaluation && <RuleEvaluationBlock evaluation={ruleEvaluation} />}

          {/* Messages */}
          <div className="chat-messages">
            {messages.map((msg) => (
              <div key={msg.id} className={`message ${msg.sender}${msg.isError ? ' error-msg' : ''}`}>
                <div className="message-avatar">
                  {msg.sender === 'agent' ? '🤖' : '👤'}
                </div>
                <div className="message-body">
                  <p className="message-content">{msg.content}</p>
                  <span className="message-time">{msg.timestamp}</span>
                </div>
              </div>
            ))}

            {/* Typing indicator */}
            {loading && (
              <div className="message agent">
                <div className="message-avatar">🤖</div>
                <div className="message-body">
                  <div className="typing-indicator">
                    <span /><span /><span />
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Error banner */}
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
        </div>
      </div>
    </div>
  );
}

export default ChatPage;
