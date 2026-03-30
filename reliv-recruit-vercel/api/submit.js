// api/submit.js  —  Vercel Serverless Function
// Parses multipart/form-data (including optional CV file),
// enforces position rules, and sends a formatted HTML email via Gmail.

const nodemailer = require('nodemailer');
const Busboy     = require('busboy');

/* ─────────────────────────────────────────────────────────────────────────────
   VERCEL: disable the default body parser so we can stream the raw request
   ───────────────────────────────────────────────────────────────────────── */
export const config = { api: { bodyParser: false } };

/* ─── Constants ──────────────────────────────────────────────────────────── */
const MAX_FILE_BYTES   = 10 * 1024 * 1024;   // 10 MB
const ALLOWED_MIME     = new Set(['application/pdf','application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
const RESERVED_POS     = new Set(['CEO','CFO']);
const JIYA_ONLY_POS    = new Set(['CTO']);
const EMAIL_RE         = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* ─── Helpers ────────────────────────────────────────────────────────────── */
function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;') .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

function safeHref(url) {
  if (!url) return null;
  const u = String(url).trim();
  if (!/^https?:\/\//i.test(u)) return null;   // block javascript:, data: etc.
  return `<a href="${esc(u)}" style="color:#F26522;">${esc(u)}</a>`;
}

function isJiya(name) {
  return (name || '').trim().split(/\s+/)[0].toLowerCase() === 'jiya';
}

/* ─── Parse multipart/form-data ──────────────────────────────────────────── */
function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const fields = {};
    let   file   = null;   // { originalname, buffer, mimetype }
    let   fileSize = 0;

    const bb = Busboy({
      headers : req.headers,
      limits  : { fileSize: MAX_FILE_BYTES, files: 1, fields: 60 },
    });

    bb.on('field', (name, val) => { fields[name] = val; });

    bb.on('file', (name, stream, info) => {
      const { filename, mimeType } = info;
      // Reject files that aren't PDF/DOC/DOCX
      if (!ALLOWED_MIME.has(mimeType)) {
        stream.resume();   // drain stream
        return;
      }
      const chunks = [];
      stream.on('data', chunk => {
        fileSize += chunk.length;
        if (fileSize <= MAX_FILE_BYTES) chunks.push(chunk);
      });
      stream.on('end', () => {
        if (chunks.length) {
          file = { originalname: filename, buffer: Buffer.concat(chunks), mimetype: mimeType };
        }
      });
    });

    bb.on('finish', () => resolve({ fields, file }));
    bb.on('error',  err  => reject(err));

    req.pipe(bb);
  });
}

/* ─── Email builder ──────────────────────────────────────────────────────── */
function buildEmail(d, hasCV, cvName) {
  const row = (label, value) => {
    const v = (value != null && String(value).trim() !== '') ? String(value).trim() : null;
    if (!v) return '';
    return `<tr style="border-bottom:1px solid #F5F5F5;">
      <td style="padding:10px 14px;color:#888;width:42%;vertical-align:top;font-size:13px;">${label}</td>
      <td style="padding:10px 14px;font-weight:600;color:#111;font-size:13px;">${v}</td>
    </tr>`;
  };

  const section = (icon, title) =>
    `<tr><td colspan="2" style="background:#FFF4EE;color:#F26522;font-weight:700;
      font-size:11px;letter-spacing:.1em;text-transform:uppercase;
      padding:10px 14px;">${icon} ${esc(title)}</td></tr>`;

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>
  <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:660px;margin:0 auto;
    background:#fff;border-radius:12px;overflow:hidden;
    box-shadow:0 2px 20px rgba(0,0,0,0.08);">

    <div style="background:#F26522;padding:28px 32px;text-align:center;">
      <h1 style="color:#fff;margin:0;font-size:30px;font-weight:900;letter-spacing:-1px;">Reliv</h1>
      <p style="color:rgba(255,255,255,0.85);margin:6px 0 0;font-size:14px;">
        🧑‍💼 New Application — <strong style="color:#fff;">${esc(d.position) || '—'}</strong>
      </p>
    </div>

    <div style="padding:28px 32px;">
      <table style="width:100%;border-collapse:collapse;">

        ${section('👤','Applicant Info')}
        ${row('Full Name',   esc(d.name))}
        ${row('Email',       esc(d.email))}
        ${row('Phone',       esc(d.phone))}
        ${row('Gender',      esc(d.gender))}
        ${row('Age',         esc(d.age))}
        ${row('City',        esc(d.city))}
        ${row('LinkedIn',    safeHref(d.linkedin))}
        ${row('Portfolio',   safeHref(d.portfolio))}

        ${section('🏢','Position & Availability')}
        ${row('Applied Position',    esc(d.position))}
        ${row('Expected Salary',     esc(d.salary))}
        ${row('Notice Period',       esc(d.availability))}
        ${row('Time Commitment',     esc(d.timeCommit))}
        ${row('Open to Equity?',     esc(d.equity))}
        ${row('Work Mode',           esc(d.workMode))}

        ${section('📋','Background')}
        ${row('Experience',          esc(d.experience))}
        ${row('Education',           esc(d.education))}
        ${row('Current / Last Role', esc(d.currentRole))}
        ${row('Why Reliv?',          esc(d.whyReliv))}
        ${row('Strategy / Vision',   esc(d.strategy))}
        ${row('Message to CEO',      esc(d.messageToTeam))}
        ${row('Comments',            esc(d.comments))}
        ${row('Referred By',         esc(d.referral))}

        ${d.domainCategory ? section('🔧','Domains — ' + esc(d.domainCategory)) : ''}
        ${row('Marketing Brands',     esc(d.marketingBrands))}
        ${row('Campaigns',            esc(d.campaigns))}
        ${row('Instagram',            esc(d.instagram))}
        ${row('Other Socials',        esc(d.otherSocial))}
        ${row('Voiceover?',           esc(d.voiceover))}
        ${row('Can make Reels?',      esc(d.reels))}
        ${row('Can post Stories?',    esc(d.story))}
        ${row('Manage Social Media?', esc(d.socialManage))}
        ${row('ML/AI Project',        safeHref(d.mlProjectLink))}
        ${row('UI/UX Demo',           safeHref(d.uiuxLink))}
        ${row('Live Site',            safeHref(d.webdevLink))}
        ${row('Electronics Video',    safeHref(d.electronicsVideo))}
        ${row('Finance Tools',        esc(d.financeTools))}
        ${row('Domain Notes',         esc(d.domainNotes))}

      </table>

      <div style="margin-top:20px;padding:14px 16px;background:#F6F6F6;
        border-radius:10px;font-size:13px;color:#555;">
        ${hasCV
          ? `📎 <strong>CV attached:</strong> ${esc(cvName)}`
          : '📭 No CV attached.'}
      </div>
    </div>

    <div style="background:#F0F0F0;padding:14px 32px;text-align:center;
      border-top:1px solid #E8E8E8;">
      <p style="color:#AAA;font-size:12px;margin:0;">
        Submitted ${new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST
        &nbsp;·&nbsp; Reliv Recruitment Form
      </p>
    </div>
  </div>
  </body></html>`;
}

/* ─── Main handler ───────────────────────────────────────────────────────── */
export default async function handler(req, res) {
  // Only POST
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  // Must be multipart
  const ct = (req.headers['content-type'] || '');
  if (!ct.includes('multipart/form-data')) {
    return res.status(400).json({ ok: false, error: 'Expected multipart/form-data.' });
  }

  // Parse
  let fields, file;
  try {
    ({ fields, file } = await parseMultipart(req));
  } catch (err) {
    console.error('Parse error:', err);
    return res.status(400).json({ ok: false, error: 'Failed to parse form data.' });
  }

  const d = fields;

  // ── Validate required fields ────────────────────────────────────────────
  if (!d.name || !d.name.trim()) {
    return res.status(400).json({ ok: false, error: 'Full name is required.' });
  }
  if (!d.email || !EMAIL_RE.test(d.email.trim())) {
    return res.status(400).json({ ok: false, error: 'A valid email address is required.' });
  }

  // ── Position rules ──────────────────────────────────────────────────────
  const pos = (d.position || '').trim().toUpperCase();

  if (RESERVED_POS.has(pos)) {
    return res.status(403).json({
      ok: false, reserved: true,
      error: `The ${pos} position is reserved and not open for external applications.`,
    });
  }
  if (JIYA_ONLY_POS.has(pos) && !isJiya(d.name)) {
    return res.status(403).json({
      ok: false, reserved: true,
      error: 'The CTO position is exclusively reserved for applicants named Jiya.',
    });
  }

  // ── Env vars check ──────────────────────────────────────────────────────
  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = (process.env.GMAIL_PASS || '').replace(/\s/g, '');
  if (!gmailUser || !gmailPass) {
    console.error('Missing GMAIL_USER or GMAIL_PASS environment variables.');
    return res.status(500).json({ ok: false, error: 'Server email configuration error.' });
  }

  // ── Send email ──────────────────────────────────────────────────────────
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailPass },
  });

  const attachments = file
    ? [{ filename: file.originalname, content: file.buffer, contentType: file.mimetype }]
    : [];

  const html = buildEmail(d, !!file, file?.originalname);

  try {
    await transporter.sendMail({
      from:        `"Reliv Recruitment" <${gmailUser}>`,
      to:          gmailUser,
      replyTo:     d.email.trim(),
      subject:     `🧑‍💼 Application — ${d.position || 'Unknown'} | ${d.name.trim()} <${d.email.trim()}>`,
      html,
      attachments,
    });

    console.log(`✅ Sent: ${d.name} <${d.email}> → ${d.position}`);
    return res.status(200).json({ ok: true });

  } catch (err) {
    console.error('Mail error:', err.message);
    return res.status(500).json({ ok: false, error: 'Failed to send email. Please try again.' });
  }
}
