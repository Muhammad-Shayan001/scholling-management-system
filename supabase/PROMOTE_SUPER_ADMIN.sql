-- Promote the existing, email-confirmed Supabase Auth user to platform admin.
-- Create and confirm the Auth user in Supabase Dashboard first.
-- Set or reset its password through Supabase Auth; never store passwords here.

BEGIN;

DO $$
BEGIN
    CREATE TYPE public.user_role AS ENUM (
        'super_admin',
        'admin',
        'teacher',
        'student',
        'parent'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END;
$$;

DO $$
BEGIN
    CREATE TYPE public.user_status AS ENUM (
        'pending',
        'approved',
        'rejected',
        'suspended'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END;
$$;

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    role public.user_role NOT NULL DEFAULT 'student',
    organization_id UUID,
    status public.user_status NOT NULL DEFAULT 'pending',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS email TEXT,
    ADD COLUMN IF NOT EXISTS full_name TEXT,
    ADD COLUMN IF NOT EXISTS role public.user_role NOT NULL DEFAULT 'student',
    ADD COLUMN IF NOT EXISTS organization_id UUID,
    ADD COLUMN IF NOT EXISTS status public.user_status NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.profiles
    ALTER COLUMN organization_id DROP NOT NULL;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_read_own_auth_user" ON public.profiles;
CREATE POLICY "profiles_read_own_auth_user"
ON public.profiles
FOR SELECT
TO authenticated
USING (id = auth.uid());

UPDATE public.profiles AS profile
SET email = auth_user.email
FROM auth.users AS auth_user
WHERE profile.id = auth_user.id
  AND (profile.email IS NULL OR BTRIM(profile.email) = '');

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE email IS NULL OR BTRIM(email) = ''
    ) THEN
        RAISE EXCEPTION
            'Cannot promote super admin: one or more profile rows have no matching Auth email. Resolve those profiles first.';
    END IF;

    ALTER TABLE public.profiles ALTER COLUMN email SET NOT NULL;
END;
$$;

DO $$
DECLARE
    target_email CONSTANT TEXT := 'shayan.javed091@gmail.com';
    matching_users INTEGER;
    target_user_id UUID;
    confirmed_email TEXT;
BEGIN
    SELECT COUNT(*)
    INTO matching_users
    FROM auth.users
    WHERE lower(email) = lower(target_email);

    IF matching_users = 0 THEN
        RAISE EXCEPTION
            'No Supabase Auth user found for %. Create the user in Supabase Dashboard, confirm its email, then rerun this script.',
            target_email;
    END IF;

    IF matching_users > 1 THEN
        RAISE EXCEPTION
            'Multiple Supabase Auth users match %. Resolve duplicate accounts before promotion.',
            target_email;
    END IF;

    SELECT id, email
    INTO target_user_id, confirmed_email
    FROM auth.users
    WHERE lower(email) = lower(target_email)
      AND email_confirmed_at IS NOT NULL;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'The Supabase Auth user for % must confirm its email before promotion.',
            target_email;
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        role,
        organization_id,
        status,
        is_active
    )
    VALUES (
        target_user_id,
        confirmed_email,
        'super_admin',
        NULL,
        'approved',
        TRUE
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        role = EXCLUDED.role,
        organization_id = NULL,
        status = EXCLUDED.status,
        is_active = EXCLUDED.is_active,
        updated_at = NOW();
END;
$$;

COMMIT;

SELECT
    auth_user.email,
    profile.role::TEXT AS role,
    profile.organization_id,
    profile.status::TEXT AS status,
    profile.is_active
FROM auth.users AS auth_user
JOIN public.profiles AS profile ON profile.id = auth_user.id
WHERE lower(auth_user.email) = lower('shayan.javed091@gmail.com');
