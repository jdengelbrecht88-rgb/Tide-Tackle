# Setting up cloud sync (Supabase)

Cloud sync is optional. Until `src/config/cloud.ts` has a project URL and key, the app works offline-only as before.

About 10 minutes in the Supabase dashboard (<https://supabase.com/dashboard>). Menu names can shift a little between dashboard versions.

1. **Create the tables and security rules.** Open **SQL Editor → New query**, paste all of [`001_private_sync.sql`](001_private_sync.sql) and click **Run**. Then do the same with [`002_family_feed.sql`](002_family_feed.sql) for the family feed. Both are safe to run again. To make someone an admin who can remove any post or comment, run the line at the end of `002_family_feed.sql` with their email.

2. **Only invited people can sign in.** Go to **Authentication → Sign In / Providers** (and under **URL Configuration**, set the Site URL to the app's address and add it to the redirect URLs, for example `https://<you>.github.io/Tide-Tackle/**`):
   - Make sure **Email** is enabled.
   - Turn **off** "Allow new users to sign up".

3. **Add a code to the email (needed for iPhones).** By default the sign-in email only has a link. Tapping it on Android brings you back to the app signed in, because the installed app shares Chrome's storage. On iPhone the link opens Safari, which keeps separate storage from the home-screen app, so iPhone users need the 6-digit code typed into the app instead.

   The free plan only allows editing email templates once you send through your own mail server. A Gmail account works:

   1. In the Google account, turn on **2-Step Verification**, then open <https://myaccount.google.com/apppasswords>, create an app password named "Tide & Tackle", and copy the 16 letters.
   2. In Supabase go to **Authentication → Emails → SMTP Settings**, turn on **Enable custom SMTP** and enter:
      - Sender email: the Gmail address; Sender name: `Tide & Tackle`
      - Host: `smtp.gmail.com`; Port: `465`
      - Username: the Gmail address; Password: the app password
   3. Edit **Authentication → Emails → Templates → Magic Link** to use the subject and body in [`email-templates/magic-link.html`](email-templates/magic-link.html).
   4. Under **Authentication → Rate Limits**, raise **emails sent per hour** to about 30. Gmail allows about 500 a day.

   The app shows iPhones the code box first and remembers the pending sign-in, even if iOS closes the app while you read your email.

4. **Add your family.** Go to **Authentication → Users → Add user → Create new user**. Enter each person's email, tick **Auto Confirm User**, and give any password (it isn't used). People sign in by entering their email in the app and tapping the link (or typing the code) they're sent.

5. **Connect the app.** Go to **Project Settings → API** (or **Data API**) and copy:
   - the **Project URL**, for example `https://abcd1234.supabase.co`;
   - the **anon / publishable** key.

   Put both in `src/config/cloud.ts` and push. Both are designed to be public. **Never** use the `service_role` / secret key in the app.

6. **AI fish ID (optional).**
   1. Run [`003_fish_id.sql`](003_fish_id.sql) in the SQL editor.
   2. Deploy the function in `functions/identify-fish` (for example `supabase functions deploy identify-fish`).
   3. Create an API key at <https://platform.claude.com> (**API keys**), and set a monthly spend limit there too (**Limits**) as a second safety net.
   4. In Supabase go to **Edge Functions → Secrets**, add a secret named `ANTHROPIC_API_KEY` and paste the key there. Never put it in the app's code.

7. **Notifications and the fish ID admin page (optional).**
   1. Run [`004_notifications_admin.sql`](004_notifications_admin.sql) in the SQL editor.
   2. Deploy the function in `functions/push` (for example `supabase functions deploy push`). It creates its own push key pair on first use and keeps it in `push_keys`, which only the function can read; there's no secret to add.
   3. The admin page shows to anyone in the `admins` table (see step 1).

## Notes

- **Email limits:** Supabase's built-in email sender only allows about 2 emails an hour. With your own SMTP (step 3) the limit is whatever you set under **Authentication → Rate Limits**.
- **What's stored:**
  - Each person's spots and catches, as JSON rows in `spots` and `catches`.
  - Their photos, in the private `photos` bucket under a folder named after their user id.
  - Row-level security means a signed-in person can only read or write their own rows and photo folder.
- **Signing out** keeps the data on that phone; it just stops syncing.
