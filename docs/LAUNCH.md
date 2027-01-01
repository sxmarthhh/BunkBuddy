# Launch notes for BunkBuddy

## Portfolio version

Use a personal GitHub repository and a Vercel Hobby project. The source root contains index.html, package.json and vercel.json. Import the repository as a Vite project. The build command is npm run build and the output directory is dist. Leave the Supabase variables unset to publish only fictional data. No database, OAuth setup, email service or purchased domain is needed for this version. Use the assigned vercel.app URL.

## Upgrading an existing BunkBuddy database

### From 2.0 with both portals

1. Deploy the current client with the same Vercel settings. Until the new API is installed, it can use the previous portal API. If the client receives a permission error it will not retry it against a legacy API.
2. In the existing BunkBuddy project, open a new Supabase SQL Editor tab. Run only [scale.sql](../supabase/scale.sql) as the project owner. It creates a private bucket, rebuilds anonymous search records, and locks direct client access to the previous function. It needs Supabase Storage with its operation-aware access policies. The SQL runs as a transaction. If an error occurs, keep the current project and inspect the error rather than repeating older setup scripts.
3. Check the last row. `scale_ready`, `old_api_locked` and `private_media` should all be true. Check that profile counts and the number of administrators agree with the previous system. Reload existing tabs. No paid feature, extra environment variable, public bucket or service key is needed.
4. With two consenting accounts, verify Google signup, portal switching, chat and photo upload. Test a photo with no personal information. Before acceptance confirm that identity and building details are absent. Verify that an accepted Apartment connection can view the photo and that subsequent requests after a block fail. Check for any other Storage policies that grant broad access. Postgres can combine permissive policies, so use a dedicated project.
5. Track database, transfer and Storage usage in Supabase. The [local test report](LOAD_TEST.md) covers short bursts. Start with a small cohort, check actual usage and slow requests, and pause invitations if usage is approaching free allowances.

### From Gmail sign-in before the portals update

1. Deploy the current BunkBuddy frontend. Until the new database function exists, Hostel can still use the Gmail-era API. Apartment shows a setup message and offers a fictional demo. The fallback runs only when the new function is missing.
2. In the correct Supabase project, open a new SQL Editor tab. Copy and run the full [portals.sql](../supabase/portals.sql) file as the project owner. After this intermediate step, apply the 2.1 upgrade above. The script checks that prerequisite and runs the migration in a transaction. Reapplying the same file preserves existing data.
3. Confirm that `portals_ready` and `old_api_locked` are both true. Check `admins` and `hostel_profiles` against your previous counts. `apartment_profiles` starts at zero. Reload any open tabs because the previous API is now disabled. Existing links are treated as Hostel connections. No new Vercel variables, storage bucket or OAuth client are needed.
4. Test each portal with an existing user and a new one. Verify that changes to one card leave the other unchanged. Try accepting an Apartment request from the Hostel inbox. A Hostel connection alone must never grant access to the Apartment gallery.

### Older installations

For a deployment that already has the privacy upgrade but still uses manual approvals, run [gmail.sql](../supabase/gmail.sql) first. If the original buddy API is still active, run [privacy.sql](../supabase/privacy.sql) before the Gmail upgrade. Do not repeat earlier scripts after upgrading. Then follow the Gmail sign-in instructions above.

Before opening access, tell existing members that anyone with Gmail can now see visible anonymous cards, including users outside MIT. Members can hide their cards in **My profile**. Names and profile photos remain limited to accepted connections.

The Gmail migration preserves existing memberships, moderator roles, profile handles and conversations. It turns old profiles with no remaining membership into suspended accounts. Old revocations without a profile have no record to import. Check the final row for gmail_ready, the count of matching Google identities, moderators and suspensions. Reload old tabs. Test with a fresh Gmail account that has never been approved.

## Student pilot

Keep the deployment personal and non-commercial. Use only a Supabase Free project and Vercel Hobby. Stop if a provider requires a paid plan, payment method, paid add-on or plan change. Review [Vercel Hobby](https://vercel.com/docs/plans/hobby) and [Supabase plans](https://supabase.com/pricing) before launch. Free plans have usage limits and availability can change.

1. Create a fresh dedicated Supabase Free project. In the SQL editor run supabase/setup.sql once as the project owner, followed in order by supabase/gmail.sql, supabase/portals.sql and supabase/scale.sql. Do not apply it to a database hosting another app. Deleting an account deletes its Auth identity for the entire project.
2. Add the first moderator using their exact verified sign-in address. Replace the example below first. Keep the private schema outside exposed API schemas.

```sql
insert into buddy_private.members(email, moderator)
values (lower('your-moderator@gmail.com'), true);
```

3. Use [Google sign-in for Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google). Create a web OAuth client with the exact callback URL shown by the Google provider in Supabase. Configure its client ID and secret inside Supabase only. Set the Auth Site URL to the Vercel production origin and allow its exact sign-in redirect. Keep anonymous sign-in disabled.
4. In Vercel set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY from the Supabase project. These variables are bundled into the client. Never put a service role key, database password or OAuth secret there. The supplied response headers allow standard supabase.co project origins.
5. Allow new signups in Supabase Auth, keep email verification enabled and use an external Google OAuth audience. Keep VITE_EMAIL_AUTH false for Google-only login. If you have existing password users, this flag can expose the legacy sign-in form. It does not grant app membership.
6. Redeploy after changing build variables. The normal URL shows the landing page. Append ?demo for a recruiter link. Confirm that public.buddy_signal belongs to supabase_realtime under Publications. The script adds it if that publication exists. Keep the private tables out of the publication.
7. A verified Google identity matching the confirmed @gmail.com address enables onboarding. The old members table supplies moderator roles and legacy access only. From **Admin dashboard**, suspend a reported alias or use an exact sign-in email. Restore access by alias or email. Suspensions hide profiles and prevent app access. Deleting an account leaves a suspended email on file until a moderator restores it. Account bans cannot prevent someone from registering with a different Google account.

## Before collecting real information

- Confirm block eligibility with the hostel office. Adapt the block options and corresponding SQL validation if necessary. Do not imply official approval.
- Establish a moderator contact, privacy notice, retention policy, abuse response process and consent flow appropriate for the actual student cohort. Decide how to handle underage students before any launch to them. Gmail access alone establishes neither age nor campus affiliation. Do not request identity document uploads, phone numbers or room numbers.
- Run a two-browser test with two personal Gmail accounts and one non-Gmail Google account. Test automatic signup, denial for the new non-Gmail account, simultaneous requests, realtime delivery, blocking, suspension, restoration and deletion. Before accepting, check both accounts for aliases in discovery, saved cards, notifications, vacancy posts and requests. Verify that the buddy_v4 page response omits names, photos, bios, hostel listing text, building names and Auth identifiers. Private details arrive through the separate relationship read after acceptance. Check that disconnect hides identities again and that the blocked person can no longer send messages. Confirm backups and recovery arrangements independently.
- Apartment locality, costs, move-in date and written requirements are visible before acceptance. The public text checks cannot catch every identifying detail. Property photos and building names are private until a request originating in Apartment is accepted. Changing to **Let’s find one** clears the stored gallery, building name and rent when saved.
- New JPEG uploads use the private bunkbuddy-media bucket with a 90,000-byte cap per image. One portrait per profile and up to three property photos per Apartment profile are supported. Existing inline portraits move on the next profile save. Legacy room photos move when the owner loads the gallery in Edit preferences and saves. The client removes retired objects after a successful edit and retries cleanup of unlinked uploads older than 15 minutes on the next save. Deleting an account first removes its stored files. Check for abandoned uploads periodically. Avoid faces, exact addresses and documents. Monitor database space and transfer as usage grows.
- A hidden profile is still visible to established connections. Displayed answers include lifestyle information. Accepted chats are stored in PostgreSQL. The interface loads the latest 100 messages per connection and 30 events. Disconnecting or blocking removes shared chat history. The current report stores a reason and involved profile IDs. It does not capture chat transcripts.
- Account reads include the contact list, pending requests and message previews. Monitor people with very large inboxes. Discover, Saved and hostel vacancies are paginated. The database still checks all eligible candidates for best-match ranking. Free limits are a reason to pause expansion, never to auto-upgrade.

## Reproduce verification

Run npm test and npm run offline. With Python Playwright and Chromium installed, run `python tests/browser.py` and `python tests/apartment_browser.py`. Set CHROME if using a custom Chromium binary. The browser suite checks desktop and phone flows, downloads and layout widths. Local tests simulate Supabase Auth tables in PGlite and do not use live credentials.

For the network mock, build with VITE_SUPABASE_URL set to https://bb-test.supabase.co, VITE_SUPABASE_PUBLISHABLE_KEY set to sb_publishable_test. Serve dist at http://127.0.0.1:8193 and run python tests/live_mock.py. It intercepts requests locally using Playwright. Rebuild without test variables before deployment.
