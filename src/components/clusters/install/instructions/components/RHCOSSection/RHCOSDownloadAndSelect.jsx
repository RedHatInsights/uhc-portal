import React from 'react';
import PropTypes from 'prop-types';

import {
  MenuToggle,
  Select,
  SelectList,
  SelectOption,
  Split,
  SplitItem,
} from '@patternfly/react-core';

import { architectureOptions, tools } from '../../../../../../common/installLinks.mjs';
import DownloadButton from '../DownloadButton';

const RHCOSDownloadAndSelect = ({ token, pendoID, rhcosDownloads }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [selection, setSelection] = React.useState('x86');

  const selectedLabel =
    architectureOptions.find(({ value }) => value === selection)?.label ?? 'Select architecture';

  const downloadButtons = () => {
    const rhcosDownloadsArray = Array.isArray(rhcosDownloads) ? rhcosDownloads : [rhcosDownloads];

    const buttons = rhcosDownloadsArray.map((download) => {
      const { archURL, buttonText, name } = download;
      return (
        <SplitItem key={name}>
          <DownloadButton
            disabled={!!token.error}
            url={archURL[selection]}
            tool={tools.RHCOS}
            text={buttonText}
            name={name}
            pendoID={pendoID}
          />
        </SplitItem>
      );
    });

    return buttons;
  };

  const toggle = (toggleRef) => (
    <MenuToggle
      ref={toggleRef}
      onClick={() => setIsOpen(!isOpen)}
      isExpanded={isOpen}
      isFullWidth
      aria-label={`Select architecture: ${selectedLabel}`}
      className="form-select-menu-toggle"
    >
      {selectedLabel}
    </MenuToggle>
  );

  return (
    <Split hasGutter className="os-based-download">
      <SplitItem key="select-arch">
        <Select
          isOpen={isOpen}
          selected={selection}
          onSelect={(_event, value) => {
            setSelection(value);
            setIsOpen(false);
          }}
          onOpenChange={setIsOpen}
          toggle={toggle}
          shouldFocusToggleOnSelect
        >
          <SelectList aria-label="Architecture options">
            {architectureOptions.map(({ value, label }) => (
              <SelectOption key={`arch.${value}`} value={value}>
                {label}
              </SelectOption>
            ))}
          </SelectList>
        </Select>
      </SplitItem>
      <SplitItem key="download-buttons">
        <Split hasGutter>{downloadButtons()}</Split>
      </SplitItem>
    </Split>
  );
};

RHCOSDownloadAndSelect.propTypes = {
  token: PropTypes.object.isRequired,
  pendoID: PropTypes.string,
  rhcosDownloads: PropTypes.oneOfType([PropTypes.array, PropTypes.object]),
};

export default RHCOSDownloadAndSelect;
