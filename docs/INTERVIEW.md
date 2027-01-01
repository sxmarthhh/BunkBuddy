# Explaining BunkBuddy

## Résumé entry

**BunkBuddy | React, JavaScript, PostgreSQL, Supabase, Vite**

- Built an AI-assisted hostel and apartment roommate matching project for MIT Manipal with ten weighted lifestyle factors, reciprocal deal breakers and side-by-side comparisons.
- Implemented a PostgreSQL access model for automatic Gmail access, suspensions, connection requests, messaging and blocking. Tested authorization locally using PGlite.
- Tested 1,000 synthetic profiles with 50 concurrent local users. Server-side filtering and 20-card pages reduced the average initial uncompressed JSON response by about 98% on the fixture.
- Added group recommendations for three or four students and a self-contained offline demo with fictional profiles.

Keep statements you can demonstrate and explain. Identify the parts you designed, your use of AI for implementation and how you verified the result. Add a public URL, usage metrics or claims of live deployment only after verifying them.

## How does the score work?

Sleep, cleanliness and smoking each carry 15 points. Study habits, diet, monthly spending and social style each carry 10. Noise, visitors and cooling each carry 5. The weights sum to 100.

Smoking, diet and cooling are categorical. Equal answers earn full credit and different answers earn zero. For ordered choices, divide the number of steps between two answers by the largest possible distance. Subtract this fraction from one and multiply by the factor weight. Sum the ten contributions and round once.

For example, two students agree on everything except visitors. One chooses no guests and one chooses occasional guests. They differ by one of two possible steps, so they earn 2.5 of 5 visitor points. Their total of 97.5 displays as 98%. If either requires identical visitor habits, this pair is excluded from recommendations. The number measures similarity according to a set of assumptions. It is not a probability of successful cohabitation.

## Interview questions

**Why use these weights?** They are explicit project design choices. Someone can inspect how each answer changed their result. A future study could ask consenting users for feedback and evaluate different weights.

**How expensive is matching?** Comparing one student with n profiles checks ten factors each, then sorts the results in O(n log n) time. The matching calculation alone is O(n). PostgreSQL computes the score with integer half-points. It can use a bounded sort for the first page. The browser receives only 20 cards at a time. Pagination limits transfer and rendering, but computing the full count and ranking still requires scanning eligible candidates.

**Why compare every pair?** Two students may each fit the viewer and be incompatible with each other. For a trio, average all three pair scores. For four students, average six. Reject a team if any pair violates a required preference. Shortlisting 24 candidates limits four-person search to 2,024 teams. It can miss a stronger group outside the shortlist. The result is a suggestion, with room eligibility checked separately.

**What does anonymous matching mean here?** Sign-in establishes who is using the app. Separately, the database decides what each viewer may see. A random public handle maps to an animal alias. Before acceptance, the response contains only allowed fields. Searching, saving, sending a request or reviewing a report does not unlock a name. After acceptance the two participants can see each other’s submitted profile, while a third student still sees an alias. Unusual traits may be recognizable, and a participant can remember previously shared information.

**Why have two profiles?** A student might prefer different habits or deal breakers when sharing a bedroom versus renting a private room. One account owns both profiles. Creating a second profile copies initial preferences once. Each portal keeps independent edits, discovery and bookmarks. Rent and move-in date are filters. They have no effect on lifestyle similarity.

**How do you protect property photos?** The database records the portal where each request started. A separate gallery read checks for an accepted Apartment connection or the owner. A Hostel connection alone cannot fetch those photos. The UI compresses each image before upload. New photos go to a private bucket. A random reserved path associates an upload with the owner. A Storage read policy checks the accepted relationship for downloads by another person. Existing inline photos are supported during migration.

**How do you upgrade an app that already has users?** The migration adds an optional Apartment profile and marks existing connections as Hostel connections. The updated React client can read older Hostel data while the migration is pending. A local database test creates two users and a chat before the upgrade, runs the migration twice and verifies that their conversation survives.

**Why can’t a sender accept their own request?** The database uses the authenticated user ID and updates a pending row only if the caller is its recipient. A unique unordered-pair index prevents duplicate relationships. Messages require an accepted pair. A lock serializes simultaneous operations on that pair.

**How is the demo different?** Demo data lives in browser storage and will not sync between devices. The live build uses a database function and private per-user update signals. OAuth and actual cross-device delivery still require testing in a configured hosted project.

**How would you scale it?** The current design indexes anonymous cards when a profile changes. It caches recent pages for 15 seconds in memory. An open chat requests notes after its highest message ID. The next bottlenecks are directory scans, accounts with large contact lists, photo transfer and shared CPU. Test with representative data before changing infrastructure.

**What did you test?** The [benchmark](LOAD_TEST.md) compares the previous read with the new account read plus first page on local PostgreSQL. The browser run uses 50 isolated sessions and synthetic data. It cannot establish a production user count, uptime or monthly capacity. Describe these as simulated users in an interview.

## One-minute demonstration

Show the highest match and explain the visitor calculation. Change one required preference, compare two profiles and accept a sample request. Send a local message and demonstrate how blocking removes the connection. Switch to Apartment, filter by rent and explain why a Hostel connection cannot access the property gallery. End with the privacy checks and one specific limitation you would fix before a larger launch.
