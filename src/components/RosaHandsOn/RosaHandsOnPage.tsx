import React from 'react';

import useChrome from '@redhat-cloud-services/frontend-components/useChrome';
import * as Sentry from '@sentry/browser';

import { trackEvents } from '~/common/analytics';
import useAnalytics from '~/hooks/useAnalytics';
import { useFetchDemoExperience } from '~/queries/RosaHandsOnQueries/useFetchDemoExperience';
import { useRequestDemoExperience } from '~/queries/RosaHandsOnQueries/useRequestDemoExperience';

import { AppPage } from '../App/AppPage';

import RosaHandsOnPageContent from './RosaHandsOnPageContent';

const RosaHandsOnPage = () => {
  const track = useAnalytics();
  const {
    data: demoExperience,
    isPending: isLoadingDemoExperience,
    error: initializeError,
  } = useFetchDemoExperience();
  const {
    mutateAsync: requestExperience,
    isPending: isRequestingExperience,
    error: requestError,
    reset: resetRequestError,
  } = useRequestDemoExperience();
  const chrome = useChrome();

  React.useEffect(() => {
    // remove once OCM forces email verification on all /openshift
    chrome.auth
      .reAuthWithScopes('api.ocm', 'profile_level.name_and_address_and_ea_and_rhos')
      .catch((err) => {
        Sentry.captureException(err);
      });
  }, [chrome]);

  const requestCluster = async () => {
    try {
      resetRequestError();
      await requestExperience();
      track(trackEvents.RequestRosaHandsOnExperience);
    } catch (err) {
      Sentry.captureException(err);
    }
  };

  return (
    <AppPage title="ROSA hands-on experience">
      <RosaHandsOnPageContent
        requestError={requestError}
        error={initializeError}
        loading={isLoadingDemoExperience || isRequestingExperience}
        demoExperience={demoExperience}
        onRequestCluster={() => requestCluster()}
      />
    </AppPage>
  );
};

export default RosaHandsOnPage;
