<script setup lang="ts">
import { Check, Copy, Mail, UserPlus } from '@lucide/vue'
import { onMounted, ref } from 'vue'

import HouseholdPassesCard from '@/components/settings/HouseholdPassesCard.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatTimestampDate } from '@/lib/format'
import { initials } from '@/lib/initials'
import { supabase } from '@/lib/supabase'
import { fetchIsAppAdmin } from '@/services/household-passes'
import { useAuthStore } from '@/stores/auth'
import { useHouseholdStore } from '@/stores/household'

interface Member {
  user_id: string
  role: string
  display_name: string | null
  email: string | null
}

interface Invite {
  id: string
  email: string
  created_at: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const auth = useAuthStore()
const household = useHouseholdStore()
const appUrl = window.location.origin

const members = ref<Member[]>([])
const invites = ref<Invite[]>([])
const loading = ref(true)
const loadError = ref('')

const email = ref('')
const inviting = ref(false)
const inviteError = ref('')
const inviteSuccess = ref('')
const cancelingId = ref<string | null>(null)
const copied = ref(false)
const isAppAdmin = ref(false)

function memberName(member: Member) {
  return member.display_name || member.email || 'Sem nome'
}

async function loadPeople() {
  const householdId = household.current?.id
  if (!householdId) return
  loading.value = true
  loadError.value = ''
  const [membersResult, invitesResult] = await Promise.all([
    supabase
      .from('household_members')
      .select('user_id, role, display_name, email')
      .eq('household_id', householdId)
      .order('joined_at'),
    supabase
      .from('household_invites')
      .select('id, email, created_at')
      .eq('household_id', householdId)
      .is('accepted_at', null)
      .order('created_at'),
  ])
  if (membersResult.error || invitesResult.error) {
    loadError.value = 'Não foi possível carregar quem tem acesso. Recarregue a página.'
  } else {
    members.value = membersResult.data
    invites.value = invitesResult.data
  }
  loading.value = false
}

onMounted(() => {
  void loadPeople()
  void loadAdmin()
})

async function loadAdmin() {
  const userId = auth.user?.id
  if (!userId) return
  try {
    isAppAdmin.value = await fetchIsAppAdmin(userId)
  } catch {
    // Sem a resposta, o cartão de liberar casas só não aparece.
  }
}

async function handleInvite() {
  inviteError.value = ''
  inviteSuccess.value = ''
  const value = email.value.trim().toLowerCase()
  const householdId = household.current?.id
  if (!householdId) return

  if (!EMAIL_PATTERN.test(value)) {
    inviteError.value = 'Confira o e-mail digitado.'
    return
  }
  if (members.value.some((member) => member.email?.toLowerCase() === value)) {
    inviteError.value = 'Essa pessoa já tem acesso à casa.'
    return
  }
  if (invites.value.some((invite) => invite.email === value)) {
    inviteError.value = 'Esse e-mail já tem um convite esperando.'
    return
  }

  inviting.value = true
  const { data, error } = await supabase
    .from('household_invites')
    .insert({ household_id: householdId, email: value })
    .select('id, email, created_at')
    .single()
  inviting.value = false

  if (error) {
    inviteError.value =
      error.code === '23505'
        ? 'Esse e-mail já tem um convite esperando.'
        : 'Não foi possível criar o convite. Tente de novo.'
    return
  }
  invites.value.push(data)
  email.value = ''
  inviteSuccess.value = `Convite criado para ${value}. Agora é só mandar o link do app.`
}

async function handleCancel(invite: Invite) {
  inviteError.value = ''
  inviteSuccess.value = ''
  cancelingId.value = invite.id
  const { error } = await supabase.from('household_invites').delete().eq('id', invite.id)
  cancelingId.value = null
  if (error) {
    inviteError.value = 'Não foi possível cancelar o convite. Tente de novo.'
    return
  }
  // Recarrega: se o convite já tinha sido aceito, a pessoa aparece na lista de acesso.
  await loadPeople()
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(appUrl)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    // Sem permissão pra copiar: o link continua visível pra copiar à mão.
  }
}
</script>

<template>
  <div class="flex max-w-2xl flex-col gap-6">
    <Card>
      <CardHeader>
        <CardTitle>Quem tem acesso</CardTitle>
        <CardDescription>
          {{ household.current?.name }}. Todo mundo aqui vê e edita os mesmos dados da casa.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p v-if="loading" class="text-sm text-muted-foreground">Carregando…</p>
        <p v-else-if="loadError" role="alert" class="text-sm text-destructive">{{ loadError }}</p>
        <ul v-else class="divide-y divide-border">
          <li
            v-for="member in members"
            :key="member.user_id"
            class="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
          >
            <span
              class="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-medium text-accent-foreground"
              aria-hidden="true"
            >
              {{ initials(memberName(member)) }}
            </span>
            <div class="min-w-0 flex-1">
              <p class="flex items-center gap-2 text-sm font-medium">
                <span class="truncate">{{ memberName(member) }}</span>
                <Badge v-if="member.user_id === auth.user?.id" variant="secondary">Você</Badge>
              </p>
              <p class="truncate text-sm text-muted-foreground">
                {{ member.email }}
                <span class="sm:hidden">
                  · {{ member.role === 'owner' ? 'Criou a casa' : 'Entrou por convite' }}
                </span>
              </p>
            </div>
            <span class="hidden shrink-0 text-xs text-muted-foreground sm:block">
              {{ member.role === 'owner' ? 'Criou a casa' : 'Entrou por convite' }}
            </span>
          </li>
        </ul>
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>Convidar alguém</CardTitle>
        <CardDescription>
          Só entra no NitesFinance quem foi convidado. Use o e-mail da conta Google da pessoa.
        </CardDescription>
      </CardHeader>
      <CardContent class="flex flex-col gap-6">
        <form class="flex flex-col gap-2" novalidate @submit.prevent="handleInvite">
          <Label for="invite-email">E-mail</Label>
          <div class="flex flex-col gap-3 sm:flex-row">
            <Input
              id="invite-email"
              v-model="email"
              type="email"
              inputmode="email"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              placeholder="nome@gmail.com"
              :aria-invalid="inviteError ? true : undefined"
              aria-describedby="invite-feedback"
            />
            <Button type="submit" class="shrink-0" :disabled="inviting">
              <UserPlus aria-hidden="true" />
              {{ inviting ? 'Convidando…' : 'Convidar' }}
            </Button>
          </div>
          <p id="invite-feedback" aria-live="polite" class="text-sm">
            <span v-if="inviteError" class="text-destructive">{{ inviteError }}</span>
            <span v-else-if="inviteSuccess" class="text-primary">{{ inviteSuccess }}</span>
          </p>
        </form>

        <section v-if="invites.length" aria-labelledby="pending-title">
          <h3 id="pending-title" class="text-sm font-medium">Convites esperando</h3>
          <ul class="mt-2 divide-y divide-border rounded-lg border border-border">
            <li
              v-for="invite in invites"
              :key="invite.id"
              class="flex items-center gap-3 py-2 pr-2 pl-4"
            >
              <Mail class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm">{{ invite.email }}</p>
                <p class="text-xs text-muted-foreground">
                  Enviado em {{ formatTimestampDate(invite.created_at) }}
                </p>
              </div>
              <Button
                variant="ghost"
                :disabled="cancelingId === invite.id"
                :aria-label="`Cancelar convite de ${invite.email}`"
                @click="handleCancel(invite)"
              >
                {{ cancelingId === invite.id ? 'Cancelando…' : 'Cancelar' }}
              </Button>
            </li>
          </ul>
        </section>

        <div class="rounded-lg bg-accent p-4 text-sm text-accent-foreground">
          <p class="font-medium">Como a pessoa entra</p>
          <p class="mt-1">
            Mande o link abaixo. A pessoa abre, clica em "Entrar com Google" e escolhe a conta do
            e-mail convidado. Na primeira vez, já entra direto na casa de vocês.
          </p>
          <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code class="min-w-0 flex-1 truncate rounded-lg bg-card px-3 py-2.5 text-foreground">
              {{ appUrl }}
            </code>
            <Button variant="outline" class="shrink-0" @click="copyLink">
              <Check v-if="copied" aria-hidden="true" />
              <Copy v-else aria-hidden="true" />
              {{ copied ? 'Link copiado' : 'Copiar link' }}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    <HouseholdPassesCard
      v-if="isAppAdmin && !loading && !loadError"
      :member-emails="members.map((member) => member.email ?? '')"
      :invite-emails="invites.map((invite) => invite.email)"
    />
  </div>
</template>
