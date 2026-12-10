// This module has .mjs extension to simplify importing from NodeJS scripts.
// Utility functions for URL handling across link files

import { combineAndSortLinks } from './linkUtils.mjs';

const DOCS_PRODUCTION_HOST = 'https://docs.redhat.com';
const DOCS_PREVIEW_HOST = 'https://content-preview.docs.redhat.com';

/** @type {readonly ['legacy', 'cms', 'preview']} */
const DOCS_TARGETS = ['legacy', 'cms', 'preview'];

/**
 * @param {string} value
 * @returns {value is 'legacy' | 'cms' | 'preview'}
 */
const isDocsTarget = (value) => value === 'legacy' || value === 'cms' || value === 'preview';

/**
 * @param {string} url
 * @returns {string}
 */
const toPreviewUrl = (url) => {
  if (!url.startsWith(`${DOCS_PRODUCTION_HOST}/`)) {
    throw new Error(`CMS docs URL is not on ${DOCS_PRODUCTION_HOST}: ${url}`);
  }
  return `${DOCS_PREVIEW_HOST}${url.slice(DOCS_PRODUCTION_HOST.length)}`;
};

/**
 * Replaces legacy URLs for keys in the CMS map.
 * preview rewrites only those replacement URLs onto the content-preview host.
 * @param {string[]} urls
 * @param {Record<string, string>} legacyLinks
 * @param {Record<string, string>} cmsLinks
 * @param {'legacy' | 'cms' | 'preview'} docsTarget
 * @returns {string[]}
 */
const applyCmsDocOverrides = (urls, legacyLinks, cmsLinks, docsTarget) => {
  if (docsTarget === 'legacy') {
    return urls;
  }

  const replacedLegacyUrls = new Set(
    Object.keys(cmsLinks).map((key) => {
      const legacyUrl = legacyLinks[key];
      if (typeof legacyUrl !== 'string') {
        throw new Error(`CMS key "${key}" is missing from the legacy link module`);
      }
      return legacyUrl;
    }),
  );
  const overrideUrls = Object.values(cmsLinks).map((url) =>
    docsTarget === 'preview' ? toPreviewUrl(url) : url,
  );
  const keptUrls = urls.filter((url) => !replacedLegacyUrls.has(url));

  return combineAndSortLinks(keptUrls, overrideUrls);
};

/**
 * Gets all external link URLs from installLinks, supportLinks and docLinks.
 * docsTarget selects which documentation URLs are included:
 * - legacy: the current link modules
 * - cms: mapped ROSA/OSD links replaced with published CMS URLs
 * - preview: those same CMS paths on content-preview.docs.redhat.com
 * Unmapped links stay on their current hosts in every mode.
 * @param {string} [docsTarget]
 * @returns {Promise<Array<string>>} - Sorted array of all unique external link URLs
 */
export const getAllExternalLinks = async (docsTarget = 'legacy') => {
  if (!isDocsTarget(docsTarget)) {
    throw new Error(`Unknown docs target "${docsTarget}". Expected ${DOCS_TARGETS.join(', ')}.`);
  }

  const { default: installLinks, getLinks: getInstallLinks } = await import('./installLinks.mjs');
  const { default: supportLinks, getLinks: getSupportLinks } = await import('./supportLinks.mjs');
  const { default: docLinks, getLinks: getDocLinks } = await import('./docLinks.mjs');
  const { default: installLinksCms } = await import('./installLinksCms.mjs');
  const { default: supportLinksCms } = await import('./supportLinksCms.mjs');
  const { default: docLinksCms } = await import('./docLinksCms.mjs');

  const [installUrls, supportUrls, docUrls] = await Promise.all([
    getInstallLinks(),
    getSupportLinks(),
    getDocLinks(),
  ]);

  return combineAndSortLinks(
    applyCmsDocOverrides(installUrls, installLinks, installLinksCms, docsTarget),
    applyCmsDocOverrides(supportUrls, supportLinks, supportLinksCms, docsTarget),
    applyCmsDocOverrides(docUrls, docLinks, docLinksCms, docsTarget),
  );
};

export { DOCS_PREVIEW_HOST, DOCS_PRODUCTION_HOST, DOCS_TARGETS };
