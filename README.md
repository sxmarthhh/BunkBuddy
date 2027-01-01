# BunkBuddy 2.1

Find roommates for a hostel on campus or an apartment around MIT Manipal. BunkBuddy is an independent student project built with React, Vite, Supabase Auth and PostgreSQL. It does not verify enrollment, assign hostel rooms, verify properties or collect payments.

[Open BunkBuddy](https://bunk-buddy-xi.vercel.app/) · [Hostel demo](https://bunk-buddy-xi.vercel.app/?demo&portal=hostel) · [Apartment demo](https://bunk-buddy-xi.vercel.app/?demo&portal=apartment)

## One account, two profiles

Choose **Hostel · On Campus** or **Apartment · Off Campus**, then sign in with a Google-verified personal Gmail address. Use the portal button in the header to switch. The second profile starts with a copy of your basics and habits. Review the form before creating it. Subsequent edits, visibility and bookmarks are independent.

- **Hostel** matches students by lifestyle and supports block preferences, room types and vacancy posts.
- **Apartment** lets students offer a spot or find a flat together. Choose a locality or type another area, then enter rent or budget, property type, bedroom, furnishing, move-in date and the number of flatmates needed. You can also specify costs and write what you want in a flatmate.
- Both portals use the same ten lifestyle factors and reciprocal requirements. Rent, locality and move-in date help narrow the results without changing the score.

Connections, messages, reports, blocks and suspensions apply across the account. A pair can have one pending request or accepted connection at a time. The portal where the request started determines which profile is shared, even when accepting it from the other inbox.

## Version 2.1

PostgreSQL ranks matches and sends 20 cards at a time. The browser reuses recent anonymous pages, loads private photos on demand and retrieves new messages by ID. Account limits reduce bursts of requests and spam.

In a [local load test](docs/LOAD_TEST.md) with 1,000 fictional profiles and 50 concurrent users, the average initial response fell from 214 KB to 5 KB for Hostel and from 468 KB to 11 KB for Apartment. These numbers measure uncompressed JSON for the test data. Hosted service limits and actual user traffic still matter.

**Upgrading from 2.0?** Deploy the updated client and run only [scale.sql](supabase/scale.sql) in the Supabase SQL Editor. See the [launch guide](docs/LAUNCH.md) for other versions and verification.

## What other users can see

| Stage | Visible information |
| --- | --- |
| Discovery and pending requests | Animal alias, chosen gender, year, lifestyle answers and an optional branch code. Hostel cards show block, room and availability. Apartment cards show locality, housing preferences, costs, move-in date and written requirements. |
| Recipient accepts | The pair unlocks names, profile photos, branch, bios and chat. Hostel connections can see vacancy notes. Apartment connections can see the building name and up to three property photos, if supplied. Sign-in emails stay out of profiles. |
| Disconnect or block | The next read hides identity and denies access to the gallery. Blocking also hides both cards. Shared chat history is removed. Previously seen information cannot be recalled. |

The database filters each response before it reaches the browser. An account has a stable random handle, so a person who uses both portals may be recognizable. Public text checks catch some common contact details but cannot guarantee anonymity. Avoid exact addresses, names and identifying details in public fields. Only share photos you have permission to use.

## Try the demo

[Download the standalone demo](https://github.com/sxmarthhh/BunkBuddy/raw/refs/heads/main/demo/BunkBuddy.html) and open it in a desktop browser. No installation or account is required. All 16 identities, including the viewer, are fictional. Changes stay in browser storage when available. Use sample information only. The demo sends no messages to real people.

1. Choose **Hostel**. Open Panda #4827 with **View match** and check the ten bars. A 97.5 score displays as 98%.
2. Under **Edit preferences**, change the sleep schedule to Early bird and tick Required. The shortlist changes after saving.
3. Use the bookmark button on two profiles. Open **Saved**, choose **Compare profiles**, tick two or three checkboxes and select **Compare**.
4. In **Connections**, open Requests and choose **Accept → Accept & reveal** to see the change from alias to real profile. Close the profile and open the Connected tab. Click **Message** to try the chat. A new outgoing request stays pending until a recipient accepts. The demo has no automatic replies.
5. **Group matches** suggests potential trios and groups of four. **Hostels** shows vacancy posts. From a group or comparison, create an editable roommate agreement and download it as text.
6. Switch to **Apartment**. Try the rent and locality filters. In **Connections → Requests**, accept the Apartment request to open a fictional property gallery. If you already accepted it, open the connected profile instead.
7. Open the avatar menu for dark mode, the admin dashboard or **Privacy & account → Reset demo**. Use **Exit demo** to see the landing page.

## Run the source

Use Node.js 24 with npm from the folder containing package.json.

```sh
npm ci
npm run dev
```

Without environment variables, the site opens directly in demo mode. The web build and the one-file offline build are separate.

| Command | Result |
| --- | --- |
| npm test | Checks scoring, groups and SQL access rules in local PostgreSQL via PGlite |
| npm run build | Generates dist for hosting |
| npm run preview | Serves dist locally |
| npm run offline | Bundles HTML, generated artwork, fonts, styling and JS into offline/index.html with no backend |

## How data moves

```mermaid
flowchart TD
 A[React client] --> B{Mode}
 B -->|Demo| C[Local fictional data]
 B -->|Live| D[Supabase Auth]
 D --> E[Authenticated buddy_v4 function]
 E --> F{Eligible account without suspension}
 F -->|No| G[Access screen]
 F -->|Yes| H[Private PostgreSQL tables]
 H --> I[Per-user change signal]
 I -->|Refresh| A
```

The fictional demo uses a local action handler. The live client calls one PostgreSQL function for application data and uses authenticated Storage requests for new images. PostgreSQL checks the signed-in identity, Gmail eligibility or previous membership, suspension status, profile visibility, blocks, sender and recipient before performing the requested action. A per-user revision row prompts a refresh after requests, chat and connection changes. The client also checks the revision every minute while the tab is visible and refreshes on returning to the tab.

| Path | Responsibility |
| --- | --- |
| src/home.jsx | Portal choice and switching |
| src/apartment.js, src/apartment.jsx | Apartment fields, optional costs, filter logic, image compression and gallery |
| src/matching.js | Normalized scores, hard requirements and group ranking |
| src/main.jsx, src/api.js | Session, access, navigation, data updates and realtime |
| src/directory.js, src/photo.jsx | Short-lived page cache and lazy private image downloads |
| supabase/scale.sql | Version 2.1 paging, matching, incremental chat reads, rate limits and Storage policies |
| tests/load | Isolated PostgreSQL benchmark and concurrent browser tests |
| src/demo.js | Fictional profiles and local actions |
| src/discover.jsx, src/ui.jsx | Search, cards, swipe, comparison and match explanations |
| src/forms.jsx, src/social.jsx | Profiles, agreements, vacancies, messaging, moderation |
| supabase/setup.sql | Fresh install with privacy controls included |
| supabase/privacy.sql | Upgrade for existing original installations |
| supabase/gmail.sql | Apply after setup or the privacy upgrade for automatic Gmail onboarding and moderation |
| supabase/portals.sql | Upgrade after gmail.sql for two profiles, separate bookmarks, private galleries and the shared inbox |
| src/privacy.js, src/Mascot.jsx | Alias generation, card projection and avatar artwork |
| docs/LAUNCH.md | Deployment, cost controls and launch checklist |
| docs/INTERVIEW.md | Algorithm, trade-offs and résumé wording |

## Scope and data

All hostel labels are student-entered preferences. Block numbers 1–24 are example choices, not an official inventory. Campus is fixed to MIT Manipal. The student moderator should confirm applicable blocks, room sizes and eligibility before inviting anyone. Lifestyle compatibility does not establish room eligibility. No account badge implies student verification.

Demo portraits, sample apartment interiors and portal illustrations are original AI-generated assets. Fonts and icons are bundled locally. See THIRD_PARTY.txt for notices. No paid AI service is called at runtime.
