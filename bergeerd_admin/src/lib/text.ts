/** Western and Arabic digits as Persian ones: prices are typed with any keyboard. */
export function toPersianDigits(n: number | string): string {
  return String(n)
    .replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d])
    .replace(/[٠-٩]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]);
}

/** For searching: one form of each letter, no half-spaces. */
export function searchable(text: string): string {
  return toPersianDigits(text)
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
    .trim()
    .toLowerCase();
}
