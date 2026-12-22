<script lang="ts">
    import { fade } from 'svelte/transition'
    import { Color } from '@tabletop/common'
    import { AMAZONS_PER_SIDE, type HydratedAmazonsPlayerState } from '@tabletop/amazons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import AmazonIcon from './AmazonIcon.svelte'
    import LaurelBadge from './LaurelBadge.svelte'

    let { playerState }: { playerState: HydratedAmazonsPlayerState } = $props()

    const session = getGameSession()

    const isActive = $derived(
        session.gameState.result === undefined &&
            session.gameState.activePlayerIds.includes(playerState.playerId)
    )
    const isWinner = $derived(
        session.gameState.result !== undefined &&
            session.gameState.winningPlayerIds.includes(playerState.playerId)
    )
    const color = $derived(session.colorOf(playerState.playerId))
    const white = $derived(color === Color.White)
    const territory = $derived(session.gameState.board.territory())
    const own = $derived(territory[color])
    const free = $derived(session.gameState.board.movableAmazons(color).length)
    const spoken = $derived(
        `${white ? 'White' : 'Black'}${isWinner ? ', winner' : isActive ? ', to play' : ''}: ${own} squares sealed off, ${territory.contested} contested, ${free} of ${AMAZONS_PER_SIDE} amazons free to move`
    )
</script>

<!-- A tablet cut from the player's own stone. The player to move, and the winner, wear the
     board's laurel round their portrait. -->
<div class="tablet" class:jet={!white} class:crowned={isActive || isWinner}>
    <span class="portrait">
        {#if isActive || isWinner}
            <span class="laurel" transition:fade={{ duration: 200 }}><LaurelBadge /></span>
        {/if}
        <span class="figure"><AmazonIcon {color} /></span>
    </span>
    <span class="name truncate">{session.getPlayerName(playerState.playerId)}</span>
    <span class="sr-only">{spoken}</span>
    <span class="tally" aria-hidden="true">
        <span class="count">{own}</span><span class="caption">sealed</span>
        <span class="count quiet">{free}</span><span class="caption">free</span>
    </span>
</div>

<style>
    .tablet {
        position: relative;
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 68px;
        margin-bottom: 4px;
        padding: 6px 12px 6px 8px;
        border-radius: 6px;
        background: var(--amazons-marble);
        color: var(--amazons-marble-ink);
        box-shadow:
            inset 0 0 0 1px rgb(60 50 30 / 0.3),
            inset 0 -2px 0 rgb(60 50 30 / 0.12),
            0 2px 0 #7d7462,
            0 3px 8px rgb(5 10 0 / 0.4);
    }

    .tablet.jet {
        background: var(--amazons-jet);
        color: var(--amazons-jet-ink);
        box-shadow:
            inset 0 0 0 1px rgb(255 240 200 / 0.12),
            inset 0 -2px 0 rgb(0 0 0 / 0.3),
            0 2px 0 #0b0b0d,
            0 3px 8px rgb(5 10 0 / 0.45);
    }

    /* The one to move, and the winner, edged in gold. */
    .tablet.crowned {
        box-shadow:
            inset 0 0 0 1.5px var(--amazons-gold),
            inset 0 -2px 0 rgb(60 50 30 / 0.12),
            0 2px 0 var(--amazons-gold-shade),
            0 3px 10px rgb(240 200 100 / 0.25);
    }

    .portrait {
        position: relative;
        flex-shrink: 0;
        width: 56px;
        height: 56px;
    }

    .laurel {
        position: absolute;
        inset: -4px;
    }

    .figure {
        position: absolute;
        left: 13px;
        top: -4px;
        width: 30px;
        height: 52px;
    }

    .name {
        min-width: 0;
        flex: 1;
        font-family: var(--amazons-inscription);
        font-size: 19px;
        letter-spacing: 0.04em;
        line-height: 1.2;
    }

    .tally {
        display: grid;
        grid-template-columns: max-content max-content;
        column-gap: 5px;
        row-gap: 2px;
        align-items: baseline;
    }

    /* The inscription's 0 reads as an O: counts are set in a book face's lining figures. */
    .count {
        font-family: Georgia, 'Times New Roman', serif;
        font-variant-numeric: lining-nums tabular-nums;
        font-size: 21px;
        line-height: 1;
        text-align: right;
        /* A fixed slot for two figures, the most either count reaches (92 squares at most), so
           the captions stand still. iOS Safari kept the column at the width of the counts it
           first laid out, and a count grown to two figures ran into its caption. */
        min-width: 2ch;
    }

    .count.quiet {
        font-size: 16px;
    }

    .caption {
        font-family: var(--amazons-inscription);
        font-size: 11px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        opacity: 0.7;
    }
</style>
