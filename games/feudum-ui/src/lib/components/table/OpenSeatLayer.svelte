<script lang="ts">
    import PlayerState from '$lib/components/PlayerState.svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Scrim from './Scrim.svelte'

    /** From the displayed state, so it works in History View. */
    let { playerId, onClose, sheet }: { playerId: string; onClose: () => void; sheet?: number } =
        $props()

    const gameSession = getGameSession()
</script>

<Scrim label="{gameSession.getPlayerName(playerId)}'s seat" layer="seat" {onClose} {sheet}>
    <div
        class="open-seat"
        class:on-sheet={sheet !== undefined}
        style:--sheet={sheet === undefined ? undefined : `${sheet}dvh`}
        data-open-seat={playerId}
    >
        <PlayerState {playerId} reading />
    </div>
</Scrim>

<style>
    .open-seat {
        --close-room: 2.5rem;
        width: min(600px, calc(100vw - 32px));
        padding-top: var(--close-room);
    }

    .open-seat.on-sheet {
        --seat-room: calc(var(--sheet) - var(--close-room) - env(safe-area-inset-bottom, 0px));
        width: 100%;
        padding-inline: 8px;
    }
</style>
