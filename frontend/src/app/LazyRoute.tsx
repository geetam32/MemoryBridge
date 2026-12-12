import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { AsyncErrorBlock, AsyncLoadingBlock } from '../components/ui/AsyncStateBar';
import { PatientErrorState, PatientLoadingState } from '../components/patient/shared/PatientStates';
import type { Language } from '../types';

export type LazyRouteVariant = 'caregiver' | 'patient' | 'public';

const LAZY_ROUTE_STRINGS: Record<
  Language,
  {
    loadingLabel: string;
    chunkErrorMessage: string;
  }
> = {
  en: {
    loadingLabel: 'Loading view...',
    chunkErrorMessage: 'Unable to load this view. Please check your connection and try again.',
  },
  te: {
    loadingLabel: 'పేజీ లోడ్ అవుతోంది...',
    chunkErrorMessage: 'ఈ పేజీని లోడ్ చేయడం సాధ్యం కాలేదు. దయచేసి మళ్లీ ప్రయత్నించండి.',
  },
};

interface LazyRouteErrorBoundaryProps {
  children: ReactNode;
  variant: LazyRouteVariant;
  errorMessage: string;
  onRetry?: () => void;
}

interface LazyRouteErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Catches dynamic-import chunk load failures and unexpected render errors
 * inside lazy-loaded routes so users never encounter a blank screen.
 */
export class LazyRouteErrorBoundary extends Component<
  LazyRouteErrorBoundaryProps,
  LazyRouteErrorBoundaryState
> {
  state: LazyRouteErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  static getDerivedStateFromError(error: Error): LazyRouteErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('[LazyRoute] Failed to render lazy route:', error, info);
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
    this.props.onRetry?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.variant === 'patient') {
        return <PatientErrorState onRetry={this.handleRetry} />;
      }

      return (
        <div style={{ padding: 'var(--space-6, 24px)' }}>
          <AsyncErrorBlock message={this.props.errorMessage} onRetry={this.handleRetry} />
        </div>
      );
    }

    return this.props.children;
  }
}

export interface LazyRouteProps {
  children: ReactNode;
  variant?: LazyRouteVariant;
  label?: string;
  language?: Language;
  onRetry?: () => void;
}

/**
 * Wraps a lazy-loaded route element in an accessible loading Suspense boundary
 * and a chunk-failure ErrorBoundary tailored to caregiver, patient, or public shells.
 */
export function LazyRoute({
  children,
  variant = 'caregiver',
  label,
  language = 'en',
  onRetry,
}: LazyRouteProps) {
  const strings = LAZY_ROUTE_STRINGS[language];
  const loadingLabel = label || strings.loadingLabel;

  const fallback =
    variant === 'patient' ? (
      <PatientLoadingState message={label} />
    ) : (
      <div role="status" aria-live="polite" style={{ padding: 'var(--space-6, 24px)' }}>
        <AsyncLoadingBlock label={loadingLabel} />
      </div>
    );

  return (
    <LazyRouteErrorBoundary
      variant={variant}
      errorMessage={strings.chunkErrorMessage}
      onRetry={onRetry}
    >
      <Suspense fallback={fallback}>{children}</Suspense>
    </LazyRouteErrorBoundary>
  );
}
