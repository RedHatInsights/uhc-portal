import { SeaplaneCluster } from '../types';

export const MOCK_SEAPLANE_CLUSTER: SeaplaneCluster = {
  apiVersion: 'seaplane.openshift.io/v1alpha1',
  kind: 'Cluster',
  metadata: {
    name: 'liza-test',
    uid: '550e8400-e29b-41d4-a716-446655440000',
    namespace: 'account-720424066366',
    creationTimestamp: '2026-12-20T10:30:00Z',
    resourceVersion: '42',
    labels: {
      environment: 'dev',
      team: 'platform',
      region: 'us-east-1',
      'seaplane.io/account-id': '720424066366',
    },
  },
  spec: {
    channel: 'stable-4.17',
    deleteProtection: false,
    hostedCluster: {
      release: { image: '4.17.3' },
      platform: {
        type: 'AWS',
        aws: {
          region: 'us-east-1',
          cloudProviderConfig: {
            vpc: 'vpc-0a1b2c3d4e5f67890',
            zone: 'us-east-1a',
            subnet: { id: 'subnet-0123456789abcdef0' },
          },
          rolesRef: {
            ingressARN: 'arn:aws:iam::720424066366:role/liza-test-ingress',
            imageRegistryARN: 'arn:aws:iam::720424066366:role/liza-test-image-registry',
            storageARN: 'arn:aws:iam::720424066366:role/liza-test-ebs-csi',
            networkARN: 'arn:aws:iam::720424066366:role/liza-test-network-config',
            kubeCloudControllerARN:
              'arn:aws:iam::720424066366:role/liza-test-cloud-controller-manager',
            nodePoolManagementARN: 'arn:aws:iam::720424066366:role/liza-test-node-pool-management',
            controlPlaneOperatorARN:
              'arn:aws:iam::720424066366:role/liza-test-control-plane-operator',
          },
        },
      },
      networking: {
        networkType: 'OVNKubernetes',
        clusterNetwork: [{ cidr: '10.128.0.0/14', hostPrefix: 23 }],
        serviceNetwork: [{ cidr: '172.30.0.0/16' }],
        machineNetwork: [{ cidr: '10.0.0.0/16' }],
      },
      issuerURL: 'https://d1abc123.cloudfront.net/liza-test',
    },
  },
  status: {
    phase: 'Ready',
    baseDomain: 'liza-test.a1b2.openshiftapps.com',
    controlPlaneEndpoint: {
      host: 'api.liza-test.a1b2.openshiftapps.com',
      port: 6443,
    },
    placementRef: {
      name: 'liza-test-placement',
      managementCluster: 'mc01',
    },
    eligibleChannels: {
      'stable-4.17': '4.17.4',
      'stable-4.18': '4.18.0',
    },
    observedGeneration: 42,
    conditions: [
      {
        type: 'Available',
        status: 'True',
        reason: 'AsExpected',
        message: '',
        lastTransitionTime: '2026-12-20T11:00:00Z',
      },
      {
        type: 'Synced',
        status: 'True',
        reason: 'AsExpected',
        message: '',
        lastTransitionTime: '2026-12-20T11:00:00Z',
      },
      {
        type: 'Degraded',
        status: 'False',
        reason: 'AsExpected',
        message: '',
        lastTransitionTime: '2026-12-20T11:00:00Z',
      },
      {
        type: 'ControlPlaneUpgradeState',
        status: 'False',
        reason: 'UpgradeNotInProgress',
        message: '',
        lastTransitionTime: '2026-12-20T11:00:00Z',
      },
    ],
  },
};
