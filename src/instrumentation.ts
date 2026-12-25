export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { seedIfEmpty } = await import("@/db/seed");
  const { expireHolds } = await import("@/lib/services/holds");
  try {
    const seeded = await seedIfEmpty();
    if (seeded) console.log("[cinemaplus] seed data created");
  } catch (e) {
    console.error("[cinemaplus] seed failed", e);
  }
  // Job دوره‌ای انقضای Hold (هر ۶۰ ثانیه)
  const timer = setInterval(() => {
    expireHolds().catch((e) => console.error("[cinemaplus] expireHolds failed", e));
  }, 60_000);
  timer.unref?.();
}
