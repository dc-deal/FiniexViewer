<script setup lang="ts">
import { ref } from 'vue'

/**
 * The field a list is searched with: the facet bar's, and the documentation's. What the text means
 * is the host's — it narrows the rows it holds, or it is asked of the server.
 *
 * @param placeholder What the search looks through; it names the field to a screen reader too.
 */
defineProps<{ placeholder: string }>()

const text = defineModel<string>({ default: '' })

const field = ref<HTMLInputElement | null>(null)
defineExpose({ focus: () => field.value?.focus() })
</script>

<template>
  <input
    ref="field"
    class="search-field"
    type="search"
    :value="text"
    :placeholder="placeholder"
    :aria-label="placeholder"
    @input="text = ($event.target as HTMLInputElement).value"
  >
</template>

<style scoped>
.search-field {
  min-width: 0;
  background-color: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  color: var(--color-text-primary);
  padding: 2px var(--space-sm);
  font-family: monospace;
  font-size: var(--font-size-sm);
  outline: none;
}

.search-field:focus {
  border-color: var(--color-accent);
}
</style>
