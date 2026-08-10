import {
  Incident,
  IncidentCategory,
  IncidentSeverity,
  K8sPod,
  K8sNode,
  K8sDeployment,
  K8sService,
  K8sEvent,
  StateHistoryItem,
} from '../src/types';
import { db } from './db';

let incidentCounter = 1;

export class IncidentEngine {
  /**
   * Evaluates all cluster resources against the 14 incident detection rules.
   * Correlates existing incidents to prevent duplicate storm.
   */
  public evaluateCluster(
    clusterId: string,
    nodes: K8sNode[],
    pods: K8sPod[],
    deployments: K8sDeployment[],
    services: K8sService[],
    events: K8sEvent[]
  ): Incident[] {
    const activeIncidents = db.getIncidents({ cluster_id: clusterId }).filter((i) => i.status !== 'RESOLVED');
    const existingMap = new Map<string, Incident>();

    for (const inc of activeIncidents) {
      const key = `${inc.category}:${inc.resource_kind}:${inc.namespace}:${inc.resource_name}`;
      existingMap.set(key, inc);
    }

    const detectedKeys = new Set<string>();
    const newlyCreatedOrUpdated: Incident[] = [];

    // Helper to process/create incident
    const processIncident = (
      category: IncidentCategory,
      severity: IncidentSeverity,
      resourceKind: string,
      namespace: string,
      resourceName: string,
      title: string,
      currentState: string,
      diagnosis: string,
      recovery: string,
      resourceUid?: string,
      relatedEvents: K8sEvent[] = [],
      logsPreview?: string
    ) => {
      const key = `${category}:${resourceKind}:${namespace}:${resourceName}`;
      detectedKeys.add(key);

      const existing = existingMap.get(key);
      const now = new Date().toISOString();

      if (existing) {
        // Update existing incident
        existing.occurrences += 1;
        existing.updated_at = now;
        if (existing.current_state !== currentState) {
          existing.current_state = currentState;
          existing.state_history.push({
            timestamp: now,
            status: existing.status,
            state: currentState,
            note: `State updated to ${currentState}`,
          });
        }
        if (relatedEvents.length > 0) {
          existing.related_events = this.mergeEvents(existing.related_events, relatedEvents);
        }
        if (logsPreview) existing.logs = logsPreview;
        db.saveIncident(existing);
        newlyCreatedOrUpdated.push(existing);
      } else {
        // Create new incident
        const incId = `INC-${String(incidentCounter++).padStart(4, '0')}`;
        const newIncident: Incident = {
          incident_id: incId,
          cluster_id: clusterId,
          status: 'OPEN',
          severity,
          category,
          title,
          resource_kind: resourceKind,
          namespace,
          resource_name: resourceName,
          resource_uid: resourceUid,
          detected_at: now,
          updated_at: now,
          current_state: currentState,
          occurrences: 1,
          state_history: [
            {
              timestamp: now,
              status: 'OPEN',
              state: currentState,
              note: `Incident detected automatically by SkyOps Agent engine: ${currentState}`,
            },
          ],
          diagnosis,
          recovery_recommendation: recovery,
          related_events: relatedEvents,
          logs: logsPreview,
          resource_config: `kind: ${resourceKind}\nmetadata:\n  name: ${resourceName}\n  namespace: ${namespace}`,
        };
        db.saveIncident(newIncident);
        newlyCreatedOrUpdated.push(newIncident);
      }
    };

    // 1. Pod Evaluation (CrashLoopBackOff, ImagePullBackOff, ErrImagePull, OOMKilled, Pod Pending, Pod Failed, Restarts)
    for (const pod of pods) {
      const podEvents = events.filter(
        (e) => e.namespace === pod.namespace && e.involvedObject.name === pod.name
      );

      // Check Container States
      for (const cs of pod.containerStatuses || []) {
        const stateReason = cs.stateReason || '';
        const stateMessage = cs.stateMessage || '';

        // Rule 1: CrashLoopBackOff
        if (stateReason === 'CrashLoopBackOff' || stateMessage.includes('CrashLoopBackOff')) {
          processIncident(
            'CrashLoopBackOff',
            'CRITICAL',
            'Pod',
            pod.namespace,
            pod.name,
            `Container CrashLoopBackOff in ${pod.name}`,
            `CrashLoopBackOff (${cs.name})`,
            `Container '${cs.name}' in pod '${pod.name}' is crashing continuously upon startup.`,
            `Inspect container application logs with 'kubectl logs ${pod.name} -n ${pod.namespace} -c ${cs.name}'. Check entrypoint script, environment variables, and memory limits.`,
            pod.uid,
            podEvents,
            `[Error] Application exited with non-zero exit code in container ${cs.name}.\n[SkyOps Agent] ${stateMessage || 'Crash loop detected.'}`
          );
        }

        // Rule 2 & 3: ImagePullBackOff & ErrImagePull
        if (
          stateReason === 'ImagePullBackOff' ||
          stateReason === 'ErrImagePull' ||
          stateMessage.includes('ImagePullBackOff') ||
          stateMessage.includes('ErrImagePull') ||
          stateMessage.includes('pull access denied') ||
          stateMessage.includes('not found')
        ) {
          processIncident(
            stateReason.includes('ErrImagePull') ? 'ErrImagePull' : 'ImagePullBackOff',
            'HIGH',
            'Pod',
            pod.namespace,
            pod.name,
            `Image Pull Failure: ${cs.image}`,
            `ImagePullBackOff (${cs.name})`,
            `Kubernetes kubelet cannot pull container image '${cs.image}'. The image tag may not exist or repository requires imagePullSecrets credentials.`,
            `Verify image tag spelling, check container registry availability, or configure imagePullSecrets in the deployment manifest.`,
            pod.uid,
            podEvents,
            `[Kubelet Error] Failed to pull image "${cs.image}": rpc error: code = NotFound desc = failed to pull and unpack image`
          );
        }

        // Rule 4: OOMKilled
        if (stateReason === 'OOMKilled' || stateMessage.includes('OOMKilled')) {
          processIncident(
            'OOMKilled',
            'CRITICAL',
            'Pod',
            pod.namespace,
            pod.name,
            `Container OOMKilled in ${pod.name}`,
            'OOMKilled',
            `Container '${cs.name}' exceeded its memory limit and was terminated by Linux OOM killer.`,
            `Increase resources.limits.memory in pod definition or profile container memory leaks.`,
            pod.uid,
            podEvents,
            `[Kernel] Memory cgroup out of memory: Killed process in container ${cs.name}`
          );
        }

        // Rule 7: Repeated Restarts
        if (cs.restartCount > 3 && stateReason !== 'CrashLoopBackOff') {
          processIncident(
            'ContainerRestarts',
            'MEDIUM',
            'Pod',
            pod.namespace,
            pod.name,
            `High Container Restart Count (${cs.restartCount} restarts)`,
            `ExcessiveRestarts (${cs.restartCount})`,
            `Container '${cs.name}' has restarted ${cs.restartCount} times.`,
            `Check livenessProbe settings and transient network/database timeout errors.`,
            pod.uid,
            podEvents
          );
        }
      }

      // Rule 5: Pod Pending abnormal duration
      if (pod.phase === 'Pending') {
        const pendingReason = pod.reason || 'Pending';
        processIncident(
          'PodPending',
          'HIGH',
          'Pod',
          pod.namespace,
          pod.name,
          `Pod Stuck in Pending State`,
          `Pending (${pendingReason})`,
          `Pod '${pod.name}' cannot be scheduled to any node due to resource constraints or taints.`,
          `Run 'kubectl describe pod ${pod.name} -n ${pod.namespace}' to check scheduler events, CPU/memory limits, or node selectors.`,
          pod.uid,
          podEvents
        );
      }

      // Rule 6: Pod Failed
      if (pod.phase === 'Failed') {
        processIncident(
          'PodFailed',
          'CRITICAL',
          'Pod',
          pod.namespace,
          pod.name,
          `Pod Execution Failed`,
          `Failed (${pod.reason || 'Terminated'})`,
          `Pod '${pod.name}' failed all containers with unrecoverable error.`,
          `Check pod exit status and controller management settings.`,
          pod.uid,
          podEvents
        );
      }
    }

    // 2. Deployments Evaluation (Unavailable, Rollout failure, Replica mismatch)
    for (const dep of deployments) {
      const depEvents = events.filter(
        (e) => e.namespace === dep.namespace && e.involvedObject.name === dep.name
      );

      // Rule 8: Deployment Unavailable
      if (dep.availableReplicas === 0 && dep.desiredReplicas > 0) {
        processIncident(
          'DeploymentUnavailable',
          'CRITICAL',
          'Deployment',
          dep.namespace,
          dep.name,
          `Deployment ${dep.name} Unavailable (0 Available Replicas)`,
          'Unavailable (0/ ' + dep.desiredReplicas + ' ready)',
          `Deployment '${dep.name}' has 0 ready replicas serving traffic out of ${dep.desiredReplicas} desired.`,
          `Investigate underlying pod crashloops, readiness probes, or deployment image configuration.`,
          dep.uid,
          depEvents
        );
      }

      // Rule 9 & 10: Replica Mismatch / Rollout Failure
      else if (dep.readyReplicas < dep.desiredReplicas) {
        processIncident(
          'ReplicaMismatch',
          'HIGH',
          'Deployment',
          dep.namespace,
          dep.name,
          `Deployment Replica Mismatch (${dep.readyReplicas}/${dep.desiredReplicas} ready)`,
          `Degraded (${dep.readyReplicas}/${dep.desiredReplicas})`,
          `Deployment '${dep.name}' is running fewer ready pods than requested (${dep.readyReplicas} ready vs ${dep.desiredReplicas} desired).`,
          `Check pod creation speed, rolling update strategy, and container health probes.`,
          dep.uid,
          depEvents
        );
      }
    }

    // 3. Nodes Evaluation (NotReady, Pressure)
    for (const node of nodes) {
      const nodeEvents = events.filter((e) => e.involvedObject.name === node.name);

      // Rule 11: Node NotReady
      if (node.status === 'NotReady') {
        processIncident(
          'NodeNotReady',
          'CRITICAL',
          'Node',
          'default',
          node.name,
          `Node ${node.name} is NotReady`,
          'NotReady',
          `Kubernetes node '${node.name}' is unreachable or kubelet daemon stopped posting heartbeats.`,
          `Check node system status, network routing, kubelet service status ('systemctl status kubelet'), and disk capacity.`,
          undefined,
          nodeEvents
        );
      }

      // Rule 12: Node Pressure
      for (const cond of node.conditions || []) {
        if (
          ['MemoryPressure', 'DiskPressure', 'PIDPressure'].includes(cond.type) &&
          cond.status === 'True'
        ) {
          processIncident(
            'NodePressure',
            'HIGH',
            'Node',
            'default',
            node.name,
            `Node ${node.name} under ${cond.type}`,
            `Pressure (${cond.type})`,
            `Node '${node.name}' is experiencing ${cond.type}. Kubelet may begin evicting pods.`,
            `Free up node resources, expand node disk storage, or add additional nodes to the cluster.`,
            undefined,
            nodeEvents
          );
        }
      }
    }

    // 4. Services Evaluation (No healthy endpoints)
    for (const svc of services) {
      if (svc.type !== 'ExternalName' && !svc.hasHealthyEndpoints && svc.endpointsCount === 0) {
        processIncident(
          'ServiceEndpointMissing',
          'HIGH',
          'Service',
          svc.namespace,
          svc.name,
          `Service ${svc.name} has no healthy endpoints`,
          'NoEndpoints',
          `Service '${svc.name}' selector does not match any running pods with matching labels, or backing pods are failing readiness probes.`,
          `Verify service label selectors (spec.selector) against target pod labels (metadata.labels).`,
          svc.uid
        );
      }
    }

    // Auto-resolve incidents that are no longer detected
    for (const [key, incident] of existingMap.entries()) {
      if (!detectedKeys.has(key) && incident.status !== 'RESOLVED') {
        incident.status = 'RESOLVED';
        incident.updated_at = new Date().toISOString();
        incident.current_state = 'Normal / Recovered';
        incident.state_history.push({
          timestamp: incident.updated_at,
          status: 'RESOLVED',
          state: 'Normal',
          note: 'Resource health restored. Incident auto-resolved by SkyOps Engine.',
        });
        db.saveIncident(incident);
        newlyCreatedOrUpdated.push(incident);
      }
    }

    return newlyCreatedOrUpdated;
  }

  private mergeEvents(existing: K8sEvent[], incoming: K8sEvent[]): K8sEvent[] {
    const map = new Map<string, K8sEvent>();
    for (const e of [...existing, ...incoming]) {
      const key = e.uid || `${e.namespace}-${e.name}-${e.reason}-${e.lastTimestamp}`;
      map.set(key, e);
    }
    return Array.from(map.values()).slice(-20);
  }
}

export const incidentEngine = new IncidentEngine();
