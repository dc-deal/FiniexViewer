<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  RovingFocusItem, TooltipContent, TooltipPortal, TooltipProvider, TooltipRoot, TooltipTrigger,
} from 'reka-ui'
import JumpLink from '@/components/base/JumpLink.vue'
import { useWordCards } from '@/composables/use_word_cards'
import type { Word } from '@/word_register'
import { t } from '@/translate'

/**
 * The help card of a WORD, on the word and its figure alike (viewer#26): FiniexTestingIDE's name for
 * it and its sentence, and *More*, which opens the documentation where the whole of it is explained.
 * Beneath their sentence stands ours, where a figure has a caveat of its own on this panel. With
 * neither, the element is drawn as it is.
 *
 * Forty figures would be forty stops of the Tab key, so the words of one block share a single stop
 * and the arrow keys move between them; Enter is *More*.
 *
 * @param word The word's entry in `word_register.ts`.
 * @param label The words on screen, where they may differ from theirs.
 * @param note Our caveat about this figure here.
 * @param inBlock Whether it is one of the stops of the `RovingFocusGroup` around it. Left out for a
 *   list's headings, which are hidden from a screen reader and take no focus.
 */
const props = defineProps<{
  word?: Word
  label?: string
  note?: string
  inBlock?: boolean
}>()

const cards = useWordCards()
const card = computed(() => props.word ? cards.explain(props.word) : null)
const shown = computed(() => card.value !== null || Boolean(props.note))
const open = ref(false)

/**
 * What the card is headed by: the word on screen, then theirs where the two differ — `PF · Profit
 * factor` — so a heading cut by its column is still read in full, and theirs is the word to look up.
 */
const name = computed(() => {
  const theirs = card.value?.name
  const ours = props.label
  return [ours, theirs !== undefined && theirs.toLowerCase() !== ours?.toLowerCase() ? theirs : undefined]
    .filter(Boolean).join(' · ')
})

function readOn(): void {
  if (!card.value) return
  open.value = false
  cards.readOn(card.value.place)
}
</script>

<template>
  <TooltipProvider v-if="shown" :delay-duration="500" :skip-delay-duration="200">
    <TooltipRoot v-model:open="open">
      <RovingFocusItem v-if="inBlock" as-child>
        <TooltipTrigger as-child class="word-explained" @keydown.enter.self="readOn()">
          <slot />
        </TooltipTrigger>
      </RovingFocusItem>
      <TooltipTrigger v-else as-child class="word-explained">
        <slot />
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent class="help-card" side="bottom" align="start" :side-offset="6" :collision-padding="12" data-help-card :data-word-card="word ?? ''">
          <span class="help-name">{{ name }}</span>
          <span v-if="card" class="help-sentence">{{ card.sentence }}</span>
          <span v-if="note" class="help-sentence" data-word-note>{{ note }}</span>
          <JumpLink v-if="card" class="word-more" data-action="word-more" @click="readOn()">{{ t('More') }}</JumpLink>
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
  <slot v-else />
</template>

<style scoped>
/* at the end of what it leads on from, not stretched across the card */
.word-more {
  align-self: flex-start;
}
</style>
