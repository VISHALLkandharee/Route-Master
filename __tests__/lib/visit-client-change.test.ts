import { titleForNewClient, visitFieldsForNewClient } from '@/lib/visit-client-change'

describe('visitFieldsForNewClient', () => {
  it('takes the whole location from the new client, including an unknown position', () => {
    expect(visitFieldsForNewClient({ address: '2 New St', latitude: null, longitude: null })).toEqual({
      address: '2 New St',
      latitude: null,
      longitude: null,
      sms_sent: false,
      sms_sent_at: null,
      sms_message: null,
    })
  })
})

describe('titleForNewClient', () => {
  const maria = 'Pet Grooming — Maria Lopez'
  const ann = 'Pet Grooming — Ann Park'

  it('replaces an empty or suggested title', () => {
    expect(titleForNewClient('', null, ann)).toBe(ann)
    expect(titleForNewClient(maria, maria, ann)).toBe(ann)
  })

  it('keeps a title the user wrote', () => {
    expect(titleForNewClient('Full groom + nails', maria, ann)).toBe('Full groom + nails')
  })
})
