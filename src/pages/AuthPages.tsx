import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { AmbientUniverseBackground } from '../components/AmbientUniverseBackground';
import { useAuth } from '../context/AuthContext';
import { formatApiHttpError, formatFirebaseAuthError, parseJsonResponse } from '../lib/authErrors';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const registerSchema = z.object({
  displayName: z.string().trim().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export function LoginPage() {
  const { signInWithGoogle, loginWithEmail, enterDemoWorkspace, user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' || user.role === 'reviewer' ? '/admin' : '/dashboard', {
        replace: true,
      });
      return;
    }
    if (searchParams.get('autostart') === '1') {
      enterDemoWorkspace('consumer')
        .then(() => navigate('/dashboard', { replace: true }))
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Unable to launch demo workspace.');
        });
    }
  }, [user, searchParams, enterDemoWorkspace, navigate]);

  const onEmailLogin = async (values: z.infer<typeof loginSchema>) => {
    setError(null);
    setLoadingAction('email');
    try {
      await loginWithEmail(values.email, values.password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoadingAction(null);
    }
  };

  const onGoogle = async () => {
    setError(null);
    setLoadingAction('google');
    try {
      await signInWithGoogle();
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed or was cancelled.');
    } finally {
      setLoadingAction(null);
    }
  };

  const onDemo = async (role: 'consumer' | 'admin') => {
    setError(null);
    setLoadingAction(role);
    try {
      await enterDemoWorkspace(role);
      navigate(role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch demo workspace.');
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--tn-bg)] text-[var(--tn-text-primary)] flex flex-col justify-center px-4 py-12 relative">
      <AmbientUniverseBackground />
      <div className="max-w-md w-full mx-auto relative z-10">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to TRACENEST Home
        </Link>

        <div className="tn-panel rounded-xl p-8">
          <h1 className="font-display text-2xl font-bold text-[var(--tn-text-primary)] mb-1">Sign in to TRACENEST</h1>
          <p className="text-sm text-[var(--tn-text-secondary)] mb-6">
            Access your personal Product Vault, safety alerts, and verified recall intelligence.
          </p>

          {error && (
            <div role="alert" className="mb-5 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loadingAction !== null}
            onClick={onGoogle}
            className="w-full py-2.5 px-4 text-sm font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg transition-colors mb-5 disabled:opacity-60"
          >
            {loadingAction === 'google' ? 'Connecting Google Account...' : 'Continue with Google (Cloud Sync)'}
          </button>

          <div className="relative flex py-2 items-center mb-5">
            <div className="flex-grow border-t border-[var(--tn-border)]" />
            <span className="flex-shrink mx-3 text-xs text-[var(--tn-text-muted)]">or sign in with email</span>
            <div className="flex-grow border-t border-[var(--tn-border)]" />
          </div>

          <form onSubmit={handleSubmit(onEmailLogin)} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                {...register('email')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
                placeholder="you@example.com"
              />
              {errors.email && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-medium text-[var(--tn-text-secondary)]">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs text-sky-600 dark:text-cyan-400 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                {...register('password')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
                placeholder="Enter your password"
              />
              {errors.password && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={loadingAction !== null}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-60 shadow-sm shadow-blue-600/25"
            >
              {loadingAction === 'email' ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="text-xs text-[var(--tn-text-secondary)] text-center mt-5">
            New to TRACENEST?{' '}
            <Link to="/register" className="font-medium text-sky-600 dark:text-cyan-400 hover:underline">
              Create an account
            </Link>
          </p>

          <div className="mt-6 pt-6 border-t border-[var(--tn-border)] space-y-2.5">
            <p className="text-xs font-medium text-[var(--tn-text-secondary)]">Preview Demo Workspaces</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loadingAction !== null}
                onClick={() => onDemo('consumer')}
                className="py-2 px-3 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg transition-colors"
              >
                Demo Consumer Vault
              </button>
              <button
                type="button"
                disabled={loadingAction !== null}
                onClick={() => onDemo('admin')}
                className="py-2 px-3 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                Demo Admin Command
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { registerWithEmail, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    setError(null);
    setSubmitting(true);
    try {
      await registerWithEmail(values);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--tn-bg)] text-[var(--tn-text-primary)] flex flex-col justify-center px-4 py-12 relative">
      <AmbientUniverseBackground />
      <div className="max-w-md w-full mx-auto relative z-10">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to TRACENEST Home
        </Link>

        <div className="tn-panel rounded-xl p-8">
          <h1 className="font-display text-2xl font-bold text-[var(--tn-text-primary)] mb-1">Create Consumer Account</h1>
          <p className="text-sm text-[var(--tn-text-secondary)] mb-6">
            Start tracking product models, batches, warranties, and safety advisories.
          </p>

          {error && (
            <div role="alert" className="mb-5 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={async () => {
              try {
                await signInWithGoogle();
                navigate('/dashboard');
              } catch (err) {
                setError(formatFirebaseAuthError(err));
              }
            }}
            className="w-full py-2.5 px-4 text-sm font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg transition-colors mb-5"
          >
            Continue with Google
          </button>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                {...register('displayName')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
                placeholder="Priya Sharma"
              />
              {errors.displayName && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.displayName.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                {...register('email')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
                placeholder="you@example.com"
              />
              {errors.email && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Password (min 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                {...register('password')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
                placeholder="Create a strong password"
              />
              {errors.password && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-60 shadow-sm shadow-blue-600/25"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p className="text-xs text-[var(--tn-text-secondary)] text-center mt-5">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-sky-600 dark:text-cyan-400 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const { data } = await parseJsonResponse<{ message?: string; error?: string }>(res);
      if (!res.ok || !data?.message) {
        setError(formatApiHttpError(res.status, data, 'Unable to process reset request.'));
        return;
      }
      setMessage(data.message);
      setStep('reset');
    } catch {
      setError('Network error while contacting password reset service.');
    }
  };

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token, newPassword }),
      });
      const { data } = await parseJsonResponse<{ message?: string; error?: string }>(res);
      if (!res.ok || !data?.message) {
        setError(formatApiHttpError(res.status, data, 'Unable to reset password.'));
        return;
      }
      setMessage(data.message);
      setStep('done');
    } catch {
      setError('Network error while resetting password.');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--tn-bg)] text-[var(--tn-text-primary)] flex flex-col justify-center px-4 py-12 relative">
      <AmbientUniverseBackground />
      <div className="max-w-md w-full mx-auto tn-panel rounded-xl p-8 relative z-10">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] mb-5">
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Sign In
        </Link>
        <h1 className="font-display text-xl font-bold text-[var(--tn-text-primary)] mb-2">Password Reset</h1>

        {error && <div role="alert" className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">{error}</div>}
        {message && <div className="mb-4 p-3 rounded-lg tn-panel-elevated text-xs text-[var(--tn-text-secondary)]">{message}</div>}

        {step === 'request' && (
          <form onSubmit={requestReset} className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Account Email
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
                placeholder="you@example.com"
              />
            </div>
            <button type="submit" className="w-full py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500">
              Send Reset Instructions
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={submitReset} className="space-y-4">
            <div>
              <label htmlFor="reset-token" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Reset Token
              </label>
              <input
                id="reset-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="reset-new-pw" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                New Password
              </label>
              <input
                id="reset-new-pw"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>
            <button type="submit" className="w-full py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500">
              Update Password
            </button>
          </form>
        )}

        {step === 'done' && (
          <Link to="/login" className="block text-center w-full py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg">
            Return to Sign In
          </Link>
        )}
      </div>
    </div>
  );
}
