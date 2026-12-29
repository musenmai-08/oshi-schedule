export function authCookieOptions(production: boolean) {
  return { secure: production, sameSite: 'lax' as const };
}
