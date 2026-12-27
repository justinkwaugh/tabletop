<script lang="ts">
    // A description with its cards and Kings drawn as chips.
    import type { Description } from '$lib/utils/actionDescription.js'
    import CardChip from './CardChip.svelte'
    import KingChip from './KingChip.svelte'

    let { description }: { description: Description } = $props()
</script>

{#each description as part, index (index)}{#if typeof part === 'string'}{part}{:else if 'card' in part}<CardChip
            cardId={part.card}
        />{:else}<KingChip king={part.king} />{/if}{/each}
