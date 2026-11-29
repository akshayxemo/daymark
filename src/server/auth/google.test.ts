import { beforeEach, describe, expect, it, vi } from 'vitest';
import { betterAuth } from 'better-auth';
import { createAuth } from './auth';
import { getEnv } from '../config/env';
import type { DatabaseClient } from '../db/client';
import { getRegistrationPolicy } from './registration';

vi.mock('better-auth', () => ({ betterAuth: vi.fn(() => ({})) }));
vi.mock('./registration', async (original) => ({
  ...(await original<typeof import('./registration')>()),
  getRegistrationPolicy: vi.fn(),
}));

const env = getEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://test:test@localhost/test',
  BETTER_AUTH_SECRET: 'x'.repeat(40),
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-secret',
});
const pending = {
  id: 'new-google-user',
  name: 'Example',
  email: 'example@test.invalid',
  emailVerified: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function config() {
  createAuth({ db: {} as DatabaseClient, env, mailer: { name: 'test', send: vi.fn() } });
  return vi.mocked(betterAuth).mock.calls.at(-1)![0]!;
}

describe('Google authentication configuration', () => {
  beforeEach(() => vi.clearAllMocks());
  it('configures Google with verified-email enforcement and keeps secrets on the server', () => {
    const options = config();
    expect(options.socialProviders).toMatchObject({
      google: {
        clientId: 'test-client',
        clientSecret: 'test-secret',
        requireEmailVerification: true,
      },
    });
  });
  it('allows new OAuth users when registration is open', async () => {
    vi.mocked(getRegistrationPolicy).mockResolvedValue({
      mode: 'open',
      deploymentMode: 'multi-user',
      isFirstUser: false,
      open: true,
      inviteOnly: false,
    });
    expect(await config().databaseHooks!.user!.create!.before!(pending, null)).toEqual({
      data: pending,
    });
  });
  it('blocks new OAuth users when registration is closed or single-user mode is full', async () => {
    vi.mocked(getRegistrationPolicy).mockResolvedValue({
      mode: 'disabled',
      deploymentMode: 'single-user',
      isFirstUser: false,
      open: false,
      inviteOnly: false,
    });
    await expect(
      config().databaseHooks!.user!.create!.before!(pending, null),
    ).rejects.toMatchObject({ status: 'FORBIDDEN', body: { code: 'REGISTRATION_DISABLED' } });
  });
  it('does not let an OAuth callback bypass invitation requirements', async () => {
    vi.mocked(getRegistrationPolicy).mockResolvedValue({
      mode: 'invite',
      deploymentMode: 'multi-user',
      isFirstUser: false,
      open: false,
      inviteOnly: true,
    });
    await expect(
      config().databaseHooks!.user!.create!.before!(pending, null),
    ).rejects.toMatchObject({ status: 'FORBIDDEN', body: { code: 'INVITATION_REQUIRED' } });
  });
});
