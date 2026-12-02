CREATE OR REPLACE FUNCTION public.enforce_payment_status_permission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public, pg_temp
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_role public.user_role;
BEGIN
  -- Privileged server-side operations without an end-user identity remain supported.
  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_role := public.get_user_role(v_user_id);
  IF v_role IN ('admin'::public.user_role, 'staff'::public.user_role) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.payment_status IS DISTINCT FROM 'pending'
       AND NEW.payment_status IS NOT NULL THEN
      RAISE EXCEPTION USING
        ERRCODE = '42501',
        MESSAGE = 'Only administrators and staff can set payment status';
    END IF;
  ELSIF NEW.payment_status IS DISTINCT FROM OLD.payment_status THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'Only administrators and staff can change payment status';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_payment_status_permission() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enforce_payment_status_permission() TO authenticated, service_role;

DROP TRIGGER IF EXISTS guard_sales_payment_status ON public.sales;
CREATE TRIGGER guard_sales_payment_status
BEFORE INSERT OR UPDATE ON public.sales
FOR EACH ROW
EXECUTE FUNCTION public.enforce_payment_status_permission();

DROP TRIGGER IF EXISTS guard_purchases_payment_status ON public.purchases;
CREATE TRIGGER guard_purchases_payment_status
BEFORE INSERT OR UPDATE ON public.purchases
FOR EACH ROW
EXECUTE FUNCTION public.enforce_payment_status_permission();

DROP POLICY IF EXISTS "auth read templates" ON public.programme_templates;
CREATE POLICY "creator read templates"
ON public.programme_templates
FOR SELECT
TO authenticated
USING (auth.uid() = created_by);

DROP POLICY IF EXISTS "auth read tstages" ON public.template_stages;