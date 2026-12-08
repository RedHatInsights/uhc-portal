export type SsoClusterListApiConfig = {
  apiBaseUrl: string;
  callerArn: string;
};

export const SEAPLANE_CALLER_ARN_STORAGE_KEY = 'seaplaneCallerArn';

export const getSeaplaneApiUrl = () => {
  const configuredApiUrl = process.env.SEAPLANE_API_URL?.trim();
  if (configuredApiUrl) {
    return configuredApiUrl;
  }

  if (
    typeof window !== 'undefined' &&
    window.location.port === '1337' &&
    window.location.hostname.endsWith('.foo.redhat.com')
  ) {
    return `${window.location.origin}/prod/sso/api/`;
  }

  return '';
};

export const getSeaplaneCallerArn = () => {
  const savedArn =
    typeof window !== 'undefined'
      ? window.sessionStorage.getItem(SEAPLANE_CALLER_ARN_STORAGE_KEY)?.trim()
      : undefined;

  return savedArn || process.env.SEAPLANE_CALLER_ARN?.trim() || '';
};

/**
 * Runtime settings for testing cluster listing through the Seaplane SSO API.
 * The API URL is provided to the app process; the page setting can override
 * the startup ARN for the current browser session.
 */
export const getSsoClusterListApiConfig = (): SsoClusterListApiConfig | undefined => {
  const apiUrlParam = getSeaplaneApiUrl();
  const callerArn = getSeaplaneCallerArn();

  if (!apiUrlParam || !callerArn) {
    return undefined;
  }

  const apiUrl = new URL(apiUrlParam);
  if (
    !['http:', 'https:'].includes(apiUrl.protocol) ||
    apiUrl.username ||
    apiUrl.password ||
    apiUrl.search ||
    apiUrl.hash
  ) {
    throw new Error('SEAPLANE_API_URL must be an HTTP(S) URL without credentials, query, or fragment');
  }

  const apiPath = apiUrl.pathname.endsWith('/') ? apiUrl.pathname : `${apiUrl.pathname}/`;

  return {
    apiBaseUrl: `${apiUrl.origin}${apiPath}`,
    callerArn,
  };
};
