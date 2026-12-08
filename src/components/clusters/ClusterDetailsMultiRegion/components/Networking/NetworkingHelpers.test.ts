import {
  canSaveHcpComponentRouteValues,
  clearClearedConsoleHostname,
  getClearedConsoleHostname,
  getHostnameFromUrl,
  isHostnameTlsPairConsistent,
  setClearedConsoleHostname,
  shouldShowConsoleUrlPendingAlert,
} from './NetworkingHelpers';

describe('getHostnameFromUrl', () => {
  it('returns hostname from a full URL', () => {
    expect(getHostnameFromUrl('https://console.example.com/')).toBe('console.example.com');
  });

  it('returns empty string for missing or invalid URLs', () => {
    expect(getHostnameFromUrl(undefined)).toBe('');
    expect(getHostnameFromUrl('')).toBe('');
    expect(getHostnameFromUrl('not a url')).toBe('');
  });
});

describe('cleared console hostname session storage', () => {
  const clusterId = 'cluster-123';

  afterEach(() => {
    clearClearedConsoleHostname(clusterId);
  });

  it('stores and reads a cleared Console hostname for a cluster', () => {
    setClearedConsoleHostname(clusterId, 'console-openshift-console.example.com');

    expect(getClearedConsoleHostname(clusterId)).toBe('console-openshift-console.example.com');
  });

  it('clears a stored Console hostname', () => {
    setClearedConsoleHostname(clusterId, 'console.example.com');
    clearClearedConsoleHostname(clusterId);

    expect(getClearedConsoleHostname(clusterId)).toBe('');
  });
});

describe('shouldShowConsoleUrlPendingAlert', () => {
  it('is hidden when Console hostname is empty and console URL is on a default-shaped host', () => {
    expect(
      shouldShowConsoleUrlPendingAlert('', 'https://console-openshift-console.apps.example.com'),
    ).toBe(false);
    expect(
      shouldShowConsoleUrlPendingAlert(
        undefined,
        'https://console-openshift-console.apps.other-domain.example.com',
      ),
    ).toBe(false);
  });

  it('is shown when Console hostname is cleared but console URL is still on the custom host', () => {
    expect(shouldShowConsoleUrlPendingAlert('', 'https://console.example.com')).toBe(true);
  });

  it('is shown after clear while console URL still matches the previous default-shaped hostname', () => {
    expect(
      shouldShowConsoleUrlPendingAlert(
        '',
        'https://console-openshift-console.example.com',
        'console-openshift-console.example.com',
      ),
    ).toBe(true);
  });

  it('prefers configured hostname over a leftover cleared-hostname stash', () => {
    expect(
      shouldShowConsoleUrlPendingAlert(
        'console.new.example.com',
        'https://console-openshift-console.example.com',
        'console-openshift-console.example.com',
      ),
    ).toBe(true);
  });

  it('is hidden after clear once console URL no longer matches the previous hostname', () => {
    expect(
      shouldShowConsoleUrlPendingAlert(
        '',
        'https://console-openshift-console.apps.example.com',
        'console-openshift-console.example.com',
      ),
    ).toBe(false);
  });

  it('is hidden when Console hostname matches the console URL hostname', () => {
    expect(
      shouldShowConsoleUrlPendingAlert('console.example.com', 'https://console.example.com/'),
    ).toBe(false);
  });

  it('is shown when Console hostname does not match the console URL hostname', () => {
    expect(
      shouldShowConsoleUrlPendingAlert(
        'console.example.com',
        'https://console-openshift-console.apps.example.com',
      ),
    ).toBe(true);
  });

  it('is shown when Console hostname is set and console URL is missing', () => {
    expect(shouldShowConsoleUrlPendingAlert('console.example.com', undefined)).toBe(true);
    expect(shouldShowConsoleUrlPendingAlert('console.example.com', '')).toBe(true);
  });

  it('is hidden when Console hostname is empty and console URL is missing', () => {
    expect(shouldShowConsoleUrlPendingAlert('', undefined)).toBe(false);
  });
});

describe('isHostnameTlsPairConsistent', () => {
  it('is true when both hostname and TLS secret are empty', () => {
    expect(isHostnameTlsPairConsistent('', '')).toBe(true);
    expect(isHostnameTlsPairConsistent(undefined, undefined)).toBe(true);
  });

  it('is true when both hostname and TLS secret are set', () => {
    expect(isHostnameTlsPairConsistent('console.example.com', 'console-tls')).toBe(true);
  });

  it('is false when only one of hostname or TLS secret is set', () => {
    expect(isHostnameTlsPairConsistent('console.example.com', '')).toBe(false);
    expect(isHostnameTlsPairConsistent('', 'console-tls')).toBe(false);
  });

  it('is false when either field is whitespace-only', () => {
    expect(isHostnameTlsPairConsistent(' ', '')).toBe(false);
    expect(isHostnameTlsPairConsistent('', ' ')).toBe(false);
    expect(isHostnameTlsPairConsistent(' ', ' ')).toBe(false);
    expect(isHostnameTlsPairConsistent('console.example.com', ' ')).toBe(false);
  });
});

describe('canSaveHcpComponentRouteValues', () => {
  it('allows save when both Console and Downloads pairs are empty', () => {
    expect(
      canSaveHcpComponentRouteValues({
        consoleHostname: '',
        consoleTlsSecretRef: '',
        downloadsHostname: '',
        downloadsTlsSecretRef: '',
      }),
    ).toBe(true);
  });

  it('allows save when both Console and Downloads pairs are complete and valid', () => {
    expect(
      canSaveHcpComponentRouteValues({
        consoleHostname: 'console.example.com',
        consoleTlsSecretRef: 'console-tls',
        downloadsHostname: 'downloads.example.com',
        downloadsTlsSecretRef: 'downloads-tls',
      }),
    ).toBe(true);
  });

  it('blocks save when a Console pair is incomplete', () => {
    expect(
      canSaveHcpComponentRouteValues({
        consoleHostname: 'console.example.com',
        consoleTlsSecretRef: '',
        downloadsHostname: '',
        downloadsTlsSecretRef: '',
      }),
    ).toBe(false);
  });

  it('blocks save when Console hostname is whitespace-only', () => {
    expect(
      canSaveHcpComponentRouteValues({
        consoleHostname: ' ',
        consoleTlsSecretRef: '',
        downloadsHostname: '',
        downloadsTlsSecretRef: '',
      }),
    ).toBe(false);
  });

  it('blocks save when a Downloads pair is incomplete', () => {
    expect(
      canSaveHcpComponentRouteValues({
        consoleHostname: '',
        consoleTlsSecretRef: '',
        downloadsHostname: 'downloads.example.com',
        downloadsTlsSecretRef: '',
      }),
    ).toBe(false);
  });

  it('blocks save when a hostname is invalid', () => {
    expect(
      canSaveHcpComponentRouteValues({
        consoleHostname: 'not a hostname',
        consoleTlsSecretRef: 'console-tls',
        downloadsHostname: '',
        downloadsTlsSecretRef: '',
      }),
    ).toBe(false);
  });
});
