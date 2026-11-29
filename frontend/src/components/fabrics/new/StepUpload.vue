<script setup lang="ts">
import { computed } from 'vue'
import { useFabricAddingStore } from '@/stores/addingFabricStore'
import UploadFileCard from '@/components/forms/UploadFileCard.vue'
import FormFloatingActions from '@/components/forms/FormFloatingActions.vue'
import ArucoCalibrationGuide from '@/components/spatial/ArucoCalibrationGuide.vue'

const emit = defineEmits<{
  (e: 'next'): void
  (e: 'cancel'): void
}>()

const fabricStore = useFabricAddingStore()

const selectedFile = computed({
  get: () => fabricStore.file,
  set: (newFile) => {
    if (newFile) {
      void fabricStore.setFile(newFile)
    } else {
      fabricStore.file = null
    }
  },
})

const handleSubmit = () => {
  if (!selectedFile.value) return
  emit('next')
}
</script>

<template>
  <div class="space-y-6">
    <p class="text-sm text-muted-foreground">
      {{ $t('fabrics.uploadDescription') }}
    </p>

    <main class="flex flex-col items-center gap-3 px-3 pb-14">
      <UploadFileCard v-model="selectedFile" />

      <ArucoCalibrationGuide />

      <FormFloatingActions
        :cancel-label="$t('common.actions.cancel')"
        :next-label="$t('common.actions.calibrate')"
        :disabled="!selectedFile"
        @cancel="emit('cancel')"
        @next="handleSubmit"
      />
    </main>
  </div>
</template>
