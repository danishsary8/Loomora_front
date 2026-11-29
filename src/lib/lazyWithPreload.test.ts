import { lazyWithPreload, runWhenIdle } from './lazyWithPreload'

describe('lazyWithPreload', () => {
  it('loads the chunk once, however often preload is called', async () => {
    const load = vi.fn(() => Promise.resolve({ default: () => null }))
    const Page = lazyWithPreload(load)
    expect(load).not.toHaveBeenCalled()
    await Promise.all([Page.preload(), Page.preload()])
    expect(load).toHaveBeenCalledTimes(1)
  })
})

describe('lazyWithPreload failures', () => {
  afterEach(() => vi.restoreAllMocks())

  it('skips early fetches offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const load = vi.fn(() => Promise.resolve({ default: () => null }))
    await lazyWithPreload(load).preload()
    expect(load).not.toHaveBeenCalled()
  })

  it('swallows a failed early fetch and tries again next time', async () => {
    const load = vi
      .fn<() => Promise<{ default: () => null }>>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ default: () => null })
    const Page = lazyWithPreload(load)
    await expect(Page.preload()).resolves.toBeUndefined()
    await Page.preload()
    expect(load).toHaveBeenCalledTimes(2)
  })
})

describe('runWhenIdle', () => {
  it('runs the task on idle and can be cancelled', () => {
    vi.useFakeTimers()
    const task = vi.fn()
    runWhenIdle(task)
    const cancelled = vi.fn()
    runWhenIdle(cancelled)()
    vi.runAllTimers()
    expect(task).toHaveBeenCalledTimes(1)
    expect(cancelled).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})
