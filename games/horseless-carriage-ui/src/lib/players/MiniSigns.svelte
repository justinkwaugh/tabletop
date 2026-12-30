<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BrandMark from '$lib/pieces/BrandMark.svelte'
    import SeatLamp from './SeatLamp.svelte'
    import { seatNote } from './seatNotes.js'

    // The posters small and in one row for a phone, where they are the way to a rival's factory. The
    // color and the piece stand for the company, as there is no room for its player's name.
    const session = getGameSession()
    const players = $derived(session.gameState.inEngineeringOrder())
    const shownId = $derived(
        session.place === 'factory' ? session.host.playerId : session.me?.playerId
    )
</script>

<div class="signs" class:many={players.length > 4} style:--count={players.length}>
    {#each players as player (player.playerId)}
        {@const { playerId, wealth } = player}
        {@const name = session.getPlayerName(playerId)}
        {@const note = seatNote(session, player)}
        <button
            type="button"
            class:shown={playerId === shownId}
            aria-label="Factory of {name}"
            title={name}
            aria-pressed={session.place === 'factory' && playerId === session.host.playerId}
            onclick={() => session.visit(playerId)}
        >
            <span class="band" style:background={session.colorOf(playerId)}
                >{#if note}<span class="lamp"><SeatLamp {note} size={11} /></span>{/if}</span
            >
            <span class="row">
                <BrandMark {playerId} size={players.length > 4 ? 12 : 16} />
                <b>${wealth}</b>
            </span>
        </button>
    {/each}
</div>

<style>
    .signs {
        display: grid;
        flex: 1;
        grid-template-columns: repeat(var(--count), minmax(0, 1fr));
        gap: 5px;
        min-width: 0;
    }

    button {
        display: flex;
        flex-direction: column;
        min-width: 0;
        height: 36px;
        overflow: hidden;
        border: 2.5px solid var(--hc-ink);
        border-radius: 5px;
        color: var(--hc-on-belt);
        background: var(--hc-ink);
    }

    .shown {
        outline: 2.5px solid var(--hc-pick);
    }

    .band {
        display: flex;
        flex: none;
        justify-content: flex-end;
        height: 10px;
    }

    .lamp {
        display: grid;
        place-items: center;
        width: 19px;
        background: var(--hc-ink);
    }

    .row {
        display: flex;
        flex: 1;
        gap: 2px;
        align-items: center;
        padding: 0 4px;
    }

    b {
        margin-left: auto;
        font-family: var(--hc-display);
        font-size: 13.5px;
        line-height: 1.2;
    }

    .many .row {
        gap: 1px;
        padding-inline: 2px;
    }

    .many b {
        font-size: 11.5px;
        letter-spacing: -0.03em;
    }

    /* On its side a phone has the posters themselves beside the table. */
    @media (height < 480px) and (orientation: landscape) {
        .signs {
            display: none;
        }
    }
</style>
