import React from 'react';
import { K8sNamespace, K8sPod } from '../types';
import { FolderGit2, Box } from 'lucide-react';

interface NamespacesViewProps {
  namespaces: K8sNamespace[];
  pods: K8sPod[];
}

export const NamespacesView: React.FC<NamespacesViewProps> = ({ namespaces, pods }) => {
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto text-slate-100">
      <div className="pb-4 border-b border-slate-800">
        <h1 className="text-xl font-bold text-white tracking-wide flex items-center space-x-2">
          <FolderGit2 className="w-5 h-5 text-teal-400" />
          <span>Kubernetes Namespaces ({namespaces.length})</span>
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Logical resource isolation boundaries across the Kubernetes cluster
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {namespaces.map((ns) => {
          const nsPods = pods.filter((p) => p.namespace === ns.name);

          return (
            <div
              key={ns.name}
              className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white font-mono">{ns.name}</h3>
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800">
                  {ns.status}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">Total Pods:</span>
                <span className="text-lg font-bold text-cyan-400">{nsPods.length}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
