<script setup lang="ts">
import type { DocRow } from '@/types/docs_view_types'

/**
 * The documentation's list, for the index and for an answer alike: what a line opens, and beneath it
 * the words that let a reader choose — a document's own summary, or the stretch that matched and the
 * document it stands in. Two lines of them at most, so the list stays one to scan.
 *
 * @param rows The lines in the order given; an answer's is the server's, best first.
 */
defineProps<{ rows: DocRow[] }>()

const emit = defineEmits<{ open: [row: DocRow] }>()
</script>

<template>
  <ul class="doc-list">
    <li v-for="row in rows" :key="row.key">
      <button type="button" class="doc-row" :data-document="row.document" @click="emit('open', row)">
        <span class="doc-title">{{ row.title }}</span>
        <span v-if="row.source" class="doc-source"> · {{ row.source }}</span>
        <span class="doc-text">{{ row.text }}</span>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.doc-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* the whole line is the control, with the states every row that opens something has */
.doc-row {
  display: block;
  width: 100%;
  padding: var(--space-xs) var(--space-sm);
  border: none;
  border-bottom: 1px solid var(--color-border);
  background: none;
  font: inherit;
  color: var(--color-text-secondary);
  text-align: left;
}

.doc-row:hover {
  background-color: var(--color-bg-hover);
}

.doc-row:active {
  background-color: var(--color-bg-active);
}

.doc-row:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.doc-title {
  color: var(--color-accent);
}

.doc-row:hover .doc-title {
  text-decoration: underline;
}

.doc-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  max-width: 100ch;
  overflow: hidden;
}
</style>
