import {
  MAX_OPENSHIFT_ROUTE_HOSTNAME_LENGTH,
  validateTlsHostname,
  validateTlsSecretName,
} from '~/common/validators';
import { isMajorMinorEqualOrGreater } from '~/common/versionHelpers';

/* When changing, consider updating the COnfiguration and NetworkScreen components as well (they contain 4.13-specific logic */
export const canConfigureDayTwoManagedIngress = (clusterVersionRawId: string): boolean =>
  isMajorMinorEqualOrGreater(clusterVersionRawId, 4, 13);

export const canConfigureLoadBalancer = (
  clusterVersionRawId: string,
  isSTSEnabled: boolean,
): boolean => !isSTSEnabled || canConfigureDayTwoManagedIngress(clusterVersionRawId);

type HcpComponentRouteValues = {
  consoleHostname?: string;
  consoleTlsSecretRef?: string;
  downloadsHostname?: string;
  downloadsTlsSecretRef?: string;
};

/** Hostname and TLS secret must both be set, or both empty (clear). */
export const isHostnameTlsPairConsistent = (hostname?: string, tlsSecretRef?: string): boolean => {
  const hostRaw = hostname ?? '';
  const tlsRaw = tlsSecretRef ?? '';
  const host = hostRaw.trim();
  const tls = tlsRaw.trim();

  // Whitespace-only is neither a real value nor a clear.
  if ((!!hostRaw && !host) || (!!tlsRaw && !tls)) {
    return false;
  }

  return (!host && !tls) || (!!host && !!tls);
};

const isHostnameTlsPairValid = (hostname?: string, tlsSecretRef?: string): boolean => {
  if (!isHostnameTlsPairConsistent(hostname, tlsSecretRef)) {
    return false;
  }
  const host = hostname?.trim() || '';
  const tls = tlsSecretRef?.trim() || '';
  if (!host && !tls) {
    return true;
  }
  const pairValues = {
    clusterRoutesHostname: host,
    clusterRoutesTlsSecretRef: tls,
  };
  return (
    !validateTlsHostname(host, pairValues, MAX_OPENSHIFT_ROUTE_HOSTNAME_LENGTH) &&
    !validateTlsSecretName(tls, pairValues)
  );
};

/** True when Console/Downloads pairs are empty-or-complete and pass field validators. */
export const canSaveHcpComponentRouteValues = (values: HcpComponentRouteValues): boolean =>
  isHostnameTlsPairValid(values.consoleHostname, values.consoleTlsSecretRef) &&
  isHostnameTlsPairValid(values.downloadsHostname, values.downloadsTlsSecretRef);

/** Returns the hostname portion of a URL, or '' if missing/invalid. */
export const getHostnameFromUrl = (url?: string): string => {
  if (!url) {
    return '';
  }
  try {
    const normalized = url.includes('://') ? url : `https://${url}`;
    return new URL(normalized).hostname;
  } catch {
    return '';
  }
};

/** Default OpenShift console route hostname prefix (`console` + `openshift-console` namespace). */
const DEFAULT_CONSOLE_HOSTNAME_PREFIX = 'console-openshift-console.';

const isDefaultConsoleHostname = (hostname: string): boolean =>
  hostname.startsWith(DEFAULT_CONSOLE_HOSTNAME_PREFIX);

const clearedConsoleHostnameStorageKey = (clusterId: string): string =>
  `ocm-cleared-console-hostname:${clusterId}`;

/** Previous Console hostname stashed when cleared in this UI session (per cluster). */
export const getClearedConsoleHostname = (clusterId: string): string => {
  try {
    return sessionStorage.getItem(clearedConsoleHostnameStorageKey(clusterId))?.trim() || '';
  } catch {
    return '';
  }
};

export const clearClearedConsoleHostname = (clusterId: string): void => {
  try {
    sessionStorage.removeItem(clearedConsoleHostnameStorageKey(clusterId));
  } catch {
    // Ignore storage access failures.
  }
};

export const setClearedConsoleHostname = (clusterId: string, hostname: string): void => {
  const value = hostname.trim();
  if (!value) {
    clearClearedConsoleHostname(clusterId);
    return;
  }
  try {
    sessionStorage.setItem(clearedConsoleHostnameStorageKey(clusterId), value);
  } catch {
    // Ignore quota / private-mode failures; clear-case alert falls back to prefix heuristic.
  }
};

/**
 * True when Cluster console URL has not yet caught up to the configured Console hostname,
 * or (after clear) still reports the previous custom hostname / a non-default-shaped host.
 */
export const shouldShowConsoleUrlPendingAlert = (
  consoleHostname?: string,
  consoleUrl?: string,
  previousClearedHostname?: string,
): boolean => {
  const configuredHostname = consoleHostname?.trim().toLowerCase() || '';
  const consoleUrlHostname = getHostnameFromUrl(consoleUrl).toLowerCase();
  const previous = previousClearedHostname?.trim().toLowerCase() || '';

  if (configuredHostname) {
    return configuredHostname !== consoleUrlHostname;
  }

  if (!consoleUrlHostname) {
    return false;
  }

  if (previous) {
    return consoleUrlHostname === previous;
  }

  // Fallback when clear wasn't done in this UI session.
  return !isDefaultConsoleHostname(consoleUrlHostname);
};
