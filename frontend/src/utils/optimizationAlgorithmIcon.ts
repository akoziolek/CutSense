import type { Component } from 'vue'
import { ArrowDownWideNarrow, Puzzle, RotateCw, Sparkles, Zap } from 'lucide-vue-next'
import type { LocalizedText } from '@/types/common'
import { localizedText } from '@/utils/localizedText'

export const getOptimizationAlgorithmIcon = (algorithmName: string | LocalizedText): Component => {
  const key = localizedText(algorithmName, 'en').toLowerCase()
  if (key.includes('quick') || key.includes('simple') || key.includes('szybki')) return Zap
  if (key.includes('deep') || key.includes('thorough') || key.includes('dokładny')) return Puzzle
  if (key.includes('rotation')) return RotateCw
  if (key.includes('decreasing')) return ArrowDownWideNarrow
  return Sparkles
}
