# Setting up cloud sync (Supabase)

Cloud sync is optional. Until `src/config/cloud.ts` has a project URL and key, the app works offline-only as before.

About 10 minutes in the Supabase dashboard (<https://supabase.com/dashboard>). Menu names can shift a little between dashboard versions.

1. **Create the tables and security rules.** Open **SQL Editor → New query**, paste all of [`001_private_sync.sql`](001_private_sync.sql) and click **Run**. It's safe to run again.

2. **Only invited people can sign in.** Go to **Authentication → Sign In / Providers**:
   - Make sure **Email** is enabled.
   - Turn **off** "Allow new users to sign up".

3. **Send a code, not a link.** The app signs in with a 6-digit code, so it works inside the installed app. Go to **Authentication → Emails → Templates → Magic Link**, add the code to the message, and save. For example:

   ```html
   <h2>Your Tide & Tackle sign-in code</h2>
   <p>Enter this code in the app: <strong>{{ .Token }}</strong></p>
   ```

4. **Add your family.** Go to **Authentication → Users → Add user → Create new user**. Enter each person's email, tick **Auto Confirm User**, and give any password (it isn't used). People sign in by typing their email in the app and entering the code they're sent.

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
