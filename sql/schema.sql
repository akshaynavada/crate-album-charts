CREATE TABLE IF NOT EXISTS public.charts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edit_token uuid NOT NULL DEFAULT gen_random_uuid(),
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
