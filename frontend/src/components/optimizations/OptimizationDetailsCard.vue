<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowUp, Layers, Scissors, Shirt, Sparkles } from 'lucide-vue-next'
import DetailsCard from '@/components/common/DetailsCard.vue'
import { localizedText } from '@/utils/localizedText'
import type { MetaItem } from '@/types/details'
import type { OptimizationView } from '@/types/optimization'

const props = defineProps<{
  optimization: OptimizationView
}>()

const { t, locale } = useI18n()

const widthMm = computed(
  () => props.optimization.fabric.widthMm ?? props.optimization.fabric.imageWidthMm ?? 0,
)
const lengthMm = computed(
  () => props.optimization.fabric.lengthMm ?? props.optimization.fabric.imageHeightMm ?? 0,
)

const metaItems = computed<MetaItem[]>(() => [
  {
    icon: Sparkles,
    label: t('optimizations.algorithm'),
    value: localizedText(props.optimization.algorithmName, locale.value),
  },
  {
    icon: Scissors,
    label: t('optimizations.allowances'),
    value: `${props.optimization.seamAllowanceMm} mm / ${props.optimization.cuttingAllowanceMm} mm`,
  },
])
</script>

<template>
  <section class="space-y-3">
    <h2 class="text-xl font-bold font-inter tracking-tight text-foreground">
      {{ t('optimizations.detailsTitle') }}
    </h2>
    <DetailsCard :meta-items="metaItems">
      <div class="space-y-3 text-sm">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span :title="t('optimizations.fabric')" class="inline-flex shrink-0">
            <Layers class="h-4 w-4 text-foreground" />
          </span>

          <RouterLink
            v-if="optimization.fabric.fabricId"
            :to="`/fabrics/${optimization.fabric.fabricId}`"
            class="font-bold font-inter text-foreground decoration-1 underline-offset-2 transition-colors hover:text-primary hover:underline"
          >
            {{
              optimization.fabric.name ??
              `${t('optimizations.libraryFabric')} #${optimization.fabric.fabricId}`
            }}
          </RouterLink>
          <span v-else class="font-bold font-inter text-foreground">
            {{ t('optimizations.customFabric') }}
          </span>

          <span class="ml-2 text-xs text-muted-foreground sm:ml-4">
            {{ widthMm }} × {{ lengthMm }} mm
          </span>

          <span
            v-if="optimization.fabric.grainline != null"
            class="inline-flex items-center gap-1 text-xs text-muted-foreground"
            :title="t('common.details.grainline')"
          >
            <ArrowUp
              class="h-3.5 w-3.5 shrink-0 text-foreground"
              :style="{ transform: `rotate(${optimization.fabric.grainline}deg)` }"
            />
            <span>{{ optimization.fabric.grainline }}°</span>
          </span>
        </div>

        <div v-if="optimization.pattern" class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span :title="t('optimizations.pattern')" class="inline-flex shrink-0">
            <Shirt class="h-4 w-4 text-foreground" />
          </span>

          <RouterLink
            :to="`/patterns/${optimization.pattern.id}`"
            class="font-bold font-inter text-foreground decoration-1 underline-offset-2 transition-colors hover:text-primary hover:underline"
          >
            {{ optimization.pattern.name }}
          </RouterLink>

          <span v-if="optimization.pattern.size" class="ml-2 text-xs text-muted-foreground sm:ml-4">
            {{ t('common.details.size') }} {{ optimization.pattern.size }}
          </span>
        </div>
      </div>
    </DetailsCard>
  </section>
</template>
