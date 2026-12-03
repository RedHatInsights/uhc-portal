import React from 'react';

import { checkAccessibility, render, screen, within } from '~/testUtils';

import DynamicSelect from './DynamicSelect';

type DynamicSelectProps = React.ComponentProps<typeof DynamicSelect>;

describe('<DynamicSelect>', () => {
  const loadData = jest.fn();
  const onChange = jest.fn();
  const onBlur = jest.fn();

  const baseProps = {
    loadData,
    input: {
      onChange,
      onBlur,
      value: '',
      name: 'myName',
    },
    meta: {
      invalid: false,
      error: '',
      touched: false,
    },
    label: 'Label',
    placeholder: 'Select foo',
    emptyAlertTitle: 'No foos',
    noDependenciesPlaceholder: 'Must select bar first',
    requestErrorTitle: 'Failed listing foos',
    hasDependencies: true,
    matchesDependencies: true,
    requestStatus: {
      pending: false,
      fulfilled: false,
      error: false,
    },
    items: ['Foo', 'Bar'],
  } as DynamicSelectProps;

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('displays disabled toggle with no dependencies', async () => {
    const { container } = render(<DynamicSelect {...baseProps} hasDependencies={false} />);

    const toggle = screen.getByRole('button', { name: 'Label' });
    expect(toggle).toHaveTextContent('Must select bar first');
    expect(toggle).toBeDisabled();
    expect(loadData).not.toHaveBeenCalled();
    await checkAccessibility(container);
  });

  it('loading label is shown during loading and disappears when loading is complete', async () => {
    const { rerender, user } = render(<DynamicSelect {...baseProps} matchesDependencies={false} />);
    expect(loadData).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Label' })).not.toHaveTextContent('Loading...');

    // loading has started
    const loadingProps = {
      ...baseProps,
      requestStatus: { pending: true, fulfilled: false, error: false },
      matchesDependencies: true,
    } as DynamicSelectProps;

    rerender(<DynamicSelect {...loadingProps} />);

    expect(screen.getByRole('button', { name: 'Label' })).toHaveTextContent('Loading...');
    expect(screen.getByRole('button', { name: 'Label' })).toBeDisabled();

    // loading is complete
    const fulfilledProps = {
      ...baseProps,
      requestStatus: { pending: false, fulfilled: true, error: false },
      matchesDependencies: true,
    } as DynamicSelectProps;

    rerender(<DynamicSelect {...fulfilledProps} />);

    const toggle = screen.getByRole('button', { name: 'Label' });
    expect(toggle).toHaveTextContent('Select foo');
    expect(toggle).toBeEnabled();

    await user.click(toggle);
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(screen.getByRole('option', { name: 'Foo' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Bar' })).toBeInTheDocument();
    expect(loadData).toHaveBeenCalledTimes(1); // AKA loadData has not been called again since initial render
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });

  it('empty option and error is shown when no data is returned', () => {
    const emptyDataProps = {
      ...baseProps,
      requestStatus: { pending: false, fulfilled: true, error: false },
      items: [],
    } as DynamicSelectProps;

    render(<DynamicSelect {...emptyDataProps} />);
    expect(loadData).not.toHaveBeenCalled();

    expect(screen.getByRole('button', { name: 'Label' })).toBeDisabled();

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(within(screen.getByRole('alert')).getByText('No foos', { exact: false }));
  });

  it('displays a disabled toggle when there is an error but untouched', () => {
    const untouchedProps = {
      ...baseProps,
      meta: { invalid: true, error: 'Bad!', touched: false },
      hasDependencies: false,
    } as DynamicSelectProps;

    render(<DynamicSelect {...untouchedProps} />);

    expect(screen.getByRole('button', { name: 'Label' })).toHaveTextContent(
      'Must select bar first',
    );
    expect(screen.queryByText('Bad!')).not.toBeInTheDocument();
  });

  it('error, touched', () => {
    const touchedProps = {
      ...baseProps,
      meta: { invalid: true, error: 'Bad!', touched: true },
      hasDependencies: false,
    } as DynamicSelectProps;

    render(<DynamicSelect {...touchedProps} />);

    // TODO the error is set as aria-hidden and is not accessible to assistive technologies
    // TODO the error text is not programmatically tied (via the aria-describedby attribute) tied to the select input
    expect(screen.getByText('Bad!')).toBeInTheDocument();
  });

  it('resets when selected value no longer valid option', async () => {
    const newProps = {
      ...baseProps,
      requestStatus: { pending: false, fulfilled: true, error: false },
      input: { value: 'Foo', onChange, onBlur, name: 'myName' },
    } as DynamicSelectProps;

    const { rerender, user } = render(<DynamicSelect {...newProps} />);
    expect(loadData).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();

    const changedProps = {
      ...newProps,
      items: ['Bar', 'Baz'],
    };

    rerender(<DynamicSelect {...changedProps} />);
    expect(onChange).toHaveBeenCalledWith('');

    const setInputProps = {
      ...changedProps,
      input: { value: '', onChange, onBlur, name: 'myName' },
    };

    rerender(<DynamicSelect {...setInputProps} />);

    await user.click(screen.getByRole('button', { name: 'Label' }));

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);

    expect(options[0]).toHaveTextContent('Bar');
    expect(options[1]).toHaveTextContent('Baz');
  });

  it('calls onChange with the selected item when an option is chosen', async () => {
    const fulfilledProps = {
      ...baseProps,
      requestStatus: { pending: false, fulfilled: true, error: false },
    } as DynamicSelectProps;

    const { user } = render(<DynamicSelect {...fulfilledProps} />);

    await user.click(screen.getByRole('button', { name: 'Label' }));
    await user.click(screen.getByRole('option', { name: 'Foo' }));

    expect(onChange).toHaveBeenCalledWith('Foo');
  });

  it('resets on lost dependencies', () => {
    const fulfilledProps = {
      ...baseProps,
      input: { value: 'Foo', onChange, onBlur, name: 'myName' },
      requestStatus: { pending: false, fulfilled: true, error: false },
    } as DynamicSelectProps;

    const { rerender } = render(<DynamicSelect {...fulfilledProps} />);
    expect(loadData).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();

    const noDependenciesProps = {
      ...fulfilledProps,
      hasDependencies: false,
      matchesDependencies: false,
    };
    rerender(<DynamicSelect {...noDependenciesProps} />);
    expect(onChange).toHaveBeenCalledWith('');

    const setInputProps = {
      ...noDependenciesProps,
      input: { value: '', onChange, onBlur, name: 'myName' },
    };

    rerender(<DynamicSelect {...setInputProps} />);
    expect(screen.getByRole('button', { name: 'Label' })).toHaveTextContent(
      'Must select bar first',
    );
  });
});
