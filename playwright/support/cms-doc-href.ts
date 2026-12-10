/**
 * Picks the doc URL a screen renders for a link key.
 * Mapped keys use the CMS URL only while ocmui-new-docs-cms is on.
 */
import docLinks from '../../src/common/docLinks.mjs';
import docLinksCms from '../../src/common/docLinksCms.mjs';

type DocLinkKey = keyof typeof docLinks;

const isCmsDocKey = (key: string): key is keyof typeof docLinksCms =>
  Object.prototype.hasOwnProperty.call(docLinksCms, key);

export const cmsDocHref = (cmsDocsEnabled: boolean, key: DocLinkKey): string => {
  if (cmsDocsEnabled && isCmsDocKey(key)) {
    return docLinksCms[key];
  }
  return docLinks[key];
};
