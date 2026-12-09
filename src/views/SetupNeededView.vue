<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue'
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center p-4">
    <div class="w-full max-w-lg rounded-[1rem] border border-border bg-card p-8">
      <AppLogo />
      <h1 class="mt-8 text-2xl font-bold tracking-tight">Falta conectar o Supabase</h1>
      <p class="mt-2 text-sm text-muted-foreground">
        O app precisa do endereço e da chave pública do projeto no Supabase pra funcionar.
      </p>
      <ol class="mt-6 list-decimal space-y-2 pl-5 text-sm">
        <li>
          Copie o arquivo <code class="rounded bg-muted px-1.5 py-0.5">.env.example</code> para
          <code class="rounded bg-muted px-1.5 py-0.5">.env</code>.
        </li>
        <li>
          Preencha <code class="rounded bg-muted px-1.5 py-0.5">VITE_SUPABASE_URL</code> e
          <code class="rounded bg-muted px-1.5 py-0.5">VITE_SUPABASE_PUBLISHABLE_KEY</code>.
        </li>
        <li>Reinicie o <code class="rounded bg-muted px-1.5 py-0.5">npm run dev</code>.</li>
      </ol>
      <p class="mt-6 text-sm text-muted-foreground">
        O passo a passo completo, com o login do Google, está no README.
      </p>
    </div>
  </main>
</template>
