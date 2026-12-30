<script lang="ts">
    import {
        TRANSPORTER_NAMES,
        capacityOf,
        tileOf,
        type PlaceId,
        type Transporter
    } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        bridgesBetween,
        riversOf,
        shoresOf,
        sidesOf,
        springOf,
        standpointOf,
        type Shore,
        type Sides
    } from '$lib/model/shores.js'
    import { transporterWords } from '$lib/words/landWords.js'
    import Bed from '../ui/Bed.svelte'
    import Clock from '../ui/Clock.svelte'
    import Fleet from '../ui/Fleet.svelte'
    import Icon, { type IconName } from '../ui/Icon.svelte'
    import Bank from './Bank.svelte'
    import BankSide from './BankSide.svelte'
    import Banks from './Banks.svelte'
    import Fellows from './Fellows.svelte'
    import Ground from './Ground.svelte'
    import Houses from './Houses.svelte'
    import Journey from './Journey.svelte'
    import Others from './Others.svelte'
    import TakeBack from './TakeBack.svelte'
    import TileSign from './TileSign.svelte'
    import PieceRing from './PieceRing.svelte'
    import River from './River.svelte'

    let { hand }: { hand: Transporter } = $props()

    const session = getGameSession()
    const { cargo, movement, planning } = session

    const FAR = { goods: 30, width: 34, slot: 11 }

    const tile = $derived(tileOf(hand.place))
    const fill = $derived(session.colorOf(hand.playerId))
    const passenger = $derived(session.gameState.passengerOf(hand.id))
    const slot = $derived(capacityOf(hand) > 6 ? 38 : 44)
    const reach = $derived(capacityOf(hand) > 2 ? 126 : 104)

    const shores = $derived(shoresOf(session.gameState, session.land, tile))
    const near = $derived(shores.filter((shore) => cargo.reaches(shore)))
    const rivers = $derived(riversOf(session.land, tile).map(({ id }) => id))
    const spring = $derived(springOf(session.land, tile))
    const leaves = $derived(spring?.leaves)
    const sides: Sides | undefined = $derived.by(() => {
        if (!movement.isFlying && !rivers.includes(hand.place)) return undefined
        if (rivers.length === 0) return undefined
        if (!spring) return sidesOf(near)
        return spring.isWest ? { west: [], east: near } : { west: near, east: [] }
    })
    const { own, isWest, north, south, fork, across, behind } = $derived(
        standpointOf(
            session.gameState,
            session.land,
            tile,
            near.find(({ place }) => place === hand.place) ?? near.at(0)
        )
    )
    const isAshoreHere = $derived(
        movement.unloads.some(({ at }) => near.some(({ place }) => place === at.place))
    )
    // Each bank has a button of its own where a boat has the choice.
    const choosable = $derived(cargo.passenger ? isAshoreHere : cargo.open && near.length > 1)
    const asksWhere = $derived(sides !== undefined && isAshoreHere)
    const isParted = $derived(north.length + south.length > 0)
    const around = $derived.by(() => {
        if (rivers.length === 0) return undefined
        return own && !sides ? [own.place] : rivers
    })

    const hasWideFar = $derived(!fork && across.shores.length > 1)
    // With other transporters to load from and a river, a phone is too narrow for one line.
    const isStacked = $derived(
        session.compact && !sides && rivers.length > 0 && (cargo.fellows.length > 0 || hasWideFar)
    )
    const isTall = $derived(!sides && !isStacked && north.length === 0 && !behind)

    const ARM = 34
    let farWidth = $state(0)
    let hereWidth = $state(0)
    let hereHeight = $state(0)
    let besideHeight = $state(0)
    const arm = $derived.by(() => {
        if (!fork?.arm) return undefined
        if (!isParted) return { arm: fork.arm, reach: farWidth }
        const level = besideHeight + ARM / 2
        return {
            arm: fork.arm,
            reach: hereWidth,
            level: north.length > 0 ? level : hereHeight - level
        }
    })
    const width = $derived.by(() => {
        if (sides) return 60
        if (session.compact) return 74
        return isParted || behind ? 62 : 92
    })

    const arrows: { load: IconName; unload: IconName } = $derived.by(() => {
        const isEast = (bank: PlaceId | undefined) =>
            sides?.east.some(({ place }) => place === bank) ?? isWest
        if (!session.compact && !sides) return { load: 'down', unload: 'up' }
        return {
            load: isEast(cargo.wholeLoad?.from ?? cargo.ground) ? 'left' : 'right',
            unload: isEast(cargo.ground) ? 'right' : 'left'
        }
    })
</script>

{#snippet rider()}
    {#if passenger && movement.canPutAshore}
        <button
            type="button"
            class="rider"
            aria-label="Unload the {TRANSPORTER_NAMES[passenger.kind]}"
            onclick={() => movement.putAshore()}
            ><Fleet kind={passenger.kind} {fill} width={56} /></button
        >
    {:else if passenger}
        <div class="rider"><Fleet kind={passenger.kind} {fill} width={56} /></div>
    {/if}
{/snippet}

{#snippet all()}
    <div class="all">
        {#if !movement.isFlying}<button
                type="button"
                class="rb-button"
                disabled={!cargo.wholeLoad}
                onclick={() => cargo.loadAll()}
                ><span>Load all</span><Icon name={arrows.load} size={18} /></button
            >{/if}
        <button
            type="button"
            class="rb-button"
            disabled={!cargo.canUnload}
            onclick={() => cargo.putAllDown()}
            ><span>{movement.isFlying ? 'Drop all' : 'Unload all'}</span><Icon
                name={arrows.unload}
                size={18}
            /></button
        >
        {#if movement.isFlying}<button
                type="button"
                class="rb-button ink"
                disabled={movement.landingProblem !== undefined}
                onclick={() => movement.land()}
                ><span>Land here</span><Icon name={arrows.unload} size={18} /></button
            >{/if}
    </div>
{/snippet}

{#snippet ashore(leaving: Transporter)}
    {#if !asksWhere && movement.canPutAshore}
        <div class="all">
            <button type="button" class="rb-button" onclick={() => movement.putAshore()}
                >Unload the {TRANSPORTER_NAMES[leaving.kind]}</button
            >
        </div>
    {/if}
{/snippet}

{#snippet work()}
    {#if cargo.passenger}{@render ashore(cargo.passenger)}{:else}{@render all()}{/if}
{/snippet}

{#snippet mine()}
    <div class="mine" class:aloft={movement.isFlying}>
        <button
            type="button"
            class="piece"
            aria-label="Deselect the {transporterWords(hand)}"
            onclick={() => cargo.putAway()}
            ><PieceRing kind={hand.kind} {width} /><Fleet
                kind={hand.kind}
                {fill}
                {width}
            />{#if planning.unplayed?.transporterIds.has(hand.id)}<span class="clock"
                    ><Clock size={24} label="Waits for others" /></span
                >{/if}</button
        >
        <div class="crate">
            <Bed
                transporter={hand}
                {slot}
                flat={!session.compact}
                verb={movement.isFlying ? 'Drop' : 'Unload'}
                can={(good) => cargo.canPutDown(good)}
                onpress={(good) => cargo.putDownOne(good)}
                onhold={(good) => cargo.putDownMost(good)}
                passenger={passenger ? rider : undefined}
            />
        </div>
    </div>
{/snippet}

{#snippet boats(waters: readonly PlaceId[])}
    <div class="afar">
        <Others {tile} places={waters} width={34} slot={11} crates />
        <Fellows places={waters} />
    </div>
{/snippet}

{#snippet next(banks: readonly Shore[])}
    {#if banks.length > 0}
        <div class="next" bind:clientHeight={besideHeight}>
            <BankSide {tile} shores={banks} {...FAR} wraps />
        </div>
    {/if}
{/snippet}

<Ground
    {tile}
    label="The {transporterWords(hand)}"
    tall={isTall ? reach : undefined}
    tallAt={isWest ? 'left' : 'right'}
>
    {#snippet sky()}
        <Houses {tile} />
        {#if !session.compact}<TileSign {tile} />{/if}
        {#if sides}<div class="boats"><Others {tile} places={around} /></div>
        {:else}<Others {tile} places={around} />{/if}
        <Journey />
        {#if !session.sideways}<TakeBack />{/if}
    {/snippet}
    {#if sides}
        <div class="afloat" class:rising={spring} class:west={spring?.isWest}>
            <div class="course" class:forked={sides.arm}>
                <River
                    arm={rivers.length === 1 ? sides.arm : undefined}
                    {leaves}
                    bridges={bridgesBetween(session.gameState, session.land, sides)}
                />
            </div>
            <BankSide {tile} shores={sides.west} {choosable} />
            <div class="stream">
                {@render work()}
                {@render mine()}
            </div>
            <BankSide {tile} shores={sides.east} {choosable} />
            <div class="fellows"><Fellows places={rivers} /></div>
        </div>
    {:else}
        <div class="ashore" class:west={isWest}>
            {#if across.shores.length > 0}
                <div
                    class="far"
                    class:wide={hasWideFar}
                    class:slim={behind}
                    bind:clientWidth={farWidth}
                >
                    {#if fork}<BankSide {tile} shores={across.shores} {...FAR} wraps />
                    {:else}<Banks {tile} shores={across.shores} {...FAR} />{/if}
                </div>
            {:else if spring}<div class="edge"></div>{/if}
            {#if across.shores.length > 0 || spring}
                <River {...arm} {leaves} bridges={across.bridges}
                    >{@render boats(across.waters)}</River
                >
            {/if}
            <div class="here" bind:clientWidth={hereWidth} bind:clientHeight={hereHeight}>
                {@render next(north)}
                <div class="hand" class:tall={isTall} class:stacked={isStacked}>
                    <div class="goods">
                        {#if own && own.piles.length > 0}<Bank shore={own} />{/if}
                        <Fellows places={around} />
                    </div>
                    {@render work()}
                    {@render mine()}
                </div>
                {@render next(south)}
            </div>
            {#if behind}
                <River bridges={behind.bridges}>{@render boats(behind.waters)}</River>
                <div class="far slim"><Banks {tile} shores={behind.shores} {...FAR} /></div>
            {/if}
        </div>
    {/if}
</Ground>

<style>
    .boats {
        display: flex;
        gap: 6px;
        margin-inline: auto;
    }

    .ashore {
        display: flex;
        align-items: stretch;
        min-height: var(--rb-strip-least, 118px);
    }

    .here {
        position: relative;
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 34px;
        min-width: 0;
    }

    .next {
        display: flex;
        flex: none;
        min-height: 54px;
    }

    .hand {
        display: flex;
        flex: 1;
        align-items: stretch;
        min-width: 0;
    }

    .ashore :global(.river) {
        width: auto;
        min-width: 36px;
    }

    .afar {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 10px 0 6px;
    }

    .edge {
        flex: none;
        width: 24px;
    }

    .ashore.west,
    .west .hand {
        flex-direction: row-reverse;
    }

    .hand.stacked {
        flex-wrap: wrap;
    }

    .stacked .mine {
        flex-basis: 100%;
    }

    .goods {
        display: flex;
        flex: 1;
        min-width: 0;
        overflow: auto hidden;
        scrollbar-width: none;
    }

    .far {
        position: relative;
        z-index: 1;
        display: flex;
        flex: none;
        min-width: 48px;
        max-width: 96px;
    }

    .far.wide {
        min-width: 156px;
        max-width: 190px;
    }

    .all {
        display: flex;
        flex: none;
        flex-direction: column;
        justify-content: center;
        gap: 7px;
        padding: 8px 9px 8px 2px;
    }

    .all button {
        flex-direction: column;
        gap: 1px;
        min-height: 46px;
        padding: 2px 5px;
        font-size: 14px;
    }

    .mine {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        align-self: flex-end;
        isolation: isolate;
        padding: 0 15px 15px 0;
    }

    .tall .mine {
        margin-top: -52px;
    }

    .west .mine {
        padding: 0 5px 15px 12px;
    }

    .west .all {
        padding: 8px 2px 8px 9px;
    }

    .piece {
        position: relative;
        margin-bottom: -4px;
        pointer-events: auto;
        touch-action: manipulation;
    }

    .clock {
        position: absolute;
        top: -9px;
        right: -11px;
        display: flex;
    }

    .piece:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 2px;
        border-radius: 6px;
    }

    .aloft {
        gap: 0;
    }

    .aloft::after {
        content: '';
        width: 66%;
        height: 13px;
        margin: 15px 0 -8px;
        border-radius: 50%;
        background: #0005;
    }

    /* One ring goes round the piece and its crate: the ink of both lies under the white of both. */
    .crate {
        position: relative;
    }

    .crate::before,
    .crate::after {
        content: '';
        position: absolute;
        inset: calc(-1 * var(--grow));
        border-radius: calc(5px + var(--grow));
        background: var(--ring);
        box-shadow:
            2.5px 2.5px var(--ring),
            5px 5px var(--ring);
    }

    .crate::before {
        --grow: 7px;
        --ring: var(--rb-ink);
        z-index: -2;
    }

    .crate::after {
        --grow: 4.5px;
        --ring: #fff;
        z-index: -1;
    }

    .rider {
        display: flex;
        padding: 3px 6px;
    }

    .afloat {
        position: relative;
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
        gap: 5px;
        min-height: var(--rb-strip-least, 118px);
    }

    .fellows {
        position: relative;
        display: flex;
        grid-column: 1 / -1;
        justify-content: center;
    }

    .stream {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
    }

    .afloat.rising {
        grid-template-columns: minmax(0, 1fr) auto minmax(0, 0.3fr);
    }

    .afloat.rising.west {
        grid-template-columns: minmax(0, 0.3fr) auto minmax(0, 1fr);
    }

    .course {
        position: absolute;
        inset: 0;
        display: grid;
        grid-column: 2 / 3;
    }

    .course.forked {
        grid-column: auto;
    }

    .course :global(.river) {
        width: auto;
    }

    .stream .all {
        position: relative;
        flex-direction: row;
        gap: 5px;
        padding: 8px 0 4px;
    }

    .stream .all button {
        gap: 0;
        min-height: 40px;
        padding: 0 4px;
        font-size: 13.5px;
    }

    .stream .all button :global(svg) {
        width: 15px;
        height: 15px;
    }

    .stream .mine {
        position: relative;
        align-self: center;
        margin: 0;
        padding: 0 12px 14px 7px;
    }

    :global(.rb-plot) :is(.ashore, .afloat) {
        flex: 1 0 auto;
    }

    /* Beside a river and a wagon there is just room for the goods on a small phone. */
    @container (max-width: 379px) {
        .far {
            min-width: 28px;
        }

        .all {
            padding-inline: 2px 5px;
        }

        .mine {
            padding-right: 12px;
        }

        .goods > :global(.bank) {
            padding-inline: 5px 3px;
        }
    }

    .far > :global(*) {
        flex-shrink: 1;
    }

    :global(.rb-plot) .far {
        min-width: 84px;
        max-width: 128px;
    }

    :global(.rb-plot) .far.slim {
        min-width: 44px;
        max-width: 56px;
    }

    :global(.rb-plot) .hand {
        flex-direction: column;
    }

    :global(.rb-plot) .goods {
        flex: none;
        flex-wrap: wrap;
        overflow: visible;
    }

    :global(.rb-plot) .far ~ .here .goods > :global(.bank) {
        padding-inline: 5px 3px;
    }

    :global(.rb-plot) .goods > :global(.bank) {
        padding-inline: 11px 8px;
    }

    :global(.rb-plot) .hand .all {
        flex-flow: row wrap;
        padding: 10px 12px;
    }

    :global(.rb-plot) .hand .all button {
        flex: 1;
        flex-direction: row;
        gap: 7px;
        min-height: 40px;
        font-size: 16px;
    }

    :global(.rb-plot) .far ~ .here .all {
        gap: 5px;
        padding-inline: 5px 9px;
    }

    :global(.rb-plot) .far ~ .here .all button {
        gap: 2px;
        padding: 0 2px;
        font-size: 15px;
        white-space: nowrap;
    }

    :global(.rb-plot) .next ~ .hand .all,
    :global(.rb-plot) .hand:has(~ .next) .all {
        padding-block: 2px 10px;
    }

    :global(.rb-plot) .hand .mine {
        align-self: center;
        margin: auto 0 0;
        padding: 0 0 18px;
    }
</style>
