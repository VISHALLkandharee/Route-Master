type DeviceInfo = Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & {
  userAgentData?: { mobile: boolean }
}

/** True on phones and tablets, where an sms: link opens a messages app. */
export function opensTexts(device: DeviceInfo): boolean {
  if (device.userAgentData?.mobile) return true
  if (/Android|iPhone|iPad|iPod/i.test(device.userAgent)) return true
  // An iPad says it is a Mac, but no Mac has a touch screen.
  return /Macintosh/.test(device.userAgent) && device.maxTouchPoints > 1
}
