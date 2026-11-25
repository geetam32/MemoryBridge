import { useState } from 'react';
import type { AsyncStatus } from '../types';

/**
 * Helper hook for demonstrating and handling loading, empty, error, and success states.
 */
export function useAsyncState(initial: AsyncStatus = 'success') {
  const [status, setStatus] = useState<AsyncStatus>(initial);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const simulateLoad = (nextStatus: AsyncStatus = 'success') => {
    setStatus('loading');
    setErrorMessage(null);
    window.setTimeout(() => {
      if (nextStatus === 'error') {
        setErrorMessage('We could not reach the server right now. Please try again.');
      }
      setStatus(nextStatus);
    }, 500);
  };

  return { status, setStatus, errorMessage, simulateLoad };
}
