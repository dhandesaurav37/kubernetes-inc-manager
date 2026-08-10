import React, { useState } from 'react';
import { X, Copy, Check, Terminal, Shield, Upload, FileCode } from 'lucide-react';
import { ApiService } from '../lib/api';

interface ConnectClusterModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export const ConnectClusterModal: React.FC<ConnectClusterModalProps> = ({ onClose, onSuccess }) => {
  const [activeTab, setActiveTab] = useState<'agent' | 'kubeconfig'>('agent');
  const [clusterName, setClusterName] = useState('production-us-east');
  const [installInfo, setInstallInfo] = useState<any>(null);
  const [kubeconfigText, setKubeconfigText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const handleRegisterAgent = async () => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await ApiService.registerCluster(clusterName);
      setInstallInfo(res.installInstructions);
    } catch (e: any) {
      setErrorMsg(e.message || 'Failed to generate agent registration token');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConnectKubeconfig = async () => {
    if (!kubeconfigText.trim()) {
      setErrorMsg('Please paste a valid Kubeconfig YAML.');
      return;
    }
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await ApiService.connectKubeconfig(kubeconfigText, clusterName);
      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setErrorMsg(res.message || 'Failed to connect to cluster using provided kubeconfig.');
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Failed to parse or connect with Kubeconfig.');
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-6 shadow-2xl relative my-8 text-slate-100">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white flex items-center space-x-2">
            <Shield className="w-5 h-5 text-cyan-400" />
            <span>Connect Kubernetes Cluster</span>
          </h2>
          <p className="text-xs text-slate-400">
            Install the SkyOps Agent inside your cluster or connect directly via Kubeconfig.
          </p>
        </div>

        {/* Mode Selector */}
        <div className="flex items-center space-x-2 border-b border-slate-800 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('agent')}
            className={`pb-2.5 px-3 border-b-2 transition cursor-pointer ${
              activeTab === 'agent'
                ? 'border-cyan-500 text-cyan-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Option 1: Deploy SkyOps Agent (Recommended)
          </button>
          <button
            onClick={() => setActiveTab('kubeconfig')}
            className={`pb-2.5 px-3 border-b-2 transition cursor-pointer ${
              activeTab === 'kubeconfig'
                ? 'border-cyan-500 text-cyan-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Option 2: Direct Kubeconfig Upload
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-950/80 border border-rose-800 text-rose-300 text-xs">
            {errorMsg}
          </div>
        )}

        {activeTab === 'agent' ? (
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Cluster Name:</label>
              <input
                type="text"
                value={clusterName}
                onChange={(e) => setClusterName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {!installInfo ? (
              <button
                onClick={handleRegisterAgent}
                disabled={isLoading}
                className="w-full py-2.5 rounded-lg font-bold text-xs bg-cyan-600 hover:bg-cyan-500 text-white shadow-md transition cursor-pointer disabled:opacity-50"
              >
                {isLoading ? 'Generating Agent Manifests...' : 'Generate Agent Manifest & Token'}
              </button>
            ) : (
              <div className="space-y-4 pt-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between font-semibold text-slate-300">
                    <span>1. Install via kubectl (Recommended):</span>
                    <button
                      onClick={() => copyToClipboard('kubectl', installInfo.kubectlCommand)}
                      className="text-cyan-400 hover:text-cyan-300 font-mono text-[11px] flex items-center space-x-1 cursor-pointer"
                    >
                      {copiedKey === 'kubectl' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'kubectl' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-emerald-400 whitespace-pre-wrap break-all">
                    {installInfo.kubectlCommand}
                  </pre>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between font-semibold text-slate-300">
                    <span>2. Install via Helm Chart:</span>
                    <button
                      onClick={() => copyToClipboard('helm', installInfo.helmCommand)}
                      className="text-cyan-400 hover:text-cyan-300 font-mono text-[11px] flex items-center space-x-1 cursor-pointer"
                    >
                      {copiedKey === 'helm' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'helm' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-sky-400 whitespace-pre-wrap break-all">
                    {installInfo.helmCommand}
                  </pre>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="text-slate-300 font-medium">Paste Kubeconfig Content (YAML):</label>
              <textarea
                rows={8}
                value={kubeconfigText}
                onChange={(e) => setKubeconfigText(e.target.value)}
                placeholder="apiVersion: v1&#10;clusters:&#10;..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 font-mono text-[11px] text-slate-200 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <button
              onClick={handleConnectKubeconfig}
              disabled={isLoading}
              className="w-full py-2.5 rounded-lg font-bold text-xs bg-cyan-600 hover:bg-cyan-500 text-white shadow-md transition cursor-pointer disabled:opacity-50"
            >
              {isLoading ? 'Connecting Cluster...' : 'Verify & Connect Cluster'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
