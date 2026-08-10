import React, { useState } from 'react';
import { Incident, IncidentStatus } from '../types';
import {
  AlertOctagon,
  X,
  Clock,
  Terminal,
  Activity,
  Sparkles,
  CheckCircle2,
  FileText,
  Layers,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';

interface IncidentDetailModalProps {
  incident: Incident;
  onClose: () => void;
  onUpdateStatus: (id: string, status: IncidentStatus, note?: string) => void;
  onTriggerAiDiagnosis: (id: string) => Promise<any>;
}

export const IncidentDetailModal: React.FC<IncidentDetailModalProps> = ({
  incident,
  onClose,
  onUpdateStatus,
  onTriggerAiDiagnosis,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'timeline' | 'events' | 'logs' | 'config'>('overview');
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const handleAiDiagnose = async () => {
    setIsDiagnosing(true);
    try {
      await onTriggerAiDiagnosis(incident.incident_id);
    } catch (e) {
      console.error('AI diagnosis error:', e);
    } finally {
      setIsDiagnosing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full p-6 space-y-6 shadow-2xl relative my-8 text-slate-100">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="space-y-2 pr-10">
          <div className="flex items-center space-x-2.5">
            <span className="text-sm font-mono font-bold text-cyan-400">{incident.incident_id}</span>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                incident.severity === 'CRITICAL'
                  ? 'bg-rose-950 text-rose-300 border border-rose-800'
                  : 'bg-amber-950 text-amber-300 border border-amber-800'
              }`}
            >
              {incident.severity}
            </span>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                incident.status === 'RESOLVED'
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                  : 'bg-cyan-950 text-cyan-300 border border-cyan-800'
              }`}
            >
              {incident.status}
            </span>
          </div>

          <h2 className="text-2xl font-bold text-white tracking-wide">{incident.title}</h2>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pt-1">
            <span>
              Namespace: <strong className="text-slate-200">{incident.namespace}</strong>
            </span>
            <span>•</span>
            <span>
              Resource: <strong className="text-slate-200 font-mono">{incident.resource_kind}/{incident.resource_name}</strong>
            </span>
            <span>•</span>
            <span>
              Detected: <strong className="text-slate-200">{new Date(incident.detected_at).toLocaleString()}</strong>
            </span>
            <span>•</span>
            <span>
              Occurrences: <strong className="text-slate-200 font-mono">{incident.occurrences}</strong>
            </span>
          </div>
        </div>

        {/* Status Change Controls */}
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-2">
            <span className="font-semibold text-slate-300">Status:</span>
            {(['OPEN', 'INVESTIGATING', 'ACKNOWLEDGED', 'RESOLVED'] as IncidentStatus[]).map((st) => (
              <button
                key={st}
                onClick={() => onUpdateStatus(incident.incident_id, st)}
                className={`px-2.5 py-1 rounded font-bold transition cursor-pointer ${
                  incident.status === st
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            onClick={handleAiDiagnose}
            disabled={isDiagnosing}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-md flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-spin" />
            <span>{isDiagnosing ? 'Analyzing Incident...' : 'Run AI Diagnosis'}</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center space-x-2 border-b border-slate-800 text-xs font-semibold">
          {[
            { id: 'overview', label: 'Diagnosis & Fix' },
            { id: 'timeline', label: 'Timeline History' },
            { id: 'events', label: `Related Events (${incident.related_events?.length || 0})` },
            { id: 'logs', label: 'Logs Excerpt' },
            { id: 'config', label: 'YAML Manifest' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`pb-2.5 px-3 border-b-2 transition cursor-pointer ${
                activeTab === tab.id
                  ? 'border-cyan-500 text-cyan-400 font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview Diagnosis & Recovery */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {/* AI Analysis Card if available */}
            {incident.ai_analysis && (
              <div className="p-4 rounded-xl bg-purple-950/40 border border-purple-800/60 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-purple-300">
                  <span className="flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                    <span>AI Copilot Analysis</span>
                  </span>
                  <span className="text-[10px] text-purple-400 font-mono">
                    Confidence: {Math.round(incident.ai_analysis.confidence * 100)}%
                  </span>
                </div>
                <p className="text-xs text-slate-200">{incident.ai_analysis.summary}</p>
                <div className="p-3 rounded bg-purple-950/80 border border-purple-800/80 text-xs space-y-1">
                  <div className="font-bold text-purple-300">Root Cause:</div>
                  <p className="text-slate-300 leading-relaxed">{incident.ai_analysis.rootCause}</p>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-purple-300">Recommended Steps:</div>
                  <ul className="list-disc list-inside space-y-1 text-slate-300 font-mono text-[11px]">
                    {incident.ai_analysis.stepByStepFix.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Deterministic Diagnosis */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Root Cause & Diagnosis</h3>
              <p className="text-xs text-slate-200 leading-relaxed">{incident.diagnosis}</p>
            </div>

            {/* Recovery Instructions */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider">Recovery Instructions</h3>
              <p className="text-xs text-amber-200 font-mono bg-amber-950/40 p-3 rounded border border-amber-900/60 leading-relaxed">
                {incident.recovery_recommendation}
              </p>
            </div>
          </div>
        )}

        {/* Tab 2: Visual Timeline */}
        {activeTab === 'timeline' && (
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-4">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">State History Timeline</h3>
            <div className="relative pl-6 space-y-6 border-l-2 border-slate-800">
              {incident.state_history.map((item, idx) => (
                <div key={idx} className="relative space-y-1">
                  <span className="absolute -left-[31px] top-1 w-3 h-3 rounded-full bg-cyan-500 border-2 border-slate-900" />
                  <div className="flex items-center space-x-2 text-xs">
                    <span className="font-bold text-slate-200">{item.status}</span>
                    <span className="text-slate-500 font-mono">{new Date(item.timestamp).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-slate-400 font-mono bg-slate-900 p-2 rounded border border-slate-800">
                    {item.note || item.state}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Related K8s Events */}
        {activeTab === 'events' && (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {incident.related_events?.map((e, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1 font-mono">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-400">{e.reason}</span>
                  <span className="text-slate-500 text-[10px]">{new Date(e.lastTimestamp).toLocaleTimeString()}</span>
                </div>
                <p className="text-slate-300">{e.message}</p>
              </div>
            ))}
          </div>
        )}

        {/* Tab 4: Logs */}
        {activeTab === 'logs' && (
          <div className="p-4 rounded-xl bg-black border border-slate-800 font-mono text-xs text-emerald-400 max-h-72 overflow-y-auto whitespace-pre-wrap leading-relaxed">
            {incident.logs || '[SkyOps Agent] No stderr/stdout logs captured yet.'}
          </div>
        )}

        {/* Tab 5: YAML Manifest */}
        {activeTab === 'config' && (
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-slate-300 whitespace-pre">
            {incident.resource_config}
          </div>
        )}
      </div>
    </div>
  );
};
