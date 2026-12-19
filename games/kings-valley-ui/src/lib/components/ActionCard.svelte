<script lang="ts">
    import { Color } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'

    const session = getGameSession()

    // Whose colours it wears: the side to move, or at the end the winner's.
    const playerId = $derived(
        session.gameState.result !== undefined
            ? session.gameState.winningPlayerIds[0]
            : session.gameState.turnManager.currentTurn()?.playerId
    )
    const dragon = $derived(playerId !== undefined && session.sideOf(playerId) === Color.Black)
</script>

<!-- A plaque of dark stone inlaid in the colours of the side to move: the gold of the pieces'
     trim for the Stag, crimson for the Dragon. It belongs to neither board's colours, so it sits
     as well over the throne room as over the Trident. -->
<div class="action-card" class:dragon>
    <span class="stud left" aria-hidden="true"></span>
    <ActionPanel />
    <span class="stud right" aria-hidden="true"></span>
</div>

<style>
    .action-card {
        --inlay: #c49a3c;
        --accent: #e2b43c;
        --kv-ink: #eadfcd;
        --kv-ink-quiet: #b3a891;
        position: relative;
        width: calc(100% - 16px);
        max-width: 640px;
        margin: 0 auto 4px;
        border-radius: 3px;
        background: linear-gradient(175deg, #2e2a25 0%, #1d1a17 60%, #151311 100%);
        box-shadow:
            inset 0 0 0 1px #0b0a09,
            inset 0 0 0 4px #24201c,
            inset 0 0 0 5px var(--inlay),
            0 3px 0 #0b0a09,
            0 6px 14px rgb(0 0 0 / 0.55);
        font-family:
            'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, 'Noto Serif',
            serif;
    }

    /* Crimson is dark on dark stone: the Dragon's is a brighter red, the names in it lifted on a
       faint glow of their own. */
    .action-card.dragon {
        --inlay: #b3262a;
        --accent: #ff5a4c;
    }

    .action-card :global(.panel) {
        padding-inline: 36px;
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

    /* A diamond at each end, set into the inlay's colour. */
    .stud {
        position: absolute;
        top: 50%;
        width: 9px;
        height: 9px;
        background: var(--accent);
        transform: translateY(-50%) rotate(45deg);
        box-shadow:
            0 0 0 2px #151311,
            0 0 0 3px rgb(255 255 255 / 0.08);
    }

    .stud.left {
        left: 22px;
    }

    .stud.right {
        right: 22px;
    }

    @media (max-width: 639px) {
        .action-card :global(.panel) {
            padding-inline: 28px;
            font-size: 16px;
        }

        .stud.left {
            left: 15px;
        }

        .stud.right {
            right: 15px;
        }
    }
</style>
