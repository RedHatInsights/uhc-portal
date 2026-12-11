/**
 * Builds OpenShift Container Platform documentation URLs.
 * This module has a .mjs extension so Node scripts (docLinks.mjs, check-links) can import it.
 */
import semver from 'semver';

const OCP_DOCS_BASE = 'https://docs.redhat.com/en/documentation/openshift_container_platform';

const CURRENT_UPDATE_CHANNELS_PAGE =
  'understanding-openshift-updates-1#understanding-update-channels-releases';

export const LATEST_UPDATE_CHANNELS_LINK = `${OCP_DOCS_BASE}/latest/html/updating_clusters/${CURRENT_UPDATE_CHANNELS_PAGE}`;

/**
 * @param {string | undefined} version
 * @returns {string | null}
 */
const parseReleaseVersion = (version) => {
  // includePrerelease: without it, semver.coerce() silently strips prerelease/build
  // metadata (e.g. "5.0.0-rc.1" -> "5.0.0"), which would defeat the prerelease guard below.
  const parsed = semver.coerce(version, { includePrerelease: true });

  if (!parsed || parsed.prerelease.length > 0) {
    return null;
  }

  return parsed;
};

/**
 * Release notes for an OCP minor. Patch anchors are appended only when patch > 0.
 * Example: https://docs.redhat.com/en/documentation/openshift_container_platform/4.16/html/release_notes/ocp-4-16-release-notes#ocp-4-16-12
 * @param {string | undefined} version
 * @returns {string | null}
 */
export const getReleaseNotesLink = (version) => {
  const parsed = parseReleaseVersion(version);

  if (!parsed) {
    return null;
  }

  const { major, minor, patch } = parsed;
  const pageURL = `${OCP_DOCS_BASE}/${major}.${minor}/html/release_notes/ocp-${major}-${minor}-release-notes`;

  if (patch > 0) {
    return `${pageURL}#ocp-${major}-${minor}-${patch}`;
  }

  return pageURL;
};

/**
 * Update/candidate channel docs for an OCP minor, or the "latest" docs alias.
 * Legacy filenames apply only to OCP 4.x before 4.14.
 * Example: https://docs.redhat.com/en/documentation/openshift_container_platform/4.16/html/updating_clusters/understanding-openshift-updates-1#understanding-update-channels-releases
 * @param {string | undefined} version
 * @returns {string | null}
 */
export const getCandidateChannelLink = (version) => {
  if (version === 'latest') {
    return LATEST_UPDATE_CHANNELS_LINK;
  }

  const parsed = parseReleaseVersion(version);

  if (!parsed) {
    return null;
  }

  const { major, minor } = parsed;
  let filename = CURRENT_UPDATE_CHANNELS_PAGE;

  if (major === 4 && minor < 14) {
    if (minor < 6) {
      filename = `index#candidate-${major}-${minor}-channel`;
    } else {
      filename =
        'understanding-upgrade-channels-releases#candidate-version-channel_understanding-upgrade-channels-releases';
    }
  }

  return `${OCP_DOCS_BASE}/${major}.${minor}/html/updating_clusters/${filename}`;
};
