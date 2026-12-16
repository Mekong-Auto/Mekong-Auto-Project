CREATE TABLE IF NOT EXISTS public.customer_profiles (
    customer_id UUID PRIMARY KEY,
    user_id UUID UNIQUE NULL REFERENCES public.users(user_id) ON DELETE SET NULL,
    full_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL UNIQUE,
    email VARCHAR(128),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_customer_profiles_full_name
    ON public.customer_profiles (LOWER(full_name));

INSERT INTO public.customer_profiles
    (customer_id, user_id, full_name, phone, email, created_at, updated_at)
SELECT user_id, user_id, full_name, phone, email, created_at, updated_at
FROM public.users
WHERE user_type = 'CUSTOMER'
ON CONFLICT (customer_id) DO UPDATE SET
    user_id = COALESCE(public.customer_profiles.user_id, EXCLUDED.user_id),
    full_name = COALESCE(NULLIF(public.customer_profiles.full_name, ''), EXCLUDED.full_name),
    email = COALESCE(public.customer_profiles.email, EXCLUDED.email),
    updated_at = GREATEST(public.customer_profiles.updated_at, EXCLUDED.updated_at);
