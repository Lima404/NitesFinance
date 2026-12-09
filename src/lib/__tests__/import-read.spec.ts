import { describe, expect, it } from 'vitest'

import { csvRowsToParsed, readStatementText } from '../import'
import { decodeBytes } from '../import/text'
import { parseSignedAmount, parseStatementDate } from '../import/values'

describe('parseSignedAmount', () => {
  it('lê valores com sinal em vários formatos', () => {
    expect(parseSignedAmount('-45.90')).toBe(-45.9)
    expect(parseSignedAmount('-45,90')).toBe(-45.9)
    expect(parseSignedAmount('1.234,56')).toBe(1234.56)
    expect(parseSignedAmount('1,234.56')).toBe(1234.56)
    expect(parseSignedAmount('R$ -12,00')).toBe(-12)
    expect(parseSignedAmount('(45,90)')).toBe(-45.9)
    expect(parseSignedAmount('45,90 D')).toBe(-45.9)
    expect(parseSignedAmount('45,90 C')).toBe(45.9)
    expect(parseSignedAmount('3400')).toBe(3400)
  })

  it('devolve null quando não é valor', () => {
    expect(parseSignedAmount('')).toBeNull()
    expect(parseSignedAmount('abc')).toBeNull()
    expect(parseSignedAmount('1,2,3')).toBeNull()
  })
})

describe('parseStatementDate', () => {
  it('aceita os formatos comuns dos bancos', () => {
    expect(parseStatementDate('05/12/2026')).toBe('2026-12-05')
    expect(parseStatementDate('5/12/26')).toBe('2026-12-05')
    expect(parseStatementDate('2026-12-05')).toBe('2026-12-05')
    expect(parseStatementDate('05-12-2026 10:30')).toBe('2026-12-05')
  })

  it('recusa datas que não existem', () => {
    expect(parseStatementDate('31/02/2026')).toBeNull()
    expect(parseStatementDate('ontem')).toBeNull()
  })
})

describe('decodeBytes', () => {
  it('lê UTF-8 e cai pra Latin-1 quando precisa', () => {
    expect(decodeBytes(new TextEncoder().encode('﻿Descrição'))).toBe('Descrição')
    // "Descrição" em Latin-1: ç = 0xE7, ã = 0xE3
    const latin1 = new Uint8Array([68, 101, 115, 99, 114, 105, 0xe7, 0xe3, 111])
    expect(decodeBytes(latin1)).toBe('Descrição')
  })
})

describe('CSV da conta do Nubank', () => {
  const text = [
    'Data,Valor,Identificador,Descrição',
    '01/12/2026,-45.90,aaaa-1111,Compra no débito - Padaria Exemplo',
    '05/12/2026,3400.00,bbbb-2222,Transferência recebida pelo Pix - Empresa Exemplo',
    '10/12/2026,-1200.00,cccc-3333,Pagamento de fatura',
  ].join('\n')

  it('reconhece o layout e as colunas', () => {
    const file = readStatementText('nubank.csv', text)
    expect(file.format).toBe('csv')
    expect(file.profile).toBe('nubank-conta')
    expect(file.isCreditCard).toBe(false)
    const rows = csvRowsToParsed(file.csv!.rows, file.csv!.mapping)
    expect(rows[0]).toEqual({
      date: '2026-12-01',
      amount: -45.9,
      description: 'Compra no débito - Padaria Exemplo',
      externalId: 'aaaa-1111',
    })
    expect(rows).toHaveLength(3)
  })
})

describe('CSV da fatura do Nubank', () => {
  it('reconhece como cartão', () => {
    const text =
      'date,title,amount\n2026-11-28,Uber *Trip,23.45\n2026-11-30,Pagamento recebido,-500.00'
    const file = readStatementText('fatura.csv', text)
    expect(file.profile).toBe('nubank-cartao')
    expect(file.isCreditCard).toBe(true)
    const rows = csvRowsToParsed(file.csv!.rows, file.csv!.mapping)
    expect(rows.map((row) => row.amount)).toEqual([23.45, -500])
    expect(rows[0]?.externalId).toBeNull()
  })
})

describe('CSV genérico', () => {
  it('pula o título, usa ponto e vírgula e colunas de crédito e débito', () => {
    const text = [
      'Extrato de conta corrente',
      'Período: 01/12/2026 a 31/12/2026',
      '',
      'Data Lançamento;Histórico;Crédito (R$);Débito (R$);Saldo (R$)',
      '02/12/2026;SUPERMERCADO EXEMPLO;;152,30;1.000,00',
      '03/12/2026;SALARIO;5.000,00;;6.000,00',
    ].join('\n')
    const file = readStatementText('extrato.csv', text)
    expect(file.csv!.headers[0]).toBe('Data Lançamento')
    expect(file.csv!.mapping).toMatchObject({ date: 0, description: 1, credit: 2, debit: 3 })
    const rows = csvRowsToParsed(file.csv!.rows, file.csv!.mapping)
    expect(rows.map((row) => [row.date, row.amount, row.description])).toEqual([
      ['2026-12-02', -152.3, 'SUPERMERCADO EXEMPLO'],
      ['2026-12-03', 5000, 'SALARIO'],
    ])
  })
})

describe('CSV com cabeçalho desconhecido', () => {
  it('acha as linhas de movimentação e adivinha as colunas pelo conteúdo', () => {
    const text = [
      'Extrato de conta corrente',
      'Agência 0000 Conta 00000-0',
      '',
      'Quando;Histórico;Movimento;Saldo',
      '01/12/2026;PIX RECEBIDO FULANO;1.500,00;1.500,00',
      '02/12/2026;CONTA DE LUZ EXEMPLO;-210,45;1.289,55',
      '03/12/2026;MERCADO EXEMPLO;-1.010,00;279,55',
    ].join('\n')
    const file = readStatementText('extrato.csv', text)
    expect(file.csv?.headers).toEqual(['Quando', 'Histórico', 'Movimento', 'Saldo'])
    expect(file.csv?.mapping).toMatchObject({ date: 0, description: 1, amount: 2 })
    const rows = csvRowsToParsed(file.csv!.rows, file.csv!.mapping)
    expect(rows[1]).toMatchObject({ date: '2026-12-02', amount: -210.45 })
    expect(rows[2]).toMatchObject({ amount: -1010, description: 'MERCADO EXEMPLO' })
  })

  it('sem cabeçalho, dá nomes genéricos às colunas', () => {
    const file = readStatementText('x.csv', '05/12/2026,Padaria,-12.50\n06/12/2026,Mercado,-80.00')
    expect(file.csv?.headers).toEqual(['Coluna 1', 'Coluna 2', 'Coluna 3'])
    expect(file.csv?.rows).toHaveLength(2)
    expect(file.csv?.mapping).toMatchObject({ date: 0, description: 1, amount: 2 })
  })
})

describe('OFX', () => {
  it('lê as transações de uma fatura de cartão', () => {
    const text = `OFXHEADER:100
<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS>
<BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261203000000[-3:BRT]<TRNAMT>-89.90<FITID>abc123<MEMO>NETFLIX.COM</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261210<TRNAMT>500.00<FITID>def456<NAME>Pagamento recebido</STMTTRN>
</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`
    const file = readStatementText('fatura.ofx', text)
    expect(file.format).toBe('ofx')
    expect(file.isCreditCard).toBe(true)
    expect(file.ofxRows).toEqual([
      { date: '2026-12-03', amount: -89.9, description: 'NETFLIX.COM', externalId: 'abc123' },
      { date: '2026-12-10', amount: 500, description: 'Pagamento recebido', externalId: 'def456' },
    ])
  })
})
