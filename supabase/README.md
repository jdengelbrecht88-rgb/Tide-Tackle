# Setting up cloud sync (Supabase)

Cloud sync is optional. Until `src/config/cloud.ts` has a project URL and key, the app works offline-only as before.

About 10 minutes in the Supabase dashboard (<https://supabase.com/dashboard>). Menu names can shift a little between dashboard versions.

1. **Create the tables and security rules.** Open **SQL Editor → New query**, paste all of [`001_private_sync.sql`](001_private_sync.sql) and click **Run**. It's safe to run again.

2. **Only invited people can sign in.** Go to **Authentication → Sign In / Providers** (and under **URL Configuration**, set the Site URL to the app's address and add it to the redirect URLs, for example `https://<you>.github.io/Tide-Tackle/**`):
   - Make sure **Email** is enabled.
   - Turn **off** "Allow new users to sign up".

3. **Optional: add a code to the email.** By default the sign-in email has a link. Tap it on the same phone and you come back to the app signed in. That works on Android, where the installed app shares Chrome's storage. On iPhone the link opens Safari, which keeps separate storage from the home-screen app, so iPhone users need the 6-digit code typed into the app instead.

   Supabase's free plan only allows editing email templates once you use your own mail server (**Authentication → Emails → SMTP Settings**, for example a Gmail address with an app password). That also lifts the built-in sender's limit of a few emails an hour. Then edit **Authentication → Emails → Templates → Magic Link** to include the code, for example:

   ```html
   <h2>Your Tide & Tackle sign-in code</h2>
   <p>Enter this code in the app: <strong>{{ .Token }}</strong></p>
   <p>Or tap to sign in on this phone: <a href="{{ .ConfirmationURL }}">Sign in</a></p>
   ```

4. **Add your family.** Go to **Authentication → Users → Add user → Create new user**. Enter each person's email, tick **Auto Confirm User**, and give any password (it isn't used). People sign in by entering their email in the app and tapping the link (or typing the code) they're sent.

5. **Connect the app.** Go to **Project Settings → API** (or **Data API**) and copy:
   - the **Project URL**, for example `https://abcd1234.supabase.co`;
   - the **anon / publishable** key.

   Put both in `src/config/cloud.ts` and push. Both are designed to be public. **Never** use the `service_role` / secret key in the app.

## Notes

- **Email limits:** Supabase's built-in email sender only allows a few emails an hour. That's fine for a family. If codes stop arriving, wait a little, or set up your own SMTP under **Authentication → Emails → SMTP Settings**.
- **What's stored:**
  - Each person's spots and catches, as JSON rows in `spots` and `catches`.
  - Their photos, in the private `photos` bucket under a folder named after their user id.
  - Row-level security means a signed-in person can only read or write their own rows and photo folder.
- **Signing out** keeps the data on that phone; it just stops syncing.
