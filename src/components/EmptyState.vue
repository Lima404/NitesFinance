<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  icon: Component
  title: string
  description: string
}>()
</script>

<template>
  <div
    class="flex flex-col items-center rounded-[1rem] border border-dashed border-input bg-card px-6 py-14 text-center"
  >
    <span
      class="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground"
    >
      <component :is="icon" class="size-6" aria-hidden="true" />
    </span>
    <h2 class="mt-4 text-lg font-semibold">{{ title }}</h2>
    <p class="mt-1 max-w-md text-sm text-muted-foreground">{{ description }}</p>
    <div v-if="$slots.default" class="mt-6 flex flex-wrap justify-center gap-3">
      <slot />
    </div>
  </div>
</template>
