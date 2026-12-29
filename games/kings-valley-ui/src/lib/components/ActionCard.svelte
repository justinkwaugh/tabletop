<script lang="ts">
    import { fade } from 'svelte/transition'
    import { Color } from '@tabletop/common'
    import { PlayerName } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'

    const session = getGameSession()
    const playerId = $derived(
        session.gameState.result !== undefined
            ? session.gameState.winningPlayerIds[0]
            : session.gameState.turnManager.currentTurn()?.playerId
    )
    const dragon = $derived(playerId !== undefined && session.sideOf(playerId) === Color.Black)
    const canUndo = $derived(session.hasLocalSelection || session.undoableAction !== undefined)
</script>

<!-- In neither board's colours, so it sits as well over either. Whose turn it is is set into its
     top edge, and Undo takes the place of its right-hand stud. -->
<div class="action-card" class:dragon>
    <span class="notice">
        <span class="notice-grid">
            {#if session.isViewingHistory}
                <span in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>HISTORY</span>
            {:else if session.gameState.result}
                <span in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>END OF GAME</span>
            {:else if !session.isMyTurn}
                <span in:fade={{ duration: 200 }} out:fade={{ duration: 120 }} class="whose">
                    <PlayerName
                        {playerId}
                        capitalization="uppercase"
                        possessive={true}
                        additionalClasses="tracking-[inherit]"
                    />
                    <span>TURN</span>
                </span>
            {:else}
                <span in:fade={{ duration: 200 }} out:fade={{ duration: 120 }}>YOUR TURN</span>
            {/if}
        </span>
    </span>
    <span class="end left"><span class="stud" aria-hidden="true"></span></span>
    <ActionPanel />
    <span class="end right">
        {#if canUndo}
            <button
                type="button"
                class="undo"
                aria-label="Undo"
                title="Undo"
                onclick={() => session.undo()}
                in:fade={{ duration: 150 }}
            >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 14 4 9l5-5"></path>
                    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"></path>
                </svg>
            </button>
        {:else}
            <span class="stud" aria-hidden="true"></span>
        {/if}
    </span>
</div>

<style>
    .action-card {
        --inlay: var(--kv-inlay);
        --accent: var(--kv-accent);
        position: relative;
        width: calc(100% - 16px);
        max-width: 640px;
        margin: 9px auto 4px;
        border-radius: 3px;
        background: var(--kv-stone);
        box-shadow:
            inset 0 0 0 1px #0b0a09,
            inset 0 0 0 4px #24201c,
            inset 0 0 0 5px var(--inlay),
            0 3px 0 #0b0a09,
            0 6px 14px rgb(0 0 0 / 0.55);
        font-family: var(--kv-serif);
    }

    /* Crimson is dark on dark stone: the Dragon's is a brighter red, the names in it lifted on a
       faint glow of their own. */
    .action-card.dragon {
        --inlay: #b3262a;
        --accent: #ff5a4c;
    }

    /* A small plate let into the card's top edge, framed as the card is. */
    .notice {
        position: absolute;
        top: 0;
        right: 28px;
        left: 28px;
        z-index: 1;
        width: fit-content;
        margin-inline: auto;
        padding: 2px 10px 1px;
        border-radius: 2px;
        background: var(--kv-stone);
        box-shadow:
            inset 0 0 0 1px var(--inlay),
            0 0 0 2px #0b0a09;
        color: var(--kv-ink);
        font-family: var(--kv-sans, inherit);
        font-size: 11px;
        font-weight: 700;
        line-height: 1.2;
        letter-spacing: 0.16em;
        white-space: nowrap;
        transform: translateY(-55%);
    }

    .notice-grid {
        display: grid;
    }

    .notice-grid > * {
        grid-area: 1 / 1;
        justify-self: center;
        min-width: 0;
        max-width: 100%;
    }

    /* A long name gives way to an ellipsis, keeping TURN. */
    .whose {
        display: inline-flex;
        gap: 0.35em;
    }

    .whose :global(> :first-child) {
        display: block;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    /* Clear of the plate in the top edge. */
    .action-card :global(.panel) {
        padding: 9px 50px 5px;
        font-size: 19px;
        letter-spacing: 0.03em;
    }

    .action-card :global(.panel b),
    .action-card :global(.panel .cell) {
        color: var(--accent);
    }

    .action-card.dragon :global(.panel b),
    .action-card.dragon :global(.panel .cell) {
        text-shadow:
            0 0 1px #000,
            0 0 8px rgb(255 70 50 / 0.45);
    }

    .end {
        position: absolute;
        top: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        color: var(--accent);
        transform: translateY(-50%);
    }

    /* Centred where the studs stand, clear of the frame. */
    .end.left {
        left: 12px;
    }

    .end.right {
        right: 12px;
    }

    .stud {
        width: 9px;
        height: 9px;
        background: var(--accent);
        transform: rotate(45deg);
        box-shadow:
            0 0 0 2px #151311,
            0 0 0 3px rgb(255 255 255 / 0.08);
    }

    .undo {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        border-radius: 9999px;
        color: var(--accent);
        box-shadow: inset 0 0 0 1.5px currentColor;
    }

    .undo svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    @media (hover: hover) {
        .undo:hover {
            background: color-mix(in srgb, currentColor 14%, transparent);
        }
    }

    @media (max-width: 639px) {
        .action-card :global(.panel) {
            padding: 9px 44px 5px;
            font-size: 16px;
        }

        .end.left {
            left: 10px;
        }

        .end.right {
            right: 10px;
        }
    }
</style>
