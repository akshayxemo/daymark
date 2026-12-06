import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AutomaticSetup } from '@/components/auth/automatic-setup';
import { requireSession } from '@/server/auth/session';
import { getDatabase } from '@/server/db';
import { getUserSettings } from '@/server/modules/users/service';

export const metadata: Metadata = { title: 'Set up your space' };
export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const session = await requireSession('/onboarding');
  const db = getDatabase();
  const settings = await getUserSettings(db, session.user.id);
  if (settings.onboardingCompletedAt) redirect('/dashboard/today');
  return (
    <AutomaticSetup timezone={settings.timezone}/>
  );
}
