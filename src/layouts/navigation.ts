import {
  ArrowLeftRight,
  House,
  LayoutDashboard,
  Repeat,
  Settings,
  ShoppingCart,
  Tags,
  Upload,
  Wallet,
} from '@lucide/vue'
import type { Component } from 'vue'

export interface NavItem {
  name: string
  label: string
  shortLabel: string
  icon: Component
  /** false = não vira ícone no topo do celular (fica só no menu da conta). */
  mobileHeader?: boolean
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
 * ícone no topo (celular). As com `mobileHeader: false` ficam no menu da conta.
 */
export const secondaryNavItems: NavItem[] = [
  { name: 'recorrentes', label: 'Despesas recorrentes', shortLabel: 'Recorrentes', icon: Repeat },
  { name: 'categorias', label: 'Categorias', shortLabel: 'Categorias', icon: Tags, mobileHeader: false },
  { name: 'importar', label: 'Importar extrato', shortLabel: 'Importar', icon: Upload },
  { name: 'configuracoes', label: 'Configurações', shortLabel: 'Configurações', icon: Settings },
]
