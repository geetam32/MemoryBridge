import { forwardRef, type CSSProperties, type ReactNode, type SelectHTMLAttributes } from 'react';
import { FormField, buildDescribedBy } from './FormField';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectInputProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  helpText?: string;
  error?: string;
  options?: SelectOption[];
  placeholder?: string;
  fieldClassName?: string;
  fieldStyle?: CSSProperties;
  children?: ReactNode;
}

export const SelectInput = forwardRef<HTMLSelectElement, SelectInputProps>(function SelectInput(
  {
    id,
    label,
    helpText,
    error,
    options,
    placeholder,
    required = false,
    disabled = false,
    className = '',
    fieldClassName = '',
    fieldStyle,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
    children,
    ...props
  },
  ref,
) {
  return (
    <FormField
      id={id}
      label={label}
      helpText={helpText}
      error={error}
      required={required}
      disabled={disabled}
      className={fieldClassName}
      style={fieldStyle}
    >
      {({ id: fieldId, describedBy, invalid }) => (
        <select
          ref={ref}
          id={fieldId}
          required={required}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={ariaInvalid ?? (invalid || undefined)}
          aria-describedby={buildDescribedBy(ariaDescribedBy, describedBy)}
          className={`ui-control ui-select ${invalid ? 'ui-control-error' : ''} ${className}`.trim()}
          {...props}
        >
          {placeholder ? (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          ) : null}
          {options
            ? options.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </option>
              ))
            : children}
        </select>
      )}
    </FormField>
  );
});
