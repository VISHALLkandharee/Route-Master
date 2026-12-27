import { senderWithName } from '@/lib/email/sender'
import { visitReminderEmail } from '@/lib/email/templates'
import { reminderMessage, tomorrowIn } from '@/lib/reminders'

const visit = { scheduled_date: '2026-12-28', scheduled_time: '09:00:00', latest_start_time: null }

describe('reminderMessage', () => {
  it('names the pets, the day and the time', () => {
    expect(reminderMessage(visit, 'Maria Lopez', ['Coco', 'Bruno'], 'Happy Tails')).toBe(
      "Hi Maria, it's Happy Tails. A reminder that Coco and Bruno's groom is tomorrow, Monday, December 28, at 9:00 AM. Reply here if you need to change anything.",
    )
  })
  it('gives the start window, and works without pets or a business name', () => {
    expect(reminderMessage({ ...visit, latest_start_time: '09:30:00' }, 'Tom', [], ' ')).toBe(
      'Hi Tom. A reminder that your visit is tomorrow, Monday, December 28, between 9:00 AM and 9:30 AM. Reply here if you need to change anything.',
    )
  })
})

describe('tomorrowIn', () => {
  const now = new Date('2026-12-31T21:00:00Z')
  it('uses the day where the groomer works', () => {
    expect(tomorrowIn('America/Phoenix', now)).toBe('2027-01-01')
    expect(tomorrowIn('Asia/Karachi', now)).toBe('2027-01-02')
  })
  it('falls back to UTC', () => {
    expect(tomorrowIn('Not/AZone', now)).toBe('2027-01-01')
    expect(tomorrowIn(null, now)).toBe('2027-01-01')
  })
})

describe('visitReminderEmail', () => {
  it('escapes names in the page and keeps the subject on one line', () => {
    const email = visitReminderEmail({ businessName: 'Paws <b>&</b> Co', clientName: 'Maria', petNames: ['Co\r\nco'], visit })
    expect(email.html).toContain('Paws &lt;b&gt;&amp;&lt;/b&gt; Co')
    expect(email.html).not.toContain('<b>')
    expect(email.subject).not.toMatch(/[\r\n]/)
    expect(email.text).toContain('Monday, December 28, at 9:00 AM')
  })
})

describe('senderWithName', () => {
  it('shows the business and keeps the address', () => {
    expect(senderWithName('Routemaster <hello@example.com>', 'Happy Tails')).toBe('"Happy Tails" <hello@example.com>')
  })
  it("can't be used to change the address", () => {
    expect(senderWithName('hello@example.com', 'X" <evil@example.com>\r\nBcc: a')).toBe('"X evil@example.com Bcc: a" <hello@example.com>')
    expect(senderWithName('Routemaster <hello@example.com>', '"<>')).toBe('Routemaster <hello@example.com>')
  })
})
