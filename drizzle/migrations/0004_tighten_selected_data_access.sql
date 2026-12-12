DROP POLICY IF EXISTS "Public profile info is viewable" ON public.profiles;
CREATE POLICY "Profile owners can view own profile"
ON public.profiles FOR SELECT TO authenticated
USING ((select auth.uid()) = id);
REVOKE SELECT ON public.profiles FROM PUBLIC, anon;

CREATE OR REPLACE VIEW public.public_profiles WITH (security_barrier = true) AS
SELECT id, full_name, avatar_url
FROM public.profiles;
REVOKE ALL ON public.public_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profiles TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.find_player_by_tag(_tag text)
RETURNS TABLE (id uuid, user_tag text, full_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT p.id, p.user_tag, p.full_name
  FROM public.profiles AS p
  WHERE _tag ~* '^#USR-[A-Z0-9]{4}$'
    AND upper(p.user_tag) = upper(_tag)
  ORDER BY p.id
  LIMIT 1
$function$;
REVOKE ALL ON FUNCTION public.find_player_by_tag(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_player_by_tag(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Signed-in users can view councils" ON public.councils;
CREATE POLICY "Council participants can view councils"
ON public.councils FOR SELECT TO authenticated
USING (
  created_by = (select auth.uid())
  OR (select public.is_council_member(id))
  OR EXISTS (
    SELECT 1
    FROM public.council_join_requests AS requests
    WHERE requests.council_id = councils.id
      AND requests.requester_id = (select auth.uid())
      AND requests.status = 'pending'
  )
);

DROP POLICY IF EXISTS "Signed-in users can view council members" ON public.council_members;
CREATE POLICY "Council members can view their own roster"
ON public.council_members FOR SELECT TO authenticated
USING (
  user_id = (select auth.uid())
  OR (select public.is_council_member(council_id))
);

CREATE OR REPLACE FUNCTION public.find_council_by_tag(_tag text)
RETURNS TABLE (id uuid, council_tag text, name text, member_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  WITH matches AS (
    SELECT c.id
    FROM public.councils AS c
    WHERE _tag ~* '^#CNL-[A-Z0-9]{4}$'
      AND upper(c.council_tag) = upper(_tag)
    UNION ALL
    SELECT cm.council_id AS id
    FROM public.council_members AS cm
    WHERE _tag ~* '^#USR-[A-Z0-9]{4}$'
      AND upper(cm.user_tag) = upper(_tag)
  )
  SELECT c.id, c.council_tag, c.name, count(cm.id)::integer
  FROM matches
  JOIN public.councils AS c ON c.id = matches.id
  LEFT JOIN public.council_members AS cm ON cm.council_id = c.id
  GROUP BY c.id, c.council_tag, c.name
  ORDER BY c.id
  LIMIT 1
$function$;
REVOKE ALL ON FUNCTION public.find_council_by_tag(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_council_by_tag(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Signed-in users can read note previews" ON storage.objects;
CREATE POLICY "Signed-in users can read note previews"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'note-previews'
  AND EXISTS (
    SELECT 1
    FROM public.notes AS n
    WHERE n.hidden = false
      AND storage.objects.name = ANY(n.preview_images)
  )
);

DROP POLICY IF EXISTS "Signed-in users can read notes bucket pdfs" ON storage.objects;
CREATE POLICY "Signed-in users can read notes bucket pdfs"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'notes-bucket'
  AND name LIKE 'pdfs/%'
  AND EXISTS (
    SELECT 1
    FROM public.notes AS n
    WHERE n.hidden = false
      AND (n.pdf_path = storage.objects.name OR n.pdf_path_en = storage.objects.name)
      AND (
        n.is_free = true
        OR n.price_inr <= 0
        OR EXISTS (
          SELECT 1 FROM public.purchases AS p
          WHERE p.note_id = n.id::text
            AND p.user_id = (select auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.subscriptions AS s
          WHERE s.user_id = (select auth.uid())
            AND s.expires_at > now()
        )
      )
  )
);

DROP POLICY IF EXISTS "Signed-in users can read note pdfs" ON storage.objects;
CREATE POLICY "Signed-in users can read note pdfs"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'notes-pdfs'
  AND EXISTS (
    SELECT 1
    FROM public.notes AS n
    WHERE n.hidden = false
      AND (n.pdf_path = storage.objects.name OR n.pdf_path_en = storage.objects.name)
      AND (
        n.is_free = true
        OR n.price_inr <= 0
        OR EXISTS (
          SELECT 1 FROM public.purchases AS p
          WHERE p.note_id = n.id::text
            AND p.user_id = (select auth.uid())
        )
        OR EXISTS (
          SELECT 1 FROM public.subscriptions AS s
          WHERE s.user_id = (select auth.uid())
            AND s.expires_at > now()
        )
      )
  )
);

DROP POLICY IF EXISTS "Public can read notes bucket images" ON storage.objects;
CREATE POLICY "Public can read notes bucket images"
ON storage.objects FOR SELECT TO anon, authenticated
USING (
  bucket_id = 'notes-bucket'
  AND (name LIKE 'covers/%' OR name LIKE 'previews/%')
  AND EXISTS (
    SELECT 1
    FROM public.notes AS n
    WHERE n.hidden = false
      AND (
        storage.objects.name = ANY(n.preview_images)
        OR strpos(coalesce(n.cover_image_url, ''), storage.objects.name) > 0
      )
  )
);