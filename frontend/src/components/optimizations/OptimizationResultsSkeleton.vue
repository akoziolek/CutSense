<script setup lang="ts">
import { Skeleton } from '@/components/ui/skeleton'

defineProps<{
  withSidebar?: boolean
}>()
</script>

<template>
  <div
    :class="
      withSidebar
        ? 'grid grid-cols-1 gap-4 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start'
        : 'block'
    "
  >
    <aside
      v-if="withSidebar"
      class="flex h-auto w-full shrink-0 flex-col gap-2 rounded-md border border-muted bg-card p-3 shadow-xs lg:mt-10 lg:h-[536px] lg:w-[74px]"
    >
      <div
        class="flex w-full shrink-0 items-center justify-between border-b border-border/60 pb-2.5 lg:h-8 lg:justify-center"
      >
        <Skeleton class="h-4 w-24 lg:hidden" />
        <Skeleton class="hidden h-4 w-4 rounded-sm lg:block" />
      </div>

      <div class="flex w-full flex-row gap-2 overflow-hidden lg:flex-col">
        <Skeleton v-for="n in 3" :key="n" class="h-11 w-56 shrink-0 rounded-lg lg:w-11" />
      </div>
    </aside>

    <div class="grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-2 lg:items-start">
      <div class="w-full space-y-3">
        <div class="flex min-h-7 items-center">
          <Skeleton class="h-6 w-48" />
        </div>
        <Skeleton class="h-[460px] w-full rounded-md lg:h-[536px]" />
      </div>

      <div class="space-y-7">
        <div class="space-y-3">
          <div class="flex min-h-7 items-center">
            <Skeleton class="h-6 w-36" />
          </div>
          <Skeleton class="h-40 w-full rounded-md" />
        </div>

        <div class="space-y-3">
          <div class="flex min-h-7 items-center">
            <Skeleton class="h-6 w-32" />
          </div>
          <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Skeleton v-for="n in 4" :key="n" class="h-24 w-full rounded-md" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
