import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

import { locale, type Lang } from "./i18n";
/** "$1.234,50" in es/pt, "$1,234.50" in en: always "$", never "US$". */
export const usd = (n: number, lang: Lang | string, d = 2) =>
  "$" + (Number.isFinite(n) ? n : 0).toLocaleString(locale(lang as Lang), { minimumFractionDigits: d, maximumFractionDigits: d });
/** "15,48 %" in es/pt, "15.48 %" in en: locale decimals and a space before %. */
export const pct = (n: number, lang: Lang | string, d = 1) =>
  (Number.isFinite(n) && Math.abs(n) >= 0.5 / 10 ** d ? n : 0).toLocaleString(locale(lang as Lang), { maximumFractionDigits: d }) + " %";
