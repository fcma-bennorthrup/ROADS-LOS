export function tridLevel(day: number) {
  return day === 0 ? "initial" : day < 3 ? "warning" : "late";
}

export function ecoaLevel(remaining: number | "NOIA") {
  if (remaining === "NOIA") return "neutral";
  return remaining <= 3 ? "late" : remaining <= 7 ? "warning" : "initial";
}

export const deadlineColors = {
  initial: { background: "var(--roads-bg-discovery-subtle)", icon: "var(--roads-bg-discovery)" },
  warning: { background: "var(--roads-bg-warning-subtle)", icon: "var(--roads-text-warning)" },
  late: { background: "var(--roads-bg-error-subtle)", icon: "var(--roads-text-error)" },
  neutral: { background: "var(--roads-bg-dark)", icon: "var(--roads-text-secondary)" },
};
