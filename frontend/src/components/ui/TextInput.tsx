import { forwardRef, type CSSProperties, type InputHTMLAttributes } from 'react';
import { FormField, buildDescribedBy } from './FormField';

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string;
  helpText?: string;
  error?: string;
  fieldClassName?: string;
  fieldStyle?: CSSProperties;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  {
    id,
    label,
    helpText,
    error,
    required = false,
    disabled = false,
    className = '',
    fieldClassName = '',
    fieldStyle,
    type = 'text',
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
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
        <input
          ref={ref}
          id={fieldId}
          type={type}
          required={required}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={ariaInvalid ?? (invalid || undefined)}
          aria-describedby={buildDescribedBy(ariaDescribedBy, describedBy)}
          className={`ui-control ${invalid ? 'ui-control-error' : ''} ${className}`.trim()}
          {...props}
        />
      )}
    </FormField>
  );
});
