<script lang="ts">
    import { HAND_LIMIT } from '@tabletop/zarcana'
    import { PlayersPanel, pyramidPlayerColorPalette } from '@tabletop/card-territory-ui'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // One card per colour in turn order: what the territories it alone holds score now, its
    // hand and its stash; whoever called the end marked beside its name. Under them, how far the
    // game is from its end.
    let { onopen }: { onopen?: () => void } = $props()

    const session = getGameSession()
    const state = $derived(session.gameState)
    const factions = $derived(state.seats.map((factionId) => state.faction(factionId)))
    const left = $derived(state.lastTurnsLeft())
</script>

<PlayersPanel
    {factions}
    {onopen}
    handLimit={HAND_LIMIT}
    scoreOf={(factionId) => state.scoreOf(factionId)}
    stashCount={(factionId, size) => state.board.stash(factionId, size).length}
    labelOf={(factionId) => session.factionLabel(factionId)}
    paletteOf={(color) => pyramidPlayerColorPalette[color]}
    isTurn={(factionId) => state.turnFactionId === factionId && !state.result}
>
    {#snippet asides(factionId: number)}
        {#if state.endCallerId === factionId}<span class="aside caps">Called the end</span>{/if}
    {/snippet}
</PlayersPanel>
{#if !onopen && !state.result}
    <p class="end">
        {#if state.endCallerId !== undefined}
            The end is called: {left} turn{left === 1 ? '' : 's'} left.
        {:else if state.reshuffled}
            The deck has been reshuffled: anyone may call the end.
        {:else}
            The end may be called once the deck has been reshuffled.
        {/if}
    </p>
{/if}

<style>
    .end {
        margin: 6px 4px 0;
        font-size: 12px;
        color: var(--ct-ink-quiet);
    }
</style>
