import React from 'react';
import { FieldInputProps, FieldMetaProps } from 'formik';
import isEqual from 'lodash/isEqual';

import {
  Alert,
  FormGroup,
  MenuToggle,
  MenuToggleElement,
  Select,
  SelectList,
  SelectOption,
} from '@patternfly/react-core';

import { getGcpCcsCredentials } from '~/components/clusters/wizards/common/utils/ccsCredentials';
import { useFormState } from '~/components/clusters/wizards/hooks';
import { FieldId } from '~/components/clusters/wizards/osd/constants';
import { FormGroupHelperText } from '~/components/common/FormGroupHelperText';
import { useGlobalState } from '~/redux/hooks/useGlobalState';
import { CloudVpc } from '~/types/clusters_mgmt.v1';

interface GcpVpcSubnetSelectFieldProps {
  input: FieldInputProps<string>;
  meta: FieldMetaProps<string>;
  placeholder: string;
  emptyPlaceholder: string;
  label: string;
  credentials: string;
  region: string;
  hasDependencies: boolean;
  matchesDependencies: boolean;
  helperText?: string;
}

export const GcpVpcSubnetSelectField = ({
  input,
  meta,
  label,
  placeholder,
  emptyPlaceholder,
  helperText,
}: GcpVpcSubnetSelectFieldProps) => {
  const { vpcs } = useGlobalState((state) => state.ccsInquiries);
  const {
    values,
    values: { [FieldId.Region]: region, [FieldId.VpcName]: vpcName },
  } = useFormState();
  const ccsCredentials = getGcpCcsCredentials(values);
  const hasDependencies = !!(ccsCredentials && region && vpcName);
  const matchesDependencies =
    vpcs.cloudProvider === 'gcp' &&
    isEqual(vpcs.credentials, ccsCredentials) &&
    vpcs.region === region;
  const showOptions = matchesDependencies && vpcs.fulfilled;
  const items = React.useMemo(() => {
    const selectedVPC = vpcs?.data?.items?.find((item: CloudVpc) => item.name === vpcName);
    return selectedVPC?.subnets || [];
  }, [vpcName, vpcs?.data?.items]);
  const [isOpen, setIsOpen] = React.useState(false);

  const isCurrentValueIrrelevant = React.useMemo(() => {
    if (!input.value) {
      // Blank/placeholder always legitimate.
      return false;
    }
    if (!hasDependencies) {
      // Can't make request.
      return true;
    }
    if (matchesDependencies && vpcs.fulfilled) {
      // Made request and current value is no longer valid.

      return !items.some((item: string) => item === input.value.toString());
    }
    return false;
  }, [hasDependencies, input.value, items, matchesDependencies, vpcs.fulfilled]);

  React.useEffect(() => {
    if (isCurrentValueIrrelevant) {
      input.onChange('');
    }
  }, [input, isCurrentValueIrrelevant]);

  const hasItems = showOptions && items.length > 0;
  const value = isCurrentValueIrrelevant ? '' : String(input.value ?? '');

  const toggleLabel = (() => {
    if (hasItems) {
      return value || placeholder;
    }
    if (vpcs.pending) {
      return 'Loading...';
    }
    if (showOptions && items.length === 0) {
      return emptyPlaceholder;
    }
    return '';
  })();

  const toggle = (toggleRef: React.Ref<MenuToggleElement>) => (
    <MenuToggle
      ref={toggleRef}
      onClick={() => setIsOpen(!isOpen)}
      isExpanded={isOpen}
      isDisabled={!hasItems}
      isFullWidth
      aria-label={label}
      className="form-select-menu-toggle"
      status={meta.touched && meta.error ? 'danger' : undefined}
    >
      {toggleLabel}
    </MenuToggle>
  );

  return (
    <FormGroup label={label} fieldId={input.name}>
      {matchesDependencies && vpcs.error && (
        <Alert
          variant="danger"
          isInline
          title="Failed to list existing VPC subnets using your Google Cloud credentials"
        >
          Verify that your entered service account details are correct
        </Alert>
      )}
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
            ? items.map((item: string) => (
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
