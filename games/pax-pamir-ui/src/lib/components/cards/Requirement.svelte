<script lang="ts">
    import { MODES, type Capability } from '@tabletop/pax-pamir'
    import { starArt } from '$lib/utils/art.js'
    import { MODE_NAMES } from '$lib/utils/cardText.js'
    import { CONDITIONS, starsNeeded } from '$lib/utils/khyberText.js'

    // What a capability needs to become active: stars in the owner's tableau, or an event.
    let { capability, size = 15 }: { capability: Capability; size?: number } = $props()

    const stars = $derived(starsNeeded(capability))
    const label = $derived(
        MODES.map((mode) => ({ mode, count: stars.filter((each) => each === mode).length }))
            .filter(({ count }) => count > 0)
            .map(
                ({ mode, count }) =>
                    `${count} ${MODE_NAMES[mode]} ${count === 1 ? 'star' : 'stars'}`
            )
            .join(', ')
    )
</script>

{#if stars.length > 0}
    <span class="stars" role="img" aria-label="Needs {label}" title="Needs {label}">
        {#each stars as mode, index (index)}<img
                src={starArt(mode)}
                alt=""
                style:width="{size}px"
                style:height="{size}px"
            />{/each}
    </span>
{:else}
    {CONDITIONS[capability]?.short}
{/if}

<style>
    .stars {
        display: inline-flex;
        align-items: center;
        gap: 1px;
    }
    img {
        max-width: none;
    }
</style>
