import docLinks, { getLinks } from './docLinks.mjs';
import {
  getCandidateChannelLink,
  getReleaseNotesLink,
  LATEST_UPDATE_CHANNELS_LINK,
} from './ocpDocLinks.mjs';

describe('getReleaseNotesLink', () => {
  it('returns null for an unparsable version', () => {
    expect(getReleaseNotesLink(undefined)).toBeNull();
    expect(getReleaseNotesLink('not-a-version')).toBeNull();
  });

  // A prerelease (e.g. an OCP candidate/nightly build) must not get a link to
  // release notes that don't exist yet for that build.
  it('returns null for a prerelease version', () => {
    expect(getReleaseNotesLink('5.0.0-rc.1')).toBeNull();
  });

  it('builds a link without a patch anchor when patch is 0', () => {
    expect(getReleaseNotesLink('4.16')).toBe(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.16/html/release_notes/ocp-4-16-release-notes',
    );
  });

  it('builds a link with a patch anchor when patch is present', () => {
    expect(getReleaseNotesLink('4.16.12')).toBe(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.16/html/release_notes/ocp-4-16-release-notes#ocp-4-16-12',
    );
  });

  // 5.x versions must resolve the same way as 4.x, not be suppressed.
  it('builds a link for a 5.x version without a patch anchor', () => {
    expect(getReleaseNotesLink('5.0')).toBe(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/5.0/html/release_notes/ocp-5-0-release-notes',
    );
  });

  it('builds a link for a 5.x version with a patch anchor', () => {
    expect(getReleaseNotesLink('5.0.3')).toBe(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/5.0/html/release_notes/ocp-5-0-release-notes#ocp-5-0-3',
    );
  });

  it('includes a representative release notes URL in the set check-links validates', async () => {
    const links = await getLinks();

    expect(links).toContain(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.16/html/release_notes/ocp-4-16-release-notes#ocp-4-16-12',
    );
  });
});

describe('getCandidateChannelLink', () => {
  it('returns null for an unparsable version', () => {
    expect(getCandidateChannelLink(undefined)).toBeNull();
    expect(getCandidateChannelLink('not-a-version')).toBeNull();
  });

  // A prerelease (e.g. an OCP candidate/nightly build) must not get a link to
  // an update-channels page that doesn't apply to that build.
  it('returns null for a prerelease version', () => {
    expect(getCandidateChannelLink('5.0.0-rc.1')).toBeNull();
  });

  it('uses the legacy index filename for 4.x versions before 4.6', () => {
    expect(getCandidateChannelLink('4.5')).toBe(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.5/html/updating_clusters/index#candidate-4-5-channel',
    );
  });

  it('uses the legacy "understanding-upgrade-channels-releases" filename for 4.x between 4.6 and 4.13', () => {
    expect(getCandidateChannelLink('4.8')).toBe(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.8/html/updating_clusters/understanding-upgrade-channels-releases#candidate-version-channel_understanding-upgrade-channels-releases',
    );
  });

  it('uses the current filename for 4.14+', () => {
    expect(getCandidateChannelLink('4.16')).toBe(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.16/html/updating_clusters/understanding-openshift-updates-1#understanding-update-channels-releases',
    );
  });

  // 5.x versions must use the current filename regardless of minor,
  // never fall into the legacy 4.x branches (e.g. minor 0 would otherwise match `minor < 14`).
  it('uses the current filename for 5.x versions, even at minor 0', () => {
    expect(getCandidateChannelLink('5.0')).toBe(
      'https://docs.redhat.com/en/documentation/openshift_container_platform/5.0/html/updating_clusters/understanding-openshift-updates-1#understanding-update-channels-releases',
    );
  });

  it('builds the current update-channels URL when the version is the "latest" docs alias', () => {
    const latestUpdateChannelsLink =
      'https://docs.redhat.com/en/documentation/openshift_container_platform/latest/html/updating_clusters/understanding-openshift-updates-1#understanding-update-channels-releases';

    expect(LATEST_UPDATE_CHANNELS_LINK).toBe(latestUpdateChannelsLink);
    expect(getCandidateChannelLink('latest')).toBe(LATEST_UPDATE_CHANNELS_LINK);
    expect(docLinks.OCP_UPDATE_CHANNELS).toBe(LATEST_UPDATE_CHANNELS_LINK);
  });
});
