import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { waitForLink } from './mail';
import { PASSWORD, registerAndOnboard, signIn, signOut } from './helpers';

const stamp = Date.now();
const alice = { name: 'Alice Example', email: `alice-${stamp}@daymark.test` };
const bob = { name: 'Bob Example', email: `bob-${stamp}@daymark.test` };

test.describe.configure({ mode: 'serial' });

let taskId = '';
let exportPath = '';

test('register, record actual time, finish and review a personal task', async ({ page }) => {
  await registerAndOnboard(page, alice.name, alice.email);
  const reopened = await page.context().newPage();
  await reopened.goto('/');
  await expect(reopened).toHaveURL(/\/dashboard\/today$/);
  await reopened.close();
  await page.getByRole('button', { name: 'Add with optional details' }).click();
  const capture = page.getByRole('dialog', { name: 'Add something' });
  await capture.getByLabel('What will you work on?').fill('Ship the landing page');
  await capture.getByText('Optional details', { exact: true }).click();
  await capture.getByLabel('Estimate (minutes)').fill('45');
  await capture.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(capture).not.toBeVisible();
  const complete = page.getByRole('checkbox', {
    name: 'Finish Ship the landing page',
    exact: true,
  });
  await complete.click();
  const sheet = page.getByRole('dialog', { name: 'How long did this take?' });
  await expect(sheet.getByText('Estimate: 45 minutes')).toBeVisible();
  await expect(sheet.getByLabel('Actual time (minutes)')).toBeEmpty();
  await sheet.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(complete).not.toBeChecked();
  await complete.click();
  await sheet.getByRole('button', { name: '30 min', exact: true }).click();
  await page.route(
    '**/api/v1/tasks/*/complete',
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: { code: 'TEMPORARY', message: 'Please retry' } },
      }),
    { times: 1 },
  );
  await sheet.getByRole('button', { name: 'Save and finish', exact: true }).click();
  const retry = page.getByRole('dialog', { name: 'Finish saving your task' });
  await expect(retry.getByRole('alert')).toContainText('Please retry');
  await expect(retry.getByText(/30 minutes/)).toBeVisible();
  await retry.getByRole('button', { name: 'Retry the same save' }).click();
  await expect(retry).not.toBeVisible();
  await expect(page.getByText(/1 finished · 30m recorded/)).toBeVisible();
  await page.getByRole('link', { name: 'Insights', exact: true }).click();
  await expect(page.getByText('45m estimated · 30m recorded')).toBeVisible();
  await expect(page.getByText(/15 minutes below estimate/)).toBeVisible();
  await page.goto('/dashboard/settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Export JSON' }).click(),
  ]);
  exportPath = path.join(os.tmpdir(), `daymark-e2e-export-${stamp}.json`);
  await download.saveAs(exportPath);
  const archive = JSON.parse(await readFile(exportPath, 'utf8'));
  expect(archive.format).toBe('daymark-export');
  expect(archive.data.tasks).toHaveLength(1);
  expect(archive.data.timeEntries).toHaveLength(1);
  expect(archive.data.taskCompletions).toHaveLength(1);
  taskId = archive.data.tasks[0].id;
  await signOut(page);
});

test('a second account cannot see the first account’s data and can restore an export', async ({
  page,
}) => {
  await registerAndOnboard(page, bob.name, bob.email);

  const direct = await page.request.get(`/api/v1/tasks/${taskId}`);
  expect(direct.status()).toBe(404);
  const status = await page.request.post(`/api/v1/tasks/${taskId}/status`, {
    data: { statusId: taskId },
  });
  expect(status.status()).toBe(404);
  const listed = await page.request.get('/api/v1/tasks');
  expect((await listed.json()).data.total).toBe(0);

  await page.goto('/dashboard/settings');
  await page.getByLabel(/^Daymark export file/).setInputFiles(exportPath);
  await expect(page.getByText(/is valid\. It contains/)).toBeVisible();
  await page.getByRole('button', { name: 'Restore into my account' }).click();
  await expect(page.getByText(/Restored 1 tasks into/)).toBeVisible();
  await page.goto('/dashboard/history');
  await expect(page.getByRole('button', { name: /Ship the landing page Finished/ })).toBeVisible();

  // The restored copy belongs to Bob and has a new id; Alice's original is still unreachable.
  const mine = (
    await (await page.request.get('/api/v1/tasks?search=landing&completed=true')).json()
  ).data.items;
  expect(mine).toHaveLength(1);
  expect(mine[0].id).not.toBe(taskId);
  await signOut(page);
});

test('password reset works through the emailed link', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.getByLabel(/^Email/).fill(alice.email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
  const link = await waitForLink(alice.email, 'Reset your Daymark password');
  await page.goto(link);
  await expect(page).toHaveURL(/\/reset-password\?token=/);
  const next = `${PASSWORD}-new`;
  await page.getByLabel(/^New password/).fill(next);
  await page.getByLabel(/^Confirm password/).fill(next);
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, alice.email, next);
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
});

test('signed-out visitors are redirected away from the app', async ({ page }) => {
  await page.goto('/dashboard/history');
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Fhistory/);
  const api = await page.request.get('/api/v1/tasks');
  expect(api.status()).toBe(401);
});
