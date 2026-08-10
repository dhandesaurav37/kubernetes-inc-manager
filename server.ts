import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { db } from './server/db';
import { incidentEngine } from './server/incidentEngine';
import { agentWatcher } from './server/agentWatcher';
import { SyncPayload } from './src/types';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // --- Observability & Health Endpoints ---
  app.get('/api/v1/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'SkyOps API Server',
      timestamp: new Date().toISOString(),
      version: 'v1.0.0-production',
    });
  });

  app.get('/api/v1/ready', (req, res) => {
    const clusters = db.getClusters();
    res.json({
      ready: true,
      clusterCount: clusters.length,
      activeIncidentsCount: db.getIncidents({ status: 'OPEN' }).length,
      outboxPendingCount: 0,
      timestamp: new Date().toISOString(),
    });
  });

  // --- Auth Endpoints ---
  app.get('/api/v1/auth/me', (req, res) => {
    const users = db.getUsers();
    res.json({ user: users[0] }); // Default to Admin user
  });

  app.post('/api/v1/auth/login', (req, res) => {
    const { email } = req.body;
    const users = db.getUsers();
    const found = users.find((u) => u.email === email) || users[0];
    res.json({ user: found, token: `token-${found.id}` });
  });

  // --- Server-Sent Events (SSE) Stream ---
  app.get('/api/v1/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    agentWatcher.addSseClient(res);

    // Initial greeting event
    res.write(`event: connected\ndata: ${JSON.stringify({ status: 'Connected to SkyOps Live Telemetry Stream', time: new Date().toISOString() })}\n\n`);

    req.on('close', () => {
      agentWatcher.removeSseClient(res);
    });
  });

  // --- Cluster Management Endpoints ---
  app.get('/api/v1/clusters', (req, res) => {
    res.json(db.getClusters());
  });

  app.get('/api/v1/clusters/:id', (req, res) => {
    const cluster = db.getCluster(req.params.id);
    if (!cluster) {
      return res.status(404).json({ error: 'Cluster not found' });
    }
    res.json(cluster);
  });

  app.post('/api/v1/clusters/register', (req, res) => {
    const { clusterName } = req.body;
    const name = clusterName || 'production-cluster';
    const token = db.createAgentToken(name);

    res.json({
      success: true,
      clusterName: name,
      agentToken: token,
      installInstructions: {
        kubectlCommand: `kubectl apply -f ${req.protocol}://${req.get('host')}/api/v1/agent/manifest?token=${token}`,
        helmCommand: `helm repo add skyops https://charts.skyops.io && helm install skyops-agent skyops/agent --set token=${token} --set serverUrl=${req.protocol}://${req.get('host')}`,
        dockerCommand: `docker run -d --name skyops-agent -e SKYOPS_SERVER_URL=${req.protocol}://${req.get('host')} -e SKYOPS_AGENT_TOKEN=${token} skyops/agent:latest`,
      },
    });
  });

  app.post('/api/v1/clusters/connect-kubeconfig', async (req, res) => {
    const { kubeconfig, clusterName } = req.body;
    if (!kubeconfig) {
      return res.status(400).json({ error: 'kubeconfig content is required' });
    }

    const result = await agentWatcher.connectKubeconfig(kubeconfig, clusterName || 'K8s Cluster');
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  });

  app.delete('/api/v1/clusters/:id', (req, res) => {
    const deleted = db.deleteCluster(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Cluster not found' });
    }
    agentWatcher.broadcastEvent('cluster_deleted', { clusterId: req.params.id });
    res.json({ success: true, message: 'Cluster removed' });
  });

  // --- Cluster Sub-Resource APIs ---
  app.get('/api/v1/clusters/:id/nodes', (req, res) => {
    res.json(db.getNodes(req.params.id));
  });

  app.get('/api/v1/clusters/:id/namespaces', (req, res) => {
    res.json(db.getNamespaces(req.params.id));
  });

  app.get('/api/v1/clusters/:id/pods', (req, res) => {
    res.json(db.getPods(req.params.id));
  });

  app.get('/api/v1/clusters/:id/deployments', (req, res) => {
    res.json(db.getDeployments(req.params.id));
  });

  app.get('/api/v1/clusters/:id/services', (req, res) => {
    res.json(db.getServices(req.params.id));
  });

  app.get('/api/v1/clusters/:id/events', (req, res) => {
    res.json(db.getEvents(req.params.id));
  });

  app.get('/api/v1/clusters/:id/incidents', (req, res) => {
    res.json(db.getIncidents({ cluster_id: req.params.id }));
  });

  // --- Incident APIs ---
  app.get('/api/v1/incidents', (req, res) => {
    const { cluster_id, status, severity } = req.query as Record<string, string>;
    res.json(db.getIncidents({ cluster_id, status, severity }));
  });

  app.get('/api/v1/incidents/:id', (req, res) => {
    const inc = db.getIncident(req.params.id);
    if (!inc) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    res.json(inc);
  });

  app.post('/api/v1/incidents', (req, res) => {
    const inc = req.body;
    if (!inc.cluster_id || !inc.title) {
      return res.status(400).json({ error: 'cluster_id and title are required' });
    }
    db.saveIncident(inc);
    agentWatcher.broadcastEvent('incident_created', inc);
    res.status(201).json(inc);
  });

  app.patch('/api/v1/incidents/:id', (req, res) => {
    const { status, note } = req.body;
    const updated = db.updateIncidentStatus(req.params.id, status, note);
    if (!updated) {
      return res.status(404).json({ error: 'Incident not found' });
    }
    agentWatcher.broadcastEvent('incident_updated', updated);
    res.json(updated);
  });

  // AI Diagnostic endpoint using Gemini API
  app.post('/api/v1/incidents/:id/ai-diagnose', async (req, res) => {
    const inc = db.getIncident(req.params.id);
    if (!inc) {
      return res.status(404).json({ error: 'Incident not found' });
    }

    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey) {
        const ai = new GoogleGenAI({ apiKey });
        const prompt = `Analyze this Kubernetes operational incident and provide root cause diagnosis and step-by-step remediation instructions.
Incident ID: ${inc.incident_id}
Title: ${inc.title}
Category: ${inc.category}
Resource: ${inc.resource_kind}/${inc.resource_name} in namespace ${inc.namespace}
Current State: ${inc.current_state}
Diagnosis Context: ${inc.diagnosis}
Recent Events: ${JSON.stringify(inc.related_events.slice(0, 3))}
Logs Excerpt: ${inc.logs || 'None'}

Provide a JSON output with fields:
- summary (short 1-2 sentence executive summary)
- rootCause (detailed technical root cause explanation)
- stepByStepFix (array of exact string commands or steps to fix)
- confidence (number 0.0 to 1.0)`;

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: prompt,
        });

        const text = response.text || '';
        let jsonResult;
        try {
          const match = text.match(/\{[\s\S]*\}/);
          jsonResult = match ? JSON.parse(match[0]) : null;
        } catch (e) {
          jsonResult = null;
        }

        if (jsonResult) {
          inc.ai_analysis = {
            summary: jsonResult.summary || `Root cause identified for ${inc.title}.`,
            rootCause: jsonResult.rootCause || inc.diagnosis,
            stepByStepFix: jsonResult.stepByStepFix || [inc.recovery_recommendation],
            confidence: jsonResult.confidence || 0.92,
          };
          db.saveIncident(inc);
          return res.json(inc.ai_analysis);
        }
      }

      // Rule-based deterministic analysis fallback if AI key absent or parsing failed
      inc.ai_analysis = {
        summary: `Deterministic Diagnosis: ${inc.category} detected on ${inc.resource_kind}/${inc.resource_name}.`,
        rootCause: `The resource '${inc.resource_name}' failed with status '${inc.current_state}'. ${inc.diagnosis}`,
        stepByStepFix: [
          `Inspect pod state: kubectl describe ${inc.resource_kind.toLowerCase()} ${inc.resource_name} -n ${inc.namespace}`,
          `Check logs: kubectl logs ${inc.resource_name} -n ${inc.namespace} --all-containers`,
          `Remediation: ${inc.recovery_recommendation}`,
        ],
        confidence: 0.88,
      };
      db.saveIncident(inc);
      res.json(inc.ai_analysis);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to generate AI analysis', details: err.message });
    }
  });

  // --- Agent Communication Endpoints ---
  app.post('/api/v1/agent/heartbeat', (req, res) => {
    const { cluster_id, agent_version } = req.body;
    const cluster = db.getCluster(cluster_id);
    if (cluster) {
      cluster.lastHeartbeat = new Date().toISOString();
      cluster.status = 'online';
      if (agent_version) cluster.agentVersion = agent_version;
      db.setCluster(cluster);
    }
    res.json({ status: 'ack', timestamp: new Date().toISOString() });
  });

  app.post('/api/v1/agent/sync', (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.replace('Bearer ', '') || (req.query.token as string);

    // Validate token if needed or accept valid sync payloads
    const payload: SyncPayload = req.body;
    if (!payload || !payload.cluster_id) {
      return res.status(400).json({ error: 'Invalid agent payload: missing cluster_id' });
    }

    const { cluster, isNew } = db.syncClusterData(payload);
    const updatedIncidents = incidentEngine.evaluateCluster(
      cluster.id,
      payload.nodes || [],
      payload.pods || [],
      payload.deployments || [],
      payload.services || [],
      payload.events || []
    );

    // Broadcast SSE update
    agentWatcher.broadcastEvent('cluster_sync', {
      cluster,
      isNew,
      nodeCount: payload.nodes?.length || 0,
      podCount: payload.pods?.length || 0,
      activeIncidents: updatedIncidents.length,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      cluster_id: cluster.id,
      incidents_processed: updatedIncidents.length,
      next_sync_interval_seconds: 10,
    });
  });

  app.get('/api/v1/agent/manifest', (req, res) => {
    const token = (req.query.token as string) || 'skyops_token_default';
    const serverUrl = `${req.protocol}://${req.get('host')}`;

    const manifestYaml = `apiVersion: v1
kind: Namespace
metadata:
  name: skyops-system
---
apiVersion: v1
kind: ServiceAccount
metadata:
  name: skyops-agent
  namespace: skyops-system
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: skyops-agent-role
rules:
  - apiGroups: [""]
    resources: ["nodes", "namespaces", "pods", "services", "endpoints", "events"]
    verbs: ["get", "list", "watch"]
  - apiGroups: ["discovery.k8s.io"]
    resources: ["endpointslices"]
    verbs: ["get", "list", "watch"]
  - apiGroups: ["apps"]
    resources: ["deployments", "replicasets", "daemonsets", "statefulsets"]
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: skyops-agent-binding
subjects:
  - kind: ServiceAccount
    name: skyops-agent
    namespace: skyops-system
roleRef:
  kind: ClusterRole
  name: skyops-agent-role
  apiGroup: rbac.authorization.k8s.io
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: skyops-agent
  namespace: skyops-system
  labels:
    app: skyops-agent
spec:
  replicas: 1
  selector:
    matchLabels:
      app: skyops-agent
  template:
    metadata:
      labels:
        app: skyops-agent
    spec:
      serviceAccountName: skyops-agent
      containers:
        - name: agent
          image: skyops/agent:latest
          imagePullPolicy: IfNotPresent
          env:
            - name: SKYOPS_SERVER_URL
              value: "${serverUrl}"
            - name: SKYOPS_AGENT_TOKEN
              value: "${token}"
            - name: SYNC_INTERVAL
              value: "10"
          resources:
            limits:
              cpu: 100m
              memory: 128Mi
            requests:
              cpu: 50m
              memory: 64Mi
`;

    res.setHeader('Content-Type', 'text/yaml');
    res.send(manifestYaml);
  });

  // --- Test Scenario Trigger Endpoint ---
  app.post('/api/v1/test/trigger-failure', async (req, res) => {
    const { cluster_id, scenario } = req.body;
    const targetClusterId = cluster_id || db.getClusters()[0]?.id || 'cluster-demo';
    const result = await agentWatcher.triggerTestScenario(targetClusterId, scenario || 'broken_deployment');
    res.json(result);
  });

  // --- Vite & Static Middleware ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkyOps Operations Platform running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
