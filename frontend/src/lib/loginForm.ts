// Checks for the login page's "Create account" form. The API applies the same limits (routers/auth.py).
export const MIN_PASSWORD = 10

/** The first thing to fix before an account can be created, or null. */
export function signUpProblem(username: string, password: string, confirm: string): string | null {
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(username)) return 'Choose a username of 3 to 40 letters, digits, dots, dashes or underscores.'
  if (password.length < MIN_PASSWORD) return `Choose a password with at least ${MIN_PASSWORD} characters.`
  if (password !== confirm) return 'The two passwords do not match.'
  return null
}

/** A rough guide from length and character mix; a password too short to be accepted is always weak. */
export function passwordStrength(value: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!value) return { score: 0, label: '' }
  const mix = [/[A-Z]/.test(value) && /[a-z]/.test(value), /\d/.test(value), /[^A-Za-z0-9]/.test(value)].filter(Boolean).length
  if (value.length < MIN_PASSWORD || mix === 0) return { score: 1, label: 'Weak' }
  return ([{ score: 2, label: 'Fair' }, { score: 3, label: 'Good' }, { score: 4, label: 'Strong' }] as const)[mix - 1]
}
