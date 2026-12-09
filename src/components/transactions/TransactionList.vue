<script setup lang="ts">
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from '@lucide/vue'

import { formatDayHeading } from '@/lib/dates'
import { formatSignedAmount, type Transaction } from '@/lib/transactions'
import { useCategoriesStore } from '@/stores/categories'

defineProps<{ groups: { date: string; items: Transaction[] }[] }>()
const emit = defineEmits<{ select: [transaction: Transaction] }>()

const categories = useCategoriesStore()

const icons = { income: ArrowDownLeft, expense: ArrowUpRight, transfer: ArrowLeftRight }
</script>

<template>
  <div class="flex flex-col gap-6">
    <section v-for="group in groups" :key="group.date" :aria-label="formatDayHeading(group.date)">
      <h2 class="text-sm font-medium text-muted-foreground" aria-hidden="true">
        {{ formatDayHeading(group.date) }}
      </h2>
      <ul
        class="mt-2 divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card"
      >
        <li v-for="transaction in group.items" :key="transaction.id">
          <button
            type="button"
            class="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
            @click="emit('select', transaction)"
          >
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-full"
              :class="
                transaction.kind === 'income'
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-muted text-muted-foreground'
              "
              aria-hidden="true"
            >
              <component :is="icons[transaction.kind]" class="size-5" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{{ transaction.description }}</span>
              <span class="block truncate text-xs text-muted-foreground">
                {{
                  transaction.kind === 'transfer'
                    ? 'Transferência'
                    : (categories.nameOf(transaction.category_id) ?? 'Sem categoria')
                }}
                <template v-if="transaction.recurring_id"> · Todo mês</template>
                <template v-if="transaction.source === 'import'"> · Extrato</template>
              </span>
            </span>
            <span
              class="shrink-0 text-sm font-semibold tabular-nums"
              :class="{
                'text-primary': transaction.kind === 'income',
                'text-muted-foreground': transaction.kind === 'transfer',
              }"
            >
              {{ formatSignedAmount(transaction.kind, transaction.amount) }}
            </span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>
