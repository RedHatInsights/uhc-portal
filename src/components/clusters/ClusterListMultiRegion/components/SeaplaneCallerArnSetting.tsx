import React, { useState } from 'react';

import {
  Button,
  FormGroup,
  InputGroup,
  InputGroupItem,
  TextInput,
  ToolbarItem,
} from '@patternfly/react-core';

import {
  getSeaplaneApiUrl,
  getSeaplaneCallerArn,
  SEAPLANE_CALLER_ARN_STORAGE_KEY,
} from '~/services/ssoClusterListApi';

const SeaplaneCallerArnSetting = () => {
  const [callerArn, setCallerArn] = useState(getSeaplaneCallerArn());
  const isConfigured = Boolean(getSeaplaneApiUrl());

  if (!isConfigured) {
    return null;
  }

  const applyCallerArn = () => {
    const value = callerArn.trim();
    if (value) {
      window.sessionStorage.setItem(SEAPLANE_CALLER_ARN_STORAGE_KEY, value);
      window.location.reload();
    }
  };

  const resetCallerArn = () => {
    window.sessionStorage.removeItem(SEAPLANE_CALLER_ARN_STORAGE_KEY);
    window.location.reload();
  };

  const hasSessionOverride = Boolean(
    window.sessionStorage.getItem(SEAPLANE_CALLER_ARN_STORAGE_KEY),
  );

  return (
    <ToolbarItem>
      <FormGroup label="Seaplane caller ARN" fieldId="seaplane-caller-arn" isInline>
        <InputGroup>
          <InputGroupItem isFill>
            <TextInput
              id="seaplane-caller-arn"
              value={callerArn}
              onChange={(_event, value) => setCallerArn(value)}
              aria-label="Seaplane caller ARN"
            />
          </InputGroupItem>
          <InputGroupItem>
            <Button
              variant="secondary"
              onClick={applyCallerArn}
              isDisabled={!callerArn.trim()}
            >
              Apply
            </Button>
          </InputGroupItem>
          {hasSessionOverride && (
            <InputGroupItem>
              <Button variant="link" onClick={resetCallerArn}>
                Reset
              </Button>
            </InputGroupItem>
          )}
        </InputGroup>
      </FormGroup>
    </ToolbarItem>
  );
};

export default SeaplaneCallerArnSetting;
