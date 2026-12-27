<script lang="ts">
    // A description with its cards drawn as chips.
    import type { Description } from '$lib/utils/actionDescription.js'
    import CardChip from './CardChip.svelte'

    let { description }: { description: Description } = $props()
</script>

{#each description as part, index (index)}{#if typeof part === 'string'}{part}{:else}<CardChip
            cardId={part.card}
        />{/if}{/each}
