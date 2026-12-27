<script lang="ts">
    import { capacityOf, tileOf, type PlaceId, type Transporter } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { shoresOf, sidesOf } from '$lib/model/shores.js'
    import { transporterWords } from '$lib/words/landWords.js'
    import Bed from '../ui/Bed.svelte'
    import Fleet from '../ui/Fleet.svelte'
    import Icon, { type IconName } from '../ui/Icon.svelte'
    import BankSide from './BankSide.svelte'
    import Banks from './Banks.svelte'
    import Fellows from './Fellows.svelte'
    import Ground from './Ground.svelte'
    import Houses from './Houses.svelte'
    import Journey from './Journey.svelte'
    import Others from './Others.svelte'
    import River from './River.svelte'

    let { hand }: { hand: Transporter } = $props()

    const session = getGameSession()
    const { cargo } = session

    const tile = $derived(tileOf(hand.place))
    const fill = $derived(session.colorOf(hand.playerId))
    const passenger = $derived(session.gameState.passengerOf(hand.id))
    const slot = $derived(capacityOf(hand) > 6 ? 38 : 44)
    const reach = $derived(capacityOf(hand) > 2 ? 126 : 104)

    // On a strip a boat with land on both sides lies between them, where the two and the boat
    // side by side would run off the edge.
    const sides = $derived.by(() => {
        const { compact, gameState, land } = session
        if (!compact || !land.isRiver(hand.place)) return undefined
        const shores = shoresOf(gameState, land, tile).filter((shore) => cargo.reaches(shore))
        return shores.length > 1 ? sidesOf(shores) : undefined
    })
    const width = $derived(sides ? 60 : session.compact ? 74 : 92)

    // The way the goods go. In the column the banks lie above the piece, on a strip beside it.
    const arrows: { load: IconName; unload: IconName } = $derived.by(() => {
        if (!session.compact) return { load: 'down', unload: 'up' }
        const isEast = (bank: PlaceId | undefined) =>
            sides?.east.some(({ places }) => places.some((place) => place === bank)) ?? false
        return {
            load: isEast(cargo.wholeLoad?.from ?? cargo.ground) ? 'left' : 'right',
            unload: isEast(cargo.ground) ? 'right' : 'left'
        }
    })
</script>

{#snippet rider()}
    {#if passenger}
        <button
            type="button"
            class="rider"
            aria-label="Choose the {transporterWords(passenger)} on board"
            onclick={() => cargo.take(passenger)}
            ><Fleet kind={passenger.kind} {fill} width={56} /><Bed
                transporter={passenger}
                slot={17}
            /></button
        >
    {/if}
{/snippet}

{#snippet all()}
    <div class="all">
        <button
            type="button"
            class="rb-button"
            disabled={!cargo.wholeLoad}
            onclick={() => cargo.loadAll()}
            ><span>Load all</span><Icon name={arrows.load} size={18} /></button
        >
        <button
            type="button"
            class="rb-button"
            disabled={!cargo.canUnload}
            onclick={() => cargo.putAllDown()}
            ><span>Unload all</span><Icon name={arrows.unload} size={18} /></button
        >
    </div>
{/snippet}

{#snippet mine()}
    <div class="mine">
        <button
            type="button"
            class="piece"
            aria-label="Let go of the {transporterWords(hand)}"
            onclick={() => cargo.putAway()}><Fleet kind={hand.kind} {fill} {width} halo /></button
        >
        <Bed
            transporter={hand}
            {slot}
            can={(good) => cargo.canPutDown(good)}
            onpress={(good) => cargo.putDown([{ good, count: 1 }])}
            passenger={passenger ? rider : undefined}
        />
    </div>
{/snippet}

<Ground {tile} label="The {transporterWords(hand)}" tall={sides ? undefined : reach}>
    {#snippet sky()}
        <Houses {tile} />
        <Others {tile} />
        <Journey />
    {/snippet}
    {#if sides}
        <div class="afloat">
            <div class="course"><River arm={sides.arm} /></div>
            <BankSide shores={sides.west} choosable={cargo.open} />
            <div class="stream">
                {@render all()}
                {@render mine()}
            </div>
            <BankSide shores={sides.east} choosable={cargo.open} />
            <div class="fellows"><Fellows /></div>
        </div>
    {:else}
        <div class="hand">
            <Banks {tile} />
            <Fellows />
            {@render all()}
            {@render mine()}
        </div>
    {/if}
</Ground>

<style>
    .hand {
        display: flex;
        align-items: stretch;
        min-height: var(--rb-strip-least, 118px);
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
        margin-top: -52px;
        padding: 0 11px 12px 0;
    }

    .piece {
        margin-bottom: -4px;
        pointer-events: auto;
        touch-action: manipulation;
    }

    .piece:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 2px;
        border-radius: 6px;
    }

    .rider {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 3px 6px;
        touch-action: manipulation;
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

    .course {
        position: absolute;
        inset: 0;
        display: grid;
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
        padding: 0 0 9px;
    }

    :global(.rb-plot) .hand {
        flex-direction: column;
        flex: 1 0 auto;
    }

    :global(.rb-plot) .all {
        flex-direction: row;
        padding: 10px 12px;
    }

    :global(.rb-plot) .all button {
        flex: 1;
        flex-direction: row;
        gap: 7px;
        min-height: 40px;
        font-size: 16px;
    }

    :global(.rb-plot) .mine {
        align-self: center;
        margin: auto 0 0;
        padding: 0 0 16px;
    }
</style>
