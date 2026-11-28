import type { Component } from 'vue'
import { ArrowDownWideNarrow, Puzzle, RotateCw, Sparkles, Zap } from 'lucide-vue-next'

export const getOptimizationAlgorithmIcon = (algorithmName: string): Component => {
  const key = algorithmName.toLowerCase()
  if (key.includes('quick') || key.includes('simple')) return Zap
  if (key.includes('deep') || key.includes('thorough')) return Puzzle
  if (key.includes('rotation')) return RotateCw
  if (key.includes('decreasing')) return ArrowDownWideNarrow
  return Sparkles
}
