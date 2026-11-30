Stride & Nourish — complete export

QUICK START
Extract this ZIP, then open index.html in your browser.
This standalone copy includes all 36 meals and their images, home workouts,
and guest planning. Its sign-in button opens the hosted app.

ONLINE ACCOUNTS AND SHARING
https://stride-nourish-plans.alluringcargo1.chatgpt.site/
Sign in with ChatGPT to create your planner account, save across devices,
and share selected plan sections using expiring, revocable read-only links.
Opening the HTML file alone does not run the account database or sign-in service.

SOURCE FILES
The source folder includes client code, meal imagery, the Worker backend,
database migrations, build scripts and verification checks.
No passwords, account records or Git credentials are included.

To build from source using Node.js:
  cd source
  node scripts/build.mjs
  node scripts/validate-artifact.mjs

Backend checks also require Python 3 with SQLite:
  node scripts/qa.mjs

Local development preview:
  node scripts/preview.mjs
The local preview uses a fictional development identity only. Never expose
that preview server as a production account service.

The production backend requires the configured hosting identity gateway and
Cloudflare D1 binding DB with the included migrations applied. It must receive
verified identity headers from the hosting platform. The backend is not a
standalone password-based authentication service.
