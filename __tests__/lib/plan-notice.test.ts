import { closedNotice, trialDaysLeft, trialEndsLabel } from '@/lib/plan-notice'

const now = Date.parse('2026-12-28T20:00:00Z')
const plan = (subscription_status: string, trial_ends_at: string | null = '2026-12-01T00:00:00Z') => ({
  subscription_status,
  trial_ends_at,
})

describe('closedNotice', () => {
  it.each([
    ['trial', 'Your free trial has ended'],
    ['cancelled', 'Your subscription has ended'],
    ['unpaid', 'Your access is paused'],
    ['incomplete', "Your payment wasn't finished"],
  ])('%s: %s', (status, title) => {
    const notice = closedNotice(plan(status), now)
    expect(notice?.title).toBe(title)
    expect(notice?.body).toContain('still look at everything')
  })

  it('says nothing while the plan is open', () => {
    expect(closedNotice(plan('active'), now)).toBeNull()
    expect(closedNotice(plan('past_due'), now)).toBeNull()
    expect(closedNotice(plan('trial', '2026-12-28T20:00:01Z'), now)).toBeNull()
  })
})

describe('trialDaysLeft', () => {
  it('counts calendar days where the groomer works', () => {
    // 1 PM on Dec 28 in Phoenix.
    expect(trialDaysLeft(plan('trial', '2026-12-29T03:00:00Z'), 'America/Phoenix', now)).toBe(0)
    expect(trialDaysLeft(plan('trial', '2026-12-29T03:00:00Z'), 'UTC', now)).toBe(1)
    expect(trialDaysLeft(plan('trial', '2026-12-31T20:00:00Z'), 'America/Phoenix', now)).toBe(3)
  })

  it('survives a timezone the device does not know', () => {
    expect(trialDaysLeft(plan('trial', '2026-12-29T03:00:00Z'), 'Not/AZone', now)).toBe(1)
  })

  it('is null when no trial is running', () => {
    expect(trialDaysLeft(plan('trial'), 'UTC', now)).toBeNull()
    expect(trialDaysLeft(plan('active', '2026-12-31T20:00:00Z'), 'UTC', now)).toBeNull()
  })

  it('says it plainly', () => {
    expect([0, 1, 3].map(trialEndsLabel)).toEqual([
      'Your free trial ends today',
      'Your free trial ends tomorrow',
      'Your free trial ends in 3 days',
    ])
  })
})

describe('closedNotice before paid plans open', () => {
  const original = process.env.NEXT_PUBLIC_PAYMENTS_OPEN
  afterEach(() => {
    process.env.NEXT_PUBLIC_PAYMENTS_OPEN = original
  })

  it('points to email instead of a plan while checkout is closed', () => {
    delete process.env.NEXT_PUBLIC_PAYMENTS_OPEN
    const body = closedNotice(plan('trial'), now)?.body ?? ''
    expect(body).toContain("Paid plans aren't open yet")
    expect(body).not.toContain('Choose a plan')
  })

  it('offers a plan once checkout is open', () => {
    process.env.NEXT_PUBLIC_PAYMENTS_OPEN = 'true'
    expect(closedNotice(plan('trial'), now)?.body).toContain('Choose a plan to carry on.')
  })
})
