import { useId, type CSSProperties, type ReactNode } from 'react';

export interface FormFieldRenderProps {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
  disabled: boolean;
}

export interface FormFieldProps {
  id?: string;
  label: string;
  helpText?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode | ((props: FormFieldRenderProps) => ReactNode);
}

export function buildDescribedBy(...ids: Array<string | undefined | false>): string | undefined {
  const joined = ids.filter(Boolean).join(' ').trim();
  return joined.length > 0 ? joined : undefined;
}

export function FormField({
  id,
  label,
  helpText,
  error,
  required = false,
  disabled = false,
  className = '',
  style,
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? `field-${generatedId}`;
  const helpId = helpText ? `${fieldId}-help` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const invalid = Boolean(error);
  const describedBy = buildDescribedBy(helpId, errorId);

  return (
    <div
      className={`ui-field ${className}`.trim()}
      style={style}
      data-disabled={disabled ? 'true' : undefined}
    >
      <label htmlFor={fieldId} className="ui-label">
        <span>{label}</span>
        {required ? (
          <>
            <span className="ui-required" aria-hidden="true">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </>
        ) : null}
      </label>

      {typeof children === 'function'
        ? children({ id: fieldId, describedBy, invalid, required, disabled })
        : children}

      {helpText ? (
        <p id={helpId} className="ui-help">
          {helpText}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="ui-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
