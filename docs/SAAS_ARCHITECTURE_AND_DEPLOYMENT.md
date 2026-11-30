# Skolic — Subscription-Based School Management SaaS Platform
## System Architecture, Deployment & Administrative Operations Guide

---

### Executive Summary

**Skolic** has been transformed from a single-school system into a multi-tenant, subscription-based educational SaaS platform tailored for schools, colleges, and academies in Pakistan.

Every school operates inside an isolated tenant context (`organizations` table + RLS policies). Unapproved or expired schools have their operational dashboards locked, while administrators can register, select packages, submit payment receipts via Pakistani payment gateways (Bank IBFT, Easypaisa, JazzCash), receive transactional notifications, download official PDF invoices, and manage renewals or upgrades.

---

### 1. Multi-Tenant Architecture & Data Isolation

```
┌─────────────────────────────────────────────────────────────┐
│                    SKOLIC PUBLIC WEB / SaaS                 │
│      Landing Page  •  Register  •  Pricing  •  Billing      │
└──────────────────────────────┬──────────────────────────────┘
                               │
                ┌──────────────┴──────────────┐
                ▼                             ▼
   ┌─────────────────────────┐   ┌─────────────────────────┐
   │ School Tenant A (Org A) │   │ School Tenant B (Org B) │
   ├─────────────────────────┤   ├─────────────────────────┤
   │ - Main & Branch Campuses│   │ - Main & Branch Campuses│
   │ - Students & Guardians  │   │ - Students & Guardians  │
   │ - Teachers & Roles      │   │ - Teachers & Roles      │
   │ - Attendance & QR       │   │ - Attendance & QR       │
   │ - Fees & Invoices       │   │ - Fees & Invoices       │
   │ - Exams & LMS           │   │ - Exams & LMS           │
   │ - Subscription: ACTIVE  │   │ - Subscription: DEMO    │
   └─────────────────────────┘   └─────────────────────────┘
                ▲                             ▲
                └──────────────┬──────────────┘
                               │
            ┌──────────────────┴──────────────────┐
            │        SUPER ADMIN DASHBOARD        │
            │ • 24-Hour Payment Verification      │
            │ • Package & Pricing Management      │
            │ • Payment Accounts Configuration    │
            │ • Tenant Suspension / Reactivation  │
            │ • Audit Logs & System Analytics     │
            └─────────────────────────────────────┘
```

#### Multi-Tenant Security & Row Level Security (RLS)
- **Tenant Root:** `organizations.id` (UUID) serves as the primary tenant identifier.
- **Tenant Context:** Users belong to organizations via `organization_members` and have their `organization_id` bound to their profile and JWT claims.
- **RLS Enforcement:** The consolidated `supabase/SETUP_ALL.sql` setup applies the school and SaaS policies:
  - School administrators can only view/manage their own school's records.
  - Teachers and students can only view records belonging to their assigned campus/class.
  - Payment slips are uploaded to a **private** Supabase storage bucket (`payment-receipts`) accessible only by that school's administrator and platform Super Admins.
  - Super Admin is verified via server-side checks (`profiles.role = 'super_admin'`) and `public.is_platform_admin()`.

---

### 2. Subscription Packages & Business Rules

All packages are fully configurable from the Super Admin dashboard without code modification:

| Package | Display Price | Duration | Target | Quota / Limits |
| :--- | :--- | :--- | :--- | :--- |
| **Demo Plan** | Rs. 500 | 7 Days | Evaluation | 1 Campus, 50 Students, 5 Teachers. Preserves demo data upon upgrade. |
| **Monthly Subscription** | Rs. 5,000 | 30 Days | Flexible Month-to-Month | Unlimited campuses, students, and teachers. Starts from approval date. |
| **Yearly Subscription** | Rs. 54,000 *(10% off Rs. 60,000)* | 12 Months | Recommended Annual | Save Rs. 6,000. Priority support. Zero monthly hassle. |
| **Lifetime / Dedicated** | Rs. 299,000 *(Range Rs. 250k–300k)* | Perpetual | Dedicated Solution | Dedicated branded deployment, custom domain, perpetual license under contract scope. |

#### Subscription Date Math & Renewal Logic
1. **Approval Date Anchor:** A new subscription period begins on the exact timestamp the Super Admin approves the payment.
2. **Early Renewal (Preserves Paid Days):** If a school renews before its active subscription expires, the new duration is added to `existing.expires_at`. Customers never lose remaining paid days.
3. **Renewal After Expiry:** If a subscription has already expired, the new period begins fresh from the new approval timestamp.
4. **Automatic Expiration & Gating:** When a subscription expires, backend middleware and layout guards lock operational modules (`/admin/students`, `/admin/teachers`, etc.) and redirect administrators to `/admin/billing` where data is safely preserved.

---

### 3. Pakistani Manual Payment Verification Workflow

```
1. Customer selects Package (Demo / Monthly / Yearly / Lifetime)
      │
2. Transfers exact amount to Bank IBFT / Easypaisa / JazzCash account
      │
3. Uploads receipt screenshot (JPG, PNG, or PDF, max 5 MB) + Transaction ID (TID)
      │
4. Payment Reference generated (e.g. SKL-PAY-20261128-A4B1)
      │
5. Status set to PENDING_VERIFICATION • 24-Hour countdown displayed
      │
6. Super Admin reviews receipt & TID in Super Admin Portal
      ├───────────────────────┬────────────────────────┐
      ▼                       ▼                        ▼
[Approve]                [Reject]               [Request Info]
  - Sub activated          - Rejection reason      - Notes sent to
  - Expiry calculated        emailed to customer     customer for clarification
  - Single-use password    - Allowed to resubmit
    activation token sent    corrected receipt
  - PDF Invoice generated
```

---

### 4. Database Setup

Run `supabase/SETUP_ALL.sql` once in the Supabase SQL Editor. It consolidates
the baseline school schema, helper functions, RLS policies, indexes, storage,
RBAC, audit logging, SaaS subscriptions and payments, and the school finance
and LMS tables. Do not run individual migration files in addition to this setup.

---

### 5. Transactional Email System

Skolic uses server-side Nodemailer with responsive HTML templates:
- **Registration Welcome Email:** Sent upon school registration with link to complete payment.
- **Payment Slip Submitted Email:** Confirms receipt and informs the customer of the 24-hour review SLA.
- **Payment Approved & Activation Email:** Contains official account activation details, subscription expiry, and a single-use secure link (expires in 48 hours) for password creation.
- **Payment Rejected Email:** Provides the rejection reason and a direct link to re-upload.
- **Subscription Renewal Reminders:** Scheduled notices sent 7 days, 3 days, 1 day, on the day of expiry, and post-expiry.

#### SMTP Configuration (`.env.local`)
```env
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=official.skolic@gmail.com
SMTP_PASS=your-google-app-password
SMTP_FROM_EMAIL=official.skolic@gmail.com
SMTP_FROM_NAME="Skolic Administration Team"
```

---

### 6. Scheduled Lifecycle Worker (Cron Job)

The subscription lifecycle endpoint is located at:
```
GET /api/cron/subscriptions
Header: Authorization: Bearer <CRON_SECRET>
```

Functions executed automatically:
1. Detects subscriptions reaching expiration (`diffMs <= 0`) and transitions them to `expired`.
2. Updates organization status to `expired` without deleting any school data.
3. Identifies subscriptions within 7 days of expiry and transitions them to `expiring_soon`.
4. Sends renewal reminder emails at stages `7d`, `3d`, `1d`, `0d`, and `post` (with duplicate suppression).

Configure this endpoint to run daily on Vercel Cron or any standard cron service:
```json
{
  "crons": [
    {
      "path": "/api/cron/subscriptions",
      "schedule": "0 0 * * *"
    }
  ]
}
```

---

### 7. Super Admin Initial Setup

1. **Initial Super Admin Seed:**
   Set in `.env.local`:
   ```env
   SUPER_ADMIN_EMAIL=admin@skolic.pk
   SUPER_ADMIN_PASSWORD=YourSecureAdminPassword123!
   ```
   Or update the role in Supabase:
   ```sql
   UPDATE public.profiles
   SET role = 'super_admin'
   WHERE email = 'admin@skolic.pk';
   ```

2. **Configure Payment Accounts:**
   - Log in at `/login` as Super Admin.
   - Go to `/super-admin` → **Settings** tab.
   - Fill in actual Bank Name, Account Title, Account Number, IBAN, Easypaisa, and JazzCash numbers.
   - Fill in Official WhatsApp Number and Support Email.

---

### 8. Android WebView Compatibility

Skolic retains 100% Android WebView compatibility:
- Responsive Tailwind layouts optimized for mobile displays.
- Safe file download helper (`lib/saas/android-webview.ts`) detects Android WebView user agent and bridges downloads via Android JavaScript interface (`window.Android.saveBase64File`) when present, falling back to standard blob object URLs for standard browsers.
- Invoices and receipts can be downloaded directly on Android devices.

---

### 9. Database Backup & Disaster Recovery Recommendations

1. **Daily Automated Snapshots:** Ensure daily automated backups are enabled in the Supabase Project Dashboard under *Database* → *Backups*.
2. **Point-In-Time Recovery (PITR):** Recommended for production deployments with financial transaction volume.
3. **Receipt Storage Durability:** Receipts are retained in Supabase Storage with private ACLs; never delete uploaded receipts even if a payment is rejected to maintain an unbroken audit trail.
4. **Audit Logs:** The `audit_logs` table records every administrative approval, rejection, suspension, and price update with actor ID and timestamp.
