import {
  Trophy,
  TrendingUp,
  TrendingDown,
  Lightbulb,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  MinusCircle,
} from 'lucide-react';

const METRIC_LABELS = [
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'clarity', label: 'Clarity' },
  { key: 'depth', label: 'Depth' },
  { key: 'relevance', label: 'Relevance' },
  { key: 'timeEfficiency', label: 'Time Efficiency' },
];

const BADGE_STYLES = {
  Strong: {
    bg: 'bg-emerald-500/20',
    border: 'border-emerald-500/50',
    text: 'text-emerald-300',
    icon: CheckCircle2,
  },
  Average: {
    bg: 'bg-amber-500/20',
    border: 'border-amber-500/50',
    text: 'text-amber-300',
    icon: MinusCircle,
  },
  'Needs Improvement': {
    bg: 'bg-red-500/20',
    border: 'border-red-500/50',
    text: 'text-red-300',
    icon: AlertCircle,
  },
};

function MetricBar({ label, value }) {
  const pct = Math.min(100, Math.max(0, (value / 10) * 100));
  const displayPct = Math.round((value / 10) * 100);

  return (
    <div>
      <div className="flex justify-between text-sm mb-1.5">
        <span className="text-slate-300">{label}</span>
        <span className="text-slate-400 tabular-nums">
          {value?.toFixed(1) ?? 0}/10 · {displayPct}%
        </span>
      </div>
      <div className="h-3 rounded-full bg-slate-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400 transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function FeedbackBlock({ title, items, icon: Icon, accent }) {
  return (
    <div className={`glass-panel p-6 border-l-4 ${accent}`}>
      <h3 className="flex items-center gap-2 text-lg font-semibold text-white mb-4">
        <Icon className="w-5 h-5" />
        {title}
      </h3>
      <ul className="space-y-2">
        {(items || []).map((item, i) => (
          <li key={i} className="text-slate-300 text-sm leading-relaxed flex gap-2">
            <span className="text-slate-600 shrink-0">•</span>
            <span>{item}</span>
          </li>
        ))}
        {(!items || items.length === 0) && (
          <li className="text-slate-500 text-sm">No items recorded.</li>
        )}
      </ul>
    </div>
  );
}

export default function Dashboard({ session, onRestart }) {
  const report = session.finalReport;
  const badge = BADGE_STYLES[report.hiringReadiness] || BADGE_STYLES.Average;
  const BadgeIcon = badge.icon;
  const readiness = report.readinessScore ?? 0;
  const circumference = 2 * Math.PI * 54;
  const offset = circumference - (readiness / 100) * circumference;

  return (
    <div className="space-y-8">
      <div className="text-center">
        <h2 className="text-3xl font-bold text-white mb-2">
          Interview Results
        </h2>
        <p className="text-slate-400">
          {report.summary ||
            'Your performance has been evaluated across all interview responses.'}
        </p>
        {report.terminatedEarly && (
          <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
            <AlertCircle className="w-4 h-4" />
            {report.terminationReason || 'Session ended early.'}
          </div>
        )}
        {session.status === 'completed' && !report.terminatedEarly && (
          <p className="mt-2 text-sm text-slate-500">
            {session.totalQuestionsAnswered} questions completed · Final
            difficulty: {session.currentDifficulty}
          </p>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="glass-panel p-8 flex flex-col items-center justify-center">
          <p className="text-sm text-slate-400 uppercase tracking-wider mb-4">
            Final Interview Readiness Score
          </p>
          <div className="relative w-40 h-40">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                stroke="#1e293b"
                strokeWidth="10"
              />
              <circle
                cx="60"
                cy="60"
                r="54"
                fill="none"
                stroke="url(#scoreGradient)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                className="transition-all duration-1000"
              />
              <defs>
                <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#6366f1" />
                  <stop offset="100%" stopColor="#a5b4fc" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <Trophy className="w-6 h-6 text-brand-400 mb-1" />
              <span className="text-4xl font-bold text-white tabular-nums">
                {readiness}
              </span>
              <span className="text-xs text-slate-500">out of 100</span>
            </div>
          </div>
        </div>

        <div className="glass-panel p-8 flex flex-col items-center justify-center">
          <p className="text-sm text-slate-400 uppercase tracking-wider mb-4">
            Hiring Readiness Indicator
          </p>
          <div
            className={`flex items-center gap-3 px-6 py-4 rounded-2xl border ${badge.bg} ${badge.border}`}
          >
            <BadgeIcon className={`w-8 h-8 ${badge.text}`} />
            <span className={`text-2xl font-bold ${badge.text}`}>
              {report.hiringReadiness}
            </span>
          </div>
        </div>
      </div>

      <div className="glass-panel p-8">
        <h3 className="text-lg font-semibold text-white mb-6">
          Performance Breakdown
        </h3>
        <div className="space-y-5">
          {METRIC_LABELS.map(({ key, label }) => (
            <MetricBar
              key={key}
              label={label}
              value={report.metricAverages?.[key] ?? 0}
            />
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <FeedbackBlock
          title="Strengths"
          items={report.strengths}
          icon={TrendingUp}
          accent="border-emerald-500"
        />
        <FeedbackBlock
          title="Weaknesses"
          items={report.weaknesses}
          icon={TrendingDown}
          accent="border-red-500"
        />
        <FeedbackBlock
          title="Actionable Feedback for Improvement"
          items={report.actionableFeedback}
          icon={Lightbulb}
          accent="border-brand-500"
        />
      </div>

      <div className="text-center pt-4">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold transition-colors shadow-lg shadow-brand-600/20"
        >
          <RotateCcw className="w-5 h-5" />
          Start New Interview
        </button>
      </div>
    </div>
  );
}
