<script setup lang="ts">
import { onMounted, onUnmounted, watchEffect } from 'vue'
import { storeToRefs } from 'pinia'
import { useArrangementStore } from '@/stores/arrangement_store'
import { useCallerStore } from '@/stores/caller_store'
import { useServersStore } from '@/stores/servers_store'
import { useMachineStore } from '@/stores/machine_store'
import { useSettingsStore } from '@/stores/settings_store'
import { useVocabularyStore } from '@/stores/vocabulary_store'
import { provideOpenInContext } from '@/composables/use_open_in_context'
import { provideWordCards } from '@/composables/use_word_cards'
import { provideRunReportChannels } from '@/composables/use_run_report_channels'
import { useRunBinding } from '@/composables/use_run_binding'
import { useDeploymentBinding } from '@/composables/use_deployment_binding'
import { useLayoutByRun } from '@/composables/use_layout_by_run'
import { useLinkFromAddress } from '@/composables/use_link_from_address'
import { useLayoutSizeByWindow } from '@/composables/use_layout_size_by_window'
import { useRunReportsLoading } from '@/composables/use_run_reports_loading'
import AppMenuBar from '@/components/AppMenuBar.vue'
import PanelDock from '@/components/dock/PanelDock.vue'
import StatusBar from '@/components/StatusBar.vue'
import { openInDock } from '@/components/dock/open_in_dock'
import { readOnInDock } from '@/components/dock/read_on_in_dock'

const { settings } = storeToRefs(useSettingsStore())
const callerStore = useCallerStore()
const serversStore = useServersStore()

// created here, at the root, so every view mounts onto the selection the reader left behind
useArrangementStore()

// the way out of a panel: what it names is chosen and loaded, and its panel comes to the front
provideOpenInContext(openInDock())
// what a word on screen means, and the way to where the whole of it is explained
const vocabulary = useVocabularyStore()
provideWordCards({ explain: vocabulary.explain, readOn: readOnInDock() })

// The run the reader chose, its sections and the channels they read — here at the root, so a
// section shown as a panel of its own has them while the run report is closed or behind a tab.
useRunBinding()
useRunReportsLoading()
provideRunReportChannels()
// the deployment the reader chose, for its bundle and its members wherever they stand (viewer#43)
useDeploymentBinding()
// the window's width choosing the loaded layout's size, where the reader switched that on (viewer#37)
useLayoutSizeByWindow()
// the layout the chosen run maps to, offered or loaded as the reader chose (viewer#37)
const layoutByRun = useLayoutByRun()
// a link the page was opened with, applied once as a pick — the layout by run switching with it (viewer#60)
useLinkFromAddress(layoutByRun.pickRun)

// The one place the theme reaches the document. Panels never receive it — they read the tokens the
// attribute selects, which is why a theme change needs no re-render anywhere else. The exception is
// a canvas, painted with values: `CandleChart.vue` observes the attribute and repaints itself.
watchEffect(() => {
  document.documentElement.dataset.theme = settings.value.theme
})

/**
 * Re-read who we are whenever the tab comes back.
 *
 * An account or a grant takes effect on the backend only across a restart of its process, and
 * nothing on a response marks that restart — no boot id, no start time, and the build version does
 * not move (confirmed by the backend 2026-09-25). So this is an approximation, and a deliberate
 * one: it is safe only because the answer decides nothing. Grants are shown, never obeyed, so a
 * stale answer costs a line of text.
 */
function readCallerWhenVisible(): void {
  if (document.visibilityState === 'visible') callerStore.load()
}

// how full the machine is, asked every few seconds while the page is in view — the menu bar shows it
const machineStore = useMachineStore()

onMounted(() => {
  callerStore.load()
  void serversStore.load()
  void vocabulary.load()
  machineStore.start()
  document.addEventListener('visibilitychange', readCallerWhenVisible)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', readCallerWhenVisible)
  machineStore.stop()
})
</script>

<template>
  <div class="app">
    <AppMenuBar />
    <PanelDock class="app-dock" />
    <StatusBar />
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background-color: var(--color-bg-base);
}

.app-dock {
  flex: 1;
  min-height: 0;
}
</style>
