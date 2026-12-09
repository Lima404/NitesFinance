<script setup lang="ts">
import { formatCurrency } from '@/lib/format'
import { formatBalance, type MonthTotals } from '@/lib/transactions'

defineProps<{ totals: MonthTotals; loading?: boolean }>()
</script>

<template>
  <div
    class="grid grid-cols-2 rounded-[1rem] border border-border bg-card sm:grid-cols-3"
    :aria-busy="loading || undefined"
  >
    <div class="p-5">
      <p class="text-sm text-muted-foreground">Receitas</p>
      <p class="mt-1 text-xl font-semibold text-primary tabular-nums">
        {{ loading ? '…' : formatCurrency(totals.income) }}
      </p>
    </div>
    <div class="border-l border-border p-5">
      <p class="text-sm text-muted-foreground">Despesas</p>
      <p class="mt-1 text-xl font-semibold tabular-nums">
        {{ loading ? '…' : formatCurrency(totals.expense) }}
      </p>
    </div>
    <div
      class="col-span-2 order-first border-b border-border p-5 sm:order-none sm:col-span-1 sm:border-b-0 sm:border-l"
    >
      <p class="text-sm text-muted-foreground">Saldo do mês</p>
      <p class="mt-1 text-2xl font-bold tabular-nums sm:text-xl sm:font-semibold">
        {{ loading ? '…' : formatBalance(totals.balance) }}
      </p>
    </div>
  </div>
</template>
