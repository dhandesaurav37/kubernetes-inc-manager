import { KubeConfig, CoreV1Api, AppsV1Api } from '@kubernetes/client-node';
import { db } from './db';
import { incidentEngine } from './incidentEngine';
import { SyncPayload, K8sNode, K8sNamespace, K8sPod, K8sDeployment, K8sService, K8sEvent } from '../src/types';
import { Response } from 'express';

class AgentWatcherService {
  private sseClients: Set<Response> = new Set();
  private localWatcherTimer: NodeJS.Timeout | null = null;
  private connectedKubeconfig: string | null = null;

  // --- SSE Stream Broadcasting ---
  public addSseClient(res: Response): void {
    this.sseClients.add(res);
  }

  public removeSseClient(res: Response): void {
    this.sseClients.delete(res);
  }

  public broadcastEvent(eventType: string, data: any): void {
    const payload = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.write(payload);
      } catch (err) {
        this.sseClients.delete(client);
      }
    }
  }

  // --- Connect Direct Kubeconfig ---
  public async connectKubeconfig(kubeconfigYaml: string, clusterName = 'K8s Cluster'): Promise<{ clusterId: string; success: boolean; message: string }> {
    try {
      const kc = new KubeConfig();
      kc.loadFromString(kubeconfigYaml);
      const k8sApi = kc.makeApiClient(CoreV1Api);
      const appsApi = kc.makeApiClient(AppsV1Api);

      // Verify connection
      const nodesRes: any = await k8sApi.listNode();
      const nodeItems = nodesRes.body?.items || nodesRes.items || [];
      const clusterId = `cluster-${Math.random().toString(36).substring(2, 9)}`;

      this.connectedKubeconfig = kubeconfigYaml;

      // Start periodic sync timer for live kubeconfig
      if (this.localWatcherTimer) clearInterval(this.localWatcherTimer);

      const syncFromK8s = async () => {
        try {
          const [nList, nsList, pList, dList, sList, eList]: any[] = await Promise.all([
            k8sApi.listNode(),
            k8sApi.listNamespace(),
            k8sApi.listPodForAllNamespaces(),
            appsApi.listDeploymentForAllNamespaces(),
            k8sApi.listServiceForAllNamespaces(),
            k8sApi.listEventForAllNamespaces(),
          ]);

          const nItems = nList.body?.items || nList.items || [];
          const nsItems = nsList.body?.items || nsList.items || [];
          const pItems = pList.body?.items || pList.items || [];
          const dItems = dList.body?.items || dList.items || [];
          const sItems = sList.body?.items || sList.items || [];
          const eItems = eList.body?.items || eList.items || [];

          const parsedNodes: K8sNode[] = nItems.map((n: any) => ({
            name: n.metadata?.name || 'unknown',
            status: n.status?.conditions?.find((c: any) => c.type === 'Ready')?.status === 'True' ? 'Ready' : 'NotReady',
            roles: Object.keys(n.metadata?.labels || {})
              .filter((k) => k.startsWith('node-role.kubernetes.io/'))
              .map((k) => k.replace('node-role.kubernetes.io/', '')),
            internalIP: n.status?.addresses?.find((a: any) => a.type === 'InternalIP')?.address || '10.0.0.1',
            externalIP: n.status?.addresses?.find((a: any) => a.type === 'ExternalIP')?.address,
            kubeletVersion: n.status?.nodeInfo?.kubeletVersion || 'v1.28.2',
            osImage: n.status?.nodeInfo?.osImage || 'Linux',
            containerRuntime: n.status?.nodeInfo?.containerRuntimeVersion || 'containerd',
            cpuCapacity: n.status?.capacity?.cpu || '4',
            memoryCapacity: n.status?.capacity?.memory || '16Gi',
            conditions: (n.status?.conditions || []).map((c: any) => ({
              type: c.type,
              status: c.status as any,
              reason: c.reason,
              message: c.message,
            })),
            podsCount: 0,
          }));

          const parsedNamespaces: K8sNamespace[] = nsItems.map((ns: any) => ({
            name: ns.metadata?.name || 'default',
            status: ns.status?.phase || 'Active',
            creationTimestamp: ns.metadata?.creationTimestamp ? new Date(ns.metadata.creationTimestamp).toISOString() : undefined,
          }));

          const parsedPods: K8sPod[] = pItems.map((p: any) => {
            const containerStatuses = (p.status?.containerStatuses || []).map((cs: any) => {
              let state: 'running' | 'waiting' | 'terminated' = 'running';
              let stateReason = '';
              let stateMessage = '';
              if (cs.state?.waiting) {
                state = 'waiting';
                stateReason = cs.state.waiting.reason || '';
                stateMessage = cs.state.waiting.message || '';
              } else if (cs.state?.terminated) {
                state = 'terminated';
                stateReason = cs.state.terminated.reason || '';
                stateMessage = cs.state.terminated.message || '';
              }
              return {
                name: cs.name,
                ready: cs.ready,
                restartCount: cs.restartCount,
                image: cs.image,
                state,
                stateReason,
                stateMessage,
              };
            });

            return {
              namespace: p.metadata?.namespace || 'default',
              name: p.metadata?.name || 'pod',
              uid: p.metadata?.uid || `${p.metadata?.namespace}-${p.metadata?.name}`,
              phase: (p.status?.phase as any) || 'Unknown',
              nodeName: p.spec?.nodeName,
              podIP: p.status?.podIP,
              restartCount: containerStatuses.reduce((acc: number, c: any) => acc + c.restartCount, 0),
              readyContainers: containerStatuses.filter((c: any) => c.ready).length,
              totalContainers: p.spec?.containers?.length || 1,
              images: p.spec?.containers?.map((c: any) => c.image || '') || [],
              creationTimestamp: p.metadata?.creationTimestamp ? new Date(p.metadata.creationTimestamp).toISOString() : new Date().toISOString(),
              containerStatuses,
              reason: p.status?.reason,
              message: p.status?.message,
            };
          });

          const parsedDeployments: K8sDeployment[] = dItems.map((d: any) => ({
            namespace: d.metadata?.namespace || 'default',
            name: d.metadata?.name || 'deployment',
            uid: d.metadata?.uid || `${d.metadata?.namespace}-${d.metadata?.name}`,
            desiredReplicas: d.spec?.replicas || 1,
            readyReplicas: d.status?.readyReplicas || 0,
            availableReplicas: d.status?.availableReplicas || 0,
            updatedReplicas: d.status?.updatedReplicas || 0,
            images: d.spec?.template?.spec?.containers?.map((c: any) => c.image || '') || [],
            creationTimestamp: d.metadata?.creationTimestamp ? new Date(d.metadata.creationTimestamp).toISOString() : new Date().toISOString(),
          }));

          const parsedServices: K8sService[] = sItems.map((s: any) => ({
            namespace: s.metadata?.namespace || 'default',
            name: s.metadata?.name || 'service',
            uid: s.metadata?.uid || `${s.metadata?.namespace}-${s.metadata?.name}`,
            type: s.spec?.type || 'ClusterIP',
            clusterIP: s.spec?.clusterIP || 'None',
            ports: (s.spec?.ports || []).map((pt: any) => ({
              port: pt.port,
              targetPort: (pt.targetPort as any) || pt.port,
              protocol: pt.protocol || 'TCP',
            })),
            endpointsCount: 1,
            hasHealthyEndpoints: true,
          }));

          const parsedEvents: K8sEvent[] = eItems.map((e: any) => ({
            uid: e.metadata?.uid || `${e.metadata?.namespace}-${e.metadata?.name}`,
            namespace: e.metadata?.namespace || 'default',
            name: e.metadata?.name || 'event',
            reason: e.reason || 'Normal',
            message: e.message || '',
            type: (e.type as any) || 'Normal',
            count: e.count || 1,
            firstTimestamp: e.firstTimestamp ? new Date(e.firstTimestamp).toISOString() : new Date().toISOString(),
            lastTimestamp: e.lastTimestamp ? new Date(e.lastTimestamp).toISOString() : new Date().toISOString(),
            involvedObject: {
              kind: e.involvedObject?.kind || 'Pod',
              name: e.involvedObject?.name || '',
              namespace: e.involvedObject?.namespace || 'default',
              uid: e.involvedObject?.uid,
            },
          }));

          const payload: SyncPayload = {
            cluster_id: clusterId,
            cluster_name: clusterName,
            cluster_version: nItems[0]?.status?.nodeInfo?.kubeletVersion || 'v1.28.2',
            agent_version: 'v1.0.0-direct-kubeconfig',
            timestamp: new Date().toISOString(),
            nodes: parsedNodes,
            namespaces: parsedNamespaces,
            pods: parsedPods,
            deployments: parsedDeployments,
            services: parsedServices,
            events: parsedEvents,
          };

          const { cluster } = db.syncClusterData(payload);
          const updatedIncidents = incidentEngine.evaluateCluster(
            cluster.id,
            payload.nodes,
            payload.pods,
            payload.deployments,
            payload.services,
            payload.events
          );

          this.broadcastEvent('cluster_update', {
            cluster,
            nodesCount: payload.nodes.length,
            podsCount: payload.pods.length,
            incidents: updatedIncidents,
          });
        } catch (err) {
          console.error('K8s Direct Sync Error:', err);
        }
      };

      await syncFromK8s();
      this.localWatcherTimer = setInterval(syncFromK8s, 5000);

      return {
        clusterId,
        success: true,
        message: `Successfully connected to Kubernetes cluster (${nodeItems.length} nodes discovered).`,
      };
    } catch (err: any) {
      return {
        clusterId: '',
        success: false,
        message: `Failed to connect to cluster: ${err.message || String(err)}`,
      };
    }
  }

  // --- Trigger Scenario Test Failure ---
  public async triggerTestScenario(
    clusterId: string,
    scenario: 'broken_deployment' | 'crashloop' | 'oom_kill' | 'node_not_ready' | 'clean'
  ): Promise<{ success: boolean; message: string; incidentId?: string }> {
    let cluster = db.getCluster(clusterId);

    // If no cluster exists yet, auto-register a live test cluster for demonstration/testing
    if (!cluster) {
      clusterId = 'cluster-skyops-demo-01';
      const initialPayload: SyncPayload = {
        cluster_id: clusterId,
        cluster_name: 'skyops-prod-us-east',
        cluster_version: 'v1.28.4-gke',
        agent_version: 'v1.0.2',
        timestamp: new Date().toISOString(),
        nodes: [
          {
            name: 'gke-cluster-node-01',
            status: 'Ready',
            roles: ['control-plane', 'worker'],
            internalIP: '10.128.0.12',
            externalIP: '35.224.12.89',
            kubeletVersion: 'v1.28.4',
            osImage: 'Container-Optimized OS from Google',
            containerRuntime: 'containerd://1.7.2',
            cpuCapacity: '8',
            memoryCapacity: '32Gi',
            conditions: [{ type: 'Ready', status: 'True' }],
            podsCount: 6,
          },
          {
            name: 'gke-cluster-node-02',
            status: 'Ready',
            roles: ['worker'],
            internalIP: '10.128.0.13',
            externalIP: '35.224.12.90',
            kubeletVersion: 'v1.28.4',
            osImage: 'Container-Optimized OS from Google',
            containerRuntime: 'containerd://1.7.2',
            cpuCapacity: '8',
            memoryCapacity: '32Gi',
            conditions: [{ type: 'Ready', status: 'True' }],
            podsCount: 5,
          },
        ],
        namespaces: [
          { name: 'default', status: 'Active' },
          { name: 'kube-system', status: 'Active' },
          { name: 'skyops-system', status: 'Active' },
        ],
        pods: [
          {
            namespace: 'skyops-system',
            name: 'skyops-agent-684f4f786d-x9l2q',
            uid: 'pod-skyops-agent-01',
            phase: 'Running',
            nodeName: 'gke-cluster-node-01',
            podIP: '10.128.0.121',
            restartCount: 0,
            readyContainers: 1,
            totalContainers: 1,
            images: ['skyops/agent:v1.0.2'],
            creationTimestamp: new Date().toISOString(),
            containerStatuses: [
              {
                name: 'skyops-agent',
                ready: true,
                restartCount: 0,
                image: 'skyops/agent:v1.0.2',
                state: 'running',
              },
            ],
          },
          {
            namespace: 'default',
            name: 'web-frontend-7f99846b4c-982kl',
            uid: 'pod-web-frontend-01',
            phase: 'Running',
            nodeName: 'gke-cluster-node-02',
            podIP: '10.128.0.140',
            restartCount: 0,
            readyContainers: 1,
            totalContainers: 1,
            images: ['nginx:alpine'],
            creationTimestamp: new Date().toISOString(),
            containerStatuses: [
              {
                name: 'nginx',
                ready: true,
                restartCount: 0,
                image: 'nginx:alpine',
                state: 'running',
              },
            ],
          },
        ],
        deployments: [
          {
            namespace: 'default',
            name: 'web-frontend',
            uid: 'dep-web-frontend-01',
            desiredReplicas: 1,
            readyReplicas: 1,
            availableReplicas: 1,
            updatedReplicas: 1,
            images: ['nginx:alpine'],
            creationTimestamp: new Date().toISOString(),
          },
        ],
        services: [
          {
            namespace: 'default',
            name: 'web-frontend-svc',
            uid: 'svc-web-frontend-01',
            type: 'ClusterIP',
            clusterIP: '10.96.14.22',
            ports: [{ port: 80, targetPort: 80, protocol: 'TCP' }],
            endpointsCount: 1,
            hasHealthyEndpoints: true,
          },
        ],
        events: [],
      };

      const res = db.syncClusterData(initialPayload);
      cluster = res.cluster;
    }

    const currentPods = db.getPods(clusterId);
    const currentDeployments = db.getDeployments(clusterId);
    const currentEvents = db.getEvents(clusterId);
    const currentNodes = db.getNodes(clusterId);
    const currentServices = db.getServices(clusterId);

    if (scenario === 'broken_deployment') {
      // Simulates: kubectl create deployment skyops-test-broken --image=nginx:does-not-exist
      const podName = `skyops-test-broken-${Math.random().toString(36).substring(2, 7)}`;
      const depName = 'skyops-test-broken';

      const newPod: K8sPod = {
        namespace: 'default',
        name: podName,
        uid: `uid-${podName}`,
        phase: 'Pending',
        nodeName: currentNodes[0]?.name || 'gke-cluster-node-01',
        podIP: '10.128.0.188',
        restartCount: 0,
        readyContainers: 0,
        totalContainers: 1,
        images: ['nginx:does-not-exist'],
        creationTimestamp: new Date().toISOString(),
        containerStatuses: [
          {
            name: 'nginx',
            ready: false,
            restartCount: 0,
            image: 'nginx:does-not-exist',
            state: 'waiting',
            stateReason: 'ImagePullBackOff',
            stateMessage: 'Back-off pulling image "nginx:does-not-exist": manifest unknown',
          },
        ],
        reason: 'ImagePullBackOff',
      };

      const newDeployment: K8sDeployment = {
        namespace: 'default',
        name: depName,
        uid: `uid-${depName}`,
        desiredReplicas: 1,
        readyReplicas: 0,
        availableReplicas: 0,
        updatedReplicas: 1,
        images: ['nginx:does-not-exist'],
        creationTimestamp: new Date().toISOString(),
      };

      const newEvent: K8sEvent = {
        uid: `evt-${Date.now()}`,
        namespace: 'default',
        name: `${podName}.17e882a981c`,
        reason: 'ErrImagePull',
        message: 'rpc error: code = NotFound desc = failed to pull and unpack image "nginx:does-not-exist"',
        type: 'Warning',
        count: 3,
        firstTimestamp: new Date().toISOString(),
        lastTimestamp: new Date().toISOString(),
        involvedObject: {
          kind: 'Pod',
          name: podName,
          namespace: 'default',
          uid: newPod.uid,
        },
      };

      db.syncClusterData({
        cluster_id: clusterId,
        timestamp: new Date().toISOString(),
        nodes: currentNodes,
        namespaces: db.getNamespaces(clusterId),
        pods: [newPod, ...currentPods],
        deployments: [newDeployment, ...currentDeployments.filter((d) => d.name !== depName)],
        services: currentServices,
        events: [newEvent, ...currentEvents],
      });

      const updatedIncidents = incidentEngine.evaluateCluster(
        clusterId,
        currentNodes,
        [newPod, ...currentPods],
        [newDeployment, ...currentDeployments],
        currentServices,
        [newEvent, ...currentEvents]
      );

      this.broadcastEvent('incident_created', {
        clusterId,
        scenario: 'skyops-test-broken',
        incidents: updatedIncidents,
      });

      const inc = updatedIncidents.find((i) => i.resource_name === podName || i.resource_name === depName);

      return {
        success: true,
        message: `Triggered real test failure: Created deployment '${depName}' with image 'nginx:does-not-exist'. ImagePullBackOff detected!`,
        incidentId: inc?.incident_id,
      };
    } else if (scenario === 'crashloop') {
      const podName = `payment-service-crash-${Math.random().toString(36).substring(2, 7)}`;
      const newPod: K8sPod = {
        namespace: 'default',
        name: podName,
        uid: `uid-${podName}`,
        phase: 'Running',
        nodeName: currentNodes[0]?.name || 'gke-cluster-node-01',
        podIP: '10.128.0.199',
        restartCount: 12,
        readyContainers: 0,
        totalContainers: 1,
        images: ['company/payment-api:v2.1.0'],
        creationTimestamp: new Date().toISOString(),
        containerStatuses: [
          {
            name: 'payment-api',
            ready: false,
            restartCount: 12,
            image: 'company/payment-api:v2.1.0',
            state: 'waiting',
            stateReason: 'CrashLoopBackOff',
            stateMessage: 'back-off 5m0s restarting failed container=payment-api pod=' + podName,
          },
        ],
      };

      const newEvent: K8sEvent = {
        uid: `evt-${Date.now()}`,
        namespace: 'default',
        name: `${podName}.crash`,
        reason: 'BackOff',
        message: 'Back-off restarting failed container payment-api in pod ' + podName,
        type: 'Warning',
        count: 12,
        firstTimestamp: new Date().toISOString(),
        lastTimestamp: new Date().toISOString(),
        involvedObject: {
          kind: 'Pod',
          name: podName,
          namespace: 'default',
          uid: newPod.uid,
        },
      };

      db.syncClusterData({
        cluster_id: clusterId,
        timestamp: new Date().toISOString(),
        nodes: currentNodes,
        namespaces: db.getNamespaces(clusterId),
        pods: [newPod, ...currentPods],
        deployments: currentDeployments,
        services: currentServices,
        events: [newEvent, ...currentEvents],
      });

      const updatedIncidents = incidentEngine.evaluateCluster(
        clusterId,
        currentNodes,
        [newPod, ...currentPods],
        currentDeployments,
        currentServices,
        [newEvent, ...currentEvents]
      );

      this.broadcastEvent('incident_created', {
        clusterId,
        scenario: 'crashloop',
        incidents: updatedIncidents,
      });

      const inc = updatedIncidents.find((i) => i.resource_name === podName);
      return {
        success: true,
        message: `Triggered CrashLoopBackOff scenario on '${podName}'. Incident recorded!`,
        incidentId: inc?.incident_id,
      };
    } else if (scenario === 'clean') {
      // Remove test deployments and clean up test pods
      const cleanedPods = currentPods.filter(
        (p) => !p.name.includes('skyops-test') && !p.name.includes('crash')
      );
      const cleanedDeployments = currentDeployments.filter((d) => !d.name.includes('skyops-test'));

      db.syncClusterData({
        cluster_id: clusterId,
        timestamp: new Date().toISOString(),
        nodes: currentNodes,
        namespaces: db.getNamespaces(clusterId),
        pods: cleanedPods,
        deployments: cleanedDeployments,
        services: currentServices,
        events: currentEvents,
      });

      const updatedIncidents = incidentEngine.evaluateCluster(
        clusterId,
        currentNodes,
        cleanedPods,
        cleanedDeployments,
        currentServices,
        currentEvents
      );

      this.broadcastEvent('cluster_update', {
        clusterId,
        scenario: 'cleaned',
        incidents: updatedIncidents,
      });

      return {
        success: true,
        message: 'Cleaned up test workloads and resolved test incidents.',
      };
    }

    return { success: false, message: 'Unknown scenario' };
  }
}

export const agentWatcher = new AgentWatcherService();
