import docLinks from '~/common/docLinks.mjs';
import docLinksCms from '~/common/docLinksCms.mjs';
import installLinks from '~/common/installLinks.mjs';
import installLinksCms from '~/common/installLinksCms.mjs';
import supportLinks from '~/common/supportLinks.mjs';
import supportLinksCms from '~/common/supportLinksCms.mjs';
import { NEW_DOCS_CMS } from '~/queries/featureGates/featureConstants';
import { mockUseFeatureGate, renderHook } from '~/testUtils';

import { useDocLinks, useInstallLinks, useSupportLinks } from './useDocLinks';

describe('useDocLinks', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns legacy links when the CMS docs flag is off', () => {
    mockUseFeatureGate([[NEW_DOCS_CMS, false]]);

    const { result } = renderHook(() => useDocLinks());

    expect(result.current.OSD_UPGRADES).toBe(docLinks.OSD_UPGRADES);
  });

  it('returns CMS overrides and keeps unmapped links when the flag is on', () => {
    mockUseFeatureGate([[NEW_DOCS_CMS, true]]);

    const { result } = renderHook(() => useDocLinks());

    expect(result.current.OSD_UPGRADES).toBe(docLinksCms.OSD_UPGRADES);
    expect(result.current.WHAT_IS_OSD).toBe(docLinks.WHAT_IS_OSD);
  });

  it('overrides mapped support and install links when the flag is on', () => {
    mockUseFeatureGate([[NEW_DOCS_CMS, true]]);

    const { result: supportResult } = renderHook(() => useSupportLinks());
    const { result: installResult } = renderHook(() => useInstallLinks());

    expect(supportResult.current.ROSA_DEFINITION_DOC).toBe(supportLinksCms.ROSA_DEFINITION_DOC);
    expect(supportResult.current.SUPPORT_HOME).toBe(supportLinks.SUPPORT_HOME);
    expect(installResult.current.LOG_FORWARDING_DOCS).toBe(installLinksCms.LOG_FORWARDING_DOCS);
    expect(installResult.current.OSD_GOOGLE_MARKETPLACE).toBe(installLinks.OSD_GOOGLE_MARKETPLACE);
  });
});
