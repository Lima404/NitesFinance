<script setup lang="ts">
import { Check, House, KeyRound } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatTimestampDate } from '@/lib/format'
import {
  cleanEmail,
  passEmailError,
  sortPasses,
  type HouseholdPass,
} from '@/lib/household-passes'
import {
  addHouseholdPass,
  deleteHouseholdPass,
  listHouseholdPasses,
} from '@/services/household-passes'

const props = defineProps<{
  /** E-mails de quem já está na sua casa e dos convites pendentes dela. */
  memberEmails: string[]
  inviteEmails: string[]
}>()

const passes = ref<HouseholdPass[]>([])
const loading = ref(true)
const loadError = ref('')
const email = ref('')
const saving = ref(false)
const feedbackError = ref('')
const feedbackSuccess = ref('')
const cancelingId = ref<string | null>(null)

const sorted = computed(() => sortPasses(passes.value))

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    passes.value = await listHouseholdPasses()
  } catch {
    loadError.value = 'Não foi possível carregar as casas liberadas. Recarregue a página.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

async function handleAdd() {
  feedbackError.value = ''
  feedbackSuccess.value = ''
  const error = passEmailError(email.value, {
    members: props.memberEmails,
    invites: props.inviteEmails,
    passes: passes.value,
  })
  if (error) {
    feedbackError.value = error
    return
  }
  const value = cleanEmail(email.value)
  saving.value = true
  try {
    passes.value.push(await addHouseholdPass(value))
    email.value = ''
    feedbackSuccess.value = `Pronto. Mande o link do app pra pessoa entrar com a conta Google ${value}.`
  } catch (err) {
    feedbackError.value =
      err instanceof Error && err.message === 'duplicate'
        ? 'Esse e-mail já está liberado.'
        : 'Não foi possível liberar. Tente de novo.'
  } finally {
    saving.value = false
  }
}

async function handleCancel(pass: HouseholdPass) {
  feedbackError.value = ''
  feedbackSuccess.value = ''
  cancelingId.value = pass.id
  try {
    await deleteHouseholdPass(pass.id)
    passes.value = passes.value.filter((p) => p.id !== pass.id)
  } catch (err) {
    feedbackError.value =
      err instanceof Error && err.message === 'not_found'
        ? 'Essa pessoa já criou a casa, então a liberação não pode mais ser cancelada.'
        : 'Não foi possível cancelar. Tente de novo.'
    await load()
  } finally {
    cancelingId.value = null
  }
}
</script>

<template>
  <Card data-testid="household-passes">
    <CardHeader>
      <CardTitle>Liberar uma casa nova</CardTitle>
      <CardDescription>
        Pra alguém usar o NitesFinance com a própria casa, separada da de vocês. A pessoa cria a
        casa dela e convida quem mora com ela. Ninguém vê os dados da casa do outro.
      </CardDescription>
    </CardHeader>
    <CardContent class="flex flex-col gap-6">
      <form class="flex flex-col gap-2" novalidate @submit.prevent="handleAdd">
        <Label for="pass-email">E-mail da conta Google</Label>
        <div class="flex flex-col gap-3 sm:flex-row">
          <Input
            id="pass-email"
            v-model="email"
            type="email"
            inputmode="email"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            placeholder="nome@gmail.com"
            :aria-invalid="feedbackError ? true : undefined"
            aria-describedby="pass-feedback"
          />
          <Button type="submit" class="shrink-0" :disabled="saving">
            <KeyRound aria-hidden="true" />
            {{ saving ? 'Liberando…' : 'Liberar' }}
          </Button>
        </div>
        <p id="pass-feedback" aria-live="polite" class="text-sm">
          <span v-if="feedbackError" class="text-destructive">{{ feedbackError }}</span>
          <span v-else-if="feedbackSuccess" class="text-primary">{{ feedbackSuccess }}</span>
        </p>
      </form>

      <p v-if="loading" class="text-sm text-muted-foreground">Carregando…</p>
      <p v-else-if="loadError" role="alert" class="text-sm text-destructive">{{ loadError }}</p>
      <section v-else-if="sorted.length" aria-labelledby="passes-title">
        <h3 id="passes-title" class="text-sm font-medium">Casas liberadas</h3>
        <ul class="mt-2 divide-y divide-border rounded-lg border border-border">
          <li
            v-for="pass in sorted"
            :key="pass.id"
            class="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4"
          >
            <Check
              v-if="pass.usedAt"
              class="size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <House v-else class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm">{{ pass.email }}</p>
              <p class="text-xs text-muted-foreground">
                <template v-if="pass.usedAt">
                  Criou a casa em {{ formatTimestampDate(pass.usedAt) }}
                </template>
                <template v-else>
                  Liberado em {{ formatTimestampDate(pass.createdAt) }}, ainda não entrou
                </template>
              </p>
            </div>
            <Button
              v-if="!pass.usedAt"
              variant="ghost"
              :disabled="cancelingId === pass.id"
              :aria-label="`Cancelar liberação de ${pass.email}`"
              @click="handleCancel(pass)"
            >
              {{ cancelingId === pass.id ? 'Cancelando…' : 'Cancelar' }}
            </Button>
          </li>
        </ul>
      </section>
    </CardContent>
  </Card>
</template>
