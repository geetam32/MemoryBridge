import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { APP_CONFIG } from '../../app/config';
import { useAppContext } from '../../app/providers';
import { AsyncErrorBlock, SuccessBanner } from '../../components/ui/AsyncStateBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { LanguageToggle } from '../../components/ui/LanguageToggle';
import { useAuth } from './useAuth';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export function LoginPage() {
  const { t, language } = useAppContext();
  const te = language === 'te';
  const { signIn, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/caregiver/dashboard';

  useEffect(() => {
    if (!loading && user) {
      navigate(redirectTo, { replace: true });
    }
  }, [loading, user, navigate, redirectTo]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setStatus('error');
      setErrorMessage(parsed.error.issues[0]?.message || 'Invalid credentials.');
      return;
    }

    setStatus('loading');
    setErrorMessage('');
    try {
      await signIn(parsed.data.email, parsed.data.password);
      setStatus('success');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 'var(--space-6)',
        background: 'linear-gradient(135deg, #FFF9EF 0%, #F3E5CC 100%)',
      }}
    >
      <div style={{ width: '100%', maxWidth: '440px', display: 'grid', gap: 'var(--space-4)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link to="/" style={{ fontWeight: 700, fontSize: '1.1rem' }}>
            ← {APP_CONFIG.BRAND_NAME}
          </Link>
          <LanguageToggle />
        </div>

        <Card padding="lg">
          <h1 style={{ marginTop: 0, fontSize: '1.6rem' }}>{t.signIn}</h1>
          <p style={{ color: 'var(--color-text-secondary)', marginTop: 0 }}>
            {te ? 'మీ సంరక్షకుల ఖాతాతో సైన్ ఇన్ చేయండి.' : 'Sign in with your caregiver account.'}
          </p>

          {status === 'error' ? (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <AsyncErrorBlock message={errorMessage} onRetry={() => setStatus('idle')} />
            </div>
          ) : null}

          {status === 'success' ? (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <SuccessBanner message="Signed in. Opening caregiver dashboard..." />
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate style={{ display: 'grid', gap: 'var(--space-4)' }}>
            <div>
              <label htmlFor="login-email" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
                {te ? 'ఇమెయిల్ చిరునామా' : 'Email address'}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                }}
              />
            </div>

            <div>
              <label htmlFor="login-password" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
                {te ? 'పాస్‌వర్డ్' : 'Password'}
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 44px 12px 14px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--color-border)',
                  }}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <Button type="submit" size="lg" disabled={status === 'loading'}>
              {status === 'loading' ? 'Signing in...' : t.signIn}
            </Button>
          </form>

          <p style={{ marginBottom: 0, marginTop: 'var(--space-5)', fontSize: '0.92rem' }}>
            {te ? 'కొత్త సంరక్షకులా?' : 'New caregiver?'} <Link to="/register">{t.register}</Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
