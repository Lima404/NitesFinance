<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'

import AppLogo from '@/components/AppLogo.vue'
import { useAuthStore } from '@/stores/auth'
import { useHouseholdStore } from '@/stores/household'

import { navItems, secondaryNavItems } from './navigation'
import UserMenu from './UserMenu.vue'

const auth = useAuthStore()
const household = useHouseholdStore()
const route = useRoute()
const headerItems = secondaryNavItems.filter((item) => item.mobileHeader !== false)

async function handleSignOut() {
  await auth.signOut()
}
</script>

<template>
  <div class="min-h-dvh md:flex">
    <!-- Menu lateral (computador) -->
    <aside
      class="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4 md:sticky md:top-0 md:flex md:h-dvh"
    >
      <RouterLink :to="{ name: 'dashboard' }" class="flex h-11 items-center rounded-lg px-2">
        <AppLogo />
      </RouterLink>
      <p v-if="household.current" class="mt-1 truncate px-2 text-xs text-muted-foreground">
        {{ household.current.name }}
      </p>
      <nav aria-label="Principal" class="mt-6 flex flex-col gap-1">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          :to="{ name: item.name }"
          class="flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          exact-active-class="!bg-sidebar-accent !text-sidebar-accent-foreground"
        >
          <component :is="item.icon" class="size-5" aria-hidden="true" />
          {{ item.label }}
        </RouterLink>
      </nav>
      <div class="mt-auto flex flex-col gap-1 border-t border-sidebar-border pt-4">
        <RouterLink
          v-for="item in secondaryNavItems"
          :key="item.name"
          :to="{ name: item.name }"
          class="flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          exact-active-class="!bg-sidebar-accent !text-sidebar-accent-foreground"
        >
          <component :is="item.icon" class="size-5" aria-hidden="true" />
          {{ item.label }}
        </RouterLink>
        <div class="mt-2">
          <UserMenu @sign-out="handleSignOut" />
        </div>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <!-- Topo (celular) -->
      <header
        class="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-border bg-card px-4 md:hidden"
      >
        <RouterLink :to="{ name: 'dashboard' }" class="flex h-11 items-center">
          <AppLogo />
        </RouterLink>
        <div class="flex items-center gap-1">
          <RouterLink
            v-for="item in headerItems"
            :key="item.name"
            :to="{ name: item.name }"
            class="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            exact-active-class="!text-primary"
            :aria-label="item.label"
          >
            <component :is="item.icon" class="size-5" aria-hidden="true" />
          </RouterLink>
          <UserMenu compact @sign-out="handleSignOut" />
        </div>
      </header>

      <main class="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 md:px-8 md:pt-10 md:pb-10">
        <h1 class="text-2xl font-bold tracking-tight md:text-3xl">{{ route.meta.title }}</h1>
        <div class="mt-6">
          <RouterView />
        </div>
      </main>
    </div>

    <!-- Navegação inferior (celular) -->
    <nav
      aria-label="Principal"
      class="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <RouterLink
        v-for="item in navItems"
        :key="item.name"
        :to="{ name: item.name }"
        class="flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium text-muted-foreground"
        exact-active-class="!text-primary"
      >
        <component :is="item.icon" class="size-5" aria-hidden="true" />
        <span class="max-w-full truncate">{{ item.shortLabel }}</span>
      </RouterLink>
    </nav>
  </div>
</template>
