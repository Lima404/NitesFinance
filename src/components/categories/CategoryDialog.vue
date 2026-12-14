<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CATEGORY_NAME_MAX, categoryNameError, cleanCategoryName } from '@/lib/categories'
import { isRuleCategory } from '@/lib/import/rules'
import { deleteCategory, updateCategory } from '@/services/categories'
import { useCategoriesStore, type Category } from '@/stores/categories'

const props = defineProps<{
  category: Category | null
  /** Quantas movimentações usam a categoria (null = não deu pra contar). */
  useCount: number | null
}>()
const open = defineModel<boolean>('open', { required: true })

const categories = useCategoriesStore()

const name = ref('')
const nameError = ref('')
const formError = ref('')
const saving = ref(false)
const deleting = ref(false)
const confirmingDelete = ref(false)

const kindLabel = computed(() => (props.category?.kind === 'income' ? 'receita' : 'despesa'))
/** A importação reconhece essa categoria pelo nome atual. */
const usedByImport = computed(
  () => !!props.category && isRuleCategory(props.category.name, props.category.kind),
)
const useText = computed(() => {
  const count = props.useCount
  if (count === null) return 'As movimentações dela ficam sem categoria.'
  if (count === 0) return 'Nenhuma movimentação usa essa categoria.'
  return count === 1
    ? '1 movimentação usa essa categoria e vai ficar sem categoria.'
    : `${count} movimentações usam essa categoria e vão ficar sem categoria.`
})

watch(name, () => (nameError.value = ''))

watch(open, (isOpen) => {
  if (!isOpen || !props.category) return
  name.value = props.category.name
  nameError.value = ''
  formError.value = ''
  confirmingDelete.value = false
})

function errorText(err: unknown): string {
  if (err instanceof Error && err.message === 'duplicate') return 'Já existe uma categoria com esse nome.'
  if (err instanceof Error && err.message === 'not_found') {
    return 'Essa categoria não existe mais. Feche e confira.'
  }
  return 'Não foi possível salvar. Tente de novo.'
}

async function save(changes: { name?: string; archived?: boolean }) {
  const category = props.category
  if (!category || saving.value) return
  formError.value = ''
  saving.value = true
  try {
    categories.upsert(await updateCategory(category.id, changes))
    open.value = false
  } catch (err) {
    if (err instanceof Error && err.message === 'duplicate') nameError.value = errorText(err)
    else formError.value = errorText(err)
  } finally {
    saving.value = false
  }
}

function submit() {
  const category = props.category
  if (!category) return
  nameError.value = categoryNameError(name.value, category.kind, categories.items, category.id)
  if (nameError.value) return
  const clean = cleanCategoryName(name.value)
  if (clean === category.name) {
    open.value = false
    return
  }
  void save({ name: clean })
}

async function remove() {
  const category = props.category
  if (!category || deleting.value) return
  formError.value = ''
  deleting.value = true
  try {
    await deleteCategory(category.id)
    categories.remove(category.id)
    open.value = false
  } catch {
    formError.value = 'Não foi possível excluir. Tente de novo.'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Editar categoria</DialogTitle>
        <DialogDescription>Categoria de {{ kindLabel }}.</DialogDescription>
      </DialogHeader>

      <form id="category-form" class="flex flex-col gap-5" novalidate @submit.prevent="submit">
        <div class="flex flex-col gap-2">
          <Label for="category-name">Nome</Label>
          <Input
            id="category-name"
            v-model="name"
            :maxlength="CATEGORY_NAME_MAX"
            autocomplete="off"
            :aria-invalid="nameError ? true : undefined"
            :aria-describedby="nameError ? 'category-name-error' : 'category-name-hint'"
          />
          <p v-if="nameError" id="category-name-error" class="text-sm text-destructive">
            {{ nameError }}
          </p>
          <p v-else id="category-name-hint" class="text-xs text-muted-foreground">
            O nome novo aparece também nas movimentações que já usam a categoria.
            <template v-if="usedByImport">
              A importação sugere {{ category?.name }} pelo nome; com outro nome, ela deixa de ser
              sugerida sozinha.
            </template>
          </p>
        </div>

        <div class="flex flex-col gap-2 rounded-lg border border-border bg-muted/50 p-4 text-sm">
          <p class="font-medium">
            {{ category?.archived ? 'Categoria arquivada' : 'Arquivar' }}
          </p>
          <p class="text-muted-foreground">
            {{
              category?.archived
                ? 'Não aparece nos formulários. As movimentações continuam com ela.'
                : 'Some dos formulários, mas as movimentações continuam com ela. Dá pra voltar a usar depois.'
            }}
          </p>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              :disabled="saving"
              @click="save({ archived: !category?.archived })"
            >
              {{ category?.archived ? 'Voltar a usar' : 'Arquivar' }}
            </Button>
          </div>
        </div>

        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      </form>

      <div
        v-if="confirmingDelete"
        role="alert"
        class="flex flex-col gap-3 rounded-lg border border-border bg-muted p-4 text-sm"
      >
        <p>Excluir a categoria “{{ category?.name }}”? {{ useText }}</p>
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" :disabled="deleting" @click="confirmingDelete = false">
            Voltar
          </Button>
          <Button variant="destructive" :disabled="deleting" @click="remove">
            {{ deleting ? 'Excluindo…' : 'Excluir' }}
          </Button>
        </div>
      </div>

      <DialogFooter v-else class="sm:items-center">
        <Button
          variant="ghost"
          class="text-destructive hover:text-destructive sm:mr-auto"
          @click="confirmingDelete = true"
        >
          Excluir
        </Button>
        <Button variant="outline" @click="open = false">Cancelar</Button>
        <Button type="submit" form="category-form" :disabled="saving">
          {{ saving ? 'Salvando…' : 'Salvar' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
