import { describe, expect, it } from 'vitest'

import { initials } from '../initials'

describe('initials', () => {
  it('usa a primeira letra das duas primeiras palavras', () => {
    expect(initials('Gabriel Lima')).toBe('GL')
    expect(initials('ana')).toBe('A')
  })

  it('funciona com e-mail e com texto vazio', () => {
    expect(initials('ana@gmail.com')).toBe('AG')
    expect(initials('')).toBe('?')
  })
})
