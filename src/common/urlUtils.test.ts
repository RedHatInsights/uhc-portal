import docLinks from '~/common/docLinks.mjs';
import installLinks from '~/common/installLinks.mjs';
import supportLinks from '~/common/supportLinks.mjs';
import {
  DOCS_PREVIEW_HOST,
  DOCS_PRODUCTION_HOST,
  getAllExternalLinks,
} from '~/common/urlUtils.mjs';

const previewUrl = (url: string) => `${DOCS_PREVIEW_HOST}${url.slice(DOCS_PRODUCTION_HOST.length)}`;

const isCurrentDocsUrl = (url: string) => {
  const path = new URL(url).pathname.replace(/\/+$/, '');
  return path.endsWith('/current') || path.includes('/current/');
};

describe('getAllExternalLinks', () => {
  it('returns the doc URLs stored in the link modules', async () => {
    const urls = await getAllExternalLinks();

    expect(urls).toContain(docLinks.OSD_UPGRADES);
    expect(urls).toContain(docLinks.ROSA_CLI_DOCS);
    expect(urls).toContain(supportLinks.ROSA_CP_DOCS);
    expect(urls).toContain(installLinks.LOG_FORWARDING_DOCS);
    expect(urls).toContain(docLinks.OSD_PRIVATE_CLUSTER);
    expect(urls.some((url) => url.startsWith(`${DOCS_PREVIEW_HOST}/`))).toBe(false);
  });

  it('rewrites /current doc URLs onto the preview host', async () => {
    const stored = await getAllExternalLinks();
    const urls = await getAllExternalLinks('preview');
    const previewLinks = urls.filter((url) => url.startsWith(`${DOCS_PREVIEW_HOST}/`));
    const currentLinks = stored.filter(isCurrentDocsUrl);

    expect(urls).toContain(previewUrl(docLinks.OSD_UPGRADES));
    expect(urls).toContain(previewUrl(docLinks.ROSA_CLI_DOCS));
    expect(urls).toContain(previewUrl(supportLinks.ROSA_DEFINITION_DOC));
    expect(urls).toContain(previewUrl(installLinks.LOG_FORWARDING_DOCS));
    expect(urls).toContain(previewUrl(supportLinks.ROSA_CP_DOCS));
    expect(urls).not.toContain(docLinks.OSD_UPGRADES);
    expect(urls).toContain(previewUrl(docLinks.OSD_PRIVATE_CLUSTER));
    expect(urls).not.toContain(docLinks.OSD_PRIVATE_CLUSTER);
    expect(urls).toContain(docLinks.ROSA_SECURITY_GROUPS);
    expect(previewLinks).toHaveLength(new Set(currentLinks).size);
  });

  it('rejects an unknown docs target', async () => {
    await expect(getAllExternalLinks('staging')).rejects.toThrow('Unknown docs target "staging"');
  });
});
