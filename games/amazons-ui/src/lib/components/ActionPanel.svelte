<script lang="ts">
    import { Color } from '@tabletop/common'
    import { squareName } from '@tabletop/amazons'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { historyEntries } from '$lib/history/historyEntries.js'
    import HistoryEntryLine from './HistoryEntryLine.svelte'
    import { holdTallest } from './holdTallest.js'
    import GameEndPanel from './GameEndPanel.svelte'
    import AmazonIcon from './AmazonIcon.svelte'

    const session = getGameSession()

    // The ending takes the panel's place, so the height it holds keeps the board still.
    const ended = $derived(session.gameState.result !== undefined && !session.isViewingHistory)
    const acting = $derived(session.canMove || session.canShoot)
    // The turn's three steps, each marked as the board marks it: one of your amazons to choose,
    // the coin to move her, the target to shoot.
    const mine = $derived(session.myPlayer ? session.colorOf(session.myPlayer.id) : undefined)
    const step = $derived(session.shooter ? 'shoot' : session.chosen ? 'move' : 'choose')

    const lastEntry = $derived(historyEntries(session.actions).at(-1))
    // Once no region holds both sides, the game is as good as counted.
    const sealed = $derived.by(() => {
        const territory = session.gameState.board.territory()
        return territory.sealed ? territory : undefined
    })
</script>

<!-- One row: the last move while you wait, the prompt on your turn, the winner at the end. -->
<div class="panel" {@attach holdTallest}>
    {#if ended}
        <GameEndPanel />
    {:else}
        {#if session.isViewingHistory || !acting}
            {#if lastEntry}
                <HistoryEntryLine entry={lastEntry} brief />
            {:else}
                <span>{session.isViewingHistory ? 'The game begins' : 'Waiting for White'}</span>
            {/if}
        {:else}
            <span class="steps" aria-hidden="true">
                {#if mine !== undefined}
                    <span class="step figure" class:now={step === 'choose'}
                        ><AmazonIcon color={mine} /></span
                    >
                {/if}
                <svg class="step" class:now={step === 'move'} viewBox="-10 -10 20 20">
                    <circle r="8" class="coin-rim"></circle>
                    <circle r="5.6" class="coin-face"></circle>
                    <circle cx="-2" cy="-2.4" r="1.6" class="coin-gleam"></circle>
                </svg>
                <svg class="step" class:now={step === 'shoot'} viewBox="-10 -10 20 20">
                    <circle r="8.6" class="ring-line"></circle>
                    <circle r="8" class="ring-red"></circle>
                    <circle r="6" class="ring-cream"></circle>
                    <circle r="4.2" class="ring-red"></circle>
                    <circle r="2.4" class="ring-cream"></circle>
                    <circle r="1.1" class="ring-gold"></circle>
                </svg>
            </span>
            {#if session.shooter}
                <span>Shoot an arrow from <b>{squareName(session.shooter.square)}</b></span>
            {:else if session.chosen}
                <span>Move the amazon on <b>{squareName(session.chosen.square)}</b></span>
            {:else if session.canSwap}
                <span
                    >Choose an amazon to move, or <button
                        type="button"
                        class="inline"
                        onclick={() => session.swapColors()}>Swap</button
                    > to play White</span
                >
            {:else}
                <span>Choose an amazon to move</span>
            {/if}
        {/if}
        {#if sealed}
            <span class="sealed" title="Empty squares each side has to itself"
                >Sealed · White {sealed[Color.White]} – {sealed[Color.Black]} Black</span
            >
        {/if}
    {/if}
</div>

<style>
    .panel {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 10px;
        min-height: 50px;
        padding: 4px 16px;
        text-align: center;
        font-family: var(--amazons-inscription);
        font-size: 19px;
        letter-spacing: 0.04em;
        color: var(--amazons-ink);
    }

    /* A square named in the prompt, in the archery targets' red, edged dark as King's Valley's
       squares are: the face has no bold to set it in. */
    b {
        font-weight: normal;
        color: #b3261e;
        letter-spacing: 0.06em;
        text-shadow: 0 0 1px rgb(40 10 5 / 0.6);
    }

    /* The turn's steps at the lintel's left, the one at hand bright. Wide screens only: on a
       phone the prompt needs the row. */
    .steps {
        position: absolute;
        left: 14px;
        top: 50%;
        display: flex;
        align-items: center;
        gap: 6px;
        transform: translateY(-50%);
    }

    .step {
        width: 24px;
        height: 24px;
        opacity: 0.35;
        filter: grayscale(0.7);
        transition:
            opacity 0.2s,
            filter 0.2s;
    }

    .step.now {
        width: 32px;
        height: 32px;
        opacity: 1;
        filter: none;
    }

    .step.figure {
        width: 16px;
    }

    .step.figure.now {
        width: 20px;
    }

    .coin-rim {
        fill: var(--amazons-gold-shade);
    }

    .coin-face {
        fill: var(--amazons-gold);
    }

    .coin-gleam {
        fill: #fff1bd;
    }

    .ring-line {
        fill: #3a2414;
    }

    .ring-red {
        fill: #c9302c;
    }

    .ring-cream {
        fill: #f4ead2;
    }

    .ring-gold {
        fill: #f2c14e;
    }

    @media (max-width: 899px) {
        .steps {
            display: none;
        }
    }

    .sealed {
        padding: 0 8px;
        border-radius: 999px;
        font-size: 14px;
        font-weight: 600;
        background: var(--amazons-panel-inset);
        box-shadow: inset 0 0 0 1px var(--amazons-panel-rule);
        white-space: nowrap;
    }

    .inline {
        padding: 0 8px;
        margin-left: 2px;
        border-radius: 8px;
        font-size: inherit;
        font-weight: 600;
        color: var(--amazons-ink);
        background: var(--amazons-panel-inset);
        box-shadow:
            inset 0 0 0 1.5px var(--amazons-toggle-on),
            0 1px 2px rgb(30 25 10 / 0.25);
    }

    @media (hover: hover) {
        .inline:hover {
            background: var(--amazons-panel-hover);
        }
    }

    @media (max-width: 639px) {
        .panel {
            font-size: 17px;
            padding: 4px 8px;
        }
    }
</style>
