<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DEFAULT_STORE,
  formatQuantityInput,
  SHOPPING_CATEGORIES,
  validateItemDraft,
  type ItemDraft,
  type ShoppingItem,
} from '@/lib/shopping'
import { deleteShoppingItem, updateShoppingItem } from '@/services/shopping'

import ItemFields from './ItemFields.vue'

const props = defineProps<{ item: ShoppingItem | null }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [item: ShoppingItem]; deleted: [id: string] }>()

const draft = reactive<ItemDraft>({ name: '', quantity: '1', unit: 'un', category: 'Outros', store: DEFAULT_STORE })
const errors = reactive({ name: '', quantity: '' })
const formError = ref('')
const saving = ref(false)
const deleting = ref(false)
const confirmingDelete = ref(false)

watch(
  () => draft.name,
  () => (errors.name = ''),
)
watch(
  () => draft.quantity,
  () => (errors.quantity = ''),
)

const extraCategory = computed(() => {
  const category = props.item?.category
  return category && !(SHOPPING_CATEGORIES as readonly string[]).includes(category)
    ? category
    : undefined
})

watch(open, (isOpen) => {
  if (!isOpen || !props.item) return
  draft.name = props.item.name
  draft.quantity = formatQuantityInput(props.item.quantity)
  draft.unit = props.item.unit
  draft.category = props.item.category
  draft.store = props.item.store
  errors.name = ''
  errors.quantity = ''
  formError.value = ''
  confirmingDelete.value = false
})

function failMessage(err: unknown): string {
  return err instanceof Error && err.message === 'not_found'
    ? 'Esse item não está mais na lista. Feche e confira.'
    : 'Não foi possível salvar. Tente de novo.'
}

async function submit() {
  if (!props.item || saving.value) return
  const result = validateItemDraft(draft)
  Object.assign(errors, result.errors)
  if (!result.value) return
  formError.value = ''
  saving.value = true
  try {
    const saved = await updateShoppingItem(props.item.id, result.value)
    open.value = false
    emit('saved', saved)
  } catch (err) {
    formError.value = failMessage(err)
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!props.item || deleting.value) return
  formError.value = ''
  deleting.value = true
  try {
    await deleteShoppingItem(props.item.id)
    open.value = false
    emit('deleted', props.item.id)
  } catch {
    formError.value = 'Não foi possível excluir. Tente de novo.'
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Editar item</DialogTitle>
        <DialogDescription>Mude o nome, a quantidade, a categoria ou onde comprar.</DialogDescription>
      </DialogHeader>

      <form id="edit-item-form" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
        <ItemFields
          v-model:name="draft.name"
          v-model:quantity="draft.quantity"
          v-model:unit="draft.unit"
          v-model:category="draft.category"
          v-model:store="draft.store"
          prefix="edit-item"
          :errors="errors"
          :extra-category="extraCategory"
        />
        <div
          v-if="confirmingDelete"
          role="alert"
          class="flex flex-col gap-3 rounded-lg bg-muted p-3 text-sm sm:flex-row sm:items-center"
        >
          <p class="flex-1">Excluir “{{ item?.name }}” da lista?</p>
          <div class="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              :disabled="deleting"
              @click="confirmingDelete = false"
            >
              Voltar
            </Button>
            <Button variant="destructive" size="sm" :disabled="deleting" @click="remove">
              {{ deleting ? 'Excluindo…' : 'Excluir' }}
            </Button>
          </div>
        </div>
        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      </form>

      <DialogFooter class="gap-2 sm:justify-between">
        <Button
          variant="ghost"
          class="text-destructive hover:text-destructive"
          :disabled="saving || deleting || confirmingDelete"
          @click="confirmingDelete = true"
        >
          Excluir item
        </Button>
        <div class="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="outline" :disabled="saving" @click="open = false">Cancelar</Button>
          <Button type="submit" form="edit-item-form" :disabled="saving || deleting">
            {{ saving ? 'Salvando…' : 'Salvar' }}
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
