<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'

import MoneyInput from '@/components/MoneyInput.vue'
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
import {
  PRIORITIES,
  PRIORITY_LABELS,
  validateHomeDraft,
  type HomeDraft,
  type HomeItem,
  type HomeKind,
} from '@/lib/home'
import { formatAmountInput } from '@/lib/money'
import { addHomeItem, deleteHomeItem, updateHomeItem } from '@/services/home'
import { useHouseholdStore } from '@/stores/household'

const props = defineProps<{
  /** null = item novo. */
  item: HomeItem | null
  /** Tipo do item novo. */
  kind: HomeKind
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [item: HomeItem]; deleted: [id: string] }>()

const household = useHouseholdStore()

const draft = reactive<HomeDraft>({
  kind: 'task',
  title: '',
  price: '',
  quantity: '',
  url: '',
  priority: '',
})
const errors = reactive({ title: '', price: '', quantity: '', url: '', priority: '' })
const formError = ref('')
const saving = ref(false)
const deleting = ref(false)
const confirmingDelete = ref(false)

const isEdit = computed(() => props.item !== null)
const purchase = computed(() => draft.kind === 'purchase')
const title = computed(() => {
  if (purchase.value) return isEdit.value ? 'Editar compra' : 'Nova compra'
  return isEdit.value ? 'Editar tarefa' : 'Nova tarefa'
})

for (const key of ['title', 'price', 'quantity', 'url', 'priority'] as const) {
  watch(
    () => draft[key],
    () => (errors[key] = ''),
  )
}

watch(open, (isOpen) => {
  if (!isOpen) return
  const item = props.item
  draft.kind = item?.kind ?? props.kind
  draft.title = item?.title ?? ''
  draft.price = item?.price ? formatAmountInput(item.price) : ''
  draft.quantity = item?.quantity ? String(item.quantity) : ''
  draft.url = item?.url ?? ''
  draft.priority = item?.priority ?? ''
  Object.assign(errors, { title: '', price: '', quantity: '', url: '', priority: '' })
  formError.value = ''
  confirmingDelete.value = false
})

async function submit() {
  const householdId = household.current?.id
  if (!householdId || saving.value) return
  const result = validateHomeDraft(draft)
  Object.assign(errors, result.errors)
  if (!result.value) return
  formError.value = ''
  saving.value = true
  try {
    const saved = props.item
      ? await updateHomeItem(props.item.id, result.value)
      : await addHomeItem(householdId, result.value)
    open.value = false
    emit('saved', saved)
  } catch (err) {
    formError.value =
      err instanceof Error && err.message === 'not_found'
        ? 'Esse item não está mais na lista. Feche e confira.'
        : 'Não foi possível salvar. Tente de novo.'
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!props.item || deleting.value) return
  formError.value = ''
  deleting.value = true
  try {
    await deleteHomeItem(props.item.id)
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
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>
          {{ purchase ? 'Algo que falta pra casa.' : 'Um conserto ou manutenção pra fazer em casa.' }}
        </DialogDescription>
      </DialogHeader>

      <form id="home-form" class="flex flex-col gap-5" novalidate @submit.prevent="submit">
        <div class="flex flex-col gap-2">
          <Label for="home-title">{{ purchase ? 'O que comprar' : 'O que fazer' }}</Label>
          <Input
            id="home-title"
            v-model="draft.title"
            maxlength="120"
            autocomplete="off"
            :placeholder="purchase ? 'Ex: Varal de chão' : 'Ex: Trocar a tomada da cozinha'"
            :aria-invalid="errors.title ? true : undefined"
            :aria-describedby="errors.title ? 'home-title-error' : undefined"
          />
          <p v-if="errors.title" id="home-title-error" class="text-sm text-destructive">
            {{ errors.title }}
          </p>
        </div>

        <template v-if="purchase">
          <div class="grid gap-5 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <div class="flex flex-col gap-2">
              <Label for="home-price">Valor de cada</Label>
              <MoneyInput
                id="home-price"
                v-model="draft.price"
                class="text-lg font-semibold md:text-lg"
                :aria-invalid="errors.price ? true : undefined"
                :aria-describedby="errors.price ? 'home-price-error' : undefined"
              />
              <p v-if="errors.price" id="home-price-error" class="text-sm text-destructive">
                {{ errors.price }}
              </p>
            </div>
            <div class="flex flex-col gap-2">
              <Label for="home-quantity">Quantidade</Label>
              <Input
                id="home-quantity"
                v-model="draft.quantity"
                inputmode="numeric"
                maxlength="3"
                autocomplete="off"
                placeholder="1"
                :aria-invalid="errors.quantity ? true : undefined"
                :aria-describedby="errors.quantity ? 'home-quantity-error' : 'home-quantity-hint'"
              />
              <p v-if="errors.quantity" id="home-quantity-error" class="text-sm text-destructive">
                {{ errors.quantity }}
              </p>
              <p v-else id="home-quantity-hint" class="text-xs text-muted-foreground">Opcional</p>
            </div>
          </div>

          <fieldset class="flex flex-col gap-2">
            <legend class="mb-2 text-sm leading-none font-medium">Prioridade</legend>
            <div
              role="radiogroup"
              aria-label="Prioridade"
              class="grid grid-cols-3 gap-2"
              :aria-describedby="errors.priority ? 'home-priority-error' : undefined"
            >
              <button
                v-for="option in PRIORITIES"
                :key="option"
                type="button"
                role="radio"
                :aria-checked="draft.priority === option"
                class="h-11 rounded-lg border text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                :class="
                  draft.priority === option
                    ? 'border-primary bg-accent text-accent-foreground'
                    : errors.priority
                      ? 'border-destructive bg-card text-muted-foreground hover:bg-muted'
                      : 'border-input bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                "
                @click="draft.priority = option"
              >
                {{ PRIORITY_LABELS[option] }}
              </button>
            </div>
            <p v-if="errors.priority" id="home-priority-error" class="text-sm text-destructive">
              {{ errors.priority }}
            </p>
          </fieldset>

          <div class="flex flex-col gap-2">
            <Label for="home-url">Link</Label>
            <Input
              id="home-url"
              v-model="draft.url"
              type="url"
              inputmode="url"
              autocapitalize="off"
              autocomplete="off"
              placeholder="https://loja.com.br/item"
              :aria-invalid="errors.url ? true : undefined"
              :aria-describedby="errors.url ? 'home-url-error' : 'home-url-hint'"
            />
            <p v-if="errors.url" id="home-url-error" class="text-sm text-destructive">
              {{ errors.url }}
            </p>
            <p v-else id="home-url-hint" class="text-xs text-muted-foreground">
              Opcional. Cole o link da loja onde viram o item.
            </p>
          </div>
        </template>

        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      </form>

      <div
        v-if="confirmingDelete"
        role="alert"
        class="flex flex-col gap-3 rounded-lg border border-border bg-muted p-4 text-sm"
      >
        <p>Excluir “{{ item?.title }}”?</p>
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
          v-if="isEdit"
          variant="ghost"
          class="text-destructive hover:text-destructive sm:mr-auto"
          @click="confirmingDelete = true"
        >
          Excluir
        </Button>
        <Button variant="outline" @click="open = false">Cancelar</Button>
        <Button type="submit" form="home-form" :disabled="saving">
          {{ saving ? 'Salvando…' : 'Salvar' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
