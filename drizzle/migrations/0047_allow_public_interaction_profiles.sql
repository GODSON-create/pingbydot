DROP POLICY IF EXISTS "Profiles are public" ON public.profiles;
CREATE POLICY "Profiles are public" ON public.profiles FOR SELECT TO anon, authenticated
USING (
  (SELECT auth.uid()) = id
  OR EXISTS (
    SELECT 1 FROM public.pings p
    WHERE p.user_id = profiles.id
      AND p.hidden_at IS NULL
  )
  OR EXISTS (
    SELECT 1
    FROM public.comments c
    JOIN public.pings p ON p.id = c.ping_id
    WHERE c.user_id = profiles.id
      AND c.hidden_at IS NULL
      AND c.deleted_at IS NULL
      AND p.hidden_at IS NULL
  )
  OR EXISTS (
    SELECT 1 FROM public.follows f
    WHERE f.follower_id = profiles.id OR f.following_id = profiles.id
  )
);