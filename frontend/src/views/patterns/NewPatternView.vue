<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import GridLayout from '@/components/layouts/GridLayout.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StepCounter from '@/components/forms/StepCounter.vue'
import { Skeleton } from '@/components/ui/skeleton'

import StepUpload from '@/components/patterns/new/StepUpload.vue'
import StepConfig from '@/components/patterns/new/StepConfig.vue'
import StepPieces from '@/components/patterns/new/StepPieces.vue'
import StepDetails from '@/components/patterns/new/StepDetails.vue'
import { usePatternAddingStore } from '@/stores/addingPatternStore'
import { useUnsavedChangesGuard } from '@/composables/forms/useUnsavedChangesGuard'
import DiscardChangesModal from '@/components/forms/DiscardChangesModal.vue'
import { provideWizardNav } from '@/composables/forms/useWizardNav'

const { t } = useI18n()
const titles = computed(() => [
  t('patterns.sourceTitle'),
  t('patterns.configurationTitle'),
  t('patterns.piecesTitle'),
  t('patterns.detailsTitle'),
])
const descriptions = computed<(string | undefined)[]>(() => [
  t('patterns.uploadDescription'),
  t('patterns.configurationDescription'),
  t('patterns.piecesDescription'),
  undefined,
])

const route = useRoute()
const router = useRouter()
const patternStore = usePatternAddingStore()
const isInitializing = ref(true)

const { isCancelModalOpen, handleCancel, confirmExit } = useUnsavedChangesGuard({
  isDirty: computed(() => patternStore.hasPhotos),
  defaultTarget: '/patterns',
  onConfirmExit: patternStore.resetWizard,
})

onMounted(async () => {
  if (!patternStore.isHydrated) {
    await patternStore.initFromIndexedDB()
  }
  isInitializing.value = false
})

const validStep = computed(() => {
  if (isInitializing.value) return 1
  const requestedStep = Number(route.query.step) || 1

  if (requestedStep >= 2 && !patternStore.hasPhotos) {
    return 1
  }
  if (
    requestedStep >= 3 &&
    (!patternStore.hasPieces || patternStore.hasInvalidShape)
  ) {
    return 2
  }

  return Math.min(Math.max(requestedStep, 1), 4)
})

const step = computed({
  get: () => validStep.value,
  set(nextStep: number) {
    void router.push({
      query: {
        ...route.query,
        step: nextStep > 1 ? nextStep : undefined,
      },
    })
  },
})

provideWizardNav({
  canGoBack: computed(() => step.value > 1),
  back: () => {
    step.value = step.value - 1
  },
})

watch(
  [() => route.query.step, validStep, isInitializing],
  () => {
    if (isInitializing.value) return
    const requestedStep = Number(route.query.step) || 1

    if (requestedStep !== validStep.value) {
      void router.replace({
        query: {
          ...route.query,
          step: validStep.value > 1 ? validStep.value : undefined,
        },
      })
    }
  },
  { immediate: true },
)
</script>

<template>
  <GridLayout>
    <div class="mx-auto w-full max-w-screen-2xl space-y-6 px-4 py-6 sm:px-12 sm:py-10 lg:px-14">
      <div v-if="isInitializing" class="space-y-4">
        <Skeleton class="h-10 w-64" />
        <Skeleton class="h-96 w-full rounded-2xl" />
      </div>

      <template v-else>
        <!-- TODO keep title at the top??, list overflowing behind the navigation -->
        <PageHeader
          :title="titles[step - 1]"
          :description="descriptions[step - 1]"
          show-cancel
          @cancel="handleCancel"
        >
          <template #actions>
            <StepCounter :current-step="step" :total-steps="4" />
          </template>
        </PageHeader>

        <StepUpload v-if="step === 1" @next="step = 2" @cancel="handleCancel" />
        <StepConfig v-else-if="step === 2" @next="step = 3" @cancel="handleCancel" />
        <StepPieces v-else-if="step === 3" @next="step = 4" @cancel="handleCancel" />
        <StepDetails v-else @cancel="handleCancel" />
      </template>
    </div>

    <DiscardChangesModal v-model:open="isCancelModalOpen" @confirm="confirmExit" />
  </GridLayout>
</template>
