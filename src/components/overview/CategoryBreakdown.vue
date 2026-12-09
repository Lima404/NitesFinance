<script setup lang="ts">
import { computed } from 'vue'

import { formatCurrency, formatPercent } from '@/lib/format'
import { rankCategories } from '@/lib/reports'
import { useCategoriesStore } from '@/stores/categories'

const props = defineProps<{ rows: { category_id: string | null; total: number }[] }>()

const categories = useCategoriesStore()
const slices = computed(() => rankCategories(props.rows, (id) => categories.nameOf(id)))
</script>

<template>
  <section
    aria-labelledby="categories-title"
    class="flex flex-col gap-4 rounded-[1rem] border border-border bg-card p-5"
  >
    <div>
      <h2 id="categories-title" class="text-lg font-semibold">Para onde foi o dinheiro</h2>
      <p class="text-sm text-muted-foreground">Despesas do mês por categoria</p>
    </div>
    <p v-if="slices.length === 0" class="text-sm text-muted-foreground">
      Nenhuma despesa neste mês.
    </p>
    <ul v-else class="flex flex-col gap-4">
      <li v-for="slice in slices" :key="slice.id ?? 'sem-categoria'">
        <div class="flex items-baseline justify-between gap-3 text-sm">
          <span class="min-w-0 truncate">{{ slice.name }}</span>
          <span class="shrink-0 font-medium tabular-nums">
            {{ formatCurrency(slice.total) }}
            <span class="sr-only">, {{ formatPercent(slice.share) }} das despesas</span>
          </span>
        </div>
        <div class="mt-2 h-2 rounded-full bg-muted" aria-hidden="true">
          <div
            class="h-2 rounded-full bg-chart-2"
            :style="{ width: `${Math.max(slice.share * 100, 1)}%` }"
            :title="`${formatPercent(slice.share)} das despesas`"
          />
        </div>
      </li>
    </ul>
  </section>
</template>
