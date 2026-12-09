import { describe, expect, it } from 'vitest'

import { formatAmountInput, maskAmountInput, parseAmount, toCents } from '../money'

describe('parseAmount', () => {
  it('lê valores no padrão brasileiro', () => {
    expect(parseAmount('45')).toBe(45)
    expect(parseAmount('45,9')).toBe(45.9)
    expect(parseAmount('1.234,56')).toBe(1234.56)
    expect(parseAmount('R$ 1.234,56')).toBe(1234.56)
    expect(parseAmount('R$ 12,00')).toBe(12)
    expect(parseAmount(',50')).toBe(0.5)
  })

  it('aceita ponto como decimal quando não há vírgula', () => {
    expect(parseAmount('1234.56')).toBe(1234.56)
    expect(parseAmount('45.9')).toBe(45.9)
  })

  it('entende ponto como milhar quando há mais de duas casas depois dele', () => {
    expect(parseAmount('1.234')).toBe(1234)
    expect(parseAmount('1.234.567')).toBe(1234567)
  })

  it('recusa valores inválidos, zero e negativos', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('0,00')).toBeNull()
    expect(parseAmount('-10')).toBeNull()
    expect(parseAmount('1,2,3')).toBeNull()
    expect(parseAmount('10,999')).toBeNull()
    expect(parseAmount('1000000000000')).toBeNull()
  })
})

describe('formatAmountInput', () => {
  it('formata pra edição, sem o R$', () => {
    expect(formatAmountInput(1234.5)).toBe('1.234,50')
    expect(formatAmountInput(45)).toBe('45,00')
  })
})

describe('toCents', () => {
  it('evita erro de arredondamento', () => {
    expect(toCents(0.1) + toCents(0.2)).toBe(30)
    expect(toCents(412.35)).toBe(41235)
  })
})

describe('maskAmountInput', () => {
  it('trata os dois últimos dígitos como centavos', () => {
    expect(maskAmountInput('5')).toBe('0,05')
    expect(maskAmountInput('45')).toBe('0,45')
    expect(maskAmountInput('4590')).toBe('45,90')
    expect(maskAmountInput('123456')).toBe('1.234,56')
    expect(maskAmountInput('100000000')).toBe('1.000.000,00')
  })

  it('continua a partir do valor já formatado', () => {
    expect(maskAmountInput('45,907')).toBe('459,07')
    expect(maskAmountInput('1.234,5')).toBe('123,45')
    expect(maskAmountInput(formatAmountInput(1234.5))).toBe('1.234,50')
  })

  it('ignora o que não é número e zeros à esquerda', () => {
    expect(maskAmountInput('12,34a')).toBe('12,34')
    expect(maskAmountInput('R$ 0,05')).toBe('0,05')
    expect(maskAmountInput('0')).toBe('')
    expect(maskAmountInput('0,00')).toBe('')
    expect(maskAmountInput('')).toBe('')
  })

  it('para no maior valor que o banco guarda', () => {
    expect(maskAmountInput('9999999999999999')).toBe('999.999.999.999,99')
    expect(parseAmount(maskAmountInput('9999999999999999'))).toBe(999_999_999_999.99)
  })

  it('sempre gera um texto que o parseAmount lê', () => {
    expect(parseAmount(maskAmountInput('4590'))).toBe(45.9)
    expect(parseAmount(maskAmountInput('5'))).toBe(0.05)
  })
})
