DROP POLICY IF EXISTS "Anyone can view farm logo" ON storage.objects;
CREATE POLICY "Farm members can view farm logo files"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'farm-logo'
  AND CASE
    WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN public.is_farm_member(auth.uid(), ((storage.foldername(name))[1])::uuid)
    ELSE false
  END
);

DROP POLICY IF EXISTS "Anyone can view crop images" ON storage.objects;
CREATE POLICY "Users can view their crop images"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'crop-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Anyone can view livestock images" ON storage.objects;
CREATE POLICY "Users can view their livestock images"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'livestock-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);