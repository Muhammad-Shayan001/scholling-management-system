export type SubscriptionStatus =
  | 'pending_payment'
  | 'pending_verification'
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'suspended'
  | 'rejected'
  | 'lifetime'
  | 'canceled';

export type PaymentSubmissionStatus =
  | 'pending_verification'
  | 'approved'
  | 'rejected'
  | 'info_requested';

export type BillingInterval = 'demo' | 'monthly' | 'yearly' | 'lifetime' | 'custom';

export interface SubscriptionPlan {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  billing_interval: BillingInterval;
  duration_days: number | null;
  duration_months: number | null;
  original_price_pkr: number;
  discount_percent: number;
  final_price_pkr: number;
  price_range_label: string | null;
  savings_label: string | null;
  max_campuses: number | null;
  max_students: number | null;
  max_teachers: number | null;
  features: string[];
  is_recommended: boolean;
  is_active: boolean;
  display_order: number;
}

export interface SubscriptionRecord {
  id: string;
  organization_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  starts_at: string | null;
  expires_at: string | null;
  is_lifetime: boolean;
  is_demo: boolean;
  auto_renew: boolean;
  last_reminder_sent_at: string | null;
  reminder_stage: '7d' | '3d' | '1d' | '0d' | 'post' | null;
  created_at: string;
  updated_at: string;
  plan?: SubscriptionPlan;
}

export interface PaymentMethodConfig {
  id: string;
  type: 'bank_transfer' | 'easypaisa' | 'jazzcash' | 'other';
  provider_name: string;
  account_holder_name: string;
  account_number: string;
  iban: string | null;
  mobile_number: string | null;
  qr_code_url: string | null;
  instructions: string | null;
  is_active: boolean;
  display_order: number;
}

export interface SubscriptionPaymentRecord {
  id: string;
  payment_reference: string;
  organization_id: string;
  subscription_id: string | null;
  plan_id: string;
  submitted_by: string | null;
  payment_type: 'new' | 'renewal' | 'upgrade' | 'resubmission';
  payment_method_id: string | null;
  payment_method_name: string;
  amount_pkr: number;
  transaction_id: string;
  transaction_date: string;
  receipt_path: string;
  receipt_file_name: string | null;
  receipt_mime_type: string | null;
  customer_message: string | null;
  status: PaymentSubmissionStatus;
  review_deadline_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
  plan?: SubscriptionPlan;
  organization?: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    city: string | null;
  };
  submitter?: {
    id: string;
    full_name: string;
    email: string;
  };
}

export interface SaasInvoiceRecord {
  id: string;
  invoice_number: string;
  organization_id: string;
  payment_id: string;
  subscription_id: string | null;
  school_name: string;
  admin_name: string;
  plan_name: string;
  original_price_pkr: number;
  discount_pkr: number;
  final_amount_pkr: number;
  payment_method: string;
  transaction_reference: string;
  approved_at: string;
  valid_from: string;
  valid_until: string | null;
  status: 'paid' | 'void';
  created_at: string;
}

export interface SupportContacts {
  whatsapp: string;
  phone: string;
  email: string;
  instructions?: string;
}

export interface PlatformBranding {
  product_name: string;
  tagline: string;
  logo_url: string;
  website_url: string;
  currency: string;
}

export interface RegistrationConfig {
  registration_enabled: boolean;
  demo_enabled: boolean;
  review_sla_hours: number;
}
