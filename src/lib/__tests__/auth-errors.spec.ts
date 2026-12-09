import { describe, expect, it } from 'vitest'

import { loginErrorMessage, readAuthErrorFromUrl } from '../auth-errors'

describe('readAuthErrorFromUrl', () => {
  it('lê o erro da query', () => {
    expect(
      readAuthErrorFromUrl(
        '?error=access_denied&error_description=Esse+e-mail+n%C3%A3o+foi+convidado',
        '',
      ),
    ).toBe('Esse e-mail não foi convidado')
  })

  it('lê o erro do hash e usa o código quando não há descrição', () => {
    expect(readAuthErrorFromUrl('', '#error=server_error')).toBe('server_error')
  })

  it('devolve null quando não há erro', () => {
    expect(readAuthErrorFromUrl('?code=abc', '')).toBeNull()
    expect(readAuthErrorFromUrl('', '')).toBeNull()
  })
})

describe('loginErrorMessage', () => {
  it('explica quando o e-mail não tem convite', () => {
    expect(loginErrorMessage('Esse e-mail não foi convidado para o NitesFinance.')).toContain(
      'não tem convite',
    )
  })

  it('usa uma mensagem geral para outros erros', () => {
    expect(loginErrorMessage('server_error')).toBe(
      'Não foi possível entrar com o Google. Tente de novo.',
    )
  })
})
