<script lang="ts">
    import { ARTWORKS, SMALLEST_SHOW, showsAt, worksNeeded } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { showWords } from '$lib/words/showWords.js'

    // The exhibitions at a home: a frame for each size, in the color of the player who showed it.
    let { hostId, size = 24 }: { hostId: string; size?: number } = $props()

    const session = getGameSession()

    const shows = $derived(showsAt(session.gameState, hostId))
    const needed = $derived(worksNeeded(shows) ?? Infinity)
    const frames = $derived(
        Array.from({ length: ARTWORKS.length - SMALLEST_SHOW + 1 }, (_, index) => {
            const works = SMALLEST_SHOW + index
            return { works, by: shows.find((show) => show.works === works)?.playerId }
        })
    )
    const words = $derived(showWords(session, hostId))
</script>

<span class="frames" role="img" aria-label={words} title={words} style:--size="{size}px">
    {#each frames as { works, by } (works)}
        <span
            class:next={works === needed}
            class:gone={!by && works < needed}
            style:color={by && session.inkOn(by)}
            style:background={by && session.colorOf(by)}>{works}</span
        >
    {/each}
</span>

<style>
    .frames {
        display: flex;
        flex: none;
        gap: 3px;
    }

    .frames span {
        display: grid;
        place-items: center;
        width: var(--size);
        height: var(--size);
        border: 3px solid #d9a441;
        outline: 1.5px solid var(--rb-ink);
        outline-offset: -0.5px;
        font: 900 calc(var(--size) * 0.62) / 1 var(--rb-cut);
        color: var(--rb-quiet);
        background: var(--rb-board);
    }

    .frames .next {
        color: var(--rb-ink);
        background: var(--rb-paper);
    }

    .frames .gone {
        color: transparent;
        background: var(--rb-board-low);
    }
</style>
