<script setup lang="ts">
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatCurrency, formatDate } from '@/lib/format'
import type { ReviewItem } from '@/lib/import/review'
import { formatSignedAmount, KIND_LABELS, type TransactionKind } from '@/lib/transactions'
import { useCategoriesStore } from '@/stores/categories'

defineProps<{ items: ReviewItem[] }>()
const emit = defineEmits<{ change: [key: string, patch: Partial<ReviewItem>] }>()

const categories = useCategoriesStore()
const kinds: TransactionKind[] = ['expense', 'income', 'transfer']

const statusLabels: Partial<Record<ReviewItem['status'], string>> = {
  imported: 'Já importada',
  similar: 'Parece já lançada',
}

function changeKind(item: ReviewItem, value: string) {
  const kind = value as TransactionKind
  // Categoria de despesa não vale pra receita (e transferência não tem categoria).
  const stillValid =
    kind !== 'transfer' &&
    categories.forKind(kind).some((category) => category.id === item.categoryId)
  emit('change', item.key, { kind, categoryId: stillValid ? item.categoryId : null })
}

function amountLabel(item: ReviewItem): string {
  if (item.status === 'invalid' || item.amount === 0) return '—'
  if (item.status === 'ignored') return formatCurrency(item.amount)
  return formatSignedAmount(item.kind, item.amount)
}

function editable(item: ReviewItem) {
  return item.status === 'new' || item.status === 'similar'
}
</script>

<template>
  <ul class="divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card">
    <li
      v-for="item in items"
      :key="item.key"
      class="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[auto_6rem_1fr_9rem_11rem_6.5rem_8rem]"
      :class="{ 'bg-muted/50': !editable(item) }"
    >
      <input
        type="checkbox"
        class="size-5 accent-primary md:row-auto"
        :checked="item.include"
        :disabled="!editable(item)"
        :aria-label="`Importar ${item.description}`"
        @change="emit('change', item.key, { include: ($event.target as HTMLInputElement).checked })"
      />
      <span class="hidden text-sm text-muted-foreground tabular-nums md:block">
        {{ item.date ? formatDate(item.date) : '—' }}
      </span>
      <div class="min-w-0">
        <p class="truncate text-sm font-medium" :title="item.description">{{ item.description }}</p>
        <p class="text-xs text-muted-foreground">
          <span class="md:hidden">{{ item.date ? formatDate(item.date) : '' }}</span>
          <template v-if="item.reason">
            <span class="md:hidden"> · </span>{{ item.reason }}
          </template>
          <template v-else-if="statusLabels[item.status]">
            <span class="md:hidden"> · </span>
            <span class="font-medium text-foreground">{{ statusLabels[item.status] }}</span>
            <template v-if="item.status === 'similar'">
              (mesma data e valor de um lançamento)</template
            >
          </template>
        </p>
      </div>
      <span
        class="text-right text-sm font-semibold tabular-nums md:order-last"
        :class="{
          'text-primary': item.kind === 'income' && editable(item),
          'text-muted-foreground': item.kind === 'transfer' || !editable(item),
        }"
      >
        {{ amountLabel(item) }}
      </span>

      <template v-if="editable(item)">
        <NativeSelect
          :model-value="item.kind"
          class="col-span-3 w-full md:col-span-1"
          :aria-label="`Tipo de ${item.description}`"
          @update:model-value="changeKind(item, String($event))"
        >
          <NativeSelectOption v-for="kind in kinds" :key="kind" :value="kind">
            {{ KIND_LABELS[kind] }}
          </NativeSelectOption>
        </NativeSelect>
        <NativeSelect
          v-if="item.kind !== 'transfer'"
          :model-value="item.categoryId ?? ''"
          class="col-span-3 w-full md:col-span-1"
          :aria-label="`Categoria de ${item.description}`"
          @update:model-value="emit('change', item.key, { categoryId: String($event) || null })"
        >
          <NativeSelectOption value="">Sem categoria</NativeSelectOption>
          <NativeSelectOption
            v-for="category in categories.forKind(item.kind)"
            :key="category.id"
            :value="category.id"
          >
            {{ category.name }}
          </NativeSelectOption>
        </NativeSelect>
        <span v-else class="hidden text-xs text-muted-foreground md:block">Fora dos totais</span>
        <label
          v-if="item.kind !== 'transfer'"
          class="col-span-3 flex min-h-11 cursor-pointer items-center gap-2 text-sm md:col-span-1"
        >
          <input
            type="checkbox"
            class="size-5 shrink-0 accent-primary"
            :checked="item.recurring"
            :aria-label="`Repete todo mês: ${item.description}`"
            @change="
              emit('change', item.key, { recurring: ($event.target as HTMLInputElement).checked })
            "
          />
          <span aria-hidden="true">
            <span class="md:hidden">Repete todo mês</span>
            <span class="hidden md:inline">Todo mês</span>
          </span>
        </label>
        <span v-else class="hidden md:block" />
      </template>
      <template v-else>
        <span class="hidden md:block" />
        <span class="hidden md:block" />
        <span class="hidden md:block" />
      </template>
    </li>
  </ul>
</template>
