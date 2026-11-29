# Google sign-in

Daymark uses Better Auth for accounts, sessions and Google OAuth. Supabase hosts the PostgreSQL database; this flow does not use Supabase Auth or its Google provider settings. Existing account tables already support social providers, so no database migration or reset is required.

## Setup

1. In [Google Cloud Console](https://console.cloud.google.com/), create/select a project. Configure Google Auth Platform branding, audience and consent information. If the OAuth app is in testing, add your Google account as a test user.
2. Create an OAuth client of type **Web application**.
3. Set the authorized JavaScript origin to your app origin. Add the exact authorized redirect URI: `<APP_URL>/api/auth/callback/google`.
4. Put the credentials in `.env.local` locally and in the host's environment settings for production:

```dotenv
APP_URL=http://localhost:3000
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

For the values above, register `http://localhost:3000/api/auth/callback/google`. For production, use `https://your-domain.com/api/auth/callback/google`. If APP_URL uses `127.0.0.1`, register that exact callback instead. Use the same origin when opening Daymark: cookies and callback URLs are tied to that origin. Restart the dev server or redeploy after changing environment variables.

The Continue with Google button appears on sign-in and open registration only when both credentials are present. Neither credential is sent as a page prop; the server passes only an enabled boolean. Leave both blank to keep email-only authentication. If either value is missing, Google remains hidden and email authentication continues working.

## Account behavior

- Google must supply a verified email. Only basic identity is requested; no Gmail, Calendar or Drive access.
- New users go to onboarding. Existing users return to their requested dashboard page, with `/dashboard/today` as the default. Older `/app` links redirect to the matching dashboard route.
- Better Auth's verified-email account linking handles matching existing email accounts. No extra trusted-provider override is added.
- Closed registration and full single-user installations reject creation of new Google users. Existing accounts can continue signing in.
- Invite-only users register with their invitation through email first, then use Google with that same verified email. Invitation codes are not carried through the Google callback in this release.
- Cancelled/failed authorization returns to sign-in with an error and an email fallback.

## Verification

Unit tests validate optional/partial configuration, provider settings and enforcement of open, closed and invite-only policy at the user-creation hook used by OAuth callbacks. Completing Google's redirect/token exchange needs real Google credentials and user consent. Database-backed integration tests also need the separate local test database.

Provider reference: [Better Auth Google documentation](https://better-auth.com/docs/authentication/google).
