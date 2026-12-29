<script lang="ts">
    import {
        BRAND_DETAILS,
        DIMENSIONS,
        StationType,
        VEHICLES,
        waresOf,
        type HydratedHorselessPlayerState
    } from '@tabletop/horseless-carriage'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BrandMark from '$lib/pieces/BrandMark.svelte'
    import SpecChip from '$lib/pieces/SpecChip.svelte'
    import VehicleMark from '$lib/pieces/VehicleMark.svelte'
    import { counted } from '$lib/words/counted.js'
    import PosterPrint from './PosterPrint.svelte'
    import SeatLamp from './SeatLamp.svelte'
    import { seatNote } from './seatNotes.js'

    // The advertising poster of a player's company. A press opens their factory.
    let { player, onvisit }: { player: HydratedHorselessPlayerState; onvisit: () => void } =
        $props()
    const session = getGameSession()
    const { playerId } = $derived(player)

    const wares = $derived.by(() => {
        const counts = waresOf(session.gameState, player)
        return VEHICLES.map((vehicle) => ({ vehicle, count: counts[vehicle] })).filter(
            ({ count }) => count > 0
        )
    })
    const note = $derived(seatNote(session, player))
    const shown = $derived(session.place === 'factory' && session.host.playerId === playerId)
    const name = $derived(session.getPlayerName(playerId))

    // A name longer than this is set smaller, to stay clear of the piece.
    const LONG = 16
    // The more kinds of car there are for sale, the smaller each is drawn.
    const WARE_SIZES = [50, 38, 24]
</script>

<button
    type="button"
    class:shown
    aria-pressed={shown}
    aria-label="Factory of {name}"
    title="View the {BRAND_DETAILS[player.brand].name} factory"
    onclick={() => {
        session.visit(playerId)
        onvisit()
    }}
>
    <span
        class="picture"
        style:color={session.inkOn(playerId)}
        style:background={session.colorOf(playerId)}
    >
        <PosterPrint brand={player.brand} color={session.colorOf(playerId)} />
        <span class="piece"><BrandMark {playerId} line={11} /></span>
        <span class="name" class:long={name.length > LONG}>{name}</span>
        <span class="foot">
            <b>${player.wealth}</b>
            {#if wares.length > 0}
                <span class="wares" title="For sale this year">
                    {#each wares as { vehicle, count } (vehicle)}<VehicleMark
                            {vehicle}
                            {count}
                            size={WARE_SIZES[wares.length - 1]}
                        />{/each}
                </span>
            {/if}
        </span>
    </span>
    <span class="facts">
        <span class="specs" title="Research">
            {#each DIMENSIONS as dimension (dimension)}
                <SpecChip
                    {dimension}
                    value={player.level(dimension)}
                    size={21}
                    off={player.level(dimension) === 0}
                />
            {/each}
        </span>
        <span class="fact" title={counted(player.gantt, 'Gantt chart')}>
            <img src={stationArt(StationType.Planning, player.brand).href} alt="Gantt charts" />
            {player.gantt}
        </span>
        <span class="fact" title="Each mainline makes {counted(player.assembly, 'vehicle')} a year">
            <svg viewBox="0 0 24 14" aria-hidden="true"
                ><path d="M1 12H23M4 12V6H10V12M14 12V6H20V12"></path></svg
            >
            {player.assembly}
        </span>
        {#if note}
            <span class="note {note.state}"
                >{#if note.state === 'done'}<SeatLamp {note} size={13} />{/if}{note.text}</span
            >
        {/if}
    </span>
</button>

<style>
    button {
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100%;
        overflow: hidden;
        border: 3px solid var(--hc-ink);
        border-radius: 6px;
        text-align: left;
        background: var(--hc-ink);
    }

    .shown {
        outline: 3px solid var(--hc-cream);
    }

    .picture {
        position: relative;
        display: flex;
        flex: 1;
        flex-direction: column;
        justify-content: space-between;
        min-height: 0;
        padding: 5px 88px 0 11px;
        font-family: var(--hc-display);
        line-height: 1;
        white-space: nowrap;
    }

    .piece {
        position: absolute;
        inset-block: 5px;
        right: 6px;
        display: grid;
        place-items: center;
        width: 76px;
    }

    .piece :global(svg) {
        width: 100%;
        height: 100%;
        max-height: 76px;
    }

    .name {
        position: relative;
        overflow: hidden;
        font-size: 16.5px;
        line-height: 24px;
        text-overflow: ellipsis;
    }

    .long {
        font-size: 14.5px;
    }

    .foot {
        position: relative;
        display: flex;
        gap: 10px;
        align-items: flex-end;
        justify-content: space-between;
    }

    .foot > b {
        padding-bottom: 6px;
        font-size: 33px;
        font-weight: 400;
        line-height: 0.95;
    }

    @container poster (height < 116px) {
        .picture {
            padding-top: 3px;
        }

        .foot > b {
            padding-bottom: 4px;
            font-size: 26px;
        }
    }

    /* The cars drive along the edge of the black, in the ink of the poster. */
    .wares {
        --hc-family: currentColor;
        --hc-sports: currentColor;
        --hc-truck: currentColor;
        display: flex;
        gap: 6px;
        font-size: 16px;
    }

    .wares :global(.mark) {
        align-items: flex-end;
    }

    .facts {
        display: flex;
        flex: none;
        gap: 9px;
        align-items: center;
        height: 32px;
        padding: 2px 6px 0 8px;
        font-size: 17px;
        line-height: 1;
        white-space: nowrap;
        color: var(--hc-on-belt);
    }

    .specs {
        display: flex;
        gap: 2px;
    }

    .fact {
        display: flex;
        gap: 4px;
        align-items: center;
    }

    .fact img {
        height: 21px;
        border-radius: 1px;
    }

    .fact svg {
        width: 23px;
        height: 14px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.4;
    }

    .note {
        display: flex;
        gap: 4px;
        align-items: center;
        margin-left: auto;
        font-size: 15px;
    }

    .busy {
        padding: 3px 7px 4px;
        border-radius: 3px;
        color: var(--hc-ink);
        background: var(--hc-gold);
    }

    button:focus-visible {
        outline: 3px solid var(--hc-gold);
    }

    @media (hover: hover) {
        button:not(.shown):hover {
            outline: 3px solid var(--hc-on-belt-quiet);
        }
    }
</style>
