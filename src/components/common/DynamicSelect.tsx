import React from 'react';
import { FieldInputProps, FieldMetaProps } from 'formik';

import {
  Alert,
  Button,
  Content,
  FormGroup,
  MenuToggle,
  MenuToggleElement,
  Select,
  SelectList,
  SelectOption,
} from '@patternfly/react-core';

import { FormGroupHelperText } from '~/components/common/FormGroupHelperText';
import { PromiseReducerState } from '~/redux/stateTypes';

import ErrorBox from './ErrorBox';

type Props = {
  input: FieldInputProps<string>;
  meta: Pick<FieldMetaProps<string>, 'error' | 'touched'>;
  isRequired?: boolean;
  label: string;
  labelIcon?: React.ReactElement;
  helperText?: string;
  placeholder: string;
  emptyAlertTitle?: React.ReactNode;
  emptyAlertBody?: React.ReactNode;
  refreshButtonText?: React.ReactNode;
  noDependenciesPlaceholder?: string;
  requestErrorTitle: string;
  hasDependencies: boolean;
  matchesDependencies: boolean;
  loadData: () => void;
  requestStatus: PromiseReducerState;
  items: string[];
};

/**
 * Generic select field whose options are fetched dynamically, and might depend on other fields.
 * Concrete behavior to be injected via props.
 */
const DynamicSelect = ({
  input,
  meta,
  isRequired,
  label,
  labelIcon,
  helperText,
  placeholder,
  emptyAlertTitle,
  emptyAlertBody,
  refreshButtonText,
  noDependenciesPlaceholder,
  requestErrorTitle,
  hasDependencies,
  matchesDependencies,
  loadData,
  requestStatus,
  items,
}: Props) => {
  const [isOpen, setIsOpen] = React.useState(false);

  const currentValueIrrelevant = React.useCallback(() => {
    if (!input.value) {
      // Blank/placeholder always legitimate.
      return false;
    }
    if (!hasDependencies) {
      // Can't make request.
      return true;
    }
    if (matchesDependencies && requestStatus.fulfilled) {
      // Made request and current value is no longer valid.
      return !items.includes(input.value);
    }
    return false;
  }, [hasDependencies, input.value, matchesDependencies, requestStatus.fulfilled, items]);

  React.useEffect(() => {
    if (hasDependencies && !matchesDependencies && !requestStatus.pending) {
      loadData();
    }

    if (currentValueIrrelevant()) {
      input.onChange('');
    }
  }, [
    input,
    hasDependencies,
    matchesDependencies,
    requestStatus.pending,
    loadData,
    currentValueIrrelevant,
  ]);

  const show = matchesDependencies && requestStatus.fulfilled;
  const hasItems = show && items.length > 0;
  const isDisabled = !hasItems;

  let error = null;
  if (show && items.length === 0) {
    error = (
      <Alert isInline variant="danger" title={emptyAlertTitle} role="alert">
        <Content>
          {emptyAlertBody}
          {refreshButtonText && (
            <Content component="p">
              <Button variant="secondary" onClick={loadData}>
                {refreshButtonText}
              </Button>
            </Content>
          )}
        </Content>
      </Alert>
    );
  } else if (matchesDependencies && requestStatus.error) {
    error = <ErrorBox message={requestErrorTitle} response={requestStatus} />;
  }

  // Prevent selecting a stale option when valid options changed.
  // https://github.com/patternfly/patternfly-react/issues/5687
  const value = currentValueIrrelevant() ? '' : input.value;

  const toggleLabel = (() => {
    if (hasItems) {
      return value || placeholder;
    }
    if (requestStatus.pending) {
      return 'Loading...';
    }
    if (show && items.length === 0) {
      return '';
    }
    if (matchesDependencies && requestStatus.error) {
      return '';
    }
    return noDependenciesPlaceholder || '';
  })();

  const toggle = (toggleRef: React.Ref<MenuToggleElement>) => (
    <MenuToggle
      ref={toggleRef}
      name={input.name}
      onBlur={input.onBlur}
      onClick={() => setIsOpen(!isOpen)}
      isExpanded={isOpen}
      isDisabled={isDisabled}
      isFullWidth
      aria-label={label}
      className="form-select-menu-toggle"
      status={meta.touched && meta.error ? 'danger' : undefined}
    >
      {toggleLabel}
    </MenuToggle>
  );

  return (
    <FormGroup label={label} labelHelp={labelIcon} fieldId={input.name} isRequired={isRequired}>
      {error}
      <Select
        isOpen={isOpen}
        selected={value}
        onSelect={(_event, selection) => {
          input.onChange(String(selection));
          setIsOpen(false);
        }}
        onOpenChange={setIsOpen}
        toggle={toggle}
        shouldFocusToggleOnSelect
        isScrollable
        maxMenuHeight="20em"
      >
        <SelectList>
          {hasItems
            ? items.map((item) => (
                <SelectOption key={item} value={item}>
                  {item}
                </SelectOption>
              ))
            : null}
        </SelectList>
      </Select>

      <FormGroupHelperText touched={meta.touched} error={meta.error}>
        {helperText}
      </FormGroupHelperText>
    </FormGroup>
  );
};

export default DynamicSelect;
