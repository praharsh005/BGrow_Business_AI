/** Indian-format currency + number helpers used across the dashboard. */

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** ₹28,450 */
export function formatINR(value: number | null | undefined): string {
  return `₹${inr.format(Math.round(Number(value) || 0))}`;
}

/** ₹28,450 with an explicit +/− sign. */
export function formatSignedINR(value: number | null | undefined): string {
  const numeric = Number(value) || 0;
  return `${numeric >= 0 ? "+" : "-"}₹${inr.format(Math.abs(Math.round(numeric)))}`;
}

/** ₹8.14L for compact chart labels and runway copy. */
export function formatLakh(value: number | null | undefined): string {
  const numeric = Number(value) || 0;
  return `₹${(numeric / 100000).toFixed(2)}L`;
}

/** 1.4L / 90k compact forms used in badges. */
export function formatCompactINR(value: number | null | undefined): string {
  const numeric = Number(value) || 0;
  if (Math.abs(numeric) >= 100000) return `₹${(numeric / 100000).toFixed(1)}L`;
  if (Math.abs(numeric) >= 1000) return `₹${(numeric / 1000).toFixed(1)}k`;
  return `₹${Math.round(numeric)}`;
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  return `${(Number(value) || 0).toFixed(digits)}%`;
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
