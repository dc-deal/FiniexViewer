<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { rowKey } from '@/api/list_key'
import AppButton from '@/components/base/AppButton.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import HelpTip from '@/components/base/HelpTip.vue'
import LoadingLine from '@/components/base/LoadingLine.vue'
import SearchField from '@/components/base/SearchField.vue'
import DocBody from '@/components/docs/DocBody.vue'
import DocSearchList from '@/components/docs/DocSearchList.vue'
import { plainText, snippetText } from '@/components/docs/doc_markdown'
import { useViewDocument } from '@/composables/use_panel_view'
import { useDocsStore } from '@/stores/docs_store'
import type { DocRow, DocSpot } from '@/types/docs_view_types'
import { plural, t } from '@/translate'

/**
 * FiniexTestingIDE's documentation, read inside the viewer (viewer#26): the index of what the server
 * carries, its search, and one document at a time. The words are theirs and arrive as they are; the
 * panel decides only how they stand and how a reader moves between them.
 *
 * The document on show is kept with the panel, so a reload finds it again. The way back and the
 * question asked live with this mount.
 */
const docs = useDocsStore()
const { index, indexError, texts, textErrors, answer, searchError, searching, wanted } = storeToRefs(docs)

/** Room above a heading the reader is led to, so the mark around it is whole. */
const HEADROOM_PX = 6

/** How many steps the way back holds. */
const TRAIL = 50

/** Where a reader stood: a document or the list, what was asked, and how far down. */
interface Place {
  name: string | null
  query: string
  top: number
}

const name = useViewDocument()
const query = ref('')
const trail = ref<Place[]>([])
const area = ref<HTMLElement | null>(null)
const body = ref<InstanceType<typeof DocBody> | null>(null)
/** Where to stand once what was asked for is drawn; null while the reader scrolls on their own. */
const landing = ref<DocSpot | null>(null)

void docs.loadIndex()
watch(name, wanted => { if (wanted !== null) void docs.read(wanted) }, { immediate: true })
onUnmounted(() => docs.search(''))

const titles = computed(() => new Map(index.value?.documents.map(entry => [entry.name, entry.title])))
const source = computed(() => name.value === null ? null : texts.value.get(name.value) ?? null)
const sourceError = computed(() => name.value === null ? null : textErrors.value.get(name.value) ?? null)
const asked = computed(() => query.value.trim() !== '')

const documents = computed<DocRow[]>(() => index.value?.documents.map(entry => ({
  key: rowKey(entry, index.value!.key),
  document: entry.name,
  title: entry.title,
  source: null,
  text: plainText(entry.summary),
  spot: {},
})) ?? [])

const passages = computed<DocRow[]>(() => answer.value?.hits.map(hit => ({
  key: rowKey(hit, answer.value!.key),
  document: hit.document,
  title: plainText(hit.heading),
  source: titles.value.get(hit.document) ?? hit.document,
  text: snippetText(hit.snippet, hit.heading),
  spot: { line: hit.line },
})) ?? [])

/** What stands in the panel's line: the document's title, or how much the list holds. */
const heading = computed(() => {
  if (name.value !== null) return titles.value.get(name.value) ?? name.value
  if (asked.value) return answer.value ? plural(passages.value.length, 'passage', 'passages') : ''
  return index.value ? plural(documents.value.length, 'document', 'documents') : ''
})

function here(): Place {
  return { name: name.value, query: query.value, top: area.value?.scrollTop ?? 0 }
}

function go(to: string | null, spot: DocSpot): void {
  trail.value = [...trail.value, here()].slice(-TRAIL)
  name.value = to
  landing.value = spot
}

function ask(text: string): void {
  if (text === query.value) return
  // typed over a document, the question leads back to the list, and the way back to the document
  if (name.value !== null) go(null, {})
  query.value = text
  docs.search(text)
}

function back(): void {
  const place = trail.value.at(-1)
  if (!place) return
  trail.value = trail.value.slice(0, -1)
  name.value = place.name
  if (place.query !== query.value) {
    query.value = place.query
    docs.search(place.query)
  }
  landing.value = { top: place.top }
}

function toIndex(): void {
  go(null, {})
  query.value = ''
  docs.search('')
}

function follow(to: string | null, slug: string | null): void {
  if (to === null) toIndex()
  else go(to, slug === null ? {} : { slug })
}

function toHeading(slug: string): void {
  go(name.value, { slug })
}

/** A word's *More*, asked for in another panel: one step like any other, so Back leads out of it. */
watch(wanted, place => {
  if (!place) return
  docs.want(null)
  go(place.document, { heading: place.heading })
}, { immediate: true })

/** Stands where the last step led, once it is drawn: a document when its text is there, an answer when it is. */
watch([landing, source, searching], () => {
  const spot = landing.value
  const coming = name.value !== null ? source.value === null : asked.value && searching.value
  if (!spot || !area.value || coming) return
  landing.value = null
  const target = body.value?.headingAt(spot) ?? null
  body.value?.mark(target)
  area.value.scrollTop = target
    ? area.value.scrollTop + target.getBoundingClientRect().top - area.value.getBoundingClientRect().top - HEADROOM_PX
    : spot.top ?? 0
}, { flush: 'post' })
</script>

<template>
  <div class="documentation-view">
    <SearchField class="doc-search" :model-value="query" :placeholder="t('Search the documentation')" @update:model-value="ask" />

    <div class="doc-line">
      <HelpTip id="documentation-back">
        <AppButton size="compact" data-action="back" :disabled="!trail.length" @click="back()">{{ t('Back') }}</AppButton>
      </HelpTip>
      <span class="doc-heading">{{ heading }}</span>
      <HelpTip id="documentation-index">
        <AppButton size="compact" data-action="index" :disabled="name === null && !asked" @click="toIndex()">{{ t('Index') }}</AppButton>
      </HelpTip>
    </div>

    <div ref="area" class="doc-area">
      <template v-if="name !== null">
        <p v-if="sourceError" class="notice error-msg">
          <AppIcon name="status-error" class="notice-mark" /> {{ t('This document could not be read') }}: {{ sourceError }}
        </p>
        <LoadingLine v-else-if="source === null" />
        <DocBody v-else ref="body" :source="source" @follow="follow" @heading="toHeading" />
      </template>

      <template v-else-if="asked">
        <p v-if="searchError" class="notice error-msg">
          <AppIcon name="status-error" class="notice-mark" /> {{ t('The search was refused') }}: {{ searchError }}
        </p>
        <LoadingLine v-else-if="!answer" />
        <div v-else :aria-busy="searching || undefined">
          <p v-if="answer.terms_not_matched.length" class="hint" data-unmatched>
            {{ t('No document uses') }}: {{ answer.terms_not_matched.join(', ') }}
          </p>
          <p v-if="!passages.length" class="hint" data-nothing>
            {{ t('Nothing matched in') }} {{ plural(answer.passages_searched, 'passage', 'passages') }}
          </p>
          <DocSearchList :rows="passages" @open="row => go(row.document, row.spot)" />
        </div>
      </template>

      <template v-else>
        <p v-if="indexError" class="notice error-msg">
          <AppIcon name="status-error" class="notice-mark" /> {{ t('The documentation could not be read') }}: {{ indexError }}
        </p>
        <LoadingLine v-else-if="!index" />
        <DocSearchList v-else :rows="documents" @open="row => go(row.document, row.spot)" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.documentation-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
  height: 100%;
  padding: var(--space-sm) var(--space-sm) 0;
  font-family: monospace;
  font-size: var(--font-size-sm);
}

.doc-search {
  flex: none;
}

/* one line in every state, so nothing beneath it moves from the list to a document and back */
.doc-line {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-sm);
}

.doc-heading {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-text-primary);
}

/* what the reader came for scrolls beneath the search, its track held free */
.doc-area {
  flex: 1;
  min-height: 0;
  padding-bottom: var(--space-sm);
  overflow-y: auto;
  scrollbar-gutter: stable;
}

.hint {
  margin: 0;
  padding: var(--space-xs) var(--space-sm);
  color: var(--color-text-secondary);
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: var(--space-xs);
  margin: 0;
}

.notice-mark {
  flex-shrink: 0;
  margin-top: 0.15em;
}

.error-msg {
  color: var(--color-error);
}
</style>
