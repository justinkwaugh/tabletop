<script lang="ts">
    import type { Snippet } from 'svelte'
    import { CalledGameDescription } from '@tabletop/frontend-components'
    import {
        ASSEMBLY,
        DIMENSION_NAMES,
        QUADRANT_NAMES,
        StationType,
        VEHICLES,
        demandCard,
        type Arrival,
        type Dimension
    } from '@tabletop/horseless-carriage'
    import CardPicture from '$lib/cards/CardPicture.svelte'
    import Who from '$lib/components/Who.svelte'
    import type { IconName } from '$lib/images/icons.js'
    import { stationArt } from '$lib/images/stationArt.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BrandMark from '$lib/pieces/BrandMark.svelte'
    import ClockMark from '$lib/pieces/ClockMark.svelte'
    import LineIcon from '$lib/pieces/LineIcon.svelte'
    import SpecChip from '$lib/pieces/SpecChip.svelte'
    import StationIcon from '$lib/pieces/StationIcon.svelte'
    import VehicleMark from '$lib/pieces/VehicleMark.svelte'
    import { counted } from '$lib/words/counted.js'
    import { gathered } from './gathered.js'
    import type { EntryOf, HistoryEntry, Sale } from './historyEntries.js'

    // One step of a year on a slip of paper: its name on top, and under it a row for each player.
    let { entry, ticket = false }: { entry: HistoryEntry; ticket?: boolean } = $props()
    const session = getGameSession()

    const HEADS: Record<HistoryEntry['kind'], { icon: IconName; title: string }> = {
        year: { icon: 'flag', title: 'New year' },
        opening: { icon: 'buyer', title: 'First buyers' },
        returned: { icon: 'factory', title: 'Plan returned' },
        built: { icon: 'factory', title: 'Building' },
        charts: { icon: 'chart', title: 'Offices' },
        research: { icon: 'flask', title: 'Research' },
        focus: { icon: 'garage', title: 'Focus' },
        sales: { icon: 'tag', title: 'Sales' },
        close: { icon: 'flag', title: 'End of game' },
        expectations: { icon: 'swap', title: 'Expectations' },
        cards: { icon: 'buyer', title: 'Demand' },
        demand: { icon: 'buyer', title: 'Demand' },
        call: { icon: 'flag', title: 'End of game' }
    }
    const { icon, title } = $derived(HEADS[entry.kind])

    function tallied<T>(things: readonly T[]): [T, number][] {
        const tally = new Map<T, number>()
        for (const thing of things) tally.set(thing, (tally.get(thing) ?? 0) + 1)
        return [...tally]
    }

    // Equal wealth goes to the higher sales focus.
    function closingOrder(wealth: Record<string, number>): [string, number][] {
        return session.gameState.salesOrder
            .map((playerId): [string, number] => [playerId, wealth[playerId]])
            .toSorted((a, b) => b[1] - a[1])
    }

    function bySeller(sales: readonly Sale[]) {
        const sellers = new Map<string, Sale[]>()
        for (const sale of sales) {
            sellers.set(sale.playerId, [...(sellers.get(sale.playerId) ?? []), sale])
        }
        return [...sellers].map(([playerId, own]) => ({
            playerId,
            total: own.reduce((sum, { proceeds }) => sum + proceeds, 0),
            sold: VEHICLES.map((vehicle) => ({
                vehicle,
                count: own.reduce((sum, { sold }) => sum + sold[vehicle], 0)
            })).filter(({ count }) => count > 0)
        }))
    }

    /** The garages from the first to the last, as far as anyone stands in them. */
    function garages({ steps, order }: EntryOf<'focus'>) {
        return session.gameState.players.map((_player, slot) => {
            const taken = steps.find((step) => step.slot === slot)
            return { playerId: taken?.playerId ?? order?.[slot], charts: taken?.charts }
        })
    }

    function byVehicle(arrivals: readonly Arrival[]) {
        return VEHICLES.map((vehicle) => ({
            vehicle,
            count: arrivals
                .filter((arrival) => arrival.vehicle === vehicle)
                .reduce((sum, { count }) => sum + count, 0)
        })).filter(({ count }) => count > 0)
    }
</script>

{#snippet row(playerIds: readonly string[], got: Snippet)}
    <div class="row">
        {#if playerIds.length === 1}<Who playerId={playerIds[0]} />
        {:else}<span class="marks"
                >{#each playerIds as playerId (playerId)}<BrandMark
                        {playerId}
                        size={21}
                    />{/each}</span
            >{/if}
        <span class="got">{@render got()}</span>
    </div>
{/snippet}

{#snippet plate(dimension: Dimension)}
    <b class="plate" style:background="var(--hc-{dimension})">{DIMENSION_NAMES[dimension]}</b>
{/snippet}

<article class:ticket>
    <header>
        <i><LineIcon name={icon} size={ticket ? 19 : 14} /></i>
        <h4>{title}</h4>
    </header>
    <div class="body">
        {#if entry.kind === 'opening'}
            <div class="row even">
                {#each byVehicle(entry.arrivals) as { vehicle, count } (vehicle)}
                    <VehicleMark {vehicle} {count} size={28} />
                {/each}
            </div>
        {:else if entry.kind === 'returned'}
            {@const { playerId, missing } = entry}
            {#snippet lost()}
                {#if missing}
                    none left:
                    {#each tallied(missing) as [type] (type)}
                        <StationIcon {type} brand={session.brandOf(playerId)} cell={9} />
                    {/each}
                {:else}not enough pieces left{/if}
            {/snippet}
            {@render row([playerId], lost)}
        {:else if entry.kind === 'built'}
            {#each gathered(entry.buildings) as { playerIds, stations, arrows, expanded } (playerIds[0])}
                {#snippet added()}
                    {#each tallied(stations) as [type, count] (type)}
                        <span class="many"
                            >{#if count > 1}<b>{count}</b>{/if}<StationIcon
                                {type}
                                brand={session.brandOf(playerIds[0])}
                                cell={9}
                            /></span
                        >
                    {:else}
                        {#each tallied(arrows) as [dimension, count] (dimension)}
                            <span class="many" title="{DIMENSION_NAMES[dimension]} arrow"
                                >{#if count > 1}<b>{count}</b>{/if}<svg
                                    class="arrow"
                                    viewBox="4 2 34 36"
                                    role="img"
                                    aria-label="{DIMENSION_NAMES[dimension]} arrow"
                                    ><path
                                        d="M7.5 5.5H21L34.5 20 21 34.5H7.5L16.5 20Z"
                                        fill="var(--hc-{dimension})"
                                    ></path></svg
                                ></span
                            >
                        {:else}
                            <small>{expanded ? 'Added only new floor' : 'Built nothing'}</small>
                        {/each}
                    {/each}
                {/snippet}
                {@render row(playerIds, added)}
            {/each}
        {:else if entry.kind === 'charts'}
            <ul class="strip">
                {#each entry.players as { playerId, before, after, clock } (playerId)}
                    <li title="{counted(after, 'Gantt chart')} in total">
                        <BrandMark {playerId} size={23} />
                        <span class="many"
                            ><b>+{after - before}</b><img
                                src={stationArt(StationType.Planning, session.brandOf(playerId))
                                    .href}
                                alt="Gantt charts"
                            />{#if clock}<ClockMark size={13} />{/if}</span
                        >
                        <small>{after} in total</small>
                    </li>
                {/each}
            </ul>
        {:else if entry.kind === 'research'}
            {#each entry.studies as { playerId, findings } (playerId)}
                {#snippet found()}
                    {#each findings as { ownerId, track, level, clock }, index (index)}
                        <span
                            class="many"
                            title={ownerId === playerId
                                ? undefined
                                : `${session.getPlayerName(ownerId)}’s marker`}
                        >
                            {#if ownerId !== playerId}<BrandMark
                                    playerId={ownerId}
                                    size={17}
                                />{/if}
                            {#if track === ASSEMBLY}<span
                                    class="assembly"
                                    title="Assembly capacity {level}"
                                    ><svg viewBox="0 0 24 14" aria-hidden="true"
                                        ><path d="M1 12H23M4 12V6H10V12M14 12V6H20V12"></path></svg
                                    ><b>{level}</b></span
                                >{:else}<SpecChip dimension={track} value={level} size={23} />{/if}
                            {#if clock}<ClockMark size={14} />{/if}
                        </span>
                    {/each}
                {/snippet}
                {@render row([playerId], found)}
            {/each}
        {:else if entry.kind === 'focus'}
            {@const kept = entry.steps.filter(({ slot }) => slot === undefined)}
            <div class="ends"><small>Builds first</small><small>Sells first</small></div>
            <ol class="strip">
                {#each garages(entry) as { playerId, charts }, slot (slot)}
                    <li class:empty={!playerId}>
                        <b class="number">{slot + 1}</b>
                        {#if playerId}<BrandMark {playerId} size={25} />{:else}<span class="vacant"
                            ></span>{/if}
                        {#if playerId}<span
                                class="many"
                                title={charts
                                    ? `Paid ${counted(charts, 'Gantt chart')}`
                                    : 'Kept their charts'}
                                >{#if charts}−{charts}{:else}<small>kept</small>{/if}<img
                                    src={stationArt(StationType.Planning, session.host.brand).href}
                                    alt="Gantt charts"
                                /></span
                            >
                        {:else}<small>open</small>{/if}
                    </li>
                {/each}
            </ol>
            {#if !entry.order && kept.length > 0}
                {#snippet keeping()}<small>Kept their charts</small>{/snippet}
                {@render row(
                    kept.map(({ playerId }) => playerId),
                    keeping
                )}
            {/if}
        {:else if entry.kind === 'sales'}
            {#each bySeller(entry.sales) as { playerId, total, sold } (playerId)}
                {#snippet earned()}
                    {#each sold as { vehicle, count } (vehicle)}<VehicleMark
                            {vehicle}
                            {count}
                            size={27}
                        />{/each}
                    <b class="money">${total}</b>
                {/snippet}
                {@render row([playerId], earned)}
            {/each}
        {:else if entry.kind === 'close'}
            {#each closingOrder(entry.wealth) as [playerId, wealth] (playerId)}
                {#snippet owned()}
                    {#if playerId === entry.winnerId}<span class="won">Winner</span>{/if}
                    <b class="money">${wealth}</b>
                {/snippet}
                {@render row([playerId], owned)}
            {/each}
        {:else if entry.kind === 'expectations'}
            {@const { scrapped, introduced, minimum } = entry.report}
            <div class="row">
                <b class="way">Out</b>{@render plate(scrapped)}
                <small class="got">minimum now {minimum}</small>
            </div>
            <div class="row">
                <b class="way in">In</b>{@render plate(introduced)}
            </div>
        {:else if entry.kind === 'cards'}
            {#each entry.played as { playerId, quadrant } (playerId)}
                {#snippet spot()}Quadrant <b>{QUADRANT_NAMES[quadrant]}</b>{/snippet}
                {@render row([playerId], spot)}
            {/each}
        {:else if entry.kind === 'demand'}
            <ul class="strip cards">
                {#each entry.report.cards as { playerId, cardId, quadrant } (playerId)}
                    <li>
                        <CardPicture card={demandCard(cardId)} width={ticket ? 36 : 54} />
                        <span class="many" title="Quadrant {QUADRANT_NAMES[quadrant]}"
                            ><BrandMark {playerId} size={18} /><b>{QUADRANT_NAMES[quadrant]}</b
                            ></span
                        >
                    </li>
                {/each}
            </ul>
            <div class="row">
                <span>New buyers</span>
                <span class="got"
                    >{#each byVehicle( [...entry.report.buyers, ...entry.report.neutral.map(({ arrival }) => arrival)] ) as { vehicle, count } (vehicle)}<VehicleMark
                            {vehicle}
                            {count}
                            size={27}
                        />{:else}<small>none</small>{/each}</span
                >
            </div>
        {:else if entry.kind === 'call'}
            <CalledGameDescription action={entry.action} />
        {/if}
    </div>
</article>

<style>
    article {
        overflow: hidden;
        border-radius: 5px;
        font-size: 16.5px;
        line-height: 1.2;
        color: var(--hc-ink);
        background: var(--hc-cream);
    }

    header {
        display: flex;
        gap: 8px;
        align-items: center;
        height: 27px;
        border-bottom: 2px solid var(--hc-ink);
        background: var(--hc-cream-low);
    }

    i {
        display: grid;
        flex: none;
        place-items: center;
        width: 27px;
        height: 100%;
        color: var(--hc-cream);
        background: var(--hc-ink);
    }

    h4 {
        margin: 0;
        font-family: var(--hc-display);
        font-size: 14.5px;
        font-weight: 400;
        line-height: 1;
    }

    b {
        font-family: var(--hc-display);
        font-weight: 400;
    }

    small {
        font-size: 15px;
        color: var(--hc-ink-quiet);
    }

    .body {
        padding: 2px 10px 3px;
    }

    /* The player at the left, and what they got at the right, under one another. */
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
        align-items: center;
        min-height: 33px;
        padding: 4px 0;
    }

    .row + .row {
        border-top: 1px solid var(--hc-rule);
    }

    .row > :global(.who) {
        max-width: 100%;
    }

    .even {
        gap: 4px 14px;
    }

    .got {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 7px;
        align-items: center;
        justify-content: flex-end;
        margin-left: auto;
    }

    .marks {
        display: flex;
        gap: 5px;
    }

    .many {
        display: inline-flex;
        gap: 3px;
        align-items: center;
        white-space: nowrap;
    }

    .many img {
        width: 11px;
        height: 16px;
        border: 1px solid var(--hc-ink);
    }

    .arrow {
        width: 21px;
        height: 22px;
    }

    .arrow path {
        stroke: var(--hc-ink);
        stroke-width: 3;
        stroke-linejoin: round;
    }

    .assembly {
        display: inline-flex;
        gap: 4px;
        align-items: center;
        height: 23px;
        padding: 0 5px;
        border: 2px solid var(--hc-ink);
        border-radius: 2px;
        font-size: 13px;
    }

    .assembly svg {
        width: 19px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.4;
    }

    .money {
        min-width: 36px;
        font-size: 17px;
        text-align: right;
    }

    .won {
        padding: 0 8px 2px;
        border-radius: 3px;
        background: var(--hc-gold);
    }

    .way {
        min-width: 44px;
        padding: 1px 0 3px;
        border-radius: 3px;
        font-size: 14px;
        text-align: center;
        color: var(--hc-cream);
        background: var(--hc-ink);
    }

    .in {
        color: var(--hc-ink);
        background: var(--hc-gold);
    }

    .plate {
        padding: 1px 9px 3px;
        border-radius: 3px;
        font-size: 14px;
        color: #fff;
    }

    /* A column for each player. */
    .strip {
        display: grid;
        grid-auto-columns: minmax(0, 1fr);
        grid-auto-flow: column;
        margin: 0 -10px;
        padding: 0;
        list-style: none;
    }

    .strip li {
        display: flex;
        flex-direction: column;
        gap: 3px;
        align-items: center;
        padding: 6px 2px;
        text-align: center;
        white-space: nowrap;
    }

    .strip li + li {
        border-left: 1px solid var(--hc-rule);
    }

    .strip small {
        font-size: 14px;
    }

    .strip:has(+ .row) {
        border-bottom: 1px solid var(--hc-rule);
    }

    .number {
        font-size: 13px;
    }

    .vacant {
        width: 21px;
        height: 21px;
        margin: 2px;
        border: 2px dashed var(--hc-ink-off);
        border-radius: 50%;
    }

    .ends {
        display: flex;
        justify-content: space-between;
        margin: 0 -10px;
        padding: 3px 10px;
        border-bottom: 1px solid var(--hc-rule);
    }

    .cards li + li {
        border-left: 0;
    }

    /* On the belt the slip lies down, with its name on the stub. */
    .ticket {
        display: flex;
        flex: none;
        height: 90px;
        border: 3px solid var(--hc-ink);
        font-size: 15.5px;
    }

    .ticket header {
        flex-direction: column;
        gap: 6px;
        justify-content: center;
        min-width: 78px;
        height: auto;
        padding: 0 9px;
        border: 0;
        color: var(--hc-cream);
        background: var(--hc-ink);
    }

    .ticket i {
        height: auto;
    }

    .ticket h4 {
        max-width: 96px;
        font-size: 13px;
        text-align: center;
    }

    .ticket .body {
        display: grid;
        grid-template-rows: repeat(3, auto);
        grid-auto-flow: column;
        gap: 2px 22px;
        align-content: center;
        padding: 0 11px;
    }

    .ticket .row {
        flex-wrap: nowrap;
        min-height: 24px;
        padding: 0;
        border: 0;
        white-space: nowrap;
    }

    .ticket .got {
        flex-wrap: nowrap;
    }

    .ticket .strip {
        grid-row: span 3;
        grid-auto-columns: minmax(64px, 1fr);
        align-content: center;
        margin: 0;
        border: 0;
    }

    .ticket .strip li {
        gap: 2px;
        padding-block: 2px;
    }

    .ticket .strip + .row {
        grid-row: span 3;
    }

    .ticket .cards {
        grid-auto-columns: 50px;
    }

    .ticket .ends {
        display: none;
    }

    @container game (width < 780px) {
        .ticket {
            height: 80px;
        }

        .ticket .body {
            row-gap: 0;
        }

        .ticket .strip li {
            gap: 0;
            padding-block: 0;
        }
    }
</style>
