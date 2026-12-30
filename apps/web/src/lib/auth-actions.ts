type SignOut = () => Promise<{ error: Error | null }>;

export async function signOutSession(signOut: SignOut) {
  const { error } = await signOut();
  if (error) throw new Error('Failed to sign out. Please try again.');
}

export async function signOutOnServer() {
  await signOutSession(async () => ({
    error: (await fetch('/auth/sign-out', { method: 'POST', cache: 'no-store' })).ok
      ? null
      : new Error('Sign out failed'),
  }));
}
