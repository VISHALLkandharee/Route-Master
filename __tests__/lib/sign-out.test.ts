import { toast } from 'sonner'
import { leaveWhenSignedOut, signOut } from '@/lib/sign-out'

jest.mock('sonner', () => ({ toast: { loading: jest.fn(() => 'notice'), error: jest.fn() } }))

type Client = Parameters<typeof signOut>[0]

const replace = jest.fn()
const listeners: Record<string, (event: { persisted: boolean }) => void> = {}

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co'
  jest.clearAllMocks()
  Object.assign(globalThis, {
    window: {
      location: { replace },
      addEventListener: (name: string, run: (event: { persisted: boolean }) => void) => {
        listeners[name] = run
      },
      removeEventListener: (name: string) => {
        delete listeners[name]
      },
    },
    document: { cookie: '' },
  })
})

const clientWith = (error: Error | null) => {
  const auth = {
    signOut: jest.fn().mockResolvedValue({ error }),
    onAuthStateChange: jest.fn((run: (event: string) => void) => {
      auth.tell = run
      return { data: { subscription: { unsubscribe: jest.fn() } } }
    }),
    tell: (event: string): void => void event,
  }
  return { client: { auth } as unknown as Client, auth }
}

describe('signOut', () => {
  it('loads the login page afresh and leaves other devices signed in', async () => {
    const { client, auth } = clientWith(null)
    await expect(signOut(client)).resolves.toBe(true)
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(replace).toHaveBeenCalledWith('/login')
  })

  it('stays and says so when it fails', async () => {
    await expect(signOut(clientWith(new Error('offline')).client)).resolves.toBe(false)
    expect(replace).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('sign out'), { id: 'notice' })
  })
})

describe('leaveWhenSignedOut', () => {
  it('leaves when another tab signs out', () => {
    const { client, auth } = clientWith(null)
    leaveWhenSignedOut(client)
    auth.tell('TOKEN_REFRESHED')
    expect(replace).not.toHaveBeenCalled()
    auth.tell('SIGNED_OUT')
    expect(replace).toHaveBeenCalledWith('/login')
  })

  it('does not show a kept page after Back once signed out', () => {
    leaveWhenSignedOut(clientWith(null).client)
    document.cookie = 'theme=light; sb-abc-auth-token.0=x'
    listeners.pageshow({ persisted: true })
    expect(replace).not.toHaveBeenCalled()
    // Left behind by a Supabase project the app has moved away from.
    document.cookie = 'sb-abc-auth-token-code-verifier=x; sb-old-auth-token.0=x'
    listeners.pageshow({ persisted: false })
    expect(replace).not.toHaveBeenCalled()
    listeners.pageshow({ persisted: true })
    expect(replace).toHaveBeenCalledWith('/login')
  })
})
