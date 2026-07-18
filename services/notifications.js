const nodemailer = require('nodemailer');
const db = require('../db/connection');

function fullName(admission) {
  return [admission.first_name, admission.father_name, admission.surname]
    .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Student';
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
}

function eventLabel(eventType) {
  return ({
    FORM_SUBMITTED: 'Form Submitted',
    DOCUMENTS_PENDING: 'Documents Pending / Missing',
    ADMISSION_APPROVED: 'Admission Approved',
    ADMISSION_REJECTED: 'Admission Rejected'
  })[eventType] || eventType;
}

function buildMessage(eventType, admission, extra = {}) {
  const name = fullName(admission);
  const safeName = escapeHtml(name);
  const course = escapeHtml(admission.course || '—');
  const academicYear = escapeHtml(admission.academic_year || '2026-27');
  let subject = '';
  let title = '';
  let intro = '';
  let details = '';

  if (eventType === 'FORM_SUBMITTED') {
    subject = 'Admission Application Submitted Successfully — MBES College of Engineering';
    title = 'Admission Application Submitted';
    intro = `Dear ${safeName}, your admission application has been submitted successfully.`;
    details = `<tr><td>Application ID</td><td>#${admission.id}</td></tr>
      <tr><td>Course / Department</td><td>${course}</td></tr>
      <tr><td>Academic Year</td><td>${academicYear}</td></tr>
      <tr><td>Status</td><td>Pending Verification</td></tr>`;
  } else if (eventType === 'DOCUMENTS_PENDING') {
    const docs = Array.isArray(extra.documents) ? extra.documents : [];
    subject = 'Documents Pending for Admission — MBES College of Engineering';
    title = 'Admission Documents Require Attention';
    intro = `Dear ${safeName}, the admission office has marked the following document(s) as pending or missing.`;
    details = `<tr><td>Application ID</td><td>#${admission.id}</td></tr>
      <tr><td>Documents</td><td>${docs.length ? docs.map(escapeHtml).join('<br>') : 'Please contact the Admission Cell'}</td></tr>
      <tr><td>Status</td><td>Action Required</td></tr>`;
  } else if (eventType === 'ADMISSION_APPROVED') {
    subject = 'Congratulations! Your Admission is Approved — MBES College of Engineering';
    title = 'Admission Approved';
    intro = `Congratulations ${safeName}! Your admission has been approved.`;
    details = `<tr><td>Registration Number</td><td>${escapeHtml(admission.reg_no || 'Will be provided by Admission Cell')}</td></tr>
      <tr><td>Course / Department</td><td>${course}</td></tr>
      <tr><td>Academic Year</td><td>${academicYear}</td></tr>
      <tr><td>Status</td><td>Approved</td></tr>`;
  } else if (eventType === 'ADMISSION_REJECTED') {
    subject = 'Admission Application Status — MBES College of Engineering';
    title = 'Admission Application Update';
    intro = `Dear ${safeName}, your admission application has not been approved at this stage.`;
    details = `<tr><td>Application ID</td><td>#${admission.id}</td></tr>
      <tr><td>Reason / Remark</td><td>${escapeHtml(extra.remark || admission.remark || 'Please contact the Admission Cell')}</td></tr>
      <tr><td>Status</td><td>Rejected</td></tr>`;
  } else {
    throw new Error(`Unsupported notification event: ${eventType}`);
  }

  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f5;font-family:Arial,sans-serif;color:#222">
    <div style="max-width:640px;margin:24px auto;background:#fff;border:1px solid #e2e2e2">
      <div style="background:#8b1e3f;color:#fff;padding:24px;text-align:center">
        <div style="font-size:13px;letter-spacing:.8px">MAHATMA BASAVESHWAR EDUCATION SOCIETY</div>
        <h1 style="font-size:23px;margin:8px 0 3px">College of Engineering, Ambajogai</h1>
        <div style="font-size:13px">Admission Management Portal</div>
      </div>
      <div style="padding:28px">
        <h2 style="color:#8b1e3f;margin-top:0">${title}</h2>
        <p style="line-height:1.6">${intro}</p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0">
          ${details.replace(/<tr>/g,'<tr style="border-bottom:1px solid #eee">').replace(/<td>/g,'<td style="padding:10px 8px;vertical-align:top">')}
        </table>
        <p style="line-height:1.6">For any clarification, please contact the Admission Cell.</p>
        <p style="margin-top:28px">Regards,<br><strong>Admission Cell</strong><br>MBES College of Engineering, Ambajogai</p>
      </div>
      <div style="background:#f0f0f0;padding:14px;text-align:center;font-size:11px;color:#666">
        This is an automated admission notification. Please do not reply to this email unless instructed by the college.
      </div>
    </div></body></html>`;

  return { subject, html, text: `${title}\n\n${intro}\n\nApplication ID: #${admission.id}\nCourse: ${admission.course || '—'}\n\nAdmission Cell\nMBES College of Engineering, Ambajogai` };
}

function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!smtpConfigured()) throw new Error('SMTP is not configured. Set SMTP_HOST, SMTP_USER and SMTP_PASS in .env');
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}

async function sendAdmissionEmail(eventType, admissionId, extra = {}, options = {}) {
  const result = await db.query('SELECT * FROM admissions WHERE id=$1', [admissionId]);
  const admission = result.rows[0];
  if (!admission) throw new Error('Admission not found for notification');

  const recipient = String(admission.email || '').trim();
  const studentName = fullName(admission);
  const message = buildMessage(eventType, admission, extra);
  const payload = JSON.stringify({ eventType, admissionId, extra });

  const insertResult = await db.query(`
    INSERT INTO notification_history
      (admission_id, student_name, event_type, channel, recipient, subject, status, payload_json)
    VALUES ($1, $2, $3, 'email', $4, $5, 'queued', $6)
    RETURNING id
  `, [admission.id, studentName, eventType, recipient, message.subject, payload]);

  const historyId = insertResult.rows[0].id;

  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    await db.query(`UPDATE notification_history SET status='failed', error_details=$1 WHERE id=$2`,
      ['Student email address is missing or invalid', historyId]);
    return { ok:false, historyId, error:'Student email address is missing or invalid' };
  }

  try {
    const transporter = getTransporter();
    const sent = await transporter.sendMail({
      from: process.env.EMAIL_FROM || `"MBES Admission Cell" <${process.env.SMTP_USER}>`,
      replyTo: process.env.EMAIL_REPLY_TO || undefined,
      to: recipient,
      subject: message.subject,
      text: message.text,
      html: message.html
    });
    await db.query(`UPDATE notification_history
      SET status='sent', error_details=NULL, provider_message_id=$1, sent_at=NOW()
      WHERE id=$2`, [sent.messageId || null, historyId]);
    return { ok:true, historyId, messageId:sent.messageId };
  } catch (error) {
    await db.query(`UPDATE notification_history SET status='failed', error_details=$1 WHERE id=$2`,
      [String(error.message || error).slice(0, 1000), historyId]);
    return { ok:false, historyId, error:String(error.message || error) };
  }
}

function queueAdmissionEmail(eventType, admissionId, extra = {}) {
  setImmediate(() => {
    sendAdmissionEmail(eventType, admissionId, extra).catch(err => {
      console.error('Notification error:', err);
    });
  });
}

module.exports = { sendAdmissionEmail, queueAdmissionEmail, eventLabel, smtpConfigured };
