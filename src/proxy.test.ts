import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from './proxy';
import nextConfig from '../next.config';

describe('dashboard routes', () => {
  it('protects the dashboard root and nested routes, preserving the destination', () => {
    for (const path of ['/dashboard', '/dashboard/today', '/dashboard/tasks?project=test']) {
      const response = proxy(new NextRequest(`http://localhost:3000${path}`));
      const destination = new URL(response.headers.get('location')!);
      expect(destination.pathname).toBe('/login');
      expect(destination.searchParams.get('next')).toBe(path);
    }
  });
  it('keeps authenticated responses private and sends signed-in visitors to Today', () => {
    const headers = { cookie: 'daymark.session_token=example' };
    expect(
      proxy(new NextRequest('http://localhost:3000/dashboard/tasks', { headers })).headers.get(
        'cache-control',
      ),
    ).toContain('private, no-store');
    expect(
      proxy(new NextRequest('http://localhost:3000/login', { headers })).headers.get('location'),
    ).toBe('http://localhost:3000/dashboard/today');
  });
  it('retains temporary redirects for old bookmarks', async () => {
    expect(await nextConfig.redirects!()).toEqual(
      expect.arrayContaining([
        { source: '/app', destination: '/dashboard/today', permanent: false },
        { source: '/app/:path*', destination: '/dashboard/:path*', permanent: false },
      ]),
    );
  });
});
