import type { Metadata } from 'next';
import { Today } from '@/components/tracker/today';
import { requireSession } from '@/server/auth/session';
import { getDatabase } from '@/server/db';
import { todayFeed } from '@/server/modules/tracker/service';
import { getUserSettings } from '@/server/modules/users/service';

export const metadata: Metadata = { title: 'Today' };

export default async function Page() {
  const session = await requireSession('/dashboard/today');
  const settings = await getUserSettings(getDatabase(), session.user.id);
  const area = settings.dashboard.workspaceFilter;
  const initial = await todayFeed(getDatabase(), session.user.id, {
    workspaceId: area && area !== 'all' ? area : undefined,
  });
  return <Today initial={initial} />;
}
