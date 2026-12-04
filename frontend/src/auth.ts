// Remove the former demo identity. Real sessions come from /api/business/auth/me.
export function clearLegacySession(): void {
  try {
    window.localStorage.removeItem('insurance-mall-auth-v2');
  } catch {
    // Storage may be disabled; it is never used as a source of authentication.
  }
}
