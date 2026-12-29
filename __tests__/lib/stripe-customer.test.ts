const list = jest.fn()
const sessionsList = jest.fn()
const expire = jest.fn()

jest.mock('@/lib/stripe', () => ({
  __esModule: true,
  default: {
    subscriptions: { list: (...args: unknown[]) => list(...args) },
    checkout: {
      sessions: {
        list: (...args: unknown[]) => sessionsList(...args),
        expire: (...args: unknown[]) => expire(...args),
      },
    },
  },
}))

import { closeOpenCheckouts, listSubscriptions } from '@/lib/stripe-customer'

const missing = Object.assign(new Error('No such customer'), { code: 'resource_missing' })
const down = new Error('Stripe is down')

beforeEach(() => jest.resetAllMocks())

describe('listSubscriptions', () => {
  it('answers null for a customer Stripe does not know', async () => {
    list.mockRejectedValue(missing)
    await expect(listSubscriptions('cus_1')).resolves.toBeNull()
  })

  it('does not hide other failures, so nobody is charged twice by mistake', async () => {
    list.mockRejectedValue(down)
    await expect(listSubscriptions('cus_1')).rejects.toThrow('Stripe is down')
  })
})

describe('closeOpenCheckouts', () => {
  it('closes every open page, even when one was just paid', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    sessionsList.mockResolvedValue({ data: [{ id: 'cs_1' }, { id: 'cs_2' }] })
    expire.mockRejectedValueOnce(new Error('already complete')).mockResolvedValueOnce({})
    await closeOpenCheckouts('cus_1')
    expect(expire.mock.calls).toEqual([['cs_1'], ['cs_2']])
  })

  it('has nothing to close for a customer Stripe does not know', async () => {
    sessionsList.mockRejectedValue(missing)
    await expect(closeOpenCheckouts('cus_1')).resolves.toBeUndefined()
  })

  it('stops when the open pages cannot be read', async () => {
    sessionsList.mockRejectedValue(down)
    await expect(closeOpenCheckouts('cus_1')).rejects.toThrow('Stripe is down')
  })
})
