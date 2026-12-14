import React from 'react';
import { useFormikContext } from 'formik';
import * as reactRedux from 'react-redux';

import { trackEvents } from '~/common/analytics';
import modals from '~/components/common/Modal/modals';
import * as useEditClusterIngressModule from '~/queries/ClusterDetailsQueries/NetworkingTab/useEditClusterIngress';
import { HCP_CUSTOM_COMPONENT_ROUTES } from '~/queries/featureGates/featureConstants';
import { mockUseFeatureGate, screen, withState } from '~/testUtils';
import { LoadBalancerFlavor } from '~/types/clusters_mgmt.v1/enums';

import { clearClearedConsoleHostname, getClearedConsoleHostname } from '../../NetworkingHelpers';

import EditApplicationIngressDialog from './EditApplicationIngressDialog';

jest.mock('react-redux', () => ({
  __esModule: true,
  ...jest.requireActual('react-redux'),
}));

const trackMock = jest.fn();
jest.mock('~/hooks/useAnalytics', () => jest.fn(() => trackMock));

jest.mock(
  '~/components/clusters/wizards/common/NetworkingSection/DefaultIngressFieldsFormik',
  () => ({
    DefaultIngressFieldsFormik: () => {
      const { setFieldValue } = useFormikContext();
      return (
        <>
          <button type="button" onClick={() => setFieldValue('private_default_router', true)}>
            Make dirty
          </button>
          <button
            type="button"
            onClick={() => {
              setFieldValue('consoleHostname', '');
              setFieldValue('consoleTlsSecretRef', '');
              setFieldValue('private_default_router', true);
            }}
          >
            Clear console hostname
          </button>
          <button
            type="button"
            onClick={() => {
              setFieldValue('downloadsHostname', '');
              setFieldValue('downloadsTlsSecretRef', '');
              setFieldValue('private_default_router', true);
            }}
          >
            Clear downloads hostname
          </button>
          <button
            type="button"
            onClick={() => {
              setFieldValue('consoleHostname', 'console.example.com');
              setFieldValue('private_default_router', true);
            }}
          >
            Set console hostname only
          </button>
          <button
            type="button"
            onClick={() => {
              setFieldValue('consoleHostname', 'console.example.com');
              setFieldValue('consoleTlsSecretRef', 'console-tls');
              setFieldValue('private_default_router', true);
            }}
          >
            Set console hostname pair
          </button>
          <button
            type="button"
            onClick={() => {
              setFieldValue('consoleHostname', 'console-updated.example.com');
              setFieldValue('consoleTlsSecretRef', 'console-tls');
              setFieldValue('private_default_router', true);
            }}
          >
            Update console hostname
          </button>
          <button
            type="button"
            onClick={() => {
              setFieldValue('downloadsHostname', 'downloads.example.com');
              setFieldValue('downloadsTlsSecretRef', 'downloads-tls');
              setFieldValue('private_default_router', true);
            }}
          >
            Set downloads hostname pair
          </button>
          <button
            type="button"
            onClick={() => {
              setFieldValue('consoleHostname', 'console.example.com');
              setFieldValue('consoleTlsSecretRef', 'console-tls');
              setFieldValue('downloadsHostname', 'downloads.example.com');
              setFieldValue('downloadsTlsSecretRef', 'downloads-tls');
              setFieldValue('private_default_router', true);
            }}
          >
            Set console and downloads hostname pairs
          </button>
        </>
      );
    },
  }),
);

const mockedUseEditClusterIngressMutation = jest.spyOn(
  useEditClusterIngressModule,
  'useEditClusterIngressMutation',
);

describe('<EditApplicationIngressDialog />', () => {
  const refreshCluster = jest.fn();
  const mutate = jest.fn();

  const useDispatchMock = jest.spyOn(reactRedux, 'useDispatch');
  const mockedDispatch = jest.fn();

  const defaultReduxState = {
    modal: { modalName: modals.EDIT_APPLICATION_INGRESS, data: {} },
  };

  const defaultProps = {
    refreshCluster,
    clusterRouters: {
      default: {
        isDefault: true,
        isPrivate: false,
        isNamespaceOwnershipPolicyStrict: true,
        isWildcardPolicyAllowed: false,
        loadBalancer: LoadBalancerFlavor.nlb,
        address: 'apps.example.com',
      },
    },
    clusterID: 'cluster-123',
    provider: 'aws',
  };

  beforeEach(() => {
    mutate.mockReset();
    trackMock.mockClear();
    useDispatchMock.mockReturnValue(mockedDispatch);
    mockUseFeatureGate([[HCP_CUSTOM_COMPONENT_ROUTES, true]]);
    mockedUseEditClusterIngressMutation.mockReturnValue({
      isPending: false,
      isSuccess: false,
      isError: false,
      error: null,
      mutate,
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
    clearClearedConsoleHostname('cluster-123');
  });

  it('does not call refreshCluster when cancelled', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} />,
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(refreshCluster).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
    expect(mockedDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'CLOSE_MODAL' }));
  });

  it('does not call refreshCluster when closed with the X button', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} />,
    );

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(refreshCluster).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
    expect(mockedDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'CLOSE_MODAL' }));
  });

  it('calls refreshCluster when save succeeds', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} />,
    );

    await user.click(screen.getByRole('button', { name: 'Make dirty' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(refreshCluster).toHaveBeenCalledTimes(1);
    expect(mockedDispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'CLOSE_MODAL' }));
  });

  it('submits HCP component route values from cluster routers', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog
        {...defaultProps}
        isHypershiftCluster
        clusterRouters={{
          default: {
            ...defaultProps.clusterRouters.default,
            consoleHostname: 'console.example.com',
            consoleTlsSecretRef: 'console-tls',
            downloadsHostname: 'downloads.example.com',
            downloadsTlsSecretRef: 'downloads-tls',
          },
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Make dirty' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        formData: expect.objectContaining({
          consoleHostname: 'console.example.com',
          consoleTlsSecretRef: 'console-tls',
          downloadsHostname: 'downloads.example.com',
          downloadsTlsSecretRef: 'downloads-tls',
        }),
      }),
      expect.any(Object),
    );
  });

  it('does not submit HCP component route fields for Classic', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} />,
    );

    await user.click(screen.getByRole('button', { name: 'Make dirty' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const [{ formData }] = mutate.mock.calls[0];
    expect(formData).not.toHaveProperty('consoleHostname');
    expect(formData).not.toHaveProperty('consoleTlsSecretRef');
    expect(formData).not.toHaveProperty('downloadsHostname');
    expect(formData).not.toHaveProperty('downloadsTlsSecretRef');
  });

  it('submits empty HCP component route fields when unset', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(screen.getByRole('button', { name: 'Make dirty' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        formData: expect.objectContaining({
          consoleHostname: '',
          consoleTlsSecretRef: '',
          downloadsHostname: '',
          downloadsTlsSecretRef: '',
        }),
      }),
      expect.any(Object),
    );
  });

  it('disables Save when only Console hostname is set without TLS secret', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(screen.getByRole('button', { name: 'Set console hostname only' }));

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('enables Save when Console hostname and TLS secret are both set', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(screen.getByRole('button', { name: 'Set console hostname pair' }));

    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('enables Save when both Console hostname and TLS secret are cleared', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog
        {...defaultProps}
        isHypershiftCluster
        clusterRouters={{
          default: {
            ...defaultProps.clusterRouters.default,
            consoleHostname: 'console.example.com',
            consoleTlsSecretRef: 'console-tls',
          },
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Clear console hostname' }));

    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('stashes the previous Console hostname when a clear save succeeds', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog
        {...defaultProps}
        isHypershiftCluster
        clusterRouters={{
          default: {
            ...defaultProps.clusterRouters.default,
            consoleHostname: 'console-openshift-console.example.com',
            consoleTlsSecretRef: 'console-tls',
          },
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Clear console hostname' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(getClearedConsoleHostname('cluster-123')).toBe('console-openshift-console.example.com');
  });

  it('does not submit HCP component route fields when feature gate is off', async () => {
    mockUseFeatureGate([[HCP_CUSTOM_COMPONENT_ROUTES, false]]);

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(screen.getByRole('button', { name: 'Make dirty' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const [{ formData }] = mutate.mock.calls[0];
    expect(formData).not.toHaveProperty('consoleHostname');
    expect(formData).not.toHaveProperty('consoleTlsSecretRef');
    expect(formData).not.toHaveProperty('downloadsHostname');
    expect(formData).not.toHaveProperty('downloadsTlsSecretRef');
  });

  it('tracks Console hostname update on successful HCP save when Console hostname changes', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(screen.getByRole('button', { name: 'Set console hostname pair' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
  });

  it('tracks Downloads hostname update on successful HCP save when Downloads hostname changes', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(screen.getByRole('button', { name: 'Set downloads hostname pair' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
  });

  it('tracks Downloads hostname update when cluster routers have no default router', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster clusterRouters={{}} />,
    );

    await user.click(screen.getByRole('button', { name: 'Set downloads hostname pair' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
  });

  it('tracks both hostname updates when Console and Downloads hostnames change in one save', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(
      screen.getByRole('button', { name: 'Set console and downloads hostname pairs' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
    expect(trackMock).toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
  });

  it('tracks Console hostname update when Console hostname is cleared', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog
        {...defaultProps}
        isHypershiftCluster
        clusterRouters={{
          default: {
            ...defaultProps.clusterRouters.default,
            consoleHostname: 'console.example.com',
            consoleTlsSecretRef: 'console-tls',
          },
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Clear console hostname' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
  });

  it('tracks Downloads hostname update when Downloads hostname is cleared', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog
        {...defaultProps}
        isHypershiftCluster
        clusterRouters={{
          default: {
            ...defaultProps.clusterRouters.default,
            downloadsHostname: 'downloads.example.com',
            downloadsTlsSecretRef: 'downloads-tls',
          },
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Clear downloads hostname' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
  });

  it('tracks Console hostname update when Console hostname is changed from one value to another', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog
        {...defaultProps}
        isHypershiftCluster
        clusterRouters={{
          default: {
            ...defaultProps.clusterRouters.default,
            consoleHostname: 'console.example.com',
            consoleTlsSecretRef: 'console-tls',
          },
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Update console hostname' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
  });

  it('does not track hostname updates when hostnames are unchanged', async () => {
    mutate.mockImplementation((_data, { onSuccess }) => {
      onSuccess?.();
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog
        {...defaultProps}
        isHypershiftCluster
        clusterRouters={{
          default: {
            ...defaultProps.clusterRouters.default,
            consoleHostname: 'console.example.com',
            consoleTlsSecretRef: 'console-tls',
            downloadsHostname: 'downloads.example.com',
            downloadsTlsSecretRef: 'downloads-tls',
          },
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Make dirty' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
  });

  it('does not track hostname updates when save fails', async () => {
    mutate.mockImplementation(() => {
      // no onSuccess
    });

    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(screen.getByRole('button', { name: 'Set console hostname pair' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
  });

  it('does not track hostname updates when cancelled', async () => {
    const { user } = withState(defaultReduxState).render(
      <EditApplicationIngressDialog {...defaultProps} isHypershiftCluster />,
    );

    await user.click(screen.getByRole('button', { name: 'Set console hostname pair' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(mutate).not.toHaveBeenCalled();
    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpConsoleHostnameUpdated);
    expect(trackMock).not.toHaveBeenCalledWith(trackEvents.HcpDownloadsHostnameUpdated);
  });
});
