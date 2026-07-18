# MBES Admission Portal - Email Notification Setup

## Automatic email events
- Form submitted
- Documents changed to Pending or Missing
- Admission approved
- Admission rejected

Every attempt is saved in `notification_history` and displayed in the Admin Dashboard.

## 1. Create `.env`
Copy `.env.example` to `.env`.

Windows CMD:
```
copy .env.example .env
```

## 2. Enter SMTP credentials
Example variable names:
```
SMTP_HOST=your-smtp-host
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-login
SMTP_PASS=your-smtp-password-or-api-key
EMAIL_FROM="MBES Admission Cell <your-verified-sender@example.com>"
EMAIL_REPLY_TO=admission@example.com
```

Use SMTP credentials issued by your selected email provider. Do not put the password in source files and do not upload `.env` to GitHub.

## 3. Restart
```
Ctrl + C
npm start
```

## 4. Test
1. Log in as Clerk.
2. Create a test admission with an email address you can access.
3. Save the form.
4. Log in as Admin.
5. Open Email Notification History.
6. Confirm status SENT.
7. If FAILED, read the Error column and correct SMTP settings.
8. Use Resend Email after fixing configuration.

## Notes
- The admission save/approve/reject request does not wait for email delivery. Email runs in the background.
- Missing/invalid student email addresses are recorded as FAILED.
- Document pending/missing emails use a 10-minute duplicate-snapshot guard to reduce repeated identical messages.
