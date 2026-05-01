import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

const features = [
  {
    icon: '✅',
    title: 'Eligibility Check',
    description: 'Automated rule-based evaluation to determine claim eligibility against your policy terms with high accuracy.',
    color: 'from-green-400/20 to-emerald-400/10',
    border: 'border-green-400/20',
    iconBg: 'bg-green-500/10 text-green-600 dark:text-green-400',
  },
  {
    icon: '🛡️',
    title: 'Fraud Detection',
    description: 'Hybrid AI + rule-based system analyzes patterns, amounts, and frequencies to flag suspicious claims instantly.',
    color: 'from-red-400/20 to-rose-400/10',
    border: 'border-red-400/20',
    iconBg: 'bg-red-500/10 text-red-600 dark:text-red-400',
  },
  {
    icon: '🤖',
    title: 'Smart AI Chat',
    description: 'Chat with an intelligent AI agent that understands your policy document and guides you through the claims process.',
    color: 'from-brand-400/20 to-purple-400/10',
    border: 'border-brand-400/20',
    iconBg: 'bg-brand-500/10 text-brand-600 dark:text-brand-400',
  },
  {
    icon: '📊',
    title: 'Analytics Dashboard',
    description: 'Real-time claim analytics with visual charts, session tracking, and detailed eligibility reports.',
    color: 'from-blue-400/20 to-cyan-400/10',
    border: 'border-blue-400/20',
    iconBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  },
];

const stats = [
  { value: '10x', label: 'Faster Processing' },
  { value: '94%', label: 'Accuracy Rate' },
  { value: '5 mins', label: 'Avg Evaluation Time' },
  { value: '4+', label: 'Insurance Types' },
];

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

export default function LandingPage() {
  const token = localStorage.getItem('token');

  return (
    <div className="min-h-screen overflow-hidden">
      {/* ── Hero ── */}
      <section className="relative pt-24 pb-32 px-4 overflow-hidden">
        {/* Background blobs */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-[-10%] left-[-5%] w-[40rem] h-[40rem] rounded-full bg-brand-500/10 dark:bg-brand-500/5 blur-3xl" />
          <div className="absolute bottom-0 right-[-5%] w-[35rem] h-[35rem] rounded-full bg-accent-500/10 dark:bg-accent-500/5 blur-3xl" />
        </div>

        <div className="relative max-w-5xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-50 dark:bg-brand-900/30 border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300 text-sm font-medium mb-6"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse" />
            AI-Powered Claims Processing
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight mb-6"
          >
            AI Insurance
            <br />
            <span className="gradient-text">Claim Assistant</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="text-lg sm:text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed"
          >
            Upload your policy, chat with our AI, and get instant eligibility assessments with fraud detection — all in one seamless platform.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-3"
          >
            <Link
              to={token ? '/session' : '/login'}
              className="btn-primary text-base px-7 py-3.5 shadow-glow"
            >
              Start Analysis →
            </Link>
            <Link to={token ? '/dashboard' : '/login'} className="btn-secondary text-base px-7 py-3.5">
              View Dashboard
            </Link>
          </motion.div>

          {/* Stats */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="mt-16 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto"
          >
            {stats.map((stat, i) => (
              <div key={i} className="glass p-4 text-center">
                <p className="text-2xl font-bold gradient-text">{stat.value}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{stat.label}</p>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── Features ── */}
      <section className="py-24 px-4 bg-slate-100/60 dark:bg-slate-900/40">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-4">
              Powerful Features
            </h2>
            <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
              Everything you need to process insurance claims efficiently, accurately, and securely.
            </p>
          </div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-50px' }}
            className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5"
          >
            {features.map((f, i) => (
              <motion.div
                key={i}
                variants={itemVariants}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className={`glass p-6 border ${f.border} bg-gradient-to-br ${f.color} cursor-default`}
              >
                <div className={`w-11 h-11 rounded-2xl ${f.iconBg} flex items-center justify-center text-xl mb-4`}>
                  {f.icon}
                </div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-2">{f.title}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{f.description}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="py-24 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-4">
            How It Works
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mb-14">
            Get your claim evaluated in three simple steps.
          </p>
          <div className="grid sm:grid-cols-3 gap-6">
            {[
              { step: '01', title: 'Upload Policy', description: 'Upload your insurance policy PDF. Our AI extracts and analyzes all key terms.', icon: '📤' },
              { step: '02', title: 'Describe Claim', description: 'Chat with the AI agent describing your claim details — amount, date, type.', icon: '💬' },
              { step: '03', title: 'Get Result', description: 'Receive an instant eligibility verdict with confidence score and fraud analysis.', icon: '🎯' },
            ].map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.15 }}
                className="glass p-6 text-center relative"
              >
                <span className="absolute top-4 right-4 text-xs font-bold text-brand-300 dark:text-brand-700">{item.step}</span>
                <div className="text-3xl mb-4">{item.icon}</div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 mb-2">{item.title}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">{item.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-20 px-4">
        <div className="max-w-3xl mx-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="glass p-10 text-center bg-gradient-to-br from-brand-500/10 to-accent-500/10 border border-brand-200/40 dark:border-brand-800/40"
          >
            <div className="text-4xl mb-4">🚀</div>
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-3">Ready to Get Started?</h2>
            <p className="text-slate-500 dark:text-slate-400 mb-8">
              Upload your first policy document and let our AI assistant guide you through the claims process.
            </p>
            <Link to={token ? '/session' : '/login'} className="btn-primary text-base px-8 py-3.5 shadow-glow-lg">
              Start Now — It's Free →
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
