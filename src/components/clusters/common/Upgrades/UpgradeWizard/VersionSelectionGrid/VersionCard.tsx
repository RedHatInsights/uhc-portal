import React from 'react';

import {
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  CardTitle,
  Label,
  Spinner,
  Split,
  SplitItem,
  Tooltip,
} from '@patternfly/react-core';
import { InfoCircleIcon } from '@patternfly/react-icons/dist/esm/icons/info-circle-icon';
import { StarIcon } from '@patternfly/react-icons/dist/esm/icons/star-icon';

import { getReleaseNotesLink } from '~/common/ocpDocLinks.mjs';

import ExternalLink from '../../../../../common/ExternalLink';

interface VersionCardProps {
  isSelected?: boolean;
  isRecommended?: boolean;
  version: string;
  onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  onClick: (event: React.MouseEvent<HTMLInputElement>) => void;
  children?: React.ReactNode;
  isUnMetClusterAcknowledgements?: boolean;
  isPending?: boolean;
}

const VersionAcknowledgementPopover = (version: string): React.ReactElement => (
  <Tooltip
    content={`All clusters require an administrator acknowledgement before updating to OpenShift Container Platform ${version}`}
  >
    <Button icon={<InfoCircleIcon />} variant="link" isInline aria-label="more information" />
  </Tooltip>
);

const VersionCard = ({
  isSelected,
  isRecommended = false,
  version,
  onKeyDown,
  onClick,
  children,
  isUnMetClusterAcknowledgements,
  isPending = false,
}: VersionCardProps) => {
  const releaseNotesHref = getReleaseNotesLink(version);

  return (
    <Card
      className="version-card"
      id={version}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onClick={onClick}
      isCompact
      isSelectable
      isClickable
      isSelected={isSelected}
    >
      <CardHeader
        selectableActions={{
          name: 'upgrade-version',
          variant: 'single',
          selectableActionAriaLabelledby: version,
        }}
      >
        <CardTitle id={`card-title-${version}`}>
          <Split>
            <SplitItem>
              {isPending && isSelected && <Spinner size="lg" />} {version}{' '}
              {isUnMetClusterAcknowledgements && isSelected
                ? VersionAcknowledgementPopover(version)
                : null}
            </SplitItem>
            <SplitItem isFilled />
            {isRecommended && (
              <SplitItem>
                <Label color="blue" icon={<StarIcon />}>
                  Recommended
                </Label>
              </SplitItem>
            )}
          </Split>
        </CardTitle>
      </CardHeader>
      {children && <CardBody>{children}</CardBody>}
      <CardFooter>
        {releaseNotesHref ? (
          <ExternalLink
            href={releaseNotesHref}
            className="pf-c-button pf-m-link card-footer-button"
          >
            View release notes
          </ExternalLink>
        ) : null}
      </CardFooter>
    </Card>
  );
};

export default VersionCard;
