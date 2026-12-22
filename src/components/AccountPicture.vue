<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import HoverCard from '@/components/base/HoverCard.vue'
import { accountDetails } from '@/components/account_card'
import { pictureUrl } from '@/api/api_client'
import { useCallerStore } from '@/stores/caller_store'

/**
 * The picture of the account this viewer works as, small and round in the menu bar's top-right corner
 * (contract 74; asked for by the operator, 2026-12-20). The server names it on `/caller` and serves it
 * from an open route, uncut, so the circle is drawn here. Drawn only where one is named and it
 * arrives: an account without one, a server before contract 74, or one not restarted on it, shows
 * nothing here — the status bar keeps the account's name either way.
 */
const caller = useCallerStore()
const { identity, state, readAt, displayName } = storeToRefs(caller)

const source = computed(() => {
  const named = state.value === 'ready' ? identity.value?.profile_picture : null
  return named ? pictureUrl(named) : null
})

// a picture the server named and does not serve — a 404 before its restart — draws nothing
const failed = ref(false)
watch(source, () => { failed.value = false })

const details = computed(() => accountDetails(identity.value, state.value === 'ready', readAt.value))
</script>

<template>
  <HoverCard v-if="source && !failed" :title="displayName ?? undefined" :details="details">
    <img
      class="account-picture"
      :src="source"
      :alt="displayName ?? ''"
      tabindex="0"
      data-account-picture
      @error="failed = true"
    >
  </HoverCard>
</template>

<style scoped>
/* cut to a circle here: the server's pictures are square or nearly so, and not pre-cut */
.account-picture {
  display: block;
  flex-shrink: 0;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  object-fit: cover;
}

.account-picture:focus-visible {
  outline: 1px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
