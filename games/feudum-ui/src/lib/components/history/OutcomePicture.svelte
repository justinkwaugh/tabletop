<script lang="ts">
    import { dummyRowColour } from '@tabletop/feudum'
    import CrossedSwords from '$lib/components/pieces/CrossedSwords.svelte'
    import KrudBarrel from '$lib/components/pieces/KrudBarrel.svelte'
    import ScoreDisc from '$lib/components/pieces/ScoreDisc.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShieldMark from '$lib/components/pieces/ShieldMark.svelte'
    import type { OutcomePart } from '$lib/model/rowParts.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CrownPath } from '$lib/utils/pieceShapes.js'
    import EpochSun from './EpochSun.svelte'
    import FightTotals from './FightTotals.svelte'
    import FinishedLines from './FinishedLines.svelte'
    import RolledDie from './RolledDie.svelte'
    import ScorePart from './ScorePart.svelte'
    import SeatDot from './SeatDot.svelte'

    let { part, size }: { part: OutcomePart; size: number } = $props()

    const gameSession = getGameSession()

    const LaurelSize = 1.35

    /** A kind of part added without its drawing does not compile. */
    function neverDrawn(missing: never): string {
        return String(missing)
    }
</script>

{#if part.kind === 'score'}
    <ScorePart of={part.of} vp={part.vp} {size} />
{:else if part.kind === 'row-marker'}
    <SeatToken
        kind="marker"
        paint={gameSession.colourPaintOf(dummyRowColour(gameSession.gameState, part.rowId))}
        size={size * 0.85}
    />
{:else if part.kind === 'bars'}
    <FinishedLines lines={part.lines} finished={part.finished} size={size * 0.8} />
{:else if part.kind === 'krud-barrel'}
    <KrudBarrel size={size * 0.9} />
{:else if part.kind === 'ask'}
    <ShieldMark paint={gameSession.paintOf(part.playerId)} size={size * 0.9} />
    <b style:--s="{size}px">?</b>
{:else if part.kind === 'swords'}
    <svg
        width={size * 0.95}
        height={size * 0.95}
        viewBox="0 0 24 24"
        overflow="visible"
        aria-hidden="true"
    >
        <CrossedSwords />
    </svg>
{:else if part.kind === 'tally'}
    <FightTotals attack={part.attack} defence={part.defence} won={part.won} {size} />
{:else if part.kind === 'die'}
    <RolledDie region={part.region} {size} />
{:else if part.kind === 'sun'}
    <EpochSun epoch={part.epoch} size={size * 1.1} />
{:else if part.kind === 'crown'}
    <svg width={size * 0.95} height={size * 0.95} viewBox="0 0 24 24" aria-hidden="true">
        <path
            d={CrownPath}
            fill={gameSession.paintOf(part.playerId).fill}
            stroke="var(--feudum-text)"
            stroke-width="1.4"
        ></path>
    </svg>
{:else if part.kind === 'laurel'}
    <ScoreDisc
        paint={gameSession.paintOf(part.playerId)}
        score={part.score}
        laurelled
        size={size * LaurelSize}
    />
{:else if part.kind === 'seats'}
    {#each gameSession.gameState.turnManager.turnOrder as playerId (playerId)}
        <span class="seat">
            <SeatDot {playerId} size={size * 0.75} />
            {#if playerId === part.winnerId}
                <ScoreDisc
                    paint={gameSession.paintOf(playerId)}
                    laurelled
                    size={size * LaurelSize}
                />
            {/if}
        </span>
    {/each}
{:else}
    {neverDrawn(part)}
{/if}

<style>
    b {
        font: 800 calc(var(--s) * 0.54) / 1 var(--feudum-font-number);
    }

    .seat {
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }

    .seat:not(:last-child) {
        margin-right: 4px;
    }
</style>
