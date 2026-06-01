import { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  Briefcase,
  Rocket,
  Loader2,
  CheckCircle2,
  X,
  Sparkles,
} from 'lucide-react';
import { analyzeResume } from '../api';

const ACCEPT = '.pdf,.txt,.docx';

export default function Onboarding({ onStart, loading, onError }) {
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const resumeText = analysis?.resumeText || '';
  const jobOptions = analysis?.jobOptions || [];
  const selectedJob = jobOptions.find((j) => j.id === selectedJobId);

  const processFile = async (uploadedFile) => {
    if (!uploadedFile) return;

    const ext = uploadedFile.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'txt', 'docx'].includes(ext)) {
      onError?.('Please upload a PDF, TXT, or DOCX resume.');
      return;
    }

    setFile(uploadedFile);
    setAnalysis(null);
    setSelectedJobId('');
    setAnalyzing(true);
    onError?.('');

    try {
      const result = await analyzeResume(uploadedFile);
      setAnalysis(result);
      if (result.jobOptions?.length) {
        setSelectedJobId(result.jobOptions[0].id);
      }
    } catch (err) {
      setFile(null);
      onError?.(err.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChange = (e) => {
    const f = e.target.files?.[0];
    if (f) processFile(f);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) processFile(f);
  };

  const clearFile = () => {
    setFile(null);
    setAnalysis(null);
    setSelectedJobId('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!resumeText.trim() || !selectedJob?.description?.trim()) return;
    onStart(resumeText, selectedJob.description, selectedJob.title, {
      extractedSkills: analysis.extractedSkills,
      alignedRequirements: selectedJob.requirements?.length
        ? selectedJob.requirements
        : [],
    });
  };

  const canStart =
    resumeText.trim() && selectedJob?.description?.trim() && !analyzing && !loading;

  return (
    <div className="max-w-3xl mx-auto">
      <div className="text-center mb-10">
        <h2 className="text-3xl font-bold text-white mb-3">
          Welcome to Your Mock Interview
        </h2>
        <p className="text-slate-400 max-w-xl mx-auto">
          Upload your resume — we&apos;ll analyze it and suggest matching tech roles.
          Pick a job description from the dropdown, then start your adaptive interview.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="glass-panel p-8 space-y-6">
        <div>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
            <Upload className="w-4 h-4 text-brand-400" />
            Upload Resume
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            onChange={handleFileChange}
            className="sr-only"
            id="resume-upload"
          />

          {!file ? (
            <label
              htmlFor="resume-upload"
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center gap-3 px-6 py-12 rounded-xl border-2 border-dashed cursor-pointer transition-colors ${
                dragOver
                  ? 'border-brand-400 bg-brand-500/10'
                  : 'border-slate-600 hover:border-brand-500/50 hover:bg-slate-800/40'
              }`}
            >
              <div className="p-3 rounded-full bg-slate-800">
                <FileText className="w-8 h-8 text-brand-400" />
              </div>
              <div className="text-center">
                <p className="text-slate-200 font-medium">
                  Drag & drop your resume here
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  or click to browse · PDF, TXT, DOCX · max 5MB
                </p>
              </div>
            </label>
          ) : (
            <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-slate-800/80 border border-slate-600/50">
              <div className="flex items-center gap-3 min-w-0">
                {analyzing ? (
                  <Loader2 className="w-5 h-5 text-brand-400 animate-spin shrink-0" />
                ) : analysis ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <FileText className="w-5 h-5 text-brand-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {file.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {analyzing
                      ? 'Analyzing resume with AI...'
                      : analysis
                        ? 'Analysis complete'
                        : 'Ready to analyze'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearFile}
                disabled={analyzing || loading}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors shrink-0"
                aria-label="Remove file"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {analysis && (
          <>
            {analysis.offlineMode && (
              <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-sm text-amber-200">
                API quota reached — showing default job roles from your resume keywords.
                You can still complete the full interview.
              </div>
            )}
            <div className="p-4 rounded-xl bg-brand-500/10 border border-brand-500/20">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-brand-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-brand-200 mb-1">
                    Resume insights
                  </p>
                  <p className="text-sm text-slate-300">
                    {analysis.candidateSummary}
                  </p>
                  {analysis.extractedSkills?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {analysis.extractedSkills.slice(0, 8).map((skill) => (
                        <span
                          key={skill}
                          className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="job-select"
                className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2"
              >
                <Briefcase className="w-4 h-4 text-brand-400" />
                Select Target Role (from resume analysis)
              </label>
              <select
                id="job-select"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                disabled={loading}
                className="w-full px-4 py-3 rounded-xl bg-slate-800/80 border border-slate-600/50 text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50 focus:border-brand-500 appearance-none cursor-pointer"
              >
                {jobOptions.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} — {job.matchScore}% match
                  </option>
                ))}
              </select>
              {selectedJob?.rationale && (
                <p className="mt-2 text-xs text-slate-500">
                  <span className="text-brand-400">Why this fit: </span>
                  {selectedJob.rationale}
                </p>
              )}
            </div>

            {selectedJob && (
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">
                  Job description preview
                </p>
                <div className="max-h-48 overflow-y-auto px-4 py-3 rounded-xl bg-slate-800/60 border border-slate-700/50 text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {selectedJob.description}
                </div>
              </div>
            )}
          </>
        )}

        <button
          type="submit"
          disabled={!canStart}
          className="w-full flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold transition-all shadow-lg shadow-brand-600/25"
        >
          {loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Starting Interview...
            </>
          ) : analyzing ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Analyzing Resume...
            </>
          ) : (
            <>
              <Rocket className="w-5 h-5" />
              Start Interview
            </>
          )}
        </button>

        <p className="text-xs text-slate-500 text-center">
          {!analysis
            ? 'Upload a resume to generate tailored job descriptions.'
            : (
              <>
                6 questions: 2{' '}
                <span className="text-emerald-400">Easy</span>, 2{' '}
                <span className="text-amber-400">Medium</span>, 2{' '}
                <span className="text-red-400">Hard</span> — technical, behavioral,
                and more for{' '}
                <span className="text-slate-400">{selectedJob?.title}</span>
              </>
            )}
        </p>
      </form>
    </div>
  );
}
