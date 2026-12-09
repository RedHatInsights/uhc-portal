import React from 'react';

import docLinks from '~/common/docLinks.mjs';
import docLinksCms from '~/common/docLinksCms.mjs';
import { NEW_DOCS_CMS } from '~/queries/featureGates/featureConstants';
import { mockUseFeatureGate, render, screen } from '~/testUtils';

import SecurityGroupsNoChangeAlert from './SecurityGroupsNoChangeAlert';

describe('<SecurityGroupsNoChangeAlert />', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Alert action link', () => {
    it.each([
      ['classic', true, false, docLinks.ROSA_CLASSIC_SECURITY_GROUPS],
      ['hypershift', true, true, docLinks.ROSA_SECURITY_GROUPS],
      ['OSD', false, false, docLinks.OSD_SECURITY_GROUPS],
    ])(
      'renders the correct security groups link for %s cluster',
      (fieldLabel, isRosa, isHypershift, expectedLink) => {
        render(<SecurityGroupsNoChangeAlert isRosa={isRosa} isHypershift={isHypershift} />);

        const link = screen.getByRole('link', { name: /View more information/i });

        expect(link).toHaveAttribute('href', expectedLink);
      },
    );

    it('links to the CMS security groups doc when the CMS docs flag is on', () => {
      mockUseFeatureGate([[NEW_DOCS_CMS, true]]);

      render(<SecurityGroupsNoChangeAlert isRosa={false} isHypershift={false} />);

      expect(screen.getByRole('link', { name: /View more information/i })).toHaveAttribute(
        'href',
        docLinksCms.OSD_SECURITY_GROUPS,
      );
    });
  });
});
