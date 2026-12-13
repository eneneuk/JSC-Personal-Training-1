# Deploying to SiteGround UK (`siteground.co.uk`) — Node.js StartUp Plan

Your application is pre-configured for **SiteGround's Managed Node.js Projects** on the **StartUp plan** (which includes 1 Node.js project, managed HTTPS/SSL, automatic dynamic `PORT` assignment, and either **ZIP Upload** or **GitHub Auto-Deploy**).

---

## What Has Been Prepared for SiteGround

- **`npm run package:siteground`** — Generates a clean ZIP upload archive at `/tmp/collett-pt-siteground-release.zip` ready for SiteGround's **ZIP Upload** wizard (kept in `/tmp` so it does not add to your project publish size).
- **Compiled Production Server (`server.js`)** — `npm run build` compiles both the React frontend (`dist/`) and a fast, lightweight Node.js backend bundle (`server.js`), so `npm start` runs pure `NODE_ENV=production node server.js` with minimal RAM usage (ideal for the StartUp plan) and does not load Vite in production.
- **Dynamic `PORT` Support** — The server automatically listens on SiteGround's injected `process.env.PORT` and trusts reverse-proxy HTTPS headers.
- **Express 4 SPA Routing + Health Check** — Direct page links (such as email verification and password reset URLs) work reliably in production, and `/api/health` confirms the live server status.

---

## Step 1: Create Your Node.js Project in SiteGround

1. Log in to your **SiteGround Client Area** (`siteground.co.uk`).
2. Go to **Websites → Node.js Projects** and click **New Project**.
3. Choose either:
   - **Upload ZIP** → select `collett-pt-siteground-release.zip`, **or**
   - **Import from GitHub** → push this repository to a private GitHub repo and connect it (recommended if you want automatic redeployments whenever you push updates).

---

## Step 2: Project Build & Start Settings

Verify these exact values in SiteGround's project configuration:

| Setting | Value |
| --- | --- |
| **Node.js Version** | **22 LTS** *(20 LTS also supported)* |
| **Build Command** | `npm run build` |
| **Start Command** | `npm start` |
| **Output Directory** | *(Leave blank — Express serves `dist/` directly)* |

> **Important:** Do **not** manually set a `PORT` environment variable in SiteGround — SiteGround assigns `PORT` automatically.

---

## Step 3: Add Environment Variables in SiteGround

In your SiteGround Node.js Project settings, open **Environment Variables** and add:

| Variable | Value / Notes |
| --- | --- |
| `NODE_ENV` | `production` |
| `APP_URL` | Your live URL (start with SiteGround's temporary URL to test, then update to `https://yourdomain.co.uk`) |
| `GEMINI_API_KEY` | Your paid Google AI / Gemini API key (powers AI Meal Scanner, AI Meal Planner, and dish photos) |
| `VITE_GOOGLE_MAPS_API_KEY` | Your Google Maps JavaScript API key *(must be set before running a build)* |
| `AUTH_SESSION_SECRET` | Any long random secret string (32+ characters) |

### Email Delivery (Choose ONE option)

- **Option A — Gmail App Password:**
  - `GMAIL_USER` = `jsc.pt.performance@gmail.com`
  - `GMAIL_APP_PASSWORD` = your 16-character Google App Password
- **Option B — SiteGround Email Account (SMTP):**
  - Create a mailbox in SiteGround Site Tools (e.g. `hello@yourdomain.co.uk`), then set:
    - `SMTP_HOST` = your SiteGround mail server hostname (from Site Tools → Email → Accounts → Mail Configuration)
    - `SMTP_PORT` = `465` (or `587`)
    - `SMTP_USER` = `hello@yourdomain.co.uk`
    - `SMTP_PASS` = your mailbox password
    - `SMTP_FROM` = `hello@yourdomain.co.uk`

---

## Step 4: Deploy & Test on Your Temporary Domain

1. Click **Deploy** in SiteGround. SiteGround will run `npm install`, `npm run build`, and `npm start`.
2. Open `https://YOUR-TEMP-DOMAIN/api/health` — you should see `{"ok":true,"environment":"production",...}`.
3. Test sign-in, AI Meal Scanner, AI Meal Planner (with dish images), and booking confirmation emails.

---

## Step 5: Connect Your Domain, SSL & External Allowlists

1. In SiteGround, map your custom `.co.uk` domain to the Node.js project and ensure **HTTPS / Let's Encrypt SSL** is active (required for mobile camera/barcode scanning and GPS run/cycle tracking).
2. Update `APP_URL` in SiteGround Environment Variables to `https://yourdomain.co.uk` and redeploy.
3. **Google Cloud Console (Google Maps API key):** Add `https://yourdomain.co.uk/*` and `https://www.yourdomain.co.uk/*` to your API key's HTTP referrer allowlist.
4. **Firebase Console (if using Firebase):** Add `yourdomain.co.uk` and `www.yourdomain.co.uk` under **Authentication → Settings → Authorized domains**.
