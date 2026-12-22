<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { lineColors } from '$lib/board/palette.js'
    import ActionPanel from './ActionPanel.svelte'

    const session = getGameSession()

    const playerId = $derived(
        session.gameState.result !== undefined
            ? session.gameState.winningPlayerIds[0]
            : session.gameState.activePlayerIds[0]
    )
    const line = $derived(
        playerId === undefined ? undefined : lineColors(session.colorOf(playerId))
    )
</script>

<!-- A transfer ticket, edged in the colour of the line whose turn it is. -->
<div class="action-card" style:--line={line?.line ?? 'var(--sc-accent)'}>
    <ActionPanel />
</div>

<style>
    .action-card {
        position: relative;
        width: calc(100% - 16px);
        max-width: 640px;
        margin: 0 auto 4px;
        border-radius: 4px;
        background: var(--sc-panel);
        box-shadow:
            inset 7px 0 0 var(--line),
            inset -7px 0 0 var(--line),
            inset 0 0 0 1px var(--sc-panel-edge),
            0 2px 0 rgb(0 0 0 / 0.25),
            0 5px 12px rgb(0 0 0 / 0.35);
    }

    .action-card :global(.panel) {
        padding-inline: 22px;
    }

    @media (max-width: 639px) {
        .action-card :global(.panel) {
            padding-inline: 14px;
        }
    }
</style>
