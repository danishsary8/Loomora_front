import { describe, expect, it } from 'vitest'
import { fieldClasses } from './fieldClasses'

describe('fieldClasses', () => {
  it('gives every text field the minimum touch height', () => {
    expect(fieldClasses()).toContain('min-h-touch')
    expect(fieldClasses('Required')).toContain('min-h-touch')
  })
})
