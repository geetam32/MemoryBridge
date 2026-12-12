import { forwardRef, type CSSProperties, type TextareaHTMLAttributes } from 'react';
import { FormField, buildDescribedBy } from './FormField';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  helpText?: string;
  error?: string;
  fieldClassName?: string;
  fieldStyle?: CSSProperties;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  {
    id,
    label,
    helpText,
    error,
    required = false,
    disabled = false,
    rows = 4,
    className = '',
    fieldClassName = '',
    fieldStyle,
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
        <textarea
          ref={ref}
          id={fieldId}
          rows={rows}
          required={required}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={ariaInvalid ?? (invalid || undefined)}
          aria-describedby={buildDescribedBy(ariaDescribedBy, describedBy)}
          className={`ui-control ui-textarea ${invalid ? 'ui-control-error' : ''} ${className}`.trim()}
          {...props}
        />
      )}
    </FormField>
  );
});
