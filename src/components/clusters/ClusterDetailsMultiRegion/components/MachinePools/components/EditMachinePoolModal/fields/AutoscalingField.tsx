import * as React from 'react';
import { useField } from 'formik';

import { Alert, Checkbox, FormGroup } from '@patternfly/react-core';

import { isHypershiftCluster, isROSA } from '~/components/clusters/common/clusterStates';
import { constants } from '~/components/clusters/common/CreateOSDFormConstants';
import ExternalLink from '~/components/common/ExternalLink';
import PopoverHint from '~/components/common/PopoverHint';
import useCanClusterAutoscale from '~/hooks/useCanClusterAutoscale';
import { useDocLinks } from '~/hooks/useDocLinks';
import { ClusterFromSubscription } from '~/types/types';

const fieldId = 'autoscaling';

type AutoscalingFieldProps = {
  cluster: ClusterFromSubscription;
  isMaxReached?: boolean;
};

const AutoscalingField = ({ cluster, isMaxReached }: AutoscalingFieldProps) => {
  const docLinks = useDocLinks();
  const clusterFromSubscription = cluster as ClusterFromSubscription;
  const [field] = useField(fieldId);
  const canAutoScale = useCanClusterAutoscale(
    clusterFromSubscription.product?.id,
    clusterFromSubscription.subscription?.cluster_billing_model,
    clusterFromSubscription.subscription?.capabilities,
  );

  const isRosa = isROSA(cluster);
  const isHcpCluster = isHypershiftCluster(cluster);

  const isDisabled = isHcpCluster && !field.value && isMaxReached;

  const autoScalingUrl = isRosa ? docLinks.ROSA_AUTOSCALING : docLinks.OSD_CLUSTER_AUTOSCALING;
  return canAutoScale ? (
    <FormGroup label="Scaling">
      <Checkbox
        {...field}
        label={
          <>
            Enable autoscaling{' '}
            <PopoverHint
              buttonAriaLabel="More information about autoscaling"
              hint={
                <>
                  {constants.autoscaleHint}{' '}
                  <ExternalLink href={autoScalingUrl}>
                    Learn more about autoscaling
                    {isRosa ? ' with ROSA' : ''}
                  </ExternalLink>
                </>
              }
            />
          </>
        }
        isChecked={field.value as boolean}
        onChange={(event, checked) => {
          field.onChange(event);
        }}
        id={fieldId}
        description="Autoscaling automatically adds and removes worker (compute) nodes from the cluster based on resource requirements."
        isDisabled={isDisabled}
      />
      {isDisabled ? (
        <Alert
          title="Maximum nodes limit has been reached."
          className="pf-v6-u-mt-sm"
          variant="warning"
          isInline
          isPlain
        />
      ) : null}
    </FormGroup>
  ) : null;
};

export default AutoscalingField;
