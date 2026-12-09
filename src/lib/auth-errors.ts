/**
 * Erro devolvido pelo Supabase na URL quando o login não dá certo
 * (ex: "?error=access_denied&error_description=..."), na query ou no hash.
 * Devolve a descrição (ou o código), ou null se não houver erro.
 */
export function readAuthErrorFromUrl(search: string, hash: string): string | null {
  for (const part of [search, hash]) {
    const params = new URLSearchParams(part.replace(/^[?#]/, ''))
    if (params.has('error') || params.has('error_description')) {
      return params.get('error_description') || params.get('error') || ''
    }
  }
  return null
}

/** Texto mostrado na tela de login para um erro vindo do Supabase. */
export function loginErrorMessage(description: string): string {
  if (/convidad/i.test(description)) {
    return 'Esse e-mail não tem convite para o NitesFinance. Entre com a conta Google que recebeu o convite.'
  }
  return 'Não foi possível entrar com o Google. Tente de novo.'
}
