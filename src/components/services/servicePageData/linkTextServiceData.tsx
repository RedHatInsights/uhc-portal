import React from 'react';

import { Label } from '@patternfly/react-core';

import ExternalLink from '~/components/common/ExternalLink';

import docLinks from '../../../common/docLinks.mjs';
import installLinks from '../../../common/installLinks.mjs';

type TextLabelLinkItem = {
  listItemText: string;
  listItemLabel: React.ReactNode;
  listItemLink: React.ReactNode;
};

export type LinkTextLabelLinkCardContents = {
  cardClassName: string;
  textLabelLinkItems: TextLabelLinkItem[];
};

export const osdLinkTextLabelLinkCardContents: LinkTextLabelLinkCardContents = {
  cardClassName: 'pf-v6-u-mb-lg',
  textLabelLinkItems: [
    {
      listItemText: 'Red Hat OpenShift Dedicated on Google Cloud Marketplace',
      listItemLabel: <Label color="yellow">Documentation</Label>,
      listItemLink: (
        <ExternalLink href={installLinks.OSD_GOOGLE_MARKETPLACE}>Learn More</ExternalLink>
      ),
    },
    {
      listItemText: 'Red Hat OpenShift Dedicated Interactive Walkthrough',
      listItemLabel: <Label color="green">Walkthrough</Label>,
      listItemLink: <ExternalLink href={docLinks.LEARN_MORE_OSD}>Learn More</ExternalLink>,
    },
    {
      listItemText: 'How to get started with OpenShift Dedicated on Google Cloud Marketplace',
      listItemLabel: <Label color="yellow">Quickstart</Label>,
      listItemLink: <ExternalLink href={docLinks.OSD_QUICKSTART}>Learn More</ExternalLink>,
    },
  ],
};

type RosaCardDocLinks = {
  ROSA_QUICKSTART: string;
};

type RosaCardSupportLinks = {
  ROSA_CP_DOCS: string;
  ROSA_TROUBLESHOOTING_INSTALLATIONS: string;
  ROSA_DEFINITION_DOC: string;
};

export const getRosaLinkTextLabelLinkCardContents = (
  docLinks: RosaCardDocLinks,
  supportLinks: RosaCardSupportLinks,
): LinkTextLabelLinkCardContents => ({
  cardClassName: 'pf-v6-u-mb-lg',
  textLabelLinkItems: [
    {
      listItemText: 'Product Documentation for Red Hat OpenShift Service on AWS',
      listItemLabel: <Label color="yellow">Documentation</Label>,
      listItemLink: <ExternalLink href={supportLinks.ROSA_CP_DOCS}>Learn More</ExternalLink>,
    },
    {
      listItemText: 'Red Hat OpenShift Service on AWS quickstart guide',
      listItemLabel: <Label color="green">Quickstart</Label>,
      listItemLink: <ExternalLink href={docLinks.ROSA_QUICKSTART}>Learn More</ExternalLink>,
    },
    {
      listItemText: 'Troubleshooting installations',
      listItemLabel: <Label color="yellow">Documentation</Label>,
      listItemLink: (
        <ExternalLink href={supportLinks.ROSA_TROUBLESHOOTING_INSTALLATIONS}>
          Learn More
        </ExternalLink>
      ),
    },
    {
      listItemText: 'Red Hat OpenShift Service on AWS service definition',
      listItemLabel: <Label color="yellow">Documentation</Label>,
      listItemLink: <ExternalLink href={supportLinks.ROSA_DEFINITION_DOC}>Learn More</ExternalLink>,
    },
  ],
});
