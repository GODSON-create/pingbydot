import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFirebaseProfileFields,
  deriveFirebaseUsername,
  formatGoogleAuthError,
  isFirebaseAuthUser,
  mapFirebaseProfileToPingProfile,
  mapFirebaseUserToAuthUser,
  sanitizeBoundedStringList,
  sanitizeFirebaseAvatarUrl,
} from "../src/lib/google-oauth-helpers";

test("deriveFirebaseUsername generates valid lowercase handles within blueprint bounds", () => {
  assert.equal(
    deriveFirebaseUsername({ uid: "abc123", email: "Ada.Lovelace+dev@gmail.com" }),
    "adalovelacedev",
  );
  assert.equal(
    deriveFirebaseUsername({ uid: "uid999", email: "a@x.io", displayName: "Sam Rivera" }),
    "samrivera",
  );
  const fallback = deriveFirebaseUsername({ uid: "XyZ_1234567890", email: "", displayName: "!" });
  assert.match(fallback, /^[a-z0-9_]{3,24}$/);
});

test("sanitizeFirebaseAvatarUrl permits only HTTPS URLs and blocks unsafe schemes", () => {
  assert.equal(
    sanitizeFirebaseAvatarUrl("https://lh3.googleusercontent.com/a/photo=s96-c"),
    "https://lh3.googleusercontent.com/a/photo=s96-c",
  );
  assert.equal(sanitizeFirebaseAvatarUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeFirebaseAvatarUrl("data:image/svg+xml,<svg/>"), "");
  assert.equal(sanitizeFirebaseAvatarUrl("http://insecure.example/avatar.png"), "");
});

test("buildFirebaseProfileFields clamps all fields to Firestore blueprint constraints", () => {
  const fields = buildFirebaseProfileFields(
    {
      uid: "fb_user_1",
      email: "founder@example.com",
      displayName: "A".repeat(120),
      photoURL: "https://lh3.googleusercontent.com/avatar.jpg",
    },
    {
      bio: "B".repeat(500),
      country: "C".repeat(200),
      interests: Array.from({ length: 20 }, (_, i) => `interest_${i}`),
      participation_pathways: Array.from({ length: 15 }, (_, i) => `path_${i}`),
    },
  );

  assert.equal(fields.display_name.length, 60);
  assert.equal(fields.bio.length, 280);
  assert.equal(fields.country.length, 80);
  assert.equal(fields.interests.length, 12);
  assert.equal(fields.participation_pathways.length, 8);
  assert.match(fields.username, /^[a-z0-9_]{3,24}$/);
});

test("sanitizeBoundedStringList deduplicates and removes invalid entries", () => {
  assert.deepEqual(sanitizeBoundedStringList(["tech", "tech", "", 42, "design"], 3), [
    "tech",
    "design",
  ]);
});

test("mapFirebaseUserToAuthUser and mapFirebaseProfileToPingProfile preserve Google identity", () => {
  const user = mapFirebaseUserToAuthUser({
    uid: "google_uid_42",
    email: "victor@gmail.com",
    displayName: "Victor Dum",
    photoURL: "https://lh3.googleusercontent.com/a/victor",
    emailVerified: true,
    metadata: { creationTime: "2026-11-29T10:00:00Z" },
  });

  assert.equal(user.id, "google_uid_42");
  assert.equal(user.email, "victor@gmail.com");
  assert.equal(user.user_metadata?.["full_name"], "Victor Dum");
  assert.equal(user.user_metadata?.["avatar_url"], "https://lh3.googleusercontent.com/a/victor");
  assert.equal(isFirebaseAuthUser(user), true);

  const profile = mapFirebaseProfileToPingProfile(
    buildFirebaseProfileFields({
      uid: "google_uid_42",
      email: "victor@gmail.com",
      displayName: "Victor Dum",
      photoURL: "https://lh3.googleusercontent.com/a/victor",
    }),
  );
  assert.equal(profile.id, "google_uid_42");
  assert.equal(profile.username, "victor");
  assert.equal(profile.avatar_url, "https://lh3.googleusercontent.com/a/victor");
});

test("formatGoogleAuthError distinguishes user cancellation from real errors", () => {
  const closed = formatGoogleAuthError({ code: "auth/popup-closed-by-user" });
  assert.equal(closed.isCancelled, true);

  const blocked = formatGoogleAuthError({ code: "auth/popup-blocked" });
  assert.equal(blocked.isCancelled, false);
  assert.match(blocked.message, /allow popups/i);

  const offline = formatGoogleAuthError({ code: "auth/network-request-failed" });
  assert.equal(offline.isCancelled, false);
  assert.match(offline.message, /network/i);
});
