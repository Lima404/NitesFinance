import { describe, expect, it } from 'vitest'

import { safeRedirect } from '../redirect'

describe('safeRedirect', () => {
  it('aceita caminhos internos', () => {
    expect(safeRedirect('/movimentacoes')).toBe('/movimentacoes')
    expect(safeRedirect('/importar?banco=nubank')).toBe('/importar?banco=nubank')
  })

  it('recusa endereços externos e valores inválidos', () => {
    expect(safeRedirect('https://site.com')).toBe('/')
    expect(safeRedirect('//site.com')).toBe('/')
    expect(safeRedirect('/\\site.com')).toBe('/')
    expect(safeRedirect(undefined)).toBe('/')
    expect(safeRedirect(['/a'])).toBe('/')
  })
})
