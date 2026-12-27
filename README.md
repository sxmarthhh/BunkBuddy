# BunkBuddy

Smart hostel roommate matching platform for MIT Manipal. Built with React, Vite, Supabase Auth and PostgreSQL. Anyone with a Google-verified @gmail.com address can create a profile. Campus enrollment is self-reported. It has no affiliation with the hostel office and does not make allotments.

[Open the public demo](https://bunk-buddy-xi.vercel.app/?demo)

## Gmail registration

Choose **Continue with Google** and select a personal Gmail account. New users go straight to profile creation. Moderators can suspend and restore accounts. Existing members keep their access. For deployments with the privacy upgrade already applied, run [gmail.sql](supabase/gmail.sql) once. See the [launch notes](docs/LAUNCH.md).

## What other users can see

| Stage | Visible information |
| --- | --- |
| Discovery and pending requests | Animal alias, chosen gender, year, preferred block, room, availability and lifestyle answers. Students can opt in to sharing a supported branch code. |
| Both students accept | Only the connected pair unlocks names, photos, branch, bios, vacancy notes and chat. Sign-in emails stay out of profiles. |
| Disconnect or block | The next read hides identity again. Blocking also hides the card. Shared chat history is removed. Previously seen information cannot be recalled. |

In campus mode PostgreSQL generates a separate random handle and returns only allowed fields. Aliases give pseudonymity. Combinations of preferences can still be recognizable on a small campus. The demo includes fictional data in its bundle, so it demonstrates the interaction only.

## Try the demo

[Download the standalone demo](https://github.com/sxmarthhh/BunkBuddy/raw/refs/heads/main/demo/BunkBuddy.html) and open it in a desktop browser. No installation or account is required. All 16 identities, including the viewer, are fictional. Changes stay in browser storage when available. Use sample information only. The demo sends no messages to real people.

1. Open Panda #4827 with **View match** and check the ten bars. A 97.5 score displays as 98%.
2. Under **Edit preferences**, change the sleep schedule to Early bird and tick Required. The shortlist changes after saving.
3. Use the bookmark button on two profiles. Open **Saved**, choose **Compare profiles**, tick two or three checkboxes and select **Compare**.
4. In **Connections**, open Requests and choose **Accept → Accept & reveal** to see the change from alias to real profile. Close the profile and open the Connected tab. Click **Message** to try the chat. A new outgoing request stays pending until a recipient accepts. The demo has no automatic replies.
5. **Group matches** suggests potential trios and groups of four. **Hostels** shows vacancy posts. From a group or comparison, create an editable roommate agreement and download it as text.
6. Open the avatar menu for dark mode, the admin dashboard or **Privacy & account → Reset demo**. Use **Exit demo** to see the landing page.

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
 B -->|Campus| D[Supabase Auth]
 D --> E[Authenticated buddy_v2 function]
 E --> F{Eligible account without suspension}
 F -->|No| G[Access screen]
 F -->|Yes| H[Private PostgreSQL tables]
 H --> I[Per-user change signal]
 I -->|Refresh| A
```

The anonymous demo uses a local action handler. The live client calls one PostgreSQL function. PostgreSQL checks the signed-in identity, Gmail eligibility or previous membership, suspension status, profile visibility, blocks, sender and recipient before performing the requested action. A per-user revision row prompts a refresh after requests, chat and connection changes. The client also checks the revision every minute while the tab is visible and refreshes on returning to the tab.

| Path | Responsibility |
| --- | --- |
| src/matching.js | Normalized scores, hard requirements and group ranking |
| src/main.jsx, src/api.js | Session, access, navigation, data updates and realtime |
| src/demo.js | Fictional profiles and local actions |
| src/discover.jsx, src/ui.jsx | Search, cards, swipe, comparison and match explanations |
| src/forms.jsx, src/social.jsx | Profiles, agreements, vacancies, messaging, moderation |
| supabase/setup.sql | Fresh install with privacy controls included |
| supabase/privacy.sql | Upgrade for existing original installations |
| supabase/gmail.sql | Apply after setup or the privacy upgrade for automatic Gmail onboarding and moderation |
| src/privacy.js, src/Mascot.jsx | Alias generation, card projection and avatar artwork |
| docs/LAUNCH.md | Deployment, cost controls and launch checklist |
| docs/INTERVIEW.md | Algorithm, trade-offs and résumé wording |

## Scope and data

All hostel labels are student-entered preferences. Block numbers 1–24 are example choices, not an official inventory. Campus is fixed to MIT Manipal. The student moderator should confirm applicable blocks, room sizes and eligibility before inviting anyone. Lifestyle compatibility does not establish room eligibility. No account badge implies student verification.

Demo portraits and the room illustration are original AI-generated assets. Fonts and icons are bundled locally. See THIRD_PARTY.txt for notices. No paid AI service is called at runtime.
