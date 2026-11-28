import { focusLinkPath, parseFocusLink } from './focusLink'

describe('focus links', () => {
  it('builds a /focus link that parses back to the same item', () => {
    const path = focusLinkPath('todo', '0e5d7a1c-4b2f-4c3a-9d1e-000000000117')
    const link = new URL(path, 'https://loomora.test').searchParams.get('link')
    expect(parseFocusLink(link)).toBe('todo:0e5d7a1c-4b2f-4c3a-9d1e-000000000117')
  })

  it('ignores missing, unknown or malformed links', () => {
    expect(parseFocusLink(null)).toBe('')
    expect(parseFocusLink('note:abc')).toBe('')
    expect(parseFocusLink('todo:')).toBe('')
    expect(parseFocusLink('schedule:<script>')).toBe('')
  })
})
