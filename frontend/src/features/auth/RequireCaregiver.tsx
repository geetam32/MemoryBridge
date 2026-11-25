import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AsyncLoadingBlock } from '../../components/ui/AsyncStateBar';
import { useAuth } from './useAuth';

export function RequireCaregiver({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: 'var(--space-10)' }}>
        <AsyncLoadingBlock />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
