<script setup lang="ts">
withDefaults(defineProps<{ showName?: boolean }>(), { showName: true })
</script>

<template>
  <span class="inline-flex items-center gap-2.5">
    <svg class="size-8 shrink-0" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--primary)" />
      <path
        d="M10.5 22V10l11 12V10"
        fill="none"
        stroke="var(--primary-foreground)"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <span v-if="showName" class="text-base font-semibold tracking-tight">NitesFinance</span>
  </span>
</template>
