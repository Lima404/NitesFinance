import { describe, expect, it } from 'vitest'

import { passEmailError, sortPasses, type HouseholdPass } from '../household-passes'

const pass = (over: Partial<HouseholdPass>): HouseholdPass => ({
  id: 'p',
  email: 'mae@teste.dev',
  createdAt: '2026-12-01T10:00:00Z',
  usedAt: null,
  ...over,
})

const empty = { members: [], invites: [], passes: [] }

describe('passEmailError', () => {
  it('aceita e-mail novo, ignorando maiúsculas e espaços', () => {
    expect(passEmailError('  Mae@Teste.dev ', empty)).toBeNull()
  })

  it('recusa e-mail inválido', () => {
    expect(passEmailError('mae@', empty)).toBe('Confira o e-mail digitado.')
    expect(passEmailError('', empty)).toBe('Confira o e-mail digitado.')
  })

  it('recusa quem já está na sua casa', () => {
    expect(passEmailError('mae@teste.dev', { ...empty, members: ['Mae@teste.dev'] })).toBe(
      'Essa pessoa já participa da casa de vocês.',
    )
  })

  it('recusa e-mail com convite pendente pra sua casa', () => {
    expect(passEmailError('mae@teste.dev', { ...empty, invites: ['mae@teste.dev'] })).toMatch(
      /Cancele o convite/,
    )
  })

  it('recusa liberação repetida e e-mail que já criou casa', () => {
    expect(passEmailError('mae@teste.dev', { ...empty, passes: [pass({})] })).toBe(
      'Esse e-mail já está liberado.',
    )
    expect(
      passEmailError('mae@teste.dev', {
        ...empty,
        passes: [pass({ usedAt: '2026-12-02T10:00:00Z' })],
      }),
    ).toBe('Esse e-mail já criou uma casa.')
  })
})

describe('sortPasses', () => {
  it('pendentes primeiro, mais antigas no topo; usadas depois, mais recentes no topo', () => {
    const list = [
      pass({ id: 'usada-antiga', usedAt: '2026-12-02T10:00:00Z' }),
      pass({ id: 'pendente-nova', createdAt: '2026-12-05T10:00:00Z' }),
      pass({ id: 'usada-nova', usedAt: '2026-12-04T10:00:00Z' }),
      pass({ id: 'pendente-antiga', createdAt: '2026-12-03T10:00:00Z' }),
    ]
    expect(sortPasses(list).map((p) => p.id)).toEqual([
      'pendente-antiga',
      'pendente-nova',
      'usada-nova',
      'usada-antiga',
    ])
  })
})
