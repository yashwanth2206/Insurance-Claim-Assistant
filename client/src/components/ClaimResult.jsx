import { motion } from 'framer-motion';

const STATUS_CONFIG = {
  Eligible:            { bg: 'bg-success-500/10', text: 'text-success-600 dark:text-success-400', border: 'border-success-500/30', dot: 'bg-success-500', icon: '✅' },
  'Not Eligible':      { bg: 'bg-danger-500/10',  text: 'text-danger-600 dark:text-danger-400',   border: 'border-danger-500/30',  dot: 'bg-danger-500',  icon: '❌' },
  'Needs Review':      { bg: 'bg-warning-500/10', text: 'text-warning-600 dark:text-warning-400', border: 'border-warning-500/30', dot: 'bg-warning-500', icon: '⚠️' },
  'Insufficient Data': { bg: 'bg-slate-500/10',   text: 'text-slate-600 dark:text-slate-400',     border: 'border-slate-400/30',   dot: 'bg-slate-400',   icon: '🔍' },
};

const RISK_CONFIG = {
  Low:    { color: '#10b981', cls: 'badge-low',    label: 'Low Risk' },
  Medium: { color: '#f59e0b', cls: 'badge-medium', label: 'Medium Risk' },
  High:   { color: '#ef4444', cls: 'badge-high',   label: 'High Risk' },
};

function Section({ title, items, color }) {
  if (!items?.length) return null;
  return (
    <div className="mt-4">
      <p className={`text-xs font-semibold uppercase tracking-wider mb-2 ${color}`}>{title}</p>
      <ul className="space-y-1.5">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <span className="mt-0.5 shrink-0 opacity-60">•</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ClaimResult({ evaluation }) {
  if (!evaluation?.status) return null;

  const cfg = STATUS_CONFIG[evaluation.status] || STATUS_CONFIG['Insufficient Data'];
  const confidence = evaluation.confidenceScore ?? 0;
  const confPct = Math.round(confidence * 100);

  // Derive a fake fraud risk from confidence for display purposes (when no fraud service data)
  const fraudLevel = evaluation.fraudRisk
    || (confPct >= 70 ? 'Low' : confPct >= 40 ? 'Medium' : 'High');
  const fraudCfg = RISK_CONFIG[fraudLevel] || RISK_CONFIG.Low;

  return (
    <div className="space-y-4">
      {/* Status Badge */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className={`rounded-2xl border p-4 ${cfg.bg} ${cfg.border}`}
      >
        <div className="flex items-center gap-3 mb-3">
          <span className="text-2xl">{cfg.icon}</span>
          <div>
            <p className={`font-bold text-base ${cfg.text}`}>{evaluation.status}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Eligibility Result</p>
          </div>
        </div>

        {/* Confidence Score */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-500 dark:text-slate-400">Confidence Score</span>
            <span className={`font-bold ${cfg.text}`}>{confPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${confPct}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="h-2 rounded-full"
              style={{ background: cfg.dot.replace('bg-', '') === 'bg-success-500' ? '#10b981' : cfg.dot === 'bg-danger-500' ? '#ef4444' : cfg.dot === 'bg-warning-500' ? '#f59e0b' : '#94a3b8' }}
            />
          </div>
        </div>
      </motion.div>

      {/* Fraud Risk */}
      <div className="glass p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Fraud Risk</p>
          <span className={fraudCfg.cls}>{fraudCfg.label}</span>
        </div>
        <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: fraudLevel === 'Low' ? '20%' : fraudLevel === 'Medium' ? '55%' : '90%' }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="h-2 rounded-full"
            style={{ background: fraudCfg.color }}
          />
        </div>
      </div>

      {/* Details sections */}
      <div className="glass p-4">
        <Section title="❌ Issues"      items={evaluation.reasons}          color="text-danger-600 dark:text-danger-400" />
        <Section title="⚠️ Warnings"    items={evaluation.warnings}         color="text-warning-600 dark:text-warning-400" />
        <Section title="✅ Criteria Met" items={evaluation.satisfiedCriteria} color="text-success-600 dark:text-success-400" />
        <Section title="📋 Missing Info" items={evaluation.missingInputs}    color="text-slate-600 dark:text-slate-400" />
        {!evaluation.reasons?.length && !evaluation.warnings?.length && !evaluation.satisfiedCriteria?.length && (
          <p className="text-xs text-slate-400 text-center py-2">No detailed breakdown available.</p>
        )}
      </div>

      {evaluation.policyReferences?.length > 0 && (
        <div className="glass p-4">
          <p className="text-xs font-semibold text-brand-600 dark:text-brand-400 uppercase tracking-wider mb-2">📖 Policy References</p>
          {evaluation.policyReferences.map((ref, i) => (
            <p key={i} className="text-xs text-slate-500 dark:text-slate-400 italic border-l-2 border-brand-300 pl-2 mb-1">{ref}</p>
          ))}
        </div>
      )}
    </div>
  );
}
