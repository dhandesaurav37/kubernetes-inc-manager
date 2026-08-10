import React, { useState } from 'react';
import { K8sNode, K8sPod, K8sEvent, Incident } from '../types';
import { Cpu, Activity, AlertTriangle, CheckCircle2, Box, X, Server, Layers } from 'lucide-react';

interface NodesViewProps {
  nodes: K8sNode[];
  pods: K8sPod[];
  events: K8sEvent[];
  incidents: Incident[];
}

export const NodesView: React.FC<NodesViewProps> = ({ nodes, pods, events, incidents }) => {
  const [selectedNode, setSelectedNode] = useState<K8sNode | null>(null);

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      <div className="pb-4 border-b border-slate-800">
        <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
          <Cpu className="w-5 h-5 text-blue-400" />
          <span>Kubernetes Nodes ({nodes.length})</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Cluster physical & virtual node infrastructure, conditions, capacity and allocations
        </p>
      </div>

      {/* Nodes Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {nodes.map((node) => {
          const nodePods = pods.filter((p) => p.nodeName === node.name);
          const nodeIncidents = incidents.filter(
            (i) => i.resource_kind === 'Node' && i.resource_name === node.name && i.status !== 'RESOLVED'
          );

          return (
            <div
              key={node.name}
              onClick={() => setSelectedNode(node)}
              className="p-5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition cursor-pointer space-y-4 group"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white group-hover:text-cyan-300 transition font-mono">
                    {node.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Role: {node.roles.join(', ') || 'worker'}
                  </p>
                </div>

                <span
                  className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                    node.status === 'Ready'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : 'bg-rose-950 text-rose-300 border border-rose-800'
                  }`}
                >
                  {node.status}
                </span>
              </div>

              {/* Node Metrics */}
              <div className="grid grid-cols-2 gap-2 text-xs font-mono p-3 rounded-lg bg-slate-950 border border-slate-800/80">
                <div>
                  <span className="text-[10px] text-slate-400 block">CPU Capacity</span>
                  <span className="font-bold text-slate-200">{node.cpuCapacity} Cores</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Memory Capacity</span>
                  <span className="font-bold text-slate-200">{node.memoryCapacity}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Internal IP</span>
                  <span className="text-slate-300">{node.internalIP}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Pods Running</span>
                  <span className="font-bold text-cyan-400">{nodePods.length} pods</span>
                </div>
              </div>

              {/* Conditions Summary */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {node.conditions.map((cond, idx) => (
                  <span
                    key={idx}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded ${
                      cond.type === 'Ready' && cond.status === 'True'
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-900'
                        : cond.status === 'True'
                        ? 'bg-amber-950 text-amber-300 border border-amber-900'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {cond.type}: {cond.status}
                  </span>
                ))}
              </div>

              {nodeIncidents.length > 0 && (
                <div className="flex items-center space-x-1.5 text-xs text-rose-400 font-semibold pt-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                  <span>{nodeIncidents.length} active node incident(s)</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Node Detail Modal */}
      {selectedNode && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full p-6 space-y-6 shadow-2xl relative my-8">
            <button
              onClick={() => setSelectedNode(null)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <div className="flex items-center space-x-3">
                <h2 className="text-xl font-bold text-white font-mono">{selectedNode.name}</h2>
                <span
                  className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                    selectedNode.status === 'Ready'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : 'bg-rose-950 text-rose-300 border border-rose-800'
                  }`}
                >
                  {selectedNode.status}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                IP: <span className="text-slate-200 font-mono">{selectedNode.internalIP}</span> • Container Runtime:{' '}
                <span className="text-slate-200 font-mono">{selectedNode.containerRuntime}</span> • OS:{' '}
                <span className="text-slate-200 font-mono">{selectedNode.osImage}</span>
              </p>
            </div>

            {/* Conditions Section */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Node Conditions</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {selectedNode.conditions.map((cond, idx) => (
                  <div key={idx} className="p-2.5 rounded bg-slate-900 border border-slate-800 flex justify-between">
                    <span className="font-semibold text-slate-300">{cond.type}</span>
                    <span
                      className={`font-mono font-bold ${
                        cond.type === 'Ready' && cond.status === 'True'
                          ? 'text-emerald-400'
                          : cond.status === 'True'
                          ? 'text-amber-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {cond.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pods Running on this Node */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Pods Scheduled on {selectedNode.name}
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {pods
                  .filter((p) => p.nodeName === selectedNode.name)
                  .map((p) => (
                    <div
                      key={p.uid}
                      className="p-2.5 rounded bg-slate-900 border border-slate-800 flex items-center justify-between text-xs font-mono"
                    >
                      <div>
                        <span className="text-slate-200 font-semibold">{p.name}</span>
                        <span className="text-slate-500 ml-2">({p.namespace})</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] rounded font-bold ${
                          p.phase === 'Running' ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'
                        }`}
                      >
                        {p.phase}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
