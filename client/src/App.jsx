import { useState, useCallback } from 'react';
import { Sparkles } from 'lucide-react';
import Onboarding from './components/Onboarding';
import InterviewPanel from './components/InterviewPanel';
import Dashboard from './components/Dashboard';
import { startInterview, submitAnswer, endInterview } from './api';

const VIEWS = {
  SETUP: 'setup',
  INTERVIEW: 'interview',
  DASHBOARD: 'dashboard',
};

export default function App() {
  const [view, setView] = useState(VIEWS.SETUP);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isFinished = (data) =>
    data?.status === 'completed' || data?.status === 'terminated_early';

  const handleStart = useCallback(
    async (resume, jobDescription, selectedRoleTitle, analysisMeta = {}) => {
      setLoading(true);
      setError('');
      try {
        const data = await startInterview(
          resume,
          jobDescription,
          selectedRoleTitle,
          analysisMeta
        );
        setSession(data);
        setView(VIEWS.INTERVIEW);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const handleOnboardingError = useCallback((message) => {
    if (message) setError(message);
    else setError('');
  }, []);

  const handleSubmitAnswer = useCallback(
    async (payload) => {
      if (!session?._id) return null;
      setLoading(true);
      setError('');
      try {
        const data = await submitAnswer(session._id, payload);
        setSession(data);
        if (isFinished(data)) {
          setView(VIEWS.DASHBOARD);
        }
        return data;
      } catch (err) {
        setError(err.message);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [session?._id]
  );

  const handleEndEarly = useCallback(async () => {
    if (!session?._id) return;
    setLoading(true);
    setError('');
    try {
      const data = await endInterview(session._id);
      setSession(data);
      setView(VIEWS.DASHBOARD);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [session?._id]);

  const handleRestart = useCallback(() => {
    setSession(null);
    setError('');
    setView(VIEWS.SETUP);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950">
      <header className="border-b border-slate-800/80 bg-slate-950/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-brand-600/20 border border-brand-500/30">
              <Sparkles className="w-6 h-6 text-brand-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">
                AI Mock Interview
              </h1>
              <p className="text-xs text-slate-400">
                Adaptive tech interviews powered by Gemini
              </p>
            </div>
          </div>
          {view !== VIEWS.SETUP && (
            <button
              type="button"
              onClick={handleRestart}
              className="text-sm text-slate-400 hover:text-white transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-800"
            >
              New Session
            </button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {error && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm"
          >
            {error}
          </div>
        )}

        {view === VIEWS.SETUP && (
          <Onboarding
            onStart={handleStart}
            loading={loading}
            onError={handleOnboardingError}
          />
        )}

        {view === VIEWS.INTERVIEW && session && (
          <InterviewPanel
            session={session}
            onSubmit={handleSubmitAnswer}
            onEndEarly={handleEndEarly}
            loading={loading}
          />
        )}

        {view === VIEWS.DASHBOARD && session?.finalReport && (
          <Dashboard session={session} onRestart={handleRestart} />
        )}
      </main>

      <footer className="max-w-6xl mx-auto px-4 py-6 text-center text-xs text-slate-600">
        Stateful AI interviewer · Easy → Medium → Hard · No auth required
      </footer>
    </div>
  );
}
