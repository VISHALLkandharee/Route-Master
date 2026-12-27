import { opensTexts } from '@/lib/device'

const device = (userAgent: string, maxTouchPoints = 0, mobile?: boolean) => ({
  userAgent,
  maxTouchPoints,
  ...(mobile === undefined ? {} : { userAgentData: { mobile } }),
})

describe('opensTexts', () => {
  it('is true on phones and tablets', () => {
    expect(opensTexts(device('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 5))).toBe(true)
    expect(opensTexts(device('Mozilla/5.0 (Linux; Android 16; Pixel 9)', 5, true))).toBe(true)
    expect(opensTexts(device('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5))).toBe(true)
  })
  it('is false on computers, also with a touch screen', () => {
    expect(opensTexts(device('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10, false))).toBe(false)
    expect(opensTexts(device('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0))).toBe(false)
  })
})
