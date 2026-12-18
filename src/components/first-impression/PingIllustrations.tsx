import { MessageCircle, Send, Snowflake, Sparkles, Users } from "lucide-react";
import { PingMark } from "@/components/BrandLogo";
import { useTheme } from "@/lib/theme";

function AvatarMedallion({
  bg,
  shirt,
  skin,
  hair,
  smile = true,
  className = "size-12",
}: {
  bg: string;
  shirt: string;
  skin: string;
  hair: string;
  smile?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="32" cy="32" r="32" fill={bg} />
      <path d="M12 62c2-11 10-17 20-17s18 6 20 17" fill={shirt} />
      <circle cx="32" cy="27" r="11.5" fill={skin} />
      <path d="M20.5 25.5c0-8 5.2-13.5 11.5-13.5s11.5 5.5 11.5 13.5c-3-4-7.5-5.5-11.5-5.5s-8.5 1.5-11.5 5.5Z" fill={hair} />
      <circle cx="28" cy="27.5" r="1.4" fill="#10211B" />
      <circle cx="36" cy="27.5" r="1.4" fill="#10211B" />
      {smile ? (
        <path
          d="M28.5 32.5c1.3 1.7 5.7 1.7 7 0"
          fill="none"
          stroke="#10211B"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      ) : (
        <circle cx="32" cy="33" r="1.6" fill="#10211B" />
      )}
    </svg>
  );
}

/**
 * Bespoke, Ping-branded 3-stage visual compositions for the mobile/web onboarding carousel.
 * Inspired by layered social community cards, active conversation focal portraits, and radial connection orbits.
 */
export function OnboardingVisualStage({ slideIndex }: { slideIndex: number }) {
  const { resolvedTheme } = useTheme();
  const isChristmas = resolvedTheme === "christmas";

  if (slideIndex === 0) {
    return (
      <div className="relative mx-auto flex h-[288px] w-full max-w-[330px] items-center justify-center select-none">
        {/* Soft atmospheric halo */}
        <div
          aria-hidden="true"
          className={
            isChristmas
              ? "absolute inset-x-4 top-3 bottom-3 rounded-full bg-[radial-gradient(circle_at_50%_45%,rgba(138,24,38,0.18),rgba(207,169,84,0.14)_48%,transparent_74%)]"
              : "absolute inset-x-4 top-3 bottom-3 rounded-full bg-[radial-gradient(circle_at_50%_45%,rgba(22,153,86,0.16),rgba(199,243,107,0.12)_48%,transparent_74%)]"
          }
        />

        {/* Left fanned community card */}
        <div
          aria-hidden="true"
          className={
            isChristmas
              ? "absolute left-3 top-11 h-44 w-32 -rotate-12 rounded-[26px] border border-[#8A1826]/16 bg-gradient-to-br from-[#FBF0EC] via-[#F2DCD6] to-[#FAF3F0] p-3 shadow-[0_14px_30px_-14px_rgba(107,14,26,0.22)]"
              : "absolute left-3 top-11 h-44 w-32 -rotate-12 rounded-[26px] border border-[#173C32]/12 bg-gradient-to-br from-[#DDF6D5] via-[#C7F36B]/55 to-[#E9F7E4] p-3 shadow-[0_14px_30px_-14px_rgba(14,45,35,0.22)] dark:border-white/10 dark:from-[#173C32] dark:to-[#112B23]"
          }
        >
          <div className="flex items-center gap-1.5">
            <AvatarMedallion
              bg="#F6E6C2"
              shirt={isChristmas ? "#7C1320" : "#173C32"}
              skin="#9C6440"
              hair="#1A1715"
              className="size-7 rounded-full"
            />
            <span
              className={
                isChristmas
                  ? "h-2 w-12 rounded-full bg-[#7C1320]/25"
                  : "h-2 w-12 rounded-full bg-[#173C32]/25 dark:bg-white/25"
              }
            />
          </div>
          <div className="mt-16 space-y-1.5">
            <div
              className={
                isChristmas
                  ? "h-2 w-16 rounded-full bg-[#7C1320]/28"
                  : "h-2 w-16 rounded-full bg-[#173C32]/30 dark:bg-white/25"
              }
            />
            <div
              className={
                isChristmas
                  ? "h-1.5 w-11 rounded-full bg-[#7C1320]/15"
                  : "h-1.5 w-11 rounded-full bg-[#173C32]/15 dark:bg-white/15"
              }
            />
          </div>
        </div>

        {/* Right fanned community card */}
        <div
          aria-hidden="true"
          className="absolute right-3 top-12 h-44 w-32 rotate-12 rounded-[26px] border border-[#D8B66A]/35 bg-gradient-to-br from-[#FBF0D6] via-[#EFE1BE] to-[#E6D19E] p-3 shadow-[0_14px_30px_-14px_rgba(14,45,35,0.22)] dark:border-gold/25 dark:from-[#2C2618] dark:to-[#1E1A11]"
        >
          <div className="flex justify-end">
            <AvatarMedallion
              bg={isChristmas ? "#F8ECE8" : "#D3EFE0"}
              shirt={isChristmas ? "#8A1826" : "#1A6B46"}
              skin="#D89F79"
              hair="#2A1E17"
              className="size-7 rounded-full"
            />
          </div>
          <div className="mt-16 space-y-1.5">
            <div
              className={
                isChristmas
                  ? "h-2 w-14 rounded-full bg-[#7C1320]/25"
                  : "h-2 w-14 rounded-full bg-[#173C32]/25 dark:bg-gold/30"
              }
            />
            <div
              className={
                isChristmas
                  ? "h-1.5 w-10 rounded-full bg-[#7C1320]/15"
                  : "h-1.5 w-10 rounded-full bg-[#173C32]/15 dark:bg-gold/15"
              }
            />
          </div>
        </div>

        {/* Center hero community card */}
        <div
          className={
            isChristmas
              ? "relative z-10 flex h-[222px] w-[206px] flex-col justify-between overflow-hidden rounded-[30px] border border-white/65 bg-gradient-to-br from-[#5B0913] via-[#7E1320] to-[#46060D] p-4 pb-5 text-white shadow-[0_24px_48px_-16px_rgba(92,10,20,0.52)]"
              : "relative z-10 flex h-[222px] w-[206px] flex-col justify-between overflow-hidden rounded-[30px] border border-white/60 bg-gradient-to-br from-[#134234] via-[#17513E] to-[#0D2E24] p-4 pb-5 text-white shadow-[0_24px_48px_-16px_rgba(11,43,33,0.48)]"
          }
        >
          <div
            aria-hidden="true"
            className={
              isChristmas
                ? "pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-[#E9CE8A]/24 blur-xl"
                : "pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-[#C7F36B]/22 blur-xl"
            }
          />

          {/* Clustered builder avatars */}
          <div className="relative flex items-center justify-center pt-1">
            <div className="relative h-24 w-36">
              <div className="absolute left-0 top-1 rounded-full ring-2 ring-white/90 shadow-md">
                <AvatarMedallion
                  bg={isChristmas ? "#F9ECE8" : "#E6F5D0"}
                  shirt={isChristmas ? "#7C1320" : "#173C32"}
                  skin="#8D5534"
                  hair="#141414"
                  className="size-12 rounded-full"
                />
              </div>
              <div className="absolute right-1 top-0 rounded-full ring-2 ring-white/90 shadow-md">
                <AvatarMedallion
                  bg="#F9E8C8"
                  shirt="#D8B66A"
                  skin="#E2B08B"
                  hair="#2C1D13"
                  className="size-11 rounded-full"
                />
              </div>
              <div
                className={
                  isChristmas
                    ? "absolute left-6 bottom-0 z-10 rounded-full ring-[2.5px] ring-[#E9CE8A] shadow-lg"
                    : "absolute left-6 bottom-0 z-10 rounded-full ring-[2.5px] ring-[#C7F36B] shadow-lg"
                }
              >
                <AvatarMedallion
                  bg={isChristmas ? "#FFF5EE" : "#CDEEE0"}
                  shirt={isChristmas ? "#5C0A14" : "#0E3328"}
                  skin="#B67852"
                  hair="#1B1917"
                  className="size-14 rounded-full"
                />
              </div>
              <div className="absolute right-0 bottom-1 rounded-full ring-2 ring-white/85 shadow-md">
                <AvatarMedallion
                  bg={isChristmas ? "#F6E4DF" : "#E0F2EA"}
                  shirt={isChristmas ? "#991E2D" : "#1D7A4F"}
                  skin="#6D412A"
                  hair="#111111"
                  className="size-10 rounded-full"
                />
              </div>
            </div>
          </div>

          <div className="relative z-10 space-y-1.5 pt-1 text-left">
            <p className="font-display text-[15px] font-bold leading-tight text-white">
              Builders Hub
            </p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-white/75">1.4k members</p>
              <span
                className={
                  isChristmas
                    ? "shrink-0 rounded-full bg-[#FFF5EB] px-2.5 py-0.5 text-[10px] font-bold text-[#6B0E1A]"
                    : "shrink-0 rounded-full bg-[#C7F36B] px-2.5 py-0.5 text-[10px] font-bold text-[#0E2B22]"
                }
              >
                Join Hub
              </span>
            </div>
          </div>
        </div>

        {/* Floating social icons */}
        <div
          aria-hidden="true"
          className={
            isChristmas
              ? "absolute right-7 top-5 z-20 flex size-8 items-center justify-center rounded-full bg-[#8A1826] text-white shadow-lg ring-4 ring-background"
              : "absolute right-7 top-5 z-20 flex size-8 items-center justify-center rounded-full bg-[#169956] text-white shadow-lg ring-4 ring-background"
          }
        >
          <Users className="size-4" />
        </div>
        <div
          aria-hidden="true"
          className="absolute left-1/2 -translate-x-1/2 bottom-0 z-20 flex size-9 items-center justify-center rounded-full bg-[#D8B66A] text-[#280A0F] shadow-lg ring-4 ring-background"
        >
          {isChristmas ? <Snowflake className="size-4" /> : <Sparkles className="size-4" />}
        </div>
      </div>
    );
  }

  if (slideIndex === 1) {
    return (
      <div className="relative mx-auto flex h-[288px] w-full max-w-[330px] items-center justify-center select-none">
        <div
          aria-hidden="true"
          className={
            isChristmas
              ? "absolute inset-x-4 top-3 bottom-3 rounded-full bg-[radial-gradient(circle_at_50%_45%,rgba(138,24,38,0.18),rgba(207,169,84,0.14)_52%,transparent_76%)]"
              : "absolute inset-x-4 top-3 bottom-3 rounded-full bg-[radial-gradient(circle_at_50%_45%,rgba(22,153,86,0.16),rgba(216,182,106,0.14)_52%,transparent_76%)]"
          }
        />

        {/* Back left angled card */}
        <div
          aria-hidden="true"
          className={
            isChristmas
              ? "absolute left-4 top-12 h-44 w-32 -rotate-12 rounded-[26px] bg-gradient-to-br from-[#9C2332]/85 to-[#6E0E1A]/85 shadow-[0_14px_28px_-14px_rgba(107,14,26,0.28)]"
              : "absolute left-4 top-12 h-44 w-32 -rotate-12 rounded-[26px] bg-gradient-to-br from-[#C7F36B]/85 to-[#6CC98B]/75 shadow-[0_14px_28px_-14px_rgba(14,45,35,0.22)]"
          }
        />
        {/* Back right angled card */}
        <div
          aria-hidden="true"
          className="absolute right-4 top-12 h-44 w-32 rotate-12 rounded-[26px] bg-gradient-to-br from-[#F4DFAA] to-[#D8B66A]/85 shadow-[0_14px_28px_-14px_rgba(14,45,35,0.22)]"
        />

        {/* Central active conversation profile card */}
        <div
          className={
            isChristmas
              ? "relative z-10 flex h-[228px] w-[206px] flex-col justify-between overflow-hidden rounded-[30px] border border-white/75 bg-gradient-to-b from-[#FFF9F6] via-[#F7EAE6] to-[#5E0B15] p-4 pb-6 shadow-[0_24px_48px_-16px_rgba(92,10,20,0.48)]"
              : "relative z-10 flex h-[228px] w-[206px] flex-col justify-between overflow-hidden rounded-[30px] border border-white/70 bg-gradient-to-b from-[#F5FAF7] via-[#EBF6F0] to-[#12392D] p-4 pb-6 shadow-[0_24px_48px_-16px_rgba(11,43,33,0.45)] dark:border-white/12 dark:from-[#17332A] dark:via-[#122A23] dark:to-[#0A1E18]"
          }
        >
          {/* Centered expressive portrait */}
          <div className="flex flex-col items-center">
            <div className="rounded-full ring-4 ring-white/90 shadow-lg">
              <AvatarMedallion
                bg={isChristmas ? "#F9ECE8" : "#D9F5E3"}
                shirt={isChristmas ? "#6B0E1A" : "#0E3328"}
                skin="#8C5333"
                hair="#141414"
                className="size-18 rounded-full"
              />
            </div>
            {/* Live reply chip */}
            <div className="mt-2 rounded-2xl bg-white/95 px-3 py-1.5 text-[11px] font-medium text-[#11241D] shadow-sm dark:bg-[#0D1E19]/95 dark:text-white christmas:text-[#280A0F]">
              “Shipping our v2 tonight — want in?”
            </div>
          </div>

          <div className="pt-1.5 text-left text-white">
            <div
              className={
                isChristmas
                  ? "flex items-center gap-1.5 text-[10px] font-semibold text-[#F4D99B]"
                  : "flex items-center gap-1.5 text-[10px] font-semibold text-[#C7F36B]"
              }
            >
              <span
                className={
                  isChristmas
                    ? "size-1.5 rounded-full bg-[#F4D99B]"
                    : "size-1.5 rounded-full bg-[#C7F36B]"
                }
              />
              Active in Chats
            </div>
            <p className="font-display text-sm font-bold leading-snug">Amara O.</p>
            <p className="text-[11px] text-white/75">Product &amp; Community · Lagos</p>
          </div>
        </div>

        {/* Floating chat action badges */}
        <div
          aria-hidden="true"
          className={
            isChristmas
              ? "absolute right-6 top-5 z-20 flex size-9 items-center justify-center rounded-full bg-[#8A1826] text-white shadow-lg ring-4 ring-background"
              : "absolute right-6 top-5 z-20 flex size-9 items-center justify-center rounded-full bg-[#169956] text-white shadow-lg ring-4 ring-background"
          }
        >
          <Send className="size-4" />
        </div>
        <div
          aria-hidden="true"
          className={
            isChristmas
              ? "absolute left-1/2 -translate-x-1/2 -bottom-0.5 z-20 flex size-9 items-center justify-center rounded-full bg-[#5B0A14] text-[#F4D99B] shadow-lg ring-4 ring-background"
              : "absolute left-1/2 -translate-x-1/2 -bottom-0.5 z-20 flex size-9 items-center justify-center rounded-full bg-[#0F2F25] text-[#C7F36B] shadow-lg ring-4 ring-background"
          }
        >
          <MessageCircle className="size-4" />
        </div>
      </div>
    );
  }

  // Slide 2: Welcome to Ping. — Confident radial connection orbit + Ping identity
  return (
    <div className="relative mx-auto flex h-[288px] w-full max-w-[330px] items-center justify-center select-none">
      {/* Concentric orbital connection rings */}
      <div
        aria-hidden="true"
        className={
          isChristmas
            ? "absolute size-[264px] rounded-full border border-[#7C1320]/14"
            : "absolute size-[264px] rounded-full border border-[#173C32]/10 dark:border-white/10"
        }
      />
      <div
        aria-hidden="true"
        className={
          isChristmas
            ? "absolute size-[204px] rounded-full border border-[#7C1320]/18"
            : "absolute size-[204px] rounded-full border border-[#173C32]/14 dark:border-white/14"
        }
      />
      <div
        aria-hidden="true"
        className={
          isChristmas
            ? "absolute size-[144px] rounded-full bg-[radial-gradient(circle,rgba(207,169,84,0.28),rgba(124,19,32,0.10)_60%,transparent_75%)]"
            : "absolute size-[144px] rounded-full bg-[radial-gradient(circle,rgba(199,243,107,0.26),rgba(22,153,86,0.08)_60%,transparent_75%)]"
        }
      />

      {/* Central Ping Emblem Medallion */}
      <div
        className={
          isChristmas
            ? "relative z-10 flex size-[116px] flex-col items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#520810] to-[#871725] shadow-[0_22px_48px_-14px_rgba(92,10,20,0.58)]"
            : "relative z-10 flex size-[116px] flex-col items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#0F382B] to-[#1A5843] shadow-[0_22px_48px_-14px_rgba(12,48,36,0.55)] dark:border-[#1B2B25]"
        }
      >
        <PingMark variant={isChristmas ? "gold" : "lime"} size="lg" alt="Ping" className="shadow-none" />
        <span
          className={
            isChristmas
              ? "mt-1 font-display text-[11px] font-bold tracking-wide text-[#F4D99B]"
              : "mt-1 font-display text-[11px] font-bold tracking-wide text-[#C7F36B]"
          }
        >
          PING
        </span>
      </div>

      {/* Orbiting member avatars */}
      <div className="absolute left-8 top-8 rounded-full ring-2 ring-white shadow-md dark:ring-[#15241E]">
        <AvatarMedallion
          bg={isChristmas ? "#F9ECE8" : "#E7F6D5"}
          shirt={isChristmas ? "#7C1320" : "#173C32"}
          skin="#D9A07C"
          hair="#241913"
          className="size-11 rounded-full"
        />
      </div>
      <div className="absolute right-8 top-11 rounded-full ring-2 ring-white shadow-md dark:ring-[#15241E]">
        <AvatarMedallion
          bg="#FBEAC7"
          shirt={isChristmas ? "#8A1826" : "#196A44"}
          skin="#8B5434"
          hair="#121212"
          className="size-10 rounded-full"
        />
      </div>
      <div className="absolute left-9 bottom-12 rounded-full ring-2 ring-white shadow-md dark:ring-[#15241E]">
        <AvatarMedallion
          bg={isChristmas ? "#F5E2DC" : "#D8F2E6"}
          shirt="#D8B66A"
          skin="#B57650"
          hair="#1F1915"
          className="size-10 rounded-full"
        />
      </div>
      <div className="absolute right-9 bottom-9 rounded-full ring-2 ring-white shadow-md dark:ring-[#15241E]">
        <AvatarMedallion
          bg={isChristmas ? "#FFF4EE" : "#E6F4EC"}
          shirt={isChristmas ? "#580A13" : "#0F3328"}
          skin="#6E412A"
          hair="#111111"
          className="size-12 rounded-full"
        />
      </div>

      {/* Accent orbital dots */}
      <span
        aria-hidden="true"
        className={
          isChristmas
            ? "absolute top-6 left-1/2 -translate-x-1/2 flex size-7 items-center justify-center rounded-full bg-[#8A1826] text-white shadow-md"
            : "absolute top-6 left-1/2 -translate-x-1/2 flex size-7 items-center justify-center rounded-full bg-[#169956] text-white shadow-md"
        }
      >
        <Send className="size-3.5" />
      </span>
      <span
        aria-hidden="true"
        className="absolute bottom-7 left-[44%] flex size-6 items-center justify-center rounded-full bg-[#D8B66A] text-[#280A0F] shadow-md"
      >
        {isChristmas ? <Snowflake className="size-3" /> : <Sparkles className="size-3" />}
      </span>
      <span
        aria-hidden="true"
        className={
          isChristmas
            ? "absolute right-6 top-1/2 flex size-5 items-center justify-center rounded-full bg-[#F4D99B] shadow-sm"
            : "absolute right-6 top-1/2 flex size-5 items-center justify-center rounded-full bg-[#C7F36B] shadow-sm"
        }
      />
    </div>
  );
}

/**
 * Friendly illustrated Ping character hero for mobile sign-in, sign-up, and recovery screens.
 * Inspired by Reference 1's expressive character ensemble while strictly wearing Ping's emerald/lime/gold identity.
 */
export function MobileAuthHeroVisual({
  mode = "login",
}: {
  mode?: "login" | "signup" | "recovery";
}) {
  const { resolvedTheme } = useTheme();
  const isChristmas = resolvedTheme === "christmas";
  const greeting = mode === "signup" ? "Join in!" : mode === "recovery" ? "Got you." : "Hello~";
  const ink = isChristmas ? "#3A070F" : "#10241D";

  return (
    <div
      className={
        isChristmas
          ? "relative h-[264px] sm:h-[280px] w-full overflow-hidden bg-gradient-to-b from-[#4F0710] via-[#7A121F] to-[#5E0B15] pt-11 select-none"
          : "relative h-[264px] sm:h-[280px] w-full overflow-hidden bg-gradient-to-b from-[#E5F6EC] via-[#EEF9F2] to-[#DFF3E7] pt-11 dark:from-[#0C261E] dark:via-[#113127] dark:to-[#0A2019] select-none"
      }
    >
      <svg
        viewBox="0 0 390 250"
        className="h-full w-full object-cover"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <radialGradient id="pingCharLime" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={isChristmas ? "#FFF9F4" : "#E7FBA8"} />
            <stop offset="60%" stopColor={isChristmas ? "#F4E5DC" : "#C7F36B"} />
            <stop offset="100%" stopColor={isChristmas ? "#DEC2B5" : "#9ED444"} />
          </radialGradient>
          <radialGradient id="pingCharEmerald" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={isChristmas ? "#D84D5D" : "#6CE0A3"} />
            <stop offset="65%" stopColor={isChristmas ? "#A51F2F" : "#25AA65"} />
            <stop offset="100%" stopColor={isChristmas ? "#6C0E19" : "#147544"} />
          </radialGradient>
          <radialGradient id="pingCharGold" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FCE7A8" />
            <stop offset="60%" stopColor="#E6C36B" />
            <stop offset="100%" stopColor="#C99B3B" />
          </radialGradient>
          <radialGradient id="pingCharCoral" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={isChristmas ? "#FFE7DC" : "#FFD2B8"} />
            <stop offset="62%" stopColor={isChristmas ? "#E6958C" : "#F49D78"} />
            <stop offset="100%" stopColor={isChristmas ? "#BD5753" : "#DE7A54"} />
          </radialGradient>
          <radialGradient id="pingCharMint" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={isChristmas ? "#FFFFFF" : "#B8F3DC"} />
            <stop offset="65%" stopColor={isChristmas ? "#DCE3EB" : "#6AD4AC"} />
            <stop offset="100%" stopColor={isChristmas ? "#B7C2CE" : "#3DA883"} />
          </radialGradient>
        </defs>

        {/* Subtle winter snow crystals in Christmas mode */}
        {isChristmas && (
          <g opacity="0.45" stroke="#FFF4EB" strokeWidth="1.4" strokeLinecap="round">
            <path d="M126 30v12M120 36h12M122 32l8 8M130 32l-8 8" />
            <path d="M248 24v10M243 29h10M245 26l6 6M251 26l-6 6" />
            <circle cx="96" cy="134" r="2.2" fill="#FFF4EB" stroke="none" />
            <circle cx="268" cy="116" r="2" fill="#F4D99B" stroke="none" />
            <circle cx="152" cy="176" r="1.8" fill="#FFF4EB" stroke="none" />
          </g>
        )}

        {/* Expressive sweeping ink connector ribbons */}
        <path
          d="M12 104 C 55 128, 128 110, 126 74"
          fill="none"
          stroke={isChristmas ? "rgba(255,244,235,0.45)" : ink}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M138 78 C 184 36, 265 24, 385 68"
          fill="none"
          stroke={isChristmas ? "rgba(255,244,235,0.45)" : ink}
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Top-left character */}
        <g transform="translate(52, 68)">
          <circle r="44" fill="url(#pingCharLime)" />
          <path
            d="M-30 -24 Q-10 -38 0 -46 Q10 -30 22 -24"
            fill="none"
            stroke={ink}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="4" cy="-8" r="10.5" fill="#FFFFFF" />
          <path
            d="M-1 -7 C1 -12 7 -12 9 -7"
            fill="none"
            stroke={ink}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M-10 12 C-4 21 12 20 18 10"
            fill="none"
            stroke={ink}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        </g>

        {/* Top-center small character */}
        <g transform="translate(172, 42)">
          <circle r="24" fill="url(#pingCharMint)" />
          <rect x="-7" y="-8" width="4.5" height="11" rx="2.2" fill={ink} />
          <rect x="3" y="-8" width="4.5" height="11" rx="2.2" fill={ink} />
        </g>

        {/* Top-right joyful character */}
        <g transform="translate(318, 72)">
          <circle r="46" fill="url(#pingCharCoral)" />
          <path
            d="M-26 -24 C-10 -30 8 -48 22 -42 C32 -38 22 -20 42 -16"
            fill="none"
            stroke={ink}
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <circle cx="-18" cy="-10" r="9" fill="#FFFFFF" />
          <circle cx="-16" cy="-10" r="4.5" fill={ink} />
          <circle cx="0" cy="-10" r="9" fill="#FFFFFF" />
          <circle cx="1" cy="-10" r="4.5" fill={ink} />
          <path d="M-20 8 Q-8 26 2 10 Z" fill={ink} />
        </g>

        {/* Bottom-left friendly character */}
        <g transform="translate(64, 186)">
          <circle r="54" fill="url(#pingCharEmerald)" />
          <path
            d="M-36 -26 L 14 -44"
            stroke={ink}
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <circle cx="-10" cy="-14" r="10.5" fill="#FFFFFF" />
          <circle cx="-7" cy="-14" r="5" fill={ink} />
          <circle cx="12" cy="-16" r="10.5" fill="#FFFFFF" />
          <circle cx="15" cy="-16" r="5" fill={ink} />
          <path
            d="M-12 10 C-2 22 16 20 22 9"
            fill="none"
            stroke={ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>

        {/* Bottom-right Champagne Gold smiling character */}
        <g transform="translate(314, 186)">
          <circle r="56" fill="url(#pingCharGold)" />
          <path
            d="M-14 -46 C 4 -28 24 -22 46 -12"
            fill="none"
            stroke={ink}
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <circle cx="-18" cy="-14" r="11" fill="#FFFFFF" />
          <circle cx="-19" cy="-14" r="5" fill={ink} />
          <circle cx="4" cy="-12" r="11" fill="#FFFFFF" />
          <circle cx="2" cy="-12" r="5" fill={ink} />
          <path
            d="M-24 8 C-14 24 8 24 18 10"
            fill="none"
            stroke={ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>

        {/* Bottom-center curious mini character */}
        <g transform="translate(184, 214)">
          <circle r="21" fill="url(#pingCharLime)" />
          <circle cx="-2" cy="-3" r="6" fill="#FFFFFF" stroke={ink} strokeWidth="2" />
          <circle cx="9" cy="-4" r="6" fill="#FFFFFF" stroke={ink} strokeWidth="2" />
          <circle cx="-1" cy="-3" r="2.2" fill={ink} />
          <circle cx="9" cy="-4" r="2.2" fill={ink} />
          <circle cx="4" cy="7" r="3" fill={ink} />
        </g>

        {/* Central bold speech pill */}
        <g transform="translate(198, 134) rotate(-7)">
          <rect
            x="-46"
            y="-21"
            width="92"
            height="40"
            rx="20"
            fill={isChristmas ? "#FFF7F1" : "#101B17"}
          />
          <path
            d="M16 17 L24 28 L30 16 Z"
            fill={isChristmas ? "#FFF7F1" : "#101B17"}
          />
          <text
            x="0"
            y="5"
            textAnchor="middle"
            fill={isChristmas ? "#5C0A14" : "#FFFFFF"}
            fontSize="16"
            fontWeight="700"
            fontFamily="Bricolage Grotesque, system-ui, sans-serif"
          >
            {greeting}
          </text>
          {/* Accent spark ticks */}
          <path
            d="M-54 -22 L-46 -13"
            stroke={isChristmas ? "#FFF4EB" : ink}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M-38 -31 L-36 -22"
            stroke={isChristmas ? "#F4D99B" : "#169956"}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
}

/**
 * Immersive left-side brand visual panel for the desktop split-screen auth experience.
 * Inspired by Reference 4's tactile sculptural left canvas, crafted exclusively for Ping's emerald/lime/gold identity.
 */
export function DesktopAuthArtPanel({
  mode = "login",
}: {
  mode?: "login" | "signup" | "recovery";
}) {
  const { resolvedTheme } = useTheme();
  const isChristmas = resolvedTheme === "christmas";

  const headline =
    mode === "signup"
      ? "Build your circle where ideas move."
      : mode === "recovery"
        ? "Back into your world in moments."
        : "Your people, your ideas, one living place.";

  const subcopy =
    mode === "signup"
      ? "Join communities, publish Pings, and start conversations that actually go somewhere."
      : "Discover active Hubs, follow builders, and jump right back into your Chats and Moments.";

  return (
    <div
      className={
        isChristmas
          ? "relative flex h-full min-h-[600px] w-full flex-col justify-between overflow-hidden rounded-[28px] bg-gradient-to-br from-[#48060E] via-[#74111D] to-[#4E0710] p-8 xl:p-10 text-white select-none"
          : "relative flex h-full min-h-[600px] w-full flex-col justify-between overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0B2C22] via-[#124032] to-[#0A221A] p-8 xl:p-10 text-white select-none"
      }
    >
      {/* Subtle architectural dot/grid background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: isChristmas
            ? "linear-gradient(rgba(255,244,235,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,244,235,0.16) 1px, transparent 1px)"
            : "linear-gradient(rgba(199,243,107,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(199,243,107,0.16) 1px, transparent 1px)",
          backgroundSize: "38px 38px",
        }}
      />

      {/* Ambient luminous depth blooms */}
      <div
        aria-hidden="true"
        className={
          isChristmas
            ? "pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-[#E9CE8A]/22 blur-3xl"
            : "pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-[#C7F36B]/22 blur-3xl"
        }
      />
      <div
        aria-hidden="true"
        className={
          isChristmas
            ? "pointer-events-none absolute -bottom-24 -left-16 size-80 rounded-full bg-[#FFF0E6]/14 blur-3xl"
            : "pointer-events-none absolute -bottom-24 -left-16 size-80 rounded-full bg-[#D8B66A]/20 blur-3xl"
        }
      />

      {/* Top brand lockup */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <PingMark variant={isChristmas ? "gold" : "lime"} size="sm" alt="Ping" />
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            Ping{" "}
            <span
              className={
                isChristmas
                  ? "text-[10px] font-bold tracking-[0.2em] text-[#F4D99B]"
                  : "text-[10px] font-bold tracking-[0.2em] text-[#C7F36B]"
              }
            >
              BY DOT
            </span>
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
          {isChristmas && <Snowflake className="size-3 text-[#F4D99B]" />}
          <span>justping.cv</span>
        </span>
      </div>

      {/* Central tactile sculptural Ping artwork + floating community signals */}
      <div className="relative z-10 my-6 flex flex-1 items-center justify-center">
        <svg
          viewBox="0 0 420 340"
          className="h-auto w-full max-w-[390px] drop-shadow-[0_28px_42px_rgba(4,16,12,0.45)]"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <radialGradient id="deskGoldSphere" cx="30%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFF0BC" />
              <stop offset="55%" stopColor="#DFB85C" />
              <stop offset="100%" stopColor="#9A7123" />
            </radialGradient>
            <radialGradient id="deskEmeraldOrb" cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor={isChristmas ? "#E05A6B" : "#65E49F"} />
              <stop offset="55%" stopColor={isChristmas ? "#A61E2F" : "#1E9B5B"} />
              <stop offset="100%" stopColor={isChristmas ? "#580913" : "#0C4A2B"} />
            </radialGradient>
            <radialGradient id="deskLimeBloom" cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor={isChristmas ? "#FFFFFF" : "#EEFFBE"} />
              <stop offset="55%" stopColor={isChristmas ? "#F6EAE2" : "#C7F36B"} />
              <stop offset="100%" stopColor={isChristmas ? "#DEC6B9" : "#80B92E"} />
            </radialGradient>
            <radialGradient id="deskGlassOrb" cx="30%" cy="25%" r="72%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.78)" />
              <stop offset="55%" stopColor="rgba(255,255,255,0.2)" />
              <stop
                offset="100%"
                stopColor={isChristmas ? "rgba(244,217,155,0.12)" : "rgba(199,243,107,0.08)"}
              />
            </radialGradient>
            <clipPath id="stripeSphereClip">
              <circle cx="96" cy="86" r="64" />
            </clipPath>
          </defs>

          {/* Back striped champagne-gold sphere */}
          <g clipPath="url(#stripeSphereClip)">
            <circle cx="96" cy="86" r="64" fill="url(#deskGoldSphere)" />
            <g opacity="0.34" transform="rotate(-18 96 86)">
              <rect x="20" y="34" width="160" height="12" fill="#FFFDF5" />
              <rect x="20" y="58" width="160" height="12" fill="#FFFDF5" />
              <rect x="20" y="82" width="160" height="12" fill="#FFFDF5" />
              <rect x="20" y="106" width="160" height="12" fill="#FFFDF5" />
              <rect x="20" y="130" width="160" height="12" fill="#FFFDF5" />
            </g>
          </g>

          {/* Right large sphere */}
          <circle cx="316" cy="144" r="78" fill="url(#deskEmeraldOrb)" />

          {/* Lower-left warm gold sculptural pill */}
          <rect
            x="44"
            y="222"
            width="66"
            height="92"
            rx="33"
            transform="rotate(-14 77 268)"
            fill="url(#deskGoldSphere)"
          />

          {/* Lower-right sculptural torus/ring */}
          <circle
            cx="336"
            cy="272"
            r="38"
            fill="none"
            stroke={isChristmas ? "#F4D99B" : "#C7F36B"}
            strokeWidth="16"
            opacity="0.88"
          />

          {/* Center expressive mascot blossom */}
          <g transform="translate(204, 174)">
            {Array.from({ length: 12 }).map((_, idx) => (
              <ellipse
                key={idx}
                cx="0"
                cy="-58"
                rx="22"
                ry="34"
                fill="url(#deskLimeBloom)"
                transform={`rotate(${idx * 30})`}
              />
            ))}
            <circle cx="0" cy="0" r="56" fill="url(#deskLimeBloom)" />
            <ellipse cx="-16" cy="-4" rx="7" ry="12" fill={isChristmas ? "#42070F" : "#0E221B"} />
            <ellipse cx="16" cy="-4" rx="7" ry="12" fill={isChristmas ? "#42070F" : "#0E221B"} />
            <circle cx="-14" cy="-8" r="2.6" fill="#FFFFFF" />
            <circle cx="18" cy="-8" r="2.6" fill="#FFFFFF" />
            <path
              d="M-8 14 Q0 23 8 14"
              fill="none"
              stroke={isChristmas ? "#42070F" : "#0E221B"}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </g>

          {/* Translucent frosted glass bubbles */}
          <circle
            cx="248"
            cy="64"
            r="26"
            fill="url(#deskGlassOrb)"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1.5"
          />
          <circle
            cx="286"
            cy="242"
            r="32"
            fill="url(#deskGlassOrb)"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="1.5"
          />
          <circle
            cx="94"
            cy="192"
            r="16"
            fill="url(#deskGlassOrb)"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1.2"
          />
        </svg>

        {/* Floating frosted community highlight chip (top-right) */}
        <div
          className={
            isChristmas
              ? "absolute right-0 top-3 flex items-center gap-2.5 rounded-2xl border border-white/22 bg-[#4A070F]/82 px-3.5 py-2.5 shadow-xl backdrop-blur-md"
              : "absolute right-0 top-3 flex items-center gap-2.5 rounded-2xl border border-white/18 bg-[#0E2F25]/80 px-3.5 py-2.5 shadow-xl backdrop-blur-md"
          }
        >
          <AvatarMedallion
            bg={isChristmas ? "#F9ECE8" : "#D9F5E3"}
            shirt={isChristmas ? "#7C1320" : "#173C32"}
            skin="#8C5333"
            hair="#141414"
            className="size-8 rounded-full"
          />
          <div className="leading-tight">
            <p className="text-xs font-semibold text-white">Builders Hub</p>
            <p className={isChristmas ? "text-[11px] text-[#F4D99B]" : "text-[11px] text-[#C7F36B]"}>
              14 active conversations
            </p>
          </div>
        </div>

        {/* Floating frosted Ping reply chip (bottom-left) */}
        <div
          className={
            isChristmas
              ? "absolute left-0 bottom-2 flex items-center gap-2.5 rounded-2xl border border-white/22 bg-[#4A070F]/84 px-3.5 py-2.5 shadow-xl backdrop-blur-md"
              : "absolute left-0 bottom-2 flex items-center gap-2.5 rounded-2xl border border-white/18 bg-[#0E2F25]/82 px-3.5 py-2.5 shadow-xl backdrop-blur-md"
          }
        >
          <span
            className={
              isChristmas
                ? "flex size-8 items-center justify-center rounded-xl bg-[#FFF4EB] text-[#6B0E1A]"
                : "flex size-8 items-center justify-center rounded-xl bg-[#C7F36B] text-[#0D2B22]"
            }
          >
            <MessageCircle className="size-4" />
          </span>
          <div className="leading-tight">
            <p className="text-xs font-semibold text-white">“Just shared our new release”</p>
            <p className="text-[11px] text-white/70">@tunde · Moments ago</p>
          </div>
        </div>
      </div>

      {/* Bottom concise brand promise */}
      <div className="relative z-10 space-y-2">
        <h2 className="font-display text-2xl xl:text-[28px] font-extrabold leading-[1.15] tracking-tight text-white">
          {headline}
        </h2>
        <p className="max-w-md text-sm leading-relaxed text-white/75">{subcopy}</p>
      </div>
    </div>
  );
}
