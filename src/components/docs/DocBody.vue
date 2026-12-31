<script setup lang="ts">
import { computed, ref } from 'vue'
import { plainText, renderDocument } from '@/components/docs/doc_markdown'
import type { DocSpot } from '@/types/docs_view_types'

/**
 * One served document, drawn whole in the app's own forms (viewer#26): one text size, a heading told
 * by a rule or by capitals, a table and a code block scrolling in a box of their own. Its links are
 * followed inside the panel, so the component says where one leads and the host goes there.
 *
 * @param source The document as markdown.
 */
const props = defineProps<{ source: string }>()

const emit = defineEmits<{
  /** A link followed: a document by name, null for the index, and the heading it names there. */
  follow: [name: string | null, slug: string | null]
  /** A link to a heading of this same document. */
  heading: [slug: string]
}>()

const body = ref<HTMLElement | null>(null)
const html = computed(() => renderDocument(props.source))

/**
 * The heading a place names: the line it stands on, which is exact, its anchor where a link gave one,
 * or its text, which the vocabulary gives as markdown. Null for a place of neither, or one this document does not have.
 */
function headingAt(spot: DocSpot): HTMLElement | null {
  const headings = [...body.value?.querySelectorAll<HTMLElement>('[data-heading]') ?? []]
  const words = spot.heading === undefined ? null : plainText(spot.heading)
  return headings.find(entry => spot.line !== undefined && entry.dataset['line'] === String(spot.line))
    ?? headings.find(entry => spot.slug !== undefined && entry.dataset['heading'] === spot.slug)
    ?? headings.find(entry => words !== null && entry.textContent?.trim() === words)
    ?? null
}

/** Marks the heading a reader was led to, since one near the end cannot be scrolled to the top. */
function mark(heading: HTMLElement | null): void {
  body.value?.querySelector('.doc-landed')?.classList.remove('doc-landed')
  heading?.classList.add('doc-landed')
}

defineExpose({ headingAt, mark })

function followed(event: Event): void {
  const link = (event.target as Element).closest<HTMLElement>('.doc-link')
  if (!link) return
  event.preventDefault()
  const { doc, slug } = link.dataset
  if (doc === undefined) emit('heading', slug ?? '')
  else emit('follow', doc || null, slug ?? null)
}
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- markdown-it output with HTML in the source escaped -->
  <div ref="body" class="doc-body" @click="followed" @keydown.enter="followed" v-html="html" />
</template>

<style scoped>
/* read line by line, so the measure stops before the eye loses the next one; tables and code take
   what the panel gives */
.doc-body {
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
}

.doc-body :deep(p),
.doc-body :deep(ul),
.doc-body :deep(ol),
.doc-body :deep(blockquote) {
  max-width: 100ch;
  margin: 0 0 var(--space-sm);
}

.doc-body :deep(ul),
.doc-body :deep(ol) {
  padding-left: var(--space-lg);
}

.doc-body :deep(li > ul),
.doc-body :deep(li > ol) {
  margin-bottom: 0;
}

.doc-body :deep(blockquote) {
  padding-left: var(--space-sm);
  border-left: 2px solid var(--color-border);
  color: var(--color-text-secondary);
}

/* a part of the document: the rule through the middle, the form `RuleHeading` gives a panel's blocks */
.doc-body :deep(h2) {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  margin: var(--space-md) 0 var(--space-sm);
  font-weight: normal;
}

.doc-body :deep(h2)::before,
.doc-body :deep(h2)::after {
  content: '';
  flex: 1 0 var(--space-md);
  border-top: 1px solid var(--color-border);
}

/* a part of a part: capitals, as a figure block is headed */
.doc-body :deep(h3) {
  margin: var(--space-sm) 0 var(--space-xs);
  font-weight: normal;
  text-transform: uppercase;
  color: var(--color-text-secondary);
}

.doc-body :deep(h4),
.doc-body :deep(h5),
.doc-body :deep(h6) {
  margin: var(--space-sm) 0 var(--space-xs);
}

/* where a passage or a link led: "here it is", in the role and the dash of every such mark */
.doc-body :deep(.doc-landed) {
  outline: 1px dashed var(--color-annotation);
  outline-offset: 2px;
}

.doc-body :deep(.doc-link) {
  color: var(--color-accent);
  cursor: pointer;
  text-decoration: none;
}

.doc-body :deep(.doc-link:hover) {
  text-decoration: underline;
}

.doc-body :deep(.doc-link:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

/* the prose is monospaced already, so code is told by its surface */
.doc-body :deep(code) {
  font-family: monospace;
  font-size: inherit;
  background-color: var(--color-bg-elevated);
  border-radius: 3px;
  padding: 0 0.3em;
}

.doc-body :deep(pre) {
  margin: 0 0 var(--space-sm);
  padding: var(--space-sm);
  overflow-x: auto;
  background-color: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: 4px;
}

.doc-body :deep(pre code) {
  padding: 0;
  background: none;
  overflow-wrap: normal;
}

.doc-body :deep(.doc-table) {
  margin: 0 0 var(--space-sm);
  overflow-x: auto;
}

.doc-body :deep(table) {
  border-collapse: collapse;
}

/* a floor for each column: in a narrow panel the table scrolls before its words break apart */
.doc-body :deep(th),
.doc-body :deep(td) {
  min-width: 8ch;
  max-width: 70ch;
  padding: var(--space-xs) var(--space-sm);
  border-bottom: 1px solid var(--color-border);
  text-align: left;
  vertical-align: top;
  overflow-wrap: normal;
}

.doc-body :deep(th) {
  font-weight: normal;
  color: var(--color-text-secondary);
}
</style>
