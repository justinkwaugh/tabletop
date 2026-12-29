<script lang="ts">
    import { modal } from '@tabletop/frontend-components'
    import {
        DEALERS,
        DIMENSIONS,
        DIMENSION_NAMES,
        GANTT_CLOCK,
        LAST_ASSEMBLY,
        LAST_YEAR,
        PRICES,
        RESEARCH_CLOCKS,
        RESEARCH_TRACKS,
        STATIONS,
        STATION_NAMES,
        StationKind,
        VEHICLES,
        VEHICLE_BONUS,
        VEHICLE_NAMES
    } from '@tabletop/horseless-carriage'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ClockMark from '$lib/pieces/ClockMark.svelte'
    import StationIcon from '$lib/pieces/StationIcon.svelte'
    import VehicleMark from '$lib/pieces/VehicleMark.svelte'

    const session = getGameSession()
    const { works } = session
    const brand = $derived((session.me ?? session.host).brand)
    const close = () => (session.aidOpen = false)

    const PHASES = [
        {
            name: 'Research',
            text: 'Each of your research departments moves one marker up one level: yours or another player’s. You can move each marker once a year.'
        },
        {
            name: 'Focus',
            text: 'Players choose garages, starting with whoever has the most Gantt charts. A garage costs all your charts. If you keep them, you get a garage nobody chose. Low numbers build first, play cards first and do research first next year. High numbers sell first.'
        },
        {
            name: 'Building',
            text: 'Everyone plans at the same time: add pieces to your factory, then place one new floor. Plans are built in garage order, so the first player gets the last piece if two players want it.'
        },
        {
            name: 'Offices',
            text: 'You get one Gantt chart for each of your planning departments. Each dealership then shows what it can sell this year.'
        },
        {
            name: 'Sales',
            text: 'Players take turns, starting with the highest garage. On your turn, one of your dealerships sells to every buyer it can serve in one niche. This goes on until nobody can sell.'
        },
        {
            name: 'Closing',
            text: `The game ends if the time card has run out, or after year ${LAST_YEAR}. The richest player wins. Ties go to the player who sells first.`
        },
        {
            name: 'Expectations',
            text: 'The spec that has been in the market longest leaves, and its minimum goes up. The spec with the most research above its minimum takes its place.'
        },
        {
            name: 'Demand',
            text: 'Everyone plays a card in a quadrant of the market. Every year, each spark adds one buyer to its niche, until there are two buyers for each spark. A few more buyers are drawn at random. Then the prices are set for next year.'
        }
    ] as const
    function zoneOf(
        type: (typeof DEALERS)[number] | (typeof RESEARCH_TRACKS)['speed'][number]['station']
    ) {
        const station = STATIONS[type]
        return station.kind === StationKind.Technology ? station.zone : ''
    }
</script>

{#if session.aidOpen}
    <dialog
        aria-label="Player aid"
        {@attach modal}
        onclose={close}
        onclick={({ target, currentTarget }) => {
            if (target === currentTarget) close()
        }}
    >
        <div class="sheet">
            <header>
                <h2>Player aid</h2>
                <button type="button" class="hc-button small" onclick={close}>Close</button>
            </header>
            <div class="body">
                <section>
                    <h3>The steps of a year</h3>
                    <ol>
                        {#each PHASES as { name, text } (name)}
                            <li><b>{name}</b> {text}</li>
                        {/each}
                    </ol>
                </section>
                <section>
                    <h3>Your factory</h3>
                    <ul>
                        <li>
                            Every piece must connect to a loading bay, directly or through other
                            pieces. Keep the squares in front of a loading bay empty.
                        </li>
                        <li>
                            You can build what you have researched. You can also build what enough
                            other players have researched: one of them if you build first, two if
                            you build second, and so on.
                        </li>
                        <li>
                            Each mainline needs a dealership next to it, and each dealership needs a
                            mainline next to it.
                        </li>
                        <li>
                            A technology must connect to a side of a mainline with the same letter,
                            directly or through other technologies with that letter. Together they
                            form a zone. A zone can have each technology only once.
                        </li>
                        <li>
                            Each technology needs at least one arrow next to it, and each arrow
                            raises one spec by 1. A mainline’s value for a spec is the number of
                            arrows of that color in its zones.
                        </li>
                        <li>
                            Each mainline makes as many cars a year as your assembly capacity. Only
                            you can raise it, with research. {session.introductory
                                ? 'In this introductory game, every mainline makes normal cars.'
                                : ''}
                        </li>
                        <li>
                            If a dealership is next to several mainlines, the lowest value counts
                            for each spec.
                        </li>
                        <li>
                            A dealership sells in a window of 1×2 niches. One marketing department
                            next to it makes the window 2×2, and two make it 3×3. A dealership below
                            any minimum cannot sell.
                        </li>
                    </ul>
                    <h3>The time card</h3>
                    <p>
                        The time card loses an hour when a marker reaches level {RESEARCH_CLOCKS.join(
                            ' or '
                        )} on a research track, when an assembly capacity reaches {LAST_ASSEMBLY},
                        when a player gets to {GANTT_CLOCK} Gantt charts, and for each clock on a card
                        played in Demand. Once it runs out, the game ends after the next sales.
                    </p>
                    <h3>Prices</h3>
                    <p class="prices">
                        Price per car, from the highest segment that has buyers: {PRICES.map(
                            (price) => `$${price}`
                        ).join(', ')}
                        {#each VEHICLES as vehicle (vehicle)}
                            {#if VEHICLE_BONUS[vehicle] > 0 && !session.introductory}
                                <span
                                    ><VehicleMark {vehicle} size={29} /> +${VEHICLE_BONUS[vehicle]} for
                                    {VEHICLE_NAMES[vehicle].many}</span
                                >
                            {/if}
                        {/each}
                    </p>
                </section>
                <section class="tracks">
                    <h3>What each research level unlocks</h3>
                    <div class="table">
                        {#each DIMENSIONS as dimension (dimension)}
                            <b style:background="var(--hc-{dimension})"
                                >{DIMENSION_NAMES[dimension]}</b
                            >
                            {#each RESEARCH_TRACKS[dimension] as { level, station, clock } (level)}
                                <span class:closed={!works.isAccessible(station)}>
                                    <StationIcon type={station} {brand} cell={9} />
                                    <small
                                        >{level}
                                        {STATION_NAMES[station]}&nbsp;<i>{zoneOf(station)}</i
                                        >{#if clock}&nbsp;<ClockMark size={12} />{/if}</small
                                    >
                                </span>
                            {/each}
                        {/each}
                    </div>
                </section>
            </div>
        </div>
    </dialog>
{/if}

<style>
    dialog {
        width: min(1180px, 100vw - 16px);
        max-width: none;
        max-height: calc(100dvh - 16px);
        margin: auto;
        padding: 0;
        border: 4px solid var(--hc-ink);
        border-radius: 7px;
        overflow: hidden;
        color: var(--hc-ink);
        background: var(--hc-cream);
    }

    dialog::backdrop {
        background: rgb(20 19 18 / 0.65);
    }

    .sheet {
        display: flex;
        flex-direction: column;
        max-height: calc(100dvh - 24px);
    }

    header {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px 9px 18px;
        color: var(--hc-on-belt);
        background: var(--hc-ink);
    }

    h2 {
        margin: 0;
        font-family: var(--hc-display);
        font-size: 25px;
        font-weight: 400;
        line-height: 1.2;
    }

    h3 {
        align-self: flex-start;
        margin: 0;
        padding: 0 11px 2px;
        border-radius: 4px;
        font-family: var(--hc-display);
        font-size: 18px;
        font-weight: 400;
        line-height: 1.45;
        color: var(--hc-ink);
        background: var(--hc-gold);
    }

    * + h3 {
        margin-top: 8px;
    }

    .body {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px 30px;
        min-height: 0;
        padding: 12px 16px 16px;
        overflow-y: auto;
        overscroll-behavior: contain;
        scrollbar-width: thin;
        scrollbar-color: var(--hc-ink-off) transparent;
    }

    section {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
    }

    ol,
    ul {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0;
        padding-left: 21px;
        font-size: 17px;
        line-height: 1.3;
    }

    ol {
        list-style: decimal;
    }

    ul {
        list-style: square;
    }

    li b {
        font-family: var(--hc-display);
        font-size: 15px;
        font-weight: 400;
    }

    p {
        margin: 0;
        font-size: 17px;
        line-height: 1.3;
    }

    .prices {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 18px;
    }

    .tracks {
        grid-column: 1 / -1;
    }

    .table {
        display: grid;
        grid-template-columns: 94px repeat(6, minmax(0, 1fr));
        gap: 4px 6px;
        align-items: stretch;
    }

    .table > b {
        display: grid;
        place-items: center;
        font-family: var(--hc-display);
        font-size: 14px;
        font-weight: 400;
        color: #fff;
    }

    .table > span {
        display: flex;
        gap: 6px;
        align-items: center;
        min-height: 44px;
        padding: 3px 6px;
        border: 1px solid var(--hc-rule);
        background: var(--hc-cream);
    }

    .closed :global(img) {
        filter: grayscale(1);
        opacity: 0.5;
    }

    small {
        font-size: 15px;
        line-height: 1.1;
    }

    i {
        font-family: var(--hc-display);
        font-style: normal;
    }

    @media (width < 780px) {
        .body {
            grid-template-columns: 1fr;
            padding: 10px 12px 14px;
        }

        .table {
            grid-template-columns: 1fr 1fr;
        }

        .table > b {
            grid-column: 1 / -1;
            min-height: 26px;
        }
    }
</style>
