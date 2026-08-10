import React from 'react';
import { Cluster, K8sNode, K8sPod, K8sDeployment, K8sService } from '../types';
import { Server, Cpu, Shield, Activity, Plus, Trash2, CheckCircle2, Clock, Layers } from 'lucide-react';

interface ClustersViewProps {
  clusters: Cluster[];
  selectedClusterId: string;
  onSelectCluster: (id: string) => void;
  nodes: K8sNode[];
  pods: K8sPod[];
  deployments: K8sDeployment[];
  services: K8sService[];
  onOpenConnectModal: () => void;
  onDeleteCluster: (id: string) => void;
}

export const ClustersView: React.FC<ClustersViewProps> = ({
  clusters,
  selectedClusterId,
  onSelectCluster,
  nodes,
  pods,
  deployments,
  services,
  onOpenConnectModal,
  onDeleteCluster,
}) => {
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
            <Server className="w-5 h-5 text-cyan-400" />
            <span>Kubernetes Clusters</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Connected SkyOps Agents and monitored Kubernetes clusters
          </p>
        </div>

        <button
          onClick={onOpenConnectModal}
          className="px-4 py-2 rounded-lg font-semibold text-xs bg-cyan-600 hover:bg-cyan-500 text-white shadow-sm shadow-cyan-900/40 flex items-center space-x-2 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Register New Cluster</span>
        </button>
      </div>

      {/* Clusters List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {clusters.map((c) => {
          const isSelected = c.id === selectedClusterId;
          return (
            <div
              key={c.id}
              onClick={() => onSelectCluster(c.id)}
              className={`p-5 rounded-xl bg-slate-900 border transition cursor-pointer space-y-4 ${
                isSelected
                  ? 'border-cyan-500 shadow-md shadow-cyan-950/40 ring-1 ring-cyan-500/50'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <h3 className="text-base font-bold text-white">{c.name}</h3>
                    <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-slate-800 text-slate-300 border border-slate-700">
                      {c.version}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 font-mono">Cluster ID: {c.id}</p>
                </div>

                <div className="flex items-center space-x-2">
                  <span
                    className={`px-2.5 py-1 text-xs font-bold rounded-full flex items-center space-x-1.5 ${
                      c.status === 'online'
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                        : 'bg-rose-950 text-rose-300 border border-rose-800'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>{c.status.toUpperCase()}</span>
                  </span>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Are you sure you want to disconnect cluster ${c.name}?`)) {
                        onDeleteCluster(c.id);
                      }
                    }}
                    className="p-1.5 rounded bg-slate-800 hover:bg-rose-900/50 text-slate-400 hover:text-rose-300 transition"
                    title="Remove Cluster"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-slate-950 border border-slate-800/80 text-center text-xs">
                <div>
                  <div className="text-[10px] text-slate-400">Nodes</div>
                  <div className="text-base font-bold text-cyan-400">{c.nodeCount}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Pods</div>
                  <div className="text-base font-bold text-indigo-400">{c.podCount}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Namespaces</div>
                  <div className="text-base font-bold text-teal-400">{c.namespaceCount}</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <div className="flex items-center space-x-1.5">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Agent Version: <strong className="text-slate-200">{c.agentVersion}</strong></span>
                </div>
                <div className="flex items-center space-x-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Heartbeat: {new Date(c.lastHeartbeat).toLocaleTimeString()}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Nodes Summary Table */}
      <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center space-x-2">
          <Cpu className="w-4 h-4 text-blue-400" />
          <span>Nodes Summary</span>
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="p-3">Node Name</th>
                <th className="p-3">Status</th>
                <th className="p-3">Roles</th>
                <th className="p-3">Internal IP</th>
                <th className="p-3">CPU / Memory</th>
                <th className="p-3">Kubelet Version</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-200 font-mono">
              {nodes.map((n) => (
                <tr key={n.name} className="hover:bg-slate-800/40 transition">
                  <td className="p-3 font-semibold text-slate-100">{n.name}</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        n.status === 'Ready'
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-rose-950 text-rose-300 border border-rose-800'
                      }`}
                    >
                      {n.status}
                    </span>
                  </td>
                  <td className="p-3 text-slate-300">{n.roles.join(', ') || 'worker'}</td>
                  <td className="p-3 text-slate-300">{n.internalIP}</td>
                  <td className="p-3 text-slate-300">{n.cpuCapacity} CPU / {n.memoryCapacity}</td>
                  <td className="p-3 text-slate-400">{n.kubeletVersion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
