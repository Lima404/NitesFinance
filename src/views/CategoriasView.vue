<script setup lang="ts">
import { Pencil, Plus } from '@lucide/vue'
import { computed, reactive, ref } from 'vue'

import CategoryDialog from '@/components/categories/CategoryDialog.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CATEGORY_NAME_MAX,
  categoryNameError,
  cleanCategoryName,
  type CategoryKind,
} from '@/lib/categories'
import { addCategory, countCategoryUse } from '@/services/categories'
import { useCategoriesStore, type Category } from '@/stores/categories'
import { useHouseholdStore } from '@/stores/household'

const categories = useCategoriesStore()
const household = useHouseholdStore()

const loading = ref(true)
/** Quantas movimentações usam cada categoria. Se a contagem falhar, a tela segue sem ela. */
const useCounts = ref<Map<string, number> | null>(null)

async function load() {
  const householdId = household.current?.id
  if (!householdId) return
  loading.value = true
  await Promise.all([
    categories.load(),
    countCategoryUse(householdId)
      .then((counts) => (useCounts.value = counts))
      .catch(() => (useCounts.value = null)),
  ])
  loading.value = false
}
void load()

function retry() {
  void load()
}

const sections = computed(() =>
  (['expense', 'income'] as const).map((kind) => {
    const all = categories.items.filter((category) => category.kind === kind)
    return {
      kind,
      title: kind === 'expense' ? 'Despesas' : 'Receitas',
      active: all.filter((category) => !category.archived),
      archived: all.filter((category) => category.archived),
    }
  }),
)

function useLabel(category: Category): string {
  const count = useCounts.value?.get(category.id)
  if (count === undefined) return ''
  if (count === 0) return 'Nenhuma movimentação'
  return count === 1 ? '1 movimentação' : `${count} movimentações`
}

// ---------------------------------------------------------------------------
// Adicionar (campo no topo de cada lista)
// ---------------------------------------------------------------------------

const drafts = reactive<Record<CategoryKind, string>>({ expense: '', income: '' })
const addErrors = reactive<Record<CategoryKind, string>>({ expense: '', income: '' })
const adding = reactive<Record<CategoryKind, boolean>>({ expense: false, income: false })

async function add(kind: CategoryKind) {
  const householdId = household.current?.id
  if (!householdId || adding[kind]) return
  addErrors[kind] = categoryNameError(drafts[kind], kind, categories.items)
  if (addErrors[kind]) return
  adding[kind] = true
  try {
    const row = await addCategory(householdId, cleanCategoryName(drafts[kind]), kind)
    categories.upsert(row)
    useCounts.value?.set(row.id, 0)
    drafts[kind] = ''
  } catch (err) {
    addErrors[kind] =
      err instanceof Error && err.message === 'duplicate'
        ? 'Já existe uma categoria com esse nome.'
        : 'Não foi possível adicionar. Tente de novo.'
  } finally {
    adding[kind] = false
  }
}

// ---------------------------------------------------------------------------
// Editar
// ---------------------------------------------------------------------------

const dialogOpen = ref(false)
const editing = ref<Category | null>(null)

function openEdit(category: Category) {
  editing.value = category
  dialogOpen.value = true
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <p class="max-w-2xl text-sm text-muted-foreground">
      As categorias aparecem no lançamento, na importação, nas recorrentes e no orçamento. Arquivar
      tira a categoria dos formulários sem mexer nas movimentações que já usam ela.
    </p>

    <div v-if="categories.failed" role="alert" class="flex flex-col items-start gap-3 text-sm">
      <p class="text-destructive">Não foi possível carregar as categorias.</p>
      <Button variant="outline" @click="retry">Tentar de novo</Button>
    </div>
    <p v-else-if="loading && categories.items.length === 0" class="text-sm text-muted-foreground">
      Carregando…
    </p>

    <div v-else class="grid gap-8 lg:grid-cols-2">
      <section
        v-for="section in sections"
        :key="section.kind"
        :aria-labelledby="`categories-${section.kind}`"
        class="flex flex-col gap-3"
      >
        <h2 :id="`categories-${section.kind}`" class="text-sm font-medium text-muted-foreground">
          {{ section.title }} ({{ section.active.length }})
        </h2>

        <form class="flex flex-col gap-2" novalidate @submit.prevent="add(section.kind)">
          <label :for="`new-${section.kind}`" class="sr-only">
            Nova categoria de {{ section.kind === 'expense' ? 'despesa' : 'receita' }}
          </label>
          <div class="flex gap-2">
            <Input
              :id="`new-${section.kind}`"
              v-model="drafts[section.kind]"
              :maxlength="CATEGORY_NAME_MAX"
              autocomplete="off"
              :placeholder="section.kind === 'expense' ? 'Ex: Pets' : 'Ex: Freela'"
              class="min-w-0 flex-1"
              :aria-invalid="addErrors[section.kind] ? true : undefined"
              :aria-describedby="addErrors[section.kind] ? `new-${section.kind}-error` : undefined"
              @input="addErrors[section.kind] = ''"
            />
            <Button type="submit" :disabled="adding[section.kind]">
              <Plus class="size-4" aria-hidden="true" />
              Adicionar
            </Button>
          </div>
          <p
            v-if="addErrors[section.kind]"
            :id="`new-${section.kind}-error`"
            class="text-sm text-destructive"
          >
            {{ addErrors[section.kind] }}
          </p>
        </form>

        <p
          v-if="section.active.length === 0"
          class="rounded-[1rem] border border-dashed border-input bg-card px-4 py-5 text-center text-sm text-muted-foreground"
        >
          Nenhuma categoria em uso.
        </p>
        <ul
          v-else
          class="divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card"
        >
          <li
            v-for="category in section.active"
            :key="category.id"
            class="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4"
          >
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="truncate text-sm font-medium">{{ category.name }}</span>
              <span v-if="useLabel(category)" class="text-xs text-muted-foreground">
                {{ useLabel(category) }}
              </span>
            </span>
            <Button
              variant="ghost"
              size="icon"
              class="shrink-0 text-muted-foreground"
              :aria-label="`Editar ${category.name}`"
              @click="openEdit(category)"
            >
              <Pencil class="size-4" aria-hidden="true" />
            </Button>
          </li>
        </ul>

        <details v-if="section.archived.length > 0" class="group">
          <summary
            class="cursor-pointer rounded-lg py-2 text-sm text-muted-foreground hover:text-foreground"
          >
            Arquivadas ({{ section.archived.length }})
          </summary>
          <ul
            class="mt-2 divide-y divide-border overflow-hidden rounded-[1rem] border border-border bg-card"
          >
            <li
              v-for="category in section.archived"
              :key="category.id"
              class="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4"
            >
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate text-sm text-muted-foreground">{{ category.name }}</span>
                <span v-if="useLabel(category)" class="text-xs text-muted-foreground">
                  {{ useLabel(category) }}
                </span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                class="shrink-0 text-muted-foreground"
                :aria-label="`Editar ${category.name}`"
                @click="openEdit(category)"
              >
                <Pencil class="size-4" aria-hidden="true" />
              </Button>
            </li>
          </ul>
        </details>
      </section>
    </div>

    <CategoryDialog
      v-model:open="dialogOpen"
      :category="editing"
      :use-count="editing ? (useCounts?.get(editing.id) ?? null) : null"
    />
  </div>
</template>
