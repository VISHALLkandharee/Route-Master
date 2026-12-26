import { createUserChangeTracker, onSignedInUserChange, reportSignedInUser } from '@/lib/session-user'

describe('createUserChangeTracker', () => {
  it('reports sign-out and a different sign-in, but not repeats', () => {
    const onChange = jest.fn()
    const report = createUserChangeTracker(onChange)
    report('groomer-a')
    report('groomer-a') // token refresh, tab focus
    expect(onChange).toHaveBeenCalledTimes(0)
    report(null)
    expect(onChange).toHaveBeenCalledTimes(1)
    report('groomer-b')
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('reports a switch with no sign-out in between', () => {
    const onChange = jest.fn()
    const report = createUserChangeTracker(onChange)
    report('groomer-a')
    report('groomer-b')
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})

describe('onSignedInUserChange', () => {
  it('stops calling a listener that unsubscribed', () => {
    const listener = jest.fn()
    const stop = onSignedInUserChange(listener)
    reportSignedInUser('groomer-a')
    reportSignedInUser(null)
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
    reportSignedInUser('groomer-b')
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
