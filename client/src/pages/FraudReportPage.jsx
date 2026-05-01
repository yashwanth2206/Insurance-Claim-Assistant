import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import Sidebar from '../components/Sidebar';
import FraudPanel from '../components/FraudPanel';
import api from '../services/api';

const SAMPLE_FRAUD_REPORTS = [
  {
    sessionId: 'demo-001',
    claimant: 'John Doe',
    claimType: 'Health — Surgery',
    claimAmount: 250000,
    fraudScore: 82,
    riskLevel: 'High',
    reasons: ['Claim amount is 3.4x the average for this type', 'Policy was activated only 12 days before claim', 'Same claim filed twice within 30 days'],
    factors: ['Unusual pattern in claim description', 'High frequency claimer (4 claims this year)'],
    date: '2026-03-20',
    timeline: [
      { time: '2026-03-10', event: 'Policy activated' },
      { time: '2026-03-18', event: 'First claim submitted' },
      { time: '2026-03-20', event: 'Duplicate claim detected' },
      { time: '2026-03-20', event: 'Fraud flag raised' },
    ],
  },
  {
    sessionId: 'demo-002',
    claimant: 'Priya Sharma',
    claimType: 'Vehicle — Accident',
    claimAmount: 80000,
    fraudScore: 47,
    riskLevel: 'Medium',
    reasons: ['Claim filed 2 days after suspicious keyword found in description'],
    factors: ['Third vehicle claim in 18 months'],
    date: '2026-03-22',
    timeline: [
      { time: '2026-03-01', event: 'Policy renewed' },
      { time: '2026-03-20', event: 'Incident reported' },
      { time: '2026-03-22', event: 'Claim submitted' },
      { time: '2026-03-22', event: 'Medium risk flagged' },
    ],
  },
  {
    sessionId: 'demo-003',
    claimant: 'Rahul Mehta',
    claimType: 'Mobile — Theft',
    claimAmount: 45000,
    fraudScore: 18,
    riskLevel: 'Low',
    reasons: [],
    factors: [],
    date: '2026-03-25',
    timeline: [
      { time: '2026-02-01', event: 'Policy activated' },
      { time: '2026-03-24', event: 'Theft reported to police' },
      { time: '2026-03-25', event: 'Claim submitted' },
      { time: '2026-03-25', event: 'Low risk — approved for processing' },
    ],
  },
];

const RISK_COLORS = { Low: 'badge-low', Medium: 'badge-medium', High: 'badge-high' };
const RISK_DOT = { Low: 'bg-success-500', Medium: 'bg-warning-500', High: 'bg-danger-500' };

export default function FraudReportPage() {
  const [reports, setReports] = useState(SAMPLE_FRAUD_REPORTS);
  const [selected, setSelected] = useState(SAMPLE_FRAUD_REPORTS[0]);
  const [filter, setFilter] = useState('All');
  const [loading, setLoading] = useState(false);

  // Try loading real data from API, fall back to sample
  useEffect(() => {
    const tryLoad = async () => {
      try {
        const res = await api.get('/fraud/reports');
        if (res.data?.data?.length > 0) setReports(res.data.data);
      } catch { /* use sample data */ }
    };
    tryLoad();
  }, []);

  const filtered = filter === 'All' ? reports : reports.filter((r) => r.riskLevel === filter);
  const totalHigh   = reports.filter((r) => r.riskLevel === 'High').length;
  const totalMedium = reports.filter((r) => r.riskLevel === 'Medium').length;
  const totalLow    = reports.filter((r) => r.riskLevel === 'Low').length;

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">
      <Sidebar />
      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Fraud Detection Reports</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">AI-powered fraud analysis for all submitted claims.</p>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: 'High Risk', value: totalHigh,   color: '#ef4444', icon: '🔴' },
            { label: 'Medium Risk', value: totalMedium, color: '#f59e0b', icon: '🟡' },
            { label: 'Low Risk',  value: totalLow,    color: '#10b981', icon: '🟢' },
          ].map((s, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }} className="glass p-4 flex items-center gap-3">
              <span className="text-2xl">{s.icon}</span>
              <div>
                <p className="text-xl font-bold text-slate-800 dark:text-slate-100">{s.value}</p>
                <p className="text-xs text-slate-500">{s.label}</p>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="flex gap-5">
          {/* List panel */}
          <div className="w-72 shrink-0 space-y-3">
            {/* Filter */}
            <div className="flex gap-2">
              {['All', 'High', 'Medium', 'Low'].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${filter === f ? 'bg-brand-600 text-white' : 'btn-ghost'}`}
                >
                  {f}
                </button>
              ))}
            </div>

            {filtered.map((report) => (
              <motion.div
                key={report.sessionId}
                whileHover={{ x: 2 }}
                onClick={() => setSelected(report)}
                className={`glass p-4 cursor-pointer transition-all ${selected?.sessionId === report.sessionId ? 'ring-2 ring-brand-500' : ''}`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{report.claimant || 'Anonymous'}</p>
                  <span className={RISK_COLORS[report.riskLevel]}>{report.riskLevel}</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">{report.claimType}</p>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-slate-400">Score: <strong className="text-slate-600 dark:text-slate-300">{report.fraudScore}</strong>/100</span>
                  <span className="text-[10px] text-slate-400">{report.date}</span>
                </div>
                {/* Mini bar */}
                <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-1.5 rounded-full transition-all"
                    style={{
                      width: `${report.fraudScore}%`,
                      background: report.fraudScore < 35 ? '#10b981' : report.fraudScore < 65 ? '#f59e0b' : '#ef4444',
                    }}
                  />
                </div>
              </motion.div>
            ))}

            {filtered.length === 0 && (
              <div className="glass p-6 text-center text-slate-400">
                <p className="text-sm">No {filter.toLowerCase()} risk reports.</p>
              </div>
            )}
          </div>

          {/* Detail panel */}
          <div className="flex-1 space-y-4">
            {selected ? (
              <>
                {/* Header */}
                <div className="glass p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{selected.claimant || 'Anonymous'}</h2>
                      <p className="text-sm text-slate-500 mt-0.5">{selected.claimType} · ₹{selected.claimAmount?.toLocaleString()}</p>
                    </div>
                    <span className={RISK_COLORS[selected.riskLevel]}>{selected.riskLevel} Risk</span>
                  </div>
                </div>

                {/* Fraud Panel */}
                <div className="glass p-5">
                  <FraudPanel data={selected} />
                </div>

                {/* Timeline */}
                {selected.timeline?.length > 0 && (
                  <div className="glass p-5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">📅 Claim Activity Timeline</h4>
                    <div className="relative pl-5 border-l-2 border-slate-200 dark:border-slate-700 space-y-4">
                      {selected.timeline.map((t, i) => (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.1 }}
                          className="relative"
                        >
                          <div className="absolute -left-[1.45rem] w-3 h-3 rounded-full bg-brand-500 border-2 border-white dark:border-slate-900" />
                          <p className="text-[10px] text-slate-400 mb-0.5">{t.time}</p>
                          <p className="text-sm text-slate-700 dark:text-slate-300">{t.event}</p>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="glass p-12 text-center text-slate-400">
                <span className="text-4xl block mb-3">🛡️</span>
                <p>Select a report to view details.</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
