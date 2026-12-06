import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
];

const config: NextConfig = {
  // Standalone output powers the Docker image (the Dockerfile sets NEXT_OUTPUT).
  // Vercel and `next start` use the default output.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: ['127.0.0.1'],
  // Node-only packages stay external to the server bundle.
  serverExternalPackages: ['postgres', 'nodemailer'],
  async redirects() {
    return [
      { source: '/dashboard/tasks', destination: '/dashboard/history', permanent: false },
      { source: '/dashboard/projects', destination: '/dashboard/today?panel=projects', permanent: false },
      { source: '/dashboard/my-day', destination: '/dashboard/history', permanent: false },
      { source: '/dashboard/planner', destination: '/dashboard/today?panel=later', permanent: false },
      { source: '/dashboard/time-tracking', destination: '/dashboard/history', permanent: false },
      { source: '/dashboard/journal', destination: '/dashboard/history', permanent: false },
      { source: '/dashboard/activity', destination: '/dashboard/history', permanent: false },
      { source: '/dashboard/development', destination: '/dashboard/history', permanent: false },
      { source: '/dashboard/analytics', destination: '/dashboard/insights', permanent: false },
      { source: '/app', destination: '/dashboard/today', permanent: false },
      { source: '/app/:path*', destination: '/dashboard/:path*', permanent: false },
    ];
  },
  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders },
      {
        // Authenticated application routes must never be cached by shared caches.
        source: '/dashboard/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
      {
        source: '/api/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
    ];
  },
};

export default config;
