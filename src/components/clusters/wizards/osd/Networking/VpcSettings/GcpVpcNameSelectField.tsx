import React from 'react';
import { FieldInputProps, FieldMetaProps } from 'formik';
import isEqual from 'lodash/isEqual';
import { useDispatch } from 'react-redux';

import {
  Alert,
  FormGroup,
  MenuToggle,
  MenuToggleElement,
  Select,
  SelectList,
  SelectOption,
} from '@patternfly/react-core';

import { CloudProviderType } from '~/components/clusters/wizards/common/constants';
import { getGcpCcsCredentials } from '~/components/clusters/wizards/common/utils/ccsCredentials';
import { useFormState } from '~/components/clusters/wizards/hooks';
import { FieldId } from '~/components/clusters/wizards/osd/constants';
import { FormGroupHelperText } from '~/components/common/FormGroupHelperText';
import { getGCPCloudProviderVPCs, LIST_VPCS } from '~/redux/actions/ccsInquiriesActions';
import { useGlobalState } from '~/redux/hooks/useGlobalState';
import { CloudVpc } from '~/types/clusters_mgmt.v1';

interface GcpVpcNameSelectFieldProps {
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

export const GcpVpcNameSelectField = ({
  input,
  placeholder,
  emptyPlaceholder,
  label,
  meta,
  helperText,
}: GcpVpcNameSelectFieldProps) => {
  const dispatch = useDispatch();
  const { values } = useFormState();
  const { vpcs } = useGlobalState((state) => state.ccsInquiries);
  const ccsCredentials = getGcpCcsCredentials(values);
  const { [FieldId.GcpAuthType]: gcpAuthType } = values;
  const region = values[FieldId.Region];
  const hasDependencies = !!(ccsCredentials && region);
  const matchesDependencies =
    vpcs.cloudProvider === CloudProviderType.Gcp &&
    isEqual(vpcs.credentials, ccsCredentials) &&
    vpcs.region === region;
  const showOptions = matchesDependencies && vpcs.fulfilled;
  const items = React.useMemo(() => vpcs?.data?.items || [], [vpcs?.data?.items]);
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
      const vpcItems: CloudVpc[] = vpcs.data?.items || [];
      return !vpcItems.some((item) => item.name === input.value.toString());
    }

    return false;
  }, [hasDependencies, input.value, matchesDependencies, vpcs.data?.items, vpcs.fulfilled]);

  React.useEffect(() => {
    if (hasDependencies && !matchesDependencies && !vpcs.pending) {
      dispatch(getGCPCloudProviderVPCs(LIST_VPCS, gcpAuthType, ccsCredentials, region));
    }

    if (isCurrentValueIrrelevant) {
      input.onChange('');
    }
  }, [
    input,
    hasDependencies,
    matchesDependencies,
    vpcs.pending,
    ccsCredentials,
    region,
    dispatch,
    isCurrentValueIrrelevant,
    gcpAuthType,
  ]);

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
          title="Failed to list existing VPCs using your Google Cloud credentials"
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
            ? items.map(({ name }: { name: string }) => (
                <SelectOption key={name} value={name}>
                  {name || ''}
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
