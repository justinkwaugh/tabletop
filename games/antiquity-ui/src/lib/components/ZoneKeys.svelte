<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
    const { land } = session
</script>

<fieldset>
    <legend>Zones</legend>
    {#each session.gameState.players as { playerId } (playerId)}
        {@const shown = land.shownZones.includes(playerId)}
        <button
            type="button"
            aria-pressed={shown}
            aria-label="Zone of control of {session.getPlayerName(playerId)}"
            title={session.getPlayerName(playerId)}
            style:--fill={session.colorOf(playerId)}
            onclick={() => land.toggleZone(playerId)}><span class="mark" class:shown></span></button
        >
    {/each}
</fieldset>

<style>
    fieldset {
        display: flex;
        align-items: center;
        gap: 5px;
        margin: 0;
        padding: 0;
        border: 0;
    }

    legend {
        float: left;
        margin-right: 5px;
        padding: 0;
        font-size: 16px;
        font-weight: 700;
        color: var(--aq-on-table-quiet);
    }

    button {
        padding: 5px;
        border: 1px solid #17120d;
        border-radius: 3px;
        background: var(--aq-paper-low);
    }

    button[aria-pressed='true'] {
        background: var(--aq-paper-bright);
    }

    .mark {
        display: block;
        width: 16px;
        height: 16px;
        border: 4px solid var(--fill);
        outline: 1px solid #17120d;
    }

    .mark.shown {
        background: var(--fill);
    }

    @media (hover: hover) {
        button:hover {
            background: var(--aq-paper-bright);
        }
    }

    @container game (width < 780px) {
        fieldset {
            display: grid;
            grid-template-columns: auto auto;
            justify-content: end;
            gap: 4px;
        }

        legend {
            position: absolute;
            overflow: hidden;
            width: 1px;
            height: 1px;
            clip-path: inset(50%);
        }

        button {
            padding: 6px;
        }
    }
</style>
