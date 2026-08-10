import React from 'react';
import { K8sDeployment, Incident } from '../types';
import { Layers, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';

interface WorkloadsViewProps {
  deployments: K8sDeployment[];
  incidents: Incident[];
}

export const WorkloadsView: React.FC<WorkloadsViewProps> = ({ deployments, incidents }) => {
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      <div className="pb-4 border-b border-slate-800">
        <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
          <Layers className="w-5 h-5 text-sky-400" />
          <span>Workloads & Deployments ({deployments.length})</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Kubernetes Workload Rollouts, Replicas Mismatch, and Container Deployment Controller states
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl bg-slate-900 border border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase text-[10px] tracking-wider font-semibold">
            <tr>
              <th className="p-3.5">Deployment</th>
              <th className="p-3.5">Namespace</th>
              <th className="p-3.5">Replicas (Ready / Desired)</th>
              <th className="p-3.5">Available</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Images</th>
              <th className="p-3.5">Age</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono text-slate-200">
            {deployments.map((dep) => {
              const isHealthy = dep.readyReplicas === dep.desiredReplicas && dep.availableReplicas > 0;
              const depIncident = incidents.find(
                (i) =>
                  i.namespace === dep.namespace &&
                  i.resource_name === dep.name &&
                  i.status !== 'RESOLVED'
              );

              return (
                <tr key={dep.uid} className="hover:bg-slate-800/40 transition">
                  <td className="p-3.5 font-bold text-slate-100">
                    <div>{dep.name}</div>
                    {depIncident && (
                      <span className="text-[10px] text-rose-400 font-semibold flex items-center space-x-1 mt-0.5">
                        <AlertTriangle className="w-3 h-3 text-rose-400" />
                        <span>{depIncident.category}</span>
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-slate-400">{dep.namespace}</td>
                  <td className="p-3.5">
                    <span
                      className={`font-bold ${
                        isHealthy ? 'text-emerald-400' : 'text-rose-400 font-black'
                      }`}
                    >
                      {dep.readyReplicas} / {dep.desiredReplicas} ready
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-300">{dep.availableReplicas}</td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        isHealthy
                          ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                          : 'bg-rose-950 text-rose-300 border border-rose-800'
                      }`}
                    >
                      {isHealthy ? 'Available' : 'Degraded'}
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-400 max-w-xs truncate" title={dep.images.join(', ')}>
                    {dep.images.join(', ')}
                  </td>
                  <td className="p-3.5 text-slate-500 text-[11px]">
                    {new Date(dep.creationTimestamp).toLocaleDateString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
