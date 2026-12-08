import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { APP_CONFIG } from '../../app/config';
import { useAppContext } from '../../app/providers';
import { AsyncErrorBlock, SuccessBanner } from '../../components/ui/AsyncStateBar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { LanguageToggle } from '../../components/ui/LanguageToggle';
import { useAuth } from './useAuth';

const registerSchema = z.object({
  displayName: z.string().trim().min(2, 'Please enter your name (at least 2 characters).'),
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export function RegisterPage() {
  const { t } = useAppContext();
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = registerSchema.safeParse({ displayName, email, password });
    if (!parsed.success) {
      setStatus('error');
      setStatusMessage(parsed.error.issues[0]?.message || 'Please check your details.');
      return;
    }

    setStatus('loading');
    setStatusMessage('');
    try {
      const { needsEmailConfirmation } = await signUp(
        parsed.data.email,
        parsed.data.password,
        parsed.data.displayName,
      );
      setStatus('success');
      if (needsEmailConfirmation) {
        setStatusMessage('Account created! Please check your email to confirm, then sign in.');
      } else {
        setStatusMessage('Account created! Opening caregiver dashboard...');
        navigate('/caregiver/dashboard', { replace: true });
      }
    } catch (err) {
      setStatus('error');
      setStatusMessage(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 'var(--space-6)',
        background: 'linear-gradient(135deg, #FFF9EF 0%, #EAD2A8 100%)',
      }}
    >
      <div style={{ width: '100%', maxWidth: '460px', display: 'grid', gap: 'var(--space-4)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Link to="/" style={{ fontWeight: 700, fontSize: '1.1rem' }}>
            ← {APP_CONFIG.BRAND_NAME}
          </Link>
          <LanguageToggle />
        </div>

        <Card padding="lg">
          <h1 style={{ marginTop: 0, fontSize: '1.6rem' }}>{t.register}</h1>
          <p style={{ color: 'var(--color-text-secondary)', marginTop: 0 }}>
            Create a private family workspace for approved memories and sessions.
          </p>

          {status === 'error' ? (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <AsyncErrorBlock message={statusMessage} onRetry={() => setStatus('idle')} />
            </div>
          ) : null}

          {status === 'success' ? (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <SuccessBanner message={statusMessage} />
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate style={{ display: 'grid', gap: 'var(--space-4)' }}>
            <div>
              <label htmlFor="reg-name" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
                Your full name
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                required
                placeholder="e.g., Anu Rao"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--color-border)',
                }}
              />
            </div>

            <div>
              <label htmlFor="reg-email" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
                Email address
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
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
              <label htmlFor="reg-password" style={{ display: 'block', fontWeight: 600, marginBottom: '6px' }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="Minimum 8 characters"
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
              {status === 'loading' ? 'Creating account...' : t.register}
            </Button>
          </form>

          <p style={{ marginBottom: 0, marginTop: 'var(--space-5)', fontSize: '0.92rem' }}>
            Already have an account? <Link to="/login">{t.signIn}</Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
