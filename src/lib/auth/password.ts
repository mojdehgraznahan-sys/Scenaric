// Password rules for setting or changing a password (reset page, Settings › Your profile).
// Supabase enforces its own minimum too (Authentication → Sign In / Providers → Email); keep
// MIN_PASSWORD_LENGTH in step with it.
export const MIN_PASSWORD_LENGTH = 6;

/** A message to show, or null when the new password and its confirmation are fine. */
export function newPasswordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password !== confirm) return "The two passwords don't match.";
  return null;
}
