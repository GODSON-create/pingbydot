DROP POLICY IF EXISTS "Profiles are public" ON public.profiles;
CREATE POLICY "Profiles are public" ON public.profiles FOR SELECT TO anon, authenticated
USING (
  (SELECT auth.uid()) = id
  OR EXISTS (
    SELECT 1 FROM public.pings p
    WHERE p.user_id = profiles.id
      AND p.hidden_at IS NULL
  )
);

DROP POLICY IF EXISTS "Likes are public" ON public.likes;
CREATE POLICY "Likes are public" ON public.likes FOR SELECT TO anon, authenticated
USING (
  (SELECT auth.uid()) = user_id
  OR EXISTS (
    SELECT 1 FROM public.pings p
    WHERE p.id = likes.ping_id
      AND p.hidden_at IS NULL
  )
);

DROP POLICY IF EXISTS "Comment likes are public" ON public.comment_likes;
CREATE POLICY "Comment likes are public" ON public.comment_likes FOR SELECT TO anon, authenticated
USING (
  (SELECT auth.uid()) = user_id
  OR EXISTS (
    SELECT 1
    FROM public.comments c
    JOIN public.pings p ON p.id = c.ping_id
    WHERE c.id = comment_likes.comment_id
      AND c.hidden_at IS NULL
      AND c.deleted_at IS NULL
      AND p.hidden_at IS NULL
  )
);

DROP POLICY IF EXISTS "Follows are public" ON public.follows;
CREATE POLICY "Follows are public" ON public.follows FOR SELECT TO anon, authenticated
USING (
  (SELECT auth.uid()) = follower_id
  OR (SELECT auth.uid()) = following_id
  OR EXISTS (
    SELECT 1 FROM public.pings p
    WHERE p.user_id = follows.follower_id
      AND p.hidden_at IS NULL
  )
  OR EXISTS (
    SELECT 1 FROM public.pings p
    WHERE p.user_id = follows.following_id
      AND p.hidden_at IS NULL
  )
);