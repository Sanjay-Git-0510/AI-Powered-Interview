import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  Clock,
  Loader2,
  StopCircle,
  Bot,
  User,
  Gauge,
  AlertTriangle,
  Tag,
} from 'lucide-react';

const DEFAULT_TIME_LIMIT = 90;

const DIFFICULTY_STYLES = {
  Easy: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  Medium: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  Hard: 'bg-red-500/20 text-red-300 border-red-500/40',
};

const TYPE_STYLES = {
  technical: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  conceptual: 'bg-violet-500/20 text-violet-300 border-violet-500/40',
  behavioral: 'bg-pink-500/20 text-pink-300 border-pink-500/40',
  scenario: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
};

const TYPE_LABELS = {
  technical: 'Technical',
  conceptual: 'Conceptual',
  behavioral: 'Behavioral',
  scenario: 'Scenario-based',
};

function DifficultyBadge({ level }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${DIFFICULTY_STYLES[level] || DIFFICULTY_STYLES.Easy}`}
    >
      <Gauge className="w-3.5 h-3.5" />
      {level}
    </span>
  );
}

function TypeBadge({ type }) {
  const key = type?.toLowerCase() || 'technical';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${TYPE_STYLES[key] || TYPE_STYLES.technical}`}
    >
      <Tag className="w-3.5 h-3.5" />
      {TYPE_LABELS[key] || type}
    </span>
  );
}

function TimerDisplay({ secondsLeft, total, paused = false }) {
  const pct = Math.max(0, (secondsLeft / total) * 100);
  const urgent = secondsLeft <= 20;
  const critical = secondsLeft <= 10;

  return (
    <div className="flex items-center gap-4">
      <div
        className={`relative w-20 h-20 rounded-full flex items-center justify-center border-2 shrink-0 ${
          critical
            ? 'border-red-500 animate-pulse shadow-lg shadow-red-500/30'
            : urgent
              ? 'border-amber-500 shadow-lg shadow-amber-500/20'
              : 'border-brand-500 shadow-lg shadow-brand-500/20'
        } ${paused ? 'opacity-70' : ''}`}
        style={{
          background: `conic-gradient(${
            critical ? '#ef4444' : urgent ? '#f59e0b' : '#6366f1'
          } ${pct}%, #1e293b ${pct}%)`,
        }}
        aria-live="polite"
        aria-label={`${secondsLeft} seconds remaining`}
      >
        <div className="absolute inset-1.5 rounded-full bg-slate-900 flex items-center justify-center">
          <span
            className={`text-2xl font-bold tabular-nums ${
              critical ? 'text-red-400' : urgent ? 'text-amber-400' : 'text-white'
            }`}
          >
            {secondsLeft}
          </span>
        </div>
      </div>
      <div>
        <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">
          Time remaining
        </p>
        <p
          className={`text-base font-semibold tabular-nums ${
            critical ? 'text-red-400' : urgent ? 'text-amber-300' : 'text-white'
          }`}
        >
          {secondsLeft}s <span className="text-slate-500 font-normal">/ {total}s</span>
        </p>
        {paused && (
          <p className="text-xs text-brand-300 mt-0.5">Paused while submitting</p>
        )}
        {critical && !paused && (
          <p className="text-xs text-red-400 mt-0.5">Submit now!</p>
        )}
      </div>
    </div>
  );
}

export default function InterviewPanel({
  session,
  onSubmit,
  onEndEarly,
  loading,
}) {
  const timeLimit = session.questionTimeLimitSeconds || DEFAULT_TIME_LIMIT;
  const questionIndex = session.currentQuestionIndex;
  const activeQ = session.activeQuestion;

  const [answer, setAnswer] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(timeLimit);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const timerRef = useRef(null);
  const startTimeRef = useRef(Date.now());
  const autoSubmittedRef = useRef(false);
  const submitInFlightRef = useRef(false);
  /** Prevents auto-submit from stale 0s left on the previous question */
  const allowAutoSubmitRef = useRef(false);

  const displayDifficulty = activeQ?.difficulty || session.currentDifficulty;
  const displayType = activeQ?.questionType || 'technical';
  const isBusy = loading || isSubmitting;

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    startTimeRef.current = Date.now();
    autoSubmittedRef.current = false;
    setSecondsLeft(timeLimit);

    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          stopTimer();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [timeLimit, stopTimer]);

  useEffect(() => {
    allowAutoSubmitRef.current = false;
    autoSubmittedRef.current = false;
    submitInFlightRef.current = false;
    setIsSubmitting(false);
    setAnswer('');
    setSecondsLeft(timeLimit);
    startTimeRef.current = Date.now();
    startTimer();

    const armTimer = window.setTimeout(() => {
      allowAutoSubmitRef.current = true;
    }, 400);

    return () => {
      window.clearTimeout(armTimer);
      allowAutoSubmitRef.current = false;
      stopTimer();
    };
  }, [questionIndex, startTimer, stopTimer, timeLimit]);

  const doSubmit = useCallback(
    async (timedOut = false) => {
      if (submitInFlightRef.current || isBusy) return;
      submitInFlightRef.current = true;
      setIsSubmitting(true);
      stopTimer();

      const elapsed = Math.round((Date.now() - startTimeRef.current) / 1000);
      const answerText = timedOut && !answer.trim() ? '' : answer;

      try {
        const result = await onSubmit({
          answer: answerText,
          responseTimeSeconds: elapsed,
          timedOut: timedOut || elapsed > timeLimit,
        });

        if (result?.lastEvaluation) {
          setLastFeedback(result.lastEvaluation);
        }
      } finally {
        submitInFlightRef.current = false;
        setIsSubmitting(false);
      }
    },
    [answer, isBusy, onSubmit, stopTimer, timeLimit]
  );

  useEffect(() => {
    if (
      secondsLeft === 0 &&
      !isBusy &&
      !autoSubmittedRef.current &&
      allowAutoSubmitRef.current &&
      activeQ?.question
    ) {
      autoSubmittedRef.current = true;
      doSubmit(true);
    }
  }, [secondsLeft, isBusy, doSubmit, activeQ?.question]);

  const answeredHistory = session.questions.filter((q) => q.evaluation);
  const plan = session.interviewPlan || [];
  const offlineMode = session.aiMode === 'offline';
  const questionNumber = questionIndex + 1;

  return (
    <div className="space-y-4">
      {offlineMode && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Gemini quota limit reached — using built-in questions and local scoring.
          Interview continues normally.
        </div>
      )}

      <div className="sticky top-[4.5rem] z-40 rounded-2xl border border-slate-700/80 bg-slate-950/95 backdrop-blur-xl shadow-2xl shadow-black/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge level={displayDifficulty} />
            <TypeBadge type={displayType} />
            <span className="text-sm text-slate-400 px-2">
              Question {questionNumber} of {session.maxQuestions}
            </span>
          </div>
          <TimerDisplay
            secondsLeft={isBusy ? secondsLeft : secondsLeft}
            total={timeLimit}
            paused={isBusy}
          />
        </div>
        {isBusy && (
          <div className="mt-3 flex items-center gap-2 text-sm text-brand-300">
            <Loader2 className="w-4 h-4 animate-spin" />
            Scoring your answer and loading the next question…
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="glass-panel p-6 min-h-[320px] flex flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto max-h-[420px] pr-2">
              {answeredHistory.map((q, i) => (
                <div
                  key={`done-${i}-${q.question?.slice(0, 12)}`}
                  className="space-y-3 pb-4 border-b border-slate-800 last:border-0"
                >
                  <div className="flex gap-3">
                    <div className="shrink-0 w-8 h-8 rounded-lg bg-brand-600/30 flex items-center justify-center">
                      <Bot className="w-4 h-4 text-brand-300" />
                    </div>
                    <div className="flex-1">
                      <div className="flex flex-wrap gap-2 mb-2">
                        <DifficultyBadge level={q.difficulty} />
                        <TypeBadge type={q.questionType} />
                      </div>
                      <p className="text-slate-200">{q.question}</p>
                    </div>
                  </div>
                  <div className="flex gap-3 ml-2">
                    <div className="shrink-0 w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center">
                      <User className="w-4 h-4 text-slate-300" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm text-slate-400">{q.answer}</p>
                      <p className="text-xs text-brand-400 mt-1">
                        Score: {q.evaluation.overallScore}/10 ·{' '}
                        {q.responseTimeSeconds}s
                        {q.timedOut && ' · Timed out'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}

              {activeQ?.question && (
                <div
                  className={`flex gap-3 rounded-xl p-3 -mx-1 transition-opacity ${
                    isBusy ? 'opacity-60' : 'opacity-100'
                  }`}
                >
                  <div className="shrink-0 w-8 h-8 rounded-lg bg-brand-600/30 flex items-center justify-center ring-2 ring-brand-500/50">
                    <Bot className="w-4 h-4 text-brand-300" />
                  </div>
                  <div className="flex-1">
                    <p className="text-xs text-brand-400 mb-2 font-medium uppercase tracking-wide">
                      {isBusy ? 'Current question' : 'Your question — answer below'}
                    </p>
                    <p className="text-lg text-white leading-relaxed">
                      {activeQ.question}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {lastFeedback && !isBusy && (
              <div className="mt-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-100">
                <span className="text-emerald-400 font-medium">
                  Previous feedback:{' '}
                </span>
                {lastFeedback.feedback}
                <span className="text-emerald-300/80 ml-2">
                  (Score {lastFeedback.overallScore}/10)
                </span>
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-slate-800">
              <label htmlFor="answer" className="sr-only">
                Your answer
              </label>
              <textarea
                id="answer"
                rows={4}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                disabled={isBusy || secondsLeft === 0}
                placeholder={`Type your answer (${timeLimit} second limit)…`}
                className="w-full px-4 py-3 rounded-xl bg-slate-800/80 border border-slate-600/50 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500/50 resize-none disabled:opacity-60"
              />
              <div className="flex flex-wrap gap-3 mt-4">
                <button
                  type="button"
                  onClick={() => doSubmit(false)}
                  disabled={isBusy || !answer.trim() || secondsLeft === 0}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-medium transition-colors"
                >
                  {isBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  {isBusy ? 'Submitting…' : 'Submit Answer'}
                </button>
                <button
                  type="button"
                  onClick={onEndEarly}
                  disabled={isBusy}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-600 text-slate-300 hover:bg-red-500/10 hover:border-red-500/40 hover:text-red-300 transition-colors"
                >
                  <StopCircle className="w-4 h-4" />
                  End Interview Early
                </button>
              </div>
            </div>
          </div>

          {secondsLeft <= 20 && secondsLeft > 0 && !isBusy && (
            <div className="flex items-center gap-2 text-amber-400 text-sm">
              <AlertTriangle className="w-4 h-4" />
              Time running out — submit soon.
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <div className="glass-panel p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand-400" />
              Interview plan (6 questions)
            </h3>
            <ul className="space-y-2 text-xs">
              {plan.map((item) => {
                const slotIndex = item.questionNumber - 1;
                const slot = session.questions[slotIndex];
                const done = Boolean(slot?.evaluation);
                const current = questionIndex === slotIndex;
                return (
                  <li
                    key={item.questionNumber}
                    className={`flex flex-wrap items-center gap-1.5 p-2 rounded-lg border ${
                      current
                        ? 'border-brand-500/50 bg-brand-500/10'
                        : done
                          ? 'border-slate-700 bg-slate-800/40 opacity-60'
                          : 'border-slate-800'
                    }`}
                  >
                    <span className="text-slate-500 w-6">Q{item.questionNumber}</span>
                    <DifficultyBadge level={item.difficulty} />
                    <TypeBadge type={item.questionType} />
                    {current && (
                      <span className="text-brand-400 font-medium ml-auto">Now</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="glass-panel p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-3">Session</h3>
            <ul className="space-y-2 text-sm">
              {session.selectedRoleTitle && (
                <li className="text-slate-400">
                  <span className="block text-xs mb-0.5">Target role</span>
                  <span className="text-white font-medium">
                    {session.selectedRoleTitle}
                  </span>
                </li>
              )}
              <li className="flex justify-between text-slate-400">
                <span>Answered</span>
                <span className="text-white">{session.totalQuestionsAnswered}</span>
              </li>
              <li className="flex justify-between text-slate-400 items-center">
                <span>Time limit</span>
                <span className="text-white font-mono">{timeLimit}s</span>
              </li>
            </ul>
          </div>

          <div className="glass-panel p-5 text-xs text-slate-500 leading-relaxed">
            <p className="font-medium text-slate-400 mb-2">Structure</p>
            <ul className="list-disc list-inside space-y-1">
              <li>2 Easy · 2 Medium · 2 Hard</li>
              <li>{timeLimit} seconds per answer</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
