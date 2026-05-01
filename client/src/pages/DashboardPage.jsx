import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { motion } from 'framer-motion';
import Sidebar from '../components/Sidebar';
import api from '../services/api';

const STATUS_MAP = {
  Eligible:           { cls: 'badge-eligible',   dot: 'bg-success-500' },
  'Not Eligible':     { cls: 'badge-ineligible', dot: 'bg-danger-500'  },
  'Needs Review':     { cls: 'badge-review',     dot: 'bg-warning-500' },
  'Insufficient Data':{ cls: 'badge-pending',    dot: 'bg-slate-400'   },
};

function StatCard({ icon, label, value, color, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="glass p-5 flex items-center gap-4"
    >
      <div
        className="w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0"
        style={{ background: `${color}18`, color }}
      >
        {icon}
      </div>
      <div>
        <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">{value}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">{label}</p>
      </div>
    </motion.div>
  );
}

const PIE_COLORS = ['#10b981', '#ef4444', '#f59e0b', '#94a3b8'];

export default function DashboardPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const getUserId = () => {
    try { return JSON.parse(localStorage.getItem('user') || '{}')._id || '000000000000000000000000'; }
    catch { return '000000000000000000000000'; }
  };

  useEffect(() => {
    api.get(`/session/user/${getUserId()}`)
      .then((r) => setSessions(r.data.data || []))
      .catch(() => setSessions([]))
      .finally(() => setLoading(false));
  }, []);

  const total     = sessions.length;
  const eligible  = sessions.filter((s) => s.ruleEvaluation?.status === 'Eligible').length;
  const rejected  = sessions.filter((s) => s.ruleEvaluation?.status === 'Not Eligible').length;
  const review    = sessions.filter((s) => s.ruleEvaluation?.status === 'Needs Review').length;
  const pending   = sessions.filter((s) => !s.ruleEvaluation?.status || s.ruleEvaluation?.status === 'Insufficient Data').length;

  // Pie data
  const pieData = [
    { name: 'Eligible',    value: eligible },
    { name: 'Rejected',   value: rejected },
    { name: 'Needs Review',value: review },
    { name: 'Pending',    value: pending },
  ].filter((d) => d.value > 0);

  // Build last-7-days activity area chart
  const activityMap = {};
  sessions.forEach((s) => {
    const day = new Date(s.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    activityMap[day] = (activityMap[day] || 0) + 1;
  });
  const activityData = Object.entries(activityMap)
    .slice(-7)
    .map(([day, count]) => ({ day, count }));

  // Insurance type bar chart
  const typeMap = {};
  sessions.forEach((s) => {
    const t = s.policy?.structuredMetadata?.insuranceType || 'unknown';
    typeMap[t] = (typeMap[t] || 0) + 1;
  });
  const typeBarData = Object.entries(typeMap).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value }));

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">
      <Sidebar />
      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Dashboard</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">Overview of your insurance claim activity.</p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard icon="📋" label="Total Claims"   value={total}    color="#6366f1" delay={0.0} />
          <StatCard icon="✅" label="Approved"        value={eligible} color="#10b981" delay={0.1} />
          <StatCard icon="❌" label="Rejected"        value={rejected} color="#ef4444" delay={0.2} />
          <StatCard icon="🚨" label="Fraud Alerts"   value={review}   color="#f59e0b" delay={0.3} />
        </div>

        {/* Charts Row 1 */}
        <div className="grid lg:grid-cols-2 gap-5 mb-5">
          {/* Area chart */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="glass p-5">
            <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">Claim Activity</h3>
            {activityData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={activityData}>
                  <defs>
                    <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', fontSize: '12px' }} />
                  <Area type="monotone" dataKey="count" name="Claims" stroke="#6366f1" strokeWidth={2} fill="url(#colorCount)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-48 flex flex-col items-center justify-center text-slate-400 dark:text-slate-600">
                <span className="text-3xl mb-2">📈</span><p className="text-sm">No activity data yet.</p>
              </div>
            )}
          </motion.div>

          {/* Pie chart */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="glass p-5">
            <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">Eligibility Breakdown</h3>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value">
                    {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px', border: 'none' }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-48 flex flex-col items-center justify-center text-slate-400 dark:text-slate-600">
                <span className="text-3xl mb-2">🎯</span><p className="text-sm">No evaluated claims yet.</p>
              </div>
            )}
          </motion.div>
        </div>

        {/* Charts Row 2 */}
        <div className="grid lg:grid-cols-2 gap-5 mb-8">
          {/* Bar chart by type */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="glass p-5">
            <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">Claims by Insurance Type</h3>
            {typeBarData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={typeBarData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px', border: 'none' }} />
                  <Bar dataKey="value" name="Claims" radius={[6, 6, 0, 0]}>
                    {typeBarData.map((_, i) => (
                      <Cell key={i} fill={['#6366f1','#10b981','#f59e0b','#ef4444'][i % 4]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-48 flex flex-col items-center justify-center text-slate-400 dark:text-slate-600">
                <span className="text-3xl mb-2">📊</span><p className="text-sm">No type data yet.</p>
              </div>
            )}
          </motion.div>

          {/* Quick metrics card */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="glass p-5">
            <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">Quick Metrics</h3>
            <div className="space-y-4">
              {[
                { label: 'Approval Rate',  value: total > 0 ? `${Math.round((eligible/total)*100)}%` : '—', bar: total > 0 ? (eligible/total)*100 : 0, color: '#10b981' },
                { label: 'Rejection Rate', value: total > 0 ? `${Math.round((rejected/total)*100)}%` : '—', bar: total > 0 ? (rejected/total)*100 : 0, color: '#ef4444' },
                { label: 'Review Rate',   value: total > 0 ? `${Math.round((review/total)*100)}%`   : '—', bar: total > 0 ? (review/total)*100   : 0, color: '#f59e0b' },
              ].map((m, i) => (
                <div key={i}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="text-slate-600 dark:text-slate-400">{m.label}</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{m.value}</span>
                  </div>
                  <div className="fraud-meter-track">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${m.bar}%` }}
                      transition={{ duration: 0.8, delay: 0.8 + i * 0.1 }}
                      className="h-3 rounded-full"
                      style={{ background: m.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Recent Sessions Table */}
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }} className="glass overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-700">
            <h2 className="font-semibold text-slate-700 dark:text-slate-200">Recent Sessions</h2>
            <button onClick={() => navigate('/session')} className="btn-primary text-xs px-4 py-2">
              + New Claim
            </button>
          </div>
          {loading ? (
            <div className="p-12 text-center text-slate-400"><div className="inline-block w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mb-2" /><p className="text-sm">Loading sessions...</p></div>
          ) : sessions.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <div className="text-4xl mb-3">📂</div>
              <p className="text-sm">No sessions yet. <button onClick={() => navigate('/session')} className="text-brand-500 hover:underline">Start a session</button></p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50">
                  <tr>
                    {['Session', 'Type', 'Status', 'Confidence', 'Date'].map((h) => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sessions.map((s) => {
                    const status = s.ruleEvaluation?.status;
                    const conf = s.ruleEvaluation?.confidenceScore;
                    const cfg = STATUS_MAP[status] || STATUS_MAP['Insufficient Data'];
                    return (
                      <tr
                        key={s._id}
                        onClick={() => navigate(`/session/${s._id}`)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs text-slate-400">…{String(s._id).slice(-8)}</td>
                        <td className="px-4 py-3 capitalize text-slate-700 dark:text-slate-300">
                          {s.policy?.structuredMetadata?.insuranceType || '—'}
                        </td>
                        <td className="px-4 py-3">
                          {status ? (
                            <span className={cfg.cls}><span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />{status}</span>
                          ) : <span className="badge-pending"><span className="w-1.5 h-1.5 rounded-full bg-slate-400" />Pending</span>}
                        </td>
                        <td className="px-4 py-3">
                          {conf != null ? (
                            <div className="flex items-center gap-2">
                              <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${conf * 100}%` }} />
                              </div>
                              <span className="text-xs text-slate-500">{(conf * 100).toFixed(0)}%</span>
                            </div>
                          ) : '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-xs">{new Date(s.createdAt).toLocaleDateString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
}
