<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'

import { currentMonth, formatMonth } from '@/lib/dates'
import { formatBalance } from '@/lib/transactions'
import { formatCurrency, formatPercent } from '@/lib/format'
import { compareWithPrevious, type Change, type MonthPoint } from '@/lib/reports'

const EvolutionChart = defineAsyncComponent(() => import('./EvolutionChart.vue'))

const props = defineProps<{ points: MonthPoint[]; month: string }>()

const comparison = computed(() => compareWithPrevious(props.points))
const previousName = computed(() =>
  comparison.value ? formatMonth(comparison.value.previousMonth).split(' ')[0]!.toLowerCase() : '',
)
const inProgress = computed(() => props.month === currentMonth())

function describe(change: Change): string {
  if (change.diff === 0) return 'igual'
  const sign = change.diff > 0 ? '+' : '−'
  const value = `${sign}${formatCurrency(Math.abs(change.diff))}`
  return change.ratio === null
    ? value
    : `${value} (${sign}${formatPercent(Math.abs(change.ratio))})`
}

function balance(point: MonthPoint): number {
  return (Math.round(point.income * 100) - Math.round(point.expense * 100)) / 100
}
</script>

<template>
  <section
    aria-labelledby="evolution-title"
    class="flex flex-col gap-4 rounded-[1rem] border border-border bg-card p-5"
  >
    <div>
      <h2 id="evolution-title" class="text-lg font-semibold">Mês a mês</h2>
      <p class="text-sm text-muted-foreground">Receitas e despesas dos últimos 6 meses</p>
    </div>

    <div class="-mx-2 min-h-[260px]" aria-hidden="true">
      <EvolutionChart :points="points" />
    </div>

    <dl v-if="comparison" class="grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
      <div class="col-span-2 text-muted-foreground">
        Comparado a {{ previousName
        }}<template v-if="inProgress"> (o mês atual ainda está em andamento)</template>
      </div>
      <div>
        <dt class="text-muted-foreground">Despesas</dt>
        <dd class="font-medium tabular-nums">{{ describe(comparison.expense) }}</dd>
      </div>
      <div>
        <dt class="text-muted-foreground">Receitas</dt>
        <dd class="font-medium tabular-nums">{{ describe(comparison.income) }}</dd>
      </div>
    </dl>

    <details class="text-sm">
      <summary
        class="flex min-h-11 cursor-pointer items-center text-muted-foreground hover:text-foreground"
      >
        Ver os valores em tabela
      </summary>
      <div class="overflow-x-auto">
        <table class="w-full text-left tabular-nums">
          <thead class="text-muted-foreground">
            <tr>
              <th scope="col" class="py-2 pr-3 font-medium">Mês</th>
              <th scope="col" class="py-2 pr-3 text-right font-medium">Receitas</th>
              <th scope="col" class="py-2 pr-3 text-right font-medium">Despesas</th>
              <th scope="col" class="py-2 text-right font-medium">Saldo</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border border-t border-border">
            <tr v-for="point in [...points].reverse()" :key="point.month">
              <th scope="row" class="py-2 pr-3 font-normal">{{ formatMonth(point.month) }}</th>
              <td class="py-2 pr-3 text-right">{{ formatCurrency(point.income) }}</td>
              <td class="py-2 pr-3 text-right">{{ formatCurrency(point.expense) }}</td>
              <td class="py-2 text-right">{{ formatBalance(balance(point)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </section>
</template>
