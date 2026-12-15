// Text sized in px ignores the reader's text-size setting (WCAG 1.4.4), so sizes use rem.
const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

describe('text sizes', () => {
  it('never sets a Tailwind text size in px', () => {
    const pxSizes = Object.entries(sources).flatMap(([file, source]) =>
      [...source.matchAll(/text-\[\d+(?:\.\d+)?px\]/g)].map((match) => `${file}: ${match[0]}`),
    )
    expect(pxSizes).toEqual([])
  })
})
