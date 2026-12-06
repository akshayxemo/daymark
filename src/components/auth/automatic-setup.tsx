'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api/client';
import { onboardingPresets } from '@/server/modules/workspaces/defaults';

export function AutomaticSetup({ timezone }: { timezone: string }) {
  const router = useRouter();
  const started = useRef(false);
  const [error, setError] = useState('');
  const run = useCallback(async () => {
    setError('');
    try {
      await api.post('/me/onboarding', {
        timezone: timezone === 'UTC' ? Intl.DateTimeFormat().resolvedOptions().timeZone : timezone,
        workspaces: onboardingPresets,
      });
      router.replace('/dashboard/today');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Setup could not be saved.');
    }
  }, [router, timezone]);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void run();
    }
  }, [run]);
  return (
    <div className="auth-page">
      <section className="auth-card">
        <h1>Getting your day ready</h1>
        <p>{error || 'A simple place for your work, time, and notes.'}</p>
        {error && (
          <button className="btn btn-primary" onClick={() => void run()}>
            Try again
          </button>
        )}
      </section>
    </div>
  );
}
