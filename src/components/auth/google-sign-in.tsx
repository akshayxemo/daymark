'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function GoogleSignIn({ next = '/dashboard/today' }: { next?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function signIn() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const result = await authClient.signIn.social({
        provider: 'google',
        callbackURL: next,
        newUserCallbackURL: '/onboarding',
        errorCallbackURL: '/login?oauth=google',
      });
      if (result.error) throw new Error('Google sign-in could not start. Please try again.');
      // Better Auth navigates to Google; keep the button disabled until then.
    } catch {
      setError('Google sign-in could not start. Please try again, or use email.');
      setPending(false);
    }
  }
  return (
    <div className="google-sign-in">
      <Button type="button" variant="outline" disabled={pending} onClick={signIn}>
        {pending ? 'Opening Google…' : 'Continue with Google'}
      </Button>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <p className="detail-hint">Or continue with email</p>
    </div>
  );
}
