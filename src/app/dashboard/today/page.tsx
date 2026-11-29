import type { Metadata } from 'next';
import { TodayPage } from '@/components/app/pages/today';

export const metadata: Metadata = { title: 'Today' };

export default function Page() {
  return <TodayPage />;
}
