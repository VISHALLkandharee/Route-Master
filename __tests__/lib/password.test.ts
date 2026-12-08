import { AuthApiError, AuthWeakPasswordError } from '@supabase/supabase-js'
import {
  newPasswordSchema,
  passwordErrorMessage,
  passwordProblem,
} from '@/lib/password'

describe('passwordProblem', () => {
  it.each(['groomer1', 'Paws4Life', 'a1b2c3d4', 'correct horse battery 9'])(
    'accepts %s',
    (password) => {
      expect(passwordProblem(password)).toBeNull()
    },
  )

  it('needs at least 8 characters (the old minimum was 6)', () => {
    expect(passwordProblem('abc123')).toBe('Password must be at least 8 characters')
    expect(passwordProblem('abcd123')).toBe('Password must be at least 8 characters')
    expect(passwordProblem('')).toBe('Password must be at least 8 characters')
  })

  it('needs a letter and a number, like Supabase "letters and digits"', () => {
    expect(passwordProblem('12345678')).toBe('Add at least one letter (A-Z)')
    expect(passwordProblem('password')).toBe('Add at least one number (0-9)')
    expect(passwordProblem('!!!!!!!!')).toBe('Add at least one letter (A-Z)')
  })

  it('counts only A-Z as letters, as Supabase does', () => {
    expect(passwordProblem('éééééé12')).toBe('Add at least one letter (A-Z)')
  })

  it('rejects passwords longer than bcrypt reads (72 bytes)', () => {
    expect(passwordProblem('a1' + 'x'.repeat(70))).toBeNull()
    expect(passwordProblem('a1' + 'x'.repeat(71))).toBe('Password is too long (72 characters at most)')
    // Multi-byte characters count by bytes: 36 × "é" (2 bytes) + "a1" = 74 bytes.
    expect(passwordProblem('a1' + 'é'.repeat(36))).toBe('Password is too long (72 characters at most)')
  })
})

describe('newPasswordSchema', () => {
  it('reports the first broken rule as the field error', () => {
    const result = newPasswordSchema.safeParse('short1')
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].message).toBe('Password must be at least 8 characters')
    expect(newPasswordSchema.safeParse('groomer1').success).toBe(true)
  })
})

describe('passwordErrorMessage', () => {
  it('explains a breached password', () => {
    const error = new AuthWeakPasswordError('weak', 422, ['pwned'])
    expect(passwordErrorMessage(error)).toBe(
      'This password has appeared in a data breach. Please choose a different one.',
    )
  })

  it('explains Supabase length and character rejections', () => {
    expect(passwordErrorMessage(new AuthWeakPasswordError('weak', 422, ['length']))).toBe(
      'Password must be at least 8 characters.',
    )
    expect(passwordErrorMessage(new AuthWeakPasswordError('weak', 422, ['characters']))).toBe(
      'Password must include both letters and numbers.',
    )
  })

  it('passes other errors through', () => {
    const error = new AuthApiError('User already registered', 422, 'user_already_exists')
    expect(passwordErrorMessage(error)).toBe('User already registered')
    expect(passwordErrorMessage('nope')).toBe('Something went wrong. Please try again.')
  })
})
