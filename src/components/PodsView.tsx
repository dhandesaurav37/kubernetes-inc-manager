import React, { useState } from 'react';
import { K8sPod, K8sEvent, Incident } from '../types';
import { Box, Search, Filter, AlertTriangle, X, Terminal, FileText, CheckCircle2 } from 'lucide-react';

interface PodsViewProps {
  pods: K8sPod[];
  events: K8sEvent[];
  incidents: Incident[];
  onOpenIncidentDetail: (inc: Incident) => void;
}

export const PodsView: React.FC<PodsViewProps> = ({ pods, events, incidents, onOpenIncidentDetail }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [namespaceFilter, setNamespaceFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedPod, setSelectedPod] = useState<K8sPod | null>(null);

  // Get unique namespaces
  const namespaces = Array.from(new Set(pods.map((p) => p.namespace)));

  // Filter pods
  const filteredPods = pods.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.namespace.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.images.some((img) => img.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesNamespace = namespaceFilter === 'ALL' || p.namespace === namespaceFilter;
    const matchesStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'Running'
        ? p.phase === 'Running'
        : p.phase !== 'Running';

    return matchesSearch && matchesNamespace && matchesStatus;
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
            <Box className="w-5 h-5 text-indigo-400" />
            <span>Kubernetes Pods ({pods.length})</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time Pod container execution states, restart counters, and scheduling status
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search pod name, image..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-slate-900 border border-slate-800 text-xs rounded-lg pl-9 pr-3 py-2 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-48 sm:w-60"
            />
          </div>

          <select
            value={namespaceFilter}
            onChange={(e) => setNamespaceFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 text-xs rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500 cursor-pointer"
          >
            <option value="ALL">All Namespaces</option>
            {namespaces.map((ns) => (
              <option key={ns} value={ns}>
                {ns}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 text-xs rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-cyan-500 cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="Running">Running Only</option>
            <option value="Failing">Failed / Pending / Crashed</option>
          </select>
        </div>
      </div>

      {/* Pods Table */}
      <div className="overflow-x-auto rounded-xl bg-slate-900 border border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase text-[10px] tracking-wider font-semibold">
            <tr>
              <th className="p-3.5">Namespace</th>
              <th className="p-3.5">Pod Name</th>
              <th className="p-3.5">Phase / Status</th>
              <th className="p-3.5">Ready Containers</th>
              <th className="p-3.5">Restarts</th>
              <th className="p-3.5">Node</th>
              <th className="p-3.5">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono text-slate-200">
            {filteredPods.map((pod) => {
              const podIncident = incidents.find(
                (i) => i.namespace === pod.namespace && i.resource_name === pod.name && i.status !== 'RESOLVED'
              );

              return (
                <tr
                  key={pod.uid}
                  onClick={() => setSelectedPod(pod)}
                  className="hover:bg-slate-800/40 transition cursor-pointer"
                >
                  <td className="p-3.5 text-slate-400 font-sans">{pod.namespace}</td>
                  <td className="p-3.5 font-bold text-slate-100">
                    <div>{pod.name}</div>
                    {podIncident && (
                      <span className="text-[10px] text-rose-400 font-semibold flex items-center space-x-1 mt-0.5">
                        <AlertTriangle className="w-3 h-3 text-rose-400" />
                        <span>{podIncident.category}</span>
                      </span>
                    )}
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        pod.phase === 'Running' && pod.readyContainers === pod.totalContainers
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-rose-950 text-rose-300 border border-rose-800'
                      }`}
                    >
                      {pod.containerStatuses?.[0]?.stateReason || pod.phase}
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-300">
                    {pod.readyContainers} / {pod.totalContainers}
                  </td>
                  <td
                    className={`p-3.5 font-bold ${
                      pod.restartCount > 3 ? 'text-amber-400' : 'text-slate-300'
                    }`}
                  >
                    {pod.restartCount}
                  </td>
                  <td className="p-3.5 text-slate-400">{pod.nodeName || 'Unassigned'}</td>
                  <td className="p-3.5 text-slate-500 text-[11px]">
                    {new Date(pod.creationTimestamp).toLocaleTimeString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pod Detail Modal */}
      {selectedPod && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-4xl w-full p-6 space-y-6 shadow-2xl relative my-8">
            <button
              onClick={() => setSelectedPod(null)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <div className="flex items-center space-x-3">
                <h2 className="text-xl font-bold text-white font-mono">{selectedPod.name}</h2>
                <span
                  className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                    selectedPod.phase === 'Running'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : 'bg-rose-950 text-rose-300 border border-rose-800'
                  }`}
                >
                  {selectedPod.phase}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Namespace: <span className="text-slate-200 font-mono">{selectedPod.namespace}</span> • Node:{' '}
                <span className="text-slate-200 font-mono">{selectedPod.nodeName}</span> • Pod IP:{' '}
                <span className="text-slate-200 font-mono">{selectedPod.podIP || 'Pending'}</span>
              </p>
            </div>

            {/* Containers Table */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Containers & Status</h3>
              <div className="space-y-2 text-xs font-mono">
                {selectedPod.containerStatuses?.map((cs, idx) => (
                  <div key={idx} className="p-3 rounded bg-slate-900 border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-100">{cs.name}</span>
                      <span
                        className={`px-2 py-0.5 text-[10px] rounded font-bold ${
                          cs.ready ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'
                        }`}
                      >
                        {cs.stateReason || cs.state}
                      </span>
                    </div>
                    <p className="text-slate-400 text-[11px]">Image: {cs.image}</p>
                    <p className="text-slate-400 text-[11px]">Restarts: {cs.restartCount}</p>
                    {cs.stateMessage && (
                      <p className="text-rose-300 text-[11px] bg-rose-950/60 p-2 rounded mt-1 border border-rose-900/50">
                        {cs.stateMessage}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Related Events */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">Kubernetes Events for this Pod</h3>
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1 text-xs">
                {events
                  .filter((e) => e.namespace === selectedPod.namespace && e.involvedObject.name === selectedPod.name)
                  .map((e, idx) => (
                    <div key={idx} className="p-2 rounded bg-slate-900 border border-slate-800 text-[11px] font-mono">
                      <span className="font-bold text-slate-200">{e.reason}:</span> {e.message}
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
