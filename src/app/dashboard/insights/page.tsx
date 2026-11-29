import type { Metadata } from 'next';
import { OverviewPage } from '@/components/app/pages/overview';
export const metadata: Metadata = { title: 'Reports' };
export default function Page() {
  return <OverviewPage />;
}
