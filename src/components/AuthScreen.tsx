import { useState, type FormEvent } from 'react';
import { Lock, Loader2, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    setError(null);
    setInfoMessage(null);
    setIsLoading(true);

    try {
      if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setInfoMessage(
            'Account created! Check your email inbox to confirm your address before signing in.'
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#09090B] p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#111114] p-6 shadow-2xl sm:p-7">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-[#09090B]">
            <span className="text-base font-bold tracking-tight text-white">
              P<span className="text-[#22E58A]">.</span>
            </span>
          </div>
          <div>
            <h1 className="text-lg font-semibold text-white">Physique</h1>
            <p className="text-xs text-zinc-400">Private Gym Progress Vault</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#09090B] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-medium transition ${
              mode === 'signin'
                ? 'bg-[#17171B] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-medium transition ${
              mode === 'signup'
                ? 'bg-[#17171B] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-zinc-300"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-base text-white placeholder:text-zinc-600 focus:border-[#22E58A] focus:outline-none sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-zinc-300"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-base text-white placeholder:text-zinc-600 focus:border-[#22E58A] focus:outline-none sm:text-sm"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </p>
          )}

          {infoMessage && (
            <p className="rounded-xl border border-[#22E58A]/30 bg-[#22E58A]/10 px-3.5 py-2.5 text-xs text-[#22E58A]">
              {infoMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#22E58A] py-2.5 text-sm font-semibold text-[#04130B] transition hover:bg-[#1cd47d] disabled:opacity-50"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            {mode === 'signin' ? 'Sign In to Vault' : 'Create Private Account'}
          </button>
        </form>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-[#22E58A]" />
          Private Supabase Storage with strict Row Level Security
        </p>
      </div>
    </div>
  );
}
