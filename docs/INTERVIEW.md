# Explaining BunkBuddy

## Résumé entry

**BunkBuddy | React, JavaScript, PostgreSQL, Supabase, Vite**

- Built an AI-assisted hostel roommate matching project for MIT Manipal with ten weighted lifestyle factors, reciprocal deal breakers and side-by-side comparisons.
- Implemented a PostgreSQL access model for automatic Gmail access, suspensions, connection requests, messaging and blocking. Tested authorization locally using PGlite.
- Added group recommendations for three or four students and a self-contained offline demo with fictional profiles.

Keep statements you can demonstrate and explain. Identify the parts you designed, your use of AI for implementation and how you verified the result. Add a public URL, usage metrics or claims of live deployment only after verifying them.

## How does the score work?

Sleep, cleanliness and smoking each carry 15 points. Study habits, diet, monthly spending and social style each carry 10. Noise, visitors and cooling each carry 5. The weights sum to 100.

Smoking, diet and cooling are categorical. Equal answers earn full credit and different answers earn zero. For ordered choices, divide the number of steps between two answers by the largest possible distance. Subtract this fraction from one and multiply by the factor weight. Sum the ten contributions and round once.

For example, two students agree on everything except visitors. One chooses no guests and one chooses occasional guests. They differ by one of two possible steps, so they earn 2.5 of 5 visitor points. Their total of 97.5 displays as 98%. If either requires identical visitor habits, this pair is excluded from recommendations. The number measures similarity according to a set of assumptions. It is not a probability of successful cohabitation.

## Interview questions

**Why use these weights?** They are explicit project design choices. Someone can inspect how each answer changed their result. A future study could ask consenting users for feedback and evaluate different weights.

**How expensive is matching?** Comparing one student with n profiles checks ten factors each, then sorts the results in O(n log n) time. The matching calculation alone is O(n). The client currently fetches all allowed profiles.

**Why compare every pair?** Two students may each fit the viewer and be incompatible with each other. For a trio, average all three pair scores. For four students, average six. Reject a team if any pair violates a required preference. Shortlisting 24 candidates limits four-person search to 2,024 teams. It can miss a stronger group outside the shortlist. The result is a suggestion, with room eligibility checked separately.

**What does anonymous matching mean here?** Sign-in establishes who is using the app. Separately, the database decides what each viewer may see. A random public handle maps to an animal alias. Before acceptance, the response contains only allowed fields. Searching, saving, sending a request or reviewing a report does not unlock a name. After acceptance the two participants can see each other’s submitted profile, while a third student still sees an alias. Unusual traits may be recognizable, and a participant can remember previously shared information.

**Why can’t a sender accept their own request?** The database uses the authenticated user ID and updates a pending row only if the caller is its recipient. A unique unordered-pair index prevents duplicate relationships. Messages require an accepted pair. A lock serializes simultaneous operations on that pair.

**How is the demo different?** Demo data lives in browser storage and will not sync between devices. The live build uses a database function and private per-user update signals. OAuth and actual cross-device delivery still require testing in a configured hosted project.

**How would you scale it?** Start with cohort and eligibility filters in SQL, page the results, load photos and chats lazily and use a per-thread cursor for older messages. Monitor response size and error rate before broadening the pilot.

## One-minute demonstration

Show the highest match and explain the visitor calculation. Change one required preference, compare two profiles and accept a sample request. Send a local message and demonstrate how blocking removes the connection. End with the privacy checks and one specific limitation you would fix before a larger launch.
