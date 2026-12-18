import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSnowflakes,
  CHRISTMAS_THEME_ENABLED,
  getAvailablePrimaryThemes,
  getSnowfallDensity,
  sanitizeSeasonalTheme,
  shouldRenderSnowfall,
} from "./christmas-theme";

test("primary themes expose Light, Dark, and Christmas when seasonal flag is enabled", () => {
  assert.equal(CHRISTMAS_THEME_ENABLED, true);
  const enabled = getAvailablePrimaryThemes(true);
  assert.deepEqual(
    enabled.map((t) => t.id),
    ["light", "dark", "christmas"],
  );

  const retired = getAvailablePrimaryThemes(false);
  assert.deepEqual(
    retired.map((t) => t.id),
    ["light", "dark"],
  );
});

test("sanitizeSeasonalTheme respects seasonal retirement switch without harming Light or Dark", () => {
  assert.equal(sanitizeSeasonalTheme("christmas", true), "christmas");
  assert.equal(sanitizeSeasonalTheme("christmas", false), "system");
  assert.equal(sanitizeSeasonalTheme("light", false), "light");
  assert.equal(sanitizeSeasonalTheme("dark", false), "dark");
  assert.equal(sanitizeSeasonalTheme("system", false), "system");
  assert.equal(sanitizeSeasonalTheme("unknown", true), "system");
});

test("shouldRenderSnowfall respects theme, snowfall toggle, reduced motion, and video routes", () => {
  assert.equal(
    shouldRenderSnowfall({
      resolvedTheme: "christmas",
      snowfallEnabled: true,
      reducedMotion: false,
      pathname: "/",
    }),
    true,
  );
  assert.equal(
    shouldRenderSnowfall({
      resolvedTheme: "light",
      snowfallEnabled: true,
      reducedMotion: false,
      pathname: "/",
    }),
    false,
  );
  assert.equal(
    shouldRenderSnowfall({
      resolvedTheme: "dark",
      snowfallEnabled: true,
      reducedMotion: false,
      pathname: "/",
    }),
    false,
  );
  assert.equal(
    shouldRenderSnowfall({
      resolvedTheme: "christmas",
      snowfallEnabled: false,
      reducedMotion: false,
      pathname: "/",
    }),
    false,
  );
  assert.equal(
    shouldRenderSnowfall({
      resolvedTheme: "christmas",
      snowfallEnabled: true,
      reducedMotion: true,
      pathname: "/login",
    }),
    false,
  );
  // Video & Live routes must never render snowfall overlays
  assert.equal(
    shouldRenderSnowfall({
      resolvedTheme: "christmas",
      snowfallEnabled: true,
      reducedMotion: false,
      pathname: "/clips",
    }),
    false,
  );
  assert.equal(
    shouldRenderSnowfall({
      resolvedTheme: "christmas",
      snowfallEnabled: true,
      reducedMotion: false,
      pathname: "/app/live/123",
    }),
    false,
  );
  assert.equal(
    shouldRenderSnowfall({
      resolvedTheme: "christmas",
      snowfallEnabled: true,
      reducedMotion: false,
      pathname: "/",
      enabled: false,
    }),
    false,
  );
});

test("snowfall density is featured on first-impression/home surfaces and ambient elsewhere", () => {
  assert.equal(getSnowfallDensity("/"), "featured");
  assert.equal(getSnowfallDensity("/app/login"), "featured");
  assert.equal(getSnowfallDensity("/welcome"), "featured");
  assert.equal(getSnowfallDensity("/explore"), "ambient");
  assert.equal(getSnowfallDensity("/inbox"), "ambient");
});

test("buildSnowflakes generates deterministic lightweight particles within safe count budget", () => {
  const featured = buildSnowflakes("featured");
  const ambient = buildSnowflakes("ambient");
  assert.equal(featured.length, 20);
  assert.equal(ambient.length, 12);
  assert.deepEqual(buildSnowflakes("featured"), featured);
  for (const flake of featured) {
    assert.ok(flake.leftPercent >= 2 && flake.leftPercent <= 98);
    assert.ok(flake.durationSec >= 10);
    assert.ok(flake.opacity > 0 && flake.opacity <= 0.75);
  }
});

test("disabling CHRISTMAS_THEME_ENABLED falls back safely without losing Light/Dark or saved preferences", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const rootSrc = fs.readFileSync(path.resolve("src/routes/__root.tsx"), "utf8");
  const themeSrc = fs.readFileSync(path.resolve("src/lib/theme.tsx"), "utf8");

  // Pre-hydration script must gate .christmas behind CHRISTMAS_THEME_ENABLED
  assert.match(rootSrc, /CHRISTMAS_THEME_ENABLED/);
  assert.match(rootSrc, /var ce=\$\{CHRISTMAS_THEME_ENABLED \? "true" : "false"\}/);

  // Saved Light/Dark choices remain untouched when seasonal switch is disabled
  assert.equal(sanitizeSeasonalTheme("christmas", false), "system");
  assert.equal(sanitizeSeasonalTheme("light", false), "light");
  assert.equal(sanitizeSeasonalTheme("dark", false), "dark");

  // Appearance sanitizer keeps non-theme preferences intact while neutralizing christmas theme/preset
  assert.match(themeSrc, /sanitizeSeasonalTheme\(obj\["theme"\],\s*christmasEnabled\)/);
  assert.match(themeSrc, /rawPreset === "christmas" && christmasEnabled/);
});
