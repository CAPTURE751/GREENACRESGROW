CREATE OR REPLACE FUNCTION public.is_farm_member(_user_id uuid, _farm_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT _user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.farm_members
      WHERE user_id = _user_id
        AND farm_id = _farm_id
    );
$function$;

REVOKE ALL ON FUNCTION public.is_farm_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_farm_member(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_user_role(user_id uuid)
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT profile.role
  FROM public.profiles AS profile
  WHERE profile.user_id = $1
    AND (
      profile.user_id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.profiles AS caller
        WHERE caller.user_id = auth.uid()
          AND caller.role IN ('admin'::public.user_role, 'staff'::public.user_role)
      )
    );
$function$;

REVOKE ALL ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_role(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.validate_inventory_movement_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_inventory_farm_id uuid;
  v_inventory_creator uuid;
  v_caller_role public.user_role;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT farm_id, created_by
  INTO v_inventory_farm_id, v_inventory_creator
  FROM public.inventory
  WHERE id = NEW.inventory_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Not authorized to record a movement for this inventory item';
  END IF;

  v_caller_role := public.get_user_role(auth.uid());

  IF v_inventory_farm_id IS NULL THEN
    IF v_inventory_creator IS DISTINCT FROM auth.uid()
       AND v_caller_role IS DISTINCT FROM 'admin'::public.user_role
       AND v_caller_role IS DISTINCT FROM 'staff'::public.user_role THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Not authorized to record a movement for this inventory item';
    END IF;
  ELSE
    IF NOT public.is_farm_member(auth.uid(), v_inventory_farm_id)
       AND v_caller_role IS DISTINCT FROM 'admin'::public.user_role
       AND v_caller_role IS DISTINCT FROM 'staff'::public.user_role THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Not authorized to record a movement for this inventory item';
    END IF;

    IF NEW.farm_id IS DISTINCT FROM v_inventory_farm_id THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Inventory movement farm does not match the inventory item';
    END IF;
  END IF;

  IF NEW.farm_id IS NOT NULL
     AND NOT public.is_farm_member(auth.uid(), NEW.farm_id)
     AND v_caller_role IS DISTINCT FROM 'admin'::public.user_role
     AND v_caller_role IS DISTINCT FROM 'staff'::public.user_role THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Not authorized to record a movement for this farm';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_inventory_movement_scope() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_inventory_movement_scope() TO service_role;

CREATE TRIGGER a_validate_inventory_movement_scope
BEFORE INSERT ON public.inventory_movements
FOR EACH ROW
EXECUTE FUNCTION public.validate_inventory_movement_scope();

DROP POLICY "Admin and staff can view all crops" ON public.crops;
CREATE POLICY "Admin and staff can view all crops"
ON public.crops
FOR SELECT
TO authenticated
USING (
  public.get_user_role(auth.uid()) IN ('admin'::public.user_role, 'staff'::public.user_role)
  OR (
    created_by = auth.uid()
    AND (farm_id IS NULL OR public.is_farm_member(auth.uid(), farm_id))
  )
);