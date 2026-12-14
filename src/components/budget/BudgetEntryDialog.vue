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
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  validateBudgetDraft,
  type BudgetDraft,
  type BudgetEntry,
  type BudgetKind,
} from '@/lib/budget'
import { formatMonth } from '@/lib/dates'
import { formatAmountInput } from '@/lib/money'
import { addBudgetEntry, deleteBudgetEntry, updateBudgetEntry } from '@/services/budget'
import { useCategoriesStore } from '@/stores/categories'
import { useHouseholdStore } from '@/stores/household'

const props = defineProps<{
  /** null = linha nova. */
  entry: BudgetEntry | null
  /** Tipo da linha nova. */
  kind: BudgetKind
  month: string
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [entry: BudgetEntry]; deleted: [id: string] }>()

const household = useHouseholdStore()
const categories = useCategoriesStore()

const draft = reactive<BudgetDraft>({
  kind: 'expense',
  description: '',
  amount: '',
  dueDay: '',
  categoryId: '',
  paid: false,
  paidAmount: '',
})
const errors = reactive({ description: '', amount: '', dueDay: '', paidAmount: '' })
const formError = ref('')
const saving = ref(false)
const deleting = ref(false)
const confirmingDelete = ref(false)

const isEdit = computed(() => props.entry !== null)
const income = computed(() => draft.kind === 'income')
const categoryOptions = computed(() => categories.forKind(draft.kind, props.entry?.categoryId))
const title = computed(() => {
  if (isEdit.value) return income.value ? 'Editar entrada' : 'Editar saída'
  return income.value ? 'Nova entrada' : 'Nova saída'
})

for (const key of ['description', 'amount', 'dueDay', 'paidAmount'] as const) {
  watch(
    () => draft[key],
    () => (errors[key] = ''),
  )
}

watch(open, (isOpen) => {
  if (!isOpen) return
  void categories.load()
  const entry = props.entry
  draft.kind = entry?.kind ?? props.kind
  draft.description = entry?.description ?? ''
  draft.amount = entry ? formatAmountInput(entry.amount) : ''
  draft.dueDay = entry?.dueDay ? String(entry.dueDay) : ''
  draft.categoryId = entry?.categoryId ?? ''
  draft.paid = entry?.paid ?? false
  draft.paidAmount = entry?.paidAmount ? formatAmountInput(entry.paidAmount) : ''
  Object.assign(errors, { description: '', amount: '', dueDay: '', paidAmount: '' })
  formError.value = ''
  confirmingDelete.value = false
})

function selectKind(kind: BudgetKind) {
  if (draft.kind === kind) return
  draft.kind = kind
  // A categoria de despesa não serve pra receita (e vice-versa).
  draft.categoryId = ''
}

async function submit() {
  const householdId = household.current?.id
  if (!householdId || saving.value) return
  const result = validateBudgetDraft(draft)
  Object.assign(errors, result.errors)
  if (!result.value) return
  formError.value = ''
  saving.value = true
  try {
    const saved = props.entry
      ? await updateBudgetEntry(props.entry, result.value)
      : await addBudgetEntry(householdId, props.month, result.value)
    open.value = false
    emit('saved', saved)
  } catch (err) {
    formError.value =
      err instanceof Error && err.message === 'not_found'
        ? 'Essa linha não está mais no orçamento. Feche e confira.'
        : 'Não foi possível salvar. Tente de novo.'
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!props.entry || deleting.value) return
  formError.value = ''
  deleting.value = true
  try {
    await deleteBudgetEntry(props.entry.id)
    open.value = false
    emit('deleted', props.entry.id)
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
        <DialogDescription>Orçamento de {{ formatMonth(month).toLowerCase() }}.</DialogDescription>
      </DialogHeader>

      <form id="budget-form" class="flex flex-col gap-5" novalidate @submit.prevent="submit">
        <div role="radiogroup" aria-label="Tipo" class="grid grid-cols-2 gap-2">
          <button
            v-for="option in ['income', 'expense'] as const"
            :key="option"
            type="button"
            role="radio"
            :aria-checked="draft.kind === option"
            class="h-11 rounded-lg border text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            :class="
              draft.kind === option
                ? 'border-primary bg-accent text-accent-foreground'
                : 'border-input bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
            "
            @click="selectKind(option)"
          >
            {{ option === 'income' ? 'Entrada' : 'Saída' }}
          </button>
        </div>

        <div class="flex flex-col gap-2">
          <Label for="budget-description">{{ income ? 'De onde vem' : 'O que é' }}</Label>
          <Input
            id="budget-description"
            v-model="draft.description"
            maxlength="120"
            autocomplete="off"
            :placeholder="income ? 'Ex: Salário do Gabriel' : 'Ex: Aluguel'"
            :aria-invalid="errors.description ? true : undefined"
            :aria-describedby="errors.description ? 'budget-description-error' : undefined"
          />
          <p v-if="errors.description" id="budget-description-error" class="text-sm text-destructive">
            {{ errors.description }}
          </p>
        </div>

        <div class="grid gap-5 sm:grid-cols-[minmax(0,1fr)_8rem]">
          <div class="flex flex-col gap-2">
            <Label for="budget-amount">Valor previsto</Label>
            <MoneyInput
              id="budget-amount"
              v-model="draft.amount"
              class="text-lg font-semibold md:text-lg"
              :aria-invalid="errors.amount ? true : undefined"
              :aria-describedby="errors.amount ? 'budget-amount-error' : undefined"
            />
            <p v-if="errors.amount" id="budget-amount-error" class="text-sm text-destructive">
              {{ errors.amount }}
            </p>
          </div>
          <div class="flex flex-col gap-2">
            <Label for="budget-due">
              {{ income ? 'Dia que entra' : 'Dia do vencimento' }}
            </Label>
            <Input
              id="budget-due"
              v-model="draft.dueDay"
              inputmode="numeric"
              maxlength="2"
              autocomplete="off"
              placeholder="Ex: 10"
              :aria-invalid="errors.dueDay ? true : undefined"
              :aria-describedby="errors.dueDay ? 'budget-due-error' : 'budget-due-hint'"
            />
            <p v-if="errors.dueDay" id="budget-due-error" class="text-sm text-destructive">
              {{ errors.dueDay }}
            </p>
            <p v-else id="budget-due-hint" class="text-xs text-muted-foreground">Opcional</p>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <Label for="budget-category">Categoria</Label>
          <NativeSelect id="budget-category" v-model="draft.categoryId" class="w-full">
            <NativeSelectOption value="">Sem categoria</NativeSelectOption>
            <NativeSelectOption
              v-for="category in categoryOptions"
              :key="category.id"
              :value="category.id"
            >
              {{ category.name }}
            </NativeSelectOption>
          </NativeSelect>
        </div>

        <label
          class="flex cursor-pointer items-center gap-3 rounded-lg border border-input bg-card p-3 transition-colors hover:bg-muted/60"
        >
          <input
            id="budget-paid"
            v-model="draft.paid"
            type="checkbox"
            class="size-5 shrink-0 accent-primary"
          />
          <span class="font-medium">{{ income ? 'Já recebemos' : 'Já pagamos' }}</span>
        </label>

        <div v-if="draft.paid" class="flex flex-col gap-2">
          <Label for="budget-paid-amount">
            {{ income ? 'Valor que entrou' : 'Valor que saiu' }}
            <span class="font-normal text-muted-foreground">(se foi diferente)</span>
          </Label>
          <MoneyInput
            id="budget-paid-amount"
            v-model="draft.paidAmount"
            :aria-invalid="errors.paidAmount ? true : undefined"
            :aria-describedby="errors.paidAmount ? 'budget-paid-amount-error' : 'budget-paid-amount-hint'"
          />
          <p v-if="errors.paidAmount" id="budget-paid-amount-error" class="text-sm text-destructive">
            {{ errors.paidAmount }}
          </p>
          <p v-else id="budget-paid-amount-hint" class="text-xs text-muted-foreground">
            Em branco, conta o valor previsto. Ex: a conta de luz veio mais alta.
          </p>
        </div>

        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      </form>

      <div
        v-if="confirmingDelete"
        role="alert"
        class="flex flex-col gap-3 rounded-lg border border-border bg-muted p-4 text-sm"
      >
        <p>Excluir “{{ entry?.description }}” do orçamento deste mês?</p>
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
        <Button type="submit" form="budget-form" :disabled="saving">
          {{ saving ? 'Salvando…' : 'Salvar' }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
