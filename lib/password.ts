import { z } from 'zod'
import { isAuthWeakPasswordError } from '@supabase/supabase-js'

/**
 * Password rules for new and changed passwords. They match the Supabase Auth
 * settings (Authentication > Sign In / Providers > Email): minimum length 8,
 * "Letters and digits" required. Keep both in step, and supabase/config.toml.
 *
 * Signing in is not checked here: accounts created under the old 6-character
 * rule can still sign in.
 */
export const PASSWORD_MIN_LENGTH = 8

/** Supabase stores passwords with bcrypt, which reads at most 72 bytes. */
export const PASSWORD_MAX_BYTES = 72

export const PASSWORD_HINT = 'At least 8 characters, with letters and numbers.'

/** The first rule a new password breaks, as a message for the form, or null. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return 'Password is too long (72 characters at most)'
  }
  // Supabase's "letters and digits" rule counts only A-Z, a-z and 0-9.
  if (!/[A-Za-z]/.test(password)) return 'Add at least one letter (A-Z)'
  if (!/[0-9]/.test(password)) return 'Add at least one number (0-9)'
  return null
}

/** Zod field for a new password. */
export const newPasswordSchema = z.string().superRefine((value, ctx) => {
  const problem = passwordProblem(value)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
})

/**
 * A readable message for an error from signUp or updateUser. Supabase rejects
 * weak passwords itself too, so its rules apply even if this form's check is
 * skipped.
 */
export function passwordErrorMessage(error: unknown): string {
  if (isAuthWeakPasswordError(error)) {
    if (error.reasons.includes('pwned')) {
      return 'This password has appeared in a data breach. Please choose a different one.'
    }
    if (error.reasons.includes('length')) {
      return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`
    }
    if (error.reasons.includes('characters')) {
      return 'Password must include both letters and numbers.'
    }
  }
  if (error instanceof Error && error.message) return error.message
  return 'Something went wrong. Please try again.'
}

/**
 * Shown after signing in with a password that no longer meets the rules.
 * /auth/reset-password works for a signed-in user (it calls updateUser).
 */
export const WEAK_PASSWORD_NOTICE =
  'Your password is weaker than our new minimum (8+ characters with letters and numbers). Please set a stronger one.'
export const SET_PASSWORD_PATH = '/auth/reset-password'
