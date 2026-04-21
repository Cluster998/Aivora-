require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const LEADS_FILE = path.join(__dirname, 'data', 'leads.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize leads file
if (!fs.existsSync(LEADS_FILE)) {
  fs.writeFileSync(LEADS_FILE, JSON.stringify([], null, 2));
}

// ─── Nodemailer Gmail Transporter ────────────────────────────────────
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASS,
  },
});

// ─── Send Lead Notification Email ────────────────────────────────────
async function sendLeadEmail(lead) {
  const submittedAt = new Date(lead.submittedAt).toLocaleString('en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
  });

  const html = `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="UTF-8" />
    <style>
      body { font-family: 'Segoe UI', Arial, sans-serif; background: #f4f6fb; margin: 0; padding: 0; }
      .wrapper { max-width: 580px; margin: 40px auto; background: #fff; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.09); }
      .header { background: linear-gradient(135deg, #6c47ff 0%, #a78bfa 100%); padding: 36px 40px 28px; }
      .header h1 { color: #fff; margin: 0; font-size: 22px; letter-spacing: -0.3px; }
      .header p { color: rgba(255,255,255,0.85); margin: 6px 0 0; font-size: 14px; }
      .badge { display: inline-block; background: rgba(255,255,255,0.2); color: #fff; font-size: 12px; font-weight: 600; padding: 3px 12px; border-radius: 20px; margin-top: 12px; letter-spacing: 0.5px; }
      .body { padding: 32px 40px; }
      .row { display: flex; margin-bottom: 18px; align-items: flex-start; }
      .label { color: #8b8fa8; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.6px; min-width: 130px; padding-top: 2px; }
      .value { color: #1e1e2e; font-size: 15px; font-weight: 500; word-break: break-word; }
      .divider { border: none; border-top: 1px solid #f0f0f5; margin: 8px 0 24px; }
      .message-box { background: #f7f7fc; border-left: 3px solid #6c47ff; border-radius: 6px; padding: 14px 18px; color: #3a3a5c; font-size: 14px; line-height: 1.6; margin-top: 4px; }
      .footer { background: #f7f7fc; padding: 20px 40px; text-align: center; color: #aaa; font-size: 12px; }
      .footer strong { color: #6c47ff; }
      a.btn { display: inline-block; background: #6c47ff; color: #fff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-size: 14px; font-weight: 600; margin-top: 10px; }
    </style>
  </head>
  <body>
    <div class="wrapper">
      <div class="header">
        <h1>🎉 New Lead Received!</h1>
        <p>Someone just claimed their free website through Aivora.</p>
        <span class="badge">NEW LEAD</span>
      </div>
      <div class="body">
        <div class="row">
          <div class="label">👤 Name</div>
          <div class="value">${lead.name}</div>
        </div>
        <div class="row">
          <div class="label">📧 Email</div>
          <div class="value"><a href="mailto:${lead.email}" style="color:#6c47ff;">${lead.email}</a></div>
        </div>
        <div class="row">
          <div class="label">📞 Phone</div>
          <div class="value">${lead.phone || '—'}</div>
        </div>
        <hr class="divider" />
        <div class="row">
          <div class="label">🏢 Business</div>
          <div class="value">${lead.business}</div>
        </div>
        <div class="row">
          <div class="label">🏷️ Type</div>
          <div class="value">${lead.businessType || '—'}</div>
        </div>
        <div class="row">
          <div class="label">🕐 Submitted</div>
          <div class="value">${submittedAt}</div>
        </div>
        ${lead.message ? `
        <div style="margin-top:10px;">
          <div class="label" style="margin-bottom:8px;">💬 Message</div>
          <div class="message-box">${lead.message}</div>
        </div>` : ''}
        <div style="text-align:center; margin-top:32px;">
          <a class="btn" href="mailto:${lead.email}?subject=Your Free Website – Aivora&body=Hi ${encodeURIComponent(lead.name)},%0D%0A%0D%0AThanks for claiming your free website!">Reply to Lead</a>
        </div>
      </div>
      <div class="footer">
        Sent by <strong>Aivora</strong> lead system • Lead ID: #${lead.id}
      </div>
    </div>
  </body>
  </html>
  `;

  const mailOptions = {
    from: `"Aivora Leads" <${process.env.GMAIL_USER}>`,
    to: process.env.NOTIFY_EMAIL,
    subject: `🎉 New Lead: ${lead.name} — ${lead.business}`,
    html,
  };

  await transporter.sendMail(mailOptions);
  console.log(`[EMAIL SENT] Notification sent for lead: ${lead.name} (${lead.email})`);
}

// ─── Submit a new lead ────────────────────────────────────────────────
app.post('/api/submit-lead', async (req, res) => {
  const { name, email, phone, business, businessType, message } = req.body;

  if (!name || !email || !business) {
    return res.status(400).json({ success: false, error: 'Name, email, and business name are required.' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }

  const leads = JSON.parse(fs.readFileSync(LEADS_FILE, 'utf-8'));

  const newLead = {
    id: Date.now(),
    name,
    email,
    phone: phone || '',
    business,
    businessType: businessType || '',
    message: message || '',
    submittedAt: new Date().toISOString(),
    status: 'new'
  };

  leads.push(newLead);
  fs.writeFileSync(LEADS_FILE, JSON.stringify(leads, null, 2));

  console.log(`[NEW LEAD] ${name} — ${business} (${email})`);

  // Send email notification (non-blocking — don't fail the response if email fails)
  sendLeadEmail(newLead).catch(err => {
    console.error('[EMAIL ERROR]', err.message);
  });

  res.json({ success: true, message: "Thank you! We'll be in touch within 24 hours." });
});

// ─── Get all leads (admin) ────────────────────────────────────────────
app.get('/api/leads', (req, res) => {
  const leads = JSON.parse(fs.readFileSync(LEADS_FILE, 'utf-8'));
  res.json({ success: true, count: leads.length, leads });
});

// ─── FAQ endpoint ─────────────────────────────────────────────────────
app.get('/api/faq', (req, res) => {
  res.json({
    success: true,
    faqs: [
      { q: "Is it really free?", a: "Yes — the website build is completely free. You pay a small monthly hosting and maintenance fee to keep it live, secure, and updated." },
      { q: "What's the monthly fee?", a: "Our plans start from just $29/month, which covers hosting, SSL, security, and unlimited content edits." },
      { q: "How long does it take?", a: "Most websites are live within 7–10 business days after your onboarding call." },
      { q: "Do I own the website?", a: "Yes. You own the content and domain. If you ever leave, we'll export your site files to you at no cost." },
      { q: "Can I cancel anytime?", a: "Absolutely. No contracts, no cancellation fees. Cancel anytime with 30 days notice." },
      { q: "What kind of businesses do you work with?", a: "We work with any local or service-based business — salons, dentists, plumbers, gyms, restaurants, solicitors, and more." },
      { q: "Do I need to provide content for my website?", a: "Not necessarily. We can work with whatever you have — even just a few notes about your business. Our team can write the copy and source professional imagery for you as part of the free build." },
      { q: "Will my website show up on Google?", a: "Yes. Every website we build is optimized for local SEO from day one — proper page titles, meta descriptions, schema markup, and Google Business Profile guidance — so you start getting found faster." }
    ]
  });
});

app.listen(PORT, () => {
  console.log(`\n✅ Aivora is running at http://localhost:${PORT}`);
  console.log(`📋 View leads at http://localhost:${PORT}/api/leads\n`);
});
