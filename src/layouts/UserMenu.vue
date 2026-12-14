<script setup lang="ts">
import { ChevronsUpDown, LogOut, Settings } from '@lucide/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { initials } from '@/lib/initials'
import { useAuthStore } from '@/stores/auth'

import { secondaryNavItems } from './navigation'

defineProps<{ compact?: boolean }>()
const emit = defineEmits<{ signOut: [] }>()

const auth = useAuthStore()
const router = useRouter()

const userInitials = computed(() => initials(auth.displayName))
/** Telas de ajuste que não têm ícone no topo do celular. */
const menuItems = secondaryNavItems.filter((item) => item.mobileHeader === false)
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger
      class="flex min-h-11 items-center gap-3 rounded-lg text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      :class="compact ? 'p-1' : 'w-full p-2'"
      :aria-label="compact ? `Conta de ${auth.displayName}` : undefined"
    >
      <Avatar class="size-9">
        <AvatarImage
          v-if="auth.avatarUrl"
          :src="auth.avatarUrl"
          alt=""
          referrerpolicy="no-referrer"
        />
        <AvatarFallback class="bg-accent text-sm font-medium text-accent-foreground">
          {{ userInitials }}
        </AvatarFallback>
      </Avatar>
      <template v-if="!compact">
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium">{{ auth.displayName }}</span>
          <span class="block truncate text-xs text-muted-foreground">{{ auth.user?.email }}</span>
        </span>
        <ChevronsUpDown class="size-4 text-muted-foreground" aria-hidden="true" />
      </template>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-56">
      <DropdownMenuLabel class="truncate font-normal text-muted-foreground">
        {{ auth.user?.email }}
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        v-for="item in menuItems"
        :key="item.name"
        @select="router.push({ name: item.name })"
      >
        <component :is="item.icon" aria-hidden="true" />
        {{ item.label }}
      </DropdownMenuItem>
      <DropdownMenuItem @select="router.push({ name: 'configuracoes' })">
        <Settings aria-hidden="true" />
        Configurações
      </DropdownMenuItem>
      <DropdownMenuItem @select="emit('signOut')">
        <LogOut aria-hidden="true" />
        Sair
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
