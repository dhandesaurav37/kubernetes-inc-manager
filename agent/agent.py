import os
import time
import logging
import requests
from typing import Dict, Any, List
from kubernetes import client, config

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")

SERVER_URL = os.getenv("SKYOPS_SERVER_URL", "http://skyops-server:3000")
AGENT_TOKEN = os.getenv("SKYOPS_AGENT_TOKEN", "skyops_token_default")
CLUSTER_ID = os.getenv("CLUSTER_ID", "k8s-cluster-auto")
CLUSTER_NAME = os.getenv("CLUSTER_NAME", "Customer Kubernetes Cluster")
SYNC_INTERVAL = int(os.getenv("SYNC_INTERVAL", "10"))

class SkyOpsAgent:
    def __init__(self):
        self.load_k8s_config()
        self.v1 = client.CoreV1Api()
        self.apps_v1 = client.AppsV1Api()

    def load_k8s_config(self):
        try:
            config.load_incluster_config()
            logging.info("Loaded in-cluster Kubernetes ServiceAccount configuration.")
        except Exception:
            try:
                config.load_kube_config()
                logging.info("Loaded local kubeconfig file.")
            except Exception as e:
                logging.error(f"Could not load Kubernetes configuration: {e}")

    def collect_nodes() -> List[Dict[str, Any]]:
        try:
            nodes = self.v1.list_node()
            result = []
            for n in nodes.items:
                conditions = []
                for c in n.status.conditions or []:
                    conditions.append({
                        "type": c.type,
                        "status": c.status,
                        "reason": c.reason or "",
                        "message": c.message or ""
                    })
                
                is_ready = any(c.type == "Ready" and c.status == "True" for c in n.status.conditions or [])
                internal_ip = "10.0.0.1"
                external_ip = None
                for addr in n.status.addresses or []:
                    if addr.type == "InternalIP":
                        internal_ip = addr.address
                    elif addr.type == "ExternalIP":
                        external_ip = addr.address

                roles = [k.replace("node-role.kubernetes.io/", "") for k in (n.metadata.labels or {}).keys() if k.startswith("node-role.kubernetes.io/")]

                result.append({
                    "name": n.metadata.name,
                    "status": "Ready" if is_ready else "NotReady",
                    "roles": roles,
                    "internalIP": internal_ip,
                    "externalIP": external_ip,
                    "kubeletVersion": n.status.node_info.kubelet_version if n.status.node_info else "v1.28.2",
                    "osImage": n.status.node_info.os_image if n.status.node_info else "Linux",
                    "containerRuntime": n.status.node_info.container_runtime_version if n.status.node_info else "containerd",
                    "cpuCapacity": n.status.capacity.get("cpu", "4") if n.status.capacity else "4",
                    "memoryCapacity": n.status.capacity.get("memory", "16Gi") if n.status.capacity else "16Gi",
                    "conditions": conditions,
                    "podsCount": 0
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting nodes: {e}")
            return []

    def collect_namespaces(self) -> List[Dict[str, Any]]:
        try:
            namespaces = self.v1.list_namespace()
            return [{
                "name": ns.metadata.name,
                "status": ns.status.phase or "Active",
                "creationTimestamp": ns.metadata.creation_timestamp.isoformat() if ns.metadata.creation_timestamp else None
            } for ns in namespaces.items]
        except Exception as e:
            logging.error(f"Error collecting namespaces: {e}")
            return []

    def collect_pods() -> List[Dict[str, Any]]:
        try:
            pods = self.v1.list_pod_for_all_namespaces()
            result = []
            for p in pods.items:
                c_statuses = []
                for cs in p.status.container_statuses or []:
                    state = "running"
                    state_reason = ""
                    state_msg = ""
                    if cs.state.waiting:
                        state = "waiting"
                        state_reason = cs.state.waiting.reason or ""
                        state_msg = cs.state.waiting.message or ""
                    elif cs.state.terminated:
                        state = "terminated"
                        state_reason = cs.state.terminated.reason or ""
                        state_msg = cs.state.terminated.message or ""

                    c_statuses.append({
                        "name": cs.name,
                        "ready": cs.ready,
                        "restartCount": cs.restart_count,
                        "image": cs.image,
                        "state": state,
                        "stateReason": state_reason,
                        "stateMessage": state_msg
                    })

                total_containers = len(p.spec.containers) if p.spec.containers else 1
                ready_containers = sum(1 for cs in c_statuses if cs["ready"])
                restarts = sum(cs["restartCount"] for cs in c_statuses)

                result.append({
                    "namespace": p.metadata.namespace,
                    "name": p.metadata.name,
                    "uid": p.metadata.uid or f"{p.metadata.namespace}-{p.metadata.name}",
                    "phase": p.status.phase or "Unknown",
                    "nodeName": p.spec.node_name,
                    "podIP": p.status.pod_ip,
                    "restartCount": restarts,
                    "readyContainers": ready_containers,
                    "totalContainers": total_containers,
                    "images": [c.image for c in p.spec.containers] if p.spec.containers else [],
                    "creationTimestamp": p.metadata.creation_timestamp.isoformat() if p.metadata.creation_timestamp else "",
                    "containerStatuses": c_statuses,
                    "reason": p.status.reason or "",
                    "message": p.status.message or ""
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting pods: {e}")
            return []

    def collect_deployments() -> List[Dict[str, Any]]:
        try:
            deps = self.apps_v1.list_deployment_for_all_namespaces()
            result = []
            for d in deps.items:
                images = [c.image for c in d.spec.template.spec.containers] if d.spec and d.spec.template and d.spec.template.spec else []
                result.append({
                    "namespace": d.metadata.namespace,
                    "name": d.metadata.name,
                    "uid": d.metadata.uid or f"{d.metadata.namespace}-{d.metadata.name}",
                    "desiredReplicas": d.spec.replicas if d.spec and d.spec.replicas is not None else 1,
                    "readyReplicas": d.status.ready_replicas or 0,
                    "availableReplicas": d.status.available_replicas or 0,
                    "updatedReplicas": d.status.updated_replicas or 0,
                    "images": images,
                    "creationTimestamp": d.metadata.creation_timestamp.isoformat() if d.metadata.creation_timestamp else ""
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting deployments: {e}")
            return []

    def collect_services() -> List[Dict[str, Any]]:
        try:
            svcs = self.v1.list_service_for_all_namespaces()
            result = []
            for s in svcs.items:
                ports = []
                for pt in s.spec.ports or []:
                    ports.append({
                        "port": pt.port,
                        "targetPort": str(pt.target_port),
                        "protocol": pt.protocol or "TCP"
                    })
                result.append({
                    "namespace": s.metadata.namespace,
                    "name": s.metadata.name,
                    "uid": s.metadata.uid or f"{s.metadata.namespace}-{s.metadata.name}",
                    "type": s.spec.type or "ClusterIP",
                    "clusterIP": s.spec.cluster_ip or "None",
                    "ports": ports,
                    "endpointsCount": 1,
                    "hasHealthyEndpoints": True
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting services: {e}")
            return []

    def collect_events() -> List[Dict[str, Any]]:
        try:
            events = self.v1.list_event_for_all_namespaces()
            result = []
            for e in events.items:
                result.append({
                    "uid": e.metadata.uid or f"{e.metadata.namespace}-{e.metadata.name}",
                    "namespace": e.metadata.namespace,
                    "name": e.metadata.name,
                    "reason": e.reason or "Normal",
                    "message": e.message or "",
                    "type": e.type or "Normal",
                    "count": e.count or 1,
                    "firstTimestamp": e.first_timestamp.isoformat() if e.first_timestamp else "",
                    "lastTimestamp": e.last_timestamp.isoformat() if e.last_timestamp else "",
                    "involvedObject": {
                        "kind": e.involved_object.kind or "Pod",
                        "name": e.involved_object.name or "",
                        "namespace": e.involved_object.namespace or "default",
                        "uid": e.involved_object.uid
                    }
                })
            return result
        except Exception as e:
            logging.error(f"Error collecting events: {e}")
            return []

    def sync(self):
        logging.info("SkyOps Agent running discovery and metrics harvest...")
        payload = {
            "cluster_id": CLUSTER_ID,
            "cluster_name": CLUSTER_NAME,
            "cluster_version": "v1.28.2",
            "agent_version": "v1.0.2",
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "nodes": self.collect_nodes(),
            "namespaces": self.collect_namespaces(),
            "pods": self.collect_pods(),
            "deployments": self.collect_deployments(),
            "services": self.collect_services(),
            "events": self.collect_events()
        }

        url = f"{SERVER_URL.rstrip('/')}/api/v1/agent/sync"
        headers = {
            "Authorization": f"Bearer {AGENT_TOKEN}",
            "Content-Type": "application/json"
        }

        try:
            resp = requests.post(url, json=payload, headers=headers, timeout=10)
            if resp.status_code == 200:
                logging.info(f"Sync successful: {resp.json()}")
            else:
                logging.warning(f"Sync returned HTTP {resp.status_code}: {resp.text}")
        except Exception as err:
            logging.error(f"Failed to post metrics to SkyOps Server at {url}: {err}")

    def run(self):
        logging.info(f"SkyOps Agent started. Server URL={SERVER_URL}, Sync Interval={SYNC_INTERVAL}s")
        while True:
            self.sync()
            time.sleep(SYNC_INTERVAL)

if __name__ == "__main__":
    agent = SkyOpsAgent()
    agent.run()
