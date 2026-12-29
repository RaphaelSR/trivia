export function formatGameDate(iso: string | null, locale: string): string {
  const date = new Date(iso ?? '')
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
}
