<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/base/AppButton.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import HelpTip from '@/components/base/HelpTip.vue'
import { PRESET_WORDS } from '@/components/runs/booking_period_window'
import { useRunWindow } from '@/composables/use_run_window'
import { t } from '@/translate'

/**
 * The run's window of time, above the scenario list (viewer#64): which stretch of the run is read, as
 * a calendar unit or two ends, how many scenarios it holds of the run's, ◀ ▶ to the stretch before and
 * after, the presets, and × for the whole run. Drawn only for a run of more scenarios than the trade
 * history summarises at — a run of six reads as a whole.
 */
const runWindow = useRunWindow()

const held = computed(() => runWindow.inWindow?.length ?? 0)
const total = computed(() => runWindow.scenarios.length)
</script>

<template>
  <div v-if="runWindow.applies" class="run-window" :data-window="runWindow.inWindow ? 'set' : 'whole'">
    <HelpTip id="run-window">
      <span class="run-window-label">{{ t('Window') }}</span>
    </HelpTip>
    <AppButton
      v-if="runWindow.inWindow"
      variant="quiet"
      size="compact"
      glyph
      :disabled="!runWindow.canStep(-1)"
      :aria-label="t('The stretch before')"
      data-action="window-back"
      @click="runWindow.step(-1)"
    ><AppIcon name="nav-previous" /></AppButton>
    <span v-if="runWindow.inWindow" class="run-window-name">{{ runWindow.name }}</span>
    <AppButton
      v-if="runWindow.inWindow"
      variant="quiet"
      size="compact"
      glyph
      :disabled="!runWindow.canStep(1)"
      :aria-label="t('The stretch after')"
      data-action="window-forward"
      @click="runWindow.step(1)"
    ><AppIcon name="nav-next" /></AppButton>
    <AppButton
      v-for="preset in runWindow.presets"
      :key="preset"
      size="compact"
      :active="runWindow.preset === preset"
      :data-preset="preset"
      @click="runWindow.choose(preset)"
    >{{ PRESET_WORDS[preset] }}</AppButton>
    <span class="run-window-end">
      <span class="run-window-count">
        <template v-if="runWindow.inWindow">{{ held }} {{ t('of') }} {{ total }}<span class="run-window-tail">{{ ' ' + t('in the window') }}</span></template>
        <template v-else>{{ t('the whole run') }} · {{ total }}</template>
      </span>
      <AppButton
        v-if="runWindow.inWindow"
        variant="quiet"
        size="compact"
        glyph
        :aria-label="t('The whole run')"
        data-action="window-whole"
        @click="runWindow.clear()"
      ><AppIcon name="action-close" /></AppButton>
    </span>
  </div>
</template>

<style scoped>
/* one line of controls, wrapping where the panel is narrow rather than cutting a word */
.run-window {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-xs) var(--space-sm);
  margin: 0 0 var(--space-sm);
  font-family: monospace;
  font-size: var(--font-size-sm);
  container: run-window / inline-size;
}

/* the count and the × that ends the window wrap together: a × alone on a second line belongs to nothing */
.run-window-end {
  display: inline-flex;
  align-items: center;
  gap: var(--space-sm);
  white-space: nowrap;
}

/* where the bar is narrow, the count keeps its figures and gives up its words first, so the bar stays one
   line at a docked panel's usual width — a step from 8 to 12 then wraps nothing and moves no list below.
   Measured 2026-12-24 with `Jan 2026 · 27 of 96`: one line down to 580 px with the words and to 480 px
   without them; below that the count and the × wrap together */
@container run-window (max-width: 36rem) {
  .run-window-tail {
    display: none;
  }
}

.run-window-label,
.run-window-count {
  color: var(--color-text-secondary);
}

/* the stretch read: the window's own name, in the annotation role as a framed region is */
.run-window-name {
  color: var(--color-annotation);
}
</style>
