export function authCookieOptions(production: boolean) {
  return { secure: production, httpOnly: true, sameSite: 'lax' as const, path: '/' };
}
