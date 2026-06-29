/*
Copyright (c) 2018 Red Hat, Inc.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/
import React from 'react';
import { Provider } from 'react-redux';

import useChrome from '@redhat-cloud-services/frontend-components/useChrome';
import { NotificationsProvider } from '@redhat-cloud-services/frontend-components-notifications';
import * as Sentry from '@sentry/browser';

import { trackEvents } from '~/common/analytics';
import { preFetchAllFeatureGates } from '~/queries/featureGates/useFetchFeatureGate';

import App from './components/App/App';
import useAnalytics, { Track } from './hooks/useAnalytics';
import { userInfoResponse } from './redux/actions/userActions';
import { store } from './redux/store';
import { Chrome } from './types/types';
import config, { APP_API_ENV } from './config';

import './styles/main.scss';

if (APP_DEVMODE) {
  const isMSW =
    new URLSearchParams(window.location.search).get('env') === 'msw' ||
    localStorage.getItem('ocmOverridenEnvironment') === 'msw';
  if (isMSW) {
    import('./mocks/browser').then(({ worker }) => worker.start({ onUnhandledRequest: 'bypass' }));
  }
}

type Props = {
  chrome: Chrome;
  track: Track;
};

class AppEntry extends React.Component<Props> {
  state = { ready: false };

  componentDidMount() {
    const { chrome, track } = this.props;
    config.dateConfig();
    chrome.on('APP_NAVIGATION', ({ navId, domEvent: { href } }) => {
      track(trackEvents.GlobalSideNav, {
        url: href,
        customProperties: {
          navId,
        },
      });
    });
    chrome.auth.getUser().then((data: any) => {
      if (data?.identity?.user) {
        store.dispatch(userInfoResponse(data.identity.user));
      }
      config.fetchConfig(chrome).then(async () => {
        await preFetchAllFeatureGates();

        this.setState({ ready: true });
        if (!APP_DEV_SERVER && !config.envOverride && config.configData.sentryDSN) {
          Sentry.init({
            dsn: config.configData.sentryDSN,
            ...(APP_SENTRY_RELEASE_VERSION ? { release: APP_SENTRY_RELEASE_VERSION } : {}),
            // Preserve the restrictive v10 sendDefaultPii-off defaults. In v11, omitting
            // dataCollection opts into broader automatic collection (cookies, bodies, etc.).
            // Explicit setUser() below still sends email/username regardless of userInfo.
            // See https://docs.sentry.io/platforms/javascript/migration/v10-to-v11/#data-collection
            dataCollection: {
              userInfo: false,
              cookies: false,
              httpHeaders: {
                request: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
                response: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
              },
              httpBodies: [],
              urlQueryParams: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
              genAI: { inputs: false, outputs: false },
              databaseQueryData: false,
              graphQL: { document: false, variables: false },
            },
            // autoSessionTracking was removed in Sentry v9; disable the default BrowserSession
            // integration to preserve the previous autoSessionTracking: false behavior.
            // sessionTimingIntegration was also removed in v9 with no direct replacement.
            integrations: (defaults) => [
              ...defaults.filter(
                (integration) =>
                  integration.name !== 'BrowserSession' && integration.name !== 'GlobalHandlers',
              ),
              Sentry.globalHandlersIntegration({
                onerror: true,
                onunhandledrejection: false,
              }),
            ],
          });
          if (data?.identity?.user) {
            const { email, username } = data.identity.user;
            // add user info to Sentry
            Sentry.getCurrentScope().setUser({ email, username });
          }
        }
      });
      // NOTE: the workaround previously here for PF's GenerateId ID collisions
      // (https://issues.redhat.com/browse/RHCLOUD-31437,
      // https://github.com/patternfly/patternfly-react/issues/10160) is no longer needed:
      // PatternFly's GenerateId now derives ids via useSSRSafeId(), which uses React's
      // useId() (React 18+) and is guaranteed to be unique app-wide.
    });

    if (
      // app is running in local development
      APP_DEV_SERVER ||
      // app is not built in production mode
      APP_DEVMODE ||
      // build is not deployed in a production environment
      APP_API_ENV !== 'production'
    ) {
      chrome.enable.segmentDev();
    }
  }

  render() {
    const { ready } = this.state;
    if (ready) {
      return (
        <Provider store={store}>
          <NotificationsProvider>
            <App />
          </NotificationsProvider>
        </Provider>
      );
    }
    return null;
  }
}

/**
 * Entry point for Chrome 2.0
 *
 * This wrapper exists to call the useChrome hook
 */
const AppEntryWrapper = () => {
  const chrome = useChrome() as Chrome;
  const track = useAnalytics();
  return chrome.initialized ? <AppEntry chrome={chrome} track={track} /> : null;
};

export default AppEntryWrapper;
