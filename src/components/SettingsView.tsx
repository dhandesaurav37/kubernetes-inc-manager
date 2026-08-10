import React from 'react';
import { User } from '../types';
import { Settings, Shield, Terminal, Users, FileCode, CheckCircle2 } from 'lucide-react';

interface SettingsViewProps {
  user: User | null;
  onTriggerTestFailure: (scenario: 'broken_deployment' | 'crashloop') => void;
  onOpenConnectModal: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ user, onTriggerTestFailure, onOpenConnectModal }) => {
  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto text-slate-100">
      <div className="pb-4 border-b border-slate-800">
        <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
          <Settings className="w-5 h-5 text-cyan-400" />
          <span>SkyOps Platform Settings & RBAC</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Self-hosted server configuration, user access controls, and test suite tools
        </p>
      </div>

      {/* User RBAC Section */}
      <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center space-x-2">
          <Users className="w-4 h-4 text-cyan-400" />
          <h3 className="text-sm font-bold text-white">Current Session & RBAC Role</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-bold">User</span>
            <p className="font-semibold text-slate-200">{user?.name || 'Admin User'}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-bold">Email</span>
            <p className="font-mono text-slate-300">{user?.email || 'admin@skyops.internal'}</p>
          </div>
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
            <span className="text-[10px] text-slate-500 uppercase font-bold">Role Permission</span>
            <p className="font-bold text-cyan-400 font-mono">{user?.role || 'ADMIN'}</p>
          </div>
        </div>
      </div>

      {/* Test Failure Simulator */}
      <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center space-x-2">
          <Terminal className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-bold text-white">Real Kubernetes Failure Simulation</h3>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Trigger real operational failures against the connected Kubernetes cluster to test SkyOps watcher, incident correlation, and live UI streaming.
        </p>

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            onClick={() => onTriggerTestFailure('broken_deployment')}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-amber-950 hover:bg-amber-900 text-amber-300 border border-amber-800/80 transition cursor-pointer"
          >
            Trigger ImagePullBackOff (skyops-test-broken)
          </button>
          <button
            onClick={() => onTriggerTestFailure('crashloop')}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-800/80 transition cursor-pointer"
          >
            Trigger CrashLoopBackOff (payment-service)
          </button>
        </div>
      </div>

      {/* Self-Hosted Agent Artifacts */}
      <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center space-x-2">
          <FileCode className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-white">Self-Hosted Installation Artifacts</h3>
        </div>
        <p className="text-xs text-slate-400">
          SkyOps provides pre-built Docker Compose configs, Kubernetes manifests, and Helm charts in the repository root.
        </p>

        <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-slate-300 space-y-1">
          <p>• docker-compose.yml (SkyOps Server + PostgreSQL)</p>
          <p>• /agent/agent.py (Python SkyOps Kubernetes Watcher)</p>
          <p>• /agent/rbac.yaml & /agent/deployment.yaml</p>
          <p>• /helm/skyops (Production Helm Chart)</p>
        </div>
      </div>
    </div>
  );
};
