import React from 'react';

import {
  MenuToggle,
  MenuToggleElement,
  Select,
  SelectList,
  SelectOption,
} from '@patternfly/react-core';

import { allCategories, downloadsCategories } from './downloadsStructure';

type CategoryKey = (typeof allCategories)[number]['key'];

type DownloadsCategoryDropdownProps = {
  selectedCategory: CategoryKey;
  setCategory: (selectedCategory: CategoryKey) => void;
};

const DownloadsCategoryDropdown = ({
  selectedCategory,
  setCategory,
}: DownloadsCategoryDropdownProps) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const categories = downloadsCategories();
  const selectedLabel =
    categories.find((category) => category.key === selectedCategory)?.title ?? selectedCategory;

  const toggle = (toggleRef: React.Ref<MenuToggleElement>) => (
    <MenuToggle
      ref={toggleRef}
      onClick={() => setIsOpen(!isOpen)}
      isExpanded={isOpen}
      isFullWidth
      aria-label={`Select category: ${selectedLabel}`}
      data-testid="downloads-category-dropdown"
    >
      {selectedLabel}
    </MenuToggle>
  );

  return (
    <Select
      isOpen={isOpen}
      selected={selectedCategory}
      onSelect={(_event, selection) => {
        setCategory(selection as CategoryKey);
        setIsOpen(false);
      }}
      onOpenChange={setIsOpen}
      toggle={toggle}
      shouldFocusToggleOnSelect
    >
      <SelectList aria-label="Download category options">
        {categories.map((category) => (
          <SelectOption key={category.key} value={category.key}>
            {category.title}
          </SelectOption>
        ))}
      </SelectList>
    </Select>
  );
};

export default DownloadsCategoryDropdown;
