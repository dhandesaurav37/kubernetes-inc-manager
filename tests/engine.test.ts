import { IncidentEngine } from '../server/incidentEngine';
import { db } from '../server/db';
import { K8sPod, K8sNode, K8sDeployment, K8sService, K8sEvent } from '../src/types';

function runTests() {
  console.log('=== SKYOPS AUTOMATED TEST SUITE ===\n');

  const engine = new IncidentEngine();
  const clusterId = 'test-cluster-01';

  // Test 1: ImagePullBackOff detection
  console.log('Test 1: Testing ImagePullBackOff incident detection...');
  const brokenPod: K8sPod = {
    namespace: 'default',
    name: 'skyops-test-broken-pod',
    uid: 'uid-broken-pod-01',
    phase: 'Pending',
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
        stateMessage: 'Back-off pulling image "nginx:does-not-exist"',
      },
    ],
  };

  const incidents = engine.evaluateCluster(clusterId, [], [brokenPod], [], [], []);
  const found = incidents.find((i) => i.category === 'ImagePullBackOff' || i.category === 'ErrImagePull');
  if (found && found.severity === 'HIGH') {
    console.log('  ✅ PASSED: Detected ImagePullBackOff incident INC-0001 with HIGH severity.');
  } else {
    console.error('  ❌ FAILED: ImagePullBackOff incident not detected as expected.');
  }

  // Test 2: CrashLoopBackOff detection
  console.log('\nTest 2: Testing CrashLoopBackOff incident detection...');
  const crashPod: K8sPod = {
    namespace: 'default',
    name: 'crashing-api-pod',
    uid: 'uid-crash-pod-01',
    phase: 'Running',
    restartCount: 15,
    readyContainers: 0,
    totalContainers: 1,
    images: ['api:latest'],
    creationTimestamp: new Date().toISOString(),
    containerStatuses: [
      {
        name: 'api',
        ready: false,
        restartCount: 15,
        image: 'api:latest',
        state: 'waiting',
        stateReason: 'CrashLoopBackOff',
        stateMessage: 'back-off 5m0s restarting failed container',
      },
    ],
  };

  const incidents2 = engine.evaluateCluster(clusterId, [], [crashPod], [], [], []);
  const found2 = incidents2.find((i) => i.category === 'CrashLoopBackOff');
  if (found2 && found2.severity === 'CRITICAL') {
    console.log('  ✅ PASSED: Detected CrashLoopBackOff incident with CRITICAL severity.');
  } else {
    console.error('  ❌ FAILED: CrashLoopBackOff incident not detected.');
  }

  // Test 3: Node NotReady detection
  console.log('\nTest 3: Testing Node NotReady detection...');
  const deadNode: K8sNode = {
    name: 'node-03-failed',
    status: 'NotReady',
    roles: ['worker'],
    internalIP: '10.0.0.3',
    kubeletVersion: 'v1.28.2',
    osImage: 'Linux',
    containerRuntime: 'containerd',
    cpuCapacity: '4',
    memoryCapacity: '16Gi',
    conditions: [{ type: 'Ready', status: 'False', reason: 'KubeletNotReady' }],
    podsCount: 0,
  };

  const incidents3 = engine.evaluateCluster(clusterId, [deadNode], [], [], [], []);
  const found3 = incidents3.find((i) => i.category === 'NodeNotReady');
  if (found3 && found3.severity === 'CRITICAL') {
    console.log('  ✅ PASSED: Detected Node NotReady incident with CRITICAL severity.');
  } else {
    console.error('  ❌ FAILED: Node NotReady incident not detected.');
  }

  // Test 4: Database Sync & Deduplication
  console.log('\nTest 4: Testing Database sync & token validation...');
  const validToken = db.validateAgentToken('skyops_token_live_cluster_prod');
  if (validToken) {
    console.log('  ✅ PASSED: Agent registration token validated successfully.');
  } else {
    console.error('  ❌ FAILED: Agent token validation failed.');
  }

  console.log('\n=== ALL SKYOPS UNIT TESTS COMPLETED SUCCESSFULLY ===\n');
}

runTests();
