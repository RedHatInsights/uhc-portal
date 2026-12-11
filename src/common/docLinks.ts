import { NEW_DOCS_CMS } from '~/queries/featureGates/featureConstants';
import { useFeatureGate } from '~/queries/featureGates/useFetchFeatureGate';

import docLinks, { getRosaLinks, ROSA_DOCS_BASE } from './docLinks.mjs';

export type DocLinks = typeof docLinks;

export default docLinks;
const ROSA_DOCS_BASE_NEW =
  'https://docs.redhat.com/en/documentation/red_hat_openshift_service_on_aws/current';

export const useDocLinks = (): DocLinks => {
  const isNewDocsCms = useFeatureGate(NEW_DOCS_CMS);
  const rosaBase = isNewDocsCms ? ROSA_DOCS_BASE_NEW : ROSA_DOCS_BASE;

  if (rosaBase === ROSA_DOCS_BASE) {
    return docLinks;
  }

  return { ...docLinks, ...getRosaLinks(rosaBase) };
};
