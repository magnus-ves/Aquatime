/** Finnes det en Supabase-økt i informasjonskapslene? Uten den trenger vi ikke spørre Supabase Auth. */
export function hasSessionCookie(cookies: { name: string }[]): boolean {
  return cookies.some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));
}
