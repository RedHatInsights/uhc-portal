// This module has .mjs extension to simplify importing from NodeJS scripts.
// Utility functions for URL handling across link files

import { combineAndSortLinks } from './linkUtils.mjs';

const DOCS_PRODUCTION_HOST = 'https://docs.redhat.com';
const DOCS_PREVIEW_HOST = 'https://content-preview.docs.redhat.com';

/** @type {readonly ['published', 'preview']} */
const DOCS_TARGETS = ['published', 'preview'];

/**
 * @param {string} value
 * @returns {value is 'published' | 'preview'}
 */
const isDocsTarget = (value) => value === 'published' || value === 'preview';

/**
 * CMS doc URLs use /current. Older /4/html links stay on docs.redhat.com.
 * @param {string} url
 * @returns {boolean}
 */
const isCurrentDocsUrl = (url) => {
  if (!url.startsWith(`${DOCS_PRODUCTION_HOST}/`)) {
    return false;
  }
  const path = new URL(url).pathname.replace(/\/+$/, '');
  return path.endsWith('/current') || path.includes('/current/');
};

/**
 * @param {string} url
 * @returns {string}
 */
const toPreviewUrl = (url) => {
  if (!isCurrentDocsUrl(url)) {
    return url;
  }
  return `${DOCS_PREVIEW_HOST}${url.slice(DOCS_PRODUCTION_HOST.length)}`;
};

/**
 * Gets all external link URLs from installLinks, supportLinks and docLinks.
 * docsTarget selects the host for /current doc URLs:
 * - published (default): the URLs stored in the link modules
 * - preview: those /current URLs on content-preview.docs.redhat.com
 * Links that still use /4/html stay on docs.redhat.com in both modes.
 * @param {string} [docsTarget]
 * @returns {Promise<Array<string>>} - Sorted array of all unique external link URLs
 */
export const getAllExternalLinks = async (docsTarget = 'published') => {
  if (!isDocsTarget(docsTarget)) {
    throw new Error(`Unknown docs target "${docsTarget}". Expected ${DOCS_TARGETS.join(', ')}.`);
  }

  const { getLinks: getInstallLinks } = await import('./installLinks.mjs');
  const { getLinks: getSupportLinks } = await import('./supportLinks.mjs');
  const { getLinks: getDocLinks } = await import('./docLinks.mjs');

  const installLinks = await getInstallLinks();
  const supportLinks = await getSupportLinks();
  const docLinks = await getDocLinks();
  const urls = combineAndSortLinks(installLinks, supportLinks, docLinks);

  if (docsTarget === 'preview') {
    return combineAndSortLinks(urls.map(toPreviewUrl));
  }

  return urls;
};

export { DOCS_PREVIEW_HOST, DOCS_PRODUCTION_HOST, DOCS_TARGETS };
