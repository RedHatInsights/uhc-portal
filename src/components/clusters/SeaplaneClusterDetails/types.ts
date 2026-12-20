export type ClusterPhase = 'WaitingForPlacement' | 'Provisioning' | 'Ready' | 'Deleting';

export interface SeaplaneClusterCondition {
  type: string;
  status: 'True' | 'False' | 'Unknown';
  reason: string;
  message: string;
  lastTransitionTime: string;
}

export interface SeaplaneClusterStatus {
  phase?: ClusterPhase;
  baseDomain?: string;
  controlPlaneEndpoint?: {
    host: string;
    port: number;
  };
  placementRef?: {
    name: string;
    managementCluster: string;
  };
  eligibleChannels?: Record<string, string>;
  observedGeneration?: number;
  conditions?: SeaplaneClusterCondition[];
}

export interface SeaplaneCluster {
  apiVersion: string;
  kind: 'Cluster';
  metadata: {
    name: string;
    uid: string;
    namespace: string;
    creationTimestamp: string;
    resourceVersion?: string;
    labels?: Record<string, string>;
  };
  spec: {
    channel?: string;
    deleteProtection?: boolean;
    hostedCluster: {
      release: { image: string };
      platform: {
        type: string;
        aws: {
          region?: string;
          cloudProviderConfig?: {
            vpc: string;
            zone: string;
            subnet?: { id: string };
          };
          rolesRef?: Record<string, string>;
        };
      };
      networking?: {
        networkType?: string;
        clusterNetwork?: { cidr: string; hostPrefix?: number }[];
        serviceNetwork?: { cidr: string }[];
        machineNetwork?: { cidr: string }[];
      };
      issuerURL?: string;
    };
  };
  status?: SeaplaneClusterStatus;
}
