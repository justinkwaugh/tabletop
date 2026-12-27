<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import RailPopup from './RailPopup.svelte'

    let { onclose }: { onclose: () => void } = $props()

    const session = getGameSession()
    const { land, preferences } = session
</script>

<RailPopup {onclose}>
    <h3>Zones of control</h3>
    {#each session.gameState.players as { playerId } (playerId)}
        {@const shown = land.shownZones.includes(playerId)}
        <button type="button" aria-pressed={shown} onclick={() => land.toggleZone(playerId)}
            ><span class="mark" class:shown style:--fill={session.colorOf(playerId)}></span><span
                class="name">{session.getPlayerName(playerId)}</span
            ></button
        >
    {/each}
    <h3>Map</h3>
    <div class="styles">
        {#each ['painted', 'plain'] as const as mapStyle (mapStyle)}
            <button
                type="button"
                class="style"
                aria-pressed={preferences.values.mapStyle === mapStyle}
                onclick={() => preferences.set({ mapStyle })}
                >{mapStyle === 'painted' ? 'Painted' : 'Plain'}</button
            >
        {/each}
    </div>
</RailPopup>

<style>
    button {
        color: var(--aq-ink-quiet);
    }

    button[aria-pressed='true'] {
        color: var(--aq-ink);
    }

    .mark {
        flex: none;
        width: 20px;
        height: 20px;
        border: 5px solid var(--fill);
        outline: 1px solid #17120d;
    }

    .shown {
        background: var(--fill);
    }

    .styles {
        display: grid;
        grid-template-columns: 1fr 1fr;
    }

    .style {
        justify-content: center;
        border: 1.5px solid var(--aq-rule);
    }

    .style[aria-pressed='true'] {
        border-color: var(--aq-ink);
        background: var(--aq-paper-bright);
    }
</style>
