<script setup lang="ts">
import { computed, useSlots } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'
import { ArrowLeft, X } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import TextHighlight from './TextHighlight.vue'

interface Props {
  title?: string
  description?: string
  color?: string
  fullWidth?: boolean
  backTo?: RouteLocationRaw
  showBack?: boolean
  showCancel?: boolean
  cancelLabel?: string
  descriptionShift?: number
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  color: 'var(--brand-violet)',
  fullWidth: true,
  showBack: false,
  showCancel: false,
  cancelLabel: 'Cancel',
  descriptionShift: 0,
})

const emit = defineEmits<{
  (e: 'back', event: MouseEvent): void
  (e: 'cancel', event: MouseEvent): void
}>()

const router = useRouter()
const slots = useSlots()
const hasDescription = computed(() => !!(props.description || slots.description))

const shiftClasses: Record<number, string> = {
  0: 'ml-0',
  1: 'ml-1',
  2: 'ml-2',
  3: 'ml-3',
  4: 'ml-4',
  6: 'ml-6',
  8: 'ml-8',
  10: 'ml-10',
  12: 'ml-12',
  14: 'ml-14',
  16: 'ml-16',
}

const descriptionShiftClass = computed(() => shiftClasses[props.descriptionShift] ?? 'ml-0')

const handleBack = (event: MouseEvent) => {
  emit('back', event)
  if (!props.backTo) {
    router.back()
  }
}
</script>

<template>
  <div class="w-full">
  <header
    :class="['w-full flex items-center justify-between gap-4', hasDescription ? 'pb-0' : 'pb-2']"
  >
    <Button
      v-if="props.showBack"
      as-child
      variant="ghost"
      size="icon"
      class="shrink-0 rounded-md bg-white border-2 cursor-pointer hover:bg-card mt-1"
      :aria-label="$t('common.actions.goBack')"
    >
      <component
        :is="props.backTo ? RouterLink : 'button'"
        v-bind="props.backTo ? { to: props.backTo } : { type: 'button' }"
        @click="handleBack"
      >
        <ArrowLeft class="h-8 w-8" :stroke-width="2" />
      </component>
    </Button>

    <Button
      v-if="props.showCancel"
      type="button"
      variant="ghost"
      class="shrink-0 mt-2 h-8 w-8 border-2 border-warning-foreground !text-warning-foreground hover:!bg-warning/70 shadow-sm hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
      @click="emit('cancel', $event)"
    >
      <X class="!size-6 stroke-[2.5]" />
    </Button>

    <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
      <h1
        class="min-w-0 text-3xl font-bold tracking-tight text-left"
        :class="{ 'flex-1 w-full': fullWidth }"
      >
        <TextHighlight :full-width="fullWidth" :color="color">
          <slot>{{ title }}</slot>
          <slot name="title-extra" />
        </TextHighlight>
      </h1>
    </div>

    <div v-if="$slots.actions" class="flex items-center gap-2 shrink-0 mt-2">
      <slot name="actions" />
    </div>
  </header>

  <div v-if="hasDescription" class="mt-4">
    <p :class="['text-sm pr-3 text-muted-foreground', descriptionShiftClass]">
      <slot name="description">{{ description }}</slot>
    </p>
  </div>
  </div>
</template>
