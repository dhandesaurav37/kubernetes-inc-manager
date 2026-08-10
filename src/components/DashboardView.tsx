import React from 'react';
import { Cluster, K8sNode, K8sPod, K8sDeployment, K8sService, K8sEvent, Incident } from '../types';
import {
  Server,
  Cpu,
  Box,
  FolderGit2,
  Layers,
  Network,
  AlertOctagon,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Terminal,
  Activity,
  ShieldCheck,
  Plus,
} from 'lucide-react';

interface DashboardViewProps {
  cluster: Cluster | undefined;
  nodes: K8sNode[];
  pods: K8sPod[];
  deployments: K8sDeployment[];
  services: K8sService[];
  events: K8sEvent[];
  incidents: Incident[];
  onNavigateTab: (tab: any) => void;
  onOpenIncidentDetail: (incident: Incident) => void;
  onOpenConnectModal: () => void;
  onTriggerTestFailure: (scenario: 'broken_deployment' | 'crashloop') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  cluster,
  nodes,
  pods,
  deployments,
  services,
  events,
  incidents,
  onNavigateTab,
  onOpenIncidentDetail,
  onOpenConnectModal,
  onTriggerTestFailure,
}) => {
  const activeIncidents = incidents.filter((i) => i.status !== 'RESOLVED');
  const criticalIncidents = activeIncidents.filter((i) => i.severity === 'CRITICAL');
  const warningEvents = events.filter((e) => e.type === 'Warning');

  if (!cluster) {
    return (
      <div className="p-8 max-w-5xl mx-auto space-y-8 text-slate-200">
        <div className="p-8 rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 text-center space-y-6 shadow-xl">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-cyan-400">
            <Server className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-white tracking-wide">No Kubernetes Clusters Connected</h2>
            <p className="text-slate-400 max-w-xl mx-auto text-sm leading-relaxed">
              SkyOps requires a connection to a Kubernetes cluster to continuously monitor workload health, discover resources, and detect incidents in real time.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
            <button
              onClick={onOpenConnectModal}
              className="px-5 py-2.5 rounded-lg font-semibold text-sm bg-cyan-600 hover:bg-cyan-500 text-white shadow-lg shadow-cyan-950/50 flex items-center space-x-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Connect K8s Cluster / Agent</span>
            </button>
            <button
              onClick={() => onTriggerTestFailure('broken_deployment')}
              className="px-5 py-2.5 rounded-lg font-semibold text-sm bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 flex items-center space-x-2 transition cursor-pointer"
            >
              <Terminal className="w-4 h-4 text-amber-400" />
              <span>Launch Demo Cluster & Failure Test</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Calculate Node Health
  const readyNodesCount = nodes.filter((n) => n.status === 'Ready').length;
  const nodeHealthPct = nodes.length > 0 ? Math.round((readyNodesCount / nodes.length) * 100) : 100;

  // Calculate Workload Health
  const runningPodsCount = pods.filter((p) => p.phase === 'Running').length;
  const podHealthPct = pods.length > 0 ? Math.round((runningPodsCount / pods.length) * 100) : 100;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      {/* Top Banner Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-900/80 p-5 rounded-xl border border-slate-800">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-xl font-bold text-white tracking-wide">{cluster.name}</h1>
            <span className="px-2 py-0.5 text-xs font-mono rounded bg-slate-800 text-slate-300 border border-slate-700">
              {cluster.version}
            </span>
            <span
              className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                activeIncidents.length === 0
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                  : 'bg-rose-950 text-rose-300 border border-rose-800'
              }`}
            >
              {activeIncidents.length === 0 ? 'HEALTHY' : `${activeIncidents.length} INCIDENTS DETECTED`}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Agent Version: <span className="text-slate-300 font-mono">{cluster.agentVersion}</span> • Last Heartbeat: {new Date(cluster.lastHeartbeat).toLocaleTimeString()}
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => onTriggerTestFailure('broken_deployment')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-950 hover:bg-amber-900 text-amber-300 border border-amber-800/80 transition flex items-center space-x-2 cursor-pointer shadow-sm"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Simulate K8s Failure</span>
          </button>
          <button
            onClick={() => onNavigateTab('incidents')}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition flex items-center space-x-2 cursor-pointer"
          >
            <span>Investigate Incidents</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      </div>

      {/* Top Level Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {[
          { label: 'Clusters', value: '1', icon: Server, tab: 'clusters', color: 'text-cyan-400' },
          { label: 'Nodes', value: nodes.length, icon: Cpu, tab: 'nodes', color: 'text-blue-400' },
          { label: 'Pods', value: pods.length, icon: Box, tab: 'pods', color: 'text-indigo-400' },
          { label: 'Namespaces', value: cluster.namespaceCount || 3, icon: FolderGit2, tab: 'namespaces', color: 'text-teal-400' },
          { label: 'Deployments', value: deployments.length, icon: Layers, tab: 'workloads', color: 'text-sky-400' },
          { label: 'Services', value: services.length, icon: Network, tab: 'services', color: 'text-emerald-400' },
          {
            label: 'Active Incidents',
            value: activeIncidents.length,
            icon: AlertOctagon,
            tab: 'incidents',
            color: activeIncidents.length > 0 ? 'text-rose-400 font-bold' : 'text-slate-400',
            bg: activeIncidents.length > 0 ? 'bg-rose-950/40 border-rose-800/60' : undefined,
          },
        ].map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={idx}
              onClick={() => onNavigateTab(card.tab)}
              className={`p-3.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition cursor-pointer space-y-2 ${
                card.bg || ''
              }`}
            >
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-medium tracking-tight">{card.label}</span>
                <Icon className={`w-4 h-4 ${card.color}`} />
              </div>
              <div className={`text-2xl font-black ${card.color}`}>{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Health Gauge Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Cluster Health */}
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Cluster Status</span>
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-extrabold text-white">
              {activeIncidents.length === 0 ? '100%' : `${100 - activeIncidents.length * 15}%`}
            </span>
            <span className="text-xs text-slate-400">Operational Health</span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                activeIncidents.length === 0 ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
              style={{ width: `${Math.max(10, 100 - activeIncidents.length * 15)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400">
            {activeIncidents.length === 0
              ? 'All cluster resources passing operational checks.'
              : `${activeIncidents.length} active operational incidents detected.`}
          </p>
        </div>

        {/* Node Health */}
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Node Readiness</span>
            <Cpu className="w-4 h-4 text-blue-400" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-extrabold text-white">{nodeHealthPct}%</span>
            <span className="text-xs text-slate-400">({readyNodesCount}/{nodes.length} Ready)</span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-500"
              style={{ width: `${nodeHealthPct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400">
            {readyNodesCount === nodes.length
              ? 'All cluster nodes are in Ready status.'
              : `${nodes.length - readyNodesCount} nodes reporting pressure or NotReady.`}
          </p>
        </div>

        {/* Workload Health */}
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Workload Readiness</span>
            <Box className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-extrabold text-white">{podHealthPct}%</span>
            <span className="text-xs text-slate-400">({runningPodsCount}/{pods.length} Running)</span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-500 transition-all duration-500"
              style={{ width: `${podHealthPct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400">
            {runningPodsCount === pods.length
              ? 'All workload pods running cleanly.'
              : `${pods.length - runningPodsCount} pods in Pending, ImagePullBackOff, or CrashLoopBackOff.`}
          </p>
        </div>
      </div>

      {/* Main Grid: Recent Incidents & Recent Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Operational Incidents */}
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <AlertOctagon className="w-4 h-4 text-rose-400" />
              <h3 className="text-sm font-bold text-white">Active Operational Incidents</h3>
            </div>
            <button
              onClick={() => onNavigateTab('incidents')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer"
            >
              View All ({incidents.length}) →
            </button>
          </div>

          {activeIncidents.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-200">No Active Incidents</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                SkyOps Incident Engine is actively watching Kubernetes events. No failure conditions detected.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeIncidents.slice(0, 4).map((inc) => (
                <div
                  key={inc.incident_id}
                  onClick={() => onOpenIncidentDetail(inc)}
                  className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 transition cursor-pointer space-y-2 group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="text-[11px] font-mono text-slate-400 font-bold">{inc.incident_id}</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                          inc.severity === 'CRITICAL'
                            ? 'bg-rose-950 text-rose-300 border border-rose-800'
                            : 'bg-amber-950 text-amber-300 border border-amber-800'
                        }`}
                      >
                        {inc.severity}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {new Date(inc.detected_at).toLocaleTimeString()}
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-slate-100 group-hover:text-cyan-300 transition">
                    {inc.title}
                  </h4>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      Namespace: <span className="text-slate-200 font-medium">{inc.namespace}</span>
                    </span>
                    <span>
                      Resource: <span className="text-slate-200 font-mono">{inc.resource_kind}/{inc.resource_name}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Kubernetes Events */}
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center space-x-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">Kubernetes Cluster Events</h3>
            </div>
            <button
              onClick={() => onNavigateTab('events')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer"
            >
              Event Log ({events.length}) →
            </button>
          </div>

          {events.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              No Kubernetes events logged yet.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {events.slice(0, 6).map((ev, idx) => (
                <div
                  key={ev.uid || idx}
                  className="p-2.5 rounded-lg bg-slate-950 border border-slate-800/80 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span
                        className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${
                          ev.type === 'Warning'
                            ? 'bg-rose-950 text-rose-300 border border-rose-800'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {ev.type}
                      </span>
                      <span className="font-semibold text-slate-200">{ev.reason}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {new Date(ev.lastTimestamp).toLocaleTimeString()}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 font-mono truncate">{ev.message}</p>
                  <div className="text-[10px] text-slate-500">
                    Object: <span className="text-slate-400 font-mono">{ev.involvedObject.kind}/{ev.involvedObject.name}</span> ({ev.namespace})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
