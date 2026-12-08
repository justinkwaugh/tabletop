<script lang="ts">
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

    let { session, playerId }: { session: EighteenXXSessionView; playerId: string } = $props()
</script>

<span class="step-actor">
    <span
        class="player-dot"
        style:background={session.playerColorValue(playerId)}
        aria-hidden="true"
    ></span>
    <span>{session.getPlayerName(playerId)}</span>
</span>

<style>
    .step-actor {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 600;
        color: var(--rail-muted, #786550);
    }
    .player-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        flex-shrink: 0;
    }
</style>
