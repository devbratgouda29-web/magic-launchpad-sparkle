DROP POLICY IF EXISTS "Signed-in users can read note previews" ON storage.objects;
CREATE POLICY "Signed-in users can read note previews"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'note-previews'
  AND owner_id = (select auth.uid()::text)
);