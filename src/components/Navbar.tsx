import React from 'react';
import { Cluster, User } from '../types';
import { Shield, Radio, Terminal, Server, Plus, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface NavbarProps {
  clusters: Cluster[];
  selectedClusterId: string;
  onSelectCluster: (id: string) => void;
  connectionState: 'Connected' | 'Reconnecting' | 'Disconnected';
  lastUpdatedTime: string;
  user: User | null;
  onOpenConnectModal: () => void;
  onTriggerTestFailure: (scenario: 'broken_deployment' | 'crashloop') => void;
  openIncidentsCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  clusters,
  selectedClusterId,
  onSelectCluster,
  connectionState,
  lastUpdatedTime,
  user,
  onOpenConnectModal,
  onTriggerTestFailure,
  openIncidentsCount,
}) => {
  return (
    <header className="sticky top-0 z-30 h-16 bg-slate-900 border-b border-slate-800 px-4 md:px-6 flex items-center justify-between text-slate-100 shadow-sm">
      {/* Brand & Cluster Selector */}
      <div className="flex items-center space-x-6">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center font-bold text-white shadow-md shadow-cyan-900/40">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <span className="font-extrabold text-lg tracking-wider bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                SKYOPS
              </span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-cyan-950 text-cyan-400 border border-cyan-800/60 uppercase">
                Self-Hosted
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Continuous K8s Incident Operations Platform
            </p>
          </div>
        </div>

        {/* Cluster Selection Dropdown */}
        <div className="hidden md:flex items-center space-x-2 pl-4 border-l border-slate-800">
          <Server className="w-4 h-4 text-slate-400" />
          <span className="text-xs text-slate-400 font-medium">Cluster:</span>
          {clusters.length > 0 ? (
            <select
              value={selectedClusterId}
              onChange={(e) => onSelectCluster(e.target.value)}
              className="bg-slate-800 text-slate-200 text-xs font-semibold rounded-md border border-slate-700 px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
            >
              {clusters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.version})
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs text-amber-400 font-medium px-2 py-1 rounded bg-amber-950/60 border border-amber-800/50">
              No Cluster Connected
            </span>
          )}
        </div>
      </div>

      {/* Action Buttons & Status Indicators */}
      <div className="flex items-center space-x-3">
        {/* Active Incident Warning Indicator */}
        {openIncidentsCount > 0 && (
          <div className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-md bg-rose-950/80 border border-rose-800/80 text-rose-300 text-xs font-semibold animate-pulse">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
            <span>{openIncidentsCount} Active Incident{openIncidentsCount > 1 ? 's' : ''}</span>
          </div>
        )}

        {/* Real-time Telemetry Status Badge */}
        <div className="flex items-center space-x-2 px-2.5 py-1 rounded-md bg-slate-800/80 border border-slate-700/60 text-xs">
          <span className="relative flex h-2 w-2">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                connectionState === 'Connected'
                  ? 'bg-emerald-400'
                  : connectionState === 'Reconnecting'
                  ? 'bg-amber-400'
                  : 'bg-rose-400'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                connectionState === 'Connected'
                  ? 'bg-emerald-500'
                  : connectionState === 'Reconnecting'
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
            />
          </span>
          <span className="text-slate-300 font-medium text-[11px] hidden lg:inline">
            {connectionState}
          </span>
          <span className="text-slate-500 text-[10px] hidden xl:inline">
            Updated: {lastUpdatedTime || 'Just now'}
          </span>
        </div>

        {/* Test Scenario Trigger */}
        <button
          onClick={() => onTriggerTestFailure('broken_deployment')}
          className="hidden lg:flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-amber-950/80 hover:bg-amber-900/80 text-amber-300 border border-amber-800/70 transition cursor-pointer"
          title="Executes: kubectl create deployment skyops-test-broken --image=nginx:does-not-exist"
        >
          <Terminal className="w-3.5 h-3.5 text-amber-400" />
          <span>Test K8s Failure</span>
        </button>

        {/* Connect Cluster Modal Trigger */}
        <button
          onClick={onOpenConnectModal}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white shadow-sm shadow-cyan-900/50 transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Connect Cluster</span>
        </button>

        {/* User Role Badge */}
        {user && (
          <div className="hidden md:flex items-center space-x-2 pl-2 border-l border-slate-800 text-xs">
            <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-slate-300">
              {user.name.charAt(0)}
            </div>
            <div className="text-left leading-tight hidden xl:block">
              <div className="text-slate-200 font-medium text-[11px]">{user.name}</div>
              <div className="text-cyan-400 font-semibold text-[9px] tracking-wider uppercase">
                {user.role}
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
