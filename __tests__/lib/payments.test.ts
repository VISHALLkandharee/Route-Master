import {
  formatMoney,
  hasPaymentOption,
  normalizeCashtag,
  normalizePaypalUsername,
  normalizeVenmoUsername,
  paymentLinks,
  paymentNote,
  paymentRequestMessage,
  parsePrice,
  paymentState,
  type PaymentHandles,
} from '@/lib/payments'

const none: PaymentHandles = {
  venmo_username: null,
  cashapp_cashtag: null,
  paypal_username: null,
  payment_url: null,
}

const all: PaymentHandles = {
  venmo_username: 'Paws-On-Wheels',
  cashapp_cashtag: 'PawsOnWheels',
  paypal_username: 'PawsOnWheels',
  payment_url: 'https://square.link/u/abc123',
}

describe('normalizing pasted payment names', () => {
  it.each([
    ['Paws-On-Wheels', 'Paws-On-Wheels'],
    ['@Paws-On-Wheels', 'Paws-On-Wheels'],
    ['  @Paws-On-Wheels  ', 'Paws-On-Wheels'],
    ['venmo.com/Paws-On-Wheels', 'Paws-On-Wheels'],
    ['https://venmo.com/u/Paws-On-Wheels', 'Paws-On-Wheels'],
    ['https://account.venmo.com/u/Paws-On-Wheels?txn=pay', 'Paws-On-Wheels'],
  ])('Venmo %s -> %s', (input, expected) => {
    expect(normalizeVenmoUsername(input)).toBe(expected)
  })

  it.each([
    ['PawsOnWheels', 'PawsOnWheels'],
    ['$PawsOnWheels', 'PawsOnWheels'],
    ['https://cash.app/$PawsOnWheels', 'PawsOnWheels'],
    ['cash.app/$PawsOnWheels/40', 'PawsOnWheels'],
  ])('Cash App %s -> %s', (input, expected) => {
    expect(normalizeCashtag(input)).toBe(expected)
  })

  it.each([
    ['PawsOnWheels', 'PawsOnWheels'],
    ['paypal.me/PawsOnWheels', 'PawsOnWheels'],
    ['https://www.paypal.me/PawsOnWheels/25', 'PawsOnWheels'],
    ['https://www.paypal.com/paypalme/PawsOnWheels', 'PawsOnWheels'],
  ])('PayPal %s -> %s', (input, expected) => {
    expect(normalizePaypalUsername(input)).toBe(expected)
  })

  it('returns an empty string for empty input', () => {
    expect(normalizeVenmoUsername('')).toBe('')
    expect(normalizeCashtag('  ')).toBe('')
    expect(normalizePaypalUsername('')).toBe('')
  })
})

describe('paymentLinks', () => {
  it('builds every saved option with the amount filled in', () => {
    const links = paymentLinks(all, 85, 'Paws on Wheels visit 12/8')
    expect(links).toEqual([
      {
        method: 'venmo',
        label: 'Venmo',
        url: 'https://venmo.com/Paws-On-Wheels?txn=pay&amount=85&note=Paws%20on%20Wheels%20visit%2012%2F8',
      },
      { method: 'cashapp', label: 'Cash App', url: 'https://cash.app/$PawsOnWheels/85' },
      { method: 'paypal', label: 'PayPal', url: 'https://paypal.me/PawsOnWheels/85' },
      { method: 'other', label: 'Pay online', url: 'https://square.link/u/abc123' },
    ])
  })

  it('keeps cents only when the amount has them', () => {
    const [venmo, cashapp] = paymentLinks(all, 85.5, 'x')
    expect(venmo.url).toContain('amount=85.50')
    expect(cashapp.url).toBe('https://cash.app/$PawsOnWheels/85.50')
    expect(paymentLinks(all, 0.1 + 0.2, 'x')[1].url).toBe('https://cash.app/$PawsOnWheels/0.30')
  })

  it('returns nothing when no option is saved', () => {
    expect(paymentLinks(none, 85, 'x')).toEqual([])
    expect(hasPaymentOption(none)).toBe(false)
    expect(hasPaymentOption({ ...none, cashapp_cashtag: 'Paws' })).toBe(true)
  })

  it('skips values that could change the link', () => {
    const links = paymentLinks(
      {
        venmo_username: 'paws?txn=charge',
        cashapp_cashtag: 'paws/999',
        paypal_username: 'paws-on-wheels',
        payment_url: 'javascript:alert(1)',
      },
      85,
      'x',
    )
    expect(links).toEqual([])
  })
})

describe('paymentRequestMessage', () => {
  const links = paymentLinks({ ...none, venmo_username: 'Paws' }, 85, 'n')

  it('thanks the client for a visit today and shows the total', () => {
    const message = paymentRequestMessage({
      clientName: 'Sam Rivera',
      businessName: 'Paws on Wheels',
      amount: 85,
      visitDate: '2026-12-08',
      today: '2026-12-08',
      askedBefore: false,
      links,
    })
    expect(message).toBe(
      'Hi Sam, thanks for choosing Paws on Wheels today! Your total is $85.00.\n\n' +
        'You can pay here: https://venmo.com/Paws?txn=pay&amount=85&note=n\n\n' +
        'Thank you!',
    )
  })

  it('sends a reminder naming the visit date for an older visit', () => {
    const message = paymentRequestMessage({
      clientName: 'Sam Rivera',
      businessName: 'Paws on Wheels',
      amount: 1250.5,
      visitDate: '2026-12-03',
      today: '2026-12-08',
      askedBefore: true,
      links,
    })
    expect(message.startsWith('Hi Sam, a friendly reminder from Paws on Wheels: $1,250.50 for your visit on Dec 3 is still open.')).toBe(true)
  })

  it('does not call the first request for an older visit a reminder', () => {
    const input = { clientName: 'Sam', businessName: 'Paws', amount: 85, visitDate: '2026-12-03', today: '2026-12-08', links }
    const first = paymentRequestMessage({ ...input, askedBefore: false })
    expect(first.startsWith('Hi Sam, thanks for choosing Paws! The total for your visit on Dec 3 is $85.00.')).toBe(true)
    expect(first).not.toMatch(/reminder|already paid/)

    const again = paymentRequestMessage({ ...input, askedBefore: true })
    expect(again).toContain('a friendly reminder from Paws')
    expect(again).toContain('If you already paid, please ignore this.')
  })

  it('follows up on a visit from today instead of thanking twice', () => {
    const message = paymentRequestMessage({
      clientName: 'Sam', businessName: 'Paws', amount: 85, visitDate: '2026-12-08', today: '2026-12-08', askedBefore: true, links,
    })
    expect(message).toContain('$85.00 for your visit today is still open.')
  })

  it('lists each option on its own line when there are several', () => {
    const message = paymentRequestMessage({
      clientName: 'Sam',
      businessName: '',
      amount: 40,
      visitDate: '2026-12-08',
      today: '2026-12-08',
      askedBefore: false,
      links: paymentLinks(all, 40, 'n'),
    })
    expect(message).toContain('thanks for choosing us today!')
    expect(message).toContain('You can pay with:\nVenmo: https://venmo.com/')
    expect(message).toContain('\nCash App: https://cash.app/$PawsOnWheels/40')
    expect(message).toContain('\nPay online: https://square.link/u/abc123')
  })
})

describe('paymentNote', () => {
  it('names the business and the visit day', () => {
    expect(paymentNote('Paws on Wheels', '2026-12-08')).toBe('Paws on Wheels visit 12/8')
    expect(paymentNote('  ', '2026-01-15')).toBe('Visit 1/15')
  })
})

describe('paymentState', () => {
  const since = '2026-12-08T00:00:00Z'
  const done = { status: 'completed', price: 85, paid_at: null, completed_at: '2026-12-08T15:00:00Z' }

  it('is unpaid for a priced visit completed after tracking began', () => {
    expect(paymentState(done, since)).toBe('unpaid')
  })

  it('is paid once a payment is recorded, whatever the status', () => {
    expect(paymentState({ ...done, paid_at: '2026-12-08T16:00:00Z' }, since)).toBe('paid')
    expect(paymentState({ ...done, status: 'pending', paid_at: '2026-12-08T16:00:00Z' }, since)).toBe('paid')
  })

  it('does not count visits from before tracking as owed', () => {
    expect(paymentState({ ...done, completed_at: '2026-11-01T15:00:00Z' }, since)).toBe('untracked')
    expect(paymentState({ ...done, completed_at: null }, since)).toBe('untracked')
  })

  it('claims nothing while the tracking start is unknown', () => {
    expect(paymentState(done, undefined)).toBe('untracked')
    expect(paymentState(done, null)).toBe('untracked')
  })

  it('points out a finished visit with no price', () => {
    expect(paymentState({ ...done, price: null }, since)).toBe('no_price')
    expect(paymentState({ ...done, price: null }, undefined)).toBe('untracked')
  })

  it('has nothing to collect for unfinished or free visits', () => {
    expect(paymentState({ ...done, status: 'in_progress' }, since)).toBe('none')
    expect(paymentState({ ...done, status: 'pending', price: null }, since)).toBe('none')
    expect(paymentState({ ...done, price: 0 }, since)).toBe('none')
  })
})

describe('parsePrice', () => {
  it('reads what people type and refuses the rest', () => {
    expect(['85', '$85.50', ' 1,250 ', '0'].map(parsePrice)).toEqual([85, 85.5, 1250, 0])
    expect(['', 'abc', '-5', '8,5', '1.234', '999999'].map(parsePrice)).toEqual([null, null, null, null, null, null])
  })
})

describe('formatMoney', () => {
  it('formats US dollars', () => {
    expect(formatMoney(85)).toBe('$85.00')
    expect(formatMoney(1250.5)).toBe('$1,250.50')
  })
})
