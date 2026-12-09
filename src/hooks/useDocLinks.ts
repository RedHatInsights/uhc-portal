import docLinks from '~/common/docLinks.mjs';
import docLinksCms from '~/common/docLinksCms.mjs';
import installLinks from '~/common/installLinks.mjs';
import installLinksCms from '~/common/installLinksCms.mjs';
import supportLinks from '~/common/supportLinks.mjs';
import supportLinksCms from '~/common/supportLinksCms.mjs';
import { NEW_DOCS_CMS } from '~/queries/featureGates/featureConstants';
import { useFeatureGate } from '~/queries/featureGates/useFetchFeatureGate';

const mergedDocLinks = { ...docLinks, ...docLinksCms };
const mergedSupportLinks = { ...supportLinks, ...supportLinksCms };
const mergedInstallLinks = { ...installLinks, ...installLinksCms };

/** Legacy doc links, or legacy links with CMS overrides when ocmui-new-docs-cms is on. */
export const useDocLinks = () => {
  const cmsDocsEnabled = useFeatureGate(NEW_DOCS_CMS);
  return cmsDocsEnabled ? mergedDocLinks : docLinks;
};

/** Legacy support links, or legacy links with CMS overrides when ocmui-new-docs-cms is on. */
export const useSupportLinks = () => {
  const cmsDocsEnabled = useFeatureGate(NEW_DOCS_CMS);
  return cmsDocsEnabled ? mergedSupportLinks : supportLinks;
};

/** Legacy install links, or legacy links with CMS overrides when ocmui-new-docs-cms is on. */
export const useInstallLinks = () => {
  const cmsDocsEnabled = useFeatureGate(NEW_DOCS_CMS);
  return cmsDocsEnabled ? mergedInstallLinks : installLinks;
};
