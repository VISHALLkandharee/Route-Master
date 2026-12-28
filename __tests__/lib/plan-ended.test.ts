import { fetchNoticingPlanEnd, onPlanEnded } from '@/lib/plan-ended'

describe('fetchNoticingPlanEnd', () => {
  const answer = (status: number) => {
    globalThis.fetch = jest.fn().mockResolvedValue({ status })
  }

  it('tells the page only when a change is refused for the plan', async () => {
    const listener = jest.fn()
    const stop = onPlanEnded(listener)

    answer(403)
    await fetchNoticingPlanEnd('https://db.example/rest/v1/jobs')
    expect(listener).not.toHaveBeenCalled()

    answer(402)
    await expect(fetchNoticingPlanEnd('https://db.example/rest/v1/jobs')).resolves.toEqual({ status: 402 })
    expect(listener).toHaveBeenCalledTimes(1)

    stop()
    await fetchNoticingPlanEnd('https://db.example/rest/v1/jobs')
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
