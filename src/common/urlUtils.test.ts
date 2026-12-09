import docLinks from '~/common/docLinks.mjs';
import docLinksCms from '~/common/docLinksCms.mjs';
import installLinks from '~/common/installLinks.mjs';
import installLinksCms from '~/common/installLinksCms.mjs';
import supportLinks from '~/common/supportLinks.mjs';
import supportLinksCms from '~/common/supportLinksCms.mjs';
import {
  DOCS_PREVIEW_HOST,
  DOCS_PRODUCTION_HOST,
  getAllExternalLinks,
} from '~/common/urlUtils.mjs';

const previewUrl = (url: string) => `${DOCS_PREVIEW_HOST}${url.slice(DOCS_PRODUCTION_HOST.length)}`;

const cmsUrls = [
  ...Object.values(docLinksCms),
  ...Object.values(supportLinksCms),
  ...Object.values(installLinksCms),
];

describe('getAllExternalLinks', () => {
  it('returns legacy docs URLs by default', async () => {
    const urls = await getAllExternalLinks();

    expect(urls).toContain(docLinks.OSD_UPGRADES);
    expect(urls).not.toContain(docLinksCms.OSD_UPGRADES);
    expect(urls.some((url) => url.startsWith(`${DOCS_PREVIEW_HOST}/`))).toBe(false);
  });

  it('replaces mapped links with published CMS URLs when the docs target is cms', async () => {
    const urls = await getAllExternalLinks('cms');

    expect(urls).toContain(docLinksCms.OSD_UPGRADES);
    expect(urls).toContain(supportLinksCms.ROSA_DEFINITION_DOC);
    expect(urls).toContain(installLinksCms.LOG_FORWARDING_DOCS);
    expect(urls).not.toContain(docLinks.OSD_UPGRADES);
    expect(urls).not.toContain(supportLinks.ROSA_DEFINITION_DOC);
    expect(urls).not.toContain(installLinks.LOG_FORWARDING_DOCS);
    expect(urls).toContain(docLinks.ROSA_MONITORING);
  });

  it('checks mapped links on the preview host when the docs target is preview', async () => {
    const urls = await getAllExternalLinks('preview');
    const previewLinks = urls.filter((url) => url.startsWith(`${DOCS_PREVIEW_HOST}/`));

    expect(urls).toContain(previewUrl(docLinksCms.OSD_UPGRADES));
    expect(urls).toContain(previewUrl(supportLinksCms.ROSA_DEFINITION_DOC));
    expect(urls).toContain(previewUrl(installLinksCms.LOG_FORWARDING_DOCS));
    expect(urls).not.toContain(docLinksCms.OSD_UPGRADES);
    expect(urls).not.toContain(docLinks.OSD_UPGRADES);
    expect(urls).toContain(docLinks.ROSA_MONITORING);
    expect(previewLinks).toHaveLength(new Set(cmsUrls).size);
  });

  it('rejects an unknown docs target', async () => {
    await expect(getAllExternalLinks('staging')).rejects.toThrow('Unknown docs target "staging"');
  });
});
