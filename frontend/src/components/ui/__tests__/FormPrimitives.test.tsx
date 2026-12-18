import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormField, SelectInput, TextArea, TextInput } from '../index';

describe('Shared Form Primitives', () => {
  it('associates TextInput label, help text, and error message via htmlFor and aria-describedby', () => {
    render(
      <TextInput
        label="Patient Name"
        helpText="Enter preferred name"
        error="Name is required"
        required
      />,
    );

    const input = screen.getByLabelText(/Patient Name/i);
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');

    const describedBy = input.getAttribute('aria-describedby') ?? '';
    const helpEl = screen.getByText('Enter preferred name');
    const errorEl = screen.getByRole('alert');
    expect(errorEl).toHaveTextContent('Name is required');
    expect(describedBy).toContain(helpEl.id);
    expect(describedBy).toContain(errorEl.id);
  });

  it('supports disabled and valid states on TextInput, SelectInput, and TextArea', () => {
    render(
      <div>
        <TextInput label="Disabled Field" value="Locked" disabled onChange={() => {}} />
        <SelectInput
          label="Relationship"
          defaultValue="daughter"
          options={[
            { value: 'daughter', label: 'Daughter' },
            { value: 'son', label: 'Son' },
          ]}
        />
        <TextArea label="Story Note" placeholder="Write a calm memory" />
      </div>,
    );

    const disabledInput = screen.getByLabelText('Disabled Field');
    expect(disabledInput).toBeDisabled();
    expect(disabledInput).not.toHaveAttribute('aria-invalid');

    const select = screen.getByLabelText('Relationship') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'son' } });
    expect(select.value).toBe('son');

    const textarea = screen.getByLabelText('Story Note') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Evening tea on the veranda' } });
    expect(textarea.value).toBe('Evening tea on the veranda');
  });

  it('supports render-prop FormField for custom controls', () => {
    render(
      <FormField label="Custom Time" helpText="24-hour format" error="Invalid time">
        {({ id, describedBy, invalid }) => (
          <input id={id} aria-describedby={describedBy} aria-invalid={invalid} />
        )}
      </FormField>,
    );

    const control = screen.getByLabelText('Custom Time');
    expect(control).toHaveAttribute('aria-invalid', 'true');
    expect(control.getAttribute('aria-describedby')).toContain('-help');
    expect(control.getAttribute('aria-describedby')).toContain('-error');
  });
});
