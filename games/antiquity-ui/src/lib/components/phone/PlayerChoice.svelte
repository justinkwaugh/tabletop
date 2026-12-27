<script lang="ts">
    import type { HydratedAntiquityPlayerState } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Man from '../Man.svelte'
    import RailPopup from './RailPopup.svelte'

    let { players, onclose }: { players: HydratedAntiquityPlayerState[]; onclose: () => void } =
        $props()

    const session = getGameSession()
</script>

<RailPopup low {onclose}>
    <h3>Choose a player</h3>
    {#each players as player (player.playerId)}
        <button
            type="button"
            aria-pressed={player.playerId === session.host.playerId}
            disabled={!player.hasCities}
            onclick={() => {
                session.visit(player.playerId)
                onclose()
            }}
        >
            <Man fill={session.colorOf(player.playerId)} size={19} />
            <span class="name">{session.getPlayerName(player.playerId)}</span>
        </button>
    {/each}
</RailPopup>

<style>
    button[aria-pressed='true'] {
        background: var(--aq-paper-bright);
    }

    button:disabled {
        color: var(--aq-ink-off);
    }
</style>
