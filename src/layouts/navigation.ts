import {
  ArrowLeftRight,
  House,
  LayoutDashboard,
  Repeat,
  Settings,
  ShoppingCart,
  Upload,
  Wallet,
} from '@lucide/vue'
import type { Component } from 'vue'

export interface NavItem {
  name: string
  label: string
  shortLabel: string
  icon: Component
}

/** Telas do dia a dia: menu lateral (computador) e barra de baixo (celular). */
export const navItems: NavItem[] = [
  { name: 'dashboard', label: 'Visão geral', shortLabel: 'Início', icon: LayoutDashboard },
  { name: 'orcamento', label: 'Orçamento', shortLabel: 'Orçamento', icon: Wallet },
  {
    name: 'movimentacoes',
    label: 'Movimentações',
    shortLabel: 'Movimentações',
    icon: ArrowLeftRight,
  },
  { name: 'feira', label: 'Feira', shortLabel: 'Feira', icon: ShoppingCart },
  { name: 'casa', label: 'Casa', shortLabel: 'Casa', icon: House },
]

/**
 * Telas de ajuste, usadas de vez em quando: rodapé do menu lateral (computador) e
 * botão no topo + menu da conta (celular).
 */
export const secondaryNavItems: NavItem[] = [
  { name: 'recorrentes', label: 'Despesas recorrentes', shortLabel: 'Recorrentes', icon: Repeat },
  { name: 'importar', label: 'Importar extrato', shortLabel: 'Importar', icon: Upload },
  { name: 'configuracoes', label: 'Configurações', shortLabel: 'Configurações', icon: Settings },
]
