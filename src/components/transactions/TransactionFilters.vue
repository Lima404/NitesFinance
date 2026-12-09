<script setup lang="ts">
import { ListFilter, X } from '@lucide/vue'
import { PopoverClose } from 'reka-ui'
import { computed, ref, watch } from 'vue'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { normalizeText } from '@/lib/import/text'
import {
  NONE,
  NOT_RECURRING,
  RECURRING,
  cloneFilters,
  countActiveFilters,
  emptyFilters,
  type FilterKey,
  type TransactionFilters,
} from '@/lib/transactionFilters'
import { KIND_LABELS, type Transaction, type TransactionKind } from '@/lib/transactions'
import { useAccountsStore } from '@/stores/accounts'
import { useCategoriesStore } from '@/stores/categories'

/**
 * Botão "Filtros" com painel de seções (Tipo, Categoria, Conta, Origem, Repetição), no formato do
 * filtro do Mileto: seções à esquerda, opções à direita, e só vale depois de "Aplicar filtros".
 */
const filters = defineModel<TransactionFilters>({ required: true })
const props = defineProps<{
  /** Movimentações do mês: mostram categorias arquivadas e origens que só aparecem nelas. */
  items: Transaction[]
}>()

interface Option {
  value: string
  label: string
  /** Subtítulo do grupo (Despesa, Receita) dentro da seção. */
  group?: string
}
interface Section {
  key: FilterKey
  label: string
  options: Option[]
}

/** A partir de quantas opções a seção ganha a busca. */
const SEARCH_FROM = 7

const categories = useCategoriesStore()
const accounts = useAccountsStore()
void categories.load()
void accounts.load()

const open = ref(false)
const draft = ref<TransactionFilters>(emptyFilters())
const activeKey = ref<FilterKey>('kinds')
const search = ref('')

const activeCount = computed(() => countActiveFilters(filters.value))
const draftCount = computed(() => countActiveFilters(draft.value))

const sections = computed<Section[]>(() => {
  const usedCategories = new Set(props.items.map((item) => item.category_id))
  const categoryOptions: Option[] = [{ value: NONE, label: 'Sem categoria' }]
  for (const kind of ['expense', 'income'] as const) {
    for (const category of categories.items) {
      if (category.kind !== kind) continue
      if (category.archived && !usedCategories.has(category.id)) continue
      categoryOptions.push({ value: category.id, label: category.name, group: KIND_LABELS[kind] })
    }
  }

  const sourceOptions: Option[] = [
    { value: 'manual', label: 'Lançada à mão' },
    { value: 'import', label: 'Extrato' },
  ]
  if (props.items.some((item) => item.source === 'recurring')) {
    sourceOptions.push({ value: 'recurring', label: 'Recorrente' })
  }

  const list: Section[] = [
    {
      key: 'kinds',
      label: 'Tipo',
      options: (['expense', 'income', 'transfer'] as TransactionKind[]).map((kind) => ({
        value: kind,
        label: KIND_LABELS[kind],
      })),
    },
    { key: 'categories', label: 'Categoria', options: categoryOptions },
  ]
  if (accounts.items.length > 0) {
    list.push({
      key: 'accounts',
      label: 'Conta',
      options: [
        ...accounts.items.map((account) => ({ value: account.id, label: account.name })),
        { value: NONE, label: 'Sem conta' },
      ],
    })
  }
  list.push({ key: 'sources', label: 'Origem', options: sourceOptions })
  list.push({
    key: 'recurring',
    label: 'Repetição',
    options: [
      { value: RECURRING, label: 'Repete todo mês' },
      { value: NOT_RECURRING, label: 'Não repete' },
    ],
  })
  return list
})

const activeSection = computed(
  () => sections.value.find((section) => section.key === activeKey.value) ?? sections.value[0]!,
)
const showSearch = computed(() => activeSection.value.options.length >= SEARCH_FROM)

/** Opções visíveis, em blocos com o subtítulo do grupo (quando há). */
const visibleBlocks = computed(() => {
  const term = normalizeText(search.value)
  const blocks: { group?: string; options: Option[] }[] = []
  for (const option of activeSection.value.options) {
    if (term && !normalizeText(option.label).includes(term)) continue
    const last = blocks[blocks.length - 1]
    if (last && last.group === option.group) last.options.push(option)
    else blocks.push({ group: option.group, options: [option] })
  }
  return blocks
})

// Ao abrir, o rascunho parte do que está aplicado; fechar sem aplicar descarta as mudanças.
watch(open, (isOpen) => {
  if (!isOpen) return
  draft.value = cloneFilters(filters.value)
  search.value = ''
})

function selectSection(key: FilterKey) {
  activeKey.value = key
  search.value = ''
}

function isChecked(key: FilterKey, value: string): boolean {
  return (draft.value[key] as string[]).includes(value)
}

function toggle(key: FilterKey, value: string) {
  const current = draft.value[key] as string[]
  const next = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value]
  draft.value = { ...draft.value, [key]: next }
}

function apply() {
  filters.value = cloneFilters(draft.value)
  open.value = false
}

function clear() {
  filters.value = emptyFilters()
  open.value = false
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button variant="outline">
        <ListFilter aria-hidden="true" />
        Filtros
        <span v-if="activeCount" class="-ml-1 tabular-nums">({{ activeCount }})</span>
      </Button>
    </PopoverTrigger>
    <PopoverContent
      align="end"
      :side-offset="8"
      :collision-padding="16"
      aria-label="Filtros"
      class="w-[min(30rem,calc(100vw-2rem))] gap-0 overflow-hidden rounded-[1rem] p-0"
    >
      <div class="flex items-center justify-between gap-2 py-1 pr-1 pl-4">
        <p class="font-semibold">
          Filtros
          <span v-if="draftCount" class="font-normal text-muted-foreground tabular-nums"
            >({{ draftCount }})</span
          >
        </p>
        <PopoverClose as-child>
          <Button variant="ghost" size="icon" aria-label="Fechar">
            <X aria-hidden="true" />
          </Button>
        </PopoverClose>
      </div>

      <div
        class="grid h-72 grid-cols-[8.5rem_minmax(0,1fr)] border-t border-border sm:grid-cols-[10.5rem_minmax(0,1fr)]"
      >
        <ul class="overflow-y-auto border-r border-border py-1" aria-label="Seções do filtro">
          <li v-for="section in sections" :key="section.key">
            <button
              type="button"
              class="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              :class="
                section.key === activeSection.key
                  ? 'bg-accent font-semibold text-accent-foreground'
                  : 'hover:bg-muted'
              "
              :aria-current="section.key === activeSection.key ? 'true' : undefined"
              @click="selectSection(section.key)"
            >
              <span class="min-w-0 flex-1 truncate">{{ section.label }}</span>
              <span
                v-if="draft[section.key].length"
                class="shrink-0 text-xs text-muted-foreground tabular-nums"
                :aria-label="`${draft[section.key].length} marcadas`"
                >{{ draft[section.key].length }}</span
              >
            </button>
          </li>
        </ul>

        <div class="flex min-h-0 min-w-0 flex-col" role="group" :aria-label="activeSection.label">
          <div v-if="showSearch" class="border-b border-border p-2">
            <Input
              v-model="search"
              type="search"
              placeholder="Pesquisar"
              :aria-label="`Pesquisar em ${activeSection.label}`"
              class="h-9"
            />
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto py-1">
            <template v-for="block in visibleBlocks" :key="block.group ?? 'sem-grupo'">
              <p
                v-if="block.group"
                class="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground"
                aria-hidden="true"
              >
                {{ block.group }}
              </p>
              <label
                v-for="option in block.options"
                :key="option.value"
                class="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-muted"
              >
                <input
                  type="checkbox"
                  class="size-4 shrink-0 accent-primary"
                  :checked="isChecked(activeSection.key, option.value)"
                  :aria-label="block.group ? `${option.label} (${block.group})` : undefined"
                  @change="toggle(activeSection.key, option.value)"
                />
                <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
              </label>
            </template>
            <p v-if="visibleBlocks.length === 0" class="px-4 py-3 text-muted-foreground">
              Nenhuma opção encontrada.
            </p>
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2 border-t border-border p-3">
        <Button variant="outline" @click="clear">Limpar filtros</Button>
        <Button @click="apply">Aplicar filtros</Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
