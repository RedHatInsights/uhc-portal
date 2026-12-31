import React from 'react';
import PropTypes from 'prop-types';

import { MenuToggle, Select, SelectList, SelectOption } from '@patternfly/react-core';

import { usePreviousProps } from '~/hooks/usePreviousProps';

const KMSKeyLocationComboBox = ({ selectedRegion, input, kmsRegionsArray }) => {
  const [isOpen, setIsOpen] = React.useState(false);

  React.useEffect(() => {
    input.onChange(input.value || selectedRegion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const prevSelectedRegion = usePreviousProps(selectedRegion);

  React.useEffect(() => {
    if (prevSelectedRegion !== selectedRegion) {
      input.onChange(input.value || selectedRegion);
    }
  }, [selectedRegion, input, prevSelectedRegion]);

  const toggle = (toggleRef) => (
    <MenuToggle
      ref={toggleRef}
      onClick={() => setIsOpen(!isOpen)}
      isExpanded={isOpen}
      isFullWidth
      aria-label="KMS location"
      className="form-select-menu-toggle"
    >
      {input.value}
    </MenuToggle>
  );

  return (
    <Select
      isOpen={isOpen}
      selected={input.value}
      onSelect={(_event, value) => {
        input.onChange(value);
        setIsOpen(false);
      }}
      onOpenChange={setIsOpen}
      toggle={toggle}
      shouldFocusToggleOnSelect
    >
      <SelectList>
        {kmsRegionsArray.map((location) => (
          <SelectOption key={location} value={location}>
            {location}
          </SelectOption>
        ))}
      </SelectList>
    </Select>
  );
};

KMSKeyLocationComboBox.propTypes = {
  input: PropTypes.object.isRequired,
  kmsRegionsArray: PropTypes.array,
  selectedRegion: PropTypes.string,
};

export default KMSKeyLocationComboBox;
