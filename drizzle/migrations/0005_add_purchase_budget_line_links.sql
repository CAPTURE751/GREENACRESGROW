ALTER TABLE public.purchases
  ADD COLUMN IF NOT EXISTS budget_id uuid,
  ADD COLUMN IF NOT EXISTS budget_category text,
  ADD COLUMN IF NOT EXISTS budget_item_id text,
  ADD COLUMN IF NOT EXISTS budget_item_name text;