# Reliv Recruitment Form — Vercel Deployment

## Project Structure

```
reliv-recruit/
├── index.html          ← Static frontend (the form)
├── api/
│   └── submit.js       ← Vercel serverless function (email handler)
├── package.json
├── vercel.json         ← Routing config
└── .env.local          ← Local dev only (DO NOT commit)
```

---

## Deploy to Vercel (3 steps)

### 1. Install Vercel CLI
```bash
npm i -g vercel
```

### 2. Set environment variables in Vercel Dashboard
Go to → **Project → Settings → Environment Variables** and add:

| Key         | Value                             |
|-------------|-----------------------------------|
| GMAIL_USER  | relivcustomercare.in@gmail.com    |
| GMAIL_PASS  | ibmj qnlx gchi cfke               |

> ⚠️ Never put secrets in `vercel.json` or commit them to git.

### 3. Deploy
```bash
cd reliv-recruit
vercel --prod
```

That's it. Your form is live at `https://your-project.vercel.app`.

---

## Local Development

Create `.env.local`:
```
GMAIL_USER=relivcustomercare.in@gmail.com
GMAIL_PASS=ibmj qnlx gchi cfke
```

Then:
```bash
npm install
npx vercel dev
# → http://localhost:3000
```

---

## Position Rules

| Position | Rule |
|----------|------|
| CEO, CFO | 🔒 **Reserved** — blocked client + server side |
| CTO | ⭐ **Jiya only** — first name must be Jiya |
| All others | ✅ Open |

---

## Gmail App Password Setup

1. Enable 2FA on the Gmail account
2. Go to Google Account → Security → App Passwords
3. Generate a password for "Mail"
4. Use that 16-character password as `GMAIL_PASS`
