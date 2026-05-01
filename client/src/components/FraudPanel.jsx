import { motion } from 'framer-motion';

const RISK_CONFIG = {
  Low:    { color: '#10b981', gradient: 'from-green-500 to-emerald-400',   label: 'Low Risk',    icon: '🟢', cls: 'badge-low' },
  Medium: { color: '#f59e0b', gradient: 'from-yellow-500 to-orange-400',   label: 'Medium Risk', icon: '🟡', cls: 'badge-medium' },
  High:   { color: '#ef4444', gradient: 'from-red-500 to-rose-400',        label: 'High Risk',   icon: '🔴', cls: 'badge-high' },
};

export default function FraudPanel({ data }) {
  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-slate-400 dark:text-slate-600 text-center">
        <span className="text-4xl mb-3">🛡️</span>
        <p className="text-sm">No fraud analysis available for this session.</p>
      </div>
    );
  }

  const { fraudScore = 0, riskLevel = 'Low', reasons = [], factors = [] } = data;
  const cfg = RISK_CONFIG[riskLevel] || RISK_CONFIG.Low;
  const scoreWidth = Math.min(100, Math.max(0, fraudScore));

  // Color interpolation for the meter
  const meterColor = fraudScore < 35 ? '#10b981' : fraudScore < 65 ? '#f59e0b' : '#ef4444';

  return (
    <div className="space-y-4">
      {/* Score Meter */}
      <div className="glass p-5">
        <div className="flex items-center justify-between mb-4">
          <h4 className="font-semibold text-slate-700 dark:text-slate-200">Fraud Score</h4>
          <span className={cfg.cls}>{cfg.icon} {cfg.label}</span>
        </div>

        {/* Circular-style score display */}
        <div className="flex items-center gap-6">
          <div className="relative flex items-center justify-center w-20 h-20 shrink-0">
            <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="34" fill="none" strokeWidth="8" className="stroke-slate-200 dark:stroke-slate-700" />
              <motion.circle
                cx="40" cy="40" r="34" fill="none" strokeWidth="8"
                stroke={meterColor}
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 34}`}
                initial={{ strokeDashoffset: 2 * Math.PI * 34 }}
                animate={{ strokeDashoffset: (2 * Math.PI * 34) * (1 - scoreWidth / 100) }}
                transition={{ duration: 1, ease: 'easeOut' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-slate-800 dark:text-slate-100">{fraudScore}</span>
              <span className="text-[9px] text-slate-400">/100</span>
            </div>
          </div>
          <div className="flex-1">
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">Risk Assessment</p>
            <p className="text-xs text-slate-500 dark:text-slate-500 leading-relaxed">
              {fraudScore < 35
                ? 'This claim shows no significant fraud indicators.'
                : fraudScore < 65
                ? 'Some suspicious patterns detected. Manual review recommended.'
                : 'High fraud risk detected. Immediate investigation required.'}
            </p>
          </div>
        </div>

        {/* Linear meter bar */}
        <div className="mt-4">
          <div className="flex justify-between text-[10px] text-slate-400 mb-1.5">
            <span>0 — Low</span><span>50 — Medium</span><span>100 — High</span>
          </div>
          <div className="relative h-3 rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="absolute inset-0 rounded-full" style={{ background: 'linear-gradient(to right, #10b981, #f59e0b, #ef4444)', opacity: 0.3 }} />
            <motion.div
              initial={{ left: 0 }}
              animate={{ left: `calc(${scoreWidth}% - 6px)` }}
              transition={{ duration: 1, ease: 'easeOut' }}
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-md border-2"
              style={{ borderColor: meterColor }}
            />
          </div>
        </div>
      </div>

      {/* Suspicious Factors */}
      {(reasons.length > 0 || factors.length > 0) && (
        <div className="glass p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">⚠️ Suspicious Factors</h4>
          <ul className="space-y-2">
            {[...reasons, ...factors].map((r, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08 }}
                className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400"
              >
                <span className="mt-0.5 text-warning-500 shrink-0">▲</span>
                <span>{r}</span>
              </motion.li>
            ))}
          </ul>
        </div>
      )}

      {/* No factors */}
      {reasons.length === 0 && factors.length === 0 && (
        <div className="glass p-4 text-center">
          <span className="text-2xl">✅</span>
          <p className="text-sm text-success-600 dark:text-success-400 mt-1">No suspicious factors detected.</p>
        </div>
      )}
    </div>
  );
}
